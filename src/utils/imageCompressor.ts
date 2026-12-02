import wasmUrl from '@jsquash/webp/codec/enc/webp_enc.wasm?url';
import wasmSimdUrl from '@jsquash/webp/codec/enc/webp_enc_simd.wasm?url';

const MAX_WIDTH = 800;
const MAX_HEIGHT = 1200;
export const MAX_BYTES = 204_800; // 200 Ko
const START_QUALITY = 0.88;
const QUALITY_STEP = 0.05;
const MIN_QUALITY = 0.5;
let webpEncoderReady: Promise<void> | undefined;

export class CoverFetchError extends Error {}

/* ---------- Récupération d'une image distante (avec contournement CORS) ---------- */

async function tryFetch(url: string): Promise<Blob | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    // < 2 Ko : probablement un pixel vide / une erreur déguisée
    return blob.size > 2000 && blob.type.startsWith('image/') ? blob : null;
  } catch {
    return null;
  }
}

async function fetchWithFallback(url: string): Promise<Blob | null> {
  const attempts = [
    url,
    `https://corsproxy.io/?${encodeURIComponent(url)}`,
    `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`,
  ];
  for (const attempt of attempts) {
    const blob = await tryFetch(attempt);
    if (blob) return blob;
  }
  return null;
}

/** Télécharge toutes les URLs candidates et garde l'image de plus grande résolution. */
export async function fetchBestCover(urls: string[]): Promise<Blob> {
  const results = await Promise.all(
    urls.map(async (url) => {
      const blob = await fetchWithFallback(url);
      if (!blob) return null;
      try {
        const bmp = await createImageBitmap(blob);
        const area = bmp.width * bmp.height;
        bmp.close();
        return { blob, area };
      } catch {
        return null;
      }
    }),
  );
  const ok = results.filter((r): r is { blob: Blob; area: number } => r !== null);
  if (ok.length === 0) {
    throw new CoverFetchError(
      'Impossible de télécharger la couverture (blocage du site distant). Choisis une image depuis ton appareil, ou enregistre sans couverture.',
    );
  }
  return ok.reduce((best, r) => (r.area > best.area ? r : best)).blob;
}

/* ---------- Compression WebP ≤ 200 Ko ---------- */

function canvasToWebp(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob(resolve, 'image/webp', quality);
    } catch (error) {
      reject(error);
    }
  });
}

async function loadImage(source: Blob): Promise<{
  image: CanvasImageSource;
  width: number;
  height: number;
  close: () => void;
}> {
  try {
    const bitmap = await createImageBitmap(source);
    return {
      image: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      close: () => bitmap.close(),
    };
  } catch {
    const url = URL.createObjectURL(source);
    try {
      const image = await new Promise<HTMLImageElement>((resolve, reject) => {
        const element = new Image();
        element.onload = () => resolve(element);
        element.onerror = () => reject(new Error('Décodage de l’image impossible.'));
        element.src = url;
      });
      return {
        image,
        width: image.naturalWidth,
        height: image.naturalHeight,
        close: () => {},
      };
    } catch {
      throw new Error(
        'Le format de cette image n’est pas décodable par ce navigateur. Les fichiers HEIC, par exemple, doivent être convertis en JPEG ou PNG avant l’importation.',
      );
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

async function encodeWebp(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  quality: number,
): Promise<Blob> {
  const nativeBlob = await canvasToWebp(canvas, quality);
  if (nativeBlob?.type === 'image/webp') return nativeBlob;

  const { default: encode, init } = await import('@jsquash/webp/encode');
  webpEncoderReady ??= init({
    locateFile: (path: string) => (path.endsWith('_simd.wasm') ? wasmSimdUrl : wasmUrl),
  }).then(() => undefined);
  await webpEncoderReady;
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const encoded = await encode(imageData, { quality: Math.round(quality * 100) });
  return new Blob([encoded], { type: 'image/webp' });
}

/**
 * Redimensionne (max 800×1200, proportions conservées) et encode en WebP.
 * Qualité 0.88 puis -0.05 par palier jusqu'à passer sous 200 Ko (min 0.50).
 * Filet de sécurité : si 0.50 ne suffit pas, on réduit aussi les dimensions.
 */
export async function compressToWebp(source: Blob): Promise<Blob> {
  const decoded = await loadImage(source);
  try {
    let scale = Math.min(1, MAX_WIDTH / decoded.width, MAX_HEIGHT / decoded.height);

    for (let pass = 0; pass < 6; pass++) {
      const w = Math.max(1, Math.round(decoded.width * scale));
      const h = Math.max(1, Math.round(decoded.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas indisponible sur ce navigateur.');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(decoded.image, 0, 0, w, h);

      let quality = START_QUALITY;
      let blob = await encodeWebp(canvas, ctx, quality);
      while (blob.size > MAX_BYTES && quality > MIN_QUALITY) {
        quality = Math.max(MIN_QUALITY, Math.round((quality - QUALITY_STEP) * 100) / 100);
        blob = await encodeWebp(canvas, ctx, quality);
      }
      if (blob.size <= MAX_BYTES) return blob;
      scale *= 0.85;
    }
    throw new Error('Impossible de réduire cette image sous 200 Ko.');
  } finally {
    decoded.close();
  }
}

import type { PurchaseLinkPreview } from '../types';

const BOT_TITLE_MARKERS = [
  'robot check',
  'access denied',
  'captcha',
  'attention required',
  '403 forbidden',
  'just a moment',
];

function isBotTitle(title: string): boolean {
  const normalized = title.toLowerCase();
  return BOT_TITLE_MARKERS.some((marker) => normalized.includes(marker));
}

function resolveUrl(candidate: string | null | undefined, base: string): string | undefined {
  if (!candidate?.trim()) return undefined;
  try {
    return new URL(candidate.trim(), base).href;
  } catch {
    return undefined;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function stringValue(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

async function fetchJsonWithTimeout(url: string): Promise<{ ok: boolean; payload?: unknown }> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) return { ok: false };
    return { ok: true, payload: await response.json() };
  } finally {
    window.clearTimeout(timeout);
  }
}

function readMicrolinkPayload(value: unknown, baseUrl: string, siteName: string): PurchaseLinkPreview | undefined {
  if (!isRecord(value) || !isRecord(value.data)) return undefined;
  const data = value.data;
  const title = stringValue(data.title);
  if (!title || isBotTitle(title)) return undefined;
  const image = isRecord(data.image) ? stringValue(data.image.url) : undefined;
  const publisher = stringValue(data.publisher);
  const imageUrl = resolveUrl(image, baseUrl);
  return {
    url: baseUrl,
    title,
    ...(imageUrl ? { imageUrl } : {}),
    siteName: publisher || siteName,
  };
}

function declaredDimension(element: Element, dimension: 'width' | 'height'): number | undefined {
  const attribute = element.getAttribute(dimension);
  const style = element.getAttribute('style')?.match(new RegExp(`${dimension}\\s*:\\s*(\\d+)px`, 'i'));
  const raw = attribute || style?.[1];
  if (!raw) return undefined;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

function parseHtmlPreview(contents: string, baseUrl: string, siteName: string): PurchaseLinkPreview | undefined {
  const document = new DOMParser().parseFromString(contents, 'text/html');
  const title =
    document.querySelector('meta[property="og:title"]')?.getAttribute('content')?.trim() ||
    document.querySelector('meta[name="twitter:title"]')?.getAttribute('content')?.trim() ||
    document.title.trim() ||
    document.querySelector('h1')?.textContent?.trim() ||
    '';
  if (!title || isBotTitle(title)) return undefined;

  const imageCandidates = [
    document.querySelector('meta[property="og:image"]')?.getAttribute('content'),
    document.querySelector('link[rel="image_src"]')?.getAttribute('href'),
    document.querySelector('meta[name="twitter:image"]')?.getAttribute('content'),
  ];
  let imageUrl: string | undefined;
  for (const candidate of imageCandidates) {
    imageUrl = resolveUrl(candidate, baseUrl);
    if (imageUrl) break;
  }

  if (!imageUrl) {
    const images = Array.from(document.querySelectorAll('img'));
    for (const image of images) {
      const width = declaredDimension(image, 'width');
      const height = declaredDimension(image, 'height');
      if ((width !== undefined && width <= 50) || (height !== undefined && height <= 50)) continue;
      if (width !== undefined && height !== undefined && width / height > 3) continue;
      imageUrl = resolveUrl(image.getAttribute('src') || image.getAttribute('data-src'), baseUrl);
      if (imageUrl) break;
    }
  }

  return { url: baseUrl, title, ...(imageUrl ? { imageUrl } : {}), siteName };
}

export async function fetchLinkPreview(rawUrl: string): Promise<PurchaseLinkPreview> {
  const candidate = rawUrl.trim();
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(candidate);
  } catch {
    throw new Error('URL invalide.');
  }
  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    throw new Error('Seules les adresses HTTP et HTTPS sont acceptées.');
  }

  const siteName = parsedUrl.hostname.replace(/^www\./i, '');
  let microlinkPreview: PurchaseLinkPreview | undefined;
  try {
    const response = await fetchJsonWithTimeout(
      `https://api.microlink.io/?url=${encodeURIComponent(candidate)}`,
    );
    if (response.ok && response.payload) {
      microlinkPreview = readMicrolinkPayload(response.payload, candidate, siteName);
      if (microlinkPreview?.imageUrl) return microlinkPreview;
    }
  } catch {
    // Continue with the CORS proxy fallback.
  }

  try {
    const response = await fetchJsonWithTimeout(
      `https://api.allorigins.win/get?url=${encodeURIComponent(candidate)}`,
    );
    if (response.ok) {
      if (isRecord(response.payload) && typeof response.payload.contents === 'string') {
        const htmlPreview = parseHtmlPreview(response.payload.contents, candidate, siteName);
        if (htmlPreview) return htmlPreview;
      }
    }
  } catch {
    // The minimal preview below remains useful when the page cannot be fetched.
  }

  return microlinkPreview ?? {
    url: candidate,
    title: `Voir sur ${siteName}`,
    siteName,
  };
}

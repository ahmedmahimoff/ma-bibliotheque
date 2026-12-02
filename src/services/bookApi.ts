import type { LookupResult } from '../types';

/** Retourne l'ISBN nettoyé (10 ou 13 caractères) ou null s'il est invalide. */
export function normalizeIsbn(raw: string): string | null {
  const s = raw.replace(/[\s-]/g, '').toUpperCase();
  return /^\d{13}$/.test(s) || /^\d{9}[\dX]$/.test(s) ? s : null;
}

function cleanThemes(raw: string[]): string[] {
  const set = new Set<string>();
  raw
    .flatMap((c) => c.split('/'))
    .map((s) => s.trim())
    .filter((s) => s && s.toLowerCase() !== 'general')
    .forEach((s) => set.add(s));
  return [...set].slice(0, 8);
}

function stripHtml(html: string): string {
  const withBreaks = html.replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n');
  const text = new DOMParser().parseFromString(withBreaks, 'text/html').body.textContent ?? '';
  return text.replace(/\n{3,}/g, '\n\n').trim();
}

const openLibraryCover = (isbn: string) =>
  `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false`;

/* ---------- Google Books ---------- */

interface GoogleVolumeInfo {
  title?: string;
  authors?: string[];
  description?: string;
  pageCount?: number;
  categories?: string[];
  imageLinks?: { thumbnail?: string; smallThumbnail?: string };
}
interface GoogleResponse {
  items?: { volumeInfo: GoogleVolumeInfo }[];
}

async function fromGoogle(isbn: string): Promise<LookupResult | null> {
  try {
    const res = await fetch(`https://www.googleapis.com/books/v1/volumes?q=isbn:${isbn}&maxResults=1`);
    if (!res.ok) return null;
    const json = (await res.json()) as GoogleResponse;
    const v = json.items?.[0]?.volumeInfo;
    if (!v?.title) return null;

    const thumb = (v.imageLinks?.thumbnail ?? v.imageLinks?.smallThumbnail ?? '')
      .replace('http://', 'https://')
      .replace('&edge=curl', '');
    const coverUrls: string[] = [];
    if (thumb) {
      coverUrls.push(thumb.replace(/zoom=\d/, 'zoom=3'));
      coverUrls.push(thumb);
    }
    coverUrls.push(openLibraryCover(isbn));

    return {
      source: 'google',
      draft: {
        isbn,
        title: v.title,
        author: (v.authors ?? []).join(', '),
        description: v.description ? stripHtml(v.description) : '',
        pageCount: v.pageCount ?? 0,
        themes: cleanThemes(v.categories ?? []),
      },
      coverUrls: [...new Set(coverUrls)],
    };
  } catch {
    return null;
  }
}

/* ---------- Open Library (fallback) ---------- */

interface OpenLibraryBook {
  title?: string;
  authors?: { name: string }[];
  number_of_pages?: number;
  subjects?: { name: string }[];
  notes?: string | { value: string };
  cover?: { large?: string; medium?: string };
}

async function fromOpenLibrary(isbn: string): Promise<LookupResult | null> {
  try {
    const res = await fetch(
      `https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`,
    );
    if (!res.ok) return null;
    const json = (await res.json()) as Record<string, OpenLibraryBook>;
    const b = json[`ISBN:${isbn}`];
    if (!b?.title) return null;

    const notes = typeof b.notes === 'string' ? b.notes : b.notes?.value ?? '';
    const coverUrls = [openLibraryCover(isbn), b.cover?.large, b.cover?.medium].filter(
      (u): u is string => Boolean(u),
    );

    return {
      source: 'openlibrary',
      draft: {
        isbn,
        title: b.title,
        author: (b.authors ?? []).map((a) => a.name).join(', '),
        description: notes,
        pageCount: b.number_of_pages ?? 0,
        themes: cleanThemes((b.subjects ?? []).map((s) => s.name)),
      },
      coverUrls: [...new Set(coverUrls)],
    };
  } catch {
    return null;
  }
}

/** Google Books d'abord, Open Library si rien n'est trouvé. */
export async function lookupIsbn(isbn: string): Promise<LookupResult | null> {
  return (await fromGoogle(isbn)) ?? (await fromOpenLibrary(isbn));
}

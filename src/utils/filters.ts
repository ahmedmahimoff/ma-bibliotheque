import type { Book, FilterState } from '../types';
import { extraireCoAuteurs } from './normalizers';

export const EMPTY_FILTERS: FilterState = { query: '', author: '', theme: '', status: 'all' };

/** Minuscules + suppression des accents, pour une recherche tolérante. */
export function normalize(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

/** Déduplique (insensible à la casse/accents) et trie par ordre alphabétique français. */
export function uniqueSorted(values: string[]): string[] {
  const map = new Map<string, string>();
  for (const v of values) {
    const clean = v.trim();
    if (clean && !map.has(normalize(clean))) map.set(normalize(clean), clean);
  }
  return [...map.values()].sort((a, b) => a.localeCompare(b, 'fr'));
}

export function applyFilters(books: Book[], f: FilterState): Book[] {
  const q = normalize(f.query);
  const qIsbn = f.query.replace(/[\s-]/g, '').toLowerCase();
  const author = normalize(f.author);
  const theme = normalize(f.theme);

  return books.filter((b) => {
    if (f.status !== 'all' && b.readingStatus !== f.status) return false;
    if (author && !extraireCoAuteurs(b.author).some((bookAuthor) => normalize(bookAuthor) === author)) {
      return false;
    }
    if (theme && !b.themes.some((t) => normalize(t) === theme)) return false;
    if (q) {
      const inText = normalize(b.title).includes(q) || normalize(b.author).includes(q);
      const inIsbn = qIsbn.length >= 3 && b.isbn.toLowerCase().includes(qIsbn);
      if (!inText && !inIsbn) return false;
    }
    return true;
  });
}

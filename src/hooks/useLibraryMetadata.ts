import { useMemo } from 'react';
import type { Book } from '../types';
import { extraireCoAuteurs, normaliserTheme } from '../utils/normalizers';

export interface LibraryMetadata {
  authors: string[];
  authorCounts: Map<string, number>;
  themes: string[];
  themeCounts: Map<string, number>;
}

export function useLibraryMetadata(books: Book[]): LibraryMetadata {
  return useMemo(() => {
    const authorCounts = new Map<string, number>();
    const themeCounts = new Map<string, number>();

    for (const book of books) {
      for (const author of extraireCoAuteurs(book.author)) {
        authorCounts.set(author, (authorCounts.get(author) ?? 0) + 1);
      }

      const bookThemes = new Set(book.themes.map(normaliserTheme).filter(Boolean));
      for (const theme of bookThemes) {
        themeCounts.set(theme, (themeCounts.get(theme) ?? 0) + 1);
      }
    }

    return {
      authors: [...authorCounts.keys()].sort((a, b) => a.localeCompare(b, 'fr')),
      authorCounts,
      themes: [...themeCounts.keys()].sort((a, b) => a.localeCompare(b, 'fr')),
      themeCounts,
    };
  }, [books]);
}

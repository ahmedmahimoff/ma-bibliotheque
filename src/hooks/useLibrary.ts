import { useCallback, useEffect, useState } from 'react';
import type { Book, BookDraft, Loan, LoanInput } from '../types';
import { createBook, createQueuedBook, deleteBook, fetchBooks, updateBook } from '../services/bookService';
import type { BookPatch } from '../services/bookService';
import { fetchLoans, lendBook, returnLoan } from '../services/loanService';

const msg = (e: unknown) => (e instanceof Error ? e.message : 'Erreur inconnue.');

/**
 * Charge les livres UNE fois (getDocs, pas de listener temps réel) pour ménager
 * le quota de lectures Firestore ; l'état local est mis à jour après chaque écriture.
 */
export function useLibrary(isAdmin: boolean) {
  const [books, setBooks] = useState<Book[]>([]);
  const [loans, setLoans] = useState<Loan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchBooks()
      .then((b) => !cancelled && setBooks(b))
      .catch((e) => !cancelled && setError(msg(e)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!isAdmin) {
      setLoans([]);
      return;
    }
    let cancelled = false;
    fetchLoans()
      .then((l) => !cancelled && setLoans(l))
      .catch((e) => !cancelled && setError(msg(e)));
    return () => {
      cancelled = true;
    };
  }, [isAdmin]);

  const replaceBook = useCallback((b: Book) => {
    setBooks((prev) => prev.map((x) => (x.id === b.id ? b : x)));
  }, []);

  const addBook = useCallback(async (draft: BookDraft, cover: Blob | null) => {
    const book = await createBook(draft, cover);
    setBooks((prev) => [book, ...prev]);
    return book;
  }, []);

  const addQueuedBook = useCallback(async (draft: BookDraft, cover: Blob | null, queuedIsbn: string) => {
    const book = await createQueuedBook(draft, cover, queuedIsbn);
    setBooks((prev) => [book, ...prev]);
    return book;
  }, []);

  const editBook = useCallback(
    async (book: Book, patch: BookPatch, cover?: Blob | null) => {
      const updated = await updateBook(book, patch, cover);
      replaceBook(updated);
      return updated;
    },
    [replaceBook],
  );

  const removeBook = useCallback(async (book: Book) => {
    await deleteBook(book);
    setBooks((prev) => prev.filter((x) => x.id !== book.id));
  }, []);

  const lend = useCallback(
    async (book: Book, input: LoanInput) => {
      const res = await lendBook(book, input);
      setLoans((prev) => [res.loan, ...prev]);
      replaceBook(res.book);
    },
    [replaceBook],
  );

  const giveBack = useCallback(async (loan: Loan) => {
    const updated = await returnLoan(loan);
    setLoans((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
    setBooks((prev) => prev.map((b) => (b.id === loan.bookId ? { ...b, activeLoanId: null } : b)));
  }, []);

  return { books, loans, loading, error, addBook, addQueuedBook, editBook, removeBook, lend, giveBack };
}

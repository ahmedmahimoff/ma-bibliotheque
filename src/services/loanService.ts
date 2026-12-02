import { collection, doc, getDocs, orderBy, query, writeBatch } from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { Book, Loan, LoanInput } from '../types';
import { todayStr } from '../utils/dates';

export async function fetchLoans(): Promise<Loan[]> {
  const snap = await getDocs(query(collection(db, 'loans'), orderBy('borrowedAt', 'desc')));
  return snap.docs.map((d) => ({ ...(d.data() as Omit<Loan, 'id'>), id: d.id }));
}

export async function lendBook(book: Book, input: LoanInput): Promise<{ loan: Loan; book: Book }> {
  const loanRef = doc(collection(db, 'loans'));
  const loan: Loan = {
    id: loanRef.id,
    bookId: book.id,
    bookTitle: book.title,
    borrowerName: input.borrowerName,
    borrowedAt: input.borrowedAt,
    dueDate: input.dueDate,
    returnedAt: null,
    wasLate: false,
  };
  const updatedAt = new Date().toISOString();
  const batch = writeBatch(db);
  batch.set(loanRef, loan);
  batch.update(doc(db, 'books', book.id), { activeLoanId: loan.id, updatedAt });
  await batch.commit();
  return { loan, book: { ...book, activeLoanId: loan.id, updatedAt } };
}

export async function returnLoan(loan: Loan): Promise<Loan> {
  const returnedAt = todayStr();
  const wasLate = returnedAt > loan.dueDate;
  const batch = writeBatch(db);
  batch.update(doc(db, 'loans', loan.id), { returnedAt, wasLate });
  batch.update(doc(db, 'books', loan.bookId), {
    activeLoanId: null,
    updatedAt: new Date().toISOString(),
  });
  await batch.commit();
  return { ...loan, returnedAt, wasLate };
}

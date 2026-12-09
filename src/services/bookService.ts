import {
  arrayRemove,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDocs,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { deleteObject, getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, storage } from '../lib/firebase';
import { importQueueRef } from './importQueueService';
import type { Book, BookDraft } from '../types';

const booksCol = collection(db, 'books');

async function uploadCover(bookId: string, blob: Blob): Promise<{ path: string; url: string }> {
  const path = `covers/${bookId}.webp`;
  const fileRef = ref(storage, path);
  await uploadBytes(fileRef, blob, { contentType: 'image/webp' });
  const url = await getDownloadURL(fileRef);
  // ?v= : évite le cache navigateur quand la couverture est remplacée
  return { path, url: `${url}&v=${Date.now()}` };
}

export async function fetchBooks(): Promise<Book[]> {
  const snap = await getDocs(booksCol);
  const books = snap.docs.map((d) => ({ ...(d.data() as Omit<Book, 'id'>), id: d.id }));
  return books.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

async function prepareBook(draft: BookDraft, cover: Blob | null) {
  const bookRef = doc(booksCol);
  const id = bookRef.id;
  let coverStoragePath = '';
  let coverUrl = '';
  if (cover) {
    const up = await uploadCover(id, cover);
    coverStoragePath = up.path;
    coverUrl = up.url;
  }
  const now = new Date().toISOString();
  const { purchaseLink, ...bookDraft } = draft;
  const book: Book = {
    id,
    ...bookDraft,
    ...(purchaseLink ? { purchaseLink } : {}),
    coverStoragePath,
    coverUrl,
    readingStatus: 'unread',
    currentPage: 0,
    review: '',
    activeLoanId: null,
    createdAt: now,
    updatedAt: now,
  };
  return { bookRef, book };
}

export async function createBook(draft: BookDraft, cover: Blob | null): Promise<Book> {
  const { bookRef, book } = await prepareBook(draft, cover);
  await setDoc(bookRef, book);
  return book;
}

export async function createQueuedBook(
  draft: BookDraft,
  cover: Blob | null,
  queuedIsbn: string,
): Promise<Book> {
  const { bookRef, book } = await prepareBook(draft, cover);
  const batch = writeBatch(db);
  batch.set(bookRef, book);
  batch.set(
    importQueueRef,
    { isbns: arrayRemove(queuedIsbn), updatedAt: serverTimestamp() },
    { merge: true },
  );
  await batch.commit();
  return book;
}

export type BookPatch = Partial<Omit<Book, 'id' | 'createdAt' | 'updatedAt'>>;

export async function updateBook(book: Book, patch: BookPatch, cover?: Blob | null): Promise<Book> {
  const full: BookPatch = { ...patch };
  if (cover) {
    const up = await uploadCover(book.id, cover);
    full.coverStoragePath = up.path;
    full.coverUrl = up.url;
  }
  const updatedAt = new Date().toISOString();
  const hasPurchaseLink = Object.prototype.hasOwnProperty.call(patch, 'purchaseLink');
  const { purchaseLink, ...fields } = full;
  await updateDoc(doc(db, 'books', book.id), {
    ...fields,
    ...(hasPurchaseLink ? { purchaseLink: purchaseLink ?? deleteField() } : {}),
    updatedAt,
  });
  const updatedBook: Book = { ...book, ...full, updatedAt };
  if (hasPurchaseLink && !purchaseLink) delete updatedBook.purchaseLink;
  return updatedBook;
}

export async function deleteBook(book: Book): Promise<void> {
  if (book.activeLoanId) {
    throw new Error('Ce livre est prêté : marque-le d’abord comme rendu.');
  }
  await deleteDoc(doc(db, 'books', book.id));
  if (book.coverStoragePath) {
    try {
      await deleteObject(ref(storage, book.coverStoragePath));
    } catch (e) {
      // Fichier déjà absent : rien à nettoyer
      if ((e as { code?: string }).code !== 'storage/object-not-found') throw e;
    }
  }
}

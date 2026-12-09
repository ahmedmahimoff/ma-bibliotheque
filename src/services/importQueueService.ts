import {
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import type { Timestamp, Unsubscribe } from 'firebase/firestore';
import { db } from '../lib/firebase';

export interface ImportQueueDoc {
  isbns: string[];
  updatedAt: Timestamp;
}

export const importQueueRef = doc(db, 'metadata', 'importQueue');

function readIsbns(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((isbn): isbn is string => typeof isbn === 'string');
}

export function subscribeImportQueue(
  onChange: (isbns: string[]) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    importQueueRef,
    (snapshot) => onChange(readIsbns(snapshot.data()?.isbns)),
    onError,
  );
}

export async function saveImportQueue(isbns: string[]): Promise<void> {
  await setDoc(importQueueRef, { isbns, updatedAt: serverTimestamp() }, { merge: true });
}

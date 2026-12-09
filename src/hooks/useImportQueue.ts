import { useCallback, useEffect, useRef, useState } from 'react';
import { FirebaseError } from 'firebase/app';
import { saveImportQueue, subscribeImportQueue } from '../services/importQueueService';

type SyncStatus = 'loading' | 'synced' | 'saving' | 'error';

const errorMessage = (error: unknown) => {
  if (error instanceof FirebaseError && error.code === 'permission-denied') {
    return 'Firestore refuse l’accès. Vérifie que firestore.rules est publiée et que l’UID connecté correspond à VITE_ADMIN_UID et à l’UID admin des règles.';
  }
  return error instanceof Error ? error.message : 'Erreur inconnue.';
};

export function useImportQueue(isAdmin: boolean) {
  const [queue, setQueue] = useState<string[]>([]);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('loading');
  const [syncError, setSyncError] = useState<string | null>(null);
  const queueRef = useRef<string[]>([]);
  const writesRef = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    if (!isAdmin) {
      queueRef.current = [];
      setQueue([]);
      setSyncStatus('synced');
      setSyncError(null);
      return;
    }

    setSyncStatus('loading');
    const unsubscribe = subscribeImportQueue(
      (isbns) => {
        queueRef.current = isbns;
        setQueue(isbns);
        setSyncStatus('synced');
        setSyncError(null);
      },
      (error) => {
        setSyncStatus('error');
        setSyncError(errorMessage(error));
      },
    );
    return unsubscribe;
  }, [isAdmin]);

  const persistQueue = useCallback(async (nextQueue: string[]) => {
    const previousQueue = queueRef.current;
    queueRef.current = nextQueue;
    setQueue(nextQueue);
    setSyncStatus('saving');
    setSyncError(null);
    const write = writesRef.current.then(() => saveImportQueue(nextQueue));
    writesRef.current = write.catch(() => undefined);
    try {
      await write;
      if (queueRef.current === nextQueue) setSyncStatus('synced');
    } catch (error) {
      if (queueRef.current === nextQueue) {
        queueRef.current = previousQueue;
        setQueue(previousQueue);
        setSyncStatus('error');
        setSyncError(errorMessage(error));
      }
      throw error;
    }
  }, []);

  const addToQueue = useCallback(async (isbns: string[]) => {
    const nextQueue = [...queueRef.current];
    for (const isbn of isbns) {
      if (!nextQueue.includes(isbn)) nextQueue.push(isbn);
    }
    if (nextQueue.length !== queueRef.current.length) await persistQueue(nextQueue);
  }, [persistQueue]);

  const removeFromQueue = useCallback(async (isbn: string) => {
    if (!queueRef.current.includes(isbn)) return;
    await persistQueue(queueRef.current.filter((entry) => entry !== isbn));
  }, [persistQueue]);

  const clearQueue = useCallback(async () => {
    if (queueRef.current.length === 0) return;
    await persistQueue([]);
  }, [persistQueue]);

  const removeLocal = useCallback((isbn: string) => {
    const nextQueue = queueRef.current.filter((entry) => entry !== isbn);
    queueRef.current = nextQueue;
    setQueue(nextQueue);
  }, []);

  return { queue, syncStatus, syncError, addToQueue, removeFromQueue, clearQueue, removeLocal };
}

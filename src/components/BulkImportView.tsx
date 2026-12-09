import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, DragEvent } from 'react';
import { BookOpen, Loader2, Trash2, X } from 'lucide-react';
import type { BookDraft, LookupResult } from '../types';
import type { LibraryMetadata } from '../hooks/useLibraryMetadata';
import { lookupIsbn, normalizeIsbn } from '../services/bookApi';
import BookFormModal from './BookFormModal';
import Modal from './Modal';

interface Props {
  metadata: LibraryMetadata;
  queue: string[];
  syncStatus: 'loading' | 'synced' | 'saving' | 'error';
  syncError: string | null;
  onAddEntries: (isbns: string[]) => Promise<void>;
  onRemoveIsbn: (isbn: string) => Promise<void>;
  onClearQueue: () => Promise<void>;
  existingIsbns: string[];
  onSubmit: (draft: BookDraft, cover: Blob | null, queuedIsbn: string) => Promise<void>;
}

const EMPTY_DRAFT: Omit<BookDraft, 'shelf'> = {
  isbn: '',
  title: '',
  author: '',
  description: '',
  pageCount: 0,
  themes: [],
};

function csvRows(content: string): string[] {
  return content
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((row) => row.trim())
    .filter(Boolean)
    .map((row) => {
      const cell = row.match(/^"(.*)"$/)?.[1];
      return (cell ?? row).replace(/""/g, '"').trim();
    })
    .filter((row, index) => !(index === 0 && /^(isbn(?:-10|-13)?|ean)$/i.test(row)));
}

export default function BulkImportView({
  metadata,
  queue,
  syncStatus,
  syncError,
  onAddEntries,
  onRemoveIsbn,
  onClearQueue,
  existingIsbns,
  onSubmit,
}: Props) {
  const [manualInput, setManualInput] = useState('');
  const [feedback, setFeedback] = useState('');
  const [selectedIsbn, setSelectedIsbn] = useState<string | null>(null);
  const [batchIndex, setBatchIndex] = useState<number | null>(null);
  const [batchTotal, setBatchTotal] = useState(0);
  const [batchStep, setBatchStep] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupResult, setLookupResult] = useState<LookupResult | null>(null);
  const [lookupNotice, setLookupNotice] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const csvInput = useRef<HTMLInputElement>(null);
  const existingIsbnSet = new Set(existingIsbns.map((isbn) => normalizeIsbn(isbn)).filter(Boolean));

  useEffect(() => {
    if (!confirmClear) return;
    const timeout = window.setTimeout(() => setConfirmClear(false), 3000);
    return () => window.clearTimeout(timeout);
  }, [confirmClear]);

  useEffect(() => {
    if (!selectedIsbn) return;
    let active = true;
    void lookupIsbn(selectedIsbn)
      .then((result) => {
        if (!active) return;
        setLookupResult(result);
        setLookupNotice(
          result
            ? 'Informations trouvées. Vérifie et corrige si besoin avant d’enregistrer.'
            : 'ISBN introuvable dans les catalogues disponibles. Remplis les champs à la main.',
        );
      })
      .catch(() => {
        if (!active) return;
        setLookupResult(null);
        setLookupNotice('Recherche indisponible. Remplis les champs à la main.');
      })
      .finally(() => {
        if (active) setLookupBusy(false);
      });
    return () => {
      active = false;
    };
  }, [selectedIsbn]);

  async function addEntries(entries: string[]) {
    const batch = new Set<string>();
    let invalid = 0;
    let duplicates = 0;
    for (const entry of entries) {
      const isbn = normalizeIsbn(entry);
      if (!isbn) {
        if (entry.trim()) invalid += 1;
        continue;
      }
      if (batch.has(isbn) || queue.includes(isbn) || existingIsbnSet.has(isbn)) {
        duplicates += 1;
        continue;
      }
      batch.add(isbn);
    }

    if (batch.size > 0) {
      try {
        await onAddEntries([...batch]);
      } catch {
        setFeedback('Impossible de synchroniser les ISBN. Réessaie lorsque la connexion sera rétablie.');
        return;
      }
    }
    setFeedback(
      `${batch.size} ISBN ajouté${batch.size > 1 ? 's' : ''} à la file${duplicates ? `, ${duplicates} doublon${duplicates > 1 ? 's' : ''} ignoré${duplicates > 1 ? 's' : ''}` : ''}${invalid ? `, ${invalid} entrée${invalid > 1 ? 's' : ''} invalide${invalid > 1 ? 's' : ''}` : ''}.`,
    );
  }

  async function importFile(file: File) {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.csv') && file.type !== 'text/csv') {
      setFeedback('Sélectionne un fichier CSV (.csv).');
      return;
    }
    try {
      await addEntries(csvRows(await file.text()));
    } catch {
      setFeedback('Impossible de lire ce fichier CSV.');
    }
  }

  async function importCsv(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) await importFile(file);
  }

  function onDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(true);
  }

  function onDragLeave(event: DragEvent<HTMLDivElement>) {
    if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) return;
    setIsDragging(false);
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) void importFile(file);
  }

  function loadBook(isbn: string) {
    setSelectedIsbn(isbn);
    setLookupBusy(true);
    setLookupResult(null);
    setLookupNotice('');
  }

  function openBook(isbn: string) {
    setBatchIndex(null);
    setBatchTotal(0);
    setBatchStep(0);
    loadBook(isbn);
  }

  function startBatch() {
    if (queue.length === 0) return;
    setBatchIndex(0);
    setBatchTotal(queue.length);
    setBatchStep(1);
    loadBook(queue[0]);
  }

  function skipBatchBook() {
    if (batchIndex === null) return;
    const nextIndex = batchIndex + 1;
    if (nextIndex >= queue.length) {
      closeForm();
      return;
    }
    setBatchIndex(nextIndex);
    setBatchStep((current) => current + 1);
    loadBook(queue[nextIndex]);
  }

  function closeForm() {
    setSelectedIsbn(null);
    setBatchIndex(null);
    setBatchTotal(0);
    setBatchStep(0);
    setLookupBusy(false);
  }

  async function removeEntry(isbn: string) {
    try {
      await onRemoveIsbn(isbn);
    } catch {
      setFeedback('Impossible de retirer cet ISBN de la file synchronisée.');
    }
  }

  async function clearQueue() {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    setConfirmClear(false);
    try {
      await onClearQueue();
    } catch {
      setFeedback('Impossible de vider la file synchronisée.');
    }
  }

  const initial: BookDraft = {
    ...(lookupResult?.draft ?? { ...EMPTY_DRAFT, isbn: selectedIsbn ?? '' }),
    shelf: 'library',
  };

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Import de livres</h1>
        <p className="mt-1 text-sm text-muted">
          Ajoute des ISBN à la file, puis ouvre chaque fiche pour la vérifier avant son enregistrement.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <form
          className="space-y-3 rounded-lg border border-line bg-card p-4"
          onSubmit={(event) => {
            event.preventDefault();
            void addEntries(manualInput.split(/[,\r\n]+/));
            setManualInput('');
          }}
        >
          <label htmlFor="bulk-isbns" className="label">Saisie manuelle</label>
          <textarea
            id="bulk-isbns"
            className="input min-h-32 resize-y"
            placeholder={'9782070360024\n9780140328721'}
            value={manualInput}
            onChange={(event) => setManualInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
          />
          <button type="submit" className="btn-primary" disabled={!manualInput.trim()}>
            Ajouter à la file
          </button>
        </form>

        <div className="space-y-3 rounded-lg border border-line bg-card p-4">
          <p className="label">Importer un CSV à colonne unique</p>
          <input
            id="bulk-csv"
            ref={csvInput}
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            onChange={(event) => void importCsv(event)}
          />
          <div
            onDragOver={onDragOver}
            onDragLeave={onDragLeave}
            onDrop={onDrop}
            className={`flex min-h-32 flex-col items-center justify-center gap-2 rounded-md border border-dashed px-4 py-5 text-center transition-colors ${
              isDragging ? 'border-accent bg-[#00E054]/10' : 'border-[#2C3440] bg-[#1E242B]'
            }`}
          >
            <p className="text-sm text-white">Dépose ton fichier CSV ici</p>
            <p className="text-xs text-muted">Une colonne ISBN, avec ou sans en-tête.</p>
            <button type="button" className="btn-ghost text-xs" onClick={() => csvInput.current?.click()}>
              Parcourir
            </button>
          </div>
        </div>
      </div>

      {feedback && <p role="status" className="text-sm text-muted">{feedback}</p>}
      {syncError && <p role="alert" className="text-sm text-danger">Erreur de synchronisation : {syncError}</p>}

      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-medium">File d’import</h2>
          <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-3">
            <span className="text-xs text-muted" role="status" aria-live="polite">
              {syncStatus === 'loading' ? 'Chargement…' : syncStatus === 'saving' ? 'Sauvegarde…' : syncStatus === 'error' ? 'Non synchronisé' : 'Synchronisé'}
            </span>
            <span className="text-sm text-muted">{queue.length} ISBN</span>
            {queue.length > 0 && (
              <>
                <button type="button" className="btn-primary" onClick={startBatch}>
                  Commencer la validation
                </button>
                <button type="button" className="btn-ghost text-xs" onClick={() => void clearQueue()}>
                  <Trash2 size={14} />
                  {confirmClear ? 'Confirmer ?' : 'Vider la file'}
                </button>
              </>
            )}
          </div>
        </div>
        {queue.length === 0 ? (
          <div className="rounded-lg border border-dashed border-line px-6 py-12 text-center text-sm text-muted">
            La file est vide. Saisis des ISBN ou importe un fichier CSV.
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-5 md:grid-cols-7 lg:grid-cols-9 xl:grid-cols-11">
            {queue.map((isbn, index) => (
              <article key={isbn} className="relative">
                <button
                  type="button"
                  onClick={() => openBook(isbn)}
                  aria-label={`Vérifier le livre ISBN ${isbn}`}
                  className="flex aspect-[2/3] w-full flex-col items-center justify-center gap-3 overflow-hidden rounded-md border border-line bg-card p-2 text-center transition-colors hover:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <BookOpen size={24} className="text-accent" aria-hidden="true" />
                  <span className="break-all font-mono text-[10px] leading-4 text-white">{isbn}</span>
                </button>
                <span className="absolute left-1 top-1 rounded bg-ink/90 px-1.5 py-0.5 text-[10px] text-muted">
                  {index + 1}
                </span>
                <button
                  type="button"
                  aria-label={`Retirer l’ISBN ${isbn} de la file`}
                  onClick={() => void removeEntry(isbn)}
                  className="absolute right-1 top-1 rounded bg-ink/90 p-1 text-muted hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <X size={12} />
                </button>
              </article>
            ))}
          </div>
        )}
      </div>

      {selectedIsbn && (lookupBusy ? (
        <Modal title="Recherche du livre" onClose={closeForm}>
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted">
            <Loader2 className="animate-spin" size={18} /> Recherche des informations…
          </div>
        </Modal>
      ) : (
        <BookFormModal
          key={selectedIsbn}
          mode="create"
          metadata={metadata}
          initial={initial}
          externalCoverUrls={lookupResult?.coverUrls ?? []}
          lookupSources={lookupResult?.sources}
          notice={lookupNotice}
          onCancel={closeForm}
          batchProgress={batchIndex === null ? undefined : { current: batchStep, total: batchTotal }}
          onSkip={batchIndex === null ? undefined : skipBatchBook}
          onSubmit={async (draft, cover) => {
            await onSubmit(draft, cover, selectedIsbn);
            const remaining = queue.filter((isbn) => isbn !== selectedIsbn);
            if (batchIndex === null || remaining.length === 0) {
              closeForm();
              return;
            }
            const wrapped = batchIndex >= remaining.length;
            const nextIndex = wrapped ? 0 : batchIndex;
            setBatchIndex(nextIndex);
            setBatchStep((current) => (wrapped ? 1 : current + 1));
            loadBook(remaining[nextIndex]);
          }}
        />
      ))}
    </section>
  );
}

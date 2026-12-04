import { useState } from 'react';
import type { FormEvent } from 'react';
import { Loader2, Search } from 'lucide-react';
import type { BookDraft, LookupResult, Shelf } from '../types';
import type { LibraryMetadata } from '../hooks/useLibraryMetadata';
import { lookupIsbn, normalizeIsbn } from '../services/bookApi';
import Modal from './Modal';
import BookFormModal from './BookFormModal';

interface Props {
  metadata: LibraryMetadata;
  defaultShelf: Shelf;
  onSubmit: (draft: BookDraft, cover: Blob | null) => Promise<void>;
  onClose: () => void;
}

export default function AddBookModal({ metadata, defaultShelf, onSubmit, onClose }: Props) {
  const [step, setStep] = useState<'isbn' | 'form'>('isbn');
  const [isbnInput, setIsbnInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [initial, setInitial] = useState<BookDraft>({
    isbn: '',
    title: '',
    author: '',
    description: '',
    pageCount: 0,
    themes: [],
    shelf: defaultShelf,
  });
  const [coverUrls, setCoverUrls] = useState<string[]>([]);
  const [lookupSources, setLookupSources] = useState<LookupResult['sources']>();
  const [notice, setNotice] = useState('');

  async function search(e: FormEvent) {
    e.preventDefault();
    const isbn = normalizeIsbn(isbnInput);
    if (!isbn) {
      setError('ISBN invalide : 10 ou 13 chiffres (le dernier caractère d’un ISBN-10 peut être X).');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await lookupIsbn(isbn);
      if (result) {
        setInitial({ ...result.draft, shelf: defaultShelf });
        setCoverUrls(result.coverUrls);
        setLookupSources(result.sources);
        setNotice('Informations trouvées dans plusieurs catalogues. Vérifie et corrige si besoin avant d’enregistrer.');
      } else {
        setInitial((prev) => ({ ...prev, isbn }));
        setCoverUrls([]);
        setLookupSources(undefined);
        setNotice('ISBN introuvable dans les catalogues disponibles. Remplis les champs à la main.');
      }
      setStep('form');
    } finally {
      setBusy(false);
    }
  }

  function manual() {
    setInitial((prev) => ({ ...prev, isbn: normalizeIsbn(isbnInput) ?? isbnInput.trim() }));
    setCoverUrls([]);
    setLookupSources(undefined);
    setNotice('');
    setStep('form');
  }

  if (step === 'form') {
    return (
      <BookFormModal
        mode="create"
        metadata={metadata}
        initial={initial}
        externalCoverUrls={coverUrls}
        lookupSources={lookupSources}
        notice={notice}
        onSubmit={onSubmit}
        onCancel={() => setStep('isbn')}
      />
    );
  }

  return (
    <Modal title="Ajouter un livre" onClose={onClose}>
      <form onSubmit={search} className="space-y-4">
        <div>
          <label className="label" htmlFor="add-isbn">ISBN-10, ISBN-13 ou EAN</label>
          <input
            id="add-isbn"
            className="input"
            inputMode="numeric"
            placeholder="9782070360024"
            autoFocus
            value={isbnInput}
            onChange={(e) => setIsbnInput(e.target.value)}
          />
        </div>
        {error && <p className="text-sm text-danger">{error}</p>}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button type="button" className="text-sm text-muted underline hover:text-white" onClick={manual}>
            Saisir à la main
          </button>
          <button type="submit" className="btn-primary" disabled={busy || isbnInput.trim() === ''}>
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
            Rechercher
          </button>
        </div>
      </form>
    </Modal>
  );
}

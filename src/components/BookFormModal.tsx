import { useEffect, useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import { Loader2, Upload, X } from 'lucide-react';
import type { BookDraft, Shelf } from '../types';
import { CoverFetchError, compressToWebp, fetchBestCover } from '../utils/imageCompressor';
import Modal from './Modal';

interface Props {
  mode: 'create' | 'edit';
  initial: BookDraft;
  /** Couverture déjà stockée (mode édition). */
  existingCoverUrl?: string;
  /** Couvertures proposées par les APIs (mode création). */
  externalCoverUrls?: string[];
  notice?: string;
  onSubmit: (draft: BookDraft, cover: Blob | null) => Promise<void>;
  onCancel: () => void;
}

const SHELVES: { id: Shelf; label: string }[] = [
  { id: 'library', label: 'Bibliothèque' },
  { id: 'wishlist', label: 'Liste de souhaits' },
];

export default function BookFormModal({
  mode,
  initial,
  existingCoverUrl = '',
  externalCoverUrls = [],
  notice,
  onSubmit,
  onCancel,
}: Props) {
  const [title, setTitle] = useState(initial.title);
  const [author, setAuthor] = useState(initial.author);
  const [isbn, setIsbn] = useState(initial.isbn);
  const [description, setDescription] = useState(initial.description);
  const [pageCount, setPageCount] = useState(initial.pageCount > 0 ? String(initial.pageCount) : '');
  const [themes, setThemes] = useState<string[]>(initial.themes);
  const [themeInput, setThemeInput] = useState('');
  const [shelf, setShelf] = useState<Shelf>(initial.shelf);

  const [file, setFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [dropExternal, setDropExternal] = useState(false);
  const [previewBroken, setPreviewBroken] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [coverError, setCoverError] = useState<string | null>(null);

  useEffect(() => {
    if (!file) {
      setFilePreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setFilePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const externalPreview = mode === 'create' && !dropExternal ? externalCoverUrls[0] || null : null;
  const previewSrc = filePreview ?? externalPreview ?? (existingCoverUrl || null);
  const showPreview = previewSrc !== null && !(previewSrc === externalPreview && previewBroken);

  function commitTheme(raw: string): string[] {
    const t = raw.trim().replace(/,+$/, '').trim();
    if (!t) return themes;
    const next = themes.some((x) => x.toLowerCase() === t.toLowerCase()) ? themes : [...themes, t];
    setThemes(next);
    setThemeInput('');
    return next;
  }

  function onThemeKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      commitTheme(themeInput);
    } else if (e.key === 'Backspace' && !themeInput && themes.length > 0) {
      setThemes(themes.slice(0, -1));
    }
  }

  async function submit(skipCover = false) {
    if (!title.trim()) {
      setError('Le titre est obligatoire.');
      return;
    }
    const pages = pageCount.trim() === '' ? 0 : Number(pageCount);
    if (!Number.isInteger(pages) || pages < 0) {
      setError('Le nombre de pages doit être un entier positif ou nul.');
      return;
    }
    const draft: BookDraft = {
      isbn: isbn.replace(/[\s-]/g, '').toUpperCase(),
      title: title.trim(),
      author: author.trim(),
      description: description.trim(),
      pageCount: pages,
      themes: commitTheme(themeInput),
      shelf,
    };

    setBusy(true);
    setError(null);
    setCoverError(null);
    try {
      let cover: Blob | null = null;
      if (file) {
        cover = await compressToWebp(file);
      } else if (mode === 'create' && !dropExternal && !skipCover && externalCoverUrls.length > 0) {
        try {
          cover = await compressToWebp(await fetchBestCover(externalCoverUrls));
        } catch (e) {
          if (e instanceof CoverFetchError) {
            setCoverError(e.message);
            return;
          }
          throw e;
        }
      }
      await onSubmit(draft, cover);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Une erreur est survenue.');
    } finally {
      setBusy(false);
    }
  }

  function handleForm(e: FormEvent) {
    e.preventDefault();
    void submit(false);
  }

  return (
    <Modal wide title={mode === 'create' ? 'Vérifier et enregistrer' : 'Modifier le livre'} onClose={onCancel}>
      <form onSubmit={handleForm} className="space-y-5">
        {notice && <p className="rounded-md border border-line bg-ink px-3 py-2 text-sm text-muted">{notice}</p>}

        <div className="grid gap-5 sm:grid-cols-[170px_1fr]">
          <div className="space-y-2">
            <div className="flex aspect-[2/3] w-full max-w-[170px] items-center justify-center overflow-hidden rounded-md border border-line bg-ink">
              {showPreview ? (
                <img
                  src={previewSrc ?? undefined}
                  alt="Aperçu de la couverture"
                  referrerPolicy="no-referrer"
                  onError={() => setPreviewBroken(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="px-2 text-center text-xs text-muted">Pas de couverture</span>
              )}
            </div>
            <label className="btn-ghost w-full max-w-[170px] cursor-pointer text-xs">
              <Upload size={14} />
              {mode === 'edit' ? 'Remplacer l’image' : 'Choisir une image'}
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => {
                  setFile(e.target.files?.[0] ?? null);
                  setCoverError(null);
                }}
              />
            </label>
            {file && (
              <button type="button" className="text-xs text-muted underline hover:text-white" onClick={() => setFile(null)}>
                Annuler ce fichier
              </button>
            )}
            {mode === 'create' && !file && externalCoverUrls.length > 0 && !dropExternal && (
              <button type="button" className="block text-xs text-muted underline hover:text-white" onClick={() => setDropExternal(true)}>
                Ne pas utiliser cette couverture
              </button>
            )}
          </div>

          <div className="space-y-4">
            <div>
              <label className="label" htmlFor="f-title">Titre *</label>
              <input id="f-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="f-author">Auteur</label>
                <input id="f-author" className="input" value={author} onChange={(e) => setAuthor(e.target.value)} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label" htmlFor="f-isbn">ISBN</label>
                  <input id="f-isbn" className="input" value={isbn} onChange={(e) => setIsbn(e.target.value)} />
                </div>
                <div>
                  <label className="label" htmlFor="f-pages">Pages</label>
                  <input id="f-pages" inputMode="numeric" className="input" value={pageCount} onChange={(e) => setPageCount(e.target.value)} />
                </div>
              </div>
            </div>
            <div>
              <label className="label" htmlFor="f-desc">Description</label>
              <textarea id="f-desc" className="input min-h-[110px] resize-y" value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="f-themes">Thèmes (Entrée ou virgule pour ajouter)</label>
              <div className="input flex flex-wrap items-center gap-1.5 py-1.5">
                {themes.map((t) => (
                  <span key={t} className="chip">
                    {t}
                    <button type="button" aria-label={`Retirer ${t}`} onClick={() => setThemes(themes.filter((x) => x !== t))}>
                      <X size={12} />
                    </button>
                  </span>
                ))}
                <input
                  id="f-themes"
                  className="min-w-[8rem] flex-1 bg-transparent py-1 text-sm outline-none placeholder:text-muted/70"
                  value={themeInput}
                  onChange={(e) => setThemeInput(e.target.value)}
                  onKeyDown={onThemeKey}
                  onBlur={() => commitTheme(themeInput)}
                />
              </div>
            </div>
            <fieldset>
              <legend className="label">Ajouter dans</legend>
              <div className="inline-flex rounded-md border border-line p-0.5">
                {SHELVES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    aria-pressed={shelf === s.id}
                    onClick={() => setShelf(s.id)}
                    className={`rounded px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                      shelf === s.id ? 'bg-accent text-ink' : 'text-muted hover:text-white'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </fieldset>
          </div>
        </div>

        {coverError && (
          <div className="rounded-md border border-ember/50 bg-ember/10 px-3 py-2 text-sm text-ember">{coverError}</div>
        )}
        {error && <p className="text-sm text-danger">{error}</p>}

        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={onCancel}>Annuler</button>
          {coverError && (
            <button type="button" className="btn-ghost" disabled={busy} onClick={() => void submit(true)}>
              Enregistrer sans couverture
            </button>
          )}
          <button type="submit" className="btn-primary" disabled={busy}>
            {busy && <Loader2 size={16} className="animate-spin" />}
            {mode === 'create' ? 'Enregistrer le livre' : 'Enregistrer'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

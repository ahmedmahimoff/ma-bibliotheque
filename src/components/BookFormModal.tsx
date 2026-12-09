import { useEffect, useRef, useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import { Loader2, Upload, X } from 'lucide-react';
import type { BookDraft, LookupResult, PurchaseLinkPreview, Shelf } from '../types';
import type { LibraryMetadata } from '../hooks/useLibraryMetadata';
import { CoverFetchError, compressToWebp, fetchBestCover } from '../utils/imageCompressor';
import { normaliserAuteur, normaliserListeThemes, normaliserTheme, stripAccents } from '../utils/normalizers';
import { fetchLinkPreview } from '../services/linkPreviewService';
import Modal from './Modal';
import PurchaseLinkCard from './PurchaseLinkCard';

interface Props {
  mode: 'create' | 'edit';
  metadata: LibraryMetadata;
  initial: BookDraft;
  batchProgress?: { current: number; total: number };
  onSkip?: () => void;
  /** Couverture déjà stockée (mode édition). */
  existingCoverUrl?: string;
  /** Couvertures proposées par les APIs (mode création). */
  externalCoverUrls?: string[];
  /** Provenance des champs pré-remplis par une recherche ISBN. */
  lookupSources?: LookupResult['sources'];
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
  metadata,
  initial,
  batchProgress,
  onSkip,
  existingCoverUrl = '',
  externalCoverUrls = [],
  lookupSources,
  notice,
  onSubmit,
  onCancel,
}: Props) {
  const [title, setTitle] = useState(initial.title);
  const [author, setAuthor] = useState(initial.author);
  const [isbn, setIsbn] = useState(initial.isbn);
  const [description, setDescription] = useState(initial.description);
  const [pageCount, setPageCount] = useState(initial.pageCount > 0 ? String(initial.pageCount) : '');
  const [themes, setThemes] = useState<string[]>(() => normaliserListeThemes(initial.themes));
  const [themeInput, setThemeInput] = useState('');
  const [shelf, setShelf] = useState<Shelf>(initial.shelf);
  const [purchaseUrl, setPurchaseUrl] = useState(initial.purchaseLink?.url ?? '');
  const [purchaseTitle, setPurchaseTitle] = useState(initial.purchaseLink?.title ?? '');
  const [purchasePreview, setPurchasePreview] = useState<PurchaseLinkPreview | undefined>(initial.purchaseLink);
  const [previewLoading, setPreviewLoading] = useState(false);
  const requestId = useRef(0);
  const purchaseTitleTouched = useRef(Boolean(initial.purchaseLink));

  const [file, setFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [dropExternal, setDropExternal] = useState(false);
  const [previewBroken, setPreviewBroken] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [coverError, setCoverError] = useState<string | null>(null);
  const [googleSearchError, setGoogleSearchError] = useState<string | null>(null);
  const [clipboardFeedback, setClipboardFeedback] = useState<{ message: string; error: boolean } | null>(null);
  const clipboardFeedbackTimeout = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!file) {
      setFilePreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setFilePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(
    () => () => {
      if (clipboardFeedbackTimeout.current !== undefined) {
        window.clearTimeout(clipboardFeedbackTimeout.current);
      }
    },
    [],
  );

  useEffect(() => {
    const url = purchaseUrl.trim();
    const request = ++requestId.current;
    if (!url) {
      setPurchasePreview(undefined);
      setPurchaseTitle('');
      setPreviewLoading(false);
      return;
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(url);
    } catch {
      setPurchasePreview(undefined);
      setPreviewLoading(false);
      return;
    }
    if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
      setPurchasePreview(undefined);
      setPreviewLoading(false);
      return;
    }

    const timeout = window.setTimeout(() => {
      setPreviewLoading(true);
      void fetchLinkPreview(url)
        .then((preview) => {
          if (request !== requestId.current) return;
          setPurchasePreview(preview);
          if (!purchaseTitleTouched.current) setPurchaseTitle(preview.title);
        })
        .finally(() => {
          if (request === requestId.current) setPreviewLoading(false);
        });
    }, 500);
    return () => window.clearTimeout(timeout);
  }, [purchaseUrl]);

  const externalPreview = mode === 'create' && !dropExternal ? externalCoverUrls[0] || null : null;
  const previewSrc = filePreview ?? externalPreview ?? (existingCoverUrl || null);
  const showPreview = previewSrc !== null && !(previewSrc === externalPreview && previewBroken);
  const showPurchaseLink = shelf === 'wishlist' || Boolean(initial.purchaseLink);
  const activePurchasePreview =
    purchasePreview && purchasePreview.url === purchaseUrl.trim()
      ? { ...purchasePreview, title: purchaseTitle.trim() || purchasePreview.title }
      : undefined;
  const sourceLabels: { key: keyof NonNullable<LookupResult['sources']>; label: string }[] = [
    { key: 'cover', label: 'cover' },
    { key: 'title', label: 'titre' },
    { key: 'author', label: 'author' },
    { key: 'description', label: 'desc' },
    { key: 'pageCount', label: 'pages' },
    { key: 'themes', label: 'themes' },
  ];
  const provenance = sourceLabels
    .filter(({ key }) => lookupSources?.[key])
    .map(({ key, label }) => `${label}: ${lookupSources?.[key]}`)
    .join('; ');
  const authorQuery = author.slice(author.lastIndexOf(',') + 1).trim();
  const normalizedAuthorQuery = stripAccents(authorQuery).toLowerCase();
  const authorSuggestions = normalizedAuthorQuery
    ? metadata.authors
        .filter((candidate) => stripAccents(candidate).toLowerCase().includes(normalizedAuthorQuery))
        .sort((a, b) => {
          const aNormalized = stripAccents(a).toLowerCase();
          const bNormalized = stripAccents(b).toLowerCase();
          const aStarts = aNormalized.startsWith(normalizedAuthorQuery);
          const bStarts = bNormalized.startsWith(normalizedAuthorQuery);
          if (aStarts !== bStarts) return aStarts ? -1 : 1;
          const countDifference =
            (metadata.authorCounts.get(b) ?? 0) - (metadata.authorCounts.get(a) ?? 0);
          return countDifference || a.localeCompare(b, 'fr');
        })
        .slice(0, 6)
    : [];
  const normalizedThemeQuery = stripAccents(themeInput.trim()).toLowerCase();
  const existingThemes = new Set(themes.map(normaliserTheme));
  const themeSuggestions = normalizedThemeQuery
    ? metadata.themes
        .filter(
          (theme) =>
            !existingThemes.has(theme) &&
            stripAccents(theme).toLowerCase().includes(normalizedThemeQuery),
        )
        .sort((a, b) => {
          const countDifference =
            (metadata.themeCounts.get(b) ?? 0) - (metadata.themeCounts.get(a) ?? 0);
          return countDifference || a.localeCompare(b, 'fr');
        })
        .slice(0, 6)
    : [];

  function searchGoogle() {
    const trimmedTitle = title.trim();
    const trimmedAuthor = author.trim();
    if (!trimmedTitle && !trimmedAuthor) {
      setGoogleSearchError('Veuillez renseigner au moins le titre ou l’auteur avant de rechercher.');
      return;
    }

    setGoogleSearchError(null);
    const query = [trimmedTitle, trimmedAuthor, 'résumé 4eme de couverture'].filter(Boolean).join(' ');
    window.open(
      `https://www.google.com/search?q=${encodeURIComponent(query)}`,
      '_blank',
      'noopener,noreferrer',
    );
  }

  async function pasteDescription() {
    if (clipboardFeedbackTimeout.current !== undefined) {
      window.clearTimeout(clipboardFeedbackTimeout.current);
    }
    setClipboardFeedback(null);
    try {
      setDescription((await navigator.clipboard.readText()).trim());
      setClipboardFeedback({ message: 'Collé ✓', error: false });
      clipboardFeedbackTimeout.current = window.setTimeout(() => {
        setClipboardFeedback(null);
        clipboardFeedbackTimeout.current = undefined;
      }, 2000);
    } catch {
      setClipboardFeedback({
        message: 'Accès au presse-papiers refusé.',
        error: true,
      });
    }
  }

  function commitTheme(raw: string): string[] {
    const t = normaliserTheme(raw.replace(/,+$/, ''));
    if (!t) return themes;
    const next = normaliserListeThemes([...themes, t]);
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
    let resolvedPurchaseLink: PurchaseLinkPreview | undefined;
    const trimmedPurchaseUrl = purchaseUrl.trim();
    if (trimmedPurchaseUrl) {
      try {
        const parsedUrl = new URL(trimmedPurchaseUrl);
        if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
          throw new Error('Seules les adresses HTTP et HTTPS sont acceptées.');
        }
        const preview =
          purchasePreview?.url === trimmedPurchaseUrl
            ? purchasePreview
            : await fetchLinkPreview(trimmedPurchaseUrl);
        resolvedPurchaseLink = {
          ...preview,
          title: purchaseTitleTouched.current ? purchaseTitle.trim() || preview.title : preview.title,
        };
      } catch (e) {
        setError(e instanceof Error ? e.message : 'URL invalide.');
        return;
      }
    }

    const draft: BookDraft = {
      isbn: isbn.replace(/[\s-]/g, '').toUpperCase(),
      title: title.trim(),
      author: normaliserAuteur(author),
      description: description.trim(),
      pageCount: pages,
      themes: normaliserListeThemes(commitTheme(themeInput)),
      shelf,
      purchaseLink: resolvedPurchaseLink,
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
        {batchProgress && (
          <p className="rounded-md border border-line bg-ink px-3 py-2 text-sm text-muted">
            Validation en cours : {batchProgress.current} / {batchProgress.total}
          </p>
        )}
        {notice && <p className="rounded-md border border-line bg-ink px-3 py-2 text-sm text-muted">{notice}</p>}
        {provenance && (
          <p className="rounded-md border border-[#2C3440] bg-[#14181C] px-3 py-2 font-mono text-xs text-[#99AABB]">
            [{provenance}]
          </p>
        )}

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
              <input
                id="f-title"
                className="input"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setGoogleSearchError(null);
                }}
                autoFocus
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="relative">
                <label className="label" htmlFor="f-author">Auteur</label>
                <input
                  id="f-author"
                  className="input"
                  value={author}
                  onChange={(e) => {
                    setAuthor(e.target.value);
                    setGoogleSearchError(null);
                  }}
                  onBlur={() => setAuthor(normaliserAuteur(author))}
                />
                {authorSuggestions.length > 0 && (
                  <ul className="absolute z-20 mt-1 max-h-48 w-full overflow-y-auto rounded border border-[#2C3440] bg-[#1E242B] shadow-lg">
                    {authorSuggestions.map((suggestion) => (
                      <li key={suggestion}>
                        <button
                          type="button"
                          className="w-full px-3 py-2 text-left text-sm text-white hover:bg-[#2C3440]"
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => {
                            const prefix = author.slice(0, author.lastIndexOf(',') + 1);
                            setAuthor(`${prefix}${prefix ? ' ' : ''}${suggestion}`);
                          }}
                        >
                          {suggestion}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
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
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <button type="button" className="btn-ghost text-xs" onClick={searchGoogle}>
                  Rechercher sur Google
                </button>
                <button type="button" className="btn-ghost text-xs" onClick={() => void pasteDescription()}>
                  Coller
                </button>
                {clipboardFeedback && (
                  <span className={`text-xs ${clipboardFeedback.error ? 'text-red-400' : 'text-muted'}`}>
                    {clipboardFeedback.message}
                  </span>
                )}
              </div>
              {googleSearchError && <p className="mt-1 text-xs text-red-400">{googleSearchError}</p>}
            </div>
            <div>
              <label className="label" htmlFor="f-themes">Thèmes (Entrée ou virgule pour ajouter)</label>
              <div className="relative input flex flex-wrap items-center gap-1.5 py-1.5">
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
                {themeSuggestions.length > 0 && (
                  <ul className="absolute left-0 top-full z-20 mt-1 max-h-48 w-full overflow-y-auto rounded border border-[#2C3440] bg-[#1E242B] shadow-lg">
                    {themeSuggestions.map((suggestion) => (
                      <li key={suggestion}>
                        <button
                          type="button"
                          className="w-full px-3 py-2 text-left text-sm text-white hover:bg-[#2C3440]"
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => commitTheme(suggestion)}
                        >
                          {suggestion}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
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
            {showPurchaseLink && (
              <section className="space-y-2 border-t border-line pt-4">
                <label className="label" htmlFor="f-purchase-link">Lien en ligne (optionnel)</label>
                <div className="flex gap-2">
                  <input
                    id="f-purchase-link"
                    type="url"
                    className="input min-w-0"
                    placeholder="https://www.fnac.com/..."
                    value={purchaseUrl}
                    onChange={(event) => {
                      purchaseTitleTouched.current = false;
                      setPurchaseUrl(event.target.value);
                    }}
                  />
                  {purchaseUrl && (
                    <button
                      type="button"
                      className="btn-ghost flex-shrink-0 px-3"
                      aria-label="Effacer le lien"
                      title="Effacer le lien"
                      onClick={() => {
                        purchaseTitleTouched.current = false;
                        setPurchaseUrl('');
                      }}
                    >
                      <X size={16} />
                    </button>
                  )}
                </div>
                {previewLoading && (
                  <p className="flex items-center gap-2 text-xs text-muted">
                    <Loader2 size={13} className="animate-spin" />
                    Récupération de l’aperçu du lien...
                  </p>
                )}
                {activePurchasePreview && (
                  <div className="space-y-2">
                    <label className="label" htmlFor="f-purchase-title">Libellé de l’aperçu</label>
                    <input
                      id="f-purchase-title"
                      className="input"
                      value={purchaseTitle}
                      onChange={(event) => {
                        purchaseTitleTouched.current = true;
                        setPurchaseTitle(event.target.value);
                      }}
                    />
                    <PurchaseLinkCard
                      purchaseLink={activePurchasePreview}
                      fallbackCoverUrl={showPreview ? previewSrc ?? undefined : undefined}
                    />
                  </div>
                )}
              </section>
            )}
          </div>
        </div>

        {coverError && (
          <div className="rounded-md border border-ember/50 bg-ember/10 px-3 py-2 text-sm text-ember">{coverError}</div>
        )}
        {error && <p className="text-sm text-danger">{error}</p>}

        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={onCancel}>Annuler</button>
          {onSkip && (
            <button type="button" className="btn-ghost" disabled={busy} onClick={onSkip}>
              Passer
            </button>
          )}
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

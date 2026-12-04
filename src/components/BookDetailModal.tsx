import { useState } from 'react';
import { ArrowRight, Loader2, Pencil, Trash2, User } from 'lucide-react';
import { STATUS_LABELS } from '../types';
import type { Book, Loan, ReadingStatus } from '../types';
import type { BookPatch } from '../services/bookService';
import { formatDate } from '../utils/dates';
import { progressPct } from '../utils/progress';
import Modal from './Modal';
import PurchaseLinkCard from './PurchaseLinkCard';

interface Props {
  book: Book;
  loan?: Loan;
  isAdmin: boolean;
  onClose: () => void;
  onSaveReading: (patch: BookPatch) => Promise<void>;
  onEdit: () => void;
  onMove: () => Promise<void>;
  onLend: () => void;
  onDelete: () => Promise<void>;
  onThemeClick: (theme: string) => void;
}

const STATUSES: ReadingStatus[] = ['unread', 'reading', 'read'];

function ProgressBar({ pct }: { pct: number }) {
  return (
    <div
      className="h-2 w-full overflow-hidden rounded-full bg-ink"
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${pct}%` }} />
    </div>
  );
}

export default function BookDetailModal({
  book,
  loan,
  isAdmin,
  onClose,
  onSaveReading,
  onEdit,
  onMove,
  onLend,
  onDelete,
  onThemeClick,
}: Props) {
  const [status, setStatus] = useState<ReadingStatus>(book.readingStatus);
  const [page, setPage] = useState(book.currentPage);
  const [review, setReview] = useState(book.review);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dirty = status !== book.readingStatus || page !== book.currentPage || review !== book.review;
  const livePage = isAdmin ? page : book.currentPage;
  const pct = progressPct(livePage, book.pageCount);

  async function save() {
    setSaving(true);
    setError(null);
    const max = book.pageCount > 0 ? book.pageCount : Number.MAX_SAFE_INTEGER;
    const nextPage =
      status === 'unread' ? 0 : status === 'read' && book.pageCount > 0 ? book.pageCount : Math.min(Math.max(0, page), max);
    const nextReview = review.trim();
    try {
      await onSaveReading({ readingStatus: status, currentPage: nextPage, review: nextReview });
      setPage(nextPage);
      setReview(nextReview);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Enregistrement impossible.');
    } finally {
      setSaving(false);
    }
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    try {
      await action();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal wide onClose={onClose} title={undefined}>
      <div className="grid gap-6 sm:grid-cols-[220px_1fr]">
        <div>
          <div className="aspect-[2/3] w-full max-w-[220px] overflow-hidden rounded-md border border-line bg-ink">
            {book.coverUrl ? (
              <img src={book.coverUrl} alt={`Couverture de ${book.title}`} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full items-center justify-center p-4 text-center text-sm text-muted">Pas de couverture</div>
            )}
          </div>
        </div>

        <div className="min-w-0 space-y-5">
          <div>
            <h3 className="text-2xl font-semibold leading-tight">{book.title}</h3>
            {book.author && <p className="mt-1 text-muted">{book.author}</p>}
            <p className="mt-2 text-xs text-muted">
              {book.isbn && <>ISBN {book.isbn}</>}
              {book.isbn && book.pageCount > 0 && ' · '}
              {book.pageCount > 0 && <>{book.pageCount} pages</>}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {book.shelf === 'wishlist' && <span className="chip border-ember/50 text-ember">Liste de souhaits</span>}
            {book.activeLoanId && <span className="chip border-ember/50 text-ember">Actuellement prêté</span>}
            {book.themes.map((t) => (
              <button key={t} type="button" className="chip transition-colors hover:border-accent hover:text-accent" onClick={() => onThemeClick(t)}>
                {t}
              </button>
            ))}
          </div>

          {isAdmin && loan && !loan.returnedAt && (
            <p className="flex items-center gap-2 rounded-md border border-line bg-ink px-3 py-2 text-sm text-muted">
              <User size={14} />
              Prêté à <span className="text-white">{loan.borrowerName}</span> · retour prévu le {formatDate(loan.dueDate)}
            </p>
          )}

          <p className="whitespace-pre-line text-sm leading-relaxed text-muted">
            {book.description || 'Pas de résumé.'}
          </p>

          {book.purchaseLink && (
            <section className="space-y-2">
              <h4 className="text-sm font-semibold">Lien en ligne</h4>
              <PurchaseLinkCard purchaseLink={book.purchaseLink} fallbackCoverUrl={book.coverUrl} />
            </section>
          )}

          {/* Suivi de lecture */}
          <section className="space-y-3 rounded-lg border border-line bg-ink p-4">
            <h4 className="text-sm font-semibold">Lecture</h4>
            {isAdmin ? (
              <div className="inline-flex rounded-md border border-line p-0.5" role="group" aria-label="Statut de lecture">
                {STATUSES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={status === s}
                    onClick={() => setStatus(s)}
                    className={`rounded px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                      status === s ? 'bg-accent text-ink' : 'text-muted hover:text-white'
                    }`}
                  >
                    {STATUS_LABELS[s]}
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-sm">{STATUS_LABELS[book.readingStatus]}</p>
            )}

            {(isAdmin ? status : book.readingStatus) === 'reading' && (
              <div className="space-y-2">
                {isAdmin ? (
                  <div className="flex items-center gap-2 text-sm">
                    <label htmlFor="current-page" className="text-muted">Page actuelle</label>
                    <input
                      id="current-page"
                      type="number"
                      min={0}
                      max={book.pageCount > 0 ? book.pageCount : undefined}
                      className="input w-24"
                      value={page}
                      onChange={(e) => setPage(Math.max(0, Number(e.target.value) || 0))}
                    />
                    {book.pageCount > 0 && <span className="text-muted">/ {book.pageCount}</span>}
                  </div>
                ) : (
                  book.pageCount > 0 && <p className="text-sm text-muted">Page {book.currentPage} / {book.pageCount}</p>
                )}
                {book.pageCount > 0 && (
                  <>
                    <ProgressBar pct={pct} />
                    <p className="text-xs text-muted">{pct} %</p>
                  </>
                )}
              </div>
            )}
          </section>

          {/* Critique */}
          <section className="space-y-2">
            <h4 className="text-sm font-semibold">Critique</h4>
            {isAdmin ? (
              <textarea
                className="input min-h-[110px] resize-y"
                placeholder="Ton avis sur ce livre…"
                value={review}
                onChange={(e) => setReview(e.target.value)}
              />
            ) : (
              <p className="whitespace-pre-line text-sm leading-relaxed text-muted">
                {book.review || 'Pas encore de critique.'}
              </p>
            )}
          </section>

          {error && <p className="text-sm text-danger">{error}</p>}

          {isAdmin && (
            <div className="space-y-3 border-t border-line pt-4">
              {dirty && (
                <button type="button" className="btn-primary" disabled={saving} onClick={save}>
                  {saving && <Loader2 size={16} className="animate-spin" />}
                  Enregistrer les modifications
                </button>
              )}
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn-ghost" onClick={onEdit}>
                  <Pencil size={14} />
                  Modifier toutes les infos
                </button>
                {book.shelf === 'wishlist' && (
                  <button type="button" className="btn-ghost" disabled={busy} onClick={() => run(onMove)}>
                    <ArrowRight size={14} />
                    Déplacer vers Ma Bibliothèque
                  </button>
                )}
                {book.shelf === 'library' && !book.activeLoanId && (
                  <button type="button" className="btn-ghost" onClick={onLend}>
                    <User size={14} />
                    Prêter ce livre
                  </button>
                )}
                <button type="button" className="btn-danger" disabled={busy} onClick={() => run(onDelete)}>
                  <Trash2 size={14} />
                  Supprimer
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}

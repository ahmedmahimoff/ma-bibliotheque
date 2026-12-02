import { useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import type { Book, Loan } from '../types';
import { daysBetween, formatDate, plural, todayStr } from '../utils/dates';
import { normalize } from '../utils/filters';

interface Props {
  loans: Loan[];
  books: Book[];
  query: string;
  onReturn: (loan: Loan) => Promise<void>;
  onOpenBook: (id: string) => void;
}

function Thumb({ book, onOpen }: { book?: Book; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      disabled={!book}
      aria-label="Ouvrir la fiche du livre"
      className="aspect-[2/3] w-11 shrink-0 overflow-hidden rounded border border-line bg-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      {book?.coverUrl && <img src={book.coverUrl} alt="" loading="lazy" className="h-full w-full object-cover" />}
    </button>
  );
}

export default function LoansView({ loans, books, query, onReturn, onOpenBook }: Props) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const today = todayStr();
  const byId = useMemo(() => new Map(books.map((b) => [b.id, b])), [books]);

  const { active, history } = useMemo(() => {
    const q = normalize(query);
    const match = (l: Loan) => !q || normalize(`${l.bookTitle} ${l.borrowerName}`).includes(q);
    return {
      active: loans.filter((l) => !l.returnedAt && match(l)).sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
      history: loans
        .filter((l) => l.returnedAt && match(l))
        .sort((a, b) => (b.returnedAt ?? '').localeCompare(a.returnedAt ?? '')),
    };
  }, [loans, query]);

  async function giveBack(loan: Loan) {
    setBusyId(loan.id);
    try {
      await onReturn(loan);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-10">
      <section>
        <h2 className="mb-3 text-lg font-semibold">Prêts en cours <span className="text-sm font-normal text-muted">{active.length}</span></h2>
        {active.length === 0 ? (
          <p className="rounded-lg border border-dashed border-line px-6 py-10 text-center text-sm text-muted">
            Aucun livre prêté pour le moment. Ouvre la fiche d’un livre pour le prêter.
          </p>
        ) : (
          <ul className="space-y-2">
            {active.map((loan) => {
              const lateDays = daysBetween(loan.dueDate, today);
              const left = -lateDays;
              return (
                <li key={loan.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-line bg-card p-3">
                  <Thumb book={byId.get(loan.bookId)} onOpen={() => onOpenBook(loan.bookId)} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{loan.bookTitle}</p>
                    <p className="text-sm text-muted">
                      Emprunté par <span className="text-white">{loan.borrowerName}</span> le {formatDate(loan.borrowedAt)}
                    </p>
                    <p className="text-xs text-muted">Retour prévu le {formatDate(loan.dueDate)}</p>
                  </div>
                  {lateDays > 0 ? (
                    <span className="rounded-full border border-danger/40 bg-danger/15 px-2.5 py-1 text-xs font-semibold text-danger">
                      En retard de {plural(lateDays, 'jour', 'jours')}
                    </span>
                  ) : (
                    <span className="rounded-full border border-line px-2.5 py-1 text-xs text-muted">
                      {left === 0 ? 'À rendre aujourd’hui' : `À rendre dans ${plural(left, 'jour', 'jours')}`}
                    </span>
                  )}
                  <button type="button" className="btn-ghost" disabled={busyId === loan.id} onClick={() => giveBack(loan)}>
                    {busyId === loan.id && <Loader2 size={14} className="animate-spin" />}
                    Marquer comme rendu
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">Historique des prêts <span className="text-sm font-normal text-muted">{history.length}</span></h2>
        {history.length === 0 ? (
          <p className="rounded-lg border border-dashed border-line px-6 py-10 text-center text-sm text-muted">
            L’historique apparaîtra ici une fois les premiers livres rendus.
          </p>
        ) : (
          <ul className="space-y-2">
            {history.map((loan) => {
              const returnedAt = loan.returnedAt ?? loan.dueDate;
              const lateDays = Math.max(0, daysBetween(loan.dueDate, returnedAt));
              return (
                <li key={loan.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-line bg-card/60 p-3">
                  <Thumb book={byId.get(loan.bookId)} onOpen={() => onOpenBook(loan.bookId)} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{loan.bookTitle}</p>
                    <p className="text-sm text-muted">
                      {loan.borrowerName} · du {formatDate(loan.borrowedAt)} au {formatDate(returnedAt)}
                    </p>
                  </div>
                  {loan.wasLate ? (
                    <span className="rounded-full border border-danger/40 bg-danger/15 px-2.5 py-1 text-xs font-semibold text-danger">
                      Rendu en retard ({plural(lateDays, 'jour', 'jours')})
                    </span>
                  ) : (
                    <span className="rounded-full border border-accent/40 bg-accent/10 px-2.5 py-1 text-xs font-semibold text-accent">
                      Rendu à temps
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

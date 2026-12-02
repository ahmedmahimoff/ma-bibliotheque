import { useState } from 'react';
import type { FormEvent } from 'react';
import { Loader2 } from 'lucide-react';
import type { Book, LoanInput } from '../types';
import { addDays, todayStr } from '../utils/dates';
import Modal from './Modal';

interface Props {
  book: Book;
  onSubmit: (input: LoanInput) => Promise<void>;
  onCancel: () => void;
}

export default function LoanModal({ book, onSubmit, onCancel }: Props) {
  const [borrowerName, setBorrowerName] = useState('');
  const [borrowedAt, setBorrowedAt] = useState(todayStr());
  const [dueDate, setDueDate] = useState(addDays(todayStr(), 14));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!borrowerName.trim()) return setError('Indique le nom de l’emprunteur.');
    if (!borrowedAt || !dueDate) return setError('Les deux dates sont obligatoires.');
    if (dueDate < borrowedAt) return setError('La date de retour doit être après la date d’emprunt.');
    setBusy(true);
    setError(null);
    try {
      await onSubmit({ borrowerName: borrowerName.trim(), borrowedAt, dueDate });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible d’enregistrer le prêt.');
      setBusy(false);
    }
  }

  return (
    <Modal title="Prêter ce livre" onClose={onCancel}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-muted">
          <span className="font-medium text-white">{book.title}</span>
          {book.author && ` — ${book.author}`}
        </p>
        <div>
          <label className="label" htmlFor="loan-name">Nom de l’emprunteur</label>
          <input id="loan-name" className="input" autoFocus value={borrowerName} onChange={(e) => setBorrowerName(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="loan-from">Date d’emprunt</label>
            <input id="loan-from" type="date" className="input" value={borrowedAt} onChange={(e) => setBorrowedAt(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="loan-due">Retour prévu</label>
            <input id="loan-due" type="date" className="input" min={borrowedAt} value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </div>
        </div>
        {error && <p className="text-sm text-danger">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={onCancel}>Annuler</button>
          <button type="submit" className="btn-primary" disabled={busy}>
            {busy && <Loader2 size={16} className="animate-spin" />}
            Enregistrer le prêt
          </button>
        </div>
      </form>
    </Modal>
  );
}

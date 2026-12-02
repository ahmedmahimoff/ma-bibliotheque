import type { Book } from '../types';
import { progressPct } from '../utils/progress';

interface Props {
  book: Book;
  late: boolean;
  onOpen: () => void;
}

export default function BookCard({ book, late, onOpen }: Props) {
  const reading = book.readingStatus === 'reading';
  return (
    <button
      type="button"
      onClick={onOpen}
      title={book.author ? `${book.title} — ${book.author}` : book.title}
      className="group relative block aspect-[2/3] w-full overflow-hidden rounded-md border border-line bg-card text-left transition-all duration-200 hover:border-accent hover:shadow-[0_0_0_1px_#00E054,0_0_20px_rgba(0,224,84,0.25)] focus-visible:outline-none focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent"
    >
      {book.coverUrl ? (
        <img
          src={book.coverUrl}
          alt={`Couverture de ${book.title}`}
          loading="lazy"
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex h-full flex-col items-center justify-center gap-1.5 p-2 text-center">
          <span className="line-clamp-5 text-xs font-semibold">{book.title}</span>
          <span className="line-clamp-2 text-[10px] text-muted">{book.author}</span>
        </div>
      )}

      {book.readingStatus === 'read' && (
        <span className="absolute left-1 top-1 rounded bg-accent px-1.5 py-0.5 text-[10px] font-bold text-ink">Lu</span>
      )}
      {reading && (
        <span className="absolute left-1 top-1 rounded bg-ember px-1.5 py-0.5 text-[10px] font-bold text-ink">
          En cours
        </span>
      )}
      {book.activeLoanId && (
        <span
          className={`absolute right-1 top-1 rounded px-1.5 py-0.5 text-[10px] font-bold ${
            late ? 'bg-danger text-white' : 'bg-black/80 text-ember'
          }`}
        >
          {late ? 'En retard' : 'Prêté'}
        </span>
      )}
      {reading && (
        <div className="absolute inset-x-0 bottom-0 h-1 bg-black/70" aria-hidden="true">
          <div className="h-full bg-accent" style={{ width: `${progressPct(book.currentPage, book.pageCount)}%` }} />
        </div>
      )}
    </button>
  );
}

import type { Book } from '../types';
import BookCard from './BookCard';

interface Props {
  books: Book[];
  lateBookIds: Set<string>;
  emptyMessage: string;
  onOpen: (id: string) => void;
}

export default function BookGrid({ books, lateBookIds, emptyMessage, onOpen }: Props) {
  if (books.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-line px-6 py-16 text-center text-sm text-muted">
        {emptyMessage}
      </div>
    );
  }
  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-3 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8 2xl:grid-cols-10">
      {books.map((b) => (
        <BookCard key={b.id} book={b} late={lateBookIds.has(b.id)} onOpen={() => onOpen(b.id)} />
      ))}
    </div>
  );
}

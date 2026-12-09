export type Shelf = 'library' | 'wishlist';
export type ReadingStatus = 'unread' | 'reading' | 'read';
export type Tab = 'library' | 'wishlist' | 'loans' | 'import';

export const STATUS_LABELS: Record<ReadingStatus, string> = {
  unread: 'Pas lu',
  reading: 'En cours',
  read: 'Lu',
};

export interface PurchaseLinkPreview {
  url: string;
  title: string;
  imageUrl?: string;
  siteName: string;
}

export interface Book {
  id: string;
  isbn: string;
  title: string;
  author: string;
  description: string;
  pageCount: number;
  themes: string[];
  coverStoragePath: string;
  coverUrl: string;
  shelf: Shelf;
  readingStatus: ReadingStatus;
  currentPage: number;
  review: string;
  activeLoanId: string | null;
  purchaseLink?: PurchaseLinkPreview;
  createdAt: string;
  updatedAt: string;
}

/** Champs éditables dans le formulaire d'ajout / modification. */
export type BookDraft = Pick<
  Book,
  'isbn' | 'title' | 'author' | 'description' | 'pageCount' | 'themes' | 'shelf'
> & Pick<Book, 'purchaseLink'>;

export interface Loan {
  id: string;
  bookId: string;
  bookTitle: string;
  borrowerName: string;
  /** Dates au format YYYY-MM-DD */
  borrowedAt: string;
  dueDate: string;
  returnedAt: string | null;
  wasLate: boolean;
}

export interface LoanInput {
  borrowerName: string;
  borrowedAt: string;
  dueDate: string;
}

export type LookupSource = 'googlebook' | 'openlibrary' | 'bnf' | 'wikidata';

export interface LookupResult {
  source: LookupSource;
  draft: Omit<BookDraft, 'shelf'>;
  /** URLs candidates de couverture (la meilleure résolution est choisie à l'enregistrement). */
  coverUrls: string[];
  sources?: Partial<
    Record<
      'cover' | 'title' | 'author' | 'description' | 'pageCount' | 'themes',
      LookupSource
    >
  >;
}

export interface FilterState {
  query: string;
  author: string;
  theme: string;
  status: 'all' | ReadingStatus;
}

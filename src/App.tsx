import { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { isFirebaseConfigured } from './lib/firebase';
import { useAuth } from './hooks/useAuth';
import { useLibrary } from './hooks/useLibrary';
import { useImportQueue } from './hooks/useImportQueue';
import { useLibraryMetadata } from './hooks/useLibraryMetadata';
import type { BookDraft, FilterState, Loan, Tab } from './types';
import { applyFilters, EMPTY_FILTERS } from './utils/filters';
import { todayStr } from './utils/dates';
import Header from './components/Header';
import FilterBar from './components/FilterBar';
import BookGrid from './components/BookGrid';
import BookDetailModal from './components/BookDetailModal';
import BookFormModal from './components/BookFormModal';
import AddBookModal from './components/AddBookModal';
import BulkImportView from './components/BulkImportView';
import LoanModal from './components/LoanModal';
import LoansView from './components/LoansView';
import LoginModal from './components/LoginModal';
import Toast from './components/Toast';
import type { ToastState } from './components/Toast';

type ModalState =
  | { kind: 'detail'; id: string }
  | { kind: 'edit'; id: string }
  | { kind: 'lend'; id: string }
  | { kind: 'add' }
  | { kind: 'login' }
  | null;

function SetupScreen() {
  return (
    <div className="mx-auto max-w-xl px-6 py-24">
      <h1 className="mb-3 text-2xl font-semibold">Configuration Firebase manquante</h1>
      <p className="text-muted">
        Copie <code className="text-white">.env.example</code> en <code className="text-white">.env</code>, renseigne les
        clés de ton projet Firebase, puis relance <code className="text-white">npm run dev</code>.
      </p>
    </div>
  );
}

function Library() {
  const { isAdmin, login, logout } = useAuth();
  const lib = useLibrary(isAdmin);

  const [tab, setTab] = useState<Tab>('library');
  const importQueue = useImportQueue(isAdmin);
  const [filters, setFilters] = useState<FilterState>(EMPTY_FILTERS);
  const [modal, setModal] = useState<ModalState>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const metadata = useLibraryMetadata(lib.books);

  // Onglet « Prêts » et modales admin : fermés dès que l'admin se déconnecte
  useEffect(() => {
    if (isAdmin) return;
    setTab((t) => (t === 'loans' || t === 'import' ? 'library' : t));
    setModal((m) => (m && (m.kind === 'edit' || m.kind === 'lend' || m.kind === 'add') ? null : m));
  }, [isAdmin]);

  const dismissToast = useCallback(() => setToast(null), []);
  const notify = (text: string, kind: ToastState['kind'] = 'success') => setToast({ id: Date.now(), text, kind });
  const fail = (e: unknown) => notify(e instanceof Error ? e.message : 'Une erreur est survenue.', 'error');

  const today = todayStr();
  const lateBookIds = useMemo(
    () => new Set(lib.loans.filter((l) => !l.returnedAt && l.dueDate < today).map((l) => l.bookId)),
    [lib.loans, today],
  );
  const shelfBooks = useMemo(
    () => (tab === 'library' || tab === 'wishlist' ? lib.books.filter((b) => b.shelf === tab) : []),
    [lib.books, tab],
  );
  const visible = useMemo(() => applyFilters(shelfBooks, filters), [shelfBooks, filters]);
  const counts = {
    library: lib.books.filter((b) => b.shelf === 'library').length,
    wishlist: lib.books.filter((b) => b.shelf === 'wishlist').length,
    loans: lib.loans.filter((l) => !l.returnedAt).length,
    import: importQueue.queue.length,
  };

  const current = modal && 'id' in modal ? lib.books.find((b) => b.id === modal.id) : undefined;
  const currentLoan: Loan | undefined = current?.activeLoanId
    ? lib.loans.find((l) => l.id === current.activeLoanId)
    : undefined;

  async function deleteCurrent() {
    if (!current) return;
    if (!window.confirm(`Supprimer « ${current.title} » ? Le livre et sa couverture seront définitivement effacés.`)) return;
    try {
      await lib.removeBook(current);
      setModal(null);
      notify('Livre supprimé.');
    } catch (e) {
      fail(e);
    }
  }

  async function moveCurrent() {
    if (!current) return;
    try {
      await lib.editBook(current, { shelf: 'library' });
      setTab('library');
      notify('Livre déplacé dans Ma Bibliothèque.');
    } catch (e) {
      fail(e);
    }
  }

  async function giveBack(loan: Loan) {
    try {
      await lib.giveBack(loan);
      notify('Livre marqué comme rendu.');
    } catch (e) {
      fail(e);
    }
  }

  const emptyMessage =
    lib.books.length === 0 && isAdmin
      ? 'Ta bibliothèque est vide. Clique sur « Ajouter un livre » pour commencer.'
      : shelfBooks.length === 0
        ? tab === 'wishlist'
          ? 'Aucun livre dans la liste de souhaits.'
          : 'Aucun livre pour le moment.'
        : 'Aucun livre ne correspond à ces critères.';

  return (
    <div className="min-h-screen">
      <Header
        tab={tab}
        onTab={setTab}
        query={filters.query}
        onQuery={(q) => setFilters((f) => ({ ...f, query: q }))}
        isAdmin={isAdmin}
        counts={counts}
        onAdd={() => setModal({ kind: 'add' })}
        onLogin={() => setModal({ kind: 'login' })}
        onLogout={() => void logout()}
      />

      <main className="mx-auto max-w-[1600px] px-4 py-5">
        {lib.loading ? (
          <div className="flex items-center justify-center gap-2 py-24 text-muted">
            <Loader2 className="animate-spin" size={18} /> Chargement…
          </div>
        ) : lib.error ? (
          <div className="rounded-lg border border-danger/40 bg-danger/10 px-5 py-4 text-sm text-danger">
            Impossible de charger les données : {lib.error}
          </div>
        ) : tab === 'loans' && isAdmin ? (
          <LoansView
            loans={lib.loans}
            books={lib.books}
            query={filters.query}
            onReturn={giveBack}
            onOpenBook={(id) => setModal({ kind: 'detail', id })}
          />
        ) : tab === 'import' && isAdmin ? (
          <BulkImportView
            metadata={metadata}
            queue={importQueue.queue}
            syncStatus={importQueue.syncStatus}
            syncError={importQueue.syncError}
            onAddEntries={importQueue.addToQueue}
            onRemoveIsbn={importQueue.removeFromQueue}
            onClearQueue={importQueue.clearQueue}
            existingIsbns={lib.books.map((book) => book.isbn)}
            onSubmit={async (draft: BookDraft, cover, queuedIsbn) => {
              await lib.addQueuedBook(draft, cover, queuedIsbn);
              importQueue.removeLocal(queuedIsbn);
              notify('Livre ajouté.');
            }}
          />
        ) : (
          <>
            <FilterBar
              filters={filters}
              onChange={setFilters}
              authors={metadata.authors}
              themes={metadata.themes}
              shown={visible.length}
              total={shelfBooks.length}
            />
            <BookGrid
              books={visible}
              lateBookIds={lateBookIds}
              emptyMessage={emptyMessage}
              onOpen={(id) => setModal({ kind: 'detail', id })}
            />
          </>
        )}
      </main>

      {modal?.kind === 'login' && (
        <LoginModal
          onClose={() => setModal(null)}
          onLogin={async (email, password) => {
            await login(email, password);
            setModal(null);
          }}
        />
      )}

      {modal?.kind === 'add' && isAdmin && (
        <AddBookModal
          metadata={metadata}
          defaultShelf={tab === 'wishlist' ? 'wishlist' : 'library'}
          onClose={() => setModal(null)}
          onSubmit={async (draft, cover) => {
            const book = await lib.addBook(draft, cover);
            setTab(book.shelf);
            setModal(null);
            notify('Livre ajouté.');
          }}
        />
      )}

      {modal?.kind === 'detail' && current && (
        <BookDetailModal
          key={current.id}
          book={current}
          loan={currentLoan}
          isAdmin={isAdmin}
          onClose={() => setModal(null)}
          onSaveReading={async (patch) => {
            await lib.editBook(current, patch);
            notify('Modifications enregistrées.');
          }}
          onEdit={() => setModal({ kind: 'edit', id: current.id })}
          onMove={moveCurrent}
          onLend={() => setModal({ kind: 'lend', id: current.id })}
          onDelete={deleteCurrent}
          onThemeClick={(theme) => {
            setFilters({ ...EMPTY_FILTERS, theme });
            if (tab === 'loans') setTab(current.shelf);
            setModal(null);
          }}
        />
      )}

      {modal?.kind === 'edit' && current && isAdmin && (
        <BookFormModal
          mode="edit"
          metadata={metadata}
          initial={{
            isbn: current.isbn,
            title: current.title,
            author: current.author,
            description: current.description,
            pageCount: current.pageCount,
            themes: current.themes,
            shelf: current.shelf,
            purchaseLink: current.purchaseLink,
          }}
          existingCoverUrl={current.coverUrl}
          onCancel={() => setModal({ kind: 'detail', id: current.id })}
          onSubmit={async (draft, cover) => {
            await lib.editBook(current, draft, cover);
            setModal({ kind: 'detail', id: current.id });
            notify('Livre modifié.');
          }}
        />
      )}

      {modal?.kind === 'lend' && current && isAdmin && (
        <LoanModal
          book={current}
          onCancel={() => setModal({ kind: 'detail', id: current.id })}
          onSubmit={async (input) => {
            await lib.lend(current, input);
            setModal({ kind: 'detail', id: current.id });
            notify('Prêt enregistré.');
          }}
        />
      )}

      {toast && <Toast toast={toast} onDone={dismissToast} />}
    </div>
  );
}

export default function App() {
  return isFirebaseConfigured ? <Library /> : <SetupScreen />;
}

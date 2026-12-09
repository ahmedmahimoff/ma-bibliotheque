import { BookOpen, Lock, LogOut, Plus, Search } from 'lucide-react';
import type { Tab } from '../types';

interface HeaderProps {
  tab: Tab;
  onTab: (t: Tab) => void;
  query: string;
  onQuery: (q: string) => void;
  isAdmin: boolean;
  counts: { library: number; wishlist: number; loans: number; import: number };
  onAdd: () => void;
  onLogin: () => void;
  onLogout: () => void;
}

export default function Header({ tab, onTab, query, onQuery, isAdmin, counts, onAdd, onLogin, onLogout }: HeaderProps) {
  const tabs: { id: Tab; label: string; count: number }[] = [
    { id: 'library', label: 'Ma Bibliothèque', count: counts.library },
    { id: 'wishlist', label: 'Liste de souhaits', count: counts.wishlist },
  ];
  if (isAdmin) {
    tabs.push(
      { id: 'loans', label: 'Prêts', count: counts.loans },
      { id: 'import', label: 'Import', count: counts.import },
    );
  }

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-ink/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3">
        <div className="order-1 flex items-center gap-2 text-lg font-semibold tracking-tight">
          <BookOpen className="text-accent" size={22} />
          <span>Bibliothèque</span>
        </div>

        <div className="order-2 ml-auto flex items-center gap-2 md:order-4 md:ml-0">
          {isAdmin && (
            <button type="button" className="btn-primary" onClick={onAdd}>
              <Plus size={16} />
              <span>Ajouter un livre</span>
            </button>
          )}
          <button
            type="button"
            onClick={isAdmin ? onLogout : onLogin}
            title={isAdmin ? 'Se déconnecter' : 'Connexion administrateur'}
            aria-label={isAdmin ? 'Se déconnecter' : 'Connexion administrateur'}
            className="rounded-md p-2 text-muted transition-colors hover:bg-card hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            {isAdmin ? <LogOut size={18} /> : <Lock size={18} />}
          </button>
        </div>

        <div className="relative order-3 w-full md:order-3 md:w-auto md:flex-1 md:max-w-md">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={query}
            onChange={(e) => onQuery(e.target.value)}
            placeholder="Titre, auteur ou ISBN"
            aria-label="Recherche"
            className="input pl-9"
          />
        </div>

        <nav className="order-4 flex w-full gap-1 overflow-x-auto md:order-2 md:w-auto" aria-label="Sections">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onTab(t.id)}
              aria-current={tab === t.id ? 'page' : undefined}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                tab === t.id ? 'bg-card text-accent' : 'text-muted hover:text-white'
              }`}
            >
              {t.label}
              <span className="ml-1.5 text-xs opacity-70">{t.count}</span>
            </button>
          ))}
        </nav>
      </div>
    </header>
  );
}

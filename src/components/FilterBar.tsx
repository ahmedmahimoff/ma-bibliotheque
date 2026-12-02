import { RotateCcw } from 'lucide-react';
import { STATUS_LABELS } from '../types';
import type { FilterState } from '../types';
import { EMPTY_FILTERS } from '../utils/filters';

interface Props {
  filters: FilterState;
  onChange: (f: FilterState) => void;
  authors: string[];
  themes: string[];
  shown: number;
  total: number;
}

export default function FilterBar({ filters, onChange, authors, themes, shown, total }: Props) {
  const active = filters.query || filters.author || filters.theme || filters.status !== 'all';
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <select
        aria-label="Filtrer par auteur"
        className="input w-auto max-w-[11rem]"
        value={filters.author}
        onChange={(e) => onChange({ ...filters, author: e.target.value })}
      >
        <option value="">Tous les auteurs</option>
        {authors.map((a) => (
          <option key={a} value={a}>
            {a}
          </option>
        ))}
      </select>

      <select
        aria-label="Filtrer par thème"
        className="input w-auto max-w-[11rem]"
        value={filters.theme}
        onChange={(e) => onChange({ ...filters, theme: e.target.value })}
      >
        <option value="">Tous les thèmes</option>
        {themes.map((t) => (
          <option key={t} value={t}>
            {t}
          </option>
        ))}
      </select>

      <select
        aria-label="Filtrer par statut de lecture"
        className="input w-auto"
        value={filters.status}
        onChange={(e) => onChange({ ...filters, status: e.target.value as FilterState['status'] })}
      >
        <option value="all">Tous les statuts</option>
        {(Object.keys(STATUS_LABELS) as (keyof typeof STATUS_LABELS)[]).map((s) => (
          <option key={s} value={s}>
            {STATUS_LABELS[s]}
          </option>
        ))}
      </select>

      {active && (
        <button type="button" className="btn-ghost" onClick={() => onChange(EMPTY_FILTERS)}>
          <RotateCcw size={14} />
          Réinitialiser
        </button>
      )}

      <span className="ml-auto text-xs text-muted">
        {shown === total ? `${total} livre${total > 1 ? 's' : ''}` : `${shown} sur ${total}`}
      </span>
    </div>
  );
}

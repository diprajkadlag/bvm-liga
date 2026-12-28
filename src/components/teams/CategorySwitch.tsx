import { Shield, Sparkles, Users, type LucideIcon } from 'lucide-react';
import type { CategoryFilter } from '../../types/domain';

interface CategorySwitchProps {
  value: CategoryFilter;
  onChange: (value: CategoryFilter) => void;
  counts?: { all: number; senioren: number; jugend: number };
}

/**
 * Clean 3-way segmented filter (`Alle` | `Senioren` | `Jugend`) with subtle
 * icons, shared across both Teams and Spielplan views.
 */
export function CategorySwitch({
  value,
  onChange,
  counts,
}: CategorySwitchProps) {
  const btn = (
    cat: CategoryFilter,
    label: string,
    Icon: LucideIcon,
    count?: number,
  ) => {
    const active = value === cat;
    return (
      <button
        type="button"
        aria-pressed={active}
        onClick={() => onChange(cat)}
        className={`touch-manipulation inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold transition-colors sm:px-3 ${
          active
            ? 'bg-slate-950 text-white shadow-2xs dark:bg-white dark:text-slate-950'
            : 'text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
        }`}
      >
        {/* On a very narrow or enlarged screen the words are more important */}
        <Icon className="h-3.5 w-3.5 shrink-0 max-[309px]:hidden" aria-hidden="true" />
        <span>{label}</span>
        {count !== undefined && (
          <span
            className={`tabular-nums text-[10px] font-bold ${
              active
                ? 'text-white/75 dark:text-slate-600'
                : 'text-slate-400 dark:text-slate-500'
            }`}
          >
            {count}
          </span>
        )}
      </button>
    );
  };

  return (
    <div
      className="inline-flex max-w-full flex-wrap rounded-full border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-800/80"
      role="group"
      aria-label="Kategorie wählen"
    >
      {btn('all', 'Alle', Users, counts?.all)}
      {btn('senioren', 'Senioren', Shield, counts?.senioren)}
      {btn('jugend', 'Jugend', Sparkles, counts?.jugend)}
    </div>
  );
}

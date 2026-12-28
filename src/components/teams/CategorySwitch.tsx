import type { CategoryFilter } from '../../types/domain';

interface CategorySwitchProps {
  value: CategoryFilter;
  onChange: (value: CategoryFilter) => void;
  counts?: { all: number; senioren: number; jugend: number };
}

/**
 * Clean 3-way segmented filter (`Alle` | `Senioren` | `Jugend`) shared across
 * both Teams and Spielplan views.
 */
export function CategorySwitch({
  value,
  onChange,
  counts,
}: CategorySwitchProps) {
  const btn = (cat: CategoryFilter, label: string, count?: number) => {
    const active = value === cat;
    return (
      <button
        type="button"
        aria-pressed={active}
        onClick={() => onChange(cat)}
        className={`touch-manipulation inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg px-3 py-1 text-xs font-bold transition-colors ${
          active
            ? 'bg-slate-950 text-white shadow-2xs dark:bg-white dark:text-slate-950'
            : 'text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
        }`}
      >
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
      className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-800/80"
      role="group"
      aria-label="Kategorie wählen"
    >
      {btn('all', 'Alle', counts?.all)}
      {btn('senioren', 'Senioren', counts?.senioren)}
      {btn('jugend', 'Jugend', counts?.jugend)}
    </div>
  );
}

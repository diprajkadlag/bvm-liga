import type { TeamCategory } from '../../types/domain';

interface CategorySwitchProps {
  value: TeamCategory;
  onChange: (value: TeamCategory) => void;
}

/**
 * Ready for Phase 2 (`Jugend` teams). Rendered cleanly when
 * `clubConfig.enableYouthCategory` is set to `true`.
 */
export function CategorySwitch({ value, onChange }: CategorySwitchProps) {
  const btn = (cat: TeamCategory, label: string) => (
    <button
      type="button"
      onClick={() => onChange(cat)}
      className={`min-h-[38px] rounded-lg px-4 py-1.5 text-xs font-bold transition-colors ${
        value === cat
          ? 'bg-slate-900 text-white shadow-sm dark:bg-white dark:text-slate-950'
          : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
      }`}
    >
      {label}
    </button>
  );

  return (
    <div
      className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-800/80"
      role="group"
      aria-label="Kategorie wählen"
    >
      {btn('senioren', 'Senioren')}
      {btn('jugend', 'Jugend')}
    </div>
  );
}

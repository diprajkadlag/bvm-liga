import type { TieSummary } from '../../types/domain';

/** Word and colours for the result of a match in the short result lists. */
export const RESULT_LOOK: Record<
  TieSummary['bvmOutcome'],
  { label: string; stripe: string; text: string }
> = {
  win: {
    label: 'Sieg',
    stripe: 'border-l-emerald-500',
    text: 'text-emerald-700 dark:text-emerald-400',
  },
  draw: {
    label: 'Remis',
    stripe: 'border-l-amber-500',
    text: 'text-amber-700 dark:text-amber-400',
  },
  loss: {
    label: 'Niederlage',
    stripe: 'border-l-rose-500',
    text: 'text-rose-700 dark:text-rose-400',
  },
  // "Beendet", but nobody entered a result yet
  pending: {
    label: 'Offen',
    stripe: 'border-l-slate-400 dark:border-l-slate-600',
    text: 'text-slate-600 dark:text-slate-400',
  },
};

import { isAwaitingResult } from '../../domain/tieStatus';
import type { DisciplineOutcome, Tie } from '../../types/domain';

export function TieStatusBadge({ tie }: { tie: Tie }) {
  switch (tie.status) {
    case 'live':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white">
          <span className="animate-bvm-pulse h-1.5 w-1.5 rounded-full bg-white" />
          Live
        </span>
      );
    case 'completed':
      return (
        <span className="inline-flex items-center rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
          Beendet
        </span>
      );
    case 'postponed':
      return (
        <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
          Verlegt
        </span>
      );
    case 'cancelled':
      return (
        <span className="inline-flex items-center rounded-full bg-slate-200 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-slate-700 dark:bg-slate-800 dark:text-slate-300">
          Abgesagt
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-slate-700 dark:bg-slate-800 dark:text-slate-300">
          {isAwaitingResult(tie) ? 'Offen' : 'Geplant'}
        </span>
      );
  }
}

export function DisciplineOutcomeBadge({
  outcome,
}: {
  outcome: DisciplineOutcome;
}) {
  switch (outcome) {
    case 'live':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold uppercase text-red-700 dark:bg-red-950/70 dark:text-red-300">
          <span className="animate-bvm-pulse h-1.5 w-1.5 rounded-full bg-red-500" />
          Live
        </span>
      );
    case 'home_walkover_win':
    case 'away_walkover_win':
      return (
        <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
          kampflos
        </span>
      );
    case 'double_walkover':
      return (
        <span className="inline-flex items-center rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-700 dark:bg-slate-800 dark:text-slate-300">
          beids. w.o.
        </span>
      );
    case 'home_retired':
    case 'away_retired':
      return (
        <span className="inline-flex items-center rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-bold uppercase text-orange-800 dark:bg-orange-950/70 dark:text-orange-300">
          Aufgabe
        </span>
      );
    default:
      return null;
  }
}

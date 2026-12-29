import { CalendarRange, ChevronDown } from 'lucide-react';
import { useLeagueData } from '../../context/LeagueDataContext';

/**
 * Compact header dropdown to switch between active and archived seasons.
 * Fits cleanly alongside the club logo and controls on 375px mobile viewports.
 */
export function SeasonSwitcher() {
  const { seasons, seasonId, selectSeason, isArchivedSeason } = useLeagueData();

  if (seasons.length <= 1) {
    return null;
  }

  return (
    <div className="relative inline-flex min-w-0 shrink-0 items-center">
      <CalendarRange
        className={`pointer-events-none absolute left-2 h-3.5 w-3.5 ${
          isArchivedSeason
            ? 'text-amber-700 dark:text-amber-300'
            : 'text-slate-500 dark:text-slate-400'
        }`}
        aria-hidden="true"
      />
      <select
        aria-label="Saison wählen"
        value={seasonId}
        onChange={(e) => selectSeason(e.target.value)}
        className={`touch-manipulation h-9 w-[112px] max-[359px]:w-[104px] truncate appearance-none rounded-lg border pl-6 pr-5 max-[359px]:pr-4.5 text-2xs font-bold transition-colors sm:h-10 sm:w-auto sm:pl-7.5 sm:pr-7 sm:text-xs md:max-[949px]:w-[112px] md:max-[949px]:pl-6 md:max-[949px]:pr-5 ${
          isArchivedSeason
            ? 'border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200'
            : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800'
        }`}
      >
        {seasons.map((s) => (
          <option key={s.id} value={s.id}>
            {s.shortLabel}
            {s.status === 'archived' ? ' (Archiv)' : ''}
          </option>
        ))}
      </select>
      <ChevronDown
        className={`pointer-events-none absolute right-1.5 h-3.5 w-3.5 ${
          isArchivedSeason
            ? 'text-amber-700 dark:text-amber-300'
            : 'text-slate-400'
        }`}
        aria-hidden="true"
      />
    </div>
  );
}

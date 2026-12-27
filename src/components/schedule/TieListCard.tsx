import { Link } from 'react-router-dom';
import { ChevronRight, MapPin } from 'lucide-react';
import { summarizeTie } from '../../domain/aggregation';
import {
  formatGermanShortDate,
  formatGermanTime,
} from '../../domain/timezone';
import type { Team, Tie, Venue } from '../../types/domain';

interface TieListCardProps {
  tie: Tie;
  team?: Team;
  venue?: Venue;
}

export function TieListCard({ tie, team, venue }: TieListCardProps) {
  const summary = summarizeTie(tie);
  const displayVenue = tie.venueOverride ?? venue;
  const isLive = tie.status === 'live';

  const resultBadge = (() => {
    if (isLive) {
      return {
        text: `${summary.homeMatches} : ${summary.awayMatches}`,
        sub: 'LIVE',
        cls: 'border-red-300 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300',
        stripe: 'border-l-red-500',
      };
    }
    if (tie.status === 'cancelled') {
      return {
        text: 'Abgesagt',
        sub: '',
        cls: 'border-slate-200 bg-slate-100 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400',
        stripe: 'border-l-slate-300 dark:border-l-slate-700',
      };
    }
    if (summary.bvmOutcome === 'win') {
      return {
        text: `${summary.homeMatches} : ${summary.awayMatches}`,
        sub: 'Sieg',
        cls: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300',
        stripe: 'border-l-emerald-500',
      };
    }
    if (summary.bvmOutcome === 'draw') {
      return {
        text: `${summary.homeMatches} : ${summary.awayMatches}`,
        sub: 'Remis',
        cls: 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-300',
        stripe: 'border-l-amber-500',
      };
    }
    if (summary.bvmOutcome === 'loss') {
      return {
        text: `${summary.homeMatches} : ${summary.awayMatches}`,
        sub: 'Nied.',
        cls: 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300',
        stripe: 'border-l-rose-500',
      };
    }
    return {
      text: formatGermanTime(tie.scheduledAt),
      sub: tie.status === 'postponed' ? 'Verlegt' : 'Anstehend',
      cls: 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300',
      stripe: 'border-l-slate-300 dark:border-l-slate-700',
    };
  })();

  return (
    <Link
      to={`/match/${tie.id}`}
      className={`group flex items-center justify-between gap-3 rounded-xl border border-slate-200 border-l-4 ${resultBadge.stripe} bg-white p-3.5 transition-all hover:border-slate-300 hover:shadow-sm sm:p-4 dark:border-slate-800 dark:bg-[#111827] dark:hover:border-slate-700`}
    >
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
          <span className="tabular-nums text-slate-500 dark:text-slate-400">
            {formatGermanShortDate(tie.scheduledAt)} · ST {tie.matchday}
          </span>
          {team && (
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              {team.shortName}
            </span>
          )}
          <span
            className={`rounded-full px-2 py-0.5 ${
              tie.isHome
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
            }`}
          >
            {tie.isHome ? 'Heim' : 'Auswärts'}
          </span>
        </div>

        <div className="truncate text-sm font-bold text-slate-900 group-hover:text-red-600 sm:text-base dark:text-white dark:group-hover:text-red-400">
          {tie.homeTeamName}{' '}
          <span className="font-normal text-slate-400">vs.</span>{' '}
          {tie.awayTeamName}
        </div>

        <div className="flex items-center gap-1.5 truncate text-xs text-slate-500 dark:text-slate-400">
          <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">
            {displayVenue
              ? `${displayVenue.name}, ${displayVenue.city}`
              : 'Spielort offen'}
          </span>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <div
          className={`min-w-[68px] rounded-xl border px-2.5 py-1.5 text-center sm:min-w-[78px] ${resultBadge.cls}`}
        >
          <div className="tabular-nums text-sm font-extrabold leading-tight sm:text-base">
            {resultBadge.text}
          </div>
          {resultBadge.sub && (
            <div className="mt-0.5 flex items-center justify-center gap-1 text-[10px] font-bold uppercase tracking-wide opacity-90">
              {isLive && (
                <span className="animate-bvm-pulse h-1.5 w-1.5 rounded-full bg-red-500" />
              )}
              <span>{resultBadge.sub}</span>
            </div>
          )}
        </div>
        <ChevronRight
          className="hidden h-4 w-4 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-slate-500 sm:block dark:text-slate-600"
          aria-hidden="true"
        />
      </div>
    </Link>
  );
}

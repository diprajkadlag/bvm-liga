import { memo } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Clock, MapPin, Star } from 'lucide-react';
import { getTeamColor, type TeamColorMode } from '../../config/teamColors';
import { useLeagueData } from '../../context/LeagueDataContext';
import { summarizeTie } from '../../domain/aggregation';
import { getNoHallText, isAwaitingResult } from '../../domain/tieStatus';
import {
  formatGermanShortDate,
  formatGermanTime,
} from '../../domain/timezone';
import type { Team, Tie, Venue } from '../../types/domain';
import { TeamClubCrest } from '../brand/TeamClubCrest';
import { TieNoteBadge } from './TieNoteBadge';

interface TieListCardProps {
  tie: Tie;
  team?: Team;
  venue?: Venue;
  colorMode?: TeamColorMode;
}

// `memo`: a list that grows does not draw its first rows again
export const TieListCard = memo(function TieListCard({
  tie,
  team,
  venue,
  colorMode = 'team',
}: TieListCardProps) {
  const { myTeamId, withSeasonParam } = useLeagueData();
  const isMyTeam = Boolean(myTeamId && tie.teamId === myTeamId);
  const summary = summarizeTie(tie);
  const teamColor = getTeamColor(
    team ?? tie.teamId,
    tie.category,
    undefined,
    colorMode,
  );
  const displayVenue = tie.venueOverride ?? venue;
  const isLive = tie.status === 'live';
  const isUpcomingUnplayed =
    (tie.status === 'scheduled' || tie.status === 'postponed') &&
    summary.decidedDisciplines === 0 &&
    !summary.usesHeadlineFallback;
  const tieState = isLive
    ? 'live'
    : isUpcomingUnplayed
      ? 'upcoming'
      : tie.status === 'cancelled'
        ? 'cancelled'
        : 'completed';

  const resultBadge = (() => {
    if (isLive) {
      return {
        text: `${summary.homeMatches} : ${summary.awayMatches}`,
        sub: 'LIVE',
        cls: 'bg-red-50 text-red-700 ring-1 ring-red-200 dark:bg-red-950/60 dark:text-red-300 dark:ring-red-800',
        stripe: 'border-l-red-500',
      };
    }
    if (tie.status === 'cancelled') {
      return {
        text: 'Abgesagt',
        sub: '',
        cls: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
        stripe: 'border-l-slate-300 dark:border-l-slate-700',
      };
    }
    if (summary.bvmOutcome === 'win') {
      return {
        text: `${summary.homeMatches} : ${summary.awayMatches}`,
        sub: 'Sieg',
        cls: 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800/70',
        stripe: 'border-l-emerald-500',
      };
    }
    if (summary.bvmOutcome === 'draw') {
      return {
        text: `${summary.homeMatches} : ${summary.awayMatches}`,
        sub: 'Remis',
        cls: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-800/70',
        stripe: 'border-l-amber-500',
      };
    }
    if (summary.bvmOutcome === 'loss') {
      return {
        text: `${summary.homeMatches} : ${summary.awayMatches}`,
        sub: 'Nied.',
        cls: 'bg-rose-50 text-rose-800 ring-1 ring-rose-200/80 dark:bg-rose-950/60 dark:text-rose-300 dark:ring-rose-800/70',
        stripe: 'border-l-rose-500',
      };
    }
    if (tie.status === 'postponed') {
      return {
        text: formatGermanTime(tie.scheduledAt),
        sub: 'Verlegt',
        cls: 'bg-amber-100/90 text-amber-900 ring-1 ring-amber-300/80 dark:bg-amber-950/70 dark:text-amber-200 dark:ring-amber-800/80',
        stripe: 'border-l-amber-400 dark:border-l-amber-700',
      };
    }
    return {
      text: formatGermanTime(tie.scheduledAt),
      sub:
        tie.status === 'completed' || isAwaitingResult(tie)
          ? 'Offen'
          : 'Anstehend',
      cls: 'bg-slate-100/90 text-slate-700 ring-1 ring-slate-400/80 dark:bg-slate-900/85 dark:text-slate-300 dark:ring-slate-600',
      stripe: 'border-l-slate-400 dark:border-l-slate-600',
    };
  })();

  const upcomingEdgeClass = isUpcomingUnplayed
    ? tie.isHome
      ? 'border-l-slate-400 dark:border-l-slate-600'
      : 'border-r-slate-400 dark:border-r-slate-600'
    : '';

  const crestWrapCls = isUpcomingUnplayed
    ? 'inline-flex shrink-0 grayscale-[60%] opacity-75 transition-all group-hover:grayscale-0 group-hover:opacity-100'
    : 'inline-flex shrink-0';

  return (
    <Link
      to={withSeasonParam(`/match/${tie.id}`)}
      data-tie-state={tieState}
      style={
        tie.isHome
          ? {
              borderLeftWidth: '4px',
              borderLeftStyle: 'solid',
              ...(isUpcomingUnplayed
                ? {}
                : { borderLeftColor: teamColor.accentHex }),
            }
          : {
              borderRightWidth: '4px',
              borderRightStyle: 'solid',
              ...(isUpcomingUnplayed
                ? {}
                : { borderRightColor: teamColor.accentHex }),
            }
      }
      className={`press-scale group flex items-center justify-between gap-3 rounded-xl border p-3 transition-colors sm:p-4 ${
        isUpcomingUnplayed
          ? 'upcoming-card-surface border-dashed'
          : 'bg-white hover:border-slate-300 hover:bg-slate-50/60 dark:bg-[#111827] dark:hover:border-slate-700 dark:hover:bg-slate-900/60'
      } ${
        isMyTeam
          ? 'border-amber-400 ring-2 ring-amber-400/65 dark:border-amber-500/80 dark:ring-amber-500/50'
          : isUpcomingUnplayed
            ? 'border-slate-400/90 dark:border-slate-600'
            : 'border-slate-200 dark:border-slate-800'
      } ${upcomingEdgeClass}`}
    >
      <div className="min-w-0 flex-1 space-y-1 sm:space-y-1.5">
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-2xs font-semibold sm:gap-x-2">
          <span
            className={`tabular-nums ${
              isUpcomingUnplayed
                ? 'text-slate-600 dark:text-slate-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {formatGermanShortDate(tie.scheduledAt)} · ST {tie.matchday}
          </span>
          {team && (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-3xs font-extrabold ${
                isUpcomingUnplayed
                  ? 'bg-slate-300/80 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  : teamColor.pillCls
              }`}
            >
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: teamColor.accentHex }}
                aria-hidden="true"
              />
              {team.shortName}
            </span>
          )}
          {isMyTeam && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-3xs font-extrabold text-amber-900 ring-1 ring-amber-300/80 dark:bg-amber-950/70 dark:text-amber-200 dark:ring-amber-700/70">
              <Star
                className="h-2.5 w-2.5 fill-amber-500 text-amber-500"
                aria-hidden="true"
              />
              <span>Mein Team</span>
            </span>
          )}
          <span
            className={`rounded-full px-1.5 py-0.5 sm:px-2 ${
              isUpcomingUnplayed
                ? 'bg-slate-300/80 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                : tie.isHome
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
            }`}
          >
            {tie.isHome ? 'Heim' : 'Auswärts'}
          </span>
          <TieNoteBadge tie={tie} />
        </div>

        <div
          className={`flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm font-bold transition-colors group-hover:text-red-600 sm:text-md dark:group-hover:text-red-400 ${
            isUpcomingUnplayed
              ? 'text-slate-700 dark:text-slate-300'
              : 'text-slate-950 dark:text-white'
          }`}
        >
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <span className={crestWrapCls}>
              <TeamClubCrest teamName={tie.homeTeamName} size="xs" />
            </span>
            <span className="min-w-0 break-words">{tie.homeTeamName}</span>
          </span>
          <span
            className={`font-normal ${
              isUpcomingUnplayed
                ? 'text-slate-600 dark:text-slate-400'
                : 'text-slate-400'
            }`}
          >
            vs.
          </span>
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <span className={crestWrapCls}>
              <TeamClubCrest teamName={tie.awayTeamName} size="xs" />
            </span>
            <span className="min-w-0 break-words">{tie.awayTeamName}</span>
          </span>
        </div>

        <div
          className={`flex items-start gap-1.5 text-xs leading-snug ${
            isUpcomingUnplayed
              ? 'text-slate-600 dark:text-slate-400'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 text-balance break-words">
            {displayVenue
              ? `${
                  displayVenue.name === 'Sporthalle' && displayVenue.street
                    ? `Sporthalle ${displayVenue.street}`
                    : displayVenue.name
                }, ${displayVenue.city}`
              : getNoHallText(tie)}
          </span>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <div
          className={`min-w-[68px] rounded-lg px-2.5 py-1.5 text-center sm:min-w-[78px] ${resultBadge.cls}`}
        >
          <div className="tabular-nums text-sm font-black leading-tight sm:text-base">
            {resultBadge.text}
          </div>
          {resultBadge.sub && (
            <div className="mt-0.5 flex items-center justify-center gap-1 text-3xs font-bold uppercase tracking-wider opacity-90">
              {isLive && (
                <span className="animate-bvm-pulse h-1.5 w-1.5 rounded-full bg-red-500" />
              )}
              {isUpcomingUnplayed && (
                <Clock className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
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
});

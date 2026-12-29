import { memo, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarDays, Clock, Home, Sparkles } from 'lucide-react';
import { getTeamColor, type TeamColorMode } from '../../config/teamColors';
import { useLeagueData } from '../../context/LeagueDataContext';
import { summarizeTie } from '../../domain/aggregation';
import { isAwaitingResult } from '../../domain/tieStatus';
import { formatGermanDate, formatGermanTime } from '../../domain/timezone';
import {
  groupTiesByWeekend,
  type WeekendGroup,
} from '../../domain/weekendGrouping';
import type { Hall, Team, Tie } from '../../types/domain';
import { TeamClubCrest } from '../brand/TeamClubCrest';
import { TieNoteBadge } from './TieNoteBadge';
import { useGrowingCount } from './useGrowingCount';

interface WeekendScheduleViewProps {
  ties: Tie[];
  /** Changes with each filter, because then a new list starts */
  listKey: string;
  teamsById: Map<string, Team>;
  venuesById: Map<string, Hall>;
  colorMode?: TeamColorMode;
}

export function WeekendScheduleView({
  ties,
  listKey,
  teamsById,
  venuesById,
  colorMode = 'team',
}: WeekendScheduleViewProps) {
  const weekends = useMemo(
    () => groupTiesByWeekend(ties, venuesById),
    [ties, venuesById],
  );
  const count = useGrowingCount(ties.length, listKey, 70);
  const drawnWeekends = useMemo(() => {
    let matchesBefore = 0;
    return weekends.filter((weekend) => {
      const isDrawn = matchesBefore < count;
      matchesBefore += weekend.ties.length;
      return isDrawn;
    });
  }, [weekends, count]);

  if (weekends.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-12 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-[#111827] dark:text-slate-400">
        Keine Spieltage für diese Auswahl vorhanden.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {drawnWeekends.map((weekend) => (
        <WeekendSection
          key={weekend.key}
          weekend={weekend}
          teamsById={teamsById}
          venuesById={venuesById}
          colorMode={colorMode}
        />
      ))}
    </div>
  );
}

// `memo`: a list that grows does not draw its first weekends again
const WeekendSection = memo(function WeekendSection({
  weekend,
  teamsById,
  venuesById,
  colorMode,
}: {
  weekend: WeekendGroup;
  teamsById: Map<string, Team>;
  venuesById: Map<string, Hall>;
  colorMode: TeamColorMode;
}) {
  const { withSeasonParam } = useLeagueData();

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-[#111827]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3 sm:px-5 dark:border-slate-800 dark:bg-slate-900/70">
        <h2 className="inline-flex items-center gap-2 text-sm font-black tracking-tight text-slate-950 dark:text-white">
          <CalendarDays
            className="h-4 w-4 text-bvm-crimson dark:text-bvm-crimson-accent"
            aria-hidden="true"
          />
          <span className="tabular-nums">{weekend.label}</span>
        </h2>
        <span className="rounded-full bg-white px-2.5 py-0.5 text-2xs font-bold text-slate-600 ring-1 ring-slate-200/80 dark:bg-slate-950 dark:text-slate-300 dark:ring-slate-800">
          {weekend.ties.length}{' '}
          {weekend.ties.length === 1 ? 'Spiel' : 'Spiele'}
        </span>
      </div>

      {/* Prominent Heimspieltag-Übersicht whenever multiple BVM teams share a home hall on the same day */}
      {weekend.homeHallClusters.length > 0 && (
        <div className="space-y-2 border-b border-amber-200/80 bg-amber-50/75 px-4 py-3 sm:px-5 dark:border-amber-900/60 dark:bg-amber-950/35">
          {weekend.homeHallClusters.map((cluster) => (
            <div
              key={`${cluster.dateKey}-${cluster.venueId}`}
              className="space-y-2"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-bvm-crimson px-2.5 py-0.5 text-3xs font-extrabold uppercase tracking-wider text-white dark:bg-bvm-crimson-dark">
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  Heimspieltag-Übersicht
                </span>
                <span className="text-xs font-bold text-slate-900 dark:text-amber-100">
                  {cluster.dateLabel} · {cluster.venueName}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {cluster.ties.map((ct) => {
                  const tMeta = teamsById.get(ct.teamId);
                  return (
                    <Link
                      key={ct.id}
                      to={withSeasonParam(`/match/${ct.id}`)}
                      className="press-scale inline-flex items-center gap-1.5 rounded-lg border border-amber-300/80 bg-white px-2.5 py-1 text-xs font-bold text-slate-900 transition-colors hover:border-bvm-crimson hover:text-bvm-crimson dark:border-amber-800/80 dark:bg-slate-950 dark:text-slate-100 dark:hover:border-red-500"
                    >
                      <Home
                        className="h-3 w-3 text-bvm-crimson dark:text-bvm-crimson-accent"
                        aria-hidden="true"
                      />
                      <span className="tabular-nums text-slate-500 dark:text-slate-400">
                        {formatGermanTime(ct.scheduledAt)}
                      </span>
                      <span>{tMeta?.shortName ?? ct.homeTeamName}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Chronological Weekend Matches */}
      <div className="divide-y divide-slate-100 dark:divide-slate-800">
        {weekend.ties.map((tie) => {
          const tMeta = teamsById.get(tie.teamId);
          const teamColor = getTeamColor(
            tMeta ?? tie.teamId,
            tie.category,
            undefined,
            colorMode,
          );
          const venue = tie.venueOverride ?? venuesById.get(tie.venueId);
          const summary = summarizeTie(tie);
          const isLive = tie.status === 'live';
          const isCancelled = tie.status === 'cancelled';
          const hasScore =
            isLive ||
            summary.decidedDisciplines > 0 ||
            summary.bvmOutcome !== 'pending';
          const isUpcomingUnplayed =
            (tie.status === 'scheduled' || tie.status === 'postponed') &&
            !hasScore;
          const tieState = isLive
            ? 'live'
            : isUpcomingUnplayed
              ? 'upcoming'
              : isCancelled
                ? 'cancelled'
                : 'completed';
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
              key={tie.id}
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
              className={`group flex items-center justify-between gap-3 px-4 py-2.5 transition-colors sm:px-5 sm:py-3 ${
                isUpcomingUnplayed
                  ? 'upcoming-card-surface'
                  : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
              } ${upcomingEdgeClass}`}
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-2xs sm:gap-x-2 font-semibold text-slate-500 dark:text-slate-400">
                  <span className="tabular-nums text-slate-700 dark:text-slate-300">
                    {formatGermanDate(tie.scheduledAt)} ·{' '}
                    {formatGermanTime(tie.scheduledAt)}
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-3xs font-bold uppercase tracking-wide sm:tracking-wider ${
                      isUpcomingUnplayed
                        ? 'bg-slate-300/80 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        : tie.isHome
                          ? 'bg-slate-950 text-white dark:bg-white dark:text-slate-950'
                          : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {tie.isHome ? 'Heim' : 'Auswärts'}
                  </span>
                  {tMeta && (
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
                      {tMeta.shortName}
                    </span>
                  )}
                  <TieNoteBadge tie={tie} />
                  {venue && (
                    <span className="text-slate-500 dark:text-slate-400">
                      {venue.city}
                    </span>
                  )}
                </div>
                <div
                  className={`flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm font-bold ${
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
                  <span className="font-normal text-slate-400">vs.</span>
                  <span className="inline-flex min-w-0 items-center gap-1.5">
                    <span className={crestWrapCls}>
                      <TeamClubCrest teamName={tie.awayTeamName} size="xs" />
                    </span>
                    <span className="min-w-0 break-words">{tie.awayTeamName}</span>
                  </span>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2.5">
                {hasScore ? (
                  <span className="tabular-nums text-base font-black text-slate-950 dark:text-white">
                    {summary.homeMatches}:{summary.awayMatches}
                  </span>
                ) : isUpcomingUnplayed ? (
                  <span
                    className={`inline-flex flex-col items-end rounded-lg px-2 py-1 text-right ring-1 ${
                      tie.status === 'postponed'
                        ? 'bg-amber-100/90 text-amber-900 ring-amber-300/80 dark:bg-amber-950/70 dark:text-amber-200 dark:ring-amber-800/80'
                        : 'bg-slate-100/90 text-slate-700 ring-slate-400/80 dark:bg-slate-900/85 dark:text-slate-300 dark:ring-slate-600'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1 text-3xs font-extrabold uppercase tracking-wider">
                      <Clock className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                      <span>
                        {tie.status === 'postponed'
                          ? 'Verlegt'
                          : isAwaitingResult(tie)
                            ? 'Offen'
                            : 'Anstehend'}
                      </span>
                    </span>
                    <span className="tabular-nums text-3xs font-semibold opacity-80">
                      ST {tie.matchday}
                    </span>
                  </span>
                ) : (
                  <span className="rounded-lg bg-slate-100 px-2 py-1 text-3xs font-extrabold uppercase tracking-wider text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                    {isCancelled ? 'Abgesagt' : 'Offen'}
                  </span>
                )}
                <ArrowRight
                  className="hidden h-4 w-4 text-slate-400 sm:block dark:text-slate-500"
                  aria-hidden="true"
                />
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
});

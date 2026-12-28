import { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
} from 'lucide-react';
import { getTeamColor, type TeamColorMode } from '../../config/teamColors';
import { summarizeTie } from '../../domain/aggregation';
import {
  buildMonthGrid,
  findNextMatchDateKey,
  formatGermanMonthLabel,
  groupTiesByBerlinDate,
  pickInitialCalendarMonth,
  shiftYearMonth,
} from '../../domain/calendarGrid';
import { formatGermanDate, formatGermanTime } from '../../domain/timezone';
import {
  getTeamChipLabel,
  sortTeamsCanonical,
  type Team,
  type Tie,
  type Venue,
} from '../../types/domain';
import { useTodayKey } from '../live/useTodayKey';
import { TieMatchCard } from './TieMatchCard';

interface CalendarScheduleViewProps {
  ties: Tie[];
  teamsById: Map<string, Team>;
  venuesById: Map<string, Venue>;
  seasonId: string;
  /** Changes with each filter, but not with new results */
  listKey: string;
  colorMode?: TeamColorMode;
  onFilterTeam?: (teamId: string) => void;
}

const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'] as const;

function getIsoWeekNumber(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1));
  const dayNum = (dt.getUTCDay() + 6) % 7;
  dt.setUTCDate(dt.getUTCDate() - dayNum + 3);
  const firstThursday = new Date(Date.UTC(dt.getUTCFullYear(), 0, 4));
  const firstDayNum = (firstThursday.getUTCDay() + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - firstDayNum + 3);
  return 1 + Math.round((dt.getTime() - firstThursday.getTime()) / (7 * 86400_000));
}

export function CalendarScheduleView({
  ties,
  teamsById,
  venuesById,
  seasonId,
  listKey,
  colorMode = 'team',
  onFilterTeam,
}: CalendarScheduleViewProps) {
  const initialMonth = useMemo(
    () => pickInitialCalendarMonth(ties),
    // Re-pick only when switching season
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [seasonId],
  );

  const [viewMonth, setViewMonth] = useState(initialMonth);
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);
  const [weekOnly, setWeekOnly] = useState(false);

  const tiesByDate = useMemo(() => groupTiesByBerlinDate(ties), [ties]);

  useEffect(() => {
    setViewMonth(pickInitialCalendarMonth(ties));
    setSelectedDateKey(null);
    // Reset cleanly on season change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seasonId]);

  const allCells = useMemo(
    () => buildMonthGrid(viewMonth.year, viewMonth.month),
    [viewMonth],
  );

  const monthPrefix = `${viewMonth.year}-${String(viewMonth.month).padStart(2, '0')}-`;

  const monthMatchDates = useMemo(
    () =>
      Array.from(tiesByDate.keys())
        .filter((k) => k.startsWith(monthPrefix))
        .sort(),
    [tiesByDate, monthPrefix],
  );

  useEffect(() => {
    // A filter can leave the month without a match, and then the page looks empty
    if (monthMatchDates.length === 0) setViewMonth(pickInitialCalendarMonth(ties));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listKey]);

  const nextMatchDateKey = useMemo(() => findNextMatchDateKey(ties), [ties]);

  // Without a pick, select the next matchday, else the first one of the month
  const activeDateKey = useMemo(() => {
    if (selectedDateKey && selectedDateKey.startsWith(monthPrefix)) {
      return selectedDateKey;
    }
    if (nextMatchDateKey?.startsWith(monthPrefix)) {
      return nextMatchDateKey;
    }
    return monthMatchDates[0] ?? null;
  }, [selectedDateKey, monthPrefix, monthMatchDates, nextMatchDateKey]);

  const visibleCells = useMemo(() => {
    if (!weekOnly) return allCells;
    const anchorKey = activeDateKey ?? allCells.find((c) => c.inCurrentMonth)?.dateKey;
    const idx = anchorKey ? allCells.findIndex((c) => c.dateKey === anchorKey) : 0;
    const weekStart = Math.max(0, Math.floor((idx >= 0 ? idx : 0) / 7) * 7);
    return allCells.slice(weekStart, weekStart + 7);
  }, [weekOnly, allCells, activeDateKey]);

  const activeKw = useMemo(() => {
    const key = visibleCells[0]?.dateKey;
    return key ? getIsoWeekNumber(key) : null;
  }, [visibleCells]);

  const activeDayTies = useMemo(
    () => (activeDateKey ? tiesByDate.get(activeDateKey) ?? [] : []),
    [activeDateKey, tiesByDate],
  );

  const teamsInMonth = useMemo(() => {
    const ids = new Set<string>();
    for (const key of monthMatchDates) {
      for (const tie of tiesByDate.get(key) ?? []) {
        ids.add(tie.teamId);
      }
    }
    return sortTeamsCanonical(
      Array.from(ids)
        .map((id) => teamsById.get(id))
        .filter((t): t is Team => Boolean(t)),
    );
  }, [monthMatchDates, tiesByDate, teamsById]);

  const todayKey = useTodayKey();

  const handleJumpNextMatchday = () => {
    setViewMonth(pickInitialCalendarMonth(ties));
    setSelectedDateKey(nextMatchDateKey);
  };

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-[#111827]">
        {/* Month Navigation Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3.5 py-3 sm:px-5 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-label="Vorheriger Monat"
              onClick={() => {
                setViewMonth((m) => shiftYearMonth(m.year, m.month, -1));
                setSelectedDateKey(null);
              }}
              className="press-scale touch-manipulation inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <h2 className="min-w-[148px] text-center text-sm font-black tracking-tight text-slate-950 sm:text-base dark:text-white">
              {formatGermanMonthLabel(viewMonth.year, viewMonth.month)}
            </h2>
            <button
              type="button"
              aria-label="Nächster Monat"
              onClick={() => {
                setViewMonth((m) => shiftYearMonth(m.year, m.month, 1));
                setSelectedDateKey(null);
              }}
              className="press-scale touch-manipulation inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleJumpNextMatchday}
            className="press-scale touch-manipulation inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <CalendarDays
              className="h-3.5 w-3.5 text-bvm-crimson dark:text-bvm-crimson-accent"
              aria-hidden="true"
            />
            <span>Nächster Spieltag</span>
          </button>
        </div>

        {/* Team Color Legend for Current Month */}
        {teamsInMonth.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-slate-100 bg-white px-4 py-2 text-[11px] font-bold text-slate-600 dark:border-slate-800 dark:bg-[#111827] dark:text-slate-300">
            {teamsInMonth.map((tm) => {
              const color = getTeamColor(tm, undefined, undefined, colorMode);
              return (
                <span key={tm.id} className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: color.accentHex }}
                    aria-hidden="true"
                  />
                  <span>{tm.shortName}</span>
                </span>
              );
            })}
          </div>
        )}

        {/* Weekday Header */}
        <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50/70 text-center text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-400">
          {WEEKDAYS.map((wd) => (
            <div key={wd} className="py-2">
              {wd}
            </div>
          ))}
        </div>

        {/* 7-Column Month or Collapsed Week Grid (zero horizontal overflow on 375px mobile) */}
        <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 dark:divide-slate-800">
          {visibleCells.map((cell) => {
            const dayTies = tiesByDate.get(cell.dateKey) ?? [];
            const isSelected = activeDateKey === cell.dateKey;
            const isToday = todayKey === cell.dateKey;
            const hasMatches = dayTies.length > 0;

            return (
              <button
                key={cell.dateKey}
                type="button"
                aria-label={`${cell.dayOfMonth}. ${formatGermanMonthLabel(cell.year, cell.month)}${hasMatches ? `, ${dayTies.length} ${dayTies.length === 1 ? 'Spiel' : 'Spiele'}` : ''}`}
                aria-pressed={isSelected}
                onClick={() => {
                  if (!cell.inCurrentMonth) {
                    setViewMonth({ year: cell.year, month: cell.month });
                  }
                  setSelectedDateKey(cell.dateKey);
                }}
                className={`touch-manipulation flex min-h-[54px] flex-col items-stretch justify-start gap-1 p-1 text-left transition-colors sm:min-h-[96px] sm:p-1.5 ${
                  !cell.inCurrentMonth
                    ? 'bg-slate-50/60 text-slate-300 dark:bg-slate-950/50 dark:text-slate-600'
                    : cell.isWeekend
                      ? 'bg-slate-50/40 text-slate-900 dark:bg-slate-900/20 dark:text-slate-100'
                      : 'bg-white text-slate-900 dark:bg-[#111827] dark:text-slate-100'
                } ${
                  isSelected
                    ? 'ring-2 ring-inset ring-bvm-crimson dark:ring-bvm-crimson-accent'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <div className="flex items-center justify-between gap-0.5">
                  <span
                    className={`tabular-nums inline-flex h-5 min-w-[20px] items-center justify-center rounded-full px-1 text-[11px] font-bold ${
                      isToday
                        ? 'bg-bvm-crimson text-white dark:bg-bvm-crimson-dark'
                        : isSelected
                          ? 'font-black text-bvm-crimson dark:text-bvm-crimson-accent'
                          : ''
                    }`}
                  >
                    {cell.dayOfMonth}
                  </span>
                  {hasMatches && (
                    <span className="tabular-nums hidden rounded bg-slate-100 px-1 text-[9px] font-extrabold text-slate-600 sm:inline dark:bg-slate-800 dark:text-slate-300">
                      {dayTies.length}
                    </span>
                  )}
                </div>

                {/* Mobile: Compact Team-Colored Indicator Dots */}
                {hasMatches && (
                  <div className="mt-auto flex flex-wrap justify-center gap-0.5 pb-0.5 sm:hidden">
                    {dayTies.slice(0, 5).map((t) => {
                      const color = getTeamColor(
                        teamsById.get(t.teamId) ?? t.teamId,
                        t.category,
                        undefined,
                        colorMode,
                      );
                      return (
                        <span
                          key={t.id}
                          className={`h-1.5 w-1.5 rounded-full ${
                            t.status === 'cancelled' ? 'opacity-30' : ''
                          }`}
                          style={{ backgroundColor: color.accentHex }}
                          aria-hidden="true"
                        />
                      );
                    })}
                    {dayTies.length > 5 && (
                      <span className="text-[8px] font-black text-slate-400">
                        +
                      </span>
                    )}
                  </div>
                )}

                {/* Desktop: Color-Coded Match Pills */}
                {hasMatches && (
                  <div className="hidden space-y-1 sm:block">
                    {dayTies.slice(0, 3).map((t) => {
                      const team = teamsById.get(t.teamId);
                      const color = getTeamColor(
                        team ?? t.teamId,
                        t.category,
                        undefined,
                        colorMode,
                      );
                      const summary = summarizeTie(t);
                      const showScore =
                        t.status === 'live' ||
                        summary.bvmOutcome !== 'pending';
                      return (
                        <div
                          key={t.id}
                          className={`flex items-center justify-between gap-1 truncate rounded px-1.5 py-0.5 text-[10px] font-bold text-white ${
                            t.status === 'cancelled'
                              ? 'line-through opacity-50'
                              : ''
                          }`}
                          style={{ backgroundColor: color.accentHex }}
                        >
                          <span className="tabular-nums truncate">
                            {team ? getTeamChipLabel(team) : 'BVM'} ·{' '}
                            {formatGermanTime(t.scheduledAt).replace(' Uhr', '')}
                          </span>
                          {showScore && (
                            <span className="tabular-nums shrink-0 rounded bg-black/25 px-1 text-[9px] font-black">
                              {summary.homeMatches}:{summary.awayMatches}
                            </span>
                          )}
                        </div>
                      );
                    })}
                    {dayTies.length > 3 && (
                      <div className="px-1 text-[9px] font-bold text-slate-500 dark:text-slate-400">
                        +{dayTies.length - 3} weitere
                      </div>
                    )}
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* Collapsible Month <-> ISO Week Strip Toggle */}
        <div className="flex items-center justify-center border-t border-slate-100 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-900/50">
          <button
            type="button"
            onClick={() => setWeekOnly((prev) => !prev)}
            className="touch-manipulation inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-bold text-slate-600 hover:bg-white hover:text-slate-950 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            {weekOnly ? (
              <>
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  Ganzen Monat zeigen
                  {activeKw ? ` (aktuell KW ${activeKw})` : ''}
                </span>
              </>
            ) : (
              <>
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Nur Woche zeigen</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Selected Day Match Cards */}
      <section className="space-y-3" aria-live="polite">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <h3 className="text-xs font-extrabold uppercase tracking-[0.12em] text-slate-600 dark:text-slate-300">
            {activeDateKey && activeDayTies.length > 0
              ? `Spiele am ${formatGermanDate(activeDayTies[0]!.scheduledAt)}`
              : 'Ausgewählter Tag'}
          </h3>
          {activeDayTies.length > 0 && (
            <span className="tabular-nums text-[11px] font-bold text-slate-500 dark:text-slate-400">
              {activeDayTies.length}{' '}
              {activeDayTies.length === 1 ? 'Begegnung' : 'Begegnungen'}
            </span>
          )}
        </div>

        {activeDayTies.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-8 text-center text-xs font-medium text-slate-500 dark:border-slate-700 dark:bg-[#111827] dark:text-slate-400">
            An diesem Tag sind keine Begegnungen für deine Filterauswahl
            angesetzt.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3.5 xl:grid-cols-2">
            {activeDayTies.map((tie) => (
              <TieMatchCard
                key={tie.id}
                tie={tie}
                team={teamsById.get(tie.teamId)}
                venue={venuesById.get(tie.venueId)}
                colorMode={colorMode}
                onFilterTeam={onFilterTeam}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

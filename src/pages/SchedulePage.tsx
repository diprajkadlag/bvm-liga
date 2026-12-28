import { useMemo, useState } from 'react';
import { useAutoAnimate } from '@formkit/auto-animate/react';
import { LayoutGroup, motion } from 'motion/react';
import { useSearchParams } from 'react-router-dom';
import {
  CalendarDays,
  CalendarPlus,
  CalendarRange,
  CalendarX2,
  List,
  MapPin,
  Rows2,
  type LucideIcon,
} from 'lucide-react';
import { CalendarScheduleView } from '../components/schedule/CalendarScheduleView';
import { HallDirectoryView } from '../components/schedule/HallDirectoryView';
import {
  ScheduleFilters,
  type StatusFilter,
  type VenueFilter,
} from '../components/schedule/ScheduleFilters';
import { ScheduleStandingsSidebar } from '../components/schedule/ScheduleStandingsSidebar';
import { TeamSelectorDropdown } from '../components/schedule/TeamSelectorDropdown';
import { TieListCard } from '../components/schedule/TieListCard';
import { TieMatchCard } from '../components/schedule/TieMatchCard';
import { WeekendScheduleView } from '../components/schedule/WeekendScheduleView';
import { CategorySwitch } from '../components/teams/CategorySwitch';
import type { TeamColorMode } from '../config/teamColors';
import { useLeagueData } from '../context/LeagueDataContext';
import { sortScheduleTies } from '../domain/scheduleSort';
import {
  formatGermanMonthYear,
  getBerlinMonthKey,
} from '../domain/timezone';
import {
  sortTeamsCanonical,
  type CategoryFilter,
  type Tie,
} from '../types/domain';
import { buildScheduleIcs, downloadIcsFile } from '../utils/icsExport';

type ScheduleRow =
  | { kind: 'month'; key: string; label: string }
  | { kind: 'tie'; key: string; tie: Tie };

type ScheduleMonthGroup = {
  key: string;
  label: string;
  ties: Tie[];
};

type ScheduleViewMode =
  | 'karten'
  | 'liste'
  | 'kalender'
  | 'wochenende'
  | 'hallen';

const TAB_SPRING = {
  type: 'spring' as const,
  stiffness: 520,
  damping: 38,
  mass: 0.7,
};

const VIEW_TABS: { id: ScheduleViewMode; label: string; icon: LucideIcon }[] = [
  { id: 'karten', label: 'Karten', icon: Rows2 },
  { id: 'liste', label: 'Liste', icon: List },
  { id: 'kalender', label: 'Kalender', icon: CalendarDays },
  { id: 'wochenende', label: 'Wochenende', icon: CalendarRange },
  { id: 'hallen', label: 'Hallen', icon: MapPin },
];

export function SchedulePage() {
  const {
    loading,
    clubConfig,
    currentSeason,
    seasonId,
    isArchivedSeason,
    myTeam,
    teams,
    teamsById,
    venuesById,
    halls,
    ties,
    standings,
    standingsByTeamId,
  } = useLeagueData();
  const [searchParams, setSearchParams] = useSearchParams();
  const [icsNotice, setIcsNotice] = useState<string | null>(null);
  const [colorMode, setColorMode] = useState<TeamColorMode>(() => {
    try {
      return localStorage.getItem('bvm_liga_color_mode') === 'club'
        ? 'club'
        : 'team';
    } catch {
      return 'team';
    }
  });
  const handleColorModeChange = (next: TeamColorMode) => {
    setColorMode(next);
    try {
      localStorage.setItem('bvm_liga_color_mode', next);
    } catch {
      // Ignore storage errors
    }
  };
  const [listRef] = useAutoAnimate<HTMLDivElement>({
    duration: 200,
    easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
  });

  const rawView = searchParams.get('view') || 'karten';
  const viewMode: ScheduleViewMode =
    rawView === 'liste' ||
    rawView === 'kalender' ||
    rawView === 'wochenende' ||
    rawView === 'hallen'
      ? rawView
      : 'karten';
  const enableYouth = clubConfig?.enableYouthCategory ?? false;
  const hasExplicitCat = searchParams.has('cat');
  const hasExplicitTeam = searchParams.has('team');
  const rawCat = searchParams.get('cat') || 'all';
  const selectedCategory: CategoryFilter = !enableYouth
    ? 'senioren'
    : hasExplicitCat
      ? rawCat === 'senioren' || rawCat === 'jugend'
        ? rawCat
        : 'all'
      : myTeam
        ? myTeam.category
        : 'all';

  const selectedTeam = hasExplicitTeam
    ? searchParams.get('team') || 'all'
    : myTeam &&
        (selectedCategory === 'all' || myTeam.category === selectedCategory)
      ? myTeam.id
      : 'all';
  const selectedVenue = (searchParams.get('venue') || 'all') as VenueFilter;
  const selectedStatus = (searchParams.get('status') || 'all') as StatusFilter;

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    next.set(key, value);
    setSearchParams(next, { replace: true });
  };

  const handleCategoryChange = (nextCat: CategoryFilter) => {
    const next = new URLSearchParams(searchParams);
    next.set('cat', nextCat);
    if (
      !hasExplicitTeam ||
      (selectedTeam !== 'all' &&
        nextCat !== 'all' &&
        teamsById.get(selectedTeam)?.category !== nextCat)
    ) {
      next.set('team', 'all');
    }
    setSearchParams(next, { replace: true });
  };

  const allSortedTeams = useMemo(() => sortTeamsCanonical(teams), [teams]);
  const seniorCount = useMemo(
    () => allSortedTeams.filter((t) => t.category === 'senioren').length,
    [allSortedTeams],
  );
  const youthCount = useMemo(
    () => allSortedTeams.filter((t) => t.category === 'jugend').length,
    [allSortedTeams],
  );

  const visibleTeams = useMemo(() => {
    if (selectedCategory === 'senioren') {
      return allSortedTeams.filter((t) => t.category === 'senioren');
    }
    if (selectedCategory === 'jugend') {
      return allSortedTeams.filter((t) => t.category === 'jugend');
    }
    return allSortedTeams;
  }, [allSortedTeams, selectedCategory]);

  const scopedTies = useMemo(() => {
    if (selectedCategory === 'senioren') {
      return ties.filter((t) => t.category === 'senioren');
    }
    if (selectedCategory === 'jugend') {
      return ties.filter((t) => t.category === 'jugend');
    }
    return ties;
  }, [ties, selectedCategory]);

  const filteredTies = useMemo(() => {
    const filtered = scopedTies.filter((tie) => {
      if (selectedTeam !== 'all' && tie.teamId !== selectedTeam) return false;
      if (selectedVenue === 'home' && !tie.isHome) return false;
      if (selectedVenue === 'away' && tie.isHome) return false;
      if (
        selectedStatus === 'upcoming' &&
        tie.status !== 'scheduled' &&
        tie.status !== 'live' &&
        tie.status !== 'postponed'
      ) {
        return false;
      }
      if (selectedStatus === 'completed' && tie.status !== 'completed') {
        return false;
      }
      return true;
    });
    return sortScheduleTies(filtered, selectedStatus);
  }, [scopedTies, selectedTeam, selectedVenue, selectedStatus]);

  // Flat list for Liste mode (@formkit/auto-animate)
  const rows = useMemo<ScheduleRow[]>(() => {
    const out: ScheduleRow[] = [];
    let lastMonth = '';
    for (const tie of filteredTies) {
      const monthKey = getBerlinMonthKey(tie.scheduledAt);
      if (monthKey !== lastMonth) {
        lastMonth = monthKey;
        out.push({
          kind: 'month',
          key: `month-${monthKey}`,
          label: formatGermanMonthYear(tie.scheduledAt),
        });
      }
      out.push({ kind: 'tie', key: tie.id, tie });
    }
    return out;
  }, [filteredTies]);

  // Grouped months for Karten mode (preserves exact <h2> month order)
  const monthGroups = useMemo<ScheduleMonthGroup[]>(() => {
    const groups: ScheduleMonthGroup[] = [];
    for (const tie of filteredTies) {
      const monthKey = getBerlinMonthKey(tie.scheduledAt);
      const last = groups[groups.length - 1];
      if (!last || last.key !== monthKey) {
        groups.push({
          key: monthKey,
          label: formatGermanMonthYear(tie.scheduledAt),
          ties: [tie],
        });
      } else {
        last.ties.push(tie);
      }
    }
    return groups;
  }, [filteredTies]);

  const handleExportIcs = () => {
    const teamLabel =
      selectedTeam === 'all'
        ? '1. BV Mülheim'
        : teamsById.get(selectedTeam)?.name ?? selectedTeam;
    const calName = `BVM Liga — ${teamLabel} (${currentSeason.shortLabel})`;
    const ics = buildScheduleIcs({
      ties: filteredTies,
      teamsById,
      venuesById,
      seasonId,
      calendarName: calName,
    });
    const fileSlug = selectedTeam === 'all' ? 'alle-teams' : selectedTeam;
    const filename = `bvm-liga-${seasonId}-${fileSlug}.ics`;
    downloadIcsFile(filename, ics);
    setIcsNotice(
      `Kalender exportiert: ${filename} (${filteredTies.length} Termine)`,
    );
    window.setTimeout(() => setIcsNotice(null), 4000);
  };

  const resetFilters = () => {
    const next = new URLSearchParams();
    next.set('view', viewMode);
    if (enableYouth) next.set('cat', 'all');
    next.set('team', 'all');
    next.set('venue', 'all');
    next.set('status', 'all');
    if (isArchivedSeason) next.set('season', currentSeason.id);
    setSearchParams(next, { replace: true });
  };

  const showSidebarLayout =
    viewMode === 'karten' || viewMode === 'liste' || viewMode === 'kalender';

  if (loading) {
    return (
      <div className="space-y-4" aria-hidden="true">
        <div className="h-[112px] animate-pulse rounded-2xl bg-white dark:bg-[#111827]" />
        <div className="h-[88px] animate-pulse rounded-xl bg-white dark:bg-[#111827]" />
        <div className="h-[88px] animate-pulse rounded-xl bg-white dark:bg-[#111827]" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-black tracking-tight text-slate-950 sm:text-2xl dark:text-white">
            Spielplan
          </h1>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {currentSeason.label}
            {isArchivedSeason ? ' (Archiv)' : ''} ·{' '}
            {viewMode === 'hallen'
              ? `${halls.length} Hallen`
              : viewMode === 'wochenende'
                ? `${scopedTies.length} Vereinsbegegnungen`
                : `${filteredTies.length} ${filteredTies.length === 1 ? 'Begegnung' : 'Begegnungen'} angezeigt`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {enableYouth && (
            <CategorySwitch
              value={selectedCategory}
              onChange={handleCategoryChange}
              counts={{
                all: allSortedTeams.length,
                senioren: seniorCount,
                jugend: youthCount,
              }}
            />
          )}
          <button
            type="button"
            disabled={filteredTies.length === 0}
            onClick={handleExportIcs}
            className="press-scale touch-manipulation inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <CalendarPlus
              className="h-3.5 w-3.5 text-bvm-crimson dark:text-bvm-crimson-accent"
              aria-hidden="true"
            />
            <span>Spielplan als .ics exportieren</span>
          </button>
        </div>
      </div>

      {/* Unified Controls Row: Mannschaften Dropdown (left) + Icon Pill Sub-Tabs (right) */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        {viewMode !== 'hallen' && (
          <TeamSelectorDropdown
            teams={visibleTeams}
            selectedCategory={selectedCategory}
            selectedTeam={selectedTeam}
            colorMode={colorMode}
            onChange={(val) => updateParam('team', val)}
          />
        )}

        <LayoutGroup id="schedule-subtabs">
          <div className="relative max-w-full">
            <div
              role="tablist"
              aria-label="Spielplan-Ansicht"
              className="no-scrollbar flex max-w-full items-center gap-0.5 overflow-x-auto rounded-full border border-slate-200/90 bg-slate-100/90 p-1 pr-6 sm:inline-flex sm:pr-1 dark:border-slate-800 dark:bg-slate-900/90"
            >
              {VIEW_TABS.map(({ id, label, icon: Icon }) => {
                const active = viewMode === id;
                return (
                  <button
                    key={id}
                    role="tab"
                    type="button"
                    aria-selected={active}
                    onClick={() => updateParam('view', id)}
                    className={`relative touch-manipulation inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-bold transition-colors sm:px-3.5 ${
                      active
                        ? 'text-white'
                        : 'text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="schedule-subtab-pill"
                        transition={TAB_SPRING}
                        className="absolute inset-0 rounded-full bg-bvm-crimson shadow-xs dark:bg-bvm-crimson-dark"
                      />
                    )}
                    <span className="relative z-10 inline-flex items-center gap-1.5">
                      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{label}</span>
                    </span>
                  </button>
                );
              })}
            </div>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 w-7 rounded-r-full bg-gradient-to-l from-slate-200/90 to-transparent sm:hidden dark:from-slate-950/90"
            />
          </div>
        </LayoutGroup>
      </div>

      {icsNotice && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
        >
          {icsNotice}
        </div>
      )}

      {viewMode === 'wochenende' && (
        <WeekendScheduleView
          ties={
            selectedTeam === 'all'
              ? scopedTies
              : scopedTies.filter((t) => t.teamId === selectedTeam)
          }
          teamsById={teamsById}
          venuesById={venuesById}
          colorMode={colorMode}
        />
      )}

      {viewMode === 'hallen' && (
        <HallDirectoryView
          halls={halls}
          ties={scopedTies}
          teamsById={teamsById}
          isArchivedSeason={isArchivedSeason}
        />
      )}

      {showSidebarLayout && (
        <div className="space-y-4 lg:grid lg:grid-cols-[290px_minmax(0,1fr)] lg:items-start lg:gap-5 lg:space-y-0">
          <ScheduleStandingsSidebar
            teams={visibleTeams}
            ties={scopedTies}
            standings={standings}
            standingsByTeamId={standingsByTeamId}
            selectedTeam={selectedTeam}
            colorMode={colorMode}
            onSelectTeam={(val) => updateParam('team', val)}
          />

          <div className="min-w-0 space-y-4">
            <ScheduleFilters
              selectedVenue={selectedVenue}
              selectedStatus={selectedStatus}
              colorMode={colorMode}
              onVenueChange={(val) => updateParam('venue', val)}
              onStatusChange={(val) => updateParam('status', val)}
              onColorModeChange={handleColorModeChange}
            />

            {viewMode === 'kalender' && (
              <CalendarScheduleView
                ties={filteredTies}
                teamsById={teamsById}
                venuesById={venuesById}
                seasonId={seasonId}
                colorMode={colorMode}
                onFilterTeam={(tid) => updateParam('team', tid)}
              />
            )}

            {viewMode === 'karten' &&
              (monthGroups.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white py-12 text-center dark:border-slate-700 dark:bg-[#111827]">
                  <CalendarX2
                    className="h-8 w-8 text-slate-300 dark:text-slate-600"
                    aria-hidden="true"
                  />
                  <p className="mt-2 text-sm font-semibold text-slate-700 dark:text-slate-300">
                    Keine Spiele für diese Filterauswahl
                  </p>
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="press-scale mt-3 rounded-lg bg-slate-950 px-3.5 py-2 text-xs font-semibold text-white dark:bg-white dark:text-slate-950"
                  >
                    Filter zurücksetzen
                  </button>
                </div>
              ) : (
                <div className="space-y-6">
                  {monthGroups.map((group) => (
                    <section key={group.key} className="space-y-3">
                      <h2 className="px-1 text-xs font-bold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
                        {group.label}
                      </h2>
                      <div className="grid grid-cols-1 gap-3.5 xl:grid-cols-2">
                        {group.ties.map((tie) => (
                          <TieMatchCard
                            key={tie.id}
                            tie={tie}
                            team={teamsById.get(tie.teamId)}
                            venue={venuesById.get(tie.venueId)}
                            colorMode={colorMode}
                            onFilterTeam={(tid) => updateParam('team', tid)}
                          />
                        ))}
                      </div>
                    </section>
                  ))}
                </div>
              ))}

            {viewMode === 'liste' &&
              (rows.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white py-12 text-center dark:border-slate-700 dark:bg-[#111827]">
                  <CalendarX2
                    className="h-8 w-8 text-slate-300 dark:text-slate-600"
                    aria-hidden="true"
                  />
                  <p className="mt-2 text-sm font-semibold text-slate-700 dark:text-slate-300">
                    Keine Spiele für diese Filterauswahl
                  </p>
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="press-scale mt-3 rounded-lg bg-slate-950 px-3.5 py-2 text-xs font-semibold text-white dark:bg-white dark:text-slate-950"
                  >
                    Filter zurücksetzen
                  </button>
                </div>
              ) : (
                <div ref={listRef} className="space-y-2.5">
                  {rows.map((row) =>
                    row.kind === 'month' ? (
                      <h2
                        key={row.key}
                        className="px-1 pt-3 text-xs font-bold uppercase tracking-[0.12em] text-slate-500 first:pt-0 dark:text-slate-400"
                      >
                        {row.label}
                      </h2>
                    ) : (
                      <TieListCard
                        key={row.key}
                        tie={row.tie}
                        team={teamsById.get(row.tie.teamId)}
                        venue={venuesById.get(row.tie.venueId)}
                        colorMode={colorMode}
                      />
                    ),
                  )}
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}

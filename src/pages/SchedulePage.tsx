import { useMemo, useState } from 'react';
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
import { DataErrorCard } from '../components/layout/DataErrorCard';
import { CalendarScheduleView } from '../components/schedule/CalendarScheduleView';
import { HallDirectoryView } from '../components/schedule/HallDirectoryView';
import { MatchCards, MatchRows } from '../components/schedule/MatchLists';
import {
  ScheduleFilters,
  type StatusFilter,
  type VenueFilter,
} from '../components/schedule/ScheduleFilters';
import { ScheduleStandingsSidebar } from '../components/schedule/ScheduleStandingsSidebar';
import { TeamSelectorDropdown } from '../components/schedule/TeamSelectorDropdown';
import { WeekendScheduleView } from '../components/schedule/WeekendScheduleView';
import { CategorySwitch } from '../components/teams/CategorySwitch';
import { useTabInView } from '../components/ui/useTabInView';
import type { TeamColorMode } from '../config/teamColors';
import { useLeagueData } from '../context/LeagueDataContext';
import { sortScheduleTies } from '../domain/scheduleSort';
import { sortTeamsCanonical, type CategoryFilter } from '../types/domain';
import { buildScheduleIcs, downloadIcsFile } from '../utils/icsExport';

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
    error,
    reload,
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

  const rawView = searchParams.get('view') || 'karten';
  const viewMode: ScheduleViewMode =
    rawView === 'liste' ||
    rawView === 'kalender' ||
    rawView === 'wochenende' ||
    rawView === 'hallen'
      ? rawView
      : 'karten';
  const tabBarRef = useTabInView(viewMode);
  const enableYouth = clubConfig?.enableYouthCategory ?? false;
  const hasExplicitCat = searchParams.has('cat');
  const hasExplicitTeam = searchParams.has('team');
  const rawCat = searchParams.get('cat') || 'all';
  const linkedTeam = teamsById.get(searchParams.get('team') ?? '');
  const selectedCategory: CategoryFilter = !enableYouth
    ? 'senioren'
    : hasExplicitCat
      ? rawCat === 'senioren' || rawCat === 'jugend'
        ? rawCat
        : 'all'
      : myTeam
        ? // A link to a team shows this team, also when the favourite is another one
          (linkedTeam ?? myTeam).category
        : 'all';

  // A team that does not play in this season counts as "all teams"
  const selectedTeam = hasExplicitTeam
    ? (linkedTeam?.id ?? 'all')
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

  // The weekend view has no home/away and status filter, only the team choice
  const weekendTies = useMemo(
    () =>
      selectedTeam === 'all'
        ? scopedTies
        : scopedTies.filter((t) => t.teamId === selectedTeam),
    [scopedTies, selectedTeam],
  );
  const shownTies = viewMode === 'wochenende' ? weekendTies : filteredTies;
  const listKey = [
    selectedCategory,
    selectedTeam,
    selectedVenue,
    selectedStatus,
  ].join();

  const handleExportIcs = () => {
    const teamLabel =
      selectedTeam === 'all'
        ? '1. BV Mülheim'
        : teamsById.get(selectedTeam)?.name ?? selectedTeam;
    const calName = `BVM Liga — ${teamLabel} (${currentSeason.shortLabel})`;
    const ics = buildScheduleIcs({
      ties: shownTies,
      teamsById,
      venuesById,
      seasonId,
      calendarName: calName,
    });
    const fileSlug = selectedTeam === 'all' ? 'alle-teams' : selectedTeam;
    const filename = `bvm-liga-${seasonId}-${fileSlug}.ics`;
    downloadIcsFile(filename, ics);
    setIcsNotice(
      `Kalender exportiert: ${filename} (${shownTies.length} Termine)`,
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
      <div className="min-h-[100dvh] space-y-4" aria-hidden="true">
        <div className="h-[112px] animate-pulse rounded-2xl bg-white dark:bg-[#111827]" />
        <div className="h-[88px] animate-pulse rounded-xl bg-white dark:bg-[#111827]" />
        <div className="h-[88px] animate-pulse rounded-xl bg-white dark:bg-[#111827]" />
      </div>
    );
  }

  if (error) {
    return <DataErrorCard message={error} onRetry={() => void reload()} />;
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
                ? `${weekendTies.length} Vereinsbegegnungen`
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
            disabled={shownTies.length === 0}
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
              ref={tabBarRef}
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
          ties={weekendTies}
          listKey={listKey}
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
                listKey={listKey}
                colorMode={colorMode}
                onFilterTeam={(tid) => updateParam('team', tid)}
              />
            )}

            {viewMode === 'karten' &&
              (filteredTies.length === 0 ? (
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
                <MatchCards
                  ties={filteredTies}
                  listKey={listKey}
                  teamsById={teamsById}
                  venuesById={venuesById}
                  colorMode={colorMode}
                  onFilterTeam={(tid) => updateParam('team', tid)}
                />
              ))}

            {viewMode === 'liste' &&
              (filteredTies.length === 0 ? (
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
                <MatchRows
                  ties={filteredTies}
                  listKey={listKey}
                  teamsById={teamsById}
                  venuesById={venuesById}
                  colorMode={colorMode}
                />
              ))}
          </div>
        </div>
      )}
    </div>
  );
}

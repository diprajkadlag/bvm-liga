import { useMemo, useState } from 'react';
import { LayoutGroup, motion } from 'motion/react';
import { useSearchParams } from 'react-router-dom';
import { CalendarPlus } from 'lucide-react';
import { TieListCard } from '../components/schedule/TieListCard';
import { CategorySwitch } from '../components/teams/CategorySwitch';
import { LineupPlannerPanel } from '../components/teams/LineupPlannerPanel';
import { PlayerStatsPanel } from '../components/teams/PlayerStatsPanel';
import { RosterPanel } from '../components/teams/RosterPanel';
import { StandingsTable } from '../components/teams/StandingsTable';
import { TeamOverviewCard } from '../components/teams/TeamOverviewCard';
import { useCaptainAuth } from '../context/CaptainAuthContext';
import { useLeagueData } from '../context/LeagueDataContext';
import { computeTeamRecord } from '../domain/aggregation';
import { sortScheduleTies } from '../domain/scheduleSort';
import { getTeamStandingRank } from '../domain/standings';
import type { TeamCategory } from '../types/domain';
import { buildScheduleIcs, downloadIcsFile } from '../utils/icsExport';

type TeamsTab =
  | 'overview'
  | 'tabelle'
  | 'bilanzen'
  | 'meldeliste'
  | 'planer'
  | 'spielplan';

const TAB_SPRING = {
  type: 'spring' as const,
  stiffness: 520,
  damping: 38,
  mass: 0.7,
};

const TEAM_TABS: { id: TeamsTab; label: string }[] = [
  { id: 'overview', label: 'Übersicht' },
  { id: 'tabelle', label: 'Tabelle' },
  { id: 'bilanzen', label: 'Bilanzen' },
  { id: 'meldeliste', label: 'Meldeliste' },
  { id: 'planer', label: 'Aufstellungs-Planer' },
  { id: 'spielplan', label: 'Spielplan' },
];

export function TeamsPage() {
  const {
    loading,
    clubConfig,
    currentSeason,
    seasonId,
    isArchivedSeason,
    teams,
    teamsById,
    venuesById,
    ties,
    standings,
    standingsByTeamId,
    rostersByTeamId,
    saveTie,
  } = useLeagueData();
  const { isUnlocked, openPinModal } = useCaptainAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [category, setCategory] = useState<TeamCategory>('senioren');
  const [icsNotice, setIcsNotice] = useState<string | null>(null);

  const enableYouth = clubConfig?.enableYouthCategory ?? false;
  const playerNameMode = clubConfig?.privacy.playerNameMode ?? 'full';
  const activeCategory: TeamCategory = enableYouth ? category : 'senioren';

  const filteredTeams = useMemo(() => {
    return teams
      .filter((t) => t.category === activeCategory)
      .sort((a, b) => a.number - b.number);
  }, [teams, activeCategory]);

  const rawTab = searchParams.get('tab') || 'overview';
  const activeTab: TeamsTab =
    rawTab === 'tabelle' ||
    rawTab === 'bilanzen' ||
    rawTab === 'meldeliste' ||
    rawTab === 'planer' ||
    rawTab === 'spielplan'
      ? rawTab
      : 'overview';

  const paramTeamId = searchParams.get('team');
  const firstTeamWithStandings = useMemo(
    () =>
      filteredTeams.find(
        (t) => (standingsByTeamId.get(t.id)?.rows.length ?? 0) > 0,
      ) ?? filteredTeams[0],
    [filteredTeams, standingsByTeamId],
  );

  // Neutral fallback team when a detail tab needs one specific team
  const resolvedTeamId = useMemo(() => {
    if (paramTeamId === 'all' && activeTab === 'bilanzen') return 'all';
    if (paramTeamId && filteredTeams.some((t) => t.id === paramTeamId)) {
      return paramTeamId;
    }
    return firstTeamWithStandings?.id ?? filteredTeams[0]?.id ?? 'bvm-7';
  }, [paramTeamId, activeTab, filteredTeams, firstTeamWithStandings]);

  const activeTeam =
    resolvedTeamId === 'all' ? undefined : teamsById.get(resolvedTeamId);

  const updateParams = (patch: Record<string, string>) => {
    const next = new URLSearchParams(searchParams);
    for (const [k, v] of Object.entries(patch)) {
      next.set(k, v);
    }
    setSearchParams(next, { replace: true });
  };

  const teamTies = useMemo(() => {
    const list =
      resolvedTeamId === 'all'
        ? ties.filter((t) => enableYouth || t.category === 'senioren')
        : ties.filter((t) => t.teamId === resolvedTeamId);
    return sortScheduleTies(list, 'all');
  }, [ties, resolvedTeamId, enableYouth]);

  const handleExportTeamIcs = () => {
    const targetTies = teamTies;
    const label = activeTeam?.name ?? '1. BV Mülheim';
    const ics = buildScheduleIcs({
      ties: targetTies,
      teamsById,
      venuesById,
      seasonId,
      calendarName: `BVM Liga — ${label} (${currentSeason.shortLabel})`,
    });
    const slug = activeTeam?.id ?? 'alle-teams';
    const filename = `bvm-liga-${seasonId}-${slug}.ics`;
    downloadIcsFile(filename, ics);
    setIcsNotice(`Kalender exportiert: ${filename} (${targetTies.length} Termine)`);
    window.setTimeout(() => setIcsNotice(null), 4000);
  };

  if (loading) {
    return (
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="h-[240px] animate-pulse rounded-2xl bg-white dark:bg-[#111827]"
          />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-black tracking-tight text-slate-950 sm:text-2xl dark:text-white">
            Mannschaften
          </h1>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {clubConfig?.clubName ?? '1. BV Mülheim'} · {currentSeason.label}
            {isArchivedSeason ? ' (Archiv)' : ''} · {filteredTeams.length} Teams
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeTab !== 'overview' && (
            <button
              type="button"
              disabled={teamTies.length === 0}
              onClick={handleExportTeamIcs}
              className="press-scale touch-manipulation inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <CalendarPlus
                className="h-3.5 w-3.5 text-bvm-crimson dark:text-bvm-crimson-accent"
                aria-hidden="true"
              />
              <span>Team .ics exportieren</span>
            </button>
          )}
          {/* Hidden in Phase 1; appears automatically when enableYouthCategory: true */}
          {enableYouth && (
            <CategorySwitch value={category} onChange={setCategory} />
          )}
        </div>
      </div>

      {/* Sub-Tabs: Übersicht | Tabelle | Bilanzen | Meldeliste | Spielplan */}
      <LayoutGroup id="teams-subtabs">
        <div
          role="tablist"
          aria-label="Mannschafts-Ansicht"
          className="no-scrollbar flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-slate-200/90 bg-slate-100/90 p-1 sm:inline-flex dark:border-slate-800 dark:bg-slate-900/90"
        >
          {TEAM_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => updateParams({ tab: tab.id })}
                className={`relative touch-manipulation inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-lg px-3 text-xs font-bold transition-colors sm:px-3.5 ${
                  active
                    ? 'text-white dark:text-slate-950'
                    : 'text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="teams-subtab-pill"
                    transition={TAB_SPRING}
                    className="absolute inset-0 rounded-lg bg-slate-950 shadow-xs dark:bg-white"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </LayoutGroup>

      {/* Neutral Horizontal Team Selector for Detail Tabs */}
      {activeTab !== 'overview' && filteredTeams.length > 0 && (
        <div
          className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5"
          role="group"
          aria-label="Mannschaft auswählen"
        >
          {activeTab === 'bilanzen' && (
            <button
              type="button"
              onClick={() => updateParams({ team: 'all' })}
              className={`press-scale touch-manipulation min-h-[34px] shrink-0 rounded-full border px-3 py-1 text-xs font-bold transition-colors ${
                resolvedTeamId === 'all'
                  ? 'border-bvm-crimson bg-bvm-crimson text-white dark:border-bvm-crimson-dark dark:bg-bvm-crimson-dark'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              Alle
            </button>
          )}
          {filteredTeams.map((team) => {
            const active = resolvedTeamId === team.id;
            return (
              <button
                key={team.id}
                type="button"
                onClick={() => updateParams({ team: team.id })}
                className={`press-scale touch-manipulation min-h-[34px] shrink-0 rounded-full border px-3 py-1 text-xs font-bold transition-colors ${
                  active
                    ? 'border-bvm-crimson bg-bvm-crimson text-white dark:border-bvm-crimson-dark dark:bg-bvm-crimson-dark'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                {team.shortName}
              </button>
            );
          })}
        </div>
      )}

      {icsNotice && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
        >
          {icsNotice}
        </div>
      )}

      {activeTab === 'overview' &&
        (filteredTeams.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-[#111827] dark:text-slate-400">
            Für diese Kategorie sind aktuell noch keine Mannschaften hinterlegt.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredTeams.map((team) => (
              <TeamOverviewCard
                key={team.id}
                team={team}
                record={computeTeamRecord(team.id, ties)}
                playerNameMode={playerNameMode}
                rank={getTeamStandingRank(standings, team.id)}
                onOpenDetails={(tid) =>
                  updateParams({ tab: 'tabelle', team: tid })
                }
              />
            ))}
          </div>
        ))}

      {activeTab === 'tabelle' && (
        <StandingsTable
          standings={standingsByTeamId.get(resolvedTeamId)}
          team={activeTeam}
        />
      )}

      {activeTab === 'bilanzen' && (
        <PlayerStatsPanel
          ties={ties}
          teamId={resolvedTeamId}
          teamsById={teamsById}
          playerNameMode={playerNameMode}
        />
      )}

      {activeTab === 'meldeliste' && (
        <RosterPanel
          roster={rostersByTeamId.get(resolvedTeamId)}
          team={activeTeam}
          ties={ties}
          playerNameMode={playerNameMode}
          onOpenStats={() =>
            updateParams({ tab: 'bilanzen', team: resolvedTeamId })
          }
          onOpenPlanner={() =>
            updateParams({ tab: 'planer', team: resolvedTeamId })
          }
        />
      )}

      {activeTab === 'planer' && (
        <LineupPlannerPanel
          team={activeTeam}
          roster={rostersByTeamId.get(resolvedTeamId)}
          allTeams={filteredTeams}
          rostersByTeamId={rostersByTeamId}
          teamTies={teamTies}
          isArchivedSeason={isArchivedSeason}
          isCaptainUnlocked={isUnlocked}
          onUnlockCaptain={(tid) => openPinModal(tid)}
          onApplyToTie={async (nextTie) => {
            await saveTie(nextTie);
          }}
        />
      )}

      {activeTab === 'spielplan' &&
        (teamTies.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-12 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-[#111827] dark:text-slate-400">
            Für {activeTeam?.name ?? 'diese Auswahl'} liegen in{' '}
            {currentSeason.label} keine Begegnungen auf BLV-NRW vor.
          </div>
        ) : (
          <div className="space-y-2.5">
            {teamTies.map((tie) => (
              <TieListCard
                key={tie.id}
                tie={tie}
                team={teamsById.get(tie.teamId)}
                venue={venuesById.get(tie.venueId)}
              />
            ))}
          </div>
        ))}
    </div>
  );
}

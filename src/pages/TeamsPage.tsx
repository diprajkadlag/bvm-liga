import { useMemo, useState } from 'react';
import { LayoutGroup, motion } from 'motion/react';
import { useSearchParams } from 'react-router-dom';
import {
  BarChart3,
  CalendarDays,
  CalendarPlus,
  ClipboardList,
  Info,
  LayoutList,
  ListChecks,
  TableProperties,
  type LucideIcon,
} from 'lucide-react';
import { getTeamColor } from '../config/teamColors';
import { TieListCard } from '../components/schedule/TieListCard';
import { CategorySwitch } from '../components/teams/CategorySwitch';
import { LineupPlannerPanel } from '../components/teams/LineupPlannerPanel';
import { PlayerStatsPanel } from '../components/teams/PlayerStatsPanel';
import { RosterPanel } from '../components/teams/RosterPanel';
import { StandingsTable } from '../components/teams/StandingsTable';
import { TeamBannerRow } from '../components/teams/TeamBannerRow';
import { useCaptainAuth } from '../context/CaptainAuthContext';
import { useLeagueData } from '../context/LeagueDataContext';
import { computeTeamRecord } from '../domain/aggregation';
import { sortScheduleTies } from '../domain/scheduleSort';
import { getTeamStandingRank } from '../domain/standings';
import {
  sortTeamsCanonical,
  type CategoryFilter,
  type Tie,
} from '../types/domain';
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

const TEAM_TABS: { id: TeamsTab; label: string; icon: LucideIcon }[] = [
  { id: 'overview', label: 'Übersicht', icon: LayoutList },
  { id: 'tabelle', label: 'Tabelle', icon: TableProperties },
  { id: 'bilanzen', label: 'Bilanzen', icon: BarChart3 },
  { id: 'meldeliste', label: 'Meldeliste', icon: ClipboardList },
  { id: 'planer', label: 'Aufstellungs-Planer', icon: ListChecks },
  { id: 'spielplan', label: 'Spielplan', icon: CalendarDays },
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
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [icsNotice, setIcsNotice] = useState<string | null>(null);

  const enableYouth = clubConfig?.enableYouthCategory ?? false;
  const playerNameMode = clubConfig?.privacy.playerNameMode ?? 'full';

  const rawCat = searchParams.get('cat') || 'all';
  const activeCategory: CategoryFilter = !enableYouth
    ? 'senioren'
    : rawCat === 'senioren' || rawCat === 'jugend'
      ? rawCat
      : 'all';

  const allSortedTeams = useMemo(() => sortTeamsCanonical(teams), [teams]);
  const seniorTeams = useMemo(
    () => allSortedTeams.filter((t) => t.category === 'senioren'),
    [allSortedTeams],
  );
  const youthTeams = useMemo(
    () => allSortedTeams.filter((t) => t.category === 'jugend'),
    [allSortedTeams],
  );

  const filteredTeams = useMemo(() => {
    if (activeCategory === 'senioren') return seniorTeams;
    if (activeCategory === 'jugend') return youthTeams;
    return allSortedTeams;
  }, [activeCategory, seniorTeams, youthTeams, allSortedTeams]);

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

  const handleCategoryChange = (nextCat: CategoryFilter) => {
    const patch: Record<string, string> = { cat: nextCat };
    if (
      paramTeamId &&
      paramTeamId !== 'all' &&
      nextCat !== 'all' &&
      teamsById.get(paramTeamId)?.category !== nextCat
    ) {
      patch.team = '';
    }
    const next = new URLSearchParams(searchParams);
    next.set('cat', nextCat);
    if ('team' in patch) next.delete('team');
    setSearchParams(next, { replace: true });
  };

  const toggleBanner = (teamId: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(teamId)) next.delete(teamId);
      else next.add(teamId);
      return next;
    });
  };

  // Precompute next upcoming and last completed tie per team
  const { nextTieByTeam, lastTieByTeam } = useMemo(() => {
    const nowMs = Date.now() - 3600_000;
    const nextMap = new Map<string, Tie>();
    const lastMap = new Map<string, Tie>();

    const byTeam = new Map<string, Tie[]>();
    for (const tie of ties) {
      const arr = byTeam.get(tie.teamId);
      if (arr) arr.push(tie);
      else byTeam.set(tie.teamId, [tie]);
    }

    for (const [tid, list] of byTeam.entries()) {
      const upcoming = list
        .filter(
          (t) =>
            (t.status === 'scheduled' || t.status === 'postponed' || t.status === 'live') &&
            new Date(t.scheduledAt).getTime() >= nowMs,
        )
        .sort(
          (a, b) =>
            new Date(a.scheduledAt).getTime() -
            new Date(b.scheduledAt).getTime(),
        )[0];
      if (upcoming) nextMap.set(tid, upcoming);

      const completed = list
        .filter((t) => t.status === 'completed')
        .sort(
          (a, b) =>
            new Date(b.scheduledAt).getTime() -
            new Date(a.scheduledAt).getTime(),
        )[0];
      if (completed) lastMap.set(tid, completed);
    }

    return { nextTieByTeam: nextMap, lastTieByTeam: lastMap };
  }, [ties]);

  const teamTies = useMemo(() => {
    const list =
      resolvedTeamId === 'all'
        ? ties.filter(
            (t) =>
              activeCategory === 'all' || t.category === activeCategory,
          )
        : ties.filter((t) => t.teamId === resolvedTeamId);
    return sortScheduleTies(list, 'all');
  }, [ties, resolvedTeamId, activeCategory]);

  const sameCategoryTeams = useMemo(
    () =>
      activeTeam
        ? allSortedTeams.filter((t) => t.category === activeTeam.category)
        : filteredTeams,
    [allSortedTeams, activeTeam, filteredTeams],
  );

  const handleExportTeamIcs = () => {
    const label = activeTeam?.name ?? '1. BV Mülheim';
    const ics = buildScheduleIcs({
      ties: teamTies,
      teamsById,
      venuesById,
      seasonId,
      calendarName: `BVM Liga — ${label} (${currentSeason.shortLabel})`,
    });
    const slug = activeTeam?.id ?? `alle-${activeCategory}`;
    const filename = `bvm-liga-${seasonId}-${slug}.ics`;
    downloadIcsFile(filename, ics);
    setIcsNotice(
      `Kalender exportiert: ${filename} (${teamTies.length} Termine)`,
    );
    window.setTimeout(() => setIcsNotice(null), 4000);
  };

  const renderBannerList = (list: typeof filteredTeams) => (
    <div className="space-y-2">
      {list.map((team) => (
        <TeamBannerRow
          key={team.id}
          team={team}
          record={computeTeamRecord(team.id, ties)}
          playerNameMode={playerNameMode}
          rank={getTeamStandingRank(standings, team.id)}
          nextTie={isArchivedSeason ? undefined : nextTieByTeam.get(team.id)}
          lastTie={lastTieByTeam.get(team.id)}
          expanded={expandedIds.has(team.id)}
          onToggle={() => toggleBanner(team.id)}
          onOpenTab={(tab, tid) => updateParams({ tab, team: tid })}
        />
      ))}
    </div>
  );

  if (loading) {
    return (
      <div className="space-y-2" aria-hidden="true">
        {Array.from({ length: 8 }).map((_, i) => (
          <div
            key={i}
            className="h-[64px] animate-pulse rounded-xl bg-white dark:bg-[#111827]"
          />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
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
          {enableYouth && (
            <CategorySwitch
              value={activeCategory}
              onChange={handleCategoryChange}
              counts={{
                all: allSortedTeams.length,
                senioren: seniorTeams.length,
                jugend: youthTeams.length,
              }}
            />
          )}
        </div>
      </div>

      {/* Sub-Tabs with Icons: Übersicht | Tabelle | Bilanzen | Meldeliste | Aufstellungs-Planer | Spielplan */}
      <LayoutGroup id="teams-subtabs">
        <div
          role="tablist"
          aria-label="Mannschafts-Ansicht"
          className="no-scrollbar flex max-w-full items-center gap-0.5 overflow-x-auto rounded-full border border-slate-200/90 bg-slate-100/90 p-1 sm:inline-flex dark:border-slate-800 dark:bg-slate-900/90"
        >
          {TEAM_TABS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => updateParams({ tab: id })}
                className={`relative touch-manipulation inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-bold transition-colors sm:px-3.5 ${
                  active
                    ? 'text-white'
                    : 'text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="teams-subtab-pill"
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
              className={`press-scale touch-manipulation inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold transition-colors ${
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
            const teamColor = getTeamColor(team);
            return (
              <button
                key={team.id}
                type="button"
                onClick={() => updateParams({ team: team.id })}
                className={`press-scale touch-manipulation inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold transition-colors ${
                  active
                    ? 'border-bvm-crimson bg-bvm-crimson text-white dark:border-bvm-crimson-dark dark:bg-bvm-crimson-dark'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{
                    backgroundColor: active ? '#FFFFFF' : teamColor.accentHex,
                  }}
                  aria-hidden="true"
                />
                <span>{team.shortName}</span>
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
        ) : activeCategory === 'all' && youthTeams.length > 0 ? (
          <div className="space-y-5">
            <section className="space-y-2">
              <h2 className="px-1 text-[11px] font-extrabold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
                Senioren ({seniorTeams.length})
              </h2>
              {renderBannerList(seniorTeams)}
            </section>
            <section className="space-y-2">
              <h2 className="px-1 text-[11px] font-extrabold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
                Jugend &amp; Schüler ({youthTeams.length})
              </h2>
              {renderBannerList(youthTeams)}
            </section>
          </div>
        ) : (
          renderBannerList(filteredTeams)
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

      {activeTab === 'planer' &&
        (activeTeam?.scoringFormat === 'nrw-6-21' ? (
          <div className="rounded-2xl border border-sky-200 bg-sky-50/80 p-5 text-sm text-sky-950 dark:border-sky-900/70 dark:bg-sky-950/35 dark:text-sky-100">
            <div className="flex items-start gap-3">
              <Info
                className="mt-0.5 h-5 w-5 shrink-0 text-sky-600 dark:text-sky-400"
                aria-hidden="true"
              />
              <div className="space-y-2">
                <h2 className="font-black">
                  6er Mini-Mannschaft ({activeTeam.name})
                </h2>
                <p className="text-xs leading-relaxed text-sky-900/90 dark:text-sky-200">
                  Mini-Mannschaften spielen 6 geschlechtsneutrale Disziplinen
                  (<strong>1. D, 2. D, 1. E, 2. E, 3. E, 4. E</strong>). Die
                  BLV-NRW HD-/HE-Platzziffernsummenregel gilt hier nicht —
                  nutze direkt die Meldeliste oder den Spielplan.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      updateParams({ tab: 'meldeliste', team: activeTeam.id })
                    }
                    className="press-scale rounded-lg bg-slate-950 px-3 py-1.5 text-xs font-bold text-white dark:bg-white dark:text-slate-950"
                  >
                    Zur Meldeliste
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateParams({ tab: 'spielplan', team: activeTeam.id })
                    }
                    className="press-scale rounded-lg border border-sky-300 bg-white px-3 py-1.5 text-xs font-bold text-sky-900 dark:border-sky-800 dark:bg-slate-900 dark:text-sky-200"
                  >
                    Zum Spielplan
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <LineupPlannerPanel
            team={activeTeam}
            roster={rostersByTeamId.get(resolvedTeamId)}
            allTeams={sameCategoryTeams}
            rostersByTeamId={rostersByTeamId}
            teamTies={teamTies}
            isArchivedSeason={isArchivedSeason}
            isCaptainUnlocked={isUnlocked}
            onUnlockCaptain={(tid) => openPinModal(tid)}
            onApplyToTie={async (nextTie) => {
              await saveTie(nextTie);
            }}
          />
        ))}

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

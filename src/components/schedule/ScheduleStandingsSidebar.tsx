import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronDown, ChevronUp, Trophy } from 'lucide-react';
import { getTeamColor, type TeamColorMode } from '../../config/teamColors';
import { useLeagueData } from '../../context/LeagueDataContext';
import { computeTeamRecord, formatLeaguePoints } from '../../domain/aggregation';
import { getTeamStandingRank } from '../../domain/standings';
import {
  sortTeamsCanonical,
  type Team,
  type TeamStandings,
  type Tie,
} from '../../types/domain';
import { TeamClubCrest } from '../brand/TeamClubCrest';

interface ScheduleStandingsSidebarProps {
  teams: Team[];
  ties: Tie[];
  standings: TeamStandings[];
  standingsByTeamId: Map<string, TeamStandings>;
  selectedTeam: string;
  colorMode?: TeamColorMode;
  onSelectTeam: (teamId: string) => void;
}

export function ScheduleStandingsSidebar({
  teams,
  ties,
  standings,
  standingsByTeamId,
  selectedTeam,
  colorMode = 'team',
  onSelectTeam,
}: ScheduleStandingsSidebarProps) {
  const { withSeasonParam } = useLeagueData();
  const [mobileOpen, setMobileOpen] = useState(false);

  const orderedTeams = sortTeamsCanonical(teams);
  const selectedTeamMeta =
    selectedTeam === 'all'
      ? undefined
      : orderedTeams.find((t) => t.id === selectedTeam);
  const selectedStandings =
    selectedTeam === 'all' ? undefined : standingsByTeamId.get(selectedTeam);
  const hasMiniTable =
    Boolean(selectedStandings) && (selectedStandings?.rows.length ?? 0) > 0;

  const selectedColor = selectedTeamMeta
    ? getTeamColor(selectedTeamMeta, undefined, undefined, colorMode)
    : undefined;

  const panelBody = hasMiniTable && selectedStandings && selectedTeamMeta ? (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2 px-3 pt-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: selectedColor?.accentHex }}
              aria-hidden="true"
            />
            <h3 className="truncate text-xs font-black text-slate-950 dark:text-white">
              {selectedStandings.division}
            </h3>
          </div>
          <p className="mt-0.5 truncate text-[10px] font-medium text-slate-500 dark:text-slate-400">
            Tabelle · {selectedTeamMeta.shortName}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onSelectTeam('all')}
          className="shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
        >
          Alle
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-[11px]">
          <thead>
            <tr className="border-y border-slate-100 bg-slate-50/80 text-[9px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-400">
              <th className="py-1.5 pl-3 pr-1">Pl.</th>
              <th className="px-1 py-1.5">Team</th>
              <th className="px-1 py-1.5 text-center">Sp.</th>
              <th className="px-1 py-1.5 text-right">Pkt.</th>
              <th className="py-1.5 pl-1 pr-3 text-right">Spiele</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {selectedStandings.rows.map((row) => {
              const zoneCls =
                row.zone === 'promotion'
                  ? 'border-l-[3px] border-l-emerald-500'
                  : row.zone === 'relegation'
                    ? 'border-l-[3px] border-l-rose-500'
                    : 'border-l-[3px] border-l-transparent';

              return (
                <tr
                  key={`${row.rank}-${row.teamName}`}
                  className={`${zoneCls} ${
                    row.isBvm
                      ? selectedColor?.softBgCls ?? 'bg-red-50/60 dark:bg-red-950/30'
                      : ''
                  }`}
                >
                  <td className="tabular-nums py-1.5 pl-2.5 pr-1 font-bold text-slate-700 dark:text-slate-300">
                    {row.rank}.
                  </td>
                  <td
                    className={`max-w-[126px] px-1 py-1.5 ${
                      row.isBvm
                        ? 'font-black text-slate-950 dark:text-white'
                        : 'font-medium text-slate-700 dark:text-slate-300'
                    }`}
                    title={row.teamName}
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <TeamClubCrest teamName={row.teamName} size="xs" />
                      <span className="min-w-0 hyphens-auto break-words leading-tight [hyphenate-limit-chars:9]">
                        {row.teamName}
                      </span>
                    </span>
                  </td>
                  <td className="tabular-nums px-1 py-1.5 text-center text-slate-500 dark:text-slate-400">
                    {row.played}
                  </td>
                  <td className="tabular-nums px-1 py-1.5 text-right font-extrabold text-slate-900 dark:text-slate-100">
                    {formatLeaguePoints(row)}
                  </td>
                  <td className="tabular-nums py-1.5 pl-1 pr-3 text-right text-slate-600 dark:text-slate-300">
                    {row.matchesFor}:{row.matchesAgainst}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-3 py-2.5 dark:border-slate-800">
        <div className="flex items-center gap-2 text-[9px] font-semibold text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-xs bg-emerald-500" />
            Aufstieg
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-xs bg-rose-500" />
            Abstieg
          </span>
        </div>
        <Link
          to={withSeasonParam(`/teams?tab=tabelle&team=${selectedTeamMeta.id}`)}
          className="inline-flex items-center gap-1 text-[11px] font-bold text-bvm-crimson hover:underline dark:text-bvm-crimson-accent"
        >
          <span>Details</span>
          <ArrowRight className="h-3 w-3" aria-hidden="true" />
        </Link>
      </div>
    </div>
  ) : (
    <div>
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-3.5 py-3 dark:border-slate-800">
        <div className="flex items-center gap-1.5">
          <Trophy
            className="h-3.5 w-3.5 text-bvm-crimson dark:text-bvm-crimson-accent"
            aria-hidden="true"
          />
          <h3 className="text-xs font-black tracking-tight text-slate-950 dark:text-white">
            Mannschaften &amp; Staffeln
          </h3>
        </div>
        <span className="tabular-nums text-[10px] font-bold text-slate-400">
          {orderedTeams.length}
        </span>
      </div>

      <div className="divide-y divide-slate-100 dark:divide-slate-800">
        {orderedTeams.map((team, idx) => {
          const prev = orderedTeams[idx - 1];
          const showCategoryDivider =
            prev && prev.category !== team.category;
          const color = getTeamColor(team, undefined, undefined, colorMode);
          const rec = computeTeamRecord(team.id, ties);
          const rank = getTeamStandingRank(standings, team.id);
          const active = selectedTeam === team.id;

          const teamStanding = standingsByTeamId.get(team.id);
          const hasExternalOnly =
            (!teamStanding || teamStanding.rows.length === 0) &&
            Boolean(team.externalUrl) &&
            rec.played === 0;

          return (
            <div key={team.id}>
              {showCategoryDivider && (
                <div className="bg-slate-50 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-slate-500 dark:bg-slate-900/60 dark:text-slate-400">
                  Jugend &amp; Schüler
                </div>
              )}
              <button
                type="button"
                onClick={() => onSelectTeam(active ? 'all' : team.id)}
                className={`touch-manipulation flex w-full items-center justify-between gap-2.5 border-l-[3.5px] px-3 py-2.5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50 ${
                  active ? color.softBgCls : ''
                }`}
                style={{ borderLeftColor: color.accentHex }}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-black text-slate-950 dark:text-white">
                      {team.shortName}
                    </span>
                    {rank && (
                      <span className="tabular-nums rounded bg-slate-100 px-1 py-0.5 text-[9px] font-extrabold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        Pl. {rank}
                      </span>
                    )}
                  </div>
                  <div className="truncate text-[10px] font-medium text-slate-500 dark:text-slate-400">
                    {team.division}
                  </div>
                </div>

                <div className="shrink-0 text-right">
                  {hasExternalOnly ? (
                    <>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        extern
                      </div>
                      <div className="text-[9px] font-semibold text-slate-400">
                        DBV
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="tabular-nums text-[11px] font-extrabold text-slate-900 dark:text-slate-100">
                        {formatLeaguePoints(rec)}
                      </div>
                      <div className="tabular-nums text-[9px] font-semibold text-slate-400">
                        {rec.wins}-{rec.draws}-{rec.losses}
                      </div>
                    </>
                  )}
                </div>
              </button>
            </div>
          );
        })}
      </div>

      <div className="border-t border-slate-100 px-3.5 py-2.5 text-right dark:border-slate-800">
        <Link
          to={withSeasonParam('/teams?tab=tabelle')}
          className="inline-flex items-center gap-1 text-[11px] font-bold text-bvm-crimson hover:underline dark:text-bvm-crimson-accent"
        >
          <span>Alle Tabellen</span>
          <ArrowRight className="h-3 w-3" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );

  return (
    <aside aria-label="Ligatabelle und Mannschaftsübersicht" className="lg:sticky lg:top-24">
      {/* Mobile collapsible toggle */}
      <div className="lg:hidden">
        <button
          type="button"
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((prev) => !prev)}
          className="touch-manipulation flex w-full items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs font-extrabold text-slate-900 shadow-xs dark:border-slate-800 dark:bg-[#111827] dark:text-white"
        >
          <span className="inline-flex items-center gap-2">
            <Trophy
              className="h-3.5 w-3.5 text-bvm-crimson dark:text-bvm-crimson-accent"
              aria-hidden="true"
            />
            <span>
              {hasMiniTable && selectedStandings
                ? `Tabelle: ${selectedStandings.division}`
                : 'Tabelle / Staffeln anzeigen'}
            </span>
          </span>
          {mobileOpen ? (
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          )}
        </button>

        {mobileOpen && (
          <div className="mt-2 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-[#111827]">
            {panelBody}
          </div>
        )}
      </div>

      {/* Desktop persistent left sidebar. 15 teams are higher than most windows,
          so the list scrolls on its own. */}
      <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs [scrollbar-width:thin] lg:block lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto dark:border-slate-800 dark:bg-[#111827]">
        {panelBody}
      </div>
    </aside>
  );
}

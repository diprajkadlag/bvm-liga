import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Archive, ArrowRight, Star, Trophy } from 'lucide-react';
import { useLeagueData } from '../../context/LeagueDataContext';
import { computeTeamRecord, summarizeTie } from '../../domain/aggregation';
import { formatGermanDate } from '../../domain/timezone';
import {
  getTeamChipLabel,
  sortTeamsCanonical,
  type SeasonManifestEntry,
  type Team,
  type Tie,
} from '../../types/domain';
import { ClubLogo } from '../brand/ClubLogo';

interface SeasonArchiveRecapProps {
  season: SeasonManifestEntry;
  teams: Team[];
  ties: Tie[];
  teamsById: Map<string, Team>;
}

/**
 * Shown on the Live tab when viewing an archived season instead of "Heute spielfrei".
 * Displays the final W-D-L record and the last completed matchday(s) with direct
 * deep links into the read-only scorecard & Spielbericht PDF export.
 */
export function SeasonArchiveRecap({
  season,
  teams,
  ties,
  teamsById,
}: SeasonArchiveRecapProps) {
  const { myTeamId, myTeam, withSeasonParam } = useLeagueData();
  const [manualTeamId, setManualTeamId] = useState<string | null>(null);

  const orderedTeams = useMemo(() => sortTeamsCanonical(teams), [teams]);

  const rawTeamId = manualTeamId ?? (myTeam?.id ?? 'all');
  const effectiveTeamId =
    rawTeamId !== 'all' && orderedTeams.some((t) => t.id === rawTeamId)
      ? rawTeamId
      : 'all';

  const scopedTies = useMemo(
    () =>
      effectiveTeamId === 'all'
        ? ties
        : ties.filter((t) => t.teamId === effectiveTeamId),
    [ties, effectiveTeamId],
  );

  const totals = useMemo(() => {
    const scopeTeams =
      effectiveTeamId === 'all'
        ? orderedTeams
        : orderedTeams.filter((t) => t.id === effectiveTeamId);
    return scopeTeams.reduce(
      (acc, t) => {
        const r = computeTeamRecord(t.id, ties);
        return {
          played: acc.played + r.played,
          wins: acc.wins + r.wins,
          draws: acc.draws + r.draws,
          losses: acc.losses + r.losses,
          leaguePointsFor: acc.leaguePointsFor + r.leaguePointsFor,
          leaguePointsAgainst: acc.leaguePointsAgainst + r.leaguePointsAgainst,
          matchesFor: acc.matchesFor + r.matchesFor,
          matchesAgainst: acc.matchesAgainst + r.matchesAgainst,
        };
      },
      {
        played: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        leaguePointsFor: 0,
        leaguePointsAgainst: 0,
        matchesFor: 0,
        matchesAgainst: 0,
      },
    );
  }, [orderedTeams, effectiveTeamId, ties]);

  const lastMatches = useMemo(() => {
    return scopedTies
      .filter((t) => t.status === 'completed')
      .sort(
        (a, b) =>
          new Date(b.scheduledAt).getTime() -
          new Date(a.scheduledAt).getTime(),
      )
      .slice(0, 3);
  }, [scopedTies]);

  return (
    <div className="space-y-6">
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-[#111827]">
        <div className="bg-slate-950 px-5 py-4 text-white sm:px-7">
          <div className="flex items-center gap-3.5">
            <ClubLogo
              size="lg"
              surface="dark"
              className="h-11 w-11 shrink-0 sm:h-12 sm:w-12"
            />
            <div>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-amber-300">
                <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                Archiv · {season.label}
              </span>
              <h1 className="mt-1 text-xl font-black tracking-tight sm:text-2xl">
                Saisonrückblick
              </h1>
            </div>
          </div>

          {orderedTeams.length > 1 && (
            <div
              className="no-scrollbar mt-4 flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap"
              role="group"
              aria-label="Mannschaft im Archiv wählen"
            >
              <button
                type="button"
                onClick={() => setManualTeamId('all')}
                className={`touch-manipulation min-h-[34px] shrink-0 rounded-lg px-3 py-1 text-xs font-bold transition-colors ${
                  effectiveTeamId === 'all'
                    ? 'bg-white text-slate-950'
                    : 'bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                Alle
              </button>
              {orderedTeams.map((team) => {
                const isMy = team.id === myTeamId;
                return (
                  <button
                    key={team.id}
                    type="button"
                    onClick={() => setManualTeamId(team.id)}
                    className={`touch-manipulation inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg px-3 py-1 text-xs font-bold transition-colors ${
                      effectiveTeamId === team.id
                        ? 'bg-white text-slate-950'
                        : 'bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    {isMy && (
                      <Star
                        className="h-3 w-3 shrink-0 fill-amber-400 text-amber-400"
                        aria-hidden="true"
                      />
                    )}
                    <span>{getTeamChipLabel(team)}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
        <div className="h-[2px] bg-amber-500" />

        <div className="space-y-5 p-5 sm:p-7">
          <div className="grid grid-cols-2 divide-x divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/70 sm:grid-cols-4 sm:divide-y-0 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900/50">
            <div className="p-3.5 text-center">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Bilanz (S-U-N)
              </div>
              <div className="tabular-nums mt-1 text-xl font-black text-slate-950 dark:text-white">
                {totals.wins}-{totals.draws}-{totals.losses}
              </div>
            </div>
            <div className="p-3.5 text-center">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Tabellenpunkte
              </div>
              <div className="tabular-nums mt-1 text-xl font-black text-slate-950 dark:text-white">
                {totals.leaguePointsFor}:{totals.leaguePointsAgainst}
              </div>
            </div>
            <div className="p-3.5 text-center">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Spiele
              </div>
              <div className="tabular-nums mt-1 text-xl font-black text-slate-950 dark:text-white">
                {totals.matchesFor}:{totals.matchesAgainst}
              </div>
            </div>
            <div className="p-3.5 text-center">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Begegnungen
              </div>
              <div className="tabular-nums mt-1 text-xl font-black text-slate-950 dark:text-white">
                {totals.played}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-300">
            <span>
              Diese Saison ist abgeschlossen und schreibgeschützt. Alle
              Spielberichte und PDF-Exporte bleiben verfügbar.
            </span>
            <Link
              to={withSeasonParam('/spielplan?status=completed')}
              className="press-scale touch-manipulation inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-950 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950"
            >
              <span>Archiv-Spielplan</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      {lastMatches.length > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h2 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
              <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
              Letzter Spieltag ({season.shortLabel})
            </h2>
          </div>

          <div className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-[#111827]">
            {lastMatches.map((tie) => {
              const summary = summarizeTie(tie);
              const tMeta = teamsById.get(tie.teamId);
              const stripe =
                summary.bvmOutcome === 'win'
                  ? 'border-l-emerald-500'
                  : summary.bvmOutcome === 'draw'
                    ? 'border-l-amber-500'
                    : 'border-l-rose-500';
              const badgeCls =
                summary.bvmOutcome === 'win'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : summary.bvmOutcome === 'draw'
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-rose-700 dark:text-rose-400';

              return (
                <Link
                  key={tie.id}
                  to={withSeasonParam(`/match/${tie.id}`)}
                  className={`flex items-center justify-between gap-3 border-l-4 ${stripe} px-4 py-3.5 transition-colors hover:bg-slate-50 sm:px-5 dark:hover:bg-slate-800/40`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      <span className="tabular-nums">
                        {formatGermanDate(tie.scheduledAt)}
                      </span>
                      <span>ST {tie.matchday}</span>
                      {tMeta && (
                        <span className="text-slate-700 dark:text-slate-300">
                          {tMeta.shortName}
                        </span>
                      )}
                    </div>
                    <div className="truncate text-sm font-bold text-slate-950 dark:text-white">
                      {tie.homeTeamName}{' '}
                      <span className="font-normal text-slate-400">vs.</span>{' '}
                      {tie.awayTeamName}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <div className="text-right">
                      <div className="tabular-nums text-base font-black text-slate-950 dark:text-white">
                        {summary.homeMatches} : {summary.awayMatches}
                      </div>
                      <div
                        className={`text-[10px] font-bold uppercase tracking-wider ${badgeCls}`}
                      >
                        {summary.bvmOutcome === 'win'
                          ? 'Sieg'
                          : summary.bvmOutcome === 'draw'
                            ? 'Remis'
                            : 'Niederlage'}
                      </div>
                    </div>
                    <ArrowRight
                      className="hidden h-4 w-4 text-slate-300 sm:block dark:text-slate-600"
                      aria-hidden="true"
                    />
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

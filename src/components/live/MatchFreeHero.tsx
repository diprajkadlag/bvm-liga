import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CalendarClock,
  ExternalLink,
  MapPin,
  Star,
  Trophy,
} from 'lucide-react';
import { useLeagueData } from '../../context/LeagueDataContext';
import { summarizeTie } from '../../domain/aggregation';
import {
  buildGoogleMapsUrl,
  formatGermanDate,
  formatGermanTime,
} from '../../domain/timezone';
import {
  getTeamChipLabel,
  sortTeamsCanonical,
  type Team,
  type Tie,
  type Venue,
} from '../../types/domain';
import { ClubLogo } from '../brand/ClubLogo';
import { CountdownClock } from './CountdownClock';

interface MatchFreeHeroProps {
  teams: Team[];
  ties: Tie[];
  teamsById: Map<string, Team>;
  venuesById: Map<string, Venue>;
}

export function MatchFreeHero({
  teams,
  ties,
  teamsById,
  venuesById,
}: MatchFreeHeroProps) {
  const { myTeamId, myTeam } = useLeagueData();
  const [manualTeamId, setManualTeamId] = useState<string | null>(null);
  const nowMs = Date.now();

  const orderedTeams = useMemo(() => sortTeamsCanonical(teams), [teams]);
  const selectedTeamId =
    manualTeamId ??
    (myTeam && orderedTeams.some((t) => t.id === myTeam.id)
      ? myTeam.id
      : 'all');

  const scopedTies = useMemo(
    () =>
      selectedTeamId === 'all'
        ? ties
        : ties.filter((t) => t.teamId === selectedTeamId),
    [ties, selectedTeamId],
  );

  const nextTie = useMemo(
    () =>
      scopedTies
        .filter(
          (t) =>
            (t.status === 'scheduled' || t.status === 'postponed') &&
            new Date(t.scheduledAt).getTime() >= nowMs - 3600_000,
        )
        .sort(
          (a, b) =>
            new Date(a.scheduledAt).getTime() -
            new Date(b.scheduledAt).getTime(),
        )[0],
    [scopedTies, nowMs],
  );

  const recentCompleted = useMemo(
    () =>
      scopedTies
        .filter((t) => t.status === 'completed')
        .sort(
          (a, b) =>
            new Date(b.scheduledAt).getTime() -
            new Date(a.scheduledAt).getTime(),
        )
        .slice(0, selectedTeamId === 'all' ? 3 : 1),
    [scopedTies, selectedTeamId],
  );

  const nextTeam = nextTie ? teamsById.get(nextTie.teamId) : undefined;
  const nextVenue = nextTie
    ? nextTie.venueOverride ?? venuesById.get(nextTie.venueId)
    : undefined;

  return (
    <div className="space-y-6">
      {/* Main Broadcast Hero */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-[#111827]">
        {/* Crisp solid architectural header with hairline red accent */}
        <div className="bg-slate-950 px-5 py-4 text-white sm:px-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <ClubLogo
                size="lg"
                surface="dark"
                className="h-11 w-11 shrink-0 sm:h-12 sm:w-12"
              />
              <div>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">
                  <CalendarClock className="h-3.5 w-3.5 text-red-500" aria-hidden="true" />
                  Heute spielfrei
                </span>
                <h1 className="mt-1 text-xl font-black tracking-tight sm:text-2xl">
                  Nächstes Spiel im Blick
                </h1>
              </div>
            </div>
          </div>

          {/* Equal Club-Wide Team Selector (Alle, BVM 1–7, J1–M5) */}
          <div
            className="no-scrollbar mt-4 flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap"
            role="group"
            aria-label="Mannschaft wählen"
          >
            <button
              type="button"
              onClick={() => setManualTeamId('all')}
              className={`touch-manipulation min-h-[34px] shrink-0 rounded-lg px-3 py-1 text-xs font-bold transition-colors ${
                selectedTeamId === 'all'
                  ? 'bg-white text-slate-950'
                  : 'bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              Alle
            </button>
            {orderedTeams.map((team) => {
              const isMy = team.id === myTeamId;
              const active = selectedTeamId === team.id;
              return (
                <button
                  key={team.id}
                  type="button"
                  onClick={() => setManualTeamId(team.id)}
                  className={`touch-manipulation inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg px-3 py-1 text-xs font-bold transition-colors ${
                    active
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
        </div>
        <div className="h-[2px] bg-bvm-crimson dark:bg-bvm-red-dark" />

        <div className="p-5 sm:p-7">
          {nextTie ? (
            <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                  <span
                    className={`rounded-md px-2 py-0.5 ${
                      nextTie.isHome
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                        : 'bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300'
                    }`}
                  >
                    {nextTie.isHome ? 'Heim' : 'Auswärts'}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    {nextTeam?.division ?? 'BLV-NRW'} · Spieltag{' '}
                    {nextTie.matchday}
                  </span>
                </div>

                <div>
                  <h2 className="text-xl font-black tracking-tight text-slate-950 sm:text-2xl dark:text-white">
                    {nextTie.homeTeamName}
                    <span className="mx-2 text-base font-medium text-slate-400">
                      vs.
                    </span>
                    {nextTie.awayTeamName}
                  </h2>
                  <p className="tabular-nums mt-1.5 text-sm font-medium text-slate-600 dark:text-slate-300">
                    {formatGermanDate(nextTie.scheduledAt)} ·{' '}
                    {formatGermanTime(nextTie.scheduledAt)}
                  </p>
                </div>

                {nextVenue && (
                  <div className="flex flex-wrap items-center gap-3 pt-0.5 text-xs text-slate-600 dark:text-slate-300">
                    <span className="inline-flex items-start gap-1.5">
                      <MapPin
                        className="mt-0.5 h-4 w-4 shrink-0 text-bvm-crimson dark:text-bvm-crimson-accent"
                        aria-hidden="true"
                      />
                      <span>
                        <strong className="font-semibold text-slate-950 dark:text-white">
                          {nextVenue.name === 'Sporthalle' && nextVenue.street
                            ? `Sporthalle ${nextVenue.street}`
                            : nextVenue.name}
                        </strong>
                        {nextVenue.name === 'Sporthalle' && nextVenue.street
                          ? ''
                          : `, ${nextVenue.street}`}, {nextVenue.postalCode}{' '}
                        {nextVenue.city}
                      </span>
                    </span>
                    <a
                      href={buildGoogleMapsUrl(nextVenue)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="press-scale inline-flex min-h-[32px] items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <span>Maps</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  </div>
                )}
              </div>

              <div className="flex flex-col items-start gap-4 lg:items-end">
                <div>
                  <div className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400 lg:text-right">
                    Countdown bis Aufschlag
                  </div>
                  <CountdownClock targetIso={nextTie.scheduledAt} />
                </div>

                <Link
                  to={`/match/${nextTie.id}`}
                  className="press-scale touch-manipulation inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-bvm-crimson px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-bvm-crimson-hover dark:bg-bvm-crimson-dark dark:hover:bg-red-800"
                >
                  <span>Zur Spielvorschau</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          ) : (
            <div className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
              Für diese Mannschaft sind in dieser Staffel aktuell keine offenen
              Termine hinterlegt.
            </div>
          )}
        </div>
      </section>

      {/* Recent Results Strip (Flat hairline rows, zero nested box clutter) */}
      {recentCompleted.length > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h2 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
              <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
              Letzte Ergebnisse
            </h2>
            <Link
              to={
                selectedTeamId === 'all'
                  ? '/spielplan?status=completed'
                  : `/spielplan?team=${selectedTeamId}&status=completed`
              }
              className="text-xs font-semibold text-bvm-crimson hover:underline dark:text-bvm-crimson-accent"
            >
              Alle ansehen
            </Link>
          </div>

          <div className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-[#111827]">
            {recentCompleted.map((tie) => {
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
                  to={`/match/${tie.id}`}
                  className={`flex items-center justify-between gap-3 border-l-4 ${stripe} px-4 py-3.5 transition-colors hover:bg-slate-50 sm:px-5 dark:hover:bg-slate-800/40`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      <span className="tabular-nums">
                        {formatGermanDate(tie.scheduledAt)}
                      </span>
                      {tMeta && (
                        <span className="text-slate-700 dark:text-slate-300">
                          {tMeta.shortName}
                        </span>
                      )}
                      <span
                        className={
                          tie.isHome
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-sky-700 dark:text-sky-400'
                        }
                      >
                        {tie.isHome ? 'Heim' : 'Auswärts'}
                      </span>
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

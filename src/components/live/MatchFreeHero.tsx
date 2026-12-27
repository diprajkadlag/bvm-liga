import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CalendarClock,
  ExternalLink,
  MapPin,
  Trophy,
} from 'lucide-react';
import { summarizeTie } from '../../domain/aggregation';
import {
  buildGoogleMapsUrl,
  formatGermanDate,
  formatGermanTime,
} from '../../domain/timezone';
import type { Team, Tie, Venue } from '../../types/domain';
import { CountdownClock } from './CountdownClock';

interface MatchFreeHeroProps {
  featuredTeam?: Team;
  ties: Tie[];
  teamsById: Map<string, Team>;
  venuesById: Map<string, Venue>;
}

export function MatchFreeHero({
  featuredTeam,
  ties,
  teamsById,
  venuesById,
}: MatchFreeHeroProps) {
  const [scope, setScope] = useState<'featured' | 'all'>('featured');
  const nowMs = Date.now();

  const scopedTies =
    scope === 'featured' && featuredTeam
      ? ties.filter((t) => t.teamId === featuredTeam.id)
      : ties;

  const nextTie = scopedTies
    .filter(
      (t) =>
        (t.status === 'scheduled' || t.status === 'postponed') &&
        new Date(t.scheduledAt).getTime() >= nowMs - 3600_000,
    )
    .sort(
      (a, b) =>
        new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime(),
    )[0];

  const lastCompletedTie = scopedTies
    .filter((t) => t.status === 'completed')
    .sort(
      (a, b) =>
        new Date(b.scheduledAt).getTime() - new Date(a.scheduledAt).getTime(),
    )[0];

  const nextTeam = nextTie ? teamsById.get(nextTie.teamId) : undefined;
  const nextVenue = nextTie
    ? nextTie.venueOverride ?? venuesById.get(nextTie.venueId)
    : undefined;

  const lastTeam = lastCompletedTie
    ? teamsById.get(lastCompletedTie.teamId)
    : undefined;
  const lastSummary = lastCompletedTie
    ? summarizeTie(lastCompletedTie)
    : undefined;

  const outcomeStripe =
    lastSummary?.bvmOutcome === 'win'
      ? 'border-l-emerald-500'
      : lastSummary?.bvmOutcome === 'draw'
        ? 'border-l-amber-500'
        : lastSummary?.bvmOutcome === 'loss'
          ? 'border-l-rose-500'
          : 'border-l-slate-300';

  const outcomeBadge =
    lastSummary?.bvmOutcome === 'win'
      ? {
          label: 'Sieg',
          cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300',
        }
      : lastSummary?.bvmOutcome === 'draw'
        ? {
            label: 'Unentschieden',
            cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300',
          }
        : lastSummary?.bvmOutcome === 'loss'
          ? {
              label: 'Niederlage',
              cls: 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300',
            }
          : null;

  return (
    <div className="space-y-5">
      {/* Main Hero Card */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-gradient-to-r from-slate-900 via-slate-900 to-slate-800 px-5 py-4 text-white sm:px-7">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-slate-200">
              <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
              Heute spielfrei
            </span>
            <h1 className="mt-2 text-xl font-extrabold tracking-tight sm:text-2xl">
              Nächstes Spiel im Blick
            </h1>
          </div>

          {featuredTeam && (
            <div
              className="inline-flex rounded-lg bg-white/10 p-1 text-xs font-semibold"
              role="group"
              aria-label="Team-Filter"
            >
              <button
                type="button"
                onClick={() => setScope('featured')}
                className={`rounded-md px-3 py-1.5 transition-colors ${
                  scope === 'featured'
                    ? 'bg-white text-slate-950 shadow-sm'
                    : 'text-slate-200 hover:text-white'
                }`}
              >
                {featuredTeam.shortName}
              </button>
              <button
                type="button"
                onClick={() => setScope('all')}
                className={`rounded-md px-3 py-1.5 transition-colors ${
                  scope === 'all'
                    ? 'bg-white text-slate-950 shadow-sm'
                    : 'text-slate-200 hover:text-white'
                }`}
              >
                Alle Teams
              </button>
            </div>
          )}
        </div>

        <div className="p-5 sm:p-7">
          {nextTie ? (
            <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                  <span
                    className={`rounded-full px-2.5 py-0.5 ${
                      nextTie.isHome
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                        : 'bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300'
                    }`}
                  >
                    {nextTie.isHome ? 'Heim' : 'Auswärts'}
                  </span>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    {nextTeam?.division ?? 'BLV-NRW'} · Spieltag{' '}
                    {nextTie.matchday}
                  </span>
                </div>

                <div>
                  <h2 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl dark:text-white">
                    {nextTie.homeTeamName}
                    <span className="mx-2 text-base font-semibold text-slate-400">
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
                  <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-slate-600 dark:text-slate-300">
                    <span className="inline-flex items-start gap-1.5">
                      <MapPin
                        className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400"
                        aria-hidden="true"
                      />
                      <span>
                        <strong className="text-slate-900 dark:text-white">
                          {nextVenue.name}
                        </strong>
                        , {nextVenue.street}, {nextVenue.postalCode}{' '}
                        {nextVenue.city}
                      </span>
                    </span>
                    <a
                      href={buildGoogleMapsUrl(nextVenue)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      <span>Route (Maps)</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  </div>
                )}
              </div>

              <div className="flex flex-col items-start gap-4 lg:items-end">
                <div>
                  <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 lg:text-right">
                    Countdown bis Aufschlag
                  </div>
                  <CountdownClock targetIso={nextTie.scheduledAt} />
                </div>

                <Link
                  to={`/match/${nextTie.id}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-red-700"
                >
                  <span>Zur Spielvorschau</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          ) : (
            <div className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
              Aktuell sind keine weiteren Spiele in dieser Auswahl angesetzt.
            </div>
          )}
        </div>
      </section>

      {/* Last Completed Matchday Recap */}
      {lastCompletedTie && lastSummary && (
        <section
          className={`rounded-2xl border border-slate-200 border-l-4 ${outcomeStripe} bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#111827]`}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1 font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                  Letzter Spieltag
                </span>
                {outcomeBadge && (
                  <span
                    className={`rounded-full px-2 py-0.5 font-semibold ${outcomeBadge.cls}`}
                  >
                    {outcomeBadge.label}
                  </span>
                )}
                <span className="tabular-nums text-slate-400">
                  {formatGermanDate(lastCompletedTie.scheduledAt)} · ST{' '}
                  {lastCompletedTie.matchday}
                </span>
              </div>

              <h3 className="text-base font-bold text-slate-900 sm:text-lg dark:text-white">
                {lastCompletedTie.homeTeamName}{' '}
                <span className="tabular-nums mx-1.5 font-black text-red-600 dark:text-red-400">
                  {lastSummary.homeMatches} : {lastSummary.awayMatches}
                </span>{' '}
                {lastCompletedTie.awayTeamName}
              </h3>

              <p className="tabular-nums text-xs text-slate-500 dark:text-slate-400">
                {lastTeam?.division ?? 'BLV-NRW'} · Sätze{' '}
                {lastSummary.homeSets}:{lastSummary.awaySets} · Bälle{' '}
                {lastSummary.homePoints}:{lastSummary.awayPoints}
              </p>
            </div>

            <Link
              to={`/match/${lastCompletedTie.id}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              <span>Spielbericht & PDF</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}

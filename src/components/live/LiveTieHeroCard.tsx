import { Link } from 'react-router-dom';
import { ArrowRight, MapPin } from 'lucide-react';
import { summarizeTie } from '../../domain/aggregation';
import { formatPlayerPair } from '../../domain/privacy';
import { evaluateDiscipline } from '../../domain/scoring';
import { formatGermanTime } from '../../domain/timezone';
import {
  DISCIPLINE_META,
  type PlayerNameMode,
  type Team,
  type Tie,
  type Venue,
} from '../../types/domain';

interface LiveTieHeroCardProps {
  tie: Tie;
  team?: Team;
  venue?: Venue;
  playerNameMode: PlayerNameMode;
}

export function LiveTieHeroCard({
  tie,
  team,
  venue,
  playerNameMode,
}: LiveTieHeroCardProps) {
  const summary = summarizeTie(tie);
  const displayVenue = tie.venueOverride ?? venue;
  const activeCourts = tie.disciplines.filter((d) => {
    const ev = evaluateDiscipline(d);
    return ev.isLive || (d.outcome === 'live' && d.sets.length > 0);
  });

  const isLive = tie.status === 'live';

  return (
    <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-shadow hover:shadow-md dark:border-slate-800 dark:bg-[#111827]">
      {/* Broadcast Top Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-900 px-4 py-2.5 text-xs text-slate-200 sm:px-6 dark:border-slate-800 dark:bg-slate-950">
        <div className="flex items-center gap-2.5">
          {isLive ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-2.5 py-0.5 font-bold uppercase tracking-wide text-white">
              <span className="animate-bvm-pulse h-1.5 w-1.5 rounded-full bg-white" />
              Live
            </span>
          ) : (
            <span className="inline-flex items-center rounded-full bg-slate-700 px-2.5 py-0.5 font-semibold text-slate-100">
              Heute · {formatGermanTime(tie.scheduledAt)}
            </span>
          )}
          <span className="font-medium text-slate-300">
            {team?.division ?? 'BLV-NRW'} · Spieltag {tie.matchday}
          </span>
        </div>

        <span
          className={`rounded-full px-2 py-0.5 font-semibold ${
            tie.isHome
              ? 'bg-emerald-500/20 text-emerald-300'
              : 'bg-sky-500/20 text-sky-300'
          }`}
        >
          {tie.isHome ? 'Heim' : 'Auswärts'}
        </span>
      </div>

      {/* Main Scoreboard */}
      <div className="p-4 sm:p-6">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-6">
          <div className="text-left">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">
              Heim
            </div>
            <div className="mt-0.5 text-base font-extrabold leading-tight text-slate-900 sm:text-xl dark:text-white">
              {tie.homeTeamName}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-center sm:px-6 sm:py-3 dark:border-slate-700 dark:bg-slate-900">
            <div className="tabular-nums text-2xl font-black tracking-tight text-slate-900 sm:text-4xl dark:text-white">
              {summary.homeMatches}
              <span className="mx-1.5 text-slate-400">:</span>
              {summary.awayMatches}
            </div>
            <div className="tabular-nums mt-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Sätze {summary.homeSets}:{summary.awaySets} · Bälle{' '}
              {summary.homePoints}:{summary.awayPoints}
            </div>
          </div>

          <div className="text-right">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">
              Gast
            </div>
            <div className="mt-0.5 text-base font-extrabold leading-tight text-slate-900 sm:text-xl dark:text-white">
              {tie.awayTeamName}
            </div>
          </div>
        </div>

        {/* Active Court Pills */}
        {activeCourts.length > 0 && (
          <div className="mt-5 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {activeCourts.map((d) => {
              const meta = DISCIPLINE_META[d.code];
              const ev = evaluateDiscipline(d);
              return (
                <div
                  key={d.code}
                  className="rounded-xl border border-red-200/80 bg-red-50/50 p-3 dark:border-red-900/50 dark:bg-red-950/25"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-slate-900 dark:text-white">
                      {d.court ? `Feld ${d.court} · ` : ''}
                      {meta.shortLabel}
                    </span>
                    <span className="inline-flex items-center gap-1 font-bold uppercase text-red-600 dark:text-red-400">
                      <span className="animate-bvm-pulse h-1.5 w-1.5 rounded-full bg-red-500" />
                      Live
                    </span>
                  </div>
                  <div className="mt-1.5 truncate text-xs text-slate-600 dark:text-slate-300">
                    {formatPlayerPair(d.homePlayers, playerNameMode)} vs.{' '}
                    {formatPlayerPair(d.awayPlayers, playerNameMode)}
                  </div>
                  <div className="tabular-nums mt-2 flex flex-wrap gap-1.5">
                    {ev.displaySets.map((setText, idx) => (
                      <span
                        key={idx}
                        className="rounded-md bg-white px-2 py-0.5 text-xs font-bold text-slate-900 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-white dark:ring-slate-700"
                      >
                        {setText}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Footer Actions */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
          <div className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              {displayVenue
                ? `${displayVenue.name}, ${displayVenue.city}`
                : 'Spielort offen'}
            </span>
          </div>
          <Link
            to={`/match/${tie.id}`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
          >
            <span>Vollständiger Spielbericht</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  );
}

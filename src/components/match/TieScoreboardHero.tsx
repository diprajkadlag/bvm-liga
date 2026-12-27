import { ExternalLink, MapPin } from 'lucide-react';
import { summarizeTie } from '../../domain/aggregation';
import {
  buildGoogleMapsUrl,
  formatGermanDate,
  formatGermanTime,
} from '../../domain/timezone';
import type { Team, Tie, Venue } from '../../types/domain';
import { RollingNumber } from '../ui/RollingNumber';
import { TieStatusBadge } from './OutcomeBadge';

interface TieScoreboardHeroProps {
  tie: Tie;
  team?: Team;
  venue?: Venue;
}

export function TieScoreboardHero({
  tie,
  team,
  venue,
}: TieScoreboardHeroProps) {
  const summary = summarizeTie(tie);
  const displayVenue = tie.venueOverride ?? venue;

  const outcomePill = (() => {
    if (summary.bvmOutcome === 'win') {
      return {
        label: 'BVM Sieg',
        cls: 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40',
      };
    }
    if (summary.bvmOutcome === 'draw') {
      return {
        label: 'Unentschieden',
        cls: 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/40',
      };
    }
    if (summary.bvmOutcome === 'loss') {
      return {
        label: 'Niederlage',
        cls: 'bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/40',
      };
    }
    return null;
  })();

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 text-white shadow-sm">
      <div className="h-[3px] bg-bvm-crimson dark:bg-bvm-red-dark" />
      <div className="p-5 sm:p-7">
        {/* Top Meta Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <TieStatusBadge status={tie.status} />
            <span className="font-medium text-slate-300">
              {team?.division ?? 'BLV-NRW'} · Spieltag {tie.matchday} · Saison{' '}
              {tie.season}
            </span>
          </div>
          {outcomePill && (
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${outcomePill.cls}`}
            >
              {outcomePill.label}
            </span>
          )}
        </div>

        {/* Center Scoreboard with @number-flow rolling digits */}
        <div className="mt-6 grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-6">
          <div className="min-w-0 text-left">
            <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
              Heim
            </span>
            <h1 className="mt-1 text-base font-black leading-tight sm:text-2xl lg:text-3xl">
              {tie.homeTeamName}
            </h1>
          </div>

          <div className="rounded-2xl bg-white/[0.06] px-4 py-3 text-center ring-1 ring-white/10 sm:px-8 sm:py-4">
            <div className="flex items-center justify-center gap-2 text-3xl font-black tracking-tight sm:text-5xl">
              <RollingNumber value={summary.homeMatches} />
              <span className="text-slate-500">:</span>
              <RollingNumber value={summary.awayMatches} />
            </div>
            <div className="mt-1 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
              Spiele
            </div>
          </div>

          <div className="min-w-0 text-right">
            <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
              Gast
            </span>
            <div className="mt-1 text-base font-black leading-tight sm:text-2xl lg:text-3xl">
              {tie.awayTeamName}
            </div>
          </div>
        </div>

        {/* Flat Hairline Totals Strip */}
        <div className="mt-6 grid grid-cols-3 divide-x divide-white/10 border-y border-white/10 py-3 text-center sm:py-3.5">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
              Sätze
            </div>
            <div className="mt-0.5 flex items-center justify-center gap-1 text-base font-extrabold sm:text-lg">
              <RollingNumber value={summary.homeSets} />
              <span className="text-slate-500">:</span>
              <RollingNumber value={summary.awaySets} />
            </div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
              Bälle
            </div>
            <div className="mt-0.5 flex items-center justify-center gap-1 text-base font-extrabold sm:text-lg">
              <RollingNumber value={summary.homePoints} />
              <span className="text-slate-500">:</span>
              <RollingNumber value={summary.awayPoints} />
            </div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
              Punkte
            </div>
            <div className="mt-0.5 flex items-center justify-center gap-1 text-base font-extrabold sm:text-lg">
              {summary.winner === 'pending' ? (
                <span className="text-slate-400">– : –</span>
              ) : (
                <>
                  <RollingNumber value={summary.leaguePoints.home} />
                  <span className="text-slate-500">:</span>
                  <RollingNumber value={summary.leaguePoints.away} />
                </>
              )}
            </div>
          </div>
        </div>

        {tie.tieWalkover && (
          <div className="mt-4 rounded-lg bg-amber-500/15 px-3.5 py-2 text-center text-xs font-semibold text-amber-200 ring-1 ring-amber-500/40">
            {tie.tieWalkover === 'home_walkover_win'
              ? 'Gesamtbegegnung kampflos für Heim gewertet (8:0 / 16:0 / 336:0).'
              : 'Gesamtbegegnung kampflos für Gast gewertet (0:8 / 0:16 / 0:336).'}
          </div>
        )}

        {summary.usesHeadlineFallback && (
          <div className="mt-4 rounded-lg bg-sky-500/10 px-3.5 py-2 text-center text-xs text-sky-200 ring-1 ring-sky-500/30">
            Offizielles Endergebnis übernommen – Einzelergebnisse noch nicht
            eingetragen.
          </div>
        )}

        {/* Date & Venue Footer */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-300">
          <div className="tabular-nums font-medium">
            {formatGermanDate(tie.scheduledAt)} ·{' '}
            {formatGermanTime(tie.scheduledAt)}
          </div>
          {displayVenue && (
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-red-400" aria-hidden="true" />
                <span>
                  {displayVenue.name}, {displayVenue.postalCode}{' '}
                  {displayVenue.city}
                </span>
              </span>
              <a
                href={buildGoogleMapsUrl(displayVenue)}
                target="_blank"
                rel="noopener noreferrer"
                className="press-scale inline-flex items-center gap-1 rounded-md bg-white/10 px-2.5 py-1 font-semibold text-white transition-colors hover:bg-white/20"
              >
                <span>Maps</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

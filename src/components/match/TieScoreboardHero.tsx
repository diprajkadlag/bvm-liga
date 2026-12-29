import { useState } from 'react';
import { Check, Copy, ExternalLink, Info, MapPin } from 'lucide-react';
import { summarizeTie } from '../../domain/aggregation';
import { getNoHallText } from '../../domain/tieStatus';
import {
  buildGoogleMapsUrl,
  formatGermanDate,
  formatGermanTime,
} from '../../domain/timezone';
import {
  getDisciplineOrderForTie,
  isBundesligaTie,
  type Hall,
  type Team,
  type Tie,
} from '../../types/domain';
import { copyText } from '../../utils/shareLink';
import { TeamClubCrest } from '../brand/TeamClubCrest';
import { RollingNumber } from '../ui/RollingNumber';
import { TieStatusBadge } from './OutcomeBadge';

interface TieScoreboardHeroProps {
  tie: Tie;
  team?: Team;
  venue?: Hall;
}

export function TieScoreboardHero({
  tie,
  team,
  venue,
}: TieScoreboardHeroProps) {
  const [showHallDetails, setShowHallDetails] = useState(false);
  const [copiedAddr, setCopiedAddr] = useState(false);
  const summary = summarizeTie(tie);
  const totalMatches = getDisciplineOrderForTie(tie, team?.scoringFormat).length;
  const isBundesliga = isBundesligaTie(tie);
  const walkoverScore =
    tie.tieWalkover === 'home_walkover_win'
      ? `${totalMatches}:0 / ${summary.homeSets}:0 / ${summary.homePoints}:0`
      : `0:${totalMatches} / 0:${summary.awaySets} / 0:${summary.awayPoints}`;
  const displayVenue: Hall | undefined = tie.venueOverride ?? venue;

  const handleCopyAddress = async () => {
    if (!displayVenue) return;
    const text = [
      displayVenue.name,
      displayVenue.street,
      `${displayVenue.postalCode} ${displayVenue.city}`.trim(),
    ]
      .filter(Boolean)
      .join(', ');
    if (!(await copyText(text, 'Adresse kopieren:'))) return;
    setCopiedAddr(true);
    window.setTimeout(() => setCopiedAddr(false), 2000);
  };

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
      <div className="p-4 sm:p-7">
        {/* Top Meta Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <TieStatusBadge tie={tie} />
            <span className="font-medium text-slate-300">
              {team?.division ?? 'BLV-NRW'} · Spieltag {tie.matchday} · Saison{' '}
              {tie.season}
            </span>
          </div>
          {outcomePill && (
            <span
              className={`rounded-full px-2.5 py-0.5 text-2xs font-bold ${outcomePill.cls}`}
            >
              {outcomePill.label}
            </span>
          )}
        </div>

        {/* Center Scoreboard with @number-flow rolling digits & dual club crests */}
        <div className="mt-6 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-2 max-[309px]:gap-1 sm:items-center sm:gap-6">
          {/* On a phone (upright or on its side) the crest stands above the
              name. Side by side, the name has no room and breaks inside a
              word. Words with up to 10 letters fit into one line, only longer
              ones get a hyphen. */}
          <div className="flex min-w-0 flex-col items-start gap-2 text-left md:flex-row md:items-center md:gap-3.5">
            <TeamClubCrest teamName={tie.homeTeamName} size="lg" surface="dark" />
            <div className="w-full min-w-0 md:w-auto">
              <span className="text-3xs font-bold uppercase tracking-[0.14em] text-slate-400">
                Heim
              </span>
              <h1 className="mt-1 hyphens-auto text-balance break-words text-sm font-black leading-tight [hyphenate-limit-chars:9] min-[350px]:[hyphenate-limit-chars:11] min-[375px]:text-md sm:text-2xl lg:text-3xl">
                {tie.homeTeamName}
              </h1>
            </div>
          </div>

          <div className="self-center rounded-2xl bg-white/[0.06] px-2.5 py-3 text-center max-[309px]:px-2 ring-1 ring-white/10 sm:px-8 sm:py-4">
            <div className="flex items-center justify-center gap-2 text-3xl font-black tracking-tight sm:text-5xl">
              <RollingNumber value={summary.homeMatches} />
              <span className="text-slate-500">:</span>
              <RollingNumber value={summary.awayMatches} />
            </div>
            <div className="mt-1 text-3xs font-bold uppercase tracking-[0.14em] text-slate-400">
              Spiele
            </div>
          </div>

          <div className="flex min-w-0 flex-col-reverse items-end justify-end gap-2 text-right md:flex-row md:items-center md:gap-3.5">
            <div className="w-full min-w-0 md:w-auto">
              <span className="text-3xs font-bold uppercase tracking-[0.14em] text-slate-400">
                Gast
              </span>
              <div className="mt-1 hyphens-auto text-balance break-words text-sm font-black leading-tight [hyphenate-limit-chars:9] min-[350px]:[hyphenate-limit-chars:11] min-[375px]:text-md sm:text-2xl lg:text-3xl">
                {tie.awayTeamName}
              </div>
            </div>
            <TeamClubCrest teamName={tie.awayTeamName} size="lg" surface="dark" />
          </div>
        </div>

        {/* Flat Hairline Totals Strip */}
        <div className="mt-6 grid grid-cols-3 divide-x divide-white/10 border-y border-white/10 py-3 text-center sm:py-3.5">
          <div>
            <div className="text-3xs font-bold uppercase tracking-[0.14em] text-slate-400">
              Sätze
            </div>
            <div className="mt-0.5 flex items-center justify-center gap-1 text-base font-extrabold max-[359px]:gap-0.5 max-[359px]:text-sm sm:text-lg">
              <RollingNumber value={summary.homeSets} />
              <span className="text-slate-500">:</span>
              <RollingNumber value={summary.awaySets} />
            </div>
          </div>
          <div>
            <div className="text-3xs font-bold uppercase tracking-[0.14em] text-slate-400">
              Bälle
            </div>
            <div className="mt-0.5 flex items-center justify-center gap-1 text-base font-extrabold max-[359px]:gap-0.5 max-[359px]:text-sm sm:text-lg">
              <RollingNumber value={summary.homePoints} />
              <span className="text-slate-500">:</span>
              <RollingNumber value={summary.awayPoints} />
            </div>
          </div>
          <div>
            <div className="text-3xs font-bold uppercase tracking-[0.14em] text-slate-400">
              Punkte
            </div>
            <div className="mt-0.5 flex items-center justify-center gap-1 text-base font-extrabold max-[359px]:gap-0.5 max-[359px]:text-sm sm:text-lg">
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

        {tie.status === 'cancelled' && (
          <div className="mt-4 rounded-lg bg-white/10 px-3.5 py-2 text-center text-xs font-semibold text-slate-200 ring-1 ring-white/15">
            Diese Begegnung ist abgesagt und zählt nicht für die Tabelle.
          </div>
        )}

        {tie.tieWalkover && (
          <div className="mt-4 rounded-lg bg-amber-500/15 px-3.5 py-2 text-center text-xs font-semibold text-amber-200 ring-1 ring-amber-500/40">
            {tie.tieWalkover === 'home_walkover_win'
              ? `Gesamtbegegnung kampflos für Heim gewertet (${walkoverScore}).`
              : `Gesamtbegegnung kampflos für Gast gewertet (${walkoverScore}).`}
          </div>
        )}

        {summary.usesHeadlineFallback && (
          <div className="mt-4 rounded-lg bg-sky-500/10 px-3.5 py-2 text-center text-xs text-sky-200 ring-1 ring-sky-500/30">
            {summary.decidedDisciplines === 0
              ? isBundesliga
                ? 'Offizielles Endergebnis übernommen – Einzelergebnisse nicht verfügbar.'
                : 'Offizielles Endergebnis übernommen – Einzelergebnisse noch nicht eingetragen.'
              : `Offizielles Endergebnis von ${isBundesliga ? 'badminton.de' : 'turnier.de'}. Die Einzelergebnisse sind nicht vollständig oder ergeben eine andere Summe.`}
          </div>
        )}

        {/* Date & Venue Footer */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-300">
          <div className="tabular-nums font-medium">
            {formatGermanDate(tie.scheduledAt)} ·{' '}
            {formatGermanTime(tie.scheduledAt)}
          </div>
          {!displayVenue && isBundesliga && (
            <div className="inline-flex items-center gap-1.5 px-2 py-1">
              <MapPin className="h-3.5 w-3.5 text-red-400" aria-hidden="true" />
              <span>{getNoHallText(tie)}</span>
            </div>
          )}
          {displayVenue && (
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                aria-expanded={showHallDetails}
                onClick={() => setShowHallDetails((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-left transition-colors hover:bg-white/10"
              >
                <MapPin className="h-3.5 w-3.5 text-red-400" aria-hidden="true" />
                <span className="underline decoration-white/30 underline-offset-2">
                  {displayVenue.name}, {displayVenue.postalCode}{' '}
                  {displayVenue.city}
                </span>
              </button>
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

        {displayVenue && showHallDetails && (
          <div className="mt-3 flex flex-wrap items-start justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.06] px-3.5 py-3 text-xs text-slate-200">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2 font-bold text-white">
                <span>{displayVenue.name}</span>
                {displayVenue.clubAffiliation && (
                  <span className="rounded bg-white/10 px-1.5 py-0.5 text-3xs font-semibold text-slate-200">
                    {displayVenue.clubAffiliation}
                  </span>
                )}
                {displayVenue.courtCount && (
                  <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-3xs font-semibold text-sky-200">
                    {displayVenue.courtCount} Felder
                  </span>
                )}
              </div>
              <div className="text-slate-300">
                {displayVenue.street ? `${displayVenue.street}, ` : ''}
                {displayVenue.postalCode} {displayVenue.city}
              </div>
              {displayVenue.notes && (
                <div className="flex items-start gap-1.5 pt-0.5 text-2xs text-slate-300">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
                  <span>{displayVenue.notes}</span>
                </div>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopyAddress()}
                className="press-scale inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1.5 text-2xs font-semibold text-white hover:bg-white/20"
              >
                {copiedAddr ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                    <span>Kopiert</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Adresse kopieren</span>
                  </>
                )}
              </button>
              <a
                href={buildGoogleMapsUrl(displayVenue)}
                target="_blank"
                rel="noopener noreferrer"
                className="press-scale inline-flex items-center gap-1 rounded-lg bg-bvm-crimson px-2.5 py-1.5 text-2xs font-bold text-white hover:bg-bvm-crimson-hover"
              >
                <span>Route</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

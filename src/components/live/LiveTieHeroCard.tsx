import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, MapPin, Share2, Star } from 'lucide-react';
import { useLeagueData } from '../../context/LeagueDataContext';
import { summarizeTie } from '../../domain/aggregation';
import { buildPublicLiveMatchUrl } from '../../domain/guestLineup';
import { formatPlayerPair } from '../../domain/privacy';
import { evaluateDiscipline, getSetRules } from '../../domain/scoring';
import { getNoHallText } from '../../domain/tieStatus';
import { formatGermanTime } from '../../domain/timezone';
import {
  DISCIPLINE_META,
  type PlayerNameMode,
  type Team,
  type Tie,
  type Venue,
} from '../../types/domain';
import { shareOrCopyLink } from '../../utils/shareLink';
import { RollingNumber } from '../ui/RollingNumber';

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
  const { seasonId, myTeamId, withSeasonParam } = useLeagueData();
  const isMyTeam = Boolean(myTeamId && tie.teamId === myTeamId);
  const [copiedLink, setCopiedLink] = useState(false);
  const summary = summarizeTie(tie);
  const displayVenue = tie.venueOverride ?? venue;
  const activeCourts = tie.disciplines.filter((d) => {
    const ev = evaluateDiscipline(d);
    return ev.isLive || (d.outcome === 'live' && d.sets.length > 0);
  });

  const isLive = tie.status === 'live';

  const handleShareLive = async () => {
    const result = await shareOrCopyLink(
      `${tie.homeTeamName} vs. ${tie.awayTeamName} — Live-Spielstand`,
      buildPublicLiveMatchUrl(tie.id, seasonId),
    );
    if (result !== 'copied') return;
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 2500);
  };

  return (
    <article
      className={`overflow-hidden rounded-2xl border bg-white shadow-xs transition-shadow hover:shadow-md dark:bg-[#111827] ${
        isMyTeam
          ? 'border-amber-300 ring-2 ring-amber-400/75 dark:border-amber-600/80 dark:ring-amber-500/60'
          : 'border-slate-200 dark:border-slate-800'
      }`}
    >
      {/* Solid Architectural Broadcast Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-950 px-4 py-2.5 text-xs text-slate-200 sm:px-6">
        <div className="flex flex-wrap items-center gap-2.5">
          {isLive ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-2.5 py-0.5 font-bold uppercase tracking-wide text-white">
              <span className="animate-bvm-pulse h-1.5 w-1.5 rounded-full bg-white" />
              Live
            </span>
          ) : (
            <span className="inline-flex items-center rounded-full bg-slate-800 px-2.5 py-0.5 font-semibold text-slate-100">
              {tie.status === 'postponed' ? 'Verlegt' : 'Heute'} ·{' '}
              {formatGermanTime(tie.scheduledAt)}
            </span>
          )}
          {isMyTeam && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2 py-0.5 font-bold text-amber-200">
              <Star
                className="h-3 w-3 fill-amber-400 text-amber-400"
                aria-hidden="true"
              />
              <span>Mein Team</span>
            </span>
          )}
          <span className="font-medium text-slate-300">
            {team?.division ?? 'BLV-NRW'} · Spieltag {tie.matchday}
          </span>
        </div>

        <span
          className={`rounded-full px-2.5 py-0.5 font-bold ${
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
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:gap-6">
          <div className="min-w-0 text-left">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Heim
            </div>
            <div className="mt-0.5 hyphens-auto text-balance break-words text-sm font-extrabold leading-tight tracking-tight text-slate-950 [hyphenate-limit-chars:9] min-[350px]:text-base min-[350px]:[hyphenate-limit-chars:11] sm:text-xl dark:text-white">
              {tie.homeTeamName}
            </div>
          </div>

          <div className="rounded-xl bg-slate-100 px-3 py-2 text-center sm:px-6 sm:py-3 dark:bg-slate-900">
            <div className="flex items-center justify-center gap-1.5 text-2xl font-black tracking-tight text-slate-950 sm:text-4xl dark:text-white">
              <RollingNumber value={summary.homeMatches} />
              <span className="text-slate-400">:</span>
              <RollingNumber value={summary.awayMatches} />
            </div>
            <div className="tabular-nums mt-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {/* Two lines on a phone, so that the names keep enough room */}
              <span className="block sm:inline">
                Sätze <RollingNumber value={summary.homeSets} />:
                <RollingNumber value={summary.awaySets} />
              </span>
              <span className="hidden sm:inline"> · </span>
              <span className="block sm:inline">
                Bälle <RollingNumber value={summary.homePoints} />:
                <RollingNumber value={summary.awayPoints} />
              </span>
            </div>
          </div>

          <div className="min-w-0 text-right">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Gast
            </div>
            <div className="mt-0.5 hyphens-auto text-balance break-words text-sm font-extrabold leading-tight tracking-tight text-slate-950 [hyphenate-limit-chars:9] min-[350px]:text-base min-[350px]:[hyphenate-limit-chars:11] sm:text-xl dark:text-white">
              {tie.awayTeamName}
            </div>
          </div>
        </div>

        {/* Active Court Pills */}
        {activeCourts.length > 0 && (
          <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {activeCourts.map((d) => {
              const meta = DISCIPLINE_META[d.code];
              return (
                <div
                  key={d.code}
                  className="rounded-xl bg-red-50/70 p-3 ring-1 ring-red-200/80 dark:bg-red-950/25 dark:ring-red-900/50"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-slate-950 dark:text-white">
                      {d.court ? `Feld ${d.court} · ` : ''}
                      {meta.shortLabel}
                    </span>
                    <span className="inline-flex items-center gap-1 font-bold uppercase text-red-600 dark:text-red-400">
                      <span className="animate-bvm-pulse h-1.5 w-1.5 rounded-full bg-red-500" />
                      Live
                    </span>
                  </div>
                  <div className="mt-1.5 break-words text-xs text-slate-600 dark:text-slate-300">
                    {formatPlayerPair(d.homePlayers, playerNameMode)} vs.{' '}
                    {formatPlayerPair(d.awayPlayers, playerNameMode)}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {d.sets.slice(0, getSetRules(d.format).maxSets).map((s, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-0.5 rounded-md bg-white px-2 py-0.5 text-xs font-bold text-slate-950 shadow-2xs dark:bg-slate-900 dark:text-white"
                      >
                        <RollingNumber value={s.home} />
                        <span className="text-slate-400">:</span>
                        <RollingNumber value={s.away} />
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
                : getNoHallText(tie)}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleShareLive()}
              className="press-scale touch-manipulation inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              {copiedLink ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  <span>Link kopiert</span>
                </>
              ) : (
                <>
                  <Share2 className="h-3.5 w-3.5 text-bvm-crimson dark:text-bvm-crimson-accent" aria-hidden="true" />
                  <span>Live-Link teilen</span>
                </>
              )}
            </button>
            <Link
              to={withSeasonParam(`/match/${tie.id}`)}
              className="press-scale touch-manipulation inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-slate-950 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
            >
              <span>Spielbericht öffnen</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}

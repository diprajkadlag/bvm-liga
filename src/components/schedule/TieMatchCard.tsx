import { memo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CalendarPlus,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  MapPin,
  MessageSquareText,
  MessagesSquare,
  Star,
  TableProperties,
} from 'lucide-react';
import { getTeamColor, type TeamColorMode } from '../../config/teamColors';
import { useLeagueData } from '../../context/LeagueDataContext';
import { useOfficialComments } from '../../context/OfficialCommentsContext';
import { summarizeTie } from '../../domain/aggregation';
import { formatPlayerPair } from '../../domain/privacy';
import { evaluateDiscipline } from '../../domain/scoring';
import { collectTieNotes } from '../../domain/tieNotes';
import { getNoHallText, isAwaitingResult } from '../../domain/tieStatus';
import {
  buildGoogleMapsUrl,
  formatGermanShortDate,
  formatGermanTime,
} from '../../domain/timezone';
import {
  DISCIPLINE_META,
  getDisciplineOrderForTie,
  type Team,
  type Tie,
  type Venue,
} from '../../types/domain';
import { buildSingleTieIcs, downloadIcsFile } from '../../utils/icsExport';
import { TeamClubCrest } from '../brand/TeamClubCrest';
import { OfficialCommentList } from '../match/OfficialCommentList';

interface TieMatchCardProps {
  tie: Tie;
  team?: Team;
  venue?: Venue;
  colorMode?: TeamColorMode;
  onFilterTeam?: (teamId: string) => void;
}

// `memo`: a list that grows does not draw its first cards again
export const TieMatchCard = memo(function TieMatchCard({
  tie,
  team,
  venue,
  colorMode = 'team',
  onFilterTeam,
}: TieMatchCardProps) {
  const { clubConfig, seasonId, myTeamId, withSeasonParam } = useLeagueData();
  const { comments } = useOfficialComments();
  const [expanded, setExpanded] = useState(false);
  const isMyTeam = Boolean(myTeamId && tie.teamId === myTeamId);

  const summary = summarizeTie(tie);
  const teamColor = getTeamColor(
    team ?? tie.teamId,
    tie.category,
    undefined,
    colorMode,
  );
  const displayVenue = tie.venueOverride ?? venue;
  const isLive = tie.status === 'live';
  const hasScore =
    isLive ||
    summary.decidedDisciplines > 0 ||
    summary.bvmOutcome !== 'pending';
  const isUpcoming =
    tie.status === 'scheduled' || tie.status === 'postponed';
  const isUpcomingUnplayed = isUpcoming && !hasScore;
  const isCancelled = tie.status === 'cancelled';
  const tieState = isLive
    ? 'live'
    : isUpcomingUnplayed
      ? 'upcoming'
      : isCancelled
        ? 'cancelled'
        : 'completed';
  const playerNameMode = clubConfig?.privacy.playerNameMode ?? 'full';

  const notes = collectTieNotes(tie);
  const commentCount = comments[tie.id]?.length ?? 0;

  const scoreTone = (() => {
    if (isLive) return 'text-red-600 dark:text-red-400';
    if (summary.bvmOutcome === 'win')
      return 'text-emerald-700 dark:text-emerald-400';
    if (summary.bvmOutcome === 'loss')
      return 'text-rose-700 dark:text-rose-400';
    if (summary.bvmOutcome === 'draw')
      return 'text-amber-700 dark:text-amber-400';
    return 'text-slate-900 dark:text-white';
  })();

  const scoreBadge = (() => {
    if (isLive) {
      return {
        label: 'LIVE',
        cls: 'bg-red-50 text-red-700 ring-1 ring-red-200 dark:bg-red-950/60 dark:text-red-300 dark:ring-red-800',
      };
    }
    if (summary.bvmOutcome === 'win') {
      return {
        label: 'Sieg',
        cls: 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800/70',
      };
    }
    if (summary.bvmOutcome === 'draw') {
      return {
        label: 'Remis',
        cls: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-800/70',
      };
    }
    if (summary.bvmOutcome === 'loss') {
      return {
        label: 'Niederlage',
        cls: 'bg-rose-50 text-rose-800 ring-1 ring-rose-200/80 dark:bg-rose-950/60 dark:text-rose-300 dark:ring-rose-800/70',
      };
    }
    if (tie.status === 'cancelled') {
      return {
        label: 'Abgesagt',
        cls: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
      };
    }
    if (tie.status === 'postponed') {
      return {
        label: 'Verlegt',
        cls: 'bg-amber-100/90 text-amber-900 ring-1 ring-amber-300/80 dark:bg-amber-950/70 dark:text-amber-200 dark:ring-amber-800/80',
      };
    }
    return {
      label:
        tie.status === 'completed' || isAwaitingResult(tie)
          ? 'Offen'
          : 'Anstehend',
      cls: 'bg-slate-300/85 text-slate-700 dark:bg-slate-700/85 dark:text-slate-200',
    };
  })();

  const venueLabel = displayVenue
    ? `${
        displayVenue.name === 'Sporthalle' && displayVenue.street
          ? `Sporthalle ${displayVenue.street}`
          : displayVenue.name
      }${displayVenue.city ? `, ${displayVenue.city}` : ''}`
    : getNoHallText(tie);
  const address = displayVenue
    ? [displayVenue.street || displayVenue.name, displayVenue.city]
        .filter(Boolean)
        .join(', ')
    : getNoHallText(tie);

  const handleDownloadIcs = () => {
    const ics = buildSingleTieIcs({
      tie,
      team,
      venue: displayVenue,
      seasonId,
    });
    downloadIcsFile(`bvm-liga-${tie.id}.ics`, ics);
  };

  // Directional edge bar: left edge = Home, right edge = Away (neutral slate for upcoming ties)
  const edgeStyle = tie.isHome
    ? {
        borderLeftWidth: '4px',
        borderLeftStyle: 'solid' as const,
        ...(isUpcomingUnplayed ? {} : { borderLeftColor: teamColor.accentHex }),
      }
    : {
        borderRightWidth: '4px',
        borderRightStyle: 'solid' as const,
        ...(isUpcomingUnplayed
          ? {}
          : { borderRightColor: teamColor.accentHex }),
      };

  const upcomingEdgeClass = isUpcomingUnplayed
    ? tie.isHome
      ? 'border-l-slate-400 dark:border-l-slate-600'
      : 'border-r-slate-400 dark:border-r-slate-600'
    : '';

  const crestWrapCls = isUpcomingUnplayed
    ? 'grayscale-[60%] opacity-75 transition-all group-hover:grayscale-0 group-hover:opacity-100'
    : '';

  const renderTeamPill = (name: string, isHomeSide: boolean) => {
    const isBvmSide = tie.isHome === isHomeSide;
    const isWinner =
      (isHomeSide && summary.winner === 'home') ||
      (!isHomeSide && summary.winner === 'away');

    if (isBvmSide && onFilterTeam) {
      return (
        <button
          type="button"
          onClick={() => onFilterTeam(tie.teamId)}
          title={`Nur ${name} anzeigen`}
          className={`press-scale touch-manipulation inline-flex max-w-full items-center gap-1 rounded-[11px] px-1.5 py-0.5 text-2xs max-[309px]:px-1 font-extrabold shadow-2xs sm:gap-1.5 sm:px-2.5 transition-colors ${
            isUpcomingUnplayed
              ? 'bg-slate-600 text-slate-50 hover:bg-slate-700 dark:bg-slate-700 dark:text-slate-200 dark:hover:bg-slate-600'
              : 'text-white hover:opacity-90'
          }`}
          style={
            isUpcomingUnplayed
              ? undefined
              : { backgroundColor: teamColor.accentHex }
          }
        >
          {isUpcomingUnplayed && (
            <span
              className="h-1.5 w-1.5 shrink-0 rounded-full max-[359px]:hidden"
              style={{ backgroundColor: teamColor.accentHex }}
              aria-hidden="true"
            />
          )}
          <span className="min-w-0 hyphens-auto text-balance break-words leading-tight [hyphenate-limit-chars:9]">
            {name}
          </span>
        </button>
      );
    }

    return (
      <span
        className={`inline-flex max-w-full items-center gap-1 rounded-[11px] px-1.5 py-0.5 text-2xs max-[309px]:px-1 sm:gap-1.5 sm:px-2.5 ${
          isBvmSide
            ? isUpcomingUnplayed
              ? 'bg-slate-600 font-extrabold text-slate-50 dark:bg-slate-700 dark:text-slate-200'
              : 'font-extrabold text-white'
            : isWinner
              ? 'bg-slate-900 font-black text-white dark:bg-slate-200 dark:text-slate-950'
              : isUpcomingUnplayed
                ? 'bg-slate-100/90 font-bold text-slate-600 ring-1 ring-slate-300/90 dark:bg-slate-900/80 dark:text-slate-400 dark:ring-slate-700'
                : 'bg-slate-100 font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200'
        }`}
        style={
          isBvmSide && !isUpcomingUnplayed
            ? { backgroundColor: teamColor.accentHex }
            : undefined
        }
      >
        {isBvmSide && isUpcomingUnplayed && (
          <span
            className="h-1.5 w-1.5 shrink-0 rounded-full max-[359px]:hidden"
            style={{ backgroundColor: teamColor.accentHex }}
            aria-hidden="true"
          />
        )}
        <span className="min-w-0 hyphens-auto text-balance break-words leading-tight [hyphenate-limit-chars:9]">
          {name}
        </span>
      </span>
    );
  };

  const hasDisciplineDetails = tie.disciplines.some(
    (d) =>
      d.sets.length > 0 ||
      d.outcome !== 'pending' ||
      d.homePlayers.some((p) => p.trim()) ||
      d.awayPlayers.some((p) => p.trim()),
  );

  return (
    <article
      data-tie-state={tieState}
      style={edgeStyle}
      className={`group flex flex-col overflow-hidden rounded-2xl border transition-all ${
        isUpcomingUnplayed
          ? 'upcoming-card-surface border-dashed shadow-none'
          : 'bg-white shadow-xs hover:border-slate-300 hover:shadow-sm dark:bg-[#111827] dark:hover:border-slate-700'
      } ${
        isMyTeam
          ? 'border-amber-400 ring-2 ring-amber-400/65 dark:border-amber-500/80 dark:ring-amber-500/50'
          : isUpcomingUnplayed
            ? 'border-slate-400/90 dark:border-slate-600'
            : 'border-slate-200 dark:border-slate-800'
      } ${upcomingEdgeClass}`}
    >
      {/* Top-Center Kickoff Notch: neutral slate + clock for upcoming, team tint for played/live */}
      <div className="flex items-center justify-center gap-1.5">
        <span
          className={`tabular-nums inline-flex items-center gap-1.5 rounded-b-xl px-3.5 py-1 text-2xs font-extrabold ${
            isUpcomingUnplayed
              ? 'bg-slate-300/90 text-slate-800 dark:bg-slate-800 dark:text-slate-200'
              : teamColor.textCls
          }`}
          style={
            isUpcomingUnplayed
              ? undefined
              : { backgroundColor: `${teamColor.accentHex}18` }
          }
        >
          {isUpcomingUnplayed && (
            <Clock
              className="h-3 w-3 shrink-0 text-slate-600 dark:text-slate-300"
              aria-hidden="true"
            />
          )}
          <span className={isCancelled ? 'line-through' : undefined}>
            {formatGermanShortDate(tie.scheduledAt)}
          </span>
          <span aria-hidden="true">·</span>
          <span className={isCancelled ? 'line-through' : undefined}>
            {formatGermanTime(tie.scheduledAt)}
          </span>
        </span>
        {isMyTeam && (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-3xs font-extrabold text-amber-900 ring-1 ring-amber-300/80 dark:bg-amber-950/70 dark:text-amber-200 dark:ring-amber-700/70">
            <Star
              className="h-2.5 w-2.5 fill-amber-500 text-amber-500"
              aria-hidden="true"
            />
            <span>Mein Team</span>
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-3 px-4 pb-3.5 pt-2.5 max-[309px]:px-3">
        {/* 3-Column Matchup: Circular White-Backed Crests + Pills | Score / vs. */}
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 max-[309px]:gap-1 sm:gap-2.5">
          <div className="flex min-w-0 flex-col items-center gap-1.5 text-center">
            <div className={crestWrapCls}>
              <TeamClubCrest teamName={tie.homeTeamName} size="md" />
            </div>
            {renderTeamPill(tie.homeTeamName, true)}
          </div>

          <Link
            to={withSeasonParam(`/match/${tie.id}`)}
            className={`press-scale flex min-w-[74px] flex-col items-center justify-center rounded-xl px-1.5 py-2 max-[309px]:min-w-0 text-center ring-1 sm:px-2.5 transition-colors ${
              isUpcomingUnplayed
                ? 'bg-slate-100/90 ring-slate-300 hover:bg-white dark:bg-slate-900/80 dark:ring-slate-700 dark:hover:bg-slate-900'
                : 'bg-slate-50 ring-slate-200/80 hover:bg-slate-100 dark:bg-slate-900 dark:ring-slate-800 dark:hover:bg-slate-800/80'
            }`}
            aria-label={`Spielbericht ${tie.homeTeamName} gegen ${tie.awayTeamName}`}
          >
            {hasScore ? (
              <div
                className={`tabular-nums text-xl font-black leading-none ${scoreTone}`}
              >
                {summary.homeMatches}:{summary.awayMatches}
              </div>
            ) : (
              <div className="text-sm font-black leading-none text-slate-600 dark:text-slate-300">
                vs.
              </div>
            )}
            <span
              className={`mt-1.5 inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-4xs font-extrabold uppercase tracking-wide sm:px-2 sm:tracking-wider ${scoreBadge.cls}`}
            >
              {isLive && (
                <span className="animate-bvm-pulse h-1.5 w-1.5 rounded-full bg-red-500" />
              )}
              {/* On a very narrow phone the long word takes the room of the names */}
              {scoreBadge.label === 'Niederlage' ? (
                <>
                  <span className="max-[359px]:hidden">Niederlage</span>
                  <span className="min-[360px]:hidden">Nied.</span>
                </>
              ) : (
                <span>{scoreBadge.label}</span>
              )}
            </span>
          </Link>

          <div className="flex min-w-0 flex-col items-center gap-1.5 text-center">
            <div className={crestWrapCls}>
              <TeamClubCrest teamName={tie.awayTeamName} size="md" />
            </div>
            {renderTeamPill(tie.awayTeamName, false)}
          </div>
        </div>

        {/* The street and the city say at once if the match is at home */}
        <p
          className={`flex items-center justify-center gap-1.5 text-center text-2xs ${
            isUpcomingUnplayed
              ? 'text-slate-600 dark:text-slate-400'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 text-balance break-words">{address}</span>
        </p>

        {/* Footer Metadata & Zero-Navigation Quick Actions */}
        <div
          className={`mt-auto flex flex-wrap items-center justify-between gap-2 border-t pt-2.5 text-2xs ${
            isUpcomingUnplayed
              ? 'border-slate-300/80 dark:border-slate-700/80'
              : 'border-slate-100 dark:border-slate-800'
          }`}
        >
          <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-slate-600 sm:gap-x-2 dark:text-slate-400">
            <span className="tabular-nums whitespace-nowrap font-semibold">
              {tie.matchday}. Spieltag
            </span>
            {team && (
              <Link
                to={withSeasonParam(`/teams?tab=tabelle&team=${team.id}`)}
                className={`inline-flex min-w-0 items-center gap-1 font-bold hover:underline ${
                  isUpcomingUnplayed
                    ? 'text-slate-600 dark:text-slate-400'
                    : teamColor.textCls
                }`}
                title={`Tabelle ${team.division} öffnen`}
              >
                {isUpcomingUnplayed ? (
                  <span
                    className="h-1.5 w-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: teamColor.accentHex }}
                    aria-hidden="true"
                  />
                ) : (
                  <TableProperties
                    className="h-3 w-3 shrink-0"
                    aria-hidden="true"
                  />
                )}
                <span className="min-w-0 break-words">{team.division}</span>
              </Link>
            )}
            <span
              className={`rounded-full px-1.5 py-0.5 text-4xs font-extrabold uppercase tracking-wide ring-1 sm:tracking-wider ${
                isUpcomingUnplayed
                  ? 'bg-slate-300/75 text-slate-700 ring-slate-400/50 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700'
                  : tie.isHome
                    ? 'bg-emerald-50 text-emerald-800 ring-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-900/70'
                    : 'bg-amber-50 text-amber-800 ring-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-900/70'
              }`}
            >
              {tie.isHome ? 'Heim' : 'Auswärts'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {isUpcoming && (
              <button
                type="button"
                onClick={handleDownloadIcs}
                aria-label="In Kalender speichern (.ics)"
                title="In Kalender speichern (.ics)"
                className="touch-manipulation inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-950 sm:min-h-[32px] sm:min-w-[32px] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              >
                <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
            {!tie.isHome && displayVenue && (
              <a
                href={buildGoogleMapsUrl(displayVenue)}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Route zu ${displayVenue.name}`}
                title={`Route: ${venueLabel}`}
                className="touch-manipulation inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-950 sm:min-h-[32px] sm:min-w-[32px] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              >
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            )}
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
              className="touch-manipulation inline-flex min-h-[36px] items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-2xs font-bold text-slate-700 hover:bg-slate-100 sm:min-h-[32px] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <span>{expanded ? 'Weniger' : 'Details'}</span>
              {expanded ? (
                <ChevronUp className="h-3 w-3" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3 w-3" aria-hidden="true" />
              )}
            </button>
            <Link
              to={withSeasonParam(`/match/${tie.id}`)}
              className={`inline-flex min-h-[36px] items-center gap-0.5 rounded-lg px-2.5 text-2xs font-bold transition-colors sm:min-h-[32px] ${
                isUpcomingUnplayed
                  ? 'border border-slate-400/80 bg-white/80 text-slate-700 hover:bg-slate-900 hover:text-white dark:border-slate-600 dark:bg-slate-900/80 dark:text-slate-300 dark:hover:bg-slate-200 dark:hover:text-slate-950'
                  : 'bg-slate-950 text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200'
              }`}
            >
              <span>Spielbericht</span>
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          </div>
        </div>

        {/* Everything that would make the closed card restless waits here */}
        {expanded && (
          <div className="space-y-2.5 border-t border-slate-200 pt-3 dark:border-slate-800">
            {hasScore && (
              <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-0.5 rounded-xl bg-slate-50/90 px-3 py-1.5 text-2xs text-slate-600 dark:bg-slate-900/60 dark:text-slate-300">
                {!summary.usesHeadlineFallback ? (
                  <>
                    <span className="tabular-nums">
                      <strong className="font-bold text-slate-900 dark:text-white">
                        Sätze:
                      </strong>{' '}
                      {summary.homeSets}:{summary.awaySets}
                    </span>
                    <span className="tabular-nums">
                      <strong className="font-bold text-slate-900 dark:text-white">
                        Bälle:
                      </strong>{' '}
                      {summary.homePoints}:{summary.awayPoints}
                    </span>
                  </>
                ) : (
                  <span>Offizielles Endergebnis</span>
                )}
              </div>
            )}
            {hasDisciplineDetails ? (
              <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200/80 bg-slate-50/60 text-2xs dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900/50">
                {getDisciplineOrderForTie(tie, team?.scoringFormat).map((code) => {
                  const disc = tie.disciplines.find((d) => d.code === code);
                  if (!disc) return null;
                  const ev = evaluateDiscipline(disc);
                  // A line can end after a set, but not start with the dot
                  const setsText = ev.displaySets.join('\u00a0· ') || '–';
                  const emptyText = ev.isDecided ? '–' : 'Offen';
                  return (
                    <div
                      key={code}
                      className="grid grid-cols-[minmax(0,1fr)_fit-content(40%)_minmax(0,1fr)] items-center gap-1.5 px-2 py-1.5 sm:gap-2 sm:px-2.5"
                    >
                      <span
                        className={`min-w-0 hyphens-auto break-words [hyphenate-limit-chars:9] ${
                          ev.winner === 'home'
                            ? 'font-black text-slate-950 dark:text-white'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {formatPlayerPair(disc.homePlayers, playerNameMode, emptyText)}
                      </span>
                      <div className="flex flex-col items-center text-center">
                        <span className="text-4xs font-extrabold uppercase tracking-wider text-slate-400">
                          {DISCIPLINE_META[code].shortLabel}
                        </span>
                        <span className="tabular-nums text-balance text-3xs font-bold text-slate-800 dark:text-slate-200">
                          {setsText}
                        </span>
                      </div>
                      <span
                        className={`min-w-0 hyphens-auto break-words text-right [hyphenate-limit-chars:9] ${
                          ev.winner === 'away'
                            ? 'font-black text-slate-950 dark:text-white'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {formatPlayerPair(disc.awayPlayers, playerNameMode, emptyText)}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-900/50">
                <div className="flex min-w-0 items-start gap-2">
                  <MapPin
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-bvm-crimson dark:text-bvm-crimson-accent"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 dark:text-white">
                      {displayVenue?.name ?? getNoHallText(tie)}
                    </div>
                    {displayVenue && (
                      <div className="text-2xs text-slate-500 dark:text-slate-400">
                        {displayVenue.street ? `${displayVenue.street}, ` : ''}
                        {displayVenue.postalCode} {displayVenue.city}
                      </div>
                    )}
                  </div>
                </div>
                {displayVenue && (
                  <a
                    href={buildGoogleMapsUrl(displayVenue)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-2xs font-bold text-slate-800 ring-1 ring-slate-200 hover:bg-slate-100 dark:bg-slate-950 dark:text-slate-200 dark:ring-slate-700"
                  >
                    <span>Maps</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                )}
              </div>
            )}
            {notes.length > 0 && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-200/80 bg-amber-50/70 px-3 py-2 text-2xs text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/35 dark:text-amber-100">
                <MessageSquareText
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-300"
                  aria-hidden="true"
                />
                <div className="min-w-0 space-y-0.5">
                  {notes.map((line) => (
                    <p key={line} className="break-words font-medium">
                      {line}
                    </p>
                  ))}
                </div>
              </div>
            )}
            {commentCount > 0 && (
              <div className="space-y-2">
                <p className="flex items-center gap-1.5 px-1 text-2xs font-bold text-slate-700 dark:text-slate-200">
                  <MessagesSquare
                    className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400"
                    aria-hidden="true"
                  />
                  <span>
                    {commentCount === 1
                      ? '1 Kommentar auf turnier.de'
                      : `${commentCount} Kommentare auf turnier.de`}
                  </span>
                </p>
                <OfficialCommentList tieId={tie.id} />
              </div>
            )}
          </div>
        )}
      </div>
    </article>
  );
});

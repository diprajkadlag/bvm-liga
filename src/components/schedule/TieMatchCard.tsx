import { Link } from 'react-router-dom';
import { ArrowRight, MapPin, MessageSquareText } from 'lucide-react';
import { getTeamColor } from '../../config/teamColors';
import { useLeagueData } from '../../context/LeagueDataContext';
import { summarizeTie } from '../../domain/aggregation';
import {
  formatGermanShortDate,
  formatGermanTime,
} from '../../domain/timezone';
import {
  DISCIPLINE_META,
  type Team,
  type Tie,
  type Venue,
} from '../../types/domain';
import { TeamClubCrest } from '../brand/TeamClubCrest';

interface TieMatchCardProps {
  tie: Tie;
  team?: Team;
  venue?: Venue;
}

function collectTieComments(tie: Tie): string[] {
  const comments: string[] = [];
  if (tie.tieWalkover === 'home_walkover_win') {
    comments.push(`Kampflos für ${tie.homeTeamName} (8:0)`);
  } else if (tie.tieWalkover === 'away_walkover_win') {
    comments.push(`Kampflos für ${tie.awayTeamName} (0:8)`);
  }
  for (const d of tie.disciplines) {
    const trimmed = d.note?.trim();
    if (!trimmed) continue;
    comments.push(`${DISCIPLINE_META[d.code].shortLabel}: ${trimmed}`);
  }
  return comments;
}

export function TieMatchCard({ tie, team, venue }: TieMatchCardProps) {
  const { withSeasonParam } = useLeagueData();
  const summary = summarizeTie(tie);
  const teamColor = getTeamColor(team ?? tie.teamId, tie.category);
  const displayVenue = tie.venueOverride ?? venue;
  const isLive = tie.status === 'live';
  const hasScore =
    isLive ||
    tie.status === 'completed' ||
    summary.decidedDisciplines > 0 ||
    summary.usesHeadlineFallback;

  const comments = collectTieComments(tie);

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
    return {
      label: tie.status === 'postponed' ? 'Verlegt' : 'Anstehend',
      cls: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
    };
  })();

  const winnerSummary = (() => {
    if (!hasScore) return null;
    if (summary.winner === 'home') return `Sieger: ${tie.homeTeamName}`;
    if (summary.winner === 'away') return `Sieger: ${tie.awayTeamName}`;
    if (summary.winner === 'draw') return 'Unentschieden (4:4)';
    if (isLive) return `${summary.decidedDisciplines}/8 Spiele entschieden`;
    return null;
  })();

  const venueLabel = displayVenue
    ? `${
        displayVenue.name === 'Sporthalle' && displayVenue.street
          ? `Sporthalle ${displayVenue.street}`
          : displayVenue.name
      }${displayVenue.city ? `, ${displayVenue.city}` : ''}`
    : 'Spielort offen';

  return (
    <Link
      to={withSeasonParam(`/match/${tie.id}`)}
      className="press-scale group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs transition-all hover:border-slate-300 hover:shadow-sm dark:border-slate-800 dark:bg-[#111827] dark:hover:border-slate-700"
    >
      {/* Unique Team Color Accent Bar */}
      <div
        className="h-[3.5px] w-full shrink-0"
        style={{ backgroundColor: teamColor.accentHex }}
        aria-hidden="true"
      />

      <div className="flex flex-1 flex-col gap-3.5 p-4">
        {/* Card Header: Date, Time, Team Color Pill, Heim/Auswärts, Division */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="tabular-nums font-bold text-slate-900 dark:text-slate-100">
              {formatGermanShortDate(tie.scheduledAt)} ·{' '}
              {formatGermanTime(tie.scheduledAt)}
            </span>
            {team && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${teamColor.pillCls}`}
              >
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: teamColor.accentHex }}
                  aria-hidden="true"
                />
                {team.shortName}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                tie.isHome
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
              }`}
            >
              {tie.isHome ? 'Heim' : 'Auswärts'}
            </span>
            <span className="tabular-nums text-[10px] font-bold text-slate-400">
              ST {tie.matchday}
            </span>
          </div>
        </div>

        {/* Center Matchup: Home Crest + Name | Score / Kickoff | Away Name + Crest */}
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <TeamClubCrest teamName={tie.homeTeamName} size="md" />
            <span
              className={`line-clamp-2 text-xs leading-snug sm:text-[13px] ${
                summary.winner === 'home'
                  ? 'font-black text-slate-950 dark:text-white'
                  : 'font-bold text-slate-700 dark:text-slate-200'
              }`}
            >
              {tie.homeTeamName}
            </span>
          </div>

          <div className="flex flex-col items-center justify-center rounded-xl bg-slate-50 px-3 py-2 text-center ring-1 ring-slate-200/80 dark:bg-slate-900 dark:ring-slate-800">
            {hasScore ? (
              <div className="tabular-nums text-lg font-black leading-none text-slate-950 dark:text-white">
                {summary.homeMatches}:{summary.awayMatches}
              </div>
            ) : (
              <div className="tabular-nums text-xs font-black leading-none text-slate-800 dark:text-slate-200">
                vs.
              </div>
            )}
            <span
              className={`mt-1.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wider ${scoreBadge.cls}`}
            >
              {isLive && (
                <span className="animate-bvm-pulse h-1.5 w-1.5 rounded-full bg-red-500" />
              )}
              <span>{scoreBadge.label}</span>
            </span>
          </div>

          <div className="flex min-w-0 items-center justify-end gap-2 text-right">
            <span
              className={`line-clamp-2 text-xs leading-snug sm:text-[13px] ${
                summary.winner === 'away'
                  ? 'font-black text-slate-950 dark:text-white'
                  : 'font-bold text-slate-700 dark:text-slate-200'
              }`}
            >
              {tie.awayTeamName}
            </span>
            <TeamClubCrest teamName={tie.awayTeamName} size="md" />
          </div>
        </div>

        {/* Detailed Score Breakdown (Sets / Balls / Winner) */}
        {hasScore && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50/90 px-3 py-2 text-[11px] dark:bg-slate-900/60">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-slate-600 dark:text-slate-300">
              {!summary.usesHeadlineFallback && (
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
              )}
              {summary.usesHeadlineFallback && (
                <span className="text-slate-500 dark:text-slate-400">
                  Offizielles Endergebnis
                </span>
              )}
            </div>
            {winnerSummary && (
              <span className="truncate font-bold text-slate-900 dark:text-slate-100">
                {winnerSummary}
              </span>
            )}
          </div>
        )}

        {/* Comments / Notes Preview */}
        {comments.length > 0 && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-200/80 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/35 dark:text-amber-100">
            <MessageSquareText
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-300"
              aria-hidden="true"
            />
            <div className="min-w-0 space-y-0.5">
              {comments.slice(0, 2).map((line, i) => (
                <p key={i} className="truncate font-medium">
                  {line}
                </p>
              ))}
              {comments.length > 2 && (
                <p className="text-[10px] font-bold text-amber-800 dark:text-amber-300">
                  +{comments.length - 2} weitere Hinweise
                </p>
              )}
            </div>
          </div>
        )}

        {/* Footer: Hall + Details CTA */}
        <div className="mt-auto flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <span className="flex min-w-0 items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{venueLabel}</span>
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 font-bold text-slate-700 transition-colors group-hover:text-bvm-crimson dark:text-slate-300 dark:group-hover:text-bvm-crimson-accent">
            <span>Details</span>
            <ArrowRight
              className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </span>
        </div>
      </div>
    </Link>
  );
}

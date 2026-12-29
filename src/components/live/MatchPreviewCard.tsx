import { Link } from 'react-router-dom';
import { ArrowRight, MapPin } from 'lucide-react';
import { useLeagueData } from '../../context/LeagueDataContext';
import { summarizeTie } from '../../domain/aggregation';
import {
  buildGoogleMapsUrl,
  formatGermanShortDate,
  formatGermanTime,
} from '../../domain/timezone';
import type { Tie, Venue } from '../../types/domain';
import { TeamClubCrest } from '../brand/TeamClubCrest';
import { StreetAndCity } from '../schedule/StreetAndCity';
import { RESULT_LOOK } from './resultLook';

interface MatchPreviewCardProps {
  tie: Tie;
  venue?: Venue;
}

const CORNER_CLS =
  'inline-flex min-h-10 shrink-0 items-center gap-1 rounded-lg border border-slate-200 px-3 font-bold text-slate-700 dark:border-slate-700 dark:text-slate-200';

/** Small card of the Live page: the next match and its place, or the last result. */
export function MatchPreviewCard({ tie, venue }: MatchPreviewCardProps) {
  const { withSeasonParam } = useLeagueData();
  const summary = summarizeTie(tie);
  const place = tie.venueOverride ?? venue;
  const isOver = tie.status === 'completed';
  const look = RESULT_LOOK[summary.bvmOutcome];
  const hasScore = isOver && summary.bvmOutcome !== 'pending';
  const sides = [
    {
      name: tie.homeTeamName,
      score: summary.homeMatches,
      hasLost: summary.winner === 'away',
    },
    {
      name: tie.awayTeamName,
      score: summary.awayMatches,
      hasLost: summary.winner === 'home',
    },
  ];

  return (
    <article className="relative rounded-2xl border border-slate-200 bg-white text-xs shadow-xs transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-[#111827] dark:hover:border-slate-700">
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 pt-3 sm:px-5">
        <span className="tabular-nums font-bold text-slate-950 dark:text-white">
          {formatGermanShortDate(tie.scheduledAt)}
          {!isOver && ` · ${formatGermanTime(tie.scheduledAt)}`}
        </span>
        <span className="flex items-center gap-2">
          {isOver && (
            <span className={`font-bold ${look.text}`}>{look.label}</span>
          )}
          <span
            className={`rounded-full px-2 py-0.5 text-2xs font-bold ${
              tie.isHome
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
            }`}
          >
            {tie.isHome ? 'Heim' : 'Auswärts'}
          </span>
        </span>
      </div>

      {/* The link lies over the whole card */}
      <Link
        to={withSeasonParam(`/match/${tie.id}`)}
        aria-label={[
          `${tie.homeTeamName} gegen ${tie.awayTeamName}`,
          hasScore && `${summary.homeMatches} zu ${summary.awayMatches}`,
          isOver && look.label,
        ]
          .filter(Boolean)
          .join(', ')}
        className="block space-y-2 px-4 py-3 after:absolute after:inset-0 after:rounded-2xl sm:px-5"
      >
        {sides.map(({ name, score, hasLost }) => (
          <span
            key={name}
            className={`flex items-center gap-2.5 leading-tight ${
              hasLost
                ? 'font-medium text-slate-500 dark:text-slate-400'
                : 'font-extrabold text-slate-950 dark:text-white'
            }`}
          >
            <TeamClubCrest teamName={name} size="sm" />
            <span className="min-w-0 flex-1 break-words text-base leading-tight">
              {name}
            </span>
            {isOver && (
              <span className="tabular-nums text-xl leading-none">
                {hasScore ? score : '–'}
              </span>
            )}
          </span>
        ))}
      </Link>

      <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-4 py-2.5 text-slate-600 sm:px-5 dark:border-slate-800 dark:text-slate-400">
        <span className="flex min-w-0 items-start gap-1.5">
          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <StreetAndCity tie={tie} venue={venue} />
        </span>
        {isOver ? (
          <span className={CORNER_CLS} aria-hidden="true">
            <span className="max-[309px]:hidden">Spielbericht</span>
            <ArrowRight className="h-3 w-3" />
          </span>
        ) : (
          place && (
            <a
              href={buildGoogleMapsUrl(place)}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Route zu ${place.name}`}
              className={`${CORNER_CLS} press-scale relative z-10 bg-white transition-colors hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800`}
            >
              Route
            </a>
          )
        )}
      </div>
    </article>
  );
}

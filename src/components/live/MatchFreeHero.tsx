import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CalendarX2, Star } from 'lucide-react';
import { useLeagueData } from '../../context/LeagueDataContext';
import { filterTiesForDate } from '../../domain/liveDateStrip';
import { isCurrentOrAhead } from '../../domain/tieStatus';
import { countDaysBetween, getBerlinDateKey } from '../../domain/timezone';
import {
  getTeamChipLabel,
  sortTeamsCanonical,
  type Team,
  type Tie,
  type Venue,
} from '../../types/domain';
import { useTabInView } from '../ui/useTabInView';
import { MatchPreviewCard } from './MatchPreviewCard';

interface MatchFreeHeroProps {
  teams: Team[];
  ties: Tie[];
  teamsById: Map<string, Team>;
  venuesById: Map<string, Venue>;
  todayKey: string;
  onShowDay: (dateKey: string) => void;
}

const HEADING_CLS =
  'text-xs font-bold uppercase tracking-[0.12em] text-slate-600 dark:text-slate-400';
const LINK_CLS =
  'touch-manipulation -my-1 inline-flex min-h-10 items-center text-xs font-semibold text-bvm-crimson hover:underline dark:text-bvm-crimson-accent';

const byStart = (a: Tie, b: Tie) =>
  new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime();

/**
 * The Live page on a day without a match. "Heute spielfrei" is the main thing.
 * The next match and the last result are only small cards below it.
 */
export function MatchFreeHero({
  teams,
  ties,
  teamsById,
  venuesById,
  todayKey,
  onShowDay,
}: MatchFreeHeroProps) {
  const { myTeamId, myTeam, withSeasonParam } = useLeagueData();
  const [searchParams, setSearchParams] = useSearchParams();

  const orderedTeams = useMemo(() => sortTeamsCanonical(teams), [teams]);
  // The choice is in the address, so "back" from a match returns to it
  const teamId = searchParams.get('team') ?? myTeam?.id;
  // No team: the page is about the whole club
  const team = orderedTeams.find((t) => t.id === teamId);
  const chipBarRef = useTabInView(team?.id ?? 'all');

  const chooseTeam = (id: string) => {
    const next = new URLSearchParams(searchParams);
    next.set('team', id);
    setSearchParams(next, { replace: true });
  };

  const { nextDay, nextTies, lastTie } = useMemo(() => {
    const own = team ? ties.filter((t) => t.teamId === team.id) : ties;
    const dayOf = (tie: Tie) => getBerlinDateKey(tie.scheduledAt);
    const day = own
      .filter((t) => isCurrentOrAhead(t) && dayOf(t) > todayKey)
      .map(dayOf)
      .sort()[0];
    return {
      nextDay: day,
      nextTies: day
        ? filterTiesForDate(own, day, todayKey, null, teamsById)
        : [],
      // A walkover can have its result long before the day of the match
      lastTie: own
        .filter((t) => t.status === 'completed' && dayOf(t) <= todayKey)
        .sort(byStart)
        .at(-1),
    };
  }, [ties, team, teamsById, todayKey]);

  const daysLeft = nextDay ? countDaysBetween(todayKey, nextDay) : null;
  const outlook =
    daysLeft === null
      ? `${team ? `Für ${team.shortName} ist` : 'Zurzeit ist'} kein weiterer Spieltag geplant`
      : `Nächster Spieltag${team ? ` von ${team.shortName}` : ''} ${
          daysLeft === 1 ? 'morgen' : `in ${daysLeft} Tagen`
        }`;
  const openTies = nextTies.filter((t) => isCurrentOrAhead(t));
  // The club can have many matches on one day: the first one stands for all
  const shownTies = team ? openTies : openTies.slice(0, 1);

  const chips = [
    { id: 'all', label: 'Alle', isMyTeam: false },
    ...orderedTeams.map((t) => ({
      id: t.id,
      label: getTeamChipLabel(t),
      isMyTeam: t.id === myTeamId,
    })),
  ];

  return (
    <div className="space-y-5">
      <section className="overflow-hidden rounded-2xl bg-slate-950 text-center text-white shadow-xs dark:ring-1 dark:ring-slate-800">
        <div className="px-4 py-8 sm:py-11">
          <CalendarX2
            className="mx-auto h-10 w-10 text-slate-500 sm:h-12 sm:w-12"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <h1 className="mt-3 text-balance text-3xl font-black tracking-tight min-[360px]:text-4xl sm:text-5xl">
            Heute spielfrei
          </h1>
          <p
            className="mt-2 text-balance text-base font-semibold text-slate-300 sm:text-lg"
            aria-live="polite"
          >
            {outlook}
          </p>
        </div>
        <div className="h-[3px] bg-bvm-crimson dark:bg-bvm-red-dark" />
      </section>

      <div
        ref={chipBarRef}
        className="no-scrollbar flex items-center gap-1.5 overflow-x-auto sm:flex-wrap sm:justify-center"
        role="group"
        aria-label="Mannschaft wählen"
      >
        {chips.map(({ id, label, isMyTeam }) => {
          const active = id === (team?.id ?? 'all');
          return (
            <button
              key={id}
              type="button"
              aria-pressed={active}
              onClick={() => chooseTeam(id)}
              className={`touch-manipulation inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-lg border px-3 text-xs font-bold transition-colors ${
                active
                  ? 'border-transparent bg-slate-950 text-white dark:bg-white dark:text-slate-950'
                  : 'border-slate-200 bg-white text-slate-600 hover:text-slate-950 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              {isMyTeam && (
                <Star
                  className="h-3 w-3 shrink-0 fill-amber-400 text-amber-400"
                  aria-hidden="true"
                />
              )}
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {(nextDay || lastTie) && (
        <div className="grid grid-cols-1 gap-5 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none">
          {nextDay && (
            <section className="min-w-0 space-y-2">
              <div className="flex min-h-7 items-center justify-between gap-3 px-1">
                <h2 className={HEADING_CLS}>Als Nächstes</h2>
                {!team && nextTies.length > shownTies.length && (
                  <button
                    type="button"
                    onClick={() => onShowDay(nextDay)}
                    className={LINK_CLS}
                  >
                    Alle {nextTies.length} Spiele
                  </button>
                )}
              </div>
              {shownTies.map((tie) => (
                <MatchPreviewCard
                  key={tie.id}
                  tie={tie}
                  venue={venuesById.get(tie.venueId)}
                />
              ))}
            </section>
          )}
          {lastTie && (
            <section className="min-w-0 space-y-2">
              <div className="flex min-h-7 items-center justify-between gap-3 px-1">
                <h2 className={HEADING_CLS}>Letztes Ergebnis</h2>
                <Link
                  to={withSeasonParam(
                    team
                      ? `/spielplan?team=${team.id}&status=completed`
                      : '/spielplan?cat=all&team=all&status=completed',
                  )}
                  className={LINK_CLS}
                >
                  Alle ansehen
                </Link>
              </div>
              <MatchPreviewCard
                tie={lastTie}
                venue={venuesById.get(lastTie.venueId)}
              />
            </section>
          )}
        </div>
      )}
    </div>
  );
}

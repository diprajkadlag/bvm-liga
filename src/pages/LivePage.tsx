import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CalendarDays, RotateCcw, Star, Users } from 'lucide-react';
import { LiveDateStrip } from '../components/live/LiveDateStrip';
import { LiveTieHeroCard } from '../components/live/LiveTieHeroCard';
import { MatchFreeHero } from '../components/live/MatchFreeHero';
import { SeasonArchiveRecap } from '../components/live/SeasonArchiveRecap';
import { TieMatchCard } from '../components/schedule/TieMatchCard';
import type { TeamColorMode } from '../config/teamColors';
import { useLeagueData } from '../context/LeagueDataContext';
import { buildLiveDateStrip, filterTiesForDate } from '../domain/liveDateStrip';
import { getBerlinDateKey } from '../domain/timezone';

function LiveSkeleton() {
  return (
    <div className="space-y-5" aria-hidden="true">
      <div className="h-[52px] animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827]" />
      <div className="h-[280px] animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827]" />
      <div className="h-[180px] animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827]" />
    </div>
  );
}

export function LivePage() {
  const {
    loading,
    error,
    clubConfig,
    currentSeason,
    isArchivedSeason,
    withSeasonParam,
    myTeamId,
    myTeam,
    teams,
    ties,
    teamsById,
    venuesById,
    reload,
  } = useLeagueData();
  const [searchParams, setSearchParams] = useSearchParams();
  const [showAllActive, setShowAllActive] = useState(false);

  const playerNameMode = clubConfig?.privacy.playerNameMode ?? 'full';
  const colorMode: TeamColorMode = useMemo(() => {
    try {
      return localStorage.getItem('bvm_liga_color_mode') === 'club'
        ? 'club'
        : 'team';
    } catch {
      return 'team';
    }
  }, []);

  const todayKey = getBerlinDateKey(new Date());

  const dateEntries = useMemo(
    () => buildLiveDateStrip(ties, todayKey, myTeamId),
    [ties, todayKey, myTeamId],
  );

  const paramDate = searchParams.get('date');
  const selectedDateKey = useMemo(() => {
    if (paramDate && dateEntries.some((e) => e.dateKey === paramDate)) {
      return paramDate;
    }
    return todayKey;
  }, [paramDate, dateEntries, todayKey]);

  const selectedEntry = useMemo(
    () => dateEntries.find((e) => e.dateKey === selectedDateKey),
    [dateEntries, selectedDateKey],
  );

  const handleSelectDate = (nextKey: string) => {
    setShowAllActive(false);
    const next = new URLSearchParams(searchParams);
    if (nextKey === todayKey) {
      next.delete('date');
    } else {
      next.set('date', nextKey);
    }
    setSearchParams(next, { replace: true });
  };

  const dayTies = useMemo(
    () => filterTiesForDate(ties, selectedDateKey, todayKey, myTeamId, teamsById),
    [ties, selectedDateKey, todayKey, myTeamId, teamsById],
  );

  const myTeamDayTies = useMemo(
    () => (myTeamId ? dayTies.filter((t) => t.teamId === myTeamId) : []),
    [dayTies, myTeamId],
  );
  const displayedDayTies =
    myTeamDayTies.length > 0 && !showAllActive ? myTeamDayTies : dayTies;

  const isViewingToday = selectedDateKey === todayKey;

  if (loading) {
    return <LiveSkeleton />;
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center dark:border-rose-900 dark:bg-rose-950/40">
        <h1 className="text-base font-bold text-rose-800 dark:text-rose-200">
          Spieldaten konnten nicht geladen werden
        </h1>
        <p className="mt-1 text-xs text-rose-700 dark:text-rose-300">{error}</p>
        <button
          type="button"
          onClick={() => void reload()}
          className="mt-4 rounded-lg bg-rose-700 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-800"
        >
          Erneut versuchen
        </button>
      </div>
    );
  }

  const liveTiesForSelectedDate = displayedDayTies.filter(
    (t) => t.status === 'live',
  );
  const cardTiesForSelectedDate = displayedDayTies.filter(
    (t) => t.status !== 'live',
  );

  return (
    <div className="space-y-5">
      {!isArchivedSeason && dateEntries.length > 0 && (
        <LiveDateStrip
          entries={dateEntries}
          selectedDateKey={selectedDateKey}
          onSelectDate={handleSelectDate}
        />
      )}

      {isArchivedSeason ? (
        <SeasonArchiveRecap
          season={currentSeason}
          teams={teams}
          ties={ties}
          teamsById={teamsById}
        />
      ) : isViewingToday ? (
        dayTies.length > 0 ? (
          <section className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-2.5">
              <div>
                <h1 className="text-xl font-black tracking-tight text-slate-950 sm:text-2xl dark:text-white">
                  Live-Spieltag
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {dayTies.length} aktive{' '}
                  {dayTies.length === 1 ? 'Begegnung' : 'Begegnungen'} heute
                </p>
              </div>

              {myTeam &&
                myTeamDayTies.length > 0 &&
                dayTies.length > myTeamDayTies.length && (
                  <div
                    className="inline-flex rounded-full border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-800/80"
                    role="group"
                    aria-label="Live-Ansicht filtern"
                  >
                    <button
                      type="button"
                      aria-pressed={!showAllActive}
                      onClick={() => setShowAllActive(false)}
                      className={`touch-manipulation inline-flex min-h-[32px] items-center gap-1 rounded-full px-3 text-xs font-bold transition-colors ${
                        !showAllActive
                          ? 'bg-slate-950 text-white shadow-2xs dark:bg-white dark:text-slate-950'
                          : 'text-slate-600 hover:text-slate-950 dark:text-slate-300'
                      }`}
                    >
                      <Star
                        className="h-3 w-3 fill-amber-400 text-amber-400"
                        aria-hidden="true"
                      />
                      <span>Nur {myTeam.shortName}</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={showAllActive}
                      onClick={() => setShowAllActive(true)}
                      className={`touch-manipulation inline-flex min-h-[32px] items-center rounded-full px-3 text-xs font-bold transition-colors ${
                        showAllActive
                          ? 'bg-slate-950 text-white shadow-2xs dark:bg-white dark:text-slate-950'
                          : 'text-slate-600 hover:text-slate-950 dark:text-slate-300'
                      }`}
                    >
                      Alle ({dayTies.length})
                    </button>
                  </div>
                )}
            </div>

            <div className="space-y-5">
              {displayedDayTies.map((tie) => (
                <LiveTieHeroCard
                  key={tie.id}
                  tie={tie}
                  team={teamsById.get(tie.teamId)}
                  venue={venuesById.get(tie.venueId)}
                  playerNameMode={playerNameMode}
                />
              ))}
            </div>
          </section>
        ) : (
          <MatchFreeHero
            teams={teams}
            ties={ties}
            teamsById={teamsById}
            venuesById={venuesById}
          />
        )
      ) : (
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2.5">
            <div>
              <h1 className="text-xl font-black tracking-tight text-slate-950 sm:text-2xl dark:text-white">
                {selectedEntry?.fullLabel ?? selectedDateKey}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {dayTies.length}{' '}
                {dayTies.length === 1 ? 'Begegnung' : 'Begegnungen'} an diesem
                Spieltag
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {myTeam &&
                myTeamDayTies.length > 0 &&
                dayTies.length > myTeamDayTies.length && (
                  <div
                    className="inline-flex rounded-full border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-800/80"
                    role="group"
                    aria-label="Spieltag filtern"
                  >
                    <button
                      type="button"
                      aria-pressed={!showAllActive}
                      onClick={() => setShowAllActive(false)}
                      className={`touch-manipulation inline-flex min-h-[32px] items-center gap-1 rounded-full px-3 text-xs font-bold transition-colors ${
                        !showAllActive
                          ? 'bg-slate-950 text-white shadow-2xs dark:bg-white dark:text-slate-950'
                          : 'text-slate-600 hover:text-slate-950 dark:text-slate-300'
                      }`}
                    >
                      <Star
                        className="h-3 w-3 fill-amber-400 text-amber-400"
                        aria-hidden="true"
                      />
                      <span>Nur {myTeam.shortName}</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={showAllActive}
                      onClick={() => setShowAllActive(true)}
                      className={`touch-manipulation inline-flex min-h-[32px] items-center rounded-full px-3 text-xs font-bold transition-colors ${
                        showAllActive
                          ? 'bg-slate-950 text-white shadow-2xs dark:bg-white dark:text-slate-950'
                          : 'text-slate-600 hover:text-slate-950 dark:text-slate-300'
                      }`}
                    >
                      Alle ({dayTies.length})
                    </button>
                  </div>
                )}

              <button
                type="button"
                onClick={() => handleSelectDate(todayKey)}
                className="press-scale touch-manipulation inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <RotateCcw
                  className="h-3.5 w-3.5 text-bvm-crimson dark:text-bvm-crimson-accent"
                  aria-hidden="true"
                />
                <span>Zurück zu Heute</span>
              </button>
            </div>
          </div>

          {liveTiesForSelectedDate.length > 0 && (
            <div className="space-y-4">
              {liveTiesForSelectedDate.map((tie) => (
                <LiveTieHeroCard
                  key={tie.id}
                  tie={tie}
                  team={teamsById.get(tie.teamId)}
                  venue={venuesById.get(tie.venueId)}
                  playerNameMode={playerNameMode}
                />
              ))}
            </div>
          )}

          {cardTiesForSelectedDate.length > 0 && (
            <div className="grid grid-cols-1 gap-3.5 xl:grid-cols-2">
              {cardTiesForSelectedDate.map((tie) => (
                <TieMatchCard
                  key={tie.id}
                  tie={tie}
                  team={teamsById.get(tie.teamId)}
                  venue={venuesById.get(tie.venueId)}
                  colorMode={colorMode}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* Quick Club Shortcuts */}
      <section className="grid gap-3 sm:grid-cols-2">
        <Link
          to={withSeasonParam('/spielplan')}
          className="press-scale group flex items-center gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-[#111827] dark:hover:border-slate-700"
        >
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-400">
            <CalendarDays className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <div className="text-sm font-bold text-slate-950 group-hover:text-red-600 dark:text-white dark:group-hover:text-red-400">
              Kompletter Spielplan
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Alle Spiele von Senioren (BVM 1–7) &amp; Jugend (J1–M5) filtern
            </div>
          </div>
        </Link>

        <Link
          to={withSeasonParam('/teams')}
          className="press-scale group flex items-center gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-[#111827] dark:hover:border-slate-700"
        >
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
            <Users className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <div className="text-sm font-bold text-slate-950 group-hover:text-red-600 dark:text-white dark:group-hover:text-red-400">
              Mannschaften & Kader
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Kompakte Team-Banner, Tabellen &amp; Kader (BVM 1–7 &amp; Jugend)
            </div>
          </div>
        </Link>
      </section>
    </div>
  );
}

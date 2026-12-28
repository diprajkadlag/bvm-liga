import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, Star, Users } from 'lucide-react';
import { LiveTieHeroCard } from '../components/live/LiveTieHeroCard';
import { MatchFreeHero } from '../components/live/MatchFreeHero';
import { SeasonArchiveRecap } from '../components/live/SeasonArchiveRecap';
import { useLeagueData } from '../context/LeagueDataContext';
import { isMatchTodayBerlin } from '../domain/timezone';

function LiveSkeleton() {
  return (
    <div className="space-y-5" aria-hidden="true">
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
  const [showAllActive, setShowAllActive] = useState(false);

  const playerNameMode = clubConfig?.privacy.playerNameMode ?? 'full';

  const activeTies = useMemo(() => {
    const filtered = ties.filter(
      (t) =>
        t.status === 'live' ||
        (t.status !== 'completed' &&
          t.status !== 'cancelled' &&
          isMatchTodayBerlin(t.scheduledAt)),
    );
    return filtered.sort((a, b) => {
      if (myTeamId) {
        const aMy = a.teamId === myTeamId ? 1 : 0;
        const bMy = b.teamId === myTeamId ? 1 : 0;
        if (aMy !== bMy) return bMy - aMy;
      }
      if (a.status === 'live' && b.status !== 'live') return -1;
      if (b.status === 'live' && a.status !== 'live') return 1;
      const timeDiff =
        new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime();
      if (timeDiff !== 0) return timeDiff;
      return (
        (teamsById.get(a.teamId)?.number ?? 99) -
        (teamsById.get(b.teamId)?.number ?? 99)
      );
    });
  }, [ties, teamsById, myTeamId]);

  const myTeamActiveTies = useMemo(
    () => (myTeamId ? activeTies.filter((t) => t.teamId === myTeamId) : []),
    [activeTies, myTeamId],
  );
  const displayedActiveTies =
    myTeamActiveTies.length > 0 && !showAllActive
      ? myTeamActiveTies
      : activeTies;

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

  return (
    <div className="space-y-6">
      {isArchivedSeason ? (
        <SeasonArchiveRecap
          season={currentSeason}
          teams={teams}
          ties={ties}
          teamsById={teamsById}
        />
      ) : activeTies.length > 0 ? (
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2.5">
            <div>
              <h1 className="text-xl font-black tracking-tight text-slate-950 sm:text-2xl dark:text-white">
                Live-Spieltag
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {activeTies.length} aktive{' '}
                {activeTies.length === 1 ? 'Begegnung' : 'Begegnungen'} heute
              </p>
            </div>

            {myTeam &&
              myTeamActiveTies.length > 0 &&
              activeTies.length > myTeamActiveTies.length && (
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
                    Alle ({activeTies.length})
                  </button>
                </div>
              )}
          </div>

          <div className="space-y-5">
            {displayedActiveTies.map((tie) => (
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

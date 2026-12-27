import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, Users } from 'lucide-react';
import { LiveTieHeroCard } from '../components/live/LiveTieHeroCard';
import { MatchFreeHero } from '../components/live/MatchFreeHero';
import { useLeagueData } from '../context/LeagueDataContext';
import { isMatchTodayBerlin } from '../domain/timezone';

function LiveSkeleton() {
  return (
    <div className="space-y-5" aria-hidden="true">
      <div className="h-[260px] animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827]" />
      <div className="h-[112px] animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827]" />
    </div>
  );
}

export function LivePage() {
  const { loading, error, clubConfig, ties, teamsById, venuesById, reload } =
    useLeagueData();

  const featuredTeamId = clubConfig?.featuredTeamId ?? 'bvm-7';
  const featuredTeam = teamsById.get(featuredTeamId);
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
      if (a.status === 'live' && b.status !== 'live') return -1;
      if (b.status === 'live' && a.status !== 'live') return 1;
      if (a.teamId === featuredTeamId && b.teamId !== featuredTeamId) return -1;
      if (b.teamId === featuredTeamId && a.teamId !== featuredTeamId) return 1;
      return (
        new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime()
      );
    });
  }, [ties, featuredTeamId]);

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
      {activeTies.length > 0 ? (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h1 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl dark:text-white">
                Live-Spieltag
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {activeTies.length} aktive{' '}
                {activeTies.length === 1 ? 'Begegnung' : 'Begegnungen'} heute
              </p>
            </div>
          </div>

          <div className="space-y-5">
            {activeTies.map((tie) => (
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
          featuredTeam={featuredTeam}
          ties={ties}
          teamsById={teamsById}
          venuesById={venuesById}
        />
      )}

      {/* Quick Club Shortcuts */}
      <section className="grid gap-3 sm:grid-cols-2">
        <Link
          to={`/spielplan?team=${featuredTeamId}`}
          className="group flex items-center gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-all hover:border-slate-300 hover:shadow-md dark:border-slate-800 dark:bg-[#111827] dark:hover:border-slate-700"
        >
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-400">
            <CalendarDays className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <div className="text-sm font-bold text-slate-900 group-hover:text-red-600 dark:text-white dark:group-hover:text-red-400">
              Kompletter Spielplan
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Alle Begegnungen von 1. BV Mülheim 1–7 filtern
            </div>
          </div>
        </Link>

        <Link
          to="/teams"
          className="group flex items-center gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-all hover:border-slate-300 hover:shadow-md dark:border-slate-800 dark:bg-[#111827] dark:hover:border-slate-700"
        >
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
            <Users className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <div className="text-sm font-bold text-slate-900 group-hover:text-red-600 dark:text-white dark:group-hover:text-red-400">
              Mannschaften & Kader
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Bilanzen, Tabellenpunkte und Spielerlisten (M1–M7)
            </div>
          </div>
        </Link>
      </section>
    </div>
  );
}

import { useMemo, useState } from 'react';
import { CategorySwitch } from '../components/teams/CategorySwitch';
import { TeamOverviewCard } from '../components/teams/TeamOverviewCard';
import { useLeagueData } from '../context/LeagueDataContext';
import { computeTeamRecord } from '../domain/aggregation';
import type { TeamCategory } from '../types/domain';

export function TeamsPage() {
  const { loading, clubConfig, teams, ties, venuesById } = useLeagueData();
  const [category, setCategory] = useState<TeamCategory>('senioren');

  const enableYouth = clubConfig?.enableYouthCategory ?? false;
  const featuredTeamId = clubConfig?.featuredTeamId ?? 'bvm-7';
  const playerNameMode = clubConfig?.privacy.playerNameMode ?? 'full';

  const activeCategory: TeamCategory = enableYouth ? category : 'senioren';

  const filteredTeams = useMemo(() => {
    return teams
      .filter((t) => t.category === activeCategory)
      .sort((a, b) => {
        if (a.id === featuredTeamId) return -1;
        if (b.id === featuredTeamId) return 1;
        return a.number - b.number;
      });
  }, [teams, activeCategory, featuredTeamId]);

  if (loading) {
    return (
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="h-[240px] animate-pulse rounded-2xl bg-white dark:bg-[#111827]"
          />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl dark:text-white">
            Mannschaften
          </h1>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {clubConfig?.clubName ?? '1. BV Mülheim'} · Saison{' '}
            {clubConfig?.season ?? '2026/27'} · {filteredTeams.length} Teams
          </p>
        </div>

        {/* Hidden in Phase 1; appears automatically when enableYouthCategory: true */}
        {enableYouth && (
          <CategorySwitch value={category} onChange={setCategory} />
        )}
      </div>

      {filteredTeams.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-[#111827] dark:text-slate-400">
          Für diese Kategorie sind aktuell noch keine Mannschaften hinterlegt.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredTeams.map((team) => (
            <TeamOverviewCard
              key={team.id}
              team={team}
              record={computeTeamRecord(team.id, ties)}
              venue={venuesById.get(team.defaultVenueId)}
              isFeatured={team.id === featuredTeamId}
              playerNameMode={playerNameMode}
            />
          ))}
        </div>
      )}
    </div>
  );
}

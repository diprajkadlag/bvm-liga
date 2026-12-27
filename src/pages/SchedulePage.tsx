import { useMemo } from 'react';
import { useAutoAnimate } from '@formkit/auto-animate/react';
import { useSearchParams } from 'react-router-dom';
import { CalendarX2 } from 'lucide-react';
import {
  ScheduleFilters,
  type StatusFilter,
  type VenueFilter,
} from '../components/schedule/ScheduleFilters';
import { TieListCard } from '../components/schedule/TieListCard';
import { useLeagueData } from '../context/LeagueDataContext';
import { sortScheduleTies } from '../domain/scheduleSort';
import {
  formatGermanMonthYear,
  getBerlinMonthKey,
} from '../domain/timezone';
import type { Tie } from '../types/domain';

type ScheduleRow =
  | { kind: 'month'; key: string; label: string }
  | { kind: 'tie'; key: string; tie: Tie };

export function SchedulePage() {
  const {
    loading,
    clubConfig,
    currentSeason,
    isArchivedSeason,
    teams,
    teamsById,
    venuesById,
    ties,
  } = useLeagueData();
  const [searchParams, setSearchParams] = useSearchParams();
  const [listRef] = useAutoAnimate<HTMLDivElement>({
    duration: 200,
    easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
  });

  const selectedTeam = searchParams.get('team') || 'all';
  const selectedVenue = (searchParams.get('venue') || 'all') as VenueFilter;
  const selectedStatus = (searchParams.get('status') || 'all') as StatusFilter;

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    next.set(key, value);
    setSearchParams(next, { replace: true });
  };

  const visibleTeams = useMemo(() => {
    const allowYouth = clubConfig?.enableYouthCategory ?? false;
    return teams.filter((t) => allowYouth || t.category === 'senioren');
  }, [teams, clubConfig]);

  const filteredTies = useMemo(() => {
    const filtered = ties.filter((tie) => {
      if (
        !(clubConfig?.enableYouthCategory ?? false) &&
        tie.category !== 'senioren'
      ) {
        return false;
      }
      if (selectedTeam !== 'all' && tie.teamId !== selectedTeam) return false;
      if (selectedVenue === 'home' && !tie.isHome) return false;
      if (selectedVenue === 'away' && tie.isHome) return false;
      if (
        selectedStatus === 'upcoming' &&
        tie.status !== 'scheduled' &&
        tie.status !== 'live' &&
        tie.status !== 'postponed'
      ) {
        return false;
      }
      if (selectedStatus === 'completed' && tie.status !== 'completed') {
        return false;
      }
      return true;
    });
    return sortScheduleTies(filtered, selectedStatus);
  }, [ties, clubConfig, selectedTeam, selectedVenue, selectedStatus]);

  // Flat list of month headers + tie cards so @formkit/auto-animate animates seamlessly
  const rows = useMemo<ScheduleRow[]>(() => {
    const out: ScheduleRow[] = [];
    let lastMonth = '';
    for (const tie of filteredTies) {
      const monthKey = getBerlinMonthKey(tie.scheduledAt);
      if (monthKey !== lastMonth) {
        lastMonth = monthKey;
        out.push({
          kind: 'month',
          key: `month-${monthKey}`,
          label: formatGermanMonthYear(tie.scheduledAt),
        });
      }
      out.push({ kind: 'tie', key: tie.id, tie });
    }
    return out;
  }, [filteredTies]);

  if (loading) {
    return (
      <div className="space-y-4" aria-hidden="true">
        <div className="h-[112px] animate-pulse rounded-2xl bg-white dark:bg-[#111827]" />
        <div className="h-[88px] animate-pulse rounded-xl bg-white dark:bg-[#111827]" />
        <div className="h-[88px] animate-pulse rounded-xl bg-white dark:bg-[#111827]" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-black tracking-tight text-slate-950 sm:text-2xl dark:text-white">
          Spielplan
        </h1>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          {currentSeason.label}
          {isArchivedSeason ? ' (Archiv)' : ''} · {filteredTies.length}{' '}
          {filteredTies.length === 1 ? 'Begegnung' : 'Begegnungen'} angezeigt
        </p>
      </div>

      <ScheduleFilters
        teams={visibleTeams}
        selectedTeam={selectedTeam}
        selectedVenue={selectedVenue}
        selectedStatus={selectedStatus}
        onTeamChange={(val) => updateParam('team', val)}
        onVenueChange={(val) => updateParam('venue', val)}
        onStatusChange={(val) => updateParam('status', val)}
      />

      {rows.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white py-12 text-center dark:border-slate-700 dark:bg-[#111827]">
          <CalendarX2
            className="h-8 w-8 text-slate-300 dark:text-slate-600"
            aria-hidden="true"
          />
          <p className="mt-2 text-sm font-semibold text-slate-700 dark:text-slate-300">
            Keine Spiele für diese Filterauswahl
          </p>
          <button
            type="button"
            onClick={() => {
              const next = new URLSearchParams();
              next.set('team', 'all');
              next.set('venue', 'all');
              next.set('status', 'all');
              if (isArchivedSeason) next.set('season', currentSeason.id);
              setSearchParams(next, { replace: true });
            }}
            className="press-scale mt-3 rounded-lg bg-slate-950 px-3.5 py-2 text-xs font-semibold text-white dark:bg-white dark:text-slate-950"
          >
            Filter zurücksetzen
          </button>
        </div>
      ) : (
        <div ref={listRef} className="space-y-2.5">
          {rows.map((row) =>
            row.kind === 'month' ? (
              <h2
                key={row.key}
                className="px-1 pt-3 text-xs font-bold uppercase tracking-[0.12em] text-slate-500 first:pt-0 dark:text-slate-400"
              >
                {row.label}
              </h2>
            ) : (
              <TieListCard
                key={row.key}
                tie={row.tie}
                team={teamsById.get(row.tie.teamId)}
                venue={venuesById.get(row.tie.venueId)}
              />
            ),
          )}
        </div>
      )}
    </div>
  );
}

import { Star } from 'lucide-react';
import type { Team } from '../../types/domain';

export type VenueFilter = 'all' | 'home' | 'away';
export type StatusFilter = 'all' | 'upcoming' | 'completed';

interface ScheduleFiltersProps {
  teams: Team[];
  featuredTeamId?: string;
  selectedTeam: string;
  selectedVenue: VenueFilter;
  selectedStatus: StatusFilter;
  onTeamChange: (teamId: string) => void;
  onVenueChange: (venue: VenueFilter) => void;
  onStatusChange: (status: StatusFilter) => void;
}

export function ScheduleFilters({
  teams,
  featuredTeamId,
  selectedTeam,
  selectedVenue,
  selectedStatus,
  onTeamChange,
  onVenueChange,
  onStatusChange,
}: ScheduleFiltersProps) {
  const orderedTeams = [...teams].sort((a, b) => {
    if (a.id === featuredTeamId) return -1;
    if (b.id === featuredTeamId) return 1;
    return a.number - b.number;
  });

  const chipClass = (active: boolean) =>
    `inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
      active
        ? 'border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-950'
        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
    }`;

  const segmentedClass = (active: boolean) =>
    `min-h-[34px] rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
      active
        ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-white'
        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
    }`;

  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm sm:p-4 dark:border-slate-800 dark:bg-[#111827]">
      {/* Team Chips (scrollable on mobile) */}
      <div
        className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5"
        role="group"
        aria-label="Mannschaft filtern"
      >
        {orderedTeams.map((team) => {
          const isFeatured = team.id === featuredTeamId;
          return (
            <button
              key={team.id}
              type="button"
              onClick={() => onTeamChange(team.id)}
              className={chipClass(selectedTeam === team.id)}
            >
              {isFeatured && (
                <Star
                  className="h-3.5 w-3.5 fill-amber-400 text-amber-400"
                  aria-hidden="true"
                />
              )}
              <span>{isFeatured ? team.name : `M${team.number}`}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => onTeamChange('all')}
          className={chipClass(selectedTeam === 'all')}
        >
          Alle Teams
        </button>
      </div>

      {/* Venue & Status Filters */}
      <div className="flex flex-wrap items-center gap-3 pt-1">
        <div
          className="inline-flex rounded-lg bg-slate-100 p-1 dark:bg-slate-800"
          role="group"
          aria-label="Spielort filtern"
        >
          {(
            [
              ['all', 'Alle'],
              ['home', 'Heim'],
              ['away', 'Auswärts'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => onVenueChange(key)}
              className={segmentedClass(selectedVenue === key)}
            >
              {label}
            </button>
          ))}
        </div>

        <div
          className="inline-flex rounded-lg bg-slate-100 p-1 dark:bg-slate-800"
          role="group"
          aria-label="Status filtern"
        >
          {(
            [
              ['all', 'Alle'],
              ['upcoming', 'Anstehend'],
              ['completed', 'Beendet'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => onStatusChange(key)}
              className={segmentedClass(selectedStatus === key)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

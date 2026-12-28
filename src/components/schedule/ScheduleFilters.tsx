import { getTeamColor, type TeamColorMode } from '../../config/teamColors';
import {
  getTeamChipLabel,
  sortTeamsCanonical,
  type Team,
} from '../../types/domain';

export type VenueFilter = 'all' | 'home' | 'away';
export type StatusFilter = 'all' | 'upcoming' | 'completed';

interface ScheduleFiltersProps {
  teams: Team[];
  selectedTeam: string;
  selectedVenue: VenueFilter;
  selectedStatus: StatusFilter;
  colorMode?: TeamColorMode;
  onTeamChange: (teamId: string) => void;
  onVenueChange: (venue: VenueFilter) => void;
  onStatusChange: (status: StatusFilter) => void;
  onColorModeChange?: (mode: TeamColorMode) => void;
}

export function ScheduleFilters({
  teams,
  selectedTeam,
  selectedVenue,
  selectedStatus,
  colorMode = 'team',
  onTeamChange,
  onVenueChange,
  onStatusChange,
  onColorModeChange,
}: ScheduleFiltersProps) {
  const orderedTeams = sortTeamsCanonical(teams);

  const chipBase =
    'press-scale touch-manipulation inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition-colors';
  const inactiveChip =
    'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800';

  const segmentedClass = (active: boolean) =>
    `touch-manipulation min-h-[36px] rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
      active
        ? 'bg-white text-slate-950 shadow-2xs dark:bg-slate-950 dark:text-white'
        : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white'
    }`;

  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs sm:p-4 dark:border-slate-800 dark:bg-[#111827]">
      {/* Equal Club-Wide Team Chips with Unique Color Dots (Alle Teams, M1–M7) */}
      <div
        className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5"
        role="group"
        aria-label="Mannschaft filtern"
      >
        <button
          type="button"
          onClick={() => onTeamChange('all')}
          className={`${chipBase} ${
            selectedTeam === 'all'
              ? 'border-slate-950 bg-slate-950 text-white dark:border-white dark:bg-white dark:text-slate-950'
              : inactiveChip
          }`}
        >
          Alle Teams
        </button>
        {orderedTeams.map((team) => {
          const active = selectedTeam === team.id;
          const color = getTeamColor(team, undefined, undefined, colorMode);
          return (
            <button
              key={team.id}
              type="button"
              onClick={() => onTeamChange(team.id)}
              className={`${chipBase} ${
                active ? `${color.activeChipCls} shadow-2xs` : inactiveChip
              }`}
            >
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{
                  backgroundColor: active ? '#FFFFFF' : color.accentHex,
                }}
                aria-hidden="true"
              />
              <span>{getTeamChipLabel(team)}</span>
            </button>
          );
        })}
      </div>

      {/* Venue, Status & Color Mode Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pt-0.5">
        <div className="flex flex-wrap items-center gap-2.5">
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

        {onColorModeChange && (
          <div
            className="inline-flex rounded-lg bg-slate-100 p-1 dark:bg-slate-800"
            role="group"
            aria-label="Farbschema wählen"
          >
            {(
              [
                ['team', 'Teamfarben'],
                ['club', 'Vereinsrot'],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                aria-pressed={colorMode === mode}
                onClick={() => onColorModeChange(mode)}
                className={segmentedClass(colorMode === mode)}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

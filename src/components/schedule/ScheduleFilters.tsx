import {
  CheckCircle2,
  Clock,
  Home,
  Navigation,
  Palette,
} from 'lucide-react';
import type { TeamColorMode } from '../../config/teamColors';

export type VenueFilter = 'all' | 'home' | 'away';
export type StatusFilter = 'all' | 'upcoming' | 'completed';

interface ScheduleFiltersProps {
  selectedVenue: VenueFilter;
  selectedStatus: StatusFilter;
  colorMode?: TeamColorMode;
  onVenueChange: (venue: VenueFilter) => void;
  onStatusChange: (status: StatusFilter) => void;
  onColorModeChange?: (mode: TeamColorMode) => void;
}

export function ScheduleFilters({
  selectedVenue,
  selectedStatus,
  colorMode = 'team',
  onVenueChange,
  onStatusChange,
  onColorModeChange,
}: ScheduleFiltersProps) {
  const segmentedClass = (active: boolean) =>
    `touch-manipulation inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
      active
        ? 'bg-white text-slate-950 shadow-2xs dark:bg-slate-950 dark:text-white'
        : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white'
    }`;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-slate-200 bg-white p-3 shadow-xs sm:p-3.5 dark:border-slate-800 dark:bg-[#111827]">
      <div className="flex flex-wrap items-center gap-2">
        <div
          className="inline-flex max-w-full flex-wrap rounded-full bg-slate-100 p-1 dark:bg-slate-800"
          role="group"
          aria-label="Spielort filtern"
        >
          <button
            type="button"
            aria-pressed={selectedVenue === 'all'}
            onClick={() => onVenueChange('all')}
            className={segmentedClass(selectedVenue === 'all')}
          >
            <span>Alle</span>
          </button>
          <button
            type="button"
            aria-pressed={selectedVenue === 'home'}
            onClick={() => onVenueChange('home')}
            className={segmentedClass(selectedVenue === 'home')}
          >
            <Home className="h-3.5 w-3.5 shrink-0 max-[309px]:hidden" aria-hidden="true" />
            <span>Heim</span>
          </button>
          <button
            type="button"
            aria-pressed={selectedVenue === 'away'}
            onClick={() => onVenueChange('away')}
            className={segmentedClass(selectedVenue === 'away')}
          >
            <Navigation className="h-3.5 w-3.5 shrink-0 max-[309px]:hidden" aria-hidden="true" />
            <span>Auswärts</span>
          </button>
        </div>

        <div
          className="inline-flex max-w-full flex-wrap rounded-full bg-slate-100 p-1 dark:bg-slate-800"
          role="group"
          aria-label="Status filtern"
        >
          <button
            type="button"
            aria-pressed={selectedStatus === 'all'}
            onClick={() => onStatusChange('all')}
            className={segmentedClass(selectedStatus === 'all')}
          >
            <span>Alle</span>
          </button>
          <button
            type="button"
            aria-pressed={selectedStatus === 'upcoming'}
            onClick={() => onStatusChange('upcoming')}
            className={segmentedClass(selectedStatus === 'upcoming')}
          >
            <Clock className="h-3.5 w-3.5 shrink-0 max-[309px]:hidden" aria-hidden="true" />
            <span>Anstehend</span>
          </button>
          <button
            type="button"
            aria-pressed={selectedStatus === 'completed'}
            onClick={() => onStatusChange('completed')}
            className={segmentedClass(selectedStatus === 'completed')}
          >
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 max-[309px]:hidden" aria-hidden="true" />
            <span>Beendet</span>
          </button>
        </div>
      </div>

      {onColorModeChange && (
        <div
          className="inline-flex max-w-full flex-wrap rounded-full bg-slate-100 p-1 dark:bg-slate-800"
          role="group"
          aria-label="Farbschema wählen"
        >
          <button
            type="button"
            aria-pressed={colorMode === 'team'}
            onClick={() => onColorModeChange('team')}
            className={segmentedClass(colorMode === 'team')}
          >
            <Palette className="h-3.5 w-3.5 shrink-0 max-[309px]:hidden" aria-hidden="true" />
            <span>Teamfarben</span>
          </button>
          <button
            type="button"
            aria-pressed={colorMode === 'club'}
            onClick={() => onColorModeChange('club')}
            className={segmentedClass(colorMode === 'club')}
          >
            <span>Vereinsrot</span>
          </button>
        </div>
      )}
    </div>
  );
}

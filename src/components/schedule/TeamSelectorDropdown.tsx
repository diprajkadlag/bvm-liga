import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Users } from 'lucide-react';
import { getTeamColor, type TeamColorMode } from '../../config/teamColors';
import {
  getTeamChipLabel,
  sortTeamsCanonical,
  type CategoryFilter,
  type Team,
} from '../../types/domain';

interface TeamSelectorDropdownProps {
  teams: Team[];
  selectedCategory: CategoryFilter;
  selectedTeam: string;
  allowAll?: boolean;
  align?: 'left' | 'right';
  colorMode?: TeamColorMode;
  onChange: (teamId: string) => void;
}

export function TeamSelectorDropdown({
  teams,
  selectedCategory,
  selectedTeam,
  allowAll = true,
  align = 'left',
  colorMode = 'team',
  onChange,
}: TeamSelectorDropdownProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const orderedTeams = useMemo(() => sortTeamsCanonical(teams), [teams]);
  const seniorTeams = useMemo(
    () => orderedTeams.filter((t) => t.category === 'senioren'),
    [orderedTeams],
  );
  const youthTeams = useMemo(
    () => orderedTeams.filter((t) => t.category === 'jugend'),
    [orderedTeams],
  );

  const activeTeam =
    selectedTeam === 'all'
      ? undefined
      : orderedTeams.find((t) => t.id === selectedTeam);
  const activeColor = activeTeam
    ? getTeamColor(activeTeam, undefined, undefined, colorMode)
    : null;

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  const allOptionLabel =
    selectedCategory === 'senioren'
      ? 'Alle Senioren'
      : selectedCategory === 'jugend'
        ? 'Alle Jugend'
        : 'Alle Mannschaften';

  const handleSelect = (id: string) => {
    onChange(id);
    setOpen(false);
  };

  const renderTeamOption = (team: Team) => {
    const active = selectedTeam === team.id;
    const color = getTeamColor(team, undefined, undefined, colorMode);
    const badgeLabel = team.badgeCode || String(team.number);
    return (
      <button
        key={team.id}
        type="button"
        role="option"
        aria-selected={active}
        onClick={() => handleSelect(team.id)}
        className={`touch-manipulation flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors ${
          active
            ? 'bg-red-50/90 text-slate-950 dark:bg-red-950/40 dark:text-white'
            : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800/80'
        }`}
      >
        <span
          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[10px] font-black text-white shadow-2xs"
          style={{ backgroundColor: color.accentHex }}
          aria-hidden="true"
        >
          {badgeLabel}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs font-extrabold">
            {team.name}
          </span>
          <span className="block truncate text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
            {getTeamChipLabel(team)}
            {team.ageGroup ? ` · ${team.ageGroup}` : ''} · {team.division}
          </span>
        </span>
        {active && (
          <Check
            className="h-4 w-4 shrink-0 text-bvm-crimson dark:text-bvm-crimson-accent"
            aria-hidden="true"
          />
        )}
      </button>
    );
  };

  const showGrouped =
    selectedCategory === 'all' &&
    seniorTeams.length > 0 &&
    youthTeams.length > 0;

  return (
    <div ref={rootRef} className="relative inline-block max-w-full">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Mannschaft filtern"
        onClick={() => setOpen((prev) => !prev)}
        className={`press-scale touch-manipulation inline-flex min-h-[40px] max-w-full items-center gap-2 rounded-full border px-4 text-xs font-bold shadow-xs transition-colors ${
          activeTeam
            ? 'border-slate-900 bg-slate-950 text-white hover:bg-slate-800 dark:border-white dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200'
            : 'border-slate-200/90 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800'
        }`}
      >
        {activeTeam && activeColor ? (
          <>
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-white/40 dark:ring-slate-950/20"
              style={{ backgroundColor: activeColor.accentHex }}
              aria-hidden="true"
            />
            <span className="max-w-[180px] truncate sm:max-w-[240px]">
              {activeTeam.name}
            </span>
          </>
        ) : (
          <>
            <Users className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Mannschaften</span>
          </>
        )}
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Mannschaft auswählen"
          className={`absolute top-full z-40 mt-2 max-h-[52dvh] w-[min(320px,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl sm:max-h-[65dvh] dark:border-slate-700 dark:bg-[#111827] ${
            align === 'right' ? 'left-0 lg:left-auto lg:right-0' : 'left-0'
          }`}
        >
          {allowAll && (
            <>
              <button
                type="button"
                role="option"
                aria-selected={selectedTeam === 'all'}
                onClick={() => handleSelect('all')}
                className={`touch-manipulation flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition-colors ${
                  selectedTeam === 'all'
                    ? 'bg-red-50/90 text-slate-950 dark:bg-red-950/40 dark:text-white'
                    : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800/80'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-900 text-white dark:bg-slate-200 dark:text-slate-950">
                    <Users className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-extrabold">
                      {allOptionLabel}
                    </span>
                    <span className="block text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
                      {orderedTeams.length}{' '}
                      {orderedTeams.length === 1 ? 'Team' : 'Teams'}
                    </span>
                  </span>
                </span>
                {selectedTeam === 'all' && (
                  <Check
                    className="h-4 w-4 shrink-0 text-bvm-crimson dark:text-bvm-crimson-accent"
                    aria-hidden="true"
                  />
                )}
              </button>

              <div className="my-1.5 border-t border-slate-100 dark:border-slate-800" />
            </>
          )}

          {showGrouped ? (
            <div className="space-y-2">
              <div className="space-y-0.5">
                <div className="px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.12em] text-slate-400">
                  Senioren
                </div>
                {seniorTeams.map(renderTeamOption)}
              </div>
              <div className="space-y-0.5">
                <div className="px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.12em] text-slate-400">
                  Jugend &amp; Schüler
                </div>
                {youthTeams.map(renderTeamOption)}
              </div>
            </div>
          ) : (
            <div className="space-y-0.5">
              {orderedTeams.map(renderTeamOption)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

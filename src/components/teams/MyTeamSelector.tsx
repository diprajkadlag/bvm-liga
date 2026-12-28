import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Star, Users, X } from 'lucide-react';
import { getTeamColor } from '../../config/teamColors';
import { useLeagueData } from '../../context/LeagueDataContext';
import {
  getTeamChipLabel,
  sortTeamsCanonical,
  type Team,
} from '../../types/domain';

/**
 * Compact personalizer placed on the landing Teams page so visitors can save
 * their favourite team ("Meine Mannschaft") in localStorage and have it
 * automatically pre-selected and highlighted in Teams, Spielplan, and Live.
 */
export function MyTeamSelector() {
  const { teams, myTeamId, myTeam, setMyTeamId } = useLeagueData();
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
  const myTeamColor = myTeam ? getTeamColor(myTeam) : null;

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  const handleSelect = (teamId: string | null) => {
    setMyTeamId(teamId);
    setOpen(false);
  };

  const renderTeamOption = (team: Team) => {
    const active = myTeamId === team.id;
    const color = getTeamColor(team);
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
            ? 'bg-amber-50/90 text-slate-950 dark:bg-amber-950/40 dark:text-white'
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
            className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
            aria-hidden="true"
          />
        )}
      </button>
    );
  };

  return (
    <div
      ref={rootRef}
      className="relative flex w-full min-w-0 flex-wrap items-center gap-2"
    >
      <div className="flex max-w-full min-w-0 items-center gap-1.5">
        <button
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-label="Meine Mannschaft wählen"
          onClick={() => setOpen((prev) => !prev)}
          className={`press-scale touch-manipulation inline-flex min-h-[38px] min-w-0 flex-1 items-center gap-2 rounded-full border px-3.5 text-xs font-bold shadow-2xs transition-colors ${
            myTeam
              ? 'border-amber-300 bg-amber-50/90 text-slate-950 hover:bg-amber-100/80 dark:border-amber-700/80 dark:bg-amber-950/40 dark:text-amber-100 dark:hover:bg-amber-950/60'
              : 'border-slate-200/90 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
          }`}
        >
          <Star
            className={`h-3.5 w-3.5 shrink-0 ${
              myTeam
                ? 'fill-amber-500 text-amber-500'
                : 'text-amber-500'
            }`}
            aria-hidden="true"
          />
          {myTeam && myTeamColor ? (
            <>
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: myTeamColor.accentHex }}
                aria-hidden="true"
              />
              <span className="min-w-0 truncate">
                <span className="hidden font-semibold text-amber-800 sm:inline dark:text-amber-300">
                  Meine Mannschaft:{' '}
                </span>
                <span className="font-extrabold">{myTeam.name}</span>
              </span>
            </>
          ) : (
            <span className="truncate">Meine Mannschaft wählen</span>
          )}
          <ChevronDown
            className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-200 ${
              open ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        {myTeam && (
          <button
            type="button"
            aria-label="Meine Mannschaft zurücksetzen"
            title="Auswahl zurücksetzen"
            onClick={() => handleSelect(null)}
            className="press-scale touch-manipulation inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {!myTeam && (
        <span className="hidden text-[11px] font-medium text-slate-500 sm:inline dark:text-slate-400">
          Wird automatisch in Spielplan &amp; Live vorausgewählt
        </span>
      )}

      {open && (
        <div
          role="listbox"
          aria-label="Meine Mannschaft auswählen"
          className="absolute left-0 top-full z-40 mt-2 max-h-[55dvh] w-[min(320px,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl sm:max-h-[65dvh] dark:border-slate-700 dark:bg-[#111827]"
        >
          <button
            type="button"
            role="option"
            aria-selected={!myTeamId}
            onClick={() => handleSelect(null)}
            className={`touch-manipulation flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition-colors ${
              !myTeamId
                ? 'bg-slate-100 text-slate-950 dark:bg-slate-800 dark:text-white'
                : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800/80'
            }`}
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-900 text-white dark:bg-slate-200 dark:text-slate-950">
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-xs font-extrabold">
                  Alle Mannschaften (keine Auswahl)
                </span>
                <span className="block text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
                  Standardansicht ohne Vorauswahl
                </span>
              </span>
            </span>
            {!myTeamId && (
              <Check
                className="h-4 w-4 shrink-0 text-slate-700 dark:text-slate-200"
                aria-hidden="true"
              />
            )}
          </button>

          <div className="my-1.5 border-t border-slate-100 dark:border-slate-800" />

          <div className="space-y-2">
            {seniorTeams.length > 0 && (
              <div className="space-y-0.5">
                <div className="px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.12em] text-slate-400">
                  Senioren
                </div>
                {seniorTeams.map(renderTeamOption)}
              </div>
            )}
            {youthTeams.length > 0 && (
              <div className="space-y-0.5">
                <div className="px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.12em] text-slate-400">
                  Jugend &amp; Schüler
                </div>
                {youthTeams.map(renderTeamOption)}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

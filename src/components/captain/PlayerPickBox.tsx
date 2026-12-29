import { useState } from 'react';
import { Users } from 'lucide-react';

export interface PickablePlayer {
  /** Stands in front of the name: the place, the official number or the team. */
  label: string;
  name: string;
}

interface PlayerPickBoxProps {
  title: string;
  isOpponent?: boolean;
  players: PickablePlayer[];
  fromOtherTeams: PickablePlayer[];
  /** Players of lower teams. They show only after a tap. */
  substitutes?: PickablePlayer[];
  chosenNames: string[];
  onPick: (name: string) => void;
}

/** The player list of one team in the scorer: a tap puts a name into the game. */
export function PlayerPickBox({
  title,
  isOpponent = false,
  players,
  fromOtherTeams,
  substitutes = [],
  chosenNames,
  onPick,
}: PlayerPickBoxProps) {
  const [filter, setFilter] = useState('');
  const [showSubs, setShowSubs] = useState(false);

  if (players.length + fromOtherTeams.length + substitutes.length === 0) {
    return null;
  }

  const query = filter.trim().toLowerCase();
  const matching = (list: PickablePlayer[]) =>
    list.filter((p) => p.name.toLowerCase().includes(query));
  const shownHelpers = matching(fromOtherTeams);
  const shownSubs = matching(substitutes);

  const renderPlayers = (list: PickablePlayer[], sizeClass: string) => (
    <div className="flex flex-wrap gap-1.5">
      {list.map(({ label, name }) => {
        const chosen = chosenNames.includes(name);
        return (
          <button
            key={`${label} ${name}`}
            type="button"
            aria-pressed={chosen}
            onClick={() => onPick(name)}
            className={`touch-manipulation inline-flex items-center gap-1.5 rounded-full border py-1 font-semibold transition-colors ${sizeClass} ${
              !chosen
                ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                : isOpponent
                  ? 'border-slate-950 bg-slate-950 text-white dark:border-white dark:bg-white dark:text-slate-950'
                  : 'border-bvm-crimson bg-bvm-crimson text-white dark:border-bvm-crimson-dark dark:bg-bvm-crimson-dark'
            }`}
          >
            <span className="tabular-nums shrink-0 text-[10px] opacity-75">
              {label}
            </span>
            <span>{name}</span>
          </button>
        );
      })}
    </div>
  );

  const renderGroup = (heading: string, list: PickablePlayer[], sizeClass: string) => (
    <div className="space-y-1.5 border-t border-slate-200 pt-2.5 dark:border-slate-700">
      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
        {heading}
      </div>
      {renderPlayers(list, sizeClass)}
    </div>
  );

  return (
    <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/60">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          <Users className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {title}
        </div>
        {shownSubs.length > 0 && (
          <button
            type="button"
            onClick={() => setShowSubs((prev) => !prev)}
            className="text-[11px] font-bold text-bvm-crimson underline-offset-2 hover:underline dark:text-bvm-crimson-accent"
          >
            {showSubs ? 'Ersatz ausblenden' : `Ersatz (+${shownSubs.length})`}
          </button>
        )}
      </div>

      <input
        type="search"
        aria-label={
          isOpponent ? 'Spieler des Gegners suchen' : 'Spieler in Meldeliste suchen'
        }
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
        placeholder="Aus Meldeliste filtern…"
        className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-bvm-crimson focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
      />

      {renderPlayers(matching(players), 'min-h-[36px] px-3 text-xs')}
      {shownHelpers.length > 0 &&
        renderGroup(
          'Spieler aus anderen Mannschaften',
          shownHelpers,
          'min-h-[36px] px-3 text-xs',
        )}
      {showSubs &&
        shownSubs.length > 0 &&
        renderGroup(
          'Ersatz aus tieferen BVM-Teams',
          shownSubs,
          'min-h-[34px] px-2.5 text-[11px]',
        )}
    </div>
  );
}

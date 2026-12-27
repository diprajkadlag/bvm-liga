import { useMemo } from 'react';
import { Users } from 'lucide-react';
import { formatPlayerName } from '../../domain/privacy';
import type {
  PlayerNameMode,
  RankedRosterEntry,
  Team,
  TeamRoster,
  Tie,
} from '../../types/domain';
import { buildPlayerRecordMap } from '../../utils/playerStats';

interface RosterPanelProps {
  roster?: TeamRoster;
  team?: Team;
  ties: Tie[];
  playerNameMode: PlayerNameMode;
  onOpenStats: () => void;
}

export function RosterPanel({
  roster,
  team,
  ties,
  playerNameMode,
  onOpenStats,
}: RosterPanelProps) {
  const recordMap = useMemo(
    () => buildPlayerRecordMap(ties, team?.id ?? 'all'),
    [ties, team?.id],
  );

  const men = roster?.men ?? [];
  const women = roster?.women ?? [];

  if (men.length === 0 && women.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white py-12 text-center dark:border-slate-700 dark:bg-[#111827]">
        <Users
          className="h-7 w-7 text-slate-300 dark:text-slate-600"
          aria-hidden="true"
        />
        <p className="mt-2 text-sm font-semibold text-slate-700 dark:text-slate-300">
          Keine Meldeliste hinterlegt
        </p>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          {team?.name ?? 'Dieses Team'} führt die Meldeliste extern (z. B.
          Bundesliga-Portal).
        </p>
      </div>
    );
  }

  const renderGroup = (title: string, entries: RankedRosterEntry[]) => (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-[#111827]">
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3 sm:px-5 dark:border-slate-800 dark:bg-slate-900/70">
        <h3 className="text-sm font-black tracking-tight text-slate-950 dark:text-white">
          {title}
        </h3>
        <span className="tabular-nums rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-slate-600 ring-1 ring-slate-200/80 dark:bg-slate-950 dark:text-slate-300 dark:ring-slate-800">
          {entries.length}
        </span>
      </div>

      <ol className="divide-y divide-slate-100 dark:divide-slate-800">
        {entries.map((p) => {
          const fullName = `${p.firstName} ${p.lastName}`;
          const rec = recordMap.get(fullName);
          return (
            <li
              key={p.id}
              className="flex items-center justify-between gap-3 px-4 py-2.5 sm:px-5"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="tabular-nums flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] font-black text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  {p.rank}
                </span>
                <span className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {formatPlayerName(fullName, playerNameMode)}
                </span>
              </div>

              {rec ? (
                <button
                  type="button"
                  onClick={onOpenStats}
                  title="Zu Spieler-Bilanzen wechseln"
                  className="tabular-nums press-scale touch-manipulation shrink-0 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 ring-1 ring-emerald-200/80 transition-colors hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-900/70"
                >
                  {rec.wins}–{rec.losses}
                </button>
              ) : (
                <span className="tabular-nums shrink-0 text-[11px] font-medium text-slate-400">
                  0–0
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {renderGroup('Herren', men)}
      {renderGroup('Damen', women)}
    </div>
  );
}

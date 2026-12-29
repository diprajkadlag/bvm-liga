import { useMemo, useState } from 'react';
import { BarChart3 } from 'lucide-react';
import { formatPlayerName } from '../../domain/privacy';
import type { PlayerNameMode, Team, Tie } from '../../types/domain';
import {
  computePlayerStats,
  type PlayerStatCategory,
  type PlayerStatSort,
} from '../../utils/playerStats';

interface PlayerStatsPanelProps {
  ties: Tie[];
  teamId: string | 'all';
  teamsById: Map<string, Team>;
  playerNameMode: PlayerNameMode;
}

const CATEGORIES: { key: PlayerStatCategory; label: string }[] = [
  { key: 'overall', label: 'Gesamt' },
  { key: 'singles', label: 'Einzel' },
  { key: 'doubles', label: 'Doppel' },
  { key: 'mixed', label: 'Mixed' },
];

const SORT_OPTIONS: { key: PlayerStatSort; label: string }[] = [
  { key: 'winRate', label: 'Quote' },
  { key: 'wins', label: 'Siege' },
  { key: 'played', label: 'Spiele' },
];

function formatSigned(val: number): string {
  return val > 0 ? `+${val}` : String(val);
}

export function PlayerStatsPanel({
  ties,
  teamId,
  teamsById,
  playerNameMode,
}: PlayerStatsPanelProps) {
  const [category, setCategory] = useState<PlayerStatCategory>('overall');
  const [sortBy, setSortBy] = useState<PlayerStatSort>('winRate');

  const rows = useMemo(
    () => computePlayerStats(ties, { teamId, category, sortBy }),
    [ties, teamId, category, sortBy],
  );
  // The archive has no matches of team 1: there is nothing to wait for
  const hasMatches = teamId === 'all' || ties.some((t) => t.teamId === teamId);

  return (
    <div className="space-y-4">
      {/* Category & Sort Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-[#111827]">
        <div
          className="no-scrollbar flex items-center gap-1 overflow-x-auto"
          role="group"
          aria-label="Disziplin-Kategorie"
        >
          {CATEGORIES.map((c) => (
            <button
              key={c.key}
              type="button"
              aria-pressed={category === c.key}
              onClick={() => setCategory(c.key)}
              className={`press-scale touch-manipulation min-h-[34px] shrink-0 rounded-lg px-3 py-1 text-xs font-bold transition-colors ${
                category === c.key
                  ? 'bg-slate-950 text-white dark:bg-white dark:text-slate-950'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div
          className="flex items-center gap-1 text-[11px]"
          role="group"
          aria-label="Sortierung"
        >
          <span className="mr-1 font-semibold text-slate-400">Sort.:</span>
          {SORT_OPTIONS.map((s) => (
            <button
              key={s.key}
              type="button"
              aria-pressed={sortBy === s.key}
              onClick={() => setSortBy(s.key)}
              className={`touch-manipulation min-h-[30px] rounded-md border px-2 py-0.5 font-bold transition-colors ${
                sortBy === s.key
                  ? 'border-bvm-crimson bg-red-50 text-bvm-crimson dark:border-red-500 dark:bg-red-950/50 dark:text-bvm-crimson-accent'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white py-12 text-center dark:border-slate-700 dark:bg-[#111827]">
          <BarChart3
            className="h-7 w-7 text-slate-300 dark:text-slate-600"
            aria-hidden="true"
          />
          <p className="mt-2 text-sm font-semibold text-slate-700 dark:text-slate-300">
            {hasMatches
              ? 'Noch keine gewerteten Einsätze in dieser Auswahl'
              : 'Daten nicht verfügbar'}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {hasMatches
              ? 'Bilanzen werden automatisch aus abgeschlossenen Disziplinen berechnet.'
              : 'Für diese Mannschaft liegen hier keine Begegnungen vor.'}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:divide-slate-800 dark:border-slate-800 dark:bg-[#111827]">
          {rows.map((row) => (
            <div
              key={row.playerName}
              className="flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-sm font-black text-slate-950 dark:text-white">
                    {formatPlayerName(row.playerName, playerNameMode)}
                  </span>
                  {teamId === 'all' &&
                    row.teams.map((tid) => (
                      <span
                        key={tid}
                        className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                      >
                        {teamsById.get(tid)?.shortName ?? tid}
                      </span>
                    ))}
                  {row.walkoverCount > 0 && (
                    <span
                      className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 ring-1 ring-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-900/60"
                      title="Enthält kampflose Wertung(en) — Ballpunkte daraus werden fairerweise nicht verzerrt"
                    >
                      {row.walkoverCount}× k.l.
                    </span>
                  )}
                </div>

                {/* Mini Win-Rate Progress Bar */}
                <div className="mt-1.5 flex items-center gap-2">
                  <div className="h-1.5 w-28 overflow-hidden rounded-full bg-slate-100 sm:w-36 dark:bg-slate-800">
                    <div
                      className={`h-full rounded-full transition-all ${
                        row.winRate >= 60
                          ? 'bg-emerald-500'
                          : row.winRate >= 40
                            ? 'bg-amber-500'
                            : 'bg-rose-500'
                      }`}
                      style={{ width: `${Math.min(100, row.winRate)}%` }}
                    />
                  </div>
                  <span className="tabular-nums text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    {row.winRate.toFixed(1)}%
                  </span>
                </div>
              </div>

              <div className="grid shrink-0 grid-cols-4 gap-3 text-center text-[11px] sm:gap-5 sm:text-right">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Sp.
                  </div>
                  <div className="tabular-nums font-bold text-slate-900 dark:text-white">
                    {row.played}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    S–N
                  </div>
                  <div className="tabular-nums font-black text-slate-950 dark:text-white">
                    {row.wins}–{row.losses}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Sätze
                  </div>
                  <div
                    className={`tabular-nums font-bold ${
                      row.setDiff > 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : row.setDiff < 0
                          ? 'text-rose-700 dark:text-rose-400'
                          : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {formatSigned(row.setDiff)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Bälle
                  </div>
                  <div
                    className={`tabular-nums font-bold ${
                      row.pointDiff > 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : row.pointDiff < 0
                          ? 'text-rose-700 dark:text-rose-400'
                          : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {formatSigned(row.pointDiff)}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

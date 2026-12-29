import { motion } from 'motion/react';
import { Pencil } from 'lucide-react';
import { formatPlayerPair } from '../../domain/privacy';
import {
  evaluateDiscipline,
  getSetRules,
  getSetWinner,
} from '../../domain/scoring';
import {
  DISCIPLINE_META,
  getDisciplineOrderForTie,
  isBundesligaTie,
  type DisciplineCode,
  type DisciplineMatch,
  type PlayerNameMode,
} from '../../types/domain';
import { RollingNumber } from '../ui/RollingNumber';
import { DisciplineOutcomeBadge } from './OutcomeBadge';

interface ScorecardTableProps {
  disciplines: DisciplineMatch[];
  playerNameMode: PlayerNameMode;
  editable: boolean;
  isHomeBvm?: boolean;
  opponentSlotsFromGuest?: Set<DisciplineCode>;
  onEditDiscipline?: (code: DisciplineCode) => void;
}

export function ScorecardTable({
  disciplines,
  playerNameMode,
  editable,
  isHomeBvm = true,
  opponentSlotsFromGuest,
  onEditDiscipline,
}: ScorecardTableProps) {
  const { maxSets } = getSetRules(
    isBundesligaTie(disciplines) ? 'bl-7-11' : undefined,
  );
  // Five columns need less room each than three
  const setColumn = maxSets > 3 ? 'w-14 px-1' : 'w-20 px-2';
  const setIndexes = Array.from({ length: maxSets }, (_, idx) => idx);

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-[#111827]">
      <table className="w-full border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-400">
            <th className="w-20 px-4 py-3">Disz.</th>
            <th className="px-4 py-3">Heim</th>
            <th className="px-4 py-3">Gast</th>
            {setIndexes.map((idx) => (
              <th key={idx} className={`${setColumn} py-3 text-center`}>
                Satz {idx + 1}
              </th>
            ))}
            <th className="w-20 px-3 py-3 text-center">Pkt.</th>
            {editable && <th className="w-16 px-3 py-3 text-right">Edit</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {getDisciplineOrderForTie(disciplines).map((code, rowIdx) => {
            const meta = DISCIPLINE_META[code];
            const match = disciplines.find((d) => d.code === code) ?? {
              code,
              homePlayers: [],
              awayPlayers: [],
              sets: [],
              outcome: 'pending' as const,
            };
            const ev = evaluateDiscipline(match);

            const renderSetCell = (idx: number) => {
              if (
                match.outcome === 'home_walkover_win' ||
                match.outcome === 'away_walkover_win'
              ) {
                return ev.displaySets[idx] ?? '–';
              }
              if (match.outcome === 'double_walkover') {
                return '–';
              }
              const s = match.sets[idx];
              if (!s) return '–';
              const w = getSetWinner(s, match.format);
              return (
                <span
                  aria-label={`${s.home}:${s.away}`}
                  className="inline-flex items-center gap-0.5"
                >
                  <span
                    className={
                      w === 'home'
                        ? 'font-extrabold text-slate-950 dark:text-white'
                        : 'text-slate-500 dark:text-slate-400'
                    }
                  >
                    <RollingNumber value={s.home} />
                  </span>
                  <span className="text-slate-300 dark:text-slate-600">:</span>
                  <span
                    className={
                      w === 'away'
                        ? 'font-extrabold text-slate-950 dark:text-white'
                        : 'text-slate-500 dark:text-slate-400'
                    }
                  >
                    <RollingNumber value={s.away} />
                  </span>
                </span>
              );
            };

            const emptyText = ev.isDecided ? '–' : 'Offen';

            return (
              <motion.tr
                key={code}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.16,
                  delay: rowIdx * 0.018,
                  ease: [0.23, 1, 0.32, 1],
                }}
                onClick={
                  editable && onEditDiscipline
                    ? () => onEditDiscipline(code)
                    : undefined
                }
                className={`transition-colors ${
                  match.outcome === 'live'
                    ? 'bg-red-50/40 dark:bg-red-950/15'
                    : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                } ${editable ? 'cursor-pointer' : ''}`}
              >
                <td className="px-4 py-3.5 align-middle">
                  <div className="font-extrabold text-slate-950 dark:text-white">
                    {meta.shortLabel}
                  </div>
                  {match.court && (
                    <div className="text-[10px] font-medium text-slate-400">
                      Feld {match.court}
                    </div>
                  )}
                </td>

                <td
                  className={`px-4 py-3.5 align-middle ${
                    ev.winner === 'home'
                      ? 'font-bold text-slate-950 dark:text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span>{formatPlayerPair(match.homePlayers, playerNameMode, emptyText)}</span>
                    {!isHomeBvm && opponentSlotsFromGuest?.has(code) && (
                      <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800 ring-1 ring-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300">
                        Gegner
                      </span>
                    )}
                  </div>
                  {match.outcome !== 'pending' &&
                    match.outcome !== 'completed' && (
                      <div className="mt-1">
                        <DisciplineOutcomeBadge outcome={match.outcome} />
                      </div>
                    )}
                </td>

                <td
                  className={`px-4 py-3.5 align-middle ${
                    ev.winner === 'away'
                      ? 'font-bold text-slate-950 dark:text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span>{formatPlayerPair(match.awayPlayers, playerNameMode, emptyText)}</span>
                    {isHomeBvm && opponentSlotsFromGuest?.has(code) && (
                      <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800 ring-1 ring-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300">
                        Gegner
                      </span>
                    )}
                  </div>
                  {match.note && (
                    <div className="mt-0.5 text-[11px] font-normal text-slate-400">
                      {match.note}
                    </div>
                  )}
                </td>

                {setIndexes.map((idx) => (
                  <td
                    key={idx}
                    className={`${setColumn} py-3.5 text-center align-middle text-xs sm:text-sm`}
                  >
                    {renderSetCell(idx)}
                  </td>
                ))}

                <td className="px-3 py-3.5 text-center align-middle">
                  {ev.isDecided ? (
                    <span
                      className={`tabular-nums inline-flex min-w-[44px] justify-center rounded-md px-2 py-1 text-xs font-extrabold ${
                        ev.winner === 'home'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                          : ev.winner === 'away'
                            ? 'bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200'
                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                      }`}
                    >
                      {ev.matchPoints[0]}:{ev.matchPoints[1]}
                    </span>
                  ) : (
                    <span className="text-xs text-slate-300 dark:text-slate-600">
                      –
                    </span>
                  )}
                </td>

                {editable && (
                  <td className="px-3 py-3.5 text-right align-middle">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onEditDiscipline?.(code);
                      }}
                      aria-label={`${meta.shortLabel} bearbeiten`}
                      className="press-scale inline-flex h-9 items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Zählen</span>
                    </button>
                  </td>
                )}
              </motion.tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

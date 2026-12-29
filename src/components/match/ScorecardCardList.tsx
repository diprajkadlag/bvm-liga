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
  type DisciplineCode,
  type DisciplineMatch,
  type PlayerNameMode,
} from '../../types/domain';
import { RollingNumber } from '../ui/RollingNumber';
import { DisciplineOutcomeBadge } from './OutcomeBadge';

interface ScorecardCardListProps {
  disciplines: DisciplineMatch[];
  playerNameMode: PlayerNameMode;
  editable: boolean;
  isHomeBvm?: boolean;
  opponentSlotsFromGuest?: Set<DisciplineCode>;
  onEditDiscipline?: (code: DisciplineCode) => void;
}

export function ScorecardCardList({
  disciplines,
  playerNameMode,
  editable,
  isHomeBvm = true,
  opponentSlotsFromGuest,
  onEditDiscipline,
}: ScorecardCardListProps) {
  return (
    <div className="space-y-2.5">
      {getDisciplineOrderForTie(disciplines).map((code, cardIdx) => {
        const meta = DISCIPLINE_META[code];
        const match = disciplines.find((d) => d.code === code) ?? {
          code,
          homePlayers: [],
          awayPlayers: [],
          sets: [],
          outcome: 'pending' as const,
        };
        const ev = evaluateDiscipline(match);
        const emptyText = ev.isDecided ? '–' : 'Offen';
        const homeNames = formatPlayerPair(
          match.homePlayers,
          playerNameMode,
          emptyText,
        );
        const awayNames = formatPlayerPair(
          match.awayPlayers,
          playerNameMode,
          emptyText,
        );

        return (
          <motion.div
            key={code}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.16,
              delay: cardIdx * 0.018,
              ease: [0.23, 1, 0.32, 1],
            }}
            onClick={
              editable && onEditDiscipline
                ? () => onEditDiscipline(code)
                : undefined
            }
            role={editable ? 'button' : undefined}
            tabIndex={editable ? 0 : undefined}
            onKeyDown={
              editable && onEditDiscipline
                ? (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onEditDiscipline(code);
                    }
                  }
                : undefined
            }
            className={`rounded-2xl border bg-white p-4 shadow-xs transition-colors dark:bg-[#111827] ${
              match.outcome === 'live'
                ? 'border-red-300 dark:border-red-900/80'
                : 'border-slate-200 dark:border-slate-800'
            } ${editable ? 'press-scale touch-manipulation cursor-pointer' : ''}`}
          >
            {/* Card Header */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="rounded-md bg-slate-950 px-2.5 py-1 text-xs font-extrabold text-white dark:bg-slate-800">
                  {meta.shortLabel}
                </span>
                {match.court && (
                  <span className="text-[11px] font-medium text-slate-400">
                    Feld {match.court}
                  </span>
                )}
                {match.outcome !== 'pending' &&
                  match.outcome !== 'completed' && (
                    <DisciplineOutcomeBadge outcome={match.outcome} />
                  )}
              </div>

              <div className="flex items-center gap-2">
                {ev.isDecided && (
                  <span
                    className={`tabular-nums rounded-md px-2 py-0.5 text-xs font-extrabold ${
                      ev.winner === 'home'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                        : ev.winner === 'away'
                          ? 'bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                    }`}
                  >
                    {ev.matchPoints[0]}:{ev.matchPoints[1]}
                  </span>
                )}
                {editable && (
                  <span className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                    <Pencil className="h-3 w-3" aria-hidden="true" />
                    Zählen
                  </span>
                )}
              </div>
            </div>

            {/* Players */}
            <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
              <div className="min-w-0">
                <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  <span>Heim</span>
                  {!isHomeBvm && opponentSlotsFromGuest?.has(code) && (
                    <span className="rounded bg-emerald-50 px-1 py-0.5 text-[9px] font-bold normal-case text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                      Gegner
                    </span>
                  )}
                </div>
                <div
                  className={`mt-0.5 break-words leading-snug ${
                    ev.winner === 'home'
                      ? 'font-bold text-slate-950 dark:text-white'
                      : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {homeNames}
                </div>
              </div>
              <div className="min-w-0 text-right">
                <div className="flex items-center justify-end gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {isHomeBvm && opponentSlotsFromGuest?.has(code) && (
                    <span className="rounded bg-emerald-50 px-1 py-0.5 text-[9px] font-bold normal-case text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                      Gegner
                    </span>
                  )}
                  <span>Gast</span>
                </div>
                <div
                  className={`mt-0.5 break-words leading-snug ${
                    ev.winner === 'away'
                      ? 'font-bold text-slate-950 dark:text-white'
                      : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {awayNames}
                </div>
              </div>
            </div>

            {/* Set Pills */}
            {(ev.displaySets.length > 0 || match.note) && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                <div className="flex flex-wrap gap-1.5">
                  {match.outcome === 'home_walkover_win' ||
                  match.outcome === 'away_walkover_win' ? (
                    ev.displaySets.map((s, idx) => (
                      <span
                        key={idx}
                        className="tabular-nums rounded-md bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                      >
                        {s}
                      </span>
                    ))
                  ) : (
                    match.sets.slice(0, getSetRules(match.format).maxSets).map((s, idx) => {
                      const w = getSetWinner(s, match.format);
                      return (
                        <span
                          key={idx}
                          aria-label={`${s.home}:${s.away}`}
                          className="inline-flex items-center gap-0.5 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          <span
                            className={
                              w === 'home'
                                ? 'font-extrabold text-slate-950 dark:text-white'
                                : ''
                            }
                          >
                            <RollingNumber value={s.home} />
                          </span>
                          <span className="text-slate-400">:</span>
                          <span
                            className={
                              w === 'away'
                                ? 'font-extrabold text-slate-950 dark:text-white'
                                : ''
                            }
                          >
                            <RollingNumber value={s.away} />
                          </span>
                        </span>
                      );
                    })
                  )}
                </div>
                {match.note && (
                  <span className="text-[11px] text-slate-500 wrap-anywhere dark:text-slate-400">
                    {match.note}
                  </span>
                )}
              </div>
            )}
          </motion.div>
        );
      })}
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { AlertCircle, Check, Minus, Plus, Users, X } from 'lucide-react';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import {
  canIncrementScore,
  findDuplicatePlayers,
  getSetWinner,
  getWinnerFromSets,
  isThirdSetAllowed,
  validateDisciplineSets,
} from '../../domain/scoring';
import {
  DISCIPLINE_META,
  type DisciplineMatch,
  type DisciplineOutcome,
  type SetScore,
  type Team,
  type TeamRoster,
} from '../../types/domain';
import { RollingNumber } from '../ui/RollingNumber';

interface CourtScorerDrawerProps {
  discipline: DisciplineMatch;
  homeTeamName: string;
  awayTeamName: string;
  isHomeBvm: boolean;
  bvmTeam?: Team;
  allTeams?: Team[];
  rostersByTeamId?: Map<string, TeamRoster>;
  onSave: (next: DisciplineMatch) => Promise<void>;
  onClose: () => void;
}

type ScorerTab = 'live' | 'direct' | 'lineup';

const DRAWER_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 38,
  mass: 0.8,
};

function ensureThreeSetSlots(sets: SetScore[]): SetScore[] {
  return [
    sets[0] ? { ...sets[0] } : { home: 0, away: 0 },
    sets[1] ? { ...sets[1] } : { home: 0, away: 0 },
    sets[2] ? { ...sets[2] } : { home: 0, away: 0 },
  ];
}

function trimEmptyTrailingSets(sets: SetScore[]): SetScore[] {
  const copy = sets.map((s) => ({ home: s.home, away: s.away }));
  while (
    copy.length > 0 &&
    copy[copy.length - 1]!.home === 0 &&
    copy[copy.length - 1]!.away === 0
  ) {
    copy.pop();
  }
  return copy;
}

export function CourtScorerDrawer({
  discipline,
  homeTeamName,
  awayTeamName,
  isHomeBvm,
  bvmTeam,
  allTeams = [],
  rostersByTeamId,
  onSave,
  onClose,
}: CourtScorerDrawerProps) {
  const meta = DISCIPLINE_META[discipline.code];
  const [tab, setTab] = useState<ScorerTab>('live');
  const [rosterFilter, setRosterFilter] = useState('');
  const [showSubs, setShowSubs] = useState(false);
  const [draft, setDraft] = useState<DisciplineMatch>(() => ({
    ...discipline,
    homePlayers: Array.from(
      { length: meta.playerSlots },
      (_, i) => discipline.homePlayers[i] ?? '',
    ),
    awayPlayers: Array.from(
      { length: meta.playerSlots },
      (_, i) => discipline.awayPlayers[i] ?? '',
    ),
    sets: discipline.sets.map((s) => ({ ...s })),
  }));
  const draftRef = useRef<DisciplineMatch>(draft);
  const dialogRef = useRef<HTMLDivElement>(null);
  const lastSavedSignatureRef = useRef<string>(JSON.stringify(draft));
  const [rangeWarning, setRangeWarning] = useState<string | null>(null);
  const [remoteSyncNotice, setRemoteSyncNotice] = useState(false);
  const [activeSetIdx, setActiveSetIdx] = useState<number>(() => {
    if (discipline.sets.length === 0) return 0;
    const idx = discipline.sets.length - 1;
    if (
      idx < 2 &&
      discipline.sets[idx] &&
      getSetWinner(discipline.sets[idx]!) !== null &&
      getWinnerFromSets(discipline.sets) === null
    ) {
      return idx + 1;
    }
    return Math.min(idx, 2);
  });

  useDialogA11y(true, dialogRef, onClose);

  const paddedSets = ensureThreeSetSlots(draft.sets);
  const currentSet = paddedSets[activeSetIdx] ?? { home: 0, away: 0 };
  const thirdAllowed = isThirdSetAllowed(paddedSets.slice(0, 2));
  const currentSetWinner = getSetWinner(currentSet);
  const matchWinner = getWinnerFromSets(draft.sets);
  const validation = validateDisciplineSets(draft.sets, draft.outcome);

  const isSpecialWalkover =
    draft.outcome === 'home_walkover_win' ||
    draft.outcome === 'away_walkover_win' ||
    draft.outcome === 'double_walkover';

  const bvmPlayers = isHomeBvm ? draft.homePlayers : draft.awayPlayers;
  const dupWarningHome = findDuplicatePlayers(draft.homePlayers);
  const dupWarningAway = findDuplicatePlayers(draft.awayPlayers);

  useEffect(() => {
    const normalized: DisciplineMatch = {
      ...discipline,
      homePlayers: Array.from(
        { length: meta.playerSlots },
        (_, i) => discipline.homePlayers[i] ?? '',
      ),
      awayPlayers: Array.from(
        { length: meta.playerSlots },
        (_, i) => discipline.awayPlayers[i] ?? '',
      ),
      sets: discipline.sets.map((s) => ({ ...s })),
    };
    const sig = JSON.stringify(normalized);
    if (sig === lastSavedSignatureRef.current || sig === JSON.stringify(draftRef.current)) {
      return;
    }
    // Preserve un-persisted invalid draft edits while user is correcting a typo
    if (!validateDisciplineSets(draftRef.current.sets, draftRef.current.outcome).valid) {
      return;
    }
    lastSavedSignatureRef.current = sig;
    draftRef.current = normalized;
    setDraft(normalized);
    setRemoteSyncNotice(true);
    const timer = window.setTimeout(() => setRemoteSyncNotice(false), 3000);
    return () => window.clearTimeout(timer);
  }, [discipline, meta.playerSlots]);

  const persist = async (next: DisciplineMatch) => {
    draftRef.current = next;
    setDraft(next);
    const nextCheck = validateDisciplineSets(next.sets, next.outcome);
    if (!nextCheck.valid) {
      return;
    }
    lastSavedSignatureRef.current = JSON.stringify(next);
    await onSave(next);
  };

  const handleSetPointChange = async (
    setIndex: number,
    side: 'home' | 'away',
    nextVal: number,
  ) => {
    const latest = draftRef.current;
    if (!Number.isFinite(nextVal) || nextVal < 0 || nextVal > 30) {
      setRangeWarning('Punkte müssen zwischen 0 und 30 liegen.');
    } else {
      setRangeWarning(null);
    }
    const bounded = Math.max(0, Math.min(30, Math.trunc(nextVal || 0)));
    const nextSets = ensureThreeSetSlots(latest.sets);
    nextSets[setIndex] = {
      ...nextSets[setIndex]!,
      [side]: bounded,
    };
    // Clear Set 3 whenever Sets 1 & 2 do not allow a deciding 3rd set (2:0 or unfinished)
    if (!isThirdSetAllowed(nextSets.slice(0, 2))) {
      nextSets[2] = { home: 0, away: 0 };
      setActiveSetIdx((prev) => Math.min(prev, 1));
    }
    const trimmed = trimEmptyTrailingSets(nextSets);
    const derivedWinner = getWinnerFromSets(trimmed);
    const nextOutcome: DisciplineOutcome =
      latest.outcome === 'home_retired' || latest.outcome === 'away_retired'
        ? latest.outcome
        : derivedWinner !== null
          ? 'completed'
          : trimmed.length > 0
            ? 'live'
            : 'pending';

    await persist({
      ...latest,
      sets: trimmed,
      outcome: nextOutcome,
    });
  };

  const handleLiveStep = async (side: 'home' | 'away', delta: 1 | -1) => {
    const latest = draftRef.current;
    const latestSpecialWalkover =
      latest.outcome === 'home_walkover_win' ||
      latest.outcome === 'away_walkover_win' ||
      latest.outcome === 'double_walkover';
    if (latestSpecialWalkover) return;
    const latestSet = ensureThreeSetSlots(latest.sets)[activeSetIdx] ?? {
      home: 0,
      away: 0,
    };
    if (delta === 1 && !canIncrementScore(latestSet, side)) return;
    if (delta === -1 && latestSet[side] <= 0) return;
    await handleSetPointChange(activeSetIdx, side, latestSet[side] + delta);
  };

  const handleOutcomeSelect = async (nextOutcome: DisciplineOutcome) => {
    const latest = draftRef.current;
    if (nextOutcome === 'pending') {
      await persist({
        ...latest,
        sets: [],
        outcome: 'pending',
        note: undefined,
      });
      setActiveSetIdx(0);
      return;
    }
    if (
      nextOutcome === 'home_walkover_win' ||
      nextOutcome === 'away_walkover_win' ||
      nextOutcome === 'double_walkover'
    ) {
      await persist({
        ...latest,
        sets: [],
        outcome: nextOutcome,
      });
      return;
    }
    await persist({
      ...latest,
      outcome: nextOutcome,
    });
  };

  const handlePlayerInput = async (
    side: 'home' | 'away',
    slotIdx: number,
    value: string,
  ) => {
    const latest = draftRef.current;
    const key = side === 'home' ? 'homePlayers' : 'awayPlayers';
    const nextPlayers = [...latest[key]];
    nextPlayers[slotIdx] = value;
    await persist({ ...latest, [key]: nextPlayers });
  };

  const handleRosterQuickPick = async (playerFullName: string) => {
    const latest = draftRef.current;
    const key = isHomeBvm ? 'homePlayers' : 'awayPlayers';
    const nextPlayers = [...latest[key]];
    const existingIdx = nextPlayers.indexOf(playerFullName);
    if (existingIdx !== -1) {
      nextPlayers[existingIdx] = '';
    } else {
      const emptyIdx = nextPlayers.findIndex((p) => !p.trim());
      if (emptyIdx !== -1) {
        nextPlayers[emptyIdx] = playerFullName;
      } else {
        nextPlayers[nextPlayers.length - 1] = playerFullName;
      }
    }
    await persist({ ...latest, [key]: nextPlayers });
  };

  const handleCourtChange = async (courtRaw: string) => {
    const latest = draftRef.current;
    const num = courtRaw ? Number(courtRaw) : undefined;
    await persist({
      ...latest,
      court: num && num >= 1 && num <= 16 ? num : undefined,
    });
  };

  const rosterQuery = rosterFilter.trim().toLowerCase();
  const teamRoster = bvmTeam ? rostersByTeamId?.get(bvmTeam.id) : undefined;
  const primaryPool = teamRoster
    ? [...teamRoster.men, ...teamRoster.women]
    : (bvmTeam?.roster ?? []).map((p, idx) => ({
        id: p.id,
        rank: p.rank ?? idx + 1,
        firstName: p.firstName,
        lastName: p.lastName,
        gender: p.gender,
      }));

  const filteredRoster = primaryPool
    .filter((p) =>
      meta.allowedGenders.includes(p.gender.toLowerCase() as 'm' | 'w'),
    )
    .filter((p) => {
      if (!rosterQuery) return true;
      return `${p.firstName} ${p.lastName}`.toLowerCase().includes(rosterQuery);
    });

  const lowerTeamSubs = bvmTeam
    ? allTeams
        .filter(
          (t) => t.category === bvmTeam.category && t.number > bvmTeam.number,
        )
        .sort((a, b) => a.number - b.number)
        .flatMap((t) => {
          const r = rostersByTeamId?.get(t.id);
          const list = r
            ? [...r.men, ...r.women]
            : t.roster.map((p, idx) => ({
                id: p.id,
                rank: p.rank ?? idx + 1,
                firstName: p.firstName,
                lastName: p.lastName,
                gender: p.gender,
              }));
          return list
            .filter((p) =>
              meta.allowedGenders.includes(p.gender.toLowerCase() as 'm' | 'w'),
            )
            .filter((p) => {
              if (!rosterQuery) return true;
              return `${p.firstName} ${p.lastName}`
                .toLowerCase()
                .includes(rosterQuery);
            })
            .map((p) => ({
              ...p,
              teamShort: t.shortName,
            }));
        })
    : [];

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16, ease: 'easeOut' }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="court-scorer-title"
      onClick={onClose}
    >
      <motion.div
        ref={dialogRef}
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={DRAWER_SPRING}
        className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl sm:rounded-2xl dark:border-slate-800 dark:bg-[#111827]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header with subtle mobile grab handle */}
        <div className="bg-slate-950 px-4 pb-3 pt-2 text-white">
          <div
            className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-slate-700 sm:hidden"
            aria-hidden="true"
          />
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="rounded-lg bg-bvm-crimson px-2.5 py-1 text-xs font-extrabold dark:bg-bvm-crimson-dark">
                {meta.shortLabel}
              </span>
              <div>
                <h2 id="court-scorer-title" className="text-sm font-bold">
                  {meta.fullLabel}
                </h2>
                <div className="flex items-center gap-2 text-[11px] text-slate-300">
                  <label htmlFor="court-select">Feld:</label>
                  <select
                    id="court-select"
                    value={draft.court ?? ''}
                    onChange={(e) => void handleCourtChange(e.target.value)}
                    className="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] font-semibold text-white"
                  >
                    <option value="">–</option>
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                      <option key={n} value={n}>
                        Feld {n}
                      </option>
                    ))}
                  </select>
                  {remoteSyncNotice && (
                    <span
                      role="status"
                      className="rounded-full bg-sky-500/20 px-2 py-0.5 text-[10px] font-bold text-sky-200"
                    >
                      Von anderem Gerät aktualisiert
                    </span>
                  )}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Schließen"
              className="touch-manipulation inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Mode Tabs */}
        <div className="grid grid-cols-3 border-b border-slate-200 bg-slate-50 p-1 text-xs font-bold dark:border-slate-800 dark:bg-slate-900/70">
          {(
            [
              ['live', 'Live-Zähler'],
              ['direct', 'Direkteingabe'],
              ['lineup', 'Aufstellung'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`touch-manipulation min-h-[44px] rounded-lg transition-colors ${
                tab === key
                  ? 'bg-white text-slate-950 shadow-2xs dark:bg-slate-800 dark:text-white'
                  : 'text-slate-500 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4">
          {tab === 'live' && (
            <div className="space-y-4">
              {/* Set Selector Pills */}
              <div className="grid grid-cols-3 gap-2">
                {[0, 1, 2].map((idx) => {
                  const locked = idx === 2 && !thirdAllowed;
                  const s = paddedSets[idx]!;
                  const w = getSetWinner(s);
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={locked || isSpecialWalkover}
                      onClick={() => setActiveSetIdx(idx)}
                      className={`touch-manipulation min-h-[54px] rounded-xl border px-2 py-2 text-center transition-colors ${
                        activeSetIdx === idx
                          ? 'border-red-500 bg-red-50 text-red-900 dark:border-red-500 dark:bg-red-950/50 dark:text-red-200'
                          : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                      } disabled:cursor-not-allowed disabled:opacity-40`}
                    >
                      <div className="text-[10px] font-bold uppercase tracking-wider">
                        Satz {idx + 1}
                      </div>
                      <div className="tabular-nums mt-0.5 text-sm font-extrabold">
                        {s.home}:{s.away}
                        {w ? ' ✓' : ''}
                      </div>
                    </button>
                  );
                })}
              </div>

              {isSpecialWalkover ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-center text-xs font-medium text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
                  Sonderwertung aktiv ({draft.outcome}). Unten auf „Zurücksetzen
                  (Offen)“ wechseln, um Sätze zu zählen.
                </div>
              ) : (
                <>
                  {/* Giant One-Handed +1 / -1 Rally Buttons with RollingNumber */}
                  <div className="grid grid-cols-2 gap-3">
                    {(['home', 'away'] as const).map((side) => {
                      const isHome = side === 'home';
                      const label = isHome ? homeTeamName : awayTeamName;
                      const players = (
                        isHome ? draft.homePlayers : draft.awayPlayers
                      )
                        .filter(Boolean)
                        .join(' / ');
                      const score = currentSet[side];
                      const canAdd = canIncrementScore(currentSet, side);
                      const isSetWinSide = currentSetWinner === side;

                      return (
                        <div
                          key={side}
                          className={`rounded-2xl border p-3 text-center ${
                            isSetWinSide
                              ? 'border-emerald-400 bg-emerald-50/70 dark:border-emerald-700 dark:bg-emerald-950/30'
                              : 'border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900/50'
                          }`}
                        >
                          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            {isHome ? 'Heim' : 'Gast'}
                          </div>
                          <div className="truncate text-xs font-bold text-slate-700 dark:text-slate-200">
                            {label}
                          </div>
                          <div className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                            {players || 'Aufstellung offen'}
                          </div>

                          <div
                            className="my-3 text-5xl font-black text-slate-950 dark:text-white"
                            aria-label={`${isHome ? 'Heim' : 'Gast'} Punkte`}
                          >
                            <RollingNumber value={score} />
                          </div>

                          <button
                            type="button"
                            disabled={!canAdd}
                            aria-label={`${isHome ? 'Heim' : 'Gast'} +1`}
                            onClick={() => void handleLiveStep(side, 1)}
                            className="press-scale touch-manipulation flex min-h-[84px] w-full items-center justify-center gap-1.5 rounded-xl bg-slate-950 text-lg font-black text-white shadow-xs transition-colors hover:bg-slate-800 disabled:opacity-35 dark:bg-bvm-crimson-dark dark:hover:bg-red-800"
                          >
                            <Plus className="h-6 w-6 shrink-0" aria-hidden="true" />
                            <span>1 Punkt</span>
                          </button>

                          <button
                            type="button"
                            disabled={score <= 0}
                            aria-label={`${isHome ? 'Heim' : 'Gast'} -1`}
                            onClick={() => void handleLiveStep(side, -1)}
                            className="press-scale touch-manipulation mt-2 flex min-h-[52px] w-full items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-35 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                          >
                            <Minus className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span>1 Korrektur</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {/* Next Set Helper Banner */}
                  {currentSetWinner && !matchWinner && activeSetIdx < 2 && (
                    <button
                      type="button"
                      onClick={() => setActiveSetIdx(activeSetIdx + 1)}
                      className="press-scale touch-manipulation flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      <Check className="h-4 w-4" aria-hidden="true" />
                      <span>
                        Satz {activeSetIdx + 1} beendet ({currentSet.home}:
                        {currentSet.away}) · Weiter zu Satz {activeSetIdx + 2}
                      </span>
                    </button>
                  )}

                  {matchWinner && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-center text-xs font-bold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                      Spiel entschieden für{' '}
                      {matchWinner === 'home' ? homeTeamName : awayTeamName}!
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {tab === 'direct' && (
            <div className="space-y-3">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Alle Satzergebnisse direkt eingeben (Standard 21 Punkte, min. 2
                Punkte Vorsprung, maximal 30:29 / 30:28).
              </p>
              {rangeWarning && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200"
                >
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{rangeWarning}</span>
                </div>
              )}

              {[0, 1, 2].map((idx) => {
                const locked = idx === 2 && !thirdAllowed;
                const s = paddedSets[idx]!;
                return (
                  <div
                    key={idx}
                    className={`flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/60 ${
                      locked ? 'opacity-45' : ''
                    }`}
                  >
                    <span className="w-16 text-xs font-bold text-slate-700 dark:text-slate-300">
                      Satz {idx + 1}
                    </span>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        max={30}
                        inputMode="numeric"
                        disabled={locked || isSpecialWalkover}
                        aria-label={`Satz ${idx + 1} Heim`}
                        value={s.home}
                        onChange={(e) =>
                          void handleSetPointChange(
                            idx,
                            'home',
                            Number(e.target.value),
                          )
                        }
                        className="tabular-nums h-12 w-16 rounded-lg border border-slate-300 bg-white text-center text-lg font-extrabold text-slate-950 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                      <span className="font-bold text-slate-400">:</span>
                      <input
                        type="number"
                        min={0}
                        max={30}
                        inputMode="numeric"
                        disabled={locked || isSpecialWalkover}
                        aria-label={`Satz ${idx + 1} Gast`}
                        value={s.away}
                        onChange={(e) =>
                          void handleSetPointChange(
                            idx,
                            'away',
                            Number(e.target.value),
                          )
                        }
                        className="tabular-nums h-12 w-16 rounded-lg border border-slate-300 bg-white text-center text-lg font-extrabold text-slate-950 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'lineup' && (
            <div className="space-y-4">
              {/* Home Player Inputs */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Heim · {homeTeamName}
                </div>
                {draft.homePlayers.map((val, idx) => (
                  <input
                    key={`h-${idx}`}
                    type="text"
                    aria-label={`Heim Spieler ${idx + 1}`}
                    value={val}
                    onChange={(e) =>
                      void handlePlayerInput('home', idx, e.target.value)
                    }
                    placeholder={`Spieler/in ${idx + 1}`}
                    className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-950 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                ))}
                {dupWarningHome.length > 0 && (
                  <p className="text-xs font-medium text-amber-600 dark:text-amber-400">
                    Hinweis: Doppelter Eintrag ({dupWarningHome.join(', ')}).
                  </p>
                )}
              </div>

              {/* Away Player Inputs */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Gast · {awayTeamName}
                </div>
                {draft.awayPlayers.map((val, idx) => (
                  <input
                    key={`a-${idx}`}
                    type="text"
                    aria-label={`Gast Spieler ${idx + 1}`}
                    value={val}
                    onChange={(e) =>
                      void handlePlayerInput('away', idx, e.target.value)
                    }
                    placeholder={`Spieler/in ${idx + 1}`}
                    className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-950 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                ))}
                {dupWarningAway.length > 0 && (
                  <p className="text-xs font-medium text-amber-600 dark:text-amber-400">
                    Hinweis: Doppelter Eintrag ({dupWarningAway.join(', ')}).
                  </p>
                )}
              </div>

              {/* Quick-Pick BVM Meldeliste + Substitutes from lower BVM teams */}
              {(filteredRoster.length > 0 || lowerTeamSubs.length > 0 || rosterFilter) && (
                <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/60">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <Users className="h-3.5 w-3.5" aria-hidden="true" />
                      Meldeliste {bvmTeam?.shortName}
                    </div>
                    {lowerTeamSubs.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowSubs((prev) => !prev)}
                        className="text-[11px] font-bold text-bvm-crimson underline-offset-2 hover:underline dark:text-bvm-crimson-accent"
                      >
                        {showSubs ? 'Ersatz ausblenden' : `Ersatz (+${lowerTeamSubs.length})`}
                      </button>
                    )}
                  </div>

                  <input
                    type="search"
                    aria-label="Spieler in Meldeliste suchen"
                    value={rosterFilter}
                    onChange={(e) => setRosterFilter(e.target.value)}
                    placeholder="Aus Meldeliste filtern…"
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-bvm-crimson focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />

                  <div className="flex flex-wrap gap-1.5">
                    {filteredRoster.map((p) => {
                      const fullName = `${p.firstName} ${p.lastName}`;
                      const selected = bvmPlayers.includes(fullName);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => void handleRosterQuickPick(fullName)}
                          className={`touch-manipulation inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                            selected
                              ? 'border-bvm-crimson bg-bvm-crimson text-white dark:border-bvm-crimson-dark dark:bg-bvm-crimson-dark'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                          }`}
                        >
                          <span className="tabular-nums text-[10px] opacity-75">
                            #{p.rank}
                          </span>
                          <span>{fullName}</span>
                        </button>
                      );
                    })}
                  </div>

                  {showSubs && lowerTeamSubs.length > 0 && (
                    <div className="space-y-1.5 border-t border-slate-200 pt-2.5 dark:border-slate-700">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Ersatz aus tieferen BVM-Teams
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {lowerTeamSubs.map((p) => {
                          const fullName = `${p.firstName} ${p.lastName}`;
                          const selected = bvmPlayers.includes(fullName);
                          return (
                            <button
                              key={`${p.teamShort}-${p.id}`}
                              type="button"
                              onClick={() => void handleRosterQuickPick(fullName)}
                              className={`touch-manipulation inline-flex min-h-[34px] items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                                selected
                                  ? 'border-bvm-crimson bg-bvm-crimson text-white dark:border-bvm-crimson-dark dark:bg-bvm-crimson-dark'
                                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                              }`}
                            >
                              <span className="text-[10px] opacity-70">
                                {p.teamShort}
                              </span>
                              <span>{fullName}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Validation Errors */}
          {!validation.valid && (
            <div className="mt-4 space-y-1 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/50 dark:text-rose-300">
              {validation.errors.map((err, i) => (
                <div key={i} className="flex items-start gap-1.5">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{err}</span>
                </div>
              ))}
            </div>
          )}

          {/* Special Outcome & Note */}
          <div className="mt-5 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 dark:border-slate-800">
            <div>
              <label
                htmlFor="discipline-outcome-select"
                className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
              >
                Sonderwertung / Status
              </label>
              <select
                id="discipline-outcome-select"
                value={draft.outcome}
                onChange={(e) =>
                  void handleOutcomeSelect(e.target.value as DisciplineOutcome)
                }
                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="live">Live / In Arbeit</option>
                <option value="completed">Regulär beendet</option>
                <option value="home_walkover_win">
                  Heim kampflos (21:0, 21:0)
                </option>
                <option value="away_walkover_win">
                  Gast kampflos (0:21, 0:21)
                </option>
                <option value="double_walkover">
                  Beidseitig kampflos (0:0)
                </option>
                <option value="home_retired">Aufgabe Heim (Gast siegt)</option>
                <option value="away_retired">Aufgabe Gast (Heim siegt)</option>
                <option value="pending">Zurücksetzen (Offen)</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="discipline-note-input"
                className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
              >
                Notiz (optional)
              </label>
              <input
                id="discipline-note-input"
                type="text"
                value={draft.note ?? ''}
                onChange={(e) =>
                  void persist({
                    ...draftRef.current,
                    note: e.target.value || undefined,
                  })
                }
                placeholder="z. B. Aufgabe bei 11:14"
                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
        </div>

        {/* Sticky Footer with iOS/Android safe-area inset */}
        <div className="bottom-nav-safe relative z-10 flex shrink-0 items-center justify-between border-t border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/70">
          <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
            Auto-Save aktiv
          </span>
          <button
            type="button"
            onClick={onClose}
            className="press-scale touch-manipulation min-h-[48px] rounded-xl bg-slate-950 px-6 py-2 text-sm font-black text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950"
          >
            Fertig
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

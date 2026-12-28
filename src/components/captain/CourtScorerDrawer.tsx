import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { AlertCircle, Check, Minus, Plus, Users, X } from 'lucide-react';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import { MAX_NOTE_LENGTH } from '../../domain/schemas';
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
import { lowerTeamsOf } from '../../utils/lineupRules';
import { RollingNumber } from '../ui/RollingNumber';

interface CourtScorerDrawerProps {
  discipline: DisciplineMatch;
  homeTeamName: string;
  awayTeamName: string;
  isHomeBvm: boolean;
  bvmTeam?: Team;
  allTeams?: Team[];
  rostersByTeamId?: Map<string, TeamRoster>;
  /** The final result comes from turnier.de. The scorer asks once before it changes it. */
  isOfficialResult?: boolean;
  /** Gives back a short text when the entry was not saved or not sent. */
  onSave: (next: DisciplineMatch) => Promise<string | void>;
  onClose: () => void;
}

type ScorerTab = 'live' | 'direct' | 'lineup';

const DRAWER_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 38,
  mass: 0.8,
};

/** From this length on the captain sees how many characters are left. */
const NOTE_HINT_FROM = 250;

const WALKOVER_LABEL: Partial<Record<DisciplineOutcome, string>> = {
  home_walkover_win: 'kampflos für Heim',
  away_walkover_win: 'kampflos für Gast',
  double_walkover: 'beidseitig kampflos',
};

function withAllPlayerSlots(
  discipline: DisciplineMatch,
  playerSlots: number,
): DisciplineMatch {
  const fill = (players: string[]) =>
    Array.from({ length: playerSlots }, (_, i) => players[i] ?? '');
  return {
    ...discipline,
    homePlayers: fill(discipline.homePlayers),
    awayPlayers: fill(discipline.awayPlayers),
    sets: discipline.sets.map((s) => ({ ...s })),
  };
}

/**
 * All that a captain can enter, as one text. The time of the save is not part of
 * it: the app adds it after each save.
 */
function toEntryText(discipline: DisciplineMatch): string {
  return JSON.stringify([
    discipline.court ?? null,
    discipline.homePlayers.map((name) => name.trim()),
    discipline.awayPlayers.map((name) => name.trim()),
    discipline.sets.map((s) => [s.home, s.away]),
    discipline.outcome,
    discipline.note ?? '',
  ]);
}

function hasValidSets(discipline: DisciplineMatch): boolean {
  return validateDisciplineSets(discipline.sets, discipline.outcome).valid;
}

/** A result with a typing error stays on the screen, but the app does not save it. */
function isUnsaved(draft: DisciplineMatch, lastKnownEntry?: string): boolean {
  return !hasValidSets(draft) && toEntryText(draft) !== lastKnownEntry;
}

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
  isOfficialResult = false,
  onSave,
  onClose,
}: CourtScorerDrawerProps) {
  const meta = DISCIPLINE_META[discipline.code];
  const [tab, setTab] = useState<ScorerTab>('live');
  const [rosterFilter, setRosterFilter] = useState('');
  const [showSubs, setShowSubs] = useState(false);
  const [draft, setDraft] = useState<DisciplineMatch>(() =>
    withAllPlayerSlots(discipline, meta.playerSlots),
  );
  const draftRef = useRef<DisciplineMatch>(draft);
  const dialogRef = useRef<HTMLDivElement>(null);
  // The last state from the app, and after it the own saves that still have no answer
  const knownEntriesRef = useRef<string[]>([toEntryText(draft)]);
  const [openSaves, setOpenSaves] = useState(0);
  const [saveProblem, setSaveProblem] = useState<string | void>();
  // Set 3 comes back when sets 1 and 2 were only for a moment 2:0
  const removedThirdSetRef = useRef<SetScore | null>(null);
  const mayChangeRef = useRef(!isOfficialResult);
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

  const requestClose = () => {
    if (
      isUnsaved(draftRef.current, knownEntriesRef.current.at(-1)) &&
      !window.confirm(
        'Das Satzergebnis ist nicht gültig und deshalb nicht gespeichert. Trotzdem schließen?',
      )
    ) {
      return;
    }
    onClose();
  };

  useDialogA11y(true, dialogRef, requestClose);

  const paddedSets = ensureThreeSetSlots(draft.sets);
  const currentSet = paddedSets[activeSetIdx] ?? { home: 0, away: 0 };
  const thirdAllowed = isThirdSetAllowed(paddedSets.slice(0, 2));
  const currentSetWinner = getSetWinner(currentSet);
  const matchWinner = getWinnerFromSets(draft.sets);
  const validation = validateDisciplineSets(draft.sets, draft.outcome);
  const problem = validation.valid ? saveProblem : 'Noch nicht gespeichert';

  const noteLength = draft.note?.length ?? 0;
  const noteHint =
    noteLength >= MAX_NOTE_LENGTH
      ? `Höchstens ${MAX_NOTE_LENGTH} Zeichen.`
      : noteLength >= NOTE_HINT_FROM
        ? `Noch ${MAX_NOTE_LENGTH - noteLength} Zeichen möglich.`
        : null;

  // For a screen reader: the big numbers of the counter are not read out
  const spokenScore =
    tab === 'live' &&
    [
      `Satz ${activeSetIdx + 1}: ${currentSet.home} zu ${currentSet.away}.`,
      currentSetWinner && `Satz ${activeSetIdx + 1} ist zu Ende.`,
      matchWinner &&
        `Sieg für ${matchWinner === 'home' ? homeTeamName : awayTeamName}.`,
    ]
      .filter(Boolean)
      .join(' ');

  const isSpecialWalkover =
    draft.outcome === 'home_walkover_win' ||
    draft.outcome === 'away_walkover_win' ||
    draft.outcome === 'double_walkover';

  const bvmPlayers = isHomeBvm ? draft.homePlayers : draft.awayPlayers;
  const dupWarningHome = findDuplicatePlayers(draft.homePlayers);
  const dupWarningAway = findDuplicatePlayers(draft.awayPlayers);

  useEffect(() => {
    // The answer to an earlier tap can arrive late. It must not undo a newer tap.
    if (openSaves > 0) return;
    const incoming = withAllPlayerSlots(discipline, meta.playerSlots);
    const known = knownEntriesRef.current.indexOf(toEntryText(incoming));
    if (known !== -1) {
      knownEntriesRef.current.splice(0, known);
      return;
    }
    // Preserve un-persisted invalid draft edits while user is correcting a typo
    if (isUnsaved(draftRef.current, knownEntriesRef.current.at(-1))) return;
    knownEntriesRef.current = [toEntryText(incoming)];
    removedThirdSetRef.current = null;
    draftRef.current = incoming;
    setDraft(incoming);
    setRemoteSyncNotice(true);
  }, [discipline, meta.playerSlots, openSaves]);

  useEffect(() => {
    if (!remoteSyncNotice) return;
    const timer = window.setTimeout(() => setRemoteSyncNotice(false), 3000);
    return () => window.clearTimeout(timer);
  }, [remoteSyncNotice]);

  const save = async (next: DisciplineMatch) => {
    knownEntriesRef.current.push(toEntryText(next));
    setOpenSaves((count) => count + 1);
    try {
      setSaveProblem(await onSave(next));
    } finally {
      setOpenSaves((count) => count - 1);
    }
  };

  /** Takes over a change. Gives back `false` when the captain does not want it. */
  const change = (next: DisciplineMatch): boolean => {
    if (!mayChangeRef.current) {
      if (
        !window.confirm(
          'Dieses Ergebnis kommt von turnier.de. Trotzdem hier ändern?',
        )
      ) {
        return false;
      }
      mayChangeRef.current = true;
    }
    draftRef.current = next;
    setDraft(next);
    if (hasValidSets(next)) void save(next);
    return true;
  };

  const handleSetPointChange = (
    setIndex: number,
    side: 'home' | 'away',
    nextVal: number,
  ) => {
    const latest = draftRef.current;
    if (!Number.isFinite(nextVal) || nextVal < 0 || nextVal > 30) {
      setRangeWarning('Punkte müssen zwischen 0 und 30 liegen.');
      return;
    }
    setRangeWarning(null);
    const nextSets = ensureThreeSetSlots(latest.sets);
    nextSets[setIndex] = {
      ...nextSets[setIndex]!,
      [side]: Math.trunc(nextVal),
    };
    // Clear Set 3 only when Sets 1 & 2 really decide the match (2:0). A set that
    // is unfinished for a moment, e.g. "2" on the way to "21", must keep Set 3.
    const winnerSet1 = getSetWinner(nextSets[0]!);
    const winnerSet2 = getSetWinner(nextSets[1]!);
    const canPlayThirdSet = isThirdSetAllowed(nextSets.slice(0, 2));
    const isThirdSetEmpty = nextSets[2]!.home === 0 && nextSets[2]!.away === 0;
    let removedThirdSet = removedThirdSetRef.current;
    if (winnerSet1 !== null && winnerSet1 === winnerSet2) {
      if (!isThirdSetEmpty) removedThirdSet = nextSets[2]!;
      nextSets[2] = { home: 0, away: 0 };
    } else if (canPlayThirdSet && removedThirdSet) {
      // On the way from 19:21 to 21:23 the set is 21:0 for a moment
      if (isThirdSetEmpty) nextSets[2] = removedThirdSet;
      removedThirdSet = null;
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

    if (!change({ ...latest, sets: trimmed, outcome: nextOutcome })) return;
    removedThirdSetRef.current = removedThirdSet;
    if (!canPlayThirdSet) setActiveSetIdx((prev) => Math.min(prev, 1));
  };

  const handleLiveStep = (side: 'home' | 'away', delta: 1 | -1) => {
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
    handleSetPointChange(activeSetIdx, side, latestSet[side] + delta);
  };

  const handleOutcomeSelect = (nextOutcome: DisciplineOutcome) => {
    const latest = draftRef.current;
    const isReset = nextOutcome === 'pending';
    if (!isReset && !WALKOVER_LABEL[nextOutcome]) {
      change({ ...latest, outcome: nextOutcome });
      return;
    }
    const lost = [
      latest.sets.length > 0 && 'Sätze',
      isReset && latest.note && 'Notiz',
    ].filter(Boolean);
    if (
      lost.length > 0 &&
      !window.confirm(
        `Damit werden eingetragene Daten gelöscht: ${lost.join(' und ')}. Fortfahren?`,
      )
    ) {
      return;
    }
    const isChanged = change({
      ...latest,
      sets: [],
      outcome: nextOutcome,
      note: isReset ? undefined : latest.note,
    });
    if (!isChanged) return;
    removedThirdSetRef.current = null;
    if (isReset) setActiveSetIdx(0);
  };

  const handlePlayerInput = (
    side: 'home' | 'away',
    slotIdx: number,
    value: string,
  ) => {
    const latest = draftRef.current;
    const key = side === 'home' ? 'homePlayers' : 'awayPlayers';
    const nextPlayers = [...latest[key]];
    nextPlayers[slotIdx] = value;
    change({ ...latest, [key]: nextPlayers });
  };

  const handleRosterQuickPick = (playerFullName: string) => {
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
    change({ ...latest, [key]: nextPlayers });
  };

  const handleCourtChange = (courtRaw: string) => {
    const latest = draftRef.current;
    const num = courtRaw ? Number(courtRaw) : undefined;
    change({
      ...latest,
      court: num && num >= 1 && num <= 16 ? num : undefined,
    });
  };

  const handleNoteInput = (text: string) => {
    // Some keyboards on phones ignore the `maxLength` of the input
    const note = text.slice(0, MAX_NOTE_LENGTH);
    change({ ...draftRef.current, note: note || undefined });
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
    ? lowerTeamsOf(bvmTeam, allTeams).flatMap((t) => {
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
      onClick={requestClose}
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
                    onChange={(e) => handleCourtChange(e.target.value)}
                    className="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] font-semibold text-white focus-visible:outline-white"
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
              onClick={requestClose}
              aria-label="Schließen"
              className="touch-manipulation inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-300 hover:bg-slate-800 hover:text-white focus-visible:outline-white"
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
              aria-pressed={tab === key}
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
          <p role="status" className="sr-only">
            {spokenScore}
          </p>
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
                      aria-pressed={activeSetIdx === idx}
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
                  Sonderwertung aktiv ({WALKOVER_LABEL[draft.outcome]}). Unten auf
                  „Zurücksetzen (Offen)“ wechseln, um Sätze zu zählen.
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

                          {/* Not `disabled`: at the end of a set the keyboard would lose its place */}
                          <button
                            type="button"
                            aria-disabled={!canAdd}
                            aria-label={`${isHome ? 'Heim' : 'Gast'} +1`}
                            onClick={() => handleLiveStep(side, 1)}
                            className="press-scale touch-manipulation flex min-h-[84px] w-full items-center justify-center gap-1.5 rounded-xl bg-slate-950 text-lg font-black text-white shadow-xs transition-colors hover:bg-slate-800 aria-disabled:pointer-events-none aria-disabled:opacity-35 dark:bg-bvm-crimson-dark dark:hover:bg-red-800"
                          >
                            <Plus className="h-6 w-6 shrink-0" aria-hidden="true" />
                            <span>1 Punkt</span>
                          </button>

                          <button
                            type="button"
                            aria-disabled={score <= 0}
                            aria-label={`${isHome ? 'Heim' : 'Gast'} -1`}
                            onClick={() => handleLiveStep(side, -1)}
                            className="press-scale touch-manipulation mt-2 flex min-h-[52px] w-full items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 transition-colors hover:bg-slate-100 aria-disabled:pointer-events-none aria-disabled:opacity-35 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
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
                        value={s.home || ''}
                        placeholder="0"
                        onChange={(e) =>
                          handleSetPointChange(
                            idx,
                            'home',
                            Number(e.target.value),
                          )
                        }
                        className="tabular-nums h-12 w-16 rounded-lg border border-slate-300 bg-white text-center text-lg font-extrabold text-slate-950 placeholder:text-slate-950 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-white"
                      />
                      <span className="font-bold text-slate-400">:</span>
                      <input
                        type="number"
                        min={0}
                        max={30}
                        inputMode="numeric"
                        disabled={locked || isSpecialWalkover}
                        aria-label={`Satz ${idx + 1} Gast`}
                        value={s.away || ''}
                        placeholder="0"
                        onChange={(e) =>
                          handleSetPointChange(
                            idx,
                            'away',
                            Number(e.target.value),
                          )
                        }
                        className="tabular-nums h-12 w-16 rounded-lg border border-slate-300 bg-white text-center text-lg font-extrabold text-slate-950 placeholder:text-slate-950 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-white"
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
                      handlePlayerInput('home', idx, e.target.value)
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
                      handlePlayerInput('away', idx, e.target.value)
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
                          aria-pressed={selected}
                          onClick={() => handleRosterQuickPick(fullName)}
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
                              aria-pressed={selected}
                              onClick={() => handleRosterQuickPick(fullName)}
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
                  handleOutcomeSelect(e.target.value as DisciplineOutcome)
                }
                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="live">Live / In Arbeit</option>
                <option value="completed">Regulär beendet</option>
                <option value="home_walkover_win">
                  Kampflos für Heim (21:0, 21:0)
                </option>
                <option value="away_walkover_win">
                  Kampflos für Gast (0:21, 0:21)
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
              {/* The hint stands above the field: below it a phone keyboard hides it */}
              <div className="mb-1 flex items-baseline justify-between gap-2">
                <label
                  htmlFor="discipline-note-input"
                  className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                >
                  Notiz (optional)
                </label>
                <p
                  id="discipline-note-hint"
                  role="status"
                  className="text-right text-[11px] font-medium text-amber-700 dark:text-amber-400"
                >
                  {noteHint}
                </p>
              </div>
              <input
                id="discipline-note-input"
                type="text"
                value={draft.note ?? ''}
                maxLength={MAX_NOTE_LENGTH}
                aria-describedby="discipline-note-hint"
                onChange={(e) => handleNoteInput(e.target.value)}
                placeholder="z. B. Aufgabe bei 11:14"
                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
        </div>

        {/* Sticky Footer with iOS/Android safe-area inset */}
        <div className="relative z-10 flex shrink-0 items-center justify-between border-t border-slate-200 bg-slate-50 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] dark:border-slate-800 dark:bg-slate-900/70">
          <span
            className={`text-[11px] font-medium ${
              problem
                ? 'text-amber-700 dark:text-amber-400'
                : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {problem ?? 'Auto-Save aktiv'}
          </span>
          <button
            type="button"
            onClick={requestClose}
            className="press-scale touch-manipulation min-h-[48px] rounded-xl bg-slate-950 px-6 py-2 text-sm font-black text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950"
          >
            Fertig
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

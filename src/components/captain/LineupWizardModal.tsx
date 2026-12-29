import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import {
  collectEnteredOpponentNames,
  countPlayerNominations,
} from '../../domain/guestLineup';
import { getOwnPlayerChoices, playersForGame } from '../../domain/playerChoices';
import {
  DISCIPLINE_META,
  getDisciplineOrderForTie,
  type DisciplineCode,
  type DisciplineMatch,
  type PlayerChoice,
  type PlayerChoices,
  type Team,
  type TeamRoster,
} from '../../types/domain';
import {
  applyAutoSortToDisciplines,
  describeLineupCheck,
  lowerTeamsOf,
  UNCHECKED_RULES_NOTE,
  validateDisciplineLineupFromNames,
} from '../../utils/lineupRules';

interface LineupWizardModalProps {
  disciplines: DisciplineMatch[];
  homeTeamName: string;
  awayTeamName: string;
  opponentName: string;
  isHomeBvm: boolean;
  bvmTeam?: Team;
  allTeams: Team[];
  rostersByTeamId: Map<string, TeamRoster>;
  /** Not there when turnier.de has no list of this team */
  opponentPlayers?: PlayerChoices;
  opponentSlotsFromGuest: Set<DisciplineCode>;
  /** Off after the end of a match: nobody can change its lineup any more */
  checkRules?: boolean;
  /** Gives back `false` when nothing was saved. Then the wizard stays open. */
  onSaveAll: (nextDisciplines: DisciplineMatch[]) => Promise<boolean | void>;
  onClose: () => void;
}

const SHEET_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 38,
  mass: 0.8,
};

const CHECK_BADGE = {
  error: 'bg-rose-500/30 text-rose-100 hover:bg-rose-500/45',
  warning: 'bg-amber-500/25 text-amber-100 hover:bg-amber-500/40',
  ok: 'bg-emerald-500/25 text-emerald-200 hover:bg-emerald-500/40',
};

const CHECK_BOX = {
  error:
    'border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200',
  warning:
    'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200',
  ok: 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200',
};

/** Compares two player lists slot by slot; missing slots count as empty. */
function hasSameNames(a: string[], b: string[]): boolean {
  return Array.from({ length: Math.max(a.length, b.length) }).every(
    (_, i) => (a[i] ?? '').trim() === (b[i] ?? '').trim(),
  );
}

export function LineupWizardModal({
  disciplines,
  homeTeamName,
  awayTeamName,
  opponentName,
  isHomeBvm,
  bvmTeam,
  allTeams,
  rostersByTeamId,
  opponentPlayers,
  opponentSlotsFromGuest,
  checkRules = true,
  onSaveAll,
  onClose,
}: LineupWizardModalProps) {
  const disciplineOrder = useMemo(
    () => getDisciplineOrderForTie(disciplines, bvmTeam?.scoringFormat),
    [disciplines, bvmTeam?.scoringFormat],
  );
  const isMiniFormat = disciplineOrder.length === 6;
  const dialogRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const stepTitleRef = useRef<HTMLHeadingElement>(null);
  const customNameRef = useRef<HTMLInputElement>(null);
  const opponentTitleRef = useRef<HTMLHeadingElement>(null);

  const [stepIdx, setStepIdx] = useState(0);
  const [draft, setDraft] = useState<DisciplineMatch[]>(() =>
    disciplineOrder.map((code) => {
      const meta = DISCIPLINE_META[code];
      const existing = disciplines.find((d) => d.code === code);
      return {
        code,
        court: existing?.court,
        homePlayers: Array.from(
          { length: meta.playerSlots },
          (_, i) => existing?.homePlayers[i] ?? '',
        ),
        awayPlayers: Array.from(
          { length: meta.playerSlots },
          (_, i) => existing?.awayPlayers[i] ?? '',
        ),
        sets: existing?.sets.map((s) => ({ ...s })) ?? [],
        outcome: existing?.outcome ?? 'pending',
        note: existing?.note,
        updatedAt: existing?.updatedAt,
      };
    }),
  );
  // Lineup at the moment the wizard opened: tells apart what the captain changed
  // here from what another device changed in the meantime.
  const [initialDraft] = useState(draft);
  const [customBvmName, setCustomBvmName] = useState('');
  const [showNoPlaceHint, setShowNoPlaceHint] = useState(false);
  const [showSubs, setShowSubs] = useState(false);
  const [showCheck, setShowCheck] = useState(false);
  const [saving, setSaving] = useState(false);

  const isUnsaved =
    customBvmName.trim() !== '' ||
    draft.some(
      (d, idx) =>
        !hasSameNames(d.homePlayers, initialDraft[idx]!.homePlayers) ||
        !hasSameNames(d.awayPlayers, initialDraft[idx]!.awayPlayers),
    );
  const requestClose = () => {
    if (
      isUnsaved &&
      !window.confirm(
        'Die Aufstellung ist noch nicht gespeichert. Änderungen verwerfen?',
      )
    ) {
      return;
    }
    onClose();
  };
  useDialogA11y(true, dialogRef, requestClose);

  // A new step starts at its top, and a screen reader reads its name
  const shownStepRef = useRef(stepIdx);
  useEffect(() => {
    if (shownStepRef.current === stepIdx) return;
    shownStepRef.current = stepIdx;
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
    stepTitleRef.current?.focus({ preventScroll: true });
  }, [stepIdx]);

  const activeCode = disciplineOrder[stepIdx]!;
  const activeMeta = DISCIPLINE_META[activeCode];
  const activeDisc = draft[stepIdx]!;
  const bvmKey = isHomeBvm ? 'homePlayers' : 'awayPlayers';
  const oppKey = isHomeBvm ? 'awayPlayers' : 'homePlayers';
  const bvmTeamLabel = isHomeBvm ? homeTeamName : awayTeamName;
  const bvmPlayers = activeDisc[bvmKey];
  const oppPlayers = activeDisc[oppKey];

  const nominationCounts = useMemo(
    () => countPlayerNominations(draft, isHomeBvm),
    [draft, isHomeBvm],
  );
  const opponentNominationCounts = useMemo(
    () => countPlayerNominations(draft, !isHomeBvm),
    [draft, isHomeBvm],
  );

  const filledBvmCount = useMemo(
    () =>
      draft.filter((d) => {
        const slots = d[bvmKey];
        return slots.every((s) => s.trim().length > 0);
      }).length,
    [draft, bvmKey],
  );

  const ownChoices = useMemo(
    () => getOwnPlayerChoices(bvmTeam, rostersByTeamId),
    [bvmTeam, rostersByTeamId],
  );
  const ownHelpers = playersForGame(activeCode, ownChoices.fromOtherTeams);
  const opponentList = playersForGame(activeCode, opponentPlayers);
  const opponentHelpers = playersForGame(
    activeCode,
    opponentPlayers?.fromOtherTeams,
  );

  const helperNames = ownHelpers.map((p) => p.name);
  const lowerTeamSubs = bvmTeam
    ? lowerTeamsOf(bvmTeam, allTeams).flatMap((t) =>
        playersForGame(activeCode, getOwnPlayerChoices(t, rostersByTeamId))
          .filter((p) => !helperNames.includes(p.name))
          .map((p) => ({ ...p, teamShort: t.shortName })),
      )
    : [];

  // Names that the lists do not offer, for example typed by hand
  const listedOpponentNames = [...opponentList, ...opponentHelpers].map(
    (p) => p.name,
  );
  const otherOpponentNames = collectEnteredOpponentNames(
    draft,
    isHomeBvm,
  ).filter((name) => !listedOpponentNames.includes(name));

  const ruleCheck = useMemo(() => {
    if (!bvmTeam || !checkRules) return null;
    const validation = validateDisciplineLineupFromNames(
      draft,
      isHomeBvm,
      bvmTeam.number,
      bvmTeam.id,
      rostersByTeamId,
      allTeams,
    );
    const { tone, title } = describeLineupCheck(validation);
    if (tone === 'empty') return null;
    // A game can start on another phone while the wizard is open
    const current = draft.map((d) => {
      const latest = disciplines.find((o) => o.code === d.code);
      return latest ? { ...d, sets: latest.sets, outcome: latest.outcome } : d;
    });
    const sorted = applyAutoSortToDisciplines(
      current,
      isHomeBvm,
      bvmTeam.id,
      rostersByTeamId,
      allTeams,
    );
    return {
      tone,
      title,
      issues: validation.issues,
      sortedDraft: sorted === current ? null : sorted,
    };
  }, [
    draft,
    disciplines,
    isHomeBvm,
    bvmTeam,
    checkRules,
    rostersByTeamId,
    allTeams,
  ]);

  const updateActiveDisc = (
    updater: (d: DisciplineMatch) => DisciplineMatch,
  ) => {
    setDraft((prev) => prev.map((d, i) => (i === stepIdx ? updater(d) : d)));
  };

  const togglePlayer = (side: typeof bvmKey, name: string) => {
    updateActiveDisc((d) => {
      const next = [...d[side]];
      const existingIdx = next.indexOf(name);
      if (existingIdx !== -1) {
        next[existingIdx] = '';
      } else {
        const emptyIdx = next.findIndex((p) => !p.trim());
        next[emptyIdx !== -1 ? emptyIdx : next.length - 1] = name;
      }
      return { ...d, [side]: next };
    });
  };

  const clearBvmSlot = (slotIdx: number) => {
    updateActiveDisc((d) => {
      const next = [...d[bvmKey]];
      next[slotIdx] = '';
      return { ...d, [bvmKey]: next };
    });
  };

  const setOpponentSlot = (slotIdx: number, val: string) => {
    updateActiveDisc((d) => {
      const next = [...d[oppKey]];
      next[slotIdx] = val;
      return { ...d, [oppKey]: next };
    });
  };

  const typeCustomBvmName = (name: string) => {
    setCustomBvmName(name);
    setShowNoPlaceHint(false);
  };

  const handleAddCustomBvm = () => {
    const name = customBvmName.trim();
    if (!name) return;
    if (!bvmPlayers.includes(name)) togglePlayer(bvmKey, name);
    typeCustomBvmName('');
  };

  /**
   * Puts a typed name into a free place, so that nobody loses it who does not tap
   * "Übernehmen". Gives back null, with a hint on the screen, when no place is free.
   */
  const takeTypedName = (): DisciplineMatch[] | null => {
    const name = customBvmName.trim();
    let next = draft;
    if (name && !bvmPlayers.includes(name)) {
      const freeIdx = bvmPlayers.findIndex((p) => !p.trim());
      if (freeIdx === -1) {
        setShowNoPlaceHint(true);
        customNameRef.current?.focus();
        return null;
      }
      next = draft.map((d, i) =>
        i === stepIdx
          ? { ...d, [bvmKey]: d[bvmKey].map((p, j) => (j === freeIdx ? name : p)) }
          : d,
      );
      setDraft(next);
    }
    typeCustomBvmName('');
    return next;
  };

  const goToStep = (nextIdx: number) => {
    if (takeTypedName()) setStepIdx(nextIdx);
  };

  // The own list can be long, and the opponent stands below it
  const goToOpponent = () => {
    opponentTitleRef.current?.scrollIntoView?.({ block: 'start' });
    opponentTitleRef.current?.focus({ preventScroll: true });
  };

  const handleSave = async () => {
    const complete = takeTypedName();
    if (!complete) return;
    setSaving(true);
    const nowIso = new Date().toISOString();
    // Save names only. Scores, court and notes come from the current match, so
    // points counted while the wizard was open are not lost.
    const stamped = complete.map((d, idx) => {
      const latest = disciplines.find((o) => o.code === d.code) ?? d;
      const initial = initialDraft[idx]!;
      const homePlayers = hasSameNames(d.homePlayers, initial.homePlayers)
        ? latest.homePlayers
        : d.homePlayers;
      const awayPlayers = hasSameNames(d.awayPlayers, initial.awayPlayers)
        ? latest.awayPlayers
        : d.awayPlayers;
      const changed =
        !hasSameNames(homePlayers, latest.homePlayers) ||
        !hasSameNames(awayPlayers, latest.awayPlayers);
      return changed
        ? { ...latest, homePlayers, awayPlayers, updatedAt: nowIso }
        : latest;
    });
    try {
      if ((await onSaveAll(stamped)) !== false) onClose();
    } finally {
      setSaving(false);
    }
  };

  const renderCount = (count: number, selected: boolean) =>
    count > 0 && (
      <span
        className={`tabular-nums rounded-full px-2 py-0.5 text-2xs font-extrabold ${
          selected
            ? 'bg-white/20'
            : count >= 2
              ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/70 dark:text-amber-300'
              : 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
        }`}
      >
        {count}×
      </span>
    );

  const renderOwnPlayers = (players: PlayerChoice[], showPlace = true) => (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {players.map((p, idx) => {
        const selected = bvmPlayers.includes(p.name);

        return (
          <button
            key={`${p.rangCode} ${p.name}`}
            type="button"
            aria-pressed={selected}
            onClick={() => togglePlayer(bvmKey, p.name)}
            className={`press-scale touch-manipulation flex min-h-[50px] items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-left text-sm font-bold transition-colors ${
              selected
                ? 'border-bvm-crimson bg-bvm-crimson text-white shadow-xs dark:border-bvm-crimson-dark dark:bg-bvm-crimson-dark'
                : 'border-slate-200 bg-white text-slate-900 hover:border-slate-400 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <span className="flex min-w-0 items-center gap-2">
              {showPlace && (
                <span
                  className={`tabular-nums text-xs font-extrabold ${
                    selected ? 'text-white/80' : 'text-slate-400'
                  }`}
                >
                  {idx + 1}.
                </span>
              )}
              <span className="min-w-0 break-words">{p.name}</span>
            </span>
            <span className="flex shrink-0 items-center gap-1">
              <span
                className={`tabular-nums rounded px-1.5 py-0.5 text-3xs font-bold ${
                  selected
                    ? 'bg-white/15 text-white/90'
                    : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                }`}
              >
                {p.rangCode}
              </span>
              {renderCount(nominationCounts.get(p.name) ?? 0, selected)}
            </span>
          </button>
        );
      })}
    </div>
  );

  const renderOpponentPlayers = (players: PlayerChoice[]) => (
    <div className="flex flex-wrap gap-1.5">
      {players.map((p) => {
        const selected = oppPlayers.includes(p.name);
        return (
          <button
            key={`${p.rangCode} ${p.name}`}
            type="button"
            aria-pressed={selected}
            onClick={() => togglePlayer(oppKey, p.name)}
            className={`touch-manipulation inline-flex min-h-[40px] items-center gap-1.5 rounded-full border px-3 py-1 text-left text-xs font-bold transition-colors ${
              selected
                ? 'border-slate-950 bg-slate-950 text-white dark:border-white dark:bg-white dark:text-slate-950'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
            }`}
          >
            <span className="tabular-nums shrink-0 opacity-70">{p.rangCode}</span>
            <span>{p.name}</span>
            {renderCount(opponentNominationCounts.get(p.name) ?? 0, selected)}
          </button>
        );
      })}
    </div>
  );

  const renderHeading = (text: string) => (
    <div className="mb-1.5 text-2xs font-bold uppercase tracking-wider text-slate-400">
      {text}
    </div>
  );

  /** Men and women stand under their own heading when both can play the game. */
  const renderByGender = (
    lists: PlayerChoices | undefined,
    renderPlayers: (players: PlayerChoice[]) => ReactNode,
  ) => {
    if (activeMeta.allowedGenders.length === 1) {
      return renderPlayers(playersForGame(activeCode, lists));
    }
    return [
      {
        heading: isMiniFormat ? 'Jungen / Herren' : 'Herren (1 wählen)',
        players: lists?.men ?? [],
      },
      {
        heading: isMiniFormat ? 'Mädchen / Damen' : 'Damen (1 wählen)',
        players: lists?.women ?? [],
      },
    ]
      .filter(({ players }) => players.length > 0)
      .map(({ heading, players }) => (
        <div key={heading}>
          {renderHeading(heading)}
          {renderPlayers(players)}
        </div>
      ));
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16 }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/65 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lineup-wizard-title"
      onClick={requestClose}
    >
      <motion.div
        ref={dialogRef}
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={SHEET_SPRING}
        className="flex max-h-[94dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl sm:rounded-2xl dark:border-slate-800 dark:bg-[#111827]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-slate-950 px-4 pb-3 pt-3 text-white sm:px-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="lineup-wizard-title"
                  className="text-base font-black sm:text-lg"
                >
                  Aufstellung (alle {disciplineOrder.length} Spiele)
                </h2>
                <span className="tabular-nums rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-2xs font-bold text-emerald-300">
                  {filledBvmCount} von {disciplineOrder.length} besetzt
                </span>
                {ruleCheck && (
                  <button
                    type="button"
                    aria-expanded={showCheck}
                    onClick={() => {
                      setShowCheck((prev) => !prev);
                      if (bodyRef.current) bodyRef.current.scrollTop = 0;
                    }}
                    className={`touch-manipulation inline-flex min-h-6 items-center gap-1 rounded-full px-2.5 py-0.5 text-2xs font-bold focus-visible:outline-white ${CHECK_BADGE[ruleCheck.tone]}`}
                  >
                    {ruleCheck.tone === 'ok' ? (
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    ) : (
                      <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                    )}
                    <span>{ruleCheck.title}</span>
                    <ChevronDown
                      className={`h-3 w-3 ${showCheck ? 'rotate-180' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                )}
              </div>
              <p className="mt-0.5 text-xs text-slate-300">
                Schritt {stepIdx + 1} von {disciplineOrder.length} — einfach Spielernamen antippen.
              </p>
            </div>
            <button
              type="button"
              onClick={requestClose}
              aria-label="Aufstellungs-Assistent schließen"
              className="touch-manipulation inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-300 hover:bg-slate-800 hover:text-white focus-visible:outline-white"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          {/* Discipline Step Pills */}
          <div className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto pb-0.5">
            {disciplineOrder.map((code, idx) => {
              const disc = draft[idx]!;
              const done = disc[bvmKey].every((p) => p.trim().length > 0);
              const active = idx === stepIdx;
              return (
                <button
                  key={code}
                  type="button"
                  aria-current={active ? 'step' : undefined}
                  onClick={() => goToStep(idx)}
                  className={`touch-manipulation inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-lg px-3 text-xs font-extrabold transition-colors focus-visible:outline-white ${
                    active
                      ? 'bg-bvm-crimson text-white ring-2 ring-white/60'
                      : done
                        ? 'bg-emerald-600/25 text-emerald-200 hover:bg-emerald-600/35'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {done && (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>{DISCIPLINE_META[code].shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div
          ref={bodyRef}
          className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-6"
        >
          {ruleCheck && showCheck && (
            <div
              className={`space-y-2 rounded-2xl border px-4 py-3 text-xs ${CHECK_BOX[ruleCheck.tone]}`}
            >
              {ruleCheck.issues.length > 0 && (
                <ul className="space-y-0.5 break-words font-medium">
                  {ruleCheck.issues.map((issue, idx) => (
                    <li key={`${issue.code}-${idx}`}>{issue.message}</li>
                  ))}
                </ul>
              )}
              <p>{UNCHECKED_RULES_NOTE}</p>
              {ruleCheck.sortedDraft && (
                <button
                  type="button"
                  onClick={() => setDraft(ruleCheck.sortedDraft!)}
                  className="press-scale touch-manipulation inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-slate-950 px-3 text-xs font-bold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950"
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Auto-Sortieren</span>
                </button>
              )}
            </div>
          )}
          <div>
            <div className="flex items-center justify-between gap-3">
              <span className="rounded-md bg-slate-950 px-2.5 py-1 text-xs font-extrabold text-white dark:bg-slate-800">
                {activeMeta.shortLabel}
              </span>
              <button
                type="button"
                onClick={goToOpponent}
                className="touch-manipulation -my-2.5 inline-flex min-h-11 items-center gap-1 text-xs font-bold text-bvm-crimson underline-offset-2 hover:underline dark:text-bvm-crimson-accent"
              >
                Zum Gegner
                <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
            <h3
              ref={stepTitleRef}
              tabIndex={-1}
              className="mt-2 text-lg font-black text-slate-950 outline-none sm:text-xl dark:text-white"
            >
              {activeMeta.fullLabel}
            </h3>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Bitte{' '}
              {activeMeta.playerSlots === 2 ? '2 Spieler/innen' : '1 Spieler/in'}{' '}
              für {bvmTeamLabel} antippen.
            </p>
          </div>

          {/* Selected BVM Slots */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {bvmPlayers.map((val, idx) => (
              <div
                key={`slot-${idx}`}
                className={`flex min-h-[48px] items-center justify-between gap-2 rounded-xl border-2 px-3.5 py-2 ${
                  val.trim()
                    ? 'border-emerald-500 bg-emerald-50 dark:border-emerald-600 dark:bg-emerald-950/40'
                    : 'border-dashed border-slate-300 bg-slate-50 dark:border-slate-700 dark:bg-slate-900/50'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-3xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {bvmTeamLabel} · Spieler {idx + 1}
                  </div>
                  <div className="break-words text-sm font-black text-slate-950 dark:text-white">
                    {val.trim() || 'Noch nicht gewählt'}
                  </div>
                </div>
                {val.trim() && (
                  <button
                    type="button"
                    aria-label={`Spieler ${idx + 1} entfernen`}
                    onClick={() => clearBvmSlot(idx)}
                    className="touch-manipulation inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-slate-600 ring-1 ring-slate-200 hover:text-rose-600 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            ))}
          </div>

          {/* BVM Meldeliste Tap Buttons */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                <Users className="h-4 w-4" aria-hidden="true" />
                <span>Meldeliste {bvmTeam?.shortName ?? 'BVM'}</span>
              </div>
              {lowerTeamSubs.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowSubs((prev) => !prev)}
                  className="text-xs font-bold text-bvm-crimson underline-offset-2 hover:underline dark:text-bvm-crimson-accent"
                >
                  {showSubs
                    ? 'Ersatz ausblenden'
                    : `Ersatz aus tieferen Teams (+${lowerTeamSubs.length})`}
                </button>
              )}
            </div>

            {renderByGender(ownChoices, renderOwnPlayers)}

            {ownHelpers.length > 0 && (
              <div>
                {renderHeading('Spieler aus anderen Mannschaften')}
                {renderOwnPlayers(ownHelpers, false)}
              </div>
            )}

            {showSubs && lowerTeamSubs.length > 0 && (
              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/60">
                <div className="text-2xs font-bold uppercase tracking-wider text-slate-500">
                  Ersatz aus tieferen BVM-Teams
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {lowerTeamSubs.map((p) => {
                    const selected = bvmPlayers.includes(p.name);
                    return (
                      <button
                        key={`${p.teamShort} ${p.rangCode} ${p.name}`}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => togglePlayer(bvmKey, p.name)}
                        className={`touch-manipulation inline-flex min-h-[40px] items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold transition-colors ${
                          selected
                            ? 'border-bvm-crimson bg-bvm-crimson text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                        }`}
                      >
                        <span className="opacity-70">{p.teamShort}</span>
                        <span>{p.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Simple custom name input */}
            <div className="flex gap-2">
              <input
                ref={customNameRef}
                type="text"
                aria-label="Anderen BVM-Spielernamen eingeben"
                value={customBvmName}
                onChange={(e) => typeCustomBvmName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCustomBvm();
                  }
                }}
                placeholder="Anderen Namen eintippen (z. B. Jugend-Ersatz)…"
                className="h-11 min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-950 placeholder:text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              <button
                type="button"
                onClick={handleAddCustomBvm}
                className="touch-manipulation min-h-[44px] shrink-0 rounded-xl bg-slate-900 px-4 text-xs font-bold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950"
              >
                Übernehmen
              </button>
            </div>
            {showNoPlaceHint && (
              <p
                role="alert"
                className="text-xs font-semibold text-rose-700 dark:text-rose-300"
              >
                „{customBvmName.trim()}“ ist noch nicht eingetragen, weil kein
                Platz frei ist. „Übernehmen“ ersetzt {bvmPlayers.at(-1)}.
              </p>
            )}
          </div>

          {/* Opponent Section */}
          <div className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4
                ref={opponentTitleRef}
                tabIndex={-1}
                className="scroll-mt-4 text-xs font-extrabold uppercase tracking-wider text-slate-600 outline-none dark:text-slate-300"
              >
                Gegner · {opponentName}
              </h4>
              {opponentSlotsFromGuest.has(activeCode) && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-2xs font-bold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                  <Check className="h-3 w-3" aria-hidden="true" />
                  Vom Gegner eingetragen
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {oppPlayers.map((val, idx) => (
                <input
                  key={`opp-${activeCode}-${idx}`}
                  type="text"
                  aria-label={`Gegner Spieler ${idx + 1}`}
                  value={val}
                  onChange={(e) => setOpponentSlot(idx, e.target.value)}
                  placeholder={`Gegner Spieler/in ${idx + 1}`}
                  className="h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base text-slate-950 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              ))}
            </div>

            {listedOpponentNames.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Meldeliste des Gegners</span>
                </div>
                {renderByGender(opponentPlayers, renderOpponentPlayers)}
                {opponentHelpers.length > 0 && (
                  <div>
                    {renderHeading('Spieler aus anderen Mannschaften')}
                    {renderOpponentPlayers(opponentHelpers)}
                  </div>
                )}
              </div>
            )}

            {otherOpponentNames.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-2xs font-semibold text-slate-500 dark:text-slate-400">
                  Bereits eingegebene Gegner-Namen (antippen zum Übernehmen):
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {otherOpponentNames.map((name) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => {
                        if (!oppPlayers.includes(name)) togglePlayer(oppKey, name);
                      }}
                      className="touch-manipulation min-h-[36px] rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      + {name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Sticky Wizard Footer */}
        <div className="relative z-10 flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] sm:px-6 dark:border-slate-800 dark:bg-slate-900/80">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={stepIdx === 0}
              onClick={() => goToStep(stepIdx - 1)}
              className="press-scale touch-manipulation inline-flex min-h-[46px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Zurück</span>
            </button>

            {stepIdx < disciplineOrder.length - 1 && (
              <button
                type="button"
                onClick={() => goToStep(stepIdx + 1)}
                className="press-scale touch-manipulation inline-flex min-h-[46px] items-center gap-1.5 rounded-xl bg-slate-950 px-4 text-sm font-bold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950"
              >
                <span>Weiter</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="press-scale touch-manipulation inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-5 text-sm font-black text-white shadow-xs transition-colors hover:bg-emerald-700 disabled:opacity-60"
          >
            <Check className="h-4 w-4" aria-hidden="true" />
            <span>{saving ? 'Speichert…' : 'Aufstellung speichern'}</span>
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

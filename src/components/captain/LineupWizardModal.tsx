import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import {
  collectEnteredOpponentNames,
  countPlayerNominations,
} from '../../domain/guestLineup';
import {
  DISCIPLINE_META,
  getDisciplineOrderForTie,
  type DisciplineCode,
  type DisciplineMatch,
  type RankedRosterEntry,
  type Team,
  type TeamRoster,
} from '../../types/domain';
import {
  applyAutoSortToDisciplines,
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
  opponentSlotsFromGuest: Set<DisciplineCode>;
  onSaveAll: (nextDisciplines: DisciplineMatch[]) => Promise<void>;
  onClose: () => void;
}

const SHEET_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 38,
  mass: 0.8,
};

function getRosterEntries(
  team: Team | undefined,
  rostersByTeamId: Map<string, TeamRoster>,
): { men: RankedRosterEntry[]; women: RankedRosterEntry[] } {
  if (!team) return { men: [], women: [] };
  const fromMap = rostersByTeamId.get(team.id);
  if (fromMap) return { men: fromMap.men, women: fromMap.women };
  return {
    men: team.roster
      .filter((p) => p.gender === 'm')
      .map((p, idx) => {
        const localRank = p.rank ?? idx + 1;
        return {
          id: p.id,
          teamNumber: team.number,
          vrlRank: localRank,
          rangCode: `${team.number}-${localRank}`,
          teamLocalRank: localRank,
          rank: localRank,
          gender: 'M' as const,
          name: `${p.firstName} ${p.lastName}`,
          firstName: p.firstName,
          lastName: p.lastName,
          spielerId: '',
          geburtsjahr: null,
          aktiv: true,
          bemerkungen: '',
        };
      }),
    women: team.roster
      .filter((p) => p.gender === 'w')
      .map((p, idx) => {
        const localRank = p.rank ?? idx + 1;
        return {
          id: p.id,
          teamNumber: team.number,
          vrlRank: localRank,
          rangCode: `${team.number}-${localRank}`,
          teamLocalRank: localRank,
          rank: localRank,
          gender: 'F' as const,
          name: `${p.firstName} ${p.lastName}`,
          firstName: p.firstName,
          lastName: p.lastName,
          spielerId: '',
          geburtsjahr: null,
          aktiv: true,
          bemerkungen: '',
        };
      }),
  };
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
  opponentSlotsFromGuest,
  onSaveAll,
  onClose,
}: LineupWizardModalProps) {
  const disciplineOrder = useMemo(
    () => getDisciplineOrderForTie(disciplines, bvmTeam?.scoringFormat),
    [disciplines, bvmTeam?.scoringFormat],
  );
  const isMiniFormat = disciplineOrder.length === 6;
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(true, dialogRef, onClose);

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
  const [customBvmName, setCustomBvmName] = useState('');
  const [showSubs, setShowSubs] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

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
  const enteredOpponentNames = useMemo(
    () => collectEnteredOpponentNames(draft, isHomeBvm),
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

  const primaryRoster = useMemo(
    () => getRosterEntries(bvmTeam, rostersByTeamId),
    [bvmTeam, rostersByTeamId],
  );

  const lowerTeamSubs = useMemo(() => {
    if (!bvmTeam) return [];
    return allTeams
      .filter((t) => t.category === bvmTeam.category && t.number > bvmTeam.number)
      .sort((a, b) => a.number - b.number)
      .flatMap((t) => {
        const r = getRosterEntries(t, rostersByTeamId);
        return [...r.men, ...r.women]
          .filter((p) =>
            activeMeta.allowedGenders.includes(
              p.gender.toLowerCase() as 'm' | 'w',
            ),
          )
          .map((p) => ({ ...p, teamShort: t.shortName }));
      });
  }, [bvmTeam, allTeams, rostersByTeamId, activeMeta.allowedGenders]);

  const wizardValidation = useMemo(() => {
    if (!bvmTeam || isMiniFormat) return null;
    return validateDisciplineLineupFromNames(
      draft,
      isHomeBvm,
      bvmTeam.number,
      bvmTeam.id,
      rostersByTeamId,
    );
  }, [draft, isHomeBvm, bvmTeam, isMiniFormat, rostersByTeamId]);

  const updateActiveDisc = (
    updater: (d: DisciplineMatch) => DisciplineMatch,
  ) => {
    setDraft((prev) => prev.map((d, i) => (i === stepIdx ? updater(d) : d)));
  };

  const toggleBvmPlayer = (fullName: string) => {
    updateActiveDisc((d) => {
      const next = [...d[bvmKey]];
      const existingIdx = next.findIndex((p) => p === fullName);
      if (existingIdx !== -1) {
        next[existingIdx] = '';
      } else {
        const emptyIdx = next.findIndex((p) => !p.trim());
        if (emptyIdx !== -1) {
          next[emptyIdx] = fullName;
        } else {
          next[next.length - 1] = fullName;
        }
      }
      return { ...d, [bvmKey]: next };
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

  const tapOpponentReuseChip = (name: string) => {
    updateActiveDisc((d) => {
      const next = [...d[oppKey]];
      if (next.includes(name)) return d;
      const emptyIdx = next.findIndex((p) => !p.trim());
      if (emptyIdx !== -1) next[emptyIdx] = name;
      else next[next.length - 1] = name;
      return { ...d, [oppKey]: next };
    });
  };

  const handleAddCustomBvm = () => {
    const trimmed = customBvmName.trim();
    if (!trimmed) return;
    toggleBvmPlayer(trimmed);
    setCustomBvmName('');
  };

  const handleSave = async () => {
    setSaving(true);
    const nowIso = new Date().toISOString();
    const stamped = draft.map((d, idx) => {
      const orig = disciplines.find((o) => o.code === d.code);
      const changed =
        JSON.stringify(d.homePlayers) !== JSON.stringify(orig?.homePlayers ?? []) ||
        JSON.stringify(d.awayPlayers) !== JSON.stringify(orig?.awayPlayers ?? []);
      return changed ? { ...draft[idx]!, updatedAt: nowIso } : draft[idx]!;
    });
    await onSaveAll(stamped);
    setSaving(false);
    onClose();
  };

  const renderRosterButtons = (entries: RankedRosterEntry[]) => (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {entries.map((p) => {
        const fullName = `${p.firstName} ${p.lastName}`;
        const selected = bvmPlayers.includes(fullName);
        const count = nominationCounts.get(fullName) ?? 0;

        return (
          <button
            key={p.id}
            type="button"
            onClick={() => toggleBvmPlayer(fullName)}
            className={`press-scale touch-manipulation flex min-h-[50px] items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-left text-sm font-bold transition-colors ${
              selected
                ? 'border-bvm-crimson bg-bvm-crimson text-white shadow-xs dark:border-bvm-crimson-dark dark:bg-bvm-crimson-dark'
                : 'border-slate-200 bg-white text-slate-900 hover:border-slate-400 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <span className="flex min-w-0 items-center gap-2">
              <span
                className={`tabular-nums text-xs font-extrabold ${
                  selected ? 'text-white/80' : 'text-slate-400'
                }`}
              >
                {p.rank}.
              </span>
              <span className="truncate">{fullName}</span>
            </span>
            <span className="flex shrink-0 items-center gap-1">
              <span
                className={`tabular-nums rounded px-1.5 py-0.5 text-[10px] font-bold ${
                  selected
                    ? 'bg-white/15 text-white/90'
                    : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                }`}
              >
                {p.rangCode}
              </span>
              {count > 0 && (
                <span
                  className={`tabular-nums rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                    selected
                      ? 'bg-white/20 text-white'
                      : count >= 2
                        ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/70 dark:text-amber-300'
                        : 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                  }`}
                >
                  {count}×
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );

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
      onClick={onClose}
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
                <span className="tabular-nums rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                  {filledBvmCount} von {disciplineOrder.length} besetzt
                </span>
                {wizardValidation &&
                  (wizardValidation.errors.length === 0 ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/25 px-2.5 py-0.5 text-[11px] font-bold text-emerald-200">
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      BLV-NRW ✓
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        if (!bvmTeam) return;
                        setDraft((prev) =>
                          applyAutoSortToDisciplines(
                            prev,
                            isHomeBvm,
                            bvmTeam.id,
                            rostersByTeamId,
                          ),
                        );
                      }}
                      className="inline-flex items-center gap-1 rounded-full bg-rose-500/30 px-2.5 py-0.5 text-[11px] font-bold text-rose-100 hover:bg-rose-500/45"
                    >
                      <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                      <span>{wizardValidation.errors.length} Fehler</span>
                      <Sparkles className="h-3 w-3" aria-hidden="true" />
                    </button>
                  ))}
              </div>
              <p className="mt-0.5 text-xs text-slate-300">
                Schritt {stepIdx + 1} von {disciplineOrder.length} — einfach Spielernamen antippen.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Aufstellungs-Assistent schließen"
              className="touch-manipulation inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-300 hover:bg-slate-800 hover:text-white"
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
                  onClick={() => {
                    setStepIdx(idx);
                    setCustomBvmName('');
                  }}
                  className={`touch-manipulation inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-lg px-3 text-xs font-extrabold transition-colors ${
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
        <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
          <div>
            <span className="rounded-md bg-slate-950 px-2.5 py-1 text-xs font-extrabold text-white dark:bg-slate-800">
              {activeMeta.shortLabel}
            </span>
            <h3 className="mt-2 text-lg font-black text-slate-950 sm:text-xl dark:text-white">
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
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {bvmTeamLabel} · Spieler {idx + 1}
                  </div>
                  <div className="truncate text-sm font-black text-slate-950 dark:text-white">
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

            {activeCode === 'GD' || isMiniFormat ? (
              <div className="space-y-3">
                <div>
                  <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    {isMiniFormat ? 'Jungen / Herren' : 'Herren (1 wählen)'}
                  </div>
                  {renderRosterButtons(primaryRoster.men)}
                </div>
                <div>
                  <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    {isMiniFormat ? 'Mädchen / Damen' : 'Damen (1 wählen)'}
                  </div>
                  {renderRosterButtons(primaryRoster.women)}
                </div>
              </div>
            ) : activeMeta.allowedGenders.includes('m') ? (
              renderRosterButtons(primaryRoster.men)
            ) : (
              renderRosterButtons(primaryRoster.women)
            )}

            {showSubs && lowerTeamSubs.length > 0 && (
              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/60">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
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
                        onClick={() => toggleBvmPlayer(fullName)}
                        className={`touch-manipulation inline-flex min-h-[40px] items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold transition-colors ${
                          selected
                            ? 'border-bvm-crimson bg-bvm-crimson text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                        }`}
                      >
                        <span className="opacity-70">{p.teamShort}</span>
                        <span>{fullName}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Simple custom name input */}
            <div className="flex gap-2">
              <input
                type="text"
                aria-label="Anderen BVM-Spielernamen eingeben"
                value={customBvmName}
                onChange={(e) => setCustomBvmName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCustomBvm();
                  }
                }}
                placeholder="Anderen Namen eintippen (z. B. Jugend-Ersatz)…"
                className="h-11 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-950 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              <button
                type="button"
                onClick={handleAddCustomBvm}
                className="touch-manipulation min-h-[44px] shrink-0 rounded-xl bg-slate-900 px-4 text-xs font-bold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950"
              >
                Übernehmen
              </button>
            </div>
          </div>

          {/* Opponent Section */}
          <div className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Gegner · {opponentName}
              </span>
              {opponentSlotsFromGuest.has(activeCode) && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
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

            {enteredOpponentNames.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Bereits eingegebene Gegner-Namen (antippen zum Übernehmen):
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {enteredOpponentNames.map((name) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => tapOpponentReuseChip(name)}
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
        <div className="bottom-nav-safe relative z-10 flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:px-6 dark:border-slate-800 dark:bg-slate-900/80">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={stepIdx === 0}
              onClick={() => {
                setStepIdx((i) => Math.max(0, i - 1));
                setCustomBvmName('');
              }}
              className="press-scale touch-manipulation inline-flex min-h-[46px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Zurück</span>
            </button>

            {stepIdx < disciplineOrder.length - 1 && (
              <button
                type="button"
                onClick={() => {
                  setStepIdx((i) =>
                    Math.min(disciplineOrder.length - 1, i + 1),
                  );
                  setCustomBvmName('');
                }}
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

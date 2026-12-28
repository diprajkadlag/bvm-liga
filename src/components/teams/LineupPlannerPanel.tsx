import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Info,
  Lock,
  Save,
  Sparkles,
  Users,
} from 'lucide-react';
import { createEmptyDisciplines } from '../../domain/scoring';
import {
  DISCIPLINE_META,
  DISCIPLINE_ORDER,
  type RankedRosterEntry,
  type StandardDisciplineCode,
  type Team,
  type TeamRoster,
  type Tie,
} from '../../types/domain';
import {
  applyAssignmentToDisciplines,
  autoSortLineup,
  createEmptyLineupAssignment,
  formatLineupForWhatsApp,
  swapHerrendoppel,
  validateLineup,
  type LineupAssignment,
} from '../../utils/lineupRules';

interface LineupPlannerPanelProps {
  team?: Team;
  roster?: TeamRoster;
  allTeams: Team[];
  rostersByTeamId: Map<string, TeamRoster>;
  teamTies: Tie[];
  isArchivedSeason: boolean;
  isCaptainUnlocked: boolean;
  onUnlockCaptain: (teamId: string) => void;
  onApplyToTie: (tie: Tie) => Promise<void>;
}

const DATE_FMT = new Intl.DateTimeFormat('de-DE', {
  weekday: 'short',
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

export function LineupPlannerPanel({
  team,
  roster,
  allTeams,
  rostersByTeamId,
  teamTies,
  isArchivedSeason,
  isCaptainUnlocked,
  onUnlockCaptain,
  onApplyToTie,
}: LineupPlannerPanelProps) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [includeLowerSubs, setIncludeLowerSubs] = useState(false);
  const [includeInactive, setIncludeInactive] = useState(false);
  const [assignment, setAssignment] = useState<LineupAssignment>(() =>
    createEmptyLineupAssignment(),
  );
  const [targetTieId, setTargetTieId] = useState<string>('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);

  const ownMen = useMemo(() => roster?.men ?? [], [roster?.men]);
  const ownWomen = useMemo(() => roster?.women ?? [], [roster?.women]);

  const lowerTeamPlayers = useMemo(() => {
    if (!team) return { men: [] as RankedRosterEntry[], women: [] as RankedRosterEntry[] };
    const men: RankedRosterEntry[] = [];
    const women: RankedRosterEntry[] = [];
    for (const t of allTeams
      .filter(
        (item) =>
          item.category === team.category && item.number > team.number,
      )
      .sort((a, b) => a.number - b.number)) {
      const r = rostersByTeamId.get(t.id);
      if (!r) continue;
      men.push(...r.men.filter((p) => includeInactive || p.aktiv));
      women.push(...r.women.filter((p) => includeInactive || p.aktiv));
    }
    return { men, women };
  }, [team, allTeams, rostersByTeamId, includeInactive]);

  const visibleOwnMen = useMemo(
    () => ownMen.filter((p) => includeInactive || p.aktiv),
    [ownMen, includeInactive],
  );
  const visibleOwnWomen = useMemo(
    () => ownWomen.filter((p) => includeInactive || p.aktiv),
    [ownWomen, includeInactive],
  );

  const availablePool = useMemo(() => {
    const map = new Map<string, RankedRosterEntry>();
    for (const p of [...ownMen, ...ownWomen]) map.set(p.id, p);
    for (const p of [...lowerTeamPlayers.men, ...lowerTeamPlayers.women]) {
      map.set(p.id, p);
    }
    return map;
  }, [ownMen, ownWomen, lowerTeamPlayers]);

  // Reset planner state when switching teams/seasons
  useEffect(() => {
    const defaults = new Set<string>();
    const activeMen = ownMen.filter((p) => p.aktiv).slice(0, 4);
    const activeWomen = ownWomen.filter((p) => p.aktiv).slice(0, 2);
    for (const p of [...activeMen, ...activeWomen]) defaults.add(p.id);
    setSelectedIds(defaults);
    setAssignment(createEmptyLineupAssignment());
  }, [team?.id, roster?.season, ownMen, ownWomen]);

  // Prefer upcoming ties for "In Spielbericht übernehmen"
  const editableTies = useMemo(() => {
    const upcoming = teamTies.filter(
      (t) => t.status === 'scheduled' || t.status === 'live',
    );
    const list = upcoming.length > 0 ? upcoming : teamTies;
    return [...list].sort(
      (a, b) =>
        new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime(),
    );
  }, [teamTies]);

  useEffect(() => {
    if (!editableTies.some((t) => t.id === targetTieId)) {
      setTargetTieId(editableTies[0]?.id ?? '');
    }
  }, [editableTies, targetTieId]);

  const checkedInMen = useMemo(
    () =>
      Array.from(selectedIds)
        .map((id) => availablePool.get(id))
        .filter((p): p is RankedRosterEntry => Boolean(p && p.gender === 'M'))
        .sort((a, b) => a.vrlRank - b.vrlRank || a.teamNumber - b.teamNumber),
    [selectedIds, availablePool],
  );

  const checkedInWomen = useMemo(
    () =>
      Array.from(selectedIds)
        .map((id) => availablePool.get(id))
        .filter((p): p is RankedRosterEntry => Boolean(p && p.gender === 'F'))
        .sort((a, b) => a.vrlRank - b.vrlRank || a.teamNumber - b.teamNumber),
    [selectedIds, availablePool],
  );

  const validation = useMemo(
    () => validateLineup(assignment, team?.number ?? 1),
    [assignment, team?.number],
  );

  const showToast = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(null), 4000);
  };

  const toggleCheckIn = (player: RankedRosterEntry) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(player.id)) {
        next.delete(player.id);
        setAssignment((prevAssign) => {
          const updated: LineupAssignment = { ...prevAssign };
          for (const code of DISCIPLINE_ORDER) {
            updated[code] = prevAssign[code].map((entry) =>
              entry?.id === player.id ? null : entry,
            );
          }
          return updated;
        });
      } else {
        next.add(player.id);
      }
      return next;
    });
  };

  const handleSlotChange = (
    code: StandardDisciplineCode,
    slotIdx: number,
    playerId: string,
  ) => {
    const picked = playerId ? (availablePool.get(playerId) ?? null) : null;
    setAssignment((prev) => {
      const nextSlots = [...prev[code]];
      nextSlots[slotIdx] = picked;
      return { ...prev, [code]: nextSlots };
    });
  };

  const handleSelectDefaults = () => {
    const defaults = new Set<string>();
    for (const p of ownMen.filter((x) => x.aktiv).slice(0, 4)) defaults.add(p.id);
    for (const p of ownWomen.filter((x) => x.aktiv).slice(0, 2)) defaults.add(p.id);
    setSelectedIds(defaults);
  };

  const handleClearAll = () => {
    setSelectedIds(new Set());
    setAssignment(createEmptyLineupAssignment());
  };

  const handleAutoSort = () => {
    setAssignment((prev) => autoSortLineup(prev));
    showToast('HD und HE automatisch nach BLV-NRW-Rangliste sortiert.');
  };

  const handleSwapHd = () => {
    setAssignment((prev) => swapHerrendoppel(prev));
    showToast('1. HD und 2. HD getauscht.');
  };

  const handleCopyWhatsApp = async () => {
    if (!team) return;
    const selectedTie = editableTies.find((t) => t.id === targetTieId);
    const text = formatLineupForWhatsApp({
      teamName: team.name,
      opponentName: selectedTie?.opponentName,
      matchDateLabel: selectedTie
        ? DATE_FMT.format(new Date(selectedTie.scheduledAt))
        : undefined,
      assignment,
      validation,
    });
    try {
      await navigator.clipboard.writeText(text);
      showToast('Aufstellung für WhatsApp in die Zwischenablage kopiert!');
    } catch {
      window.prompt('Text für WhatsApp kopieren:', text);
    }
  };

  const handleApplyToMatch = async () => {
    const selectedTie = editableTies.find((t) => t.id === targetTieId);
    if (!selectedTie || !team) return;
    setApplying(true);
    try {
      const baseDisciplines = createEmptyDisciplines().map(
        (empty) =>
          selectedTie.disciplines.find((d) => d.code === empty.code) ?? empty,
      );
      const nextDisciplines = applyAssignmentToDisciplines(
        baseDisciplines,
        assignment,
        selectedTie.isHome,
      );
      await onApplyToTie({
        ...selectedTie,
        disciplines: nextDisciplines,
      });
      showToast(
        `Aufstellung in Spielbericht übernommen (${selectedTie.opponentName}).`,
      );
    } finally {
      setApplying(false);
    }
  };

  if (!team || (ownMen.length === 0 && ownWomen.length === 0)) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white py-12 text-center dark:border-slate-700 dark:bg-[#111827]">
        <Users
          className="h-7 w-7 text-slate-300 dark:text-slate-600"
          aria-hidden="true"
        />
        <p className="mt-2 text-sm font-semibold text-slate-700 dark:text-slate-300">
          Kein Kader für den Aufstellungs-Planer verfügbar
        </p>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          Für {team?.name ?? 'diese Mannschaft'} liegt aktuell keine VRL-Meldeliste
          vor.
        </p>
      </div>
    );
  }

  const renderCheckInChips = (
    list: RankedRosterEntry[],
    labelPrefix?: string,
  ) => (
    <div className="flex flex-wrap gap-1.5">
      {list.map((p) => {
        const checked = selectedIds.has(p.id);
        return (
          <button
            key={p.id}
            type="button"
            aria-pressed={checked}
            onClick={() => toggleCheckIn(p)}
            className={`press-scale touch-manipulation inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold transition-colors ${
              checked
                ? 'border-bvm-crimson bg-bvm-crimson text-white shadow-2xs dark:border-bvm-crimson-dark dark:bg-bvm-crimson-dark'
                : 'border-slate-200 bg-white text-slate-800 hover:border-slate-400 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
            }`}
          >
            <span
              className={`tabular-nums rounded px-1 py-0.5 text-[10px] font-black ${
                checked
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {p.rangCode}
            </span>
            <span>{p.name}</span>
            {labelPrefix && (
              <span className="text-[10px] opacity-75">{labelPrefix}</span>
            )}
            {!p.aktiv && (
              <span className="rounded bg-amber-200/80 px-1 text-[9px] font-black text-amber-950">
                inaktiv
              </span>
            )}
          </button>
        );
      })}
    </div>
  );

  const hdComp = validation.hdComparison;
  const hdCardTone =
    hdComp.status === 'swapped_error'
      ? 'border-rose-300 bg-rose-50 dark:border-rose-800 dark:bg-rose-950/40'
      : hdComp.status === 'equal'
        ? 'border-sky-300 bg-sky-50 dark:border-sky-800 dark:bg-sky-950/40'
        : hdComp.status === 'valid'
          ? 'border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/40'
          : 'border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900/50';

  const getPoolForSlot = (code: StandardDisciplineCode, slotIdx: number): RankedRosterEntry[] => {
    if (code === 'GD') {
      return slotIdx === 0 ? checkedInMen : checkedInWomen;
    }
    const meta = DISCIPLINE_META[code];
    return meta.allowedGenders.includes('m') ? checkedInMen : checkedInWomen;
  };

  return (
    <div className="space-y-4">
      {feedback && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200"
        >
          {feedback}
        </div>
      )}

      {/* Step 1: Squad Check-In */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-bvm-crimson dark:text-bvm-crimson-accent">
              Schritt 1
            </span>
            <h2 className="text-base font-black text-slate-950 dark:text-white">
              Wer ist dabei?
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Verfügbare Spielerinnen und Spieler von {team.name} antippen.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`tabular-nums rounded-full px-3 py-1 text-xs font-extrabold ${
                checkedInMen.length >= 4
                  ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/70 dark:text-emerald-300'
                  : 'bg-amber-100 text-amber-900 dark:bg-amber-950/70 dark:text-amber-300'
              }`}
            >
              Herren: {checkedInMen.length}/4{checkedInMen.length >= 4 ? ' ✓' : ''}
            </span>
            <span
              className={`tabular-nums rounded-full px-3 py-1 text-xs font-extrabold ${
                checkedInWomen.length >= 2
                  ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/70 dark:text-emerald-300'
                  : 'bg-amber-100 text-amber-900 dark:bg-amber-950/70 dark:text-amber-300'
              }`}
            >
              Damen: {checkedInWomen.length}/2{checkedInWomen.length >= 2 ? ' ✓' : ''}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSelectDefaults}
            className="touch-manipulation rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            Stammkräfte (4H/2D) wählen
          </button>
          <button
            type="button"
            onClick={handleClearAll}
            className="touch-manipulation rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
          >
            Auswahl leeren
          </button>
          <button
            type="button"
            role="switch"
            aria-checked={includeInactive}
            onClick={() => setIncludeInactive((prev) => !prev)}
            className={`touch-manipulation rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
              includeInactive
                ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200'
                : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
            }`}
          >
            Inaktive anzeigen
          </button>
          {(lowerTeamPlayers.men.length > 0 ||
            lowerTeamPlayers.women.length > 0) && (
            <button
              type="button"
              role="switch"
              aria-checked={includeLowerSubs}
              onClick={() => setIncludeLowerSubs((prev) => !prev)}
              className={`touch-manipulation rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                includeLowerSubs
                  ? 'border-sky-300 bg-sky-50 text-sky-900 dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-200'
                  : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
              }`}
            >
              Ersatz aus unterer Mannschaft
            </button>
          )}
        </div>

        <div className="space-y-3">
          <div>
            <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Herren ({team.shortName})
            </div>
            {renderCheckInChips(visibleOwnMen)}
          </div>
          <div>
            <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Damen ({team.shortName})
            </div>
            {renderCheckInChips(visibleOwnWomen)}
          </div>

          {includeLowerSubs &&
            (lowerTeamPlayers.men.length > 0 ||
              lowerTeamPlayers.women.length > 0) && (
              <div className="space-y-2.5 rounded-xl border border-sky-200/80 bg-sky-50/50 p-3 dark:border-sky-900/70 dark:bg-sky-950/20">
                <div className="text-[11px] font-bold uppercase tracking-wider text-sky-900 dark:text-sky-300">
                  Ersatzspieler aus tieferen BVM-Teams
                </div>
                {lowerTeamPlayers.men.length > 0 && (
                  <div>
                    <div className="mb-1 text-[10px] font-bold text-slate-500">
                      Herren
                    </div>
                    {renderCheckInChips(lowerTeamPlayers.men)}
                  </div>
                )}
                {lowerTeamPlayers.women.length > 0 && (
                  <div>
                    <div className="mb-1 text-[10px] font-bold text-slate-500">
                      Damen
                    </div>
                    {renderCheckInChips(lowerTeamPlayers.women)}
                  </div>
                )}
              </div>
            )}
        </div>
      </section>

      {/* Step 2: Live HD Comparison + 8 Discipline Selectors */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-bvm-crimson dark:text-bvm-crimson-accent">
              Schritt 2
            </span>
            <h2 className="text-base font-black text-slate-950 dark:text-white">
              8 Disziplinen besetzen
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Prüft live die offizielle BLV-NRW Platzziffernsumme (1. HD / 2. HD)
              und Einzel-Reihenfolge (1.–3. HE).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSwapHd}
              className="press-scale touch-manipulation inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
              <span>1. HD ↔ 2. HD tauschen</span>
            </button>
            <button
              type="button"
              onClick={handleAutoSort}
              className="press-scale touch-manipulation inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-slate-950 px-3.5 text-xs font-bold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-100"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Auto-Sortieren (HD &amp; HE)</span>
            </button>
          </div>
        </div>

        {/* Live HD Sum Comparison Card */}
        <div
          data-testid="hd-sum-comparison"
          className={`rounded-xl border p-3.5 transition-colors ${hdCardTone}`}
        >
          <div className="grid gap-2.5 sm:grid-cols-2">
            {([
              ['1. HD', hdComp.hd1Players, hdComp.hd1Sum],
              ['2. HD', hdComp.hd2Players, hdComp.hd2Sum],
            ] as const).map(([label, pair, sum]) => (
              <div
                key={label}
                className="flex items-center justify-between gap-2 rounded-lg bg-white/80 px-3 py-2 ring-1 ring-slate-200/70 dark:bg-slate-950/60 dark:ring-slate-800"
              >
                <div className="min-w-0">
                  <div className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {label}
                  </div>
                  <div className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                    {pair
                      .map((p) => (p ? `${p.firstName} (${p.rangCode})` : 'offen'))
                      .join(' + ')}
                  </div>
                </div>
                <div className="tabular-nums shrink-0 rounded-lg bg-slate-950 px-2.5 py-1 text-xs font-black text-white dark:bg-slate-800">
                  {sum !== null ? `Summe ${sum}` : 'Summe –'}
                </div>
              </div>
            ))}
          </div>
          {hdComp.status === 'swapped_error' && (
            <p className="mt-2 text-xs font-bold text-rose-800 dark:text-rose-200">
              2. HD ({hdComp.hd2Sum}) hat eine niedrigere Platzziffernsumme als
              1. HD ({hdComp.hd1Sum}) — muss getauscht werden!
            </p>
          )}
          {hdComp.status === 'equal' && (
            <p className="mt-2 text-xs font-bold text-sky-900 dark:text-sky-200">
              Gleiche Platzziffernsumme ({hdComp.hd1Sum}) — Reihenfolge 1. HD /
              2. HD frei wählbar.
            </p>
          )}
          {hdComp.status === 'valid' && (
            <p className="mt-2 text-xs font-bold text-emerald-800 dark:text-emerald-200">
              HD-Reihenfolge korrekt: {hdComp.hd1Sum} &lt; {hdComp.hd2Sum}.
            </p>
          )}
        </div>

        {/* 8 Discipline Assignment Grid */}
        <div className="grid gap-3 md:grid-cols-2">
          {DISCIPLINE_ORDER.map((code) => {
            const meta = DISCIPLINE_META[code];
            const slots = assignment[code];
            const hasError = validation.errors.some((i) =>
              i.disciplines.includes(code),
            );
            return (
              <div
                key={code}
                className={`rounded-xl border p-3 transition-colors ${
                  hasError
                    ? 'border-rose-300 bg-rose-50/40 dark:border-rose-800 dark:bg-rose-950/20'
                    : 'border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-900/40'
                }`}
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-slate-950 px-2 py-0.5 text-[11px] font-black text-white dark:bg-slate-800">
                      {meta.shortLabel}
                    </span>
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      {meta.fullLabel}
                    </span>
                  </div>
                  {(code === '1HD' && hdComp.hd1Sum !== null) && (
                    <span className="tabular-nums text-[11px] font-extrabold text-slate-600 dark:text-slate-300">
                      Σ {hdComp.hd1Sum}
                    </span>
                  )}
                  {(code === '2HD' && hdComp.hd2Sum !== null) && (
                    <span className="tabular-nums text-[11px] font-extrabold text-slate-600 dark:text-slate-300">
                      Σ {hdComp.hd2Sum}
                    </span>
                  )}
                </div>

                <div className="space-y-2">
                  {Array.from({ length: meta.playerSlots }, (_, slotIdx) => {
                    const selected = slots[slotIdx] ?? null;
                    const pool = getPoolForSlot(code, slotIdx);
                    const slotLabel =
                      code === 'GD'
                        ? slotIdx === 0
                          ? 'Herr'
                          : 'Dame'
                        : meta.playerSlots === 2
                          ? `Spieler ${slotIdx + 1}`
                          : 'Spieler/in';

                    return (
                      <div key={`${code}-${slotIdx}`}>
                        <label
                          htmlFor={`planner-${code}-${slotIdx}`}
                          className="sr-only"
                        >
                          {meta.shortLabel} {slotLabel}
                        </label>
                        <select
                          id={`planner-${code}-${slotIdx}`}
                          aria-label={`${meta.shortLabel} ${slotLabel}`}
                          value={selected?.id ?? ''}
                          onChange={(e) =>
                            handleSlotChange(code, slotIdx, e.target.value)
                          }
                          className="h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-900 focus:border-bvm-crimson focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        >
                          <option value="">— {slotLabel} wählen —</option>
                          {pool.map((p) => {
                            const used = validation.usageCounts.get(p.id) ?? 0;
                            const flags = [
                              !p.aktiv ? 'inaktiv' : '',
                              p.teamNumber > team.number
                                ? `Team ${p.teamNumber}`
                                : '',
                            ]
                              .filter(Boolean)
                              .join(', ');
                            return (
                              <option key={p.id} value={p.id}>
                                {p.rangCode} · #{p.teamLocalRank} {p.name} (
                                {used}/2){flags ? ` [${flags}]` : ''}
                              </option>
                            );
                          })}
                        </select>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Step 3: Live BLV-NRW Compliance Banner */}
      <section
        data-testid="lineup-compliance-banner"
        className={`rounded-2xl border p-4 ${
          validation.isValid
            ? 'border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/40'
            : 'border-rose-300 bg-rose-50 dark:border-rose-800 dark:bg-rose-950/40'
        }`}
      >
        <div className="flex items-start gap-2.5">
          {validation.isValid ? (
            <CheckCircle2
              className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700 dark:text-emerald-300"
              aria-hidden="true"
            />
          ) : (
            <AlertTriangle
              className="mt-0.5 h-5 w-5 shrink-0 text-rose-700 dark:text-rose-300"
              aria-hidden="true"
            />
          )}
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3
                className={`text-sm font-black ${
                  validation.isValid
                    ? 'text-emerald-950 dark:text-emerald-100'
                    : 'text-rose-950 dark:text-rose-100'
                }`}
              >
                {validation.isValid
                  ? 'Aufstellung regelkonform (BLV-NRW)'
                  : `${validation.errors.length} Aufstellungsfehler erkannt`}
              </h3>
              <span className="tabular-nums rounded-full bg-white/80 px-2.5 py-0.5 text-[11px] font-bold text-slate-700 dark:bg-slate-950/60 dark:text-slate-200">
                {validation.filledSlots}/{validation.totalSlots} Plätze besetzt
              </span>
            </div>

            {validation.issues.length > 0 && (
              <ul className="space-y-1.5 text-xs">
                {validation.issues.map((issue, i) => (
                  <li
                    key={`${issue.code}-${i}`}
                    className={`flex items-start gap-1.5 font-semibold ${
                      issue.severity === 'error'
                        ? 'text-rose-800 dark:text-rose-200'
                        : issue.severity === 'warning'
                          ? 'text-amber-900 dark:text-amber-200'
                          : 'text-sky-900 dark:text-sky-200'
                    }`}
                  >
                    {issue.severity === 'info' ? (
                      <Info
                        className="mt-0.5 h-3.5 w-3.5 shrink-0"
                        aria-hidden="true"
                      />
                    ) : (
                      <AlertTriangle
                        className="mt-0.5 h-3.5 w-3.5 shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    <span>{issue.message}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      {/* Step 4: Actions */}
      <section className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:flex-wrap sm:items-end sm:justify-between sm:p-5 dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex-1 space-y-1.5 sm:min-w-[240px]">
          <label
            htmlFor="planner-target-tie"
            className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
          >
            Ziel-Begegnung (optional für WhatsApp / Spielbericht)
          </label>
          <select
            id="planner-target-tie"
            value={targetTieId}
            onChange={(e) => setTargetTieId(e.target.value)}
            disabled={editableTies.length === 0}
            className="h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-900 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            {editableTies.length === 0 ? (
              <option value="">Keine Begegnungen hinterlegt</option>
            ) : (
              editableTies.map((t) => (
                <option key={t.id} value={t.id}>
                  ST {t.matchday} · {DATE_FMT.format(new Date(t.scheduledAt))} ·{' '}
                  {t.isHome ? 'Heim vs.' : 'Auswärts @'} {t.opponentName}
                </option>
              ))
            )}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopyWhatsApp()}
            className="press-scale touch-manipulation inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 text-xs font-bold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
          >
            <ClipboardCopy className="h-4 w-4" aria-hidden="true" />
            <span>Für WhatsApp kopieren</span>
          </button>

          {!isArchivedSeason &&
            (isCaptainUnlocked ? (
              <button
                type="button"
                disabled={applying || !targetTieId}
                onClick={() => void handleApplyToMatch()}
                className="press-scale touch-manipulation inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-black text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50"
              >
                {applying ? (
                  <Check className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Save className="h-4 w-4" aria-hidden="true" />
                )}
                <span>
                  {applying ? 'Übernehme…' : 'In Spielbericht übernehmen'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onUnlockCaptain(team.id)}
                className="press-scale touch-manipulation inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-bvm-crimson px-4 text-xs font-bold text-white shadow-xs hover:bg-bvm-crimson-hover dark:bg-bvm-crimson-dark dark:hover:bg-red-800"
              >
                <Lock className="h-4 w-4" aria-hidden="true" />
                <span>In Spielbericht übernehmen</span>
              </button>
            ))}
        </div>
      </section>
    </div>
  );
}

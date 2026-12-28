import {
  DISCIPLINE_META,
  DISCIPLINE_ORDER,
  type DisciplineCode,
  type DisciplineMatch,
  type RankedRosterEntry,
  type StandardDisciplineCode,
  type TeamRoster,
} from '../types/domain';

export type LineupRuleSeverity = 'error' | 'warning' | 'info';

export type LineupIssueCode =
  | 'hd_order'
  | 'hd_equal_sum'
  | 'he_order'
  | 'gender_mismatch'
  | 'max_matches_exceeded'
  | 'duplicate_in_pair'
  | 'duplicate_discipline_group'
  | 'inactive_player'
  | 'higher_team_player'
  | 'lower_team_substitute';

export interface LineupIssue {
  code: LineupIssueCode;
  severity: LineupRuleSeverity;
  message: string;
  disciplines: DisciplineCode[];
  playerName?: string;
}

export type LineupAssignment = Record<
  StandardDisciplineCode,
  (RankedRosterEntry | null)[]
>;

export interface HdComparison {
  hd1Players: (RankedRosterEntry | null)[];
  hd2Players: (RankedRosterEntry | null)[];
  hd1Sum: number | null;
  hd2Sum: number | null;
  status: 'incomplete' | 'valid' | 'equal' | 'swapped_error';
}

export interface LineupValidationResult {
  isValid: boolean;
  errors: LineupIssue[];
  warnings: LineupIssue[];
  infos: LineupIssue[];
  issues: LineupIssue[];
  hdComparison: HdComparison;
  usageCounts: Map<string, number>;
  filledSlots: number;
  totalSlots: number;
}

const HE_ORDER: readonly StandardDisciplineCode[] = ['1HE', '2HE', '3HE'] as const;

export function createEmptyLineupAssignment(): LineupAssignment {
  return {
    '1HD': [null, null],
    '2HD': [null, null],
    DD: [null, null],
    '1HE': [null],
    '2HE': [null],
    '3HE': [null],
    DE: [null],
    GD: [null, null],
  };
}

function normalizePlayerName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function lookupRosterPlayerByName(
  rawName: string,
  currentTeamId: string,
  rostersByTeamId: Map<string, TeamRoster>,
  preferredCategory?: 'senioren' | 'jugend',
): RankedRosterEntry | null {
  const target = normalizePlayerName(rawName);
  if (!target) return null;

  const findInRoster = (roster: TeamRoster | undefined): RankedRosterEntry | null => {
    if (!roster) return null;
    for (const p of [...roster.men, ...roster.women]) {
      if (
        normalizePlayerName(p.name) === target ||
        normalizePlayerName(`${p.firstName} ${p.lastName}`) === target ||
        normalizePlayerName(`${p.lastName}, ${p.firstName}`) === target
      ) {
        return p;
      }
    }
    return null;
  };

  const ownMatch = findInRoster(rostersByTeamId.get(currentTeamId));
  if (ownMatch) return ownMatch;

  const sortedOthers = Array.from(rostersByTeamId.entries())
    .filter(([teamId]) => teamId !== currentTeamId)
    .sort(([aId, aRoster], [bId, bRoster]) => {
      if (preferredCategory) {
        const aIsYouth = /-([jsm])\d+$/i.test(aId);
        const bIsYouth = /-([jsm])\d+$/i.test(bId);
        const aMatches = (preferredCategory === 'jugend') === aIsYouth;
        const bMatches = (preferredCategory === 'jugend') === bIsYouth;
        if (aMatches !== bMatches) return aMatches ? -1 : 1;
      }
      const aNum = aRoster.men[0]?.teamNumber ?? aRoster.women[0]?.teamNumber ?? 99;
      const bNum = bRoster.men[0]?.teamNumber ?? bRoster.women[0]?.teamNumber ?? 99;
      if (aNum !== bNum) return aNum - bNum;
      return aId.localeCompare(bId);
    });

  for (const [, roster] of sortedOthers) {
    const match = findInRoster(roster);
    if (match) return match;
  }

  return null;
}

function pairRankSum(
  slots: (RankedRosterEntry | null)[],
): number | null {
  if (slots.length < 2 || !slots[0] || !slots[1]) return null;
  return slots[0].vrlRank + slots[1].vrlRank;
}

function formatPairLabel(slots: (RankedRosterEntry | null)[]): string {
  return slots
    .map((p) => (p ? `${p.name} (${p.rangCode})` : 'offen'))
    .join(' + ');
}

function compareByVrl(a: RankedRosterEntry, b: RankedRosterEntry): number {
  if (a.vrlRank !== b.vrlRank) return a.vrlRank - b.vrlRank;
  if (a.teamNumber !== b.teamNumber) return a.teamNumber - b.teamNumber;
  return a.teamLocalRank - b.teamLocalRank;
}

export function validateLineup(
  assignment: LineupAssignment,
  currentTeamNumber: number,
): LineupValidationResult {
  const issues: LineupIssue[] = [];
  const usageCounts = new Map<string, number>();
  const disciplinesByPlayer = new Map<string, { player: RankedRosterEntry; codes: DisciplineCode[] }>();

  let filledSlots = 0;
  let totalSlots = 0;

  for (const code of DISCIPLINE_ORDER) {
    const meta = DISCIPLINE_META[code];
    const slots = assignment[code] ?? [];
    totalSlots += meta.playerSlots;

    // Track filled slots and duplicates within the same doubles pair
    const pairIds = new Set<string>();
    const gdGenders: ('M' | 'F')[] = [];

    for (let i = 0; i < meta.playerSlots; i++) {
      const p = slots[i] ?? null;
      if (!p) continue;
      filledSlots++;

      const currentCount = usageCounts.get(p.id) ?? 0;
      usageCounts.set(p.id, currentCount + 1);

      const existing = disciplinesByPlayer.get(p.id);
      if (existing) {
        existing.codes.push(code);
      } else {
        disciplinesByPlayer.set(p.id, { player: p, codes: [code] });
      }

      if (meta.playerSlots === 2) {
        if (pairIds.has(p.id)) {
          issues.push({
            code: 'duplicate_in_pair',
            severity: 'error',
            message: `${p.name} darf im ${meta.shortLabel} nicht doppelt aufgestellt werden.`,
            disciplines: [code],
            playerName: p.name,
          });
        }
        pairIds.add(p.id);
      }

      // Rule 3: Gender compatibility
      if (code === 'GD') {
        gdGenders.push(p.gender);
      } else if (
        (code === '1HD' || code === '2HD' || code === '1HE' || code === '2HE' || code === '3HE') &&
        p.gender !== 'M'
      ) {
        issues.push({
          code: 'gender_mismatch',
          severity: 'error',
          message: `Falsches Geschlecht im ${meta.shortLabel}: ${p.name} (${p.rangCode}) ist nicht als Herr gemeldet.`,
          disciplines: [code],
          playerName: p.name,
        });
      } else if ((code === 'DD' || code === 'DE') && p.gender !== 'F') {
        issues.push({
          code: 'gender_mismatch',
          severity: 'error',
          message: `Falsches Geschlecht im ${meta.shortLabel}: ${p.name} (${p.rangCode}) ist nicht als Dame gemeldet.`,
          disciplines: [code],
          playerName: p.name,
        });
      }
    }

    if (code === 'GD' && gdGenders.length === 2 && gdGenders[0] === gdGenders[1]) {
      issues.push({
        code: 'gender_mismatch',
        severity: 'error',
        message: `Gemischtes Doppel (GD) benötigt genau 1 Herr und 1 Dame.`,
        disciplines: ['GD'],
      });
    }
  }

  // Rule 1: Herrendoppel rank-sum rule (official club-wide vrlRank)
  const hd1Players = assignment['1HD'] ?? [null, null];
  const hd2Players = assignment['2HD'] ?? [null, null];
  const hd1Sum = pairRankSum(hd1Players);
  const hd2Sum = pairRankSum(hd2Players);
  let hdStatus: HdComparison['status'] = 'incomplete';

  if (hd1Sum !== null && hd2Sum !== null) {
    if (hd1Sum < hd2Sum) {
      hdStatus = 'valid';
    } else if (hd1Sum > hd2Sum) {
      hdStatus = 'swapped_error';
      issues.push({
        code: 'hd_order',
        severity: 'error',
        message: `Aufstellungsfehler HD: 2. HD (${formatPairLabel(hd2Players)} = Summe ${hd2Sum}) hat eine niedrigere Platzziffernsumme als 1. HD (${formatPairLabel(hd1Players)} = Summe ${hd1Sum}) und muss als 1. HD spielen.`,
        disciplines: ['1HD', '2HD'],
      });
    } else {
      hdStatus = 'equal';
      issues.push({
        code: 'hd_equal_sum',
        severity: 'info',
        message: `Gleiche Platzziffernsumme (${hd1Sum}) — Reihenfolge 1. HD / 2. HD frei wählbar.`,
        disciplines: ['1HD', '2HD'],
      });
    }
  }

  // Rule 2: Herreneinzel ascending vrlRank rule (1. HE < 2. HE < 3. HE)
  const populatedHe: { code: DisciplineCode; player: RankedRosterEntry }[] = [];
  for (const code of HE_ORDER) {
    const p = assignment[code]?.[0] ?? null;
    if (p) populatedHe.push({ code, player: p });
  }
  const reportedHePairs = new Set<string>();
  for (let i = 0; i < populatedHe.length; i++) {
    for (let j = i + 1; j < populatedHe.length; j++) {
      const upper = populatedHe[i]!;
      const lower = populatedHe[j]!;
      if (upper.player.id === lower.player.id) continue;
      if (upper.player.vrlRank > lower.player.vrlRank) {
        const pairKey = `${upper.code}-${lower.code}`;
        if (!reportedHePairs.has(pairKey)) {
          reportedHePairs.add(pairKey);
          issues.push({
            code: 'he_order',
            severity: 'error',
            message: `Aufstellungsfehler HE: ${DISCIPLINE_META[lower.code].shortLabel} (${lower.player.name}, ${lower.player.rangCode}) hat eine niedrigere Ranglisten-Platzziffer als ${DISCIPLINE_META[upper.code].shortLabel} (${upper.player.name}, ${upper.player.rangCode}).`,
            disciplines: [upper.code, lower.code],
            playerName: lower.player.name,
          });
        }
      }
    }
  }

  // Rules 4 & 5: Max 2 matches, no duplicate discipline group, active/team eligibility
  for (const { player, codes } of disciplinesByPlayer.values()) {
    const uniqueCodes = Array.from(new Set(codes));
    const hdCount = codes.filter((c) => c === '1HD' || c === '2HD').length;
    const heCount = codes.filter((c) => c === '1HE' || c === '2HE' || c === '3HE').length;

    if (hdCount >= 2 && codes.includes('1HD') && codes.includes('2HD')) {
      issues.push({
        code: 'duplicate_discipline_group',
        severity: 'error',
        message: `${player.name} darf nicht gleichzeitig im 1. HD und 2. HD aufgestellt werden.`,
        disciplines: ['1HD', '2HD'],
        playerName: player.name,
      });
    }

    const isHeCode = (c: DisciplineCode): c is StandardDisciplineCode =>
      c === '1HE' || c === '2HE' || c === '3HE';
    if (heCount >= 2 && new Set(codes.filter(isHeCode)).size >= 2) {
      const heList = Array.from(new Set(codes.filter(isHeCode)));
      issues.push({
        code: 'duplicate_discipline_group',
        severity: 'error',
        message: `${player.name} darf nicht in mehreren Herreneinzeln gleichzeitig spielen (${heList.map((c) => DISCIPLINE_META[c].shortLabel).join(', ')}).`,
        disciplines: heList,
        playerName: player.name,
      });
    }

    if (uniqueCodes.length > 2) {
      issues.push({
        code: 'max_matches_exceeded',
        severity: 'error',
        message: `${player.name} ist für ${uniqueCodes.length} Spiele eingetragen — maximal 2 Spiele pro Begegnung erlaubt.`,
        disciplines: uniqueCodes,
        playerName: player.name,
      });
    }

    if (!player.aktiv) {
      const noteSuffix = player.bemerkungen.trim()
        ? ` (${player.bemerkungen.trim()})`
        : '';
      issues.push({
        code: 'inactive_player',
        severity: 'warning',
        message: `${player.name} (${player.rangCode}) ist in der Meldeliste als inaktiv markiert${noteSuffix}.`,
        disciplines: uniqueCodes,
        playerName: player.name,
      });
    }

    if (player.teamNumber < currentTeamNumber) {
      issues.push({
        code: 'higher_team_player',
        severity: 'error',
        message: `${player.name} (${player.rangCode}) ist für Mannschaft ${player.teamNumber} gemeldet und darf nicht in Mannschaft ${currentTeamNumber} eingesetzt werden.`,
        disciplines: uniqueCodes,
        playerName: player.name,
      });
    } else if (player.teamNumber > currentTeamNumber) {
      issues.push({
        code: 'lower_team_substitute',
        severity: 'info',
        message: `Ersatzspieler: ${player.name} (${player.rangCode}) aus Mannschaft ${player.teamNumber}.`,
        disciplines: uniqueCodes,
        playerName: player.name,
      });
    }
  }

  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warning');
  const infos = issues.filter((i) => i.severity === 'info');

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
    infos,
    issues,
    hdComparison: {
      hd1Players,
      hd2Players,
      hd1Sum,
      hd2Sum,
      status: hdStatus,
    },
    usageCounts,
    filledSlots,
    totalSlots,
  };
}

export function swapHerrendoppel(
  assignment: LineupAssignment,
): LineupAssignment {
  return {
    ...assignment,
    '1HD': [...assignment['2HD']],
    '2HD': [...assignment['1HD']],
  };
}

export function autoOrderHerrendoppel(
  assignment: LineupAssignment,
): LineupAssignment {
  const hd1Sum = pairRankSum(assignment['1HD']);
  const hd2Sum = pairRankSum(assignment['2HD']);
  if (hd1Sum !== null && hd2Sum !== null && hd2Sum < hd1Sum) {
    return swapHerrendoppel(assignment);
  }
  return assignment;
}

export function autoSortHerreneinzel(
  assignment: LineupAssignment,
): LineupAssignment {
  const occupiedIndices: number[] = [];
  const players: RankedRosterEntry[] = [];

  HE_ORDER.forEach((code, idx) => {
    const p = assignment[code]?.[0] ?? null;
    if (p) {
      occupiedIndices.push(idx);
      players.push(p);
    }
  });

  if (players.length < 2) return assignment;

  const sorted = [...players].sort(compareByVrl);
  const next: LineupAssignment = { ...assignment };
  occupiedIndices.forEach((slotIdx, i) => {
    const code = HE_ORDER[slotIdx]!;
    next[code] = [sorted[i]!];
  });
  return next;
}

export function autoSortLineup(assignment: LineupAssignment): LineupAssignment {
  return autoSortHerreneinzel(autoOrderHerrendoppel(assignment));
}

export function assignmentFromDisciplines(
  disciplines: DisciplineMatch[],
  isHomeBvm: boolean,
  currentTeamId: string,
  rostersByTeamId: Map<string, TeamRoster>,
): LineupAssignment {
  const assignment = createEmptyLineupAssignment();
  const key = isHomeBvm ? 'homePlayers' : 'awayPlayers';

  for (const code of DISCIPLINE_ORDER) {
    const meta = DISCIPLINE_META[code];
    const disc = disciplines.find((d) => d.code === code);
    const names = disc?.[key] ?? [];
    assignment[code] = Array.from({ length: meta.playerSlots }, (_, idx) => {
      const name = names[idx] ?? '';
      return lookupRosterPlayerByName(name, currentTeamId, rostersByTeamId);
    });
  }

  return assignment;
}

export function applyAssignmentToDisciplines(
  disciplines: DisciplineMatch[],
  assignment: LineupAssignment,
  isHomeBvm: boolean,
): DisciplineMatch[] {
  const key = isHomeBvm ? 'homePlayers' : 'awayPlayers';
  const nowIso = new Date().toISOString();

  return DISCIPLINE_ORDER.map((code) => {
    const meta = DISCIPLINE_META[code];
    const existing = disciplines.find((d) => d.code === code);
    const assignedNames = Array.from({ length: meta.playerSlots }, (_, i) =>
      assignment[code]?.[i]?.name ?? '',
    );
    const base: DisciplineMatch = existing ?? {
      code,
      homePlayers: Array.from({ length: meta.playerSlots }, () => ''),
      awayPlayers: Array.from({ length: meta.playerSlots }, () => ''),
      sets: [],
      outcome: 'pending',
    };
    const prev = base[key];
    const changed = JSON.stringify(prev) !== JSON.stringify(assignedNames);
    return {
      ...base,
      [key]: assignedNames,
      ...(changed ? { updatedAt: nowIso } : {}),
    };
  });
}

export function validateDisciplineLineupFromNames(
  disciplines: DisciplineMatch[],
  isHomeBvm: boolean,
  currentTeamNumber: number,
  currentTeamId: string,
  rostersByTeamId: Map<string, TeamRoster>,
): LineupValidationResult {
  const assignment = assignmentFromDisciplines(
    disciplines,
    isHomeBvm,
    currentTeamId,
    rostersByTeamId,
  );
  return validateLineup(assignment, currentTeamNumber);
}

/**
 * Reorders `1. HD`/`2. HD` and `1. HE`/`2. HE`/`3. HE` directly on a
 * `DisciplineMatch[]` array while preserving opponent players, sets, outcomes,
 * and unmapped custom names.
 */
export function applyAutoSortToDisciplines(
  disciplines: DisciplineMatch[],
  isHomeBvm: boolean,
  currentTeamId: string,
  rostersByTeamId: Map<string, TeamRoster>,
): DisciplineMatch[] {
  const bvmKey = isHomeBvm ? 'homePlayers' : 'awayPlayers';
  const nowIso = new Date().toISOString();
  const next = disciplines.map((d) => ({
    ...d,
    homePlayers: [...d.homePlayers],
    awayPlayers: [...d.awayPlayers],
    sets: d.sets.map((s) => ({ ...s })),
  }));

  const findByCode = (code: DisciplineCode) => next.find((d) => d.code === code);
  const hd1 = findByCode('1HD');
  const hd2 = findByCode('2HD');

  if (hd1 && hd2) {
    const p1 = hd1[bvmKey].map((n) =>
      lookupRosterPlayerByName(n, currentTeamId, rostersByTeamId),
    );
    const p2 = hd2[bvmKey].map((n) =>
      lookupRosterPlayerByName(n, currentTeamId, rostersByTeamId),
    );
    const s1 = pairRankSum(p1);
    const s2 = pairRankSum(p2);
    if (s1 !== null && s2 !== null && s2 < s1) {
      const tmp = [...hd1[bvmKey]];
      hd1[bvmKey] = [...hd2[bvmKey]];
      hd2[bvmKey] = tmp;
      hd1.updatedAt = nowIso;
      hd2.updatedAt = nowIso;
    }
  }

  const populatedHeEntries: {
    disc: DisciplineMatch;
    name: string;
    player: RankedRosterEntry;
  }[] = [];

  for (const code of HE_ORDER) {
    const disc = findByCode(code);
    const rawName = disc?.[bvmKey][0] ?? '';
    const resolved = lookupRosterPlayerByName(
      rawName,
      currentTeamId,
      rostersByTeamId,
    );
    if (disc && rawName.trim() && resolved) {
      populatedHeEntries.push({ disc, name: rawName, player: resolved });
    }
  }

  if (populatedHeEntries.length >= 2) {
    const sorted = [...populatedHeEntries].sort((a, b) =>
      compareByVrl(a.player, b.player),
    );
    populatedHeEntries.forEach((entry, idx) => {
      const nextName = sorted[idx]!.name;
      if (entry.disc[bvmKey][0] !== nextName) {
        entry.disc[bvmKey] = [nextName];
        entry.disc.updatedAt = nowIso;
      }
    });
  }

  return next;
}

export function formatLineupForWhatsApp(params: {
  teamName: string;
  opponentName?: string;
  matchDateLabel?: string;
  assignment: LineupAssignment;
  validation: LineupValidationResult;
}): string {
  const { teamName, opponentName, matchDateLabel, assignment, validation } =
    params;

  const lines: string[] = [];
  lines.push(`*Aufstellung ${teamName}*`);
  if (opponentName || matchDateLabel) {
    lines.push(
      [opponentName ? `vs. ${opponentName}` : '', matchDateLabel ?? '']
        .filter(Boolean)
        .join(' · '),
    );
  }
  lines.push('');

  for (const code of DISCIPLINE_ORDER) {
    const meta = DISCIPLINE_META[code];
    const slots = assignment[code] ?? [];
    const filled = slots.map((p) => (p ? `${p.name} (${p.rangCode})` : '—'));
    let line = `${meta.shortLabel}: ${filled.join(' / ')}`;
    if (code === '1HD' && validation.hdComparison.hd1Sum !== null) {
      line += ` [Summe ${validation.hdComparison.hd1Sum}]`;
    }
    if (code === '2HD' && validation.hdComparison.hd2Sum !== null) {
      line += ` [Summe ${validation.hdComparison.hd2Sum}]`;
    }
    lines.push(line);
  }

  lines.push('');
  if (validation.isValid) {
    lines.push('✓ Aufstellung regelkonform (BLV-NRW)');
  } else {
    lines.push(
      `⚠ ${validation.errors.length} Regelhinweis(e) prüfen`,
    );
  }

  return lines.join('\n');
}

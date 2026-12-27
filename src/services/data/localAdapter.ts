import {
  ClubConfigSchema,
  TeamArraySchema,
  TieArraySchema,
  VenueArraySchema,
} from '../../domain/schemas';
import type {
  DisciplineCode,
  DisciplineMatch,
  Tie,
} from '../../types/domain';
import type {
  DataAdapter,
  ImportResult,
  LeagueDataset,
  SyncStatus,
} from '../../types/sync';

export const TIE_OVERRIDES_STORAGE_KEY = 'bvm_liga_v1_tie_overrides';

function resolveDataUrl(filename: string): string {
  const base =
    typeof document !== 'undefined' && document.baseURI
      ? document.baseURI
      : 'http://localhost/';
  return new URL(`data/${filename}`, base).toString();
}

async function fetchJsonValidated<T>(
  filename: string,
  parser: { parse: (input: unknown) => T },
): Promise<T> {
  const response = await fetch(resolveDataUrl(filename), {
    cache: 'no-cache',
  });
  if (!response.ok) {
    throw new Error(`Konnte ${filename} nicht laden (HTTP ${response.status}).`);
  }
  const json: unknown = await response.json();
  return parser.parse(json);
}

export function readLocalOverrides(): Record<string, Tie> {
  try {
    const raw = localStorage.getItem(TIE_OVERRIDES_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      localStorage.removeItem(TIE_OVERRIDES_STORAGE_KEY);
      return {};
    }
    const entries = Object.values(parsed as Record<string, unknown>);
    const validTies = TieArraySchema.safeParse(entries);
    if (!validTies.success) {
      // Recover gracefully from corrupted overrides without crashing
      localStorage.removeItem(TIE_OVERRIDES_STORAGE_KEY);
      return {};
    }
    const map: Record<string, Tie> = {};
    for (const tie of validTies.data) {
      map[tie.id] = tie;
    }
    return map;
  } catch {
    try {
      localStorage.removeItem(TIE_OVERRIDES_STORAGE_KEY);
    } catch {
      // Ignore storage access failure
    }
    return {};
  }
}

export function writeLocalOverrides(overrides: Record<string, Tie>): void {
  try {
    if (Object.keys(overrides).length === 0) {
      localStorage.removeItem(TIE_OVERRIDES_STORAGE_KEY);
    } else {
      localStorage.setItem(
        TIE_OVERRIDES_STORAGE_KEY,
        JSON.stringify(overrides),
      );
    }
  } catch {
    // Ignore storage quota / private mode failures
  }
}

/**
 * Merges baseline seed ties with local overrides.
 * An override wins when its `revision` is greater than or equal to the seed's
 * revision (or its `updatedAt` timestamp is newer).
 */
export function mergeTiesWithOverrides(
  seedTies: Tie[],
  overrides: Record<string, Tie>,
): Tie[] {
  const merged = new Map<string, Tie>();
  for (const seed of seedTies) {
    const override = overrides[seed.id];
    if (!override) {
      merged.set(seed.id, seed);
      continue;
    }
    const overrideTime = new Date(override.updatedAt).getTime();
    const seedTime = new Date(seed.updatedAt).getTime();
    if (
      override.revision > seed.revision ||
      (override.revision === seed.revision && overrideTime >= seedTime)
    ) {
      merged.set(seed.id, override);
    } else {
      merged.set(seed.id, seed);
    }
  }

  // Also include custom ties imported locally that don't exist in seed
  for (const [id, override] of Object.entries(overrides)) {
    if (!merged.has(id)) {
      merged.set(id, override);
    }
  }

  return Array.from(merged.values()).sort(
    (a, b) =>
      new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime(),
  );
}

export class LocalStorageAdapter implements DataAdapter {
  readonly mode = 'local' as const;
  private listeners = new Set<(ties: Tie[], status: SyncStatus) => void>();
  private latestSeedTies: Tie[] = [];

  async loadDataset(): Promise<LeagueDataset> {
    const [clubConfig, venues, teams, seedTies] = await Promise.all([
      fetchJsonValidated('club-config.json', ClubConfigSchema),
      fetchJsonValidated('venues.json', VenueArraySchema),
      fetchJsonValidated('teams.json', TeamArraySchema),
      fetchJsonValidated('ties.json', TieArraySchema),
    ]);
    this.latestSeedTies = seedTies;
    const overrides = readLocalOverrides();
    const ties = mergeTiesWithOverrides(seedTies, overrides);
    return { clubConfig, venues, teams, ties };
  }

  subscribeTies(
    seedTies: Tie[],
    onUpdate: (ties: Tie[], status: SyncStatus) => void,
  ): () => void {
    this.latestSeedTies = seedTies;
    this.listeners.add(onUpdate);
    const overrides = readLocalOverrides();
    const hasOverrides = Object.keys(overrides).length > 0;
    onUpdate(
      mergeTiesWithOverrides(seedTies, overrides),
      hasOverrides ? 'saved_local' : 'idle',
    );
    return () => {
      this.listeners.delete(onUpdate);
    };
  }

  private emit(status: SyncStatus): void {
    const overrides = readLocalOverrides();
    const merged = mergeTiesWithOverrides(this.latestSeedTies, overrides);
    for (const listener of this.listeners) {
      listener(merged, status);
    }
  }

  async saveTie(tie: Tie): Promise<{ tie: Tie; status: SyncStatus }> {
    const nextTie: Tie = {
      ...tie,
      revision: tie.revision + 1,
      updatedAt: new Date().toISOString(),
      lockedByCaptain: true,
      syncSource: 'local',
    };
    const overrides = readLocalOverrides();
    overrides[nextTie.id] = nextTie;
    writeLocalOverrides(overrides);
    this.emit('saved_local');
    return { tie: nextTie, status: 'saved_local' };
  }

  async saveDiscipline(
    tie: Tie,
    disciplineCode: DisciplineCode,
    discipline: DisciplineMatch,
  ): Promise<{ tie: Tie; status: SyncStatus }> {
    const nowIso = new Date().toISOString();
    const updatedDisciplines = tie.disciplines.map((d) =>
      d.code === disciplineCode ? { ...discipline, updatedAt: nowIso } : d,
    );
    const exists = updatedDisciplines.some((d) => d.code === disciplineCode);
    if (!exists) {
      updatedDisciplines.push({ ...discipline, updatedAt: nowIso });
    }
    return this.saveTie({
      ...tie,
      disciplines: updatedDisciplines,
    });
  }

  exportTiesJson(ties: Tie[]): string {
    return JSON.stringify(ties, null, 2);
  }

  async importTiesJson(
    rawJson: string,
    existingTies: Tie[],
  ): Promise<{ result: ImportResult; ties: Tie[] }> {
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawJson);
    } catch {
      return {
        result: {
          ok: false,
          importedCount: 0,
          skippedCount: 0,
          error: 'Ungültige JSON-Datei: Syntax konnte nicht gelesen werden.',
        },
        ties: existingTies,
      };
    }

    const validation = TieArraySchema.safeParse(parsed);
    if (!validation.success) {
      const firstIssue = validation.error.issues[0];
      const pathStr = firstIssue?.path.join('.') ?? 'root';
      return {
        result: {
          ok: false,
          importedCount: 0,
          skippedCount: 0,
          error: `Schema-Fehler (${pathStr}): ${firstIssue?.message ?? 'Ungültige Struktur.'}`,
        },
        ties: existingTies,
      };
    }

    const overrides = readLocalOverrides();
    let importedCount = 0;
    const skippedCount = 0;

    for (const incoming of validation.data) {
      // Preserve 100% of validated ties (including scheduled and walkover ties)
      overrides[incoming.id] = {
        ...incoming,
        lockedByCaptain: true,
        syncSource: 'local',
      };
      importedCount++;
    }

    writeLocalOverrides(overrides);
    const baseline =
      this.latestSeedTies.length > 0 ? this.latestSeedTies : existingTies;
    const merged = mergeTiesWithOverrides(baseline, overrides);
    this.emit('saved_local');
    return {
      result: { ok: true, importedCount, skippedCount },
      ties: merged,
    };
  }

  async resetLocalOverrides(): Promise<void> {
    writeLocalOverrides({});
    this.emit('idle');
  }

  getPendingCount(): number {
    return 0;
  }
}

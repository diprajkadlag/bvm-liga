import {
  ClubConfigSchema,
  HallArraySchema,
  SeasonManifestArraySchema,
  TeamArraySchema,
  TeamRosterArraySchema,
  TeamStandingsArraySchema,
  TieArraySchema,
  VenueArraySchema,
} from '../../domain/schemas';
import type {
  DisciplineCode,
  DisciplineMatch,
  Hall,
  SeasonManifestEntry,
  SeasonStatus,
  Team,
  TeamRoster,
  Tie,
  Venue,
} from '../../types/domain';
import type {
  DataAdapter,
  ImportResult,
  LeagueDataset,
  SyncStatus,
} from '../../types/sync';
import { resolveFetchUrl } from '../../utils/assetUrl';

export const DEFAULT_SEASON_ID = '2026-27';
const LEGACY_OVERRIDES_STORAGE_KEY = 'bvm_liga_v1_tie_overrides';

export function getSeasonStorageKey(
  seasonId: string = DEFAULT_SEASON_ID,
): string {
  return `bvm_liga_data_${seasonId}`;
}

export const TIE_OVERRIDES_STORAGE_KEY = getSeasonStorageKey(DEFAULT_SEASON_ID);

export const DEFAULT_SEASON_MANIFEST: SeasonManifestEntry[] = [
  {
    id: DEFAULT_SEASON_ID,
    label: 'Saison 2026/27',
    shortLabel: '2026/27',
    status: 'active',
  },
];

async function fetchJsonValidated<T>(
  relativePath: string,
  parser: { parse: (input: unknown) => T },
): Promise<T> {
  const response = await fetch(resolveFetchUrl(relativePath), {
    cache: 'no-cache',
  });
  if (!response.ok) {
    throw new Error(
      `Konnte ${relativePath} nicht laden (HTTP ${response.status}).`,
    );
  }
  const json: unknown = await response.json();
  return parser.parse(json);
}

async function fetchOptionalJsonValidated<T>(
  relativePath: string,
  parser: { parse: (input: unknown) => T },
): Promise<T | null> {
  try {
    const response = await fetch(resolveFetchUrl(relativePath), {
      cache: 'no-cache',
    });
    if (!response.ok) return null;
    const json: unknown = await response.json();
    return parser.parse(json);
  } catch {
    return null;
  }
}

export function readLocalOverrides(
  seasonId: string = DEFAULT_SEASON_ID,
): Record<string, Tie> {
  try {
    const key = getSeasonStorageKey(seasonId);
    let raw = localStorage.getItem(key);

    // One-time transparent migration from legacy un-namespaced key into 2026-27
    if (!raw && seasonId === DEFAULT_SEASON_ID) {
      const legacyRaw = localStorage.getItem(LEGACY_OVERRIDES_STORAGE_KEY);
      if (legacyRaw) {
        raw = legacyRaw;
        localStorage.setItem(key, legacyRaw);
        localStorage.removeItem(LEGACY_OVERRIDES_STORAGE_KEY);
      }
    }

    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      localStorage.removeItem(key);
      return {};
    }
    const entries = Object.values(parsed as Record<string, unknown>);
    const validTies = TieArraySchema.safeParse(entries);
    if (!validTies.success) {
      // Recover gracefully from corrupted overrides without crashing
      localStorage.removeItem(key);
      return {};
    }
    const map: Record<string, Tie> = {};
    for (const tie of validTies.data) {
      map[tie.id] = tie;
    }
    return map;
  } catch {
    try {
      localStorage.removeItem(getSeasonStorageKey(seasonId));
    } catch {
      // Ignore storage access failure
    }
    return {};
  }
}

export function writeLocalOverrides(
  overrides: Record<string, Tie>,
  seasonId: string = DEFAULT_SEASON_ID,
): void {
  try {
    const key = getSeasonStorageKey(seasonId);
    if (Object.keys(overrides).length === 0) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, JSON.stringify(overrides));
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

function assertEditableSeason(seasonStatus: SeasonStatus): void {
  if (seasonStatus === 'archived') {
    throw new Error('Archivierte Saisons sind schreibgeschützt.');
  }
}

function deriveRostersFromTeams(teams: Team[]): TeamRoster[] {
  return teams.map((team) => ({
    teamId: team.id,
    season: team.season,
    men: team.roster
      .filter((p) => p.gender === 'm')
      .sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999))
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
      .sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999))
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
  }));
}

function mergeVenuesAndHalls(
  venues: Venue[],
  optionalHalls: Hall[] | null,
): Hall[] {
  const byId = new Map<string, Hall>();
  for (const v of venues) {
    byId.set(v.id, { ...v });
  }
  for (const h of optionalHalls ?? []) {
    const base = byId.get(h.id);
    byId.set(h.id, base ? { ...base, ...h } : { ...h });
  }
  return Array.from(byId.values());
}

export class LocalStorageAdapter implements DataAdapter {
  readonly mode = 'local' as const;
  private listeners = new Set<(ties: Tie[], status: SyncStatus) => void>();
  private latestSeedBySeason = new Map<string, Tie[]>();
  private activeSeasonId: string = DEFAULT_SEASON_ID;
  private cachedSeasons: SeasonManifestEntry[] | null = null;

  async loadSeasons(): Promise<SeasonManifestEntry[]> {
    const loaded = await fetchOptionalJsonValidated(
      'data/seasons.json',
      SeasonManifestArraySchema,
    );
    const seasons = loaded ?? DEFAULT_SEASON_MANIFEST;
    this.cachedSeasons = seasons;
    return seasons;
  }

  private resolveSeasonEntry(
    seasons: SeasonManifestEntry[],
    requestedId?: string,
  ): SeasonManifestEntry {
    if (requestedId) {
      const found = seasons.find((s) => s.id === requestedId);
      if (found) return found;
    }
    return seasons.find((s) => s.status === 'active') ?? seasons[0]!;
  }

  async loadDataset(seasonId?: string): Promise<LeagueDataset> {
    const seasons = this.cachedSeasons ?? (await this.loadSeasons());
    const season = this.resolveSeasonEntry(seasons, seasonId);
    const targetId = season.id;

    const clubConfig = await fetchJsonValidated(
      'data/club-config.json',
      ClubConfigSchema,
    );

    const [rawVenues, teams, seedTies, rawStandings, rawRosters, rawHalls] =
      await Promise.all([
        fetchJsonValidated(`data/${targetId}/venues.json`, VenueArraySchema),
        fetchJsonValidated(`data/${targetId}/teams.json`, TeamArraySchema),
        fetchJsonValidated(`data/${targetId}/ties.json`, TieArraySchema),
        fetchOptionalJsonValidated(
          `data/${targetId}/standings.json`,
          TeamStandingsArraySchema,
        ),
        fetchOptionalJsonValidated(
          `data/${targetId}/rosters.json`,
          TeamRosterArraySchema,
        ),
        fetchOptionalJsonValidated(
          `data/${targetId}/halls.json`,
          HallArraySchema,
        ),
      ]);

    const halls = mergeVenuesAndHalls(rawVenues, rawHalls);
    const rosters = rawRosters ?? deriveRostersFromTeams(teams);
    const standings = rawStandings ?? [];

    this.activeSeasonId = targetId;
    this.latestSeedBySeason.set(targetId, seedTies);

    const overrides =
      season.status === 'archived' ? {} : readLocalOverrides(targetId);
    const ties = mergeTiesWithOverrides(seedTies, overrides);
    return {
      clubConfig,
      seasons,
      season,
      seasonId: targetId,
      venues: halls,
      halls,
      teams,
      ties,
      standings,
      rosters,
    };
  }

  subscribeTies(
    seedTies: Tie[],
    onUpdate: (ties: Tie[], status: SyncStatus) => void,
    _onError?: (err: Error) => void,
    seasonId: string = this.activeSeasonId,
    seasonStatus: SeasonStatus = 'active',
  ): () => void {
    this.activeSeasonId = seasonId;
    this.latestSeedBySeason.set(seasonId, seedTies);
    this.listeners.add(onUpdate);
    const overrides =
      seasonStatus === 'archived' ? {} : readLocalOverrides(seasonId);
    const hasOverrides = Object.keys(overrides).length > 0;
    onUpdate(
      mergeTiesWithOverrides(seedTies, overrides),
      hasOverrides ? 'saved_local' : 'idle',
    );
    return () => {
      this.listeners.delete(onUpdate);
    };
  }

  private emit(status: SyncStatus, seasonId: string): void {
    const seed = this.latestSeedBySeason.get(seasonId) ?? [];
    const overrides = readLocalOverrides(seasonId);
    const merged = mergeTiesWithOverrides(seed, overrides);
    for (const listener of this.listeners) {
      listener(merged, status);
    }
  }

  async saveTie(
    tie: Tie,
    seasonId: string = this.activeSeasonId,
    seasonStatus: SeasonStatus = 'active',
  ): Promise<{ tie: Tie; status: SyncStatus }> {
    assertEditableSeason(seasonStatus);
    const nextTie: Tie = {
      ...tie,
      revision: tie.revision + 1,
      updatedAt: new Date().toISOString(),
      lockedByCaptain: true,
      syncSource: 'local',
    };
    const overrides = readLocalOverrides(seasonId);
    overrides[nextTie.id] = nextTie;
    writeLocalOverrides(overrides, seasonId);
    this.emit('saved_local', seasonId);
    return { tie: nextTie, status: 'saved_local' };
  }

  async saveDiscipline(
    tie: Tie,
    disciplineCode: DisciplineCode,
    discipline: DisciplineMatch,
    seasonId: string = this.activeSeasonId,
    seasonStatus: SeasonStatus = 'active',
  ): Promise<{ tie: Tie; status: SyncStatus }> {
    assertEditableSeason(seasonStatus);
    const nowIso = new Date().toISOString();
    const updatedDisciplines = tie.disciplines.map((d) =>
      d.code === disciplineCode ? { ...discipline, updatedAt: nowIso } : d,
    );
    const exists = updatedDisciplines.some((d) => d.code === disciplineCode);
    if (!exists) {
      updatedDisciplines.push({ ...discipline, updatedAt: nowIso });
    }
    return this.saveTie(
      {
        ...tie,
        disciplines: updatedDisciplines,
      },
      seasonId,
      seasonStatus,
    );
  }

  exportTiesJson(ties: Tie[]): string {
    return JSON.stringify(ties, null, 2);
  }

  async importTiesJson(
    rawJson: string,
    existingTies: Tie[],
    seasonId: string = this.activeSeasonId,
    seasonStatus: SeasonStatus = 'active',
  ): Promise<{ result: ImportResult; ties: Tie[] }> {
    if (seasonStatus === 'archived') {
      return {
        result: {
          ok: false,
          importedCount: 0,
          skippedCount: 0,
          error: 'Archivierte Saisons sind schreibgeschützt.',
        },
        ties: existingTies,
      };
    }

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

    const overrides = readLocalOverrides(seasonId);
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

    writeLocalOverrides(overrides, seasonId);
    const seed = this.latestSeedBySeason.get(seasonId) ?? [];
    const baseline = seed.length > 0 ? seed : existingTies;
    const merged = mergeTiesWithOverrides(baseline, overrides);
    this.emit('saved_local', seasonId);
    return {
      result: { ok: true, importedCount, skippedCount },
      ties: merged,
    };
  }

  async resetLocalOverrides(
    seasonId: string = this.activeSeasonId,
  ): Promise<void> {
    writeLocalOverrides({}, seasonId);
    try {
      const prefix = `bvm_liga_guest_lineup_${seasonId}_`;
      const toRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith(prefix)) {
          toRemove.push(key);
        }
      }
      for (const key of toRemove) {
        localStorage.removeItem(key);
      }
    } catch {
      // Ignore storage access failures
    }
    this.emit('idle', seasonId);
  }

  getPendingCount(): number {
    return 0;
  }
}

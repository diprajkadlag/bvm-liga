import type {
  ClubConfig,
  DisciplineCode,
  DisciplineMatch,
  Hall,
  SeasonManifestEntry,
  SeasonStatus,
  Team,
  TeamRoster,
  TeamStandings,
  Tie,
} from './domain';

export type AdapterMode = 'local' | 'firebase';

export type SyncStatus =
  | 'idle'
  | 'saved_local'
  | 'offline_queued'
  | 'synced_live'
  | 'sync_error';

export interface LeagueDataset {
  clubConfig: ClubConfig;
  seasons: SeasonManifestEntry[];
  season: SeasonManifestEntry;
  seasonId: string;
  venues: Hall[];
  halls: Hall[];
  teams: Team[];
  ties: Tie[];
  standings: TeamStandings[];
  rosters: TeamRoster[];
}

export interface PendingMutation {
  id: string;
  seasonId?: string;
  tieId: string;
  disciplineCode?: DisciplineCode;
  tieSnapshot: Tie;
  createdAt: string;
}

export interface ImportResult {
  ok: boolean;
  importedCount: number;
  skippedCount: number;
  error?: string;
}

export interface DataAdapter {
  readonly mode: AdapterMode;
  loadSeasons(): Promise<SeasonManifestEntry[]>;
  loadDataset(seasonId?: string): Promise<LeagueDataset>;
  subscribeTies(
    seedTies: Tie[],
    onUpdate: (ties: Tie[], status: SyncStatus) => void,
    onError?: (err: Error) => void,
    seasonId?: string,
    seasonStatus?: SeasonStatus,
  ): () => void;
  saveTie(
    tie: Tie,
    seasonId?: string,
    seasonStatus?: SeasonStatus,
  ): Promise<{ tie: Tie; status: SyncStatus }>;
  saveDiscipline(
    tie: Tie,
    disciplineCode: DisciplineCode,
    discipline: DisciplineMatch,
    seasonId?: string,
    seasonStatus?: SeasonStatus,
  ): Promise<{ tie: Tie; status: SyncStatus }>;
  exportTiesJson(ties: Tie[]): string;
  importTiesJson(
    rawJson: string,
    existingTies: Tie[],
    seasonId?: string,
    seasonStatus?: SeasonStatus,
  ): Promise<{
    result: ImportResult;
    ties: Tie[];
  }>;
  resetLocalOverrides(seasonId?: string): Promise<void>;
  getPendingCount(seasonId?: string): number;
}

import type {
  ClubConfig,
  DisciplineCode,
  DisciplineMatch,
  Team,
  Tie,
  Venue,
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
  venues: Venue[];
  teams: Team[];
  ties: Tie[];
}

export interface PendingMutation {
  id: string;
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
  loadDataset(): Promise<LeagueDataset>;
  subscribeTies(
    seedTies: Tie[],
    onUpdate: (ties: Tie[], status: SyncStatus) => void,
    onError?: (err: Error) => void,
  ): () => void;
  saveTie(tie: Tie): Promise<{ tie: Tie; status: SyncStatus }>;
  saveDiscipline(
    tie: Tie,
    disciplineCode: DisciplineCode,
    discipline: DisciplineMatch,
  ): Promise<{ tie: Tie; status: SyncStatus }>;
  exportTiesJson(ties: Tie[]): string;
  importTiesJson(rawJson: string, existingTies: Tie[]): Promise<{
    result: ImportResult;
    ties: Tie[];
  }>;
  resetLocalOverrides(): Promise<void>;
  getPendingCount(): number;
}

import type { DisciplineCode, Tie } from '../../types/domain';
import type { PendingMutation } from '../../types/sync';

export const DEFAULT_SEASON_ID = '2026-27';

export function getPendingQueueStorageKey(
  seasonId: string = DEFAULT_SEASON_ID,
): string {
  return `bvm_liga_pending_queue_${seasonId}`;
}

export function readPendingQueue(
  seasonId: string = DEFAULT_SEASON_ID,
): PendingMutation[] {
  try {
    const key = getPendingQueueStorageKey(seasonId);
    const raw =
      localStorage.getItem(key) ??
      (seasonId === DEFAULT_SEASON_ID
        ? localStorage.getItem('bvm_liga_v1_pending_queue')
        : null);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as PendingMutation[];
  } catch {
    return [];
  }
}

function writePendingQueue(
  queue: PendingMutation[],
  seasonId: string = DEFAULT_SEASON_ID,
): void {
  try {
    const key = getPendingQueueStorageKey(seasonId);
    if (queue.length === 0) {
      localStorage.removeItem(key);
      if (seasonId === DEFAULT_SEASON_ID) {
        localStorage.removeItem('bvm_liga_v1_pending_queue');
      }
    } else {
      localStorage.setItem(key, JSON.stringify(queue));
    }
  } catch {
    // Ignore quota / privacy mode storage errors
  }
}

export function enqueuePendingMutation(
  tieSnapshot: Tie,
  disciplineCode?: DisciplineCode,
  seasonId: string = DEFAULT_SEASON_ID,
): PendingMutation[] {
  const queue = readPendingQueue(seasonId);
  // Deduplicate identical pending tie+discipline updates to keep queue compact
  const filtered = queue.filter(
    (item) =>
      !(
        item.tieId === tieSnapshot.id &&
        item.disciplineCode === disciplineCode
      ),
  );
  const mutation: PendingMutation = {
    id: `${tieSnapshot.id}-${disciplineCode ?? 'tie'}-${Date.now()}`,
    seasonId,
    tieId: tieSnapshot.id,
    disciplineCode,
    tieSnapshot,
    createdAt: new Date().toISOString(),
  };
  const next = [...filtered, mutation];
  writePendingQueue(next, seasonId);
  return next;
}

export function dequeuePendingMutation(
  id: string,
  seasonId: string = DEFAULT_SEASON_ID,
): PendingMutation[] {
  const next = readPendingQueue(seasonId).filter((item) => item.id !== id);
  writePendingQueue(next, seasonId);
  return next;
}

export function clearPendingQueue(seasonId: string = DEFAULT_SEASON_ID): void {
  writePendingQueue([], seasonId);
}

export function getPendingQueueCount(
  seasonId: string = DEFAULT_SEASON_ID,
): number {
  return readPendingQueue(seasonId).length;
}

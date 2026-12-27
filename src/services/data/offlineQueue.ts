import type { DisciplineCode, Tie } from '../../types/domain';
import type { PendingMutation } from '../../types/sync';

const QUEUE_STORAGE_KEY = 'bvm_liga_v1_pending_queue';

export function readPendingQueue(): PendingMutation[] {
  try {
    const raw = localStorage.getItem(QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as PendingMutation[];
  } catch {
    return [];
  }
}

function writePendingQueue(queue: PendingMutation[]): void {
  try {
    if (queue.length === 0) {
      localStorage.removeItem(QUEUE_STORAGE_KEY);
    } else {
      localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(queue));
    }
  } catch {
    // Ignore quota / privacy mode storage errors
  }
}

export function enqueuePendingMutation(
  tieSnapshot: Tie,
  disciplineCode?: DisciplineCode,
): PendingMutation[] {
  const queue = readPendingQueue();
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
    tieId: tieSnapshot.id,
    disciplineCode,
    tieSnapshot,
    createdAt: new Date().toISOString(),
  };
  const next = [...filtered, mutation];
  writePendingQueue(next);
  return next;
}

export function dequeuePendingMutation(id: string): PendingMutation[] {
  const next = readPendingQueue().filter((item) => item.id !== id);
  writePendingQueue(next);
  return next;
}

export function clearPendingQueue(): void {
  writePendingQueue([]);
}

export function getPendingQueueCount(): number {
  return readPendingQueue().length;
}

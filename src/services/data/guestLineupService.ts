import { GuestLineupSchema } from '../../domain/schemas';
import type { DisciplineCode, GuestLineup, Tie } from '../../types/domain';
import { getFirebaseEnvConfig, stripUndefined } from './firebaseAdapter';

const FIRESTORE_GUEST_TIMEOUT_MS = 5000;

export function getGuestLineupStoragePrefix(seasonId: string): string {
  return `bvm_liga_guest_lineup_${seasonId}_`;
}

export function getGuestLineupStorageKey(
  seasonId: string,
  tieId: string,
): string {
  return `${getGuestLineupStoragePrefix(seasonId)}${tieId}`;
}

function hasAnyGuestName(lineup: GuestLineup['lineup']): boolean {
  return Object.values(lineup).some(
    (arr) => Array.isArray(arr) && arr.some((s) => s.trim().length > 0),
  );
}

export function removeLocalGuestLineup(
  seasonId: string,
  tieId: string,
): void {
  try {
    localStorage.removeItem(getGuestLineupStorageKey(seasonId, tieId));
  } catch {
    // Ignore storage access failures
  }
}

export function clearAllLocalGuestLineups(seasonId: string): void {
  try {
    const prefix = getGuestLineupStoragePrefix(seasonId);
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
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = globalThis.setTimeout(
      () => reject(new Error(`Timeout nach ${ms}ms`)),
      ms,
    );
    promise.then(
      (val) => {
        globalThis.clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        globalThis.clearTimeout(timer);
        reject(err);
      },
    );
  });
}

async function getFirestoreClient() {
  const config = getFirebaseEnvConfig();
  if (!config) return null;
  const [appMod, fs] = await Promise.all([
    import('firebase/app'),
    import('firebase/firestore'),
  ]);
  const app =
    appMod.getApps().length > 0
      ? appMod.getApp()
      : appMod.initializeApp(config);
  const db = fs.getFirestore(app);
  return { db, fs };
}

export function readLocalGuestLineup(
  seasonId: string,
  tieId: string,
): GuestLineup | null {
  try {
    const raw = localStorage.getItem(getGuestLineupStorageKey(seasonId, tieId));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    const valid = GuestLineupSchema.safeParse(parsed);
    if (!valid.success) return null;
    return {
      ...valid.data,
      lineup: valid.data.lineup as Partial<Record<DisciplineCode, string[]>>,
    };
  } catch {
    return null;
  }
}

export function writeLocalGuestLineup(
  seasonId: string,
  lineup: GuestLineup,
): void {
  try {
    localStorage.setItem(
      getGuestLineupStorageKey(seasonId, lineup.tieId),
      JSON.stringify(lineup),
    );
  } catch {
    // Ignore quota / private mode failures
  }
}

export function subscribeGuestLineup(
  seasonId: string,
  tieId: string,
  onUpdate: (lineup: GuestLineup | null) => void,
): () => void {
  let active = true;
  let unsubFirestore: (() => void) | null = null;
  const storageKey = getGuestLineupStorageKey(seasonId, tieId);

  // Emit locally cached lineup immediately
  onUpdate(readLocalGuestLineup(seasonId, tieId));

  const handleStorage = (e: StorageEvent) => {
    if (!active || e.key !== storageKey) return;
    onUpdate(readLocalGuestLineup(seasonId, tieId));
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', handleStorage);
  }

  if (getFirebaseEnvConfig()) {
    void withTimeout(getFirestoreClient(), FIRESTORE_GUEST_TIMEOUT_MS)
      .then((client) => {
        if (!active || !client) return;
        const { db, fs } = client;
        const ref = fs.doc(db, 'seasons', seasonId, 'guestLineups', tieId);
        unsubFirestore = fs.onSnapshot(
          ref,
          { includeMetadataChanges: true },
          (snap) => {
            if (!active) return;
            if (!snap.exists()) {
              if (!snap.metadata.fromCache) {
                removeLocalGuestLineup(seasonId, tieId);
                onUpdate(null);
              } else {
                onUpdate(readLocalGuestLineup(seasonId, tieId));
              }
              return;
            }
            const parsed = GuestLineupSchema.safeParse(snap.data());
            if (parsed.success) {
              const next: GuestLineup = {
                ...parsed.data,
                lineup: parsed.data.lineup as Partial<
                  Record<DisciplineCode, string[]>
                >,
              };
              if (!hasAnyGuestName(next.lineup)) {
                removeLocalGuestLineup(seasonId, tieId);
                onUpdate(null);
                return;
              }
              writeLocalGuestLineup(seasonId, next);
              onUpdate(next);
            }
          },
          () => {
            // Keep local cache gracefully if offline or rules pending
          },
        );
      })
      .catch(() => {
        // Ignore cloud init failure and stay on local cache
      });
  }

  return () => {
    active = false;
    unsubFirestore?.();
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', handleStorage);
    }
  };
}

export async function submitGuestLineup(
  seasonId: string,
  payload: GuestLineup,
): Promise<{
  ok: boolean;
  source: 'live' | 'local' | 'error';
  error?: string;
}> {
  const valid = GuestLineupSchema.safeParse(payload);
  if (!valid.success) {
    return {
      ok: false,
      source: 'error',
      error: 'Aufstellung konnte nicht geprüft werden.',
    };
  }

  const normalized: GuestLineup = {
    ...valid.data,
    lineup: valid.data.lineup as Partial<Record<DisciplineCode, string[]>>,
  };
  writeLocalGuestLineup(seasonId, normalized);

  if (!getFirebaseEnvConfig()) {
    return { ok: true, source: 'local' };
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { ok: true, source: 'local' };
  }

  try {
    const client = await withTimeout(
      getFirestoreClient(),
      FIRESTORE_GUEST_TIMEOUT_MS,
    );
    if (!client) {
      return { ok: true, source: 'local' };
    }
    const { db, fs } = client;
    const ref = fs.doc(
      db,
      'seasons',
      seasonId,
      'guestLineups',
      normalized.tieId,
    );
    await withTimeout(
      fs.setDoc(ref, stripUndefined(normalized)),
      FIRESTORE_GUEST_TIMEOUT_MS,
    );
    return { ok: true, source: 'live' };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('permission-denied')) {
      return {
        ok: false,
        source: 'error',
        error: 'Dieser Gegner-Link ist nicht mehr aktiv oder gesperrt.',
      };
    }
    return { ok: true, source: 'local' };
  }
}

export async function clearGuestLineup(
  seasonId: string,
  tie: Pick<Tie, 'id' | 'season' | 'guestLineupToken'>,
): Promise<void> {
  removeLocalGuestLineup(seasonId, tie.id);

  if (!getFirebaseEnvConfig()) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
  if (!tie.guestLineupToken) return;

  try {
    const client = await withTimeout(
      getFirestoreClient(),
      FIRESTORE_GUEST_TIMEOUT_MS,
    );
    if (!client) return;
    const { db, fs } = client;
    const ref = fs.doc(db, 'seasons', seasonId, 'guestLineups', tie.id);
    const cleared: GuestLineup = {
      tieId: tie.id,
      season: tie.season,
      guestToken: tie.guestLineupToken,
      lineup: {},
      updatedAt: new Date().toISOString(),
    };
    await withTimeout(
      fs.setDoc(ref, stripUndefined(cleared)),
      FIRESTORE_GUEST_TIMEOUT_MS,
    );
  } catch {
    // Gracefully ignore — stamped discipline updatedAt timestamps suppress stale guest docs
  }
}

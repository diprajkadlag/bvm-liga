import { TieSchema } from '../../domain/schemas';
import {
  DISCIPLINE_ORDER,
  type DisciplineCode,
  type DisciplineMatch,
  type Tie,
} from '../../types/domain';
import type {
  DataAdapter,
  ImportResult,
  LeagueDataset,
  SyncStatus,
} from '../../types/sync';
import {
  LocalStorageAdapter,
  mergeTiesWithOverrides,
  readLocalOverrides,
  writeLocalOverrides,
} from './localAdapter';
import {
  clearPendingQueue,
  dequeuePendingMutation,
  enqueuePendingMutation,
  getPendingQueueCount,
  readPendingQueue,
} from './offlineQueue';

/**
 * Recursively strips keys with `undefined` values because Firestore rejects
 * `undefined` field values (`Unsupported field value: undefined`).
 */
export function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const cleaned: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        cleaned[k] = stripUndefined(v);
      }
    }
    return cleaned as T;
  }
  return value;
}

const FIRESTORE_WRITE_TIMEOUT_MS = 4500;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = globalThis.setTimeout(
      () => reject(new Error(`Firestore timeout after ${ms}ms`)),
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

function isPermanentFirestoreError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = 'code' in err ? String(err.code) : '';
  return (
    code.includes('invalid-argument') || code.includes('permission-denied')
  );
}

interface FirebaseConfigEnv {
  apiKey: string;
  authDomain?: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId?: string;
}

export function getFirebaseEnvConfig(): FirebaseConfigEnv | null {
  const apiKey = import.meta.env.VITE_FIREBASE_API_KEY?.trim();
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim();
  if (!apiKey || !projectId) {
    return null;
  }
  return {
    apiKey,
    projectId,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim() || undefined,
    storageBucket:
      import.meta.env.VITE_FIREBASE_STORAGE_BUCKET?.trim() || undefined,
    messagingSenderId:
      import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() || undefined,
    appId: import.meta.env.VITE_FIREBASE_APP_ID?.trim() || undefined,
  };
}

/**
 * Merges a partial discipline map/array returned from Firestore onto the
 * matching baseline seed tie so editing e.g. `disciplines.1HD` never drops
 * the other 7 disciplines.
 */
function mergeCloudDisciplinesOntoSeed(
  cloudDisciplines: unknown,
  seedTie?: Tie,
): DisciplineMatch[] {
  const baseByCode = new Map<DisciplineCode, DisciplineMatch>();
  if (seedTie) {
    for (const d of seedTie.disciplines) {
      baseByCode.set(d.code, d);
    }
  }

  const incomingList: unknown[] = Array.isArray(cloudDisciplines)
    ? cloudDisciplines
    : cloudDisciplines && typeof cloudDisciplines === 'object'
      ? Object.values(cloudDisciplines as Record<string, unknown>)
      : [];

  for (const raw of incomingList) {
    if (raw && typeof raw === 'object' && 'code' in raw) {
      const code = (raw as { code: DisciplineCode }).code;
      const existing = baseByCode.get(code);
      if (existing) {
        const incTime =
          'updatedAt' in raw && typeof raw.updatedAt === 'string'
            ? new Date(raw.updatedAt).getTime()
            : Infinity;
        const baseTime = existing.updatedAt
          ? new Date(existing.updatedAt).getTime()
          : 0;
        if (incTime >= baseTime) {
          baseByCode.set(code, raw as DisciplineMatch);
        }
      } else {
        baseByCode.set(code, raw as DisciplineMatch);
      }
    }
  }

  return DISCIPLINE_ORDER.map((code) => baseByCode.get(code)).filter(
    (d): d is DisciplineMatch => Boolean(d),
  );
}

/**
 * Lazy-loaded Firestore Spark Free Tier adapter.
 *
 * `firebase/app` and `firebase/firestore` are dynamically imported so
 * Zero-Backend Local Mode pays 0 KB of Firebase SDK bundle weight.
 */
export class FirebaseFirestoreAdapter implements DataAdapter {
  readonly mode = 'firebase' as const;
  private readonly fallbackLocal = new LocalStorageAdapter();
  private readonly firebaseConfig: FirebaseConfigEnv;
  private dbPromise: Promise<unknown> | null = null;
  private firestoreModPromise: Promise<typeof import('firebase/firestore')> | null =
    null;
  private flushing = false;

  constructor(config: FirebaseConfigEnv) {
    this.firebaseConfig = config;
  }

  private async getFirestoreClient() {
    if (!this.firestoreModPromise) {
      this.firestoreModPromise = import('firebase/firestore');
    }
    const firestoreMod = await this.firestoreModPromise;

    if (!this.dbPromise) {
      this.dbPromise = (async () => {
        const appMod = await import('firebase/app');
        const app =
          appMod.getApps().length > 0
            ? appMod.getApp()
            : appMod.initializeApp(this.firebaseConfig);
        try {
          return firestoreMod.initializeFirestore(app, {
            localCache: firestoreMod.persistentLocalCache({
              tabManager: firestoreMod.persistentMultipleTabManager(),
            }),
          });
        } catch {
          // Graceful fallback if IndexedDB persistence is blocked (private mode / multi-init)
          return firestoreMod.getFirestore(app);
        }
      })();
    }

    const db = (await this.dbPromise) as import('firebase/firestore').Firestore;
    return { db, fs: firestoreMod };
  }

  private async flushPendingQueue(): Promise<boolean> {
    if (this.flushing) return false;
    const queue = readPendingQueue();
    if (queue.length === 0) return true;

    this.flushing = true;
    try {
      const { db, fs } = await this.getFirestoreClient();
      for (const item of queue) {
        const docRef = fs.doc(db, 'ties', item.tieId);
        try {
          if (item.disciplineCode) {
            const disc = item.tieSnapshot.disciplines.find(
              (d) => d.code === item.disciplineCode,
            );
            if (disc) {
              await fs.setDoc(
                docRef,
                stripUndefined({
                  id: item.tieSnapshot.id,
                  season: item.tieSnapshot.season,
                  teamId: item.tieSnapshot.teamId,
                  category: item.tieSnapshot.category,
                  matchday: item.tieSnapshot.matchday,
                  scheduledAt: item.tieSnapshot.scheduledAt,
                  isHome: item.tieSnapshot.isHome,
                  homeTeamName: item.tieSnapshot.homeTeamName,
                  awayTeamName: item.tieSnapshot.awayTeamName,
                  opponentName: item.tieSnapshot.opponentName,
                  venueId: item.tieSnapshot.venueId,
                  status: item.tieSnapshot.status,
                  revision: item.tieSnapshot.revision,
                  updatedAt: item.tieSnapshot.updatedAt,
                  lockedByCaptain: true,
                }),
                { merge: true },
              );
              await fs.updateDoc(
                docRef,
                stripUndefined({
                  [`disciplines.${item.disciplineCode}`]: disc,
                  revision: item.tieSnapshot.revision,
                  updatedAt: item.tieSnapshot.updatedAt,
                }),
              );
            }
          } else {
            const disciplineMap: Record<string, DisciplineMatch> = {};
            for (const d of item.tieSnapshot.disciplines) {
              disciplineMap[d.code] = d;
            }
            await fs.setDoc(
              docRef,
              stripUndefined({
                ...item.tieSnapshot,
                disciplines: disciplineMap,
              }),
              { merge: true },
            );
          }
          dequeuePendingMutation(item.id);
        } catch (itemErr) {
          if (isPermanentFirestoreError(itemErr)) {
            console.warn(
              '[firebase] Permanenter Schreibfehler in Offline-Queue, Eintrag entfernt:',
              item.id,
              itemErr,
            );
            dequeuePendingMutation(item.id);
          } else {
            throw itemErr;
          }
        }
      }
      return getPendingQueueCount() === 0;
    } catch {
      return false;
    } finally {
      this.flushing = false;
    }
  }

  async loadDataset(): Promise<LeagueDataset> {
    return this.fallbackLocal.loadDataset();
  }

  subscribeTies(
    seedTies: Tie[],
    onUpdate: (ties: Tie[], status: SyncStatus) => void,
    onError?: (err: Error) => void,
  ): () => void {
    let active = true;
    let unsubscribeSnapshot: (() => void) | null = null;
    const seedById = new Map(seedTies.map((t) => [t.id, t]));

    // Emit baseline + local overrides immediately for zero-delay paint
    onUpdate(
      mergeTiesWithOverrides(seedTies, readLocalOverrides()),
      getPendingQueueCount() > 0 ? 'offline_queued' : 'idle',
    );

    const handleOnline = () => {
      if (!active) return;
      void this.flushPendingQueue().then((allFlushed) => {
        if (active && allFlushed) {
          onUpdate(
            mergeTiesWithOverrides(seedTies, readLocalOverrides()),
            'synced_live',
          );
        }
      });
    };

    const handleOffline = () => {
      if (!active) return;
      onUpdate(
        mergeTiesWithOverrides(seedTies, readLocalOverrides()),
        'offline_queued',
      );
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);
    }

    void this.getFirestoreClient()
      .then(({ db, fs }) => {
        if (!active) return;
        // Flush any queued offline edits immediately on connect
        if (getPendingQueueCount() > 0 && navigator.onLine) {
          void this.flushPendingQueue();
        }

        const tiesCol = fs.collection(db, 'ties');
        unsubscribeSnapshot = fs.onSnapshot(
          tiesCol,
          { includeMetadataChanges: true },
          (snapshot) => {
            if (!active) return;
            const cloudOverrides: Record<string, Tie> = {};
            snapshot.forEach((docSnap) => {
              const raw = docSnap.data();
              const seedTie = seedById.get(docSnap.id);
              const mergedDisciplines = mergeCloudDisciplinesOntoSeed(
                raw?.disciplines,
                seedTie,
              );
              const parsed = TieSchema.safeParse({
                ...(seedTie ?? {}),
                ...raw,
                id: docSnap.id,
                disciplines: mergedDisciplines,
              });
              if (parsed.success) {
                cloudOverrides[parsed.data.id] = {
                  ...parsed.data,
                  syncSource: 'firebase',
                };
              }
            });

            const localOverrides = readLocalOverrides();
            const combined: Record<string, Tie> = { ...localOverrides };
            for (const [id, cloudTie] of Object.entries(cloudOverrides)) {
              const localTie = combined[id];
              if (
                !localTie ||
                cloudTie.revision >= localTie.revision ||
                new Date(cloudTie.updatedAt).getTime() >=
                  new Date(localTie.updatedAt).getTime()
              ) {
                combined[id] = cloudTie;
              }
            }

            const isOnline =
              typeof navigator === 'undefined' ? true : navigator.onLine;
            const nextStatus: SyncStatus =
              getPendingQueueCount() > 0 || !isOnline
                ? 'offline_queued'
                : snapshot.metadata.fromCache
                  ? 'idle'
                  : 'synced_live';

            onUpdate(mergeTiesWithOverrides(seedTies, combined), nextStatus);
          },
          (err) => {
            if (!active) return;
            onError?.(err);
            onUpdate(
              mergeTiesWithOverrides(seedTies, readLocalOverrides()),
              'offline_queued',
            );
          },
        );
      })
      .catch((err) => {
        if (!active) return;
        onError?.(err instanceof Error ? err : new Error(String(err)));
        onUpdate(
          mergeTiesWithOverrides(seedTies, readLocalOverrides()),
          'offline_queued',
        );
      });

    return () => {
      active = false;
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      }
      unsubscribeSnapshot?.();
    };
  }

  async saveTie(tie: Tie): Promise<{ tie: Tie; status: SyncStatus }> {
    const nextTie: Tie = {
      ...tie,
      revision: tie.revision + 1,
      updatedAt: new Date().toISOString(),
      lockedByCaptain: true,
      syncSource: 'firebase',
    };

    const overrides = readLocalOverrides();
    overrides[nextTie.id] = nextTie;
    writeLocalOverrides(overrides);

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      enqueuePendingMutation(nextTie);
      return { tie: nextTie, status: 'offline_queued' };
    }

    try {
      const { db, fs } = await this.getFirestoreClient();
      const docRef = fs.doc(db, 'ties', nextTie.id);
      const disciplineMap: Record<string, DisciplineMatch> = {};
      for (const d of nextTie.disciplines) {
        disciplineMap[d.code] = d;
      }
      await withTimeout(
        fs.setDoc(
          docRef,
          stripUndefined({
            ...nextTie,
            disciplines: disciplineMap,
          }),
          { merge: true },
        ),
        FIRESTORE_WRITE_TIMEOUT_MS,
      );
      return { tie: nextTie, status: 'synced_live' };
    } catch {
      enqueuePendingMutation(nextTie);
      return { tie: nextTie, status: 'offline_queued' };
    }
  }

  async saveDiscipline(
    tie: Tie,
    disciplineCode: DisciplineCode,
    discipline: DisciplineMatch,
  ): Promise<{ tie: Tie; status: SyncStatus }> {
    const nowIso = new Date().toISOString();
    const stampedDiscipline: DisciplineMatch = {
      ...discipline,
      updatedAt: nowIso,
    };
    const updatedDisciplines = tie.disciplines.map((d) =>
      d.code === disciplineCode ? stampedDiscipline : d,
    );
    if (!updatedDisciplines.some((d) => d.code === disciplineCode)) {
      updatedDisciplines.push(stampedDiscipline);
    }

    const nextTie: Tie = {
      ...tie,
      disciplines: updatedDisciplines,
      revision: tie.revision + 1,
      updatedAt: nowIso,
      lockedByCaptain: true,
      syncSource: 'firebase',
    };

    const overrides = readLocalOverrides();
    overrides[nextTie.id] = nextTie;
    writeLocalOverrides(overrides);

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      enqueuePendingMutation(nextTie, disciplineCode);
      return { tie: nextTie, status: 'offline_queued' };
    }

    try {
      const { db, fs } = await this.getFirestoreClient();
      const docRef = fs.doc(db, 'ties', nextTie.id);
      await withTimeout(
        fs.setDoc(
          docRef,
          stripUndefined({
            id: nextTie.id,
            season: nextTie.season,
            teamId: nextTie.teamId,
            category: nextTie.category,
            matchday: nextTie.matchday,
            scheduledAt: nextTie.scheduledAt,
            isHome: nextTie.isHome,
            homeTeamName: nextTie.homeTeamName,
            awayTeamName: nextTie.awayTeamName,
            opponentName: nextTie.opponentName,
            venueId: nextTie.venueId,
            status: nextTie.status,
            revision: nextTie.revision,
            updatedAt: nowIso,
            lockedByCaptain: true,
          }),
          { merge: true },
        ),
        FIRESTORE_WRITE_TIMEOUT_MS,
      );
      await withTimeout(
        fs.updateDoc(
          docRef,
          stripUndefined({
            [`disciplines.${disciplineCode}`]: stampedDiscipline,
            revision: nextTie.revision,
            updatedAt: nowIso,
          }),
        ),
        FIRESTORE_WRITE_TIMEOUT_MS,
      );
      return { tie: nextTie, status: 'synced_live' };
    } catch {
      enqueuePendingMutation(nextTie, disciplineCode);
      return { tie: nextTie, status: 'offline_queued' };
    }
  }

  exportTiesJson(ties: Tie[]): string {
    return this.fallbackLocal.exportTiesJson(ties);
  }

  async importTiesJson(
    rawJson: string,
    existingTies: Tie[],
  ): Promise<{ result: ImportResult; ties: Tie[] }> {
    const imported = await this.fallbackLocal.importTiesJson(
      rawJson,
      existingTies,
    );
    if (imported.result.ok) {
      for (const t of imported.ties) {
        if (t.lockedByCaptain) {
          void this.saveTie(t);
        }
      }
    }
    return imported;
  }

  async resetLocalOverrides(): Promise<void> {
    clearPendingQueue();
    await this.fallbackLocal.resetLocalOverrides();
  }

  getPendingCount(): number {
    return getPendingQueueCount();
  }
}

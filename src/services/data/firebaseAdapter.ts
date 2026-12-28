import { TieSchema } from '../../domain/schemas';
import {
  getDisciplineOrderForTie,
  type DisciplineCode,
  type DisciplineMatch,
  type SeasonManifestEntry,
  type SeasonStatus,
  type Tie,
} from '../../types/domain';
import type {
  DataAdapter,
  ImportResult,
  LeagueDataset,
  SyncStatus,
} from '../../types/sync';
import { getStoredCaptainPinToken } from '../auth/pinAuth';
import { attachCaptainProofToBatch } from './firestoreAuthProof';
import {
  DEFAULT_SEASON_ID,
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

  const order = getDisciplineOrderForTie(
    seedTie ?? Array.from(baseByCode.values()),
  );
  return order
    .map((code) => baseByCode.get(code))
    .filter((d): d is DisciplineMatch => Boolean(d));
}

/**
 * Lazy-loaded Firestore Spark Free Tier adapter namespaced per season:
 *   `seasons/{seasonId}/ties/{tieId}`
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
  private activeSeasonId: string = DEFAULT_SEASON_ID;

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

  private async flushPendingQueue(seasonId: string): Promise<boolean> {
    if (this.flushing) return false;
    const queue = readPendingQueue(seasonId);
    if (queue.length === 0) return true;

    this.flushing = true;
    try {
      const { db, fs } = await this.getFirestoreClient();
      const pinToken = getStoredCaptainPinToken();
      if (!pinToken) {
        return false;
      }

      for (const item of queue) {
        const tiePath = `seasons/${seasonId}/ties/${item.tieId}`;
        const docRef = fs.doc(db, 'seasons', seasonId, 'ties', item.tieId);
        try {
          const nowIso = item.tieSnapshot.updatedAt || new Date().toISOString();
          const batch = fs.writeBatch(db);
          const authNonce = attachCaptainProofToBatch(
            fs,
            db,
            batch,
            tiePath,
            pinToken,
            nowIso,
          );
          const {
            guestLineupToken: _ignoredGuestToken,
            syncSource: _ignoredSyncSource,
            ...publicBase
          } = item.tieSnapshot;
          const guestLineupEnabled =
            item.tieSnapshot.guestLineupEnabled ??
            Boolean(_ignoredGuestToken);

          if (item.disciplineCode) {
            const disc = item.tieSnapshot.disciplines.find(
              (d) => d.code === item.disciplineCode,
            );
            if (disc) {
              batch.set(
                docRef,
                {
                  ...stripUndefined({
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
                    updatedAt: nowIso,
                    lockedByCaptain: true,
                    guestLineupEnabled,
                    disciplines: { [item.disciplineCode]: disc },
                    authNonce,
                  }),
                  pinToken: fs.deleteField(),
                  guestLineupToken: fs.deleteField(),
                },
                { merge: true },
              );
              await withTimeout(batch.commit(), FIRESTORE_WRITE_TIMEOUT_MS);
            }
          } else {
            const disciplineMap: Record<string, DisciplineMatch> = {};
            for (const d of item.tieSnapshot.disciplines) {
              disciplineMap[d.code] = d;
            }
            batch.set(
              docRef,
              {
                ...stripUndefined({
                  ...publicBase,
                  disciplines: disciplineMap,
                  guestLineupEnabled,
                  authNonce,
                }),
                pinToken: fs.deleteField(),
                guestLineupToken: fs.deleteField(),
              },
              { merge: true },
            );
            await withTimeout(batch.commit(), FIRESTORE_WRITE_TIMEOUT_MS);
          }
          dequeuePendingMutation(item.id, seasonId);
        } catch (itemErr) {
          if (isPermanentFirestoreError(itemErr)) {
            console.warn(
              '[firebase] Permanenter Schreibfehler in Offline-Queue, Eintrag entfernt:',
              item.id,
              itemErr,
            );
            dequeuePendingMutation(item.id, seasonId);
          } else {
            throw itemErr;
          }
        }
      }
      return getPendingQueueCount(seasonId) === 0;
    } catch {
      return false;
    } finally {
      this.flushing = false;
    }
  }

  async loadSeasons(): Promise<SeasonManifestEntry[]> {
    return this.fallbackLocal.loadSeasons();
  }

  async loadDataset(seasonId?: string): Promise<LeagueDataset> {
    const dataset = await this.fallbackLocal.loadDataset(seasonId);
    this.activeSeasonId = dataset.seasonId;
    return dataset;
  }

  subscribeTies(
    seedTies: Tie[],
    onUpdate: (ties: Tie[], status: SyncStatus) => void,
    onError?: (err: Error) => void,
    seasonId: string = this.activeSeasonId,
    seasonStatus: SeasonStatus = 'active',
  ): () => void {
    this.activeSeasonId = seasonId;
    let active = true;
    let unsubscribeSnapshot: (() => void) | null = null;
    let legacyFallbackMap: Record<string, Tie> = {};
    let legacyChecked = seasonId !== DEFAULT_SEASON_ID;
    const seedById = new Map(seedTies.map((t) => [t.id, t]));
    const isArchived = seasonStatus === 'archived';

    // Emit baseline + local overrides immediately for zero-delay paint
    onUpdate(
      mergeTiesWithOverrides(
        seedTies,
        isArchived ? {} : readLocalOverrides(seasonId),
      ),
      !isArchived && getPendingQueueCount(seasonId) > 0
        ? 'offline_queued'
        : 'idle',
    );

    const handleOnline = () => {
      if (!active || isArchived) return;
      void this.flushPendingQueue(seasonId).then((allFlushed) => {
        if (active && allFlushed) {
          onUpdate(
            mergeTiesWithOverrides(seedTies, readLocalOverrides(seasonId)),
            'synced_live',
          );
        }
      });
    };

    const handleOffline = () => {
      if (!active) return;
      onUpdate(
        mergeTiesWithOverrides(
          seedTies,
          isArchived ? {} : readLocalOverrides(seasonId),
        ),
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
        if (
          !isArchived &&
          getPendingQueueCount(seasonId) > 0 &&
          navigator.onLine
        ) {
          void this.flushPendingQueue(seasonId);
        }

        const tiesCol = fs.collection(db, 'seasons', seasonId, 'ties');
        const applyCloudSnapshot = (
          snapshot: import('firebase/firestore').QuerySnapshot<
            import('firebase/firestore').DocumentData
          >,
        ) => {
          if (!active) return;
          const cloudOverrides: Record<string, Tie> = { ...legacyFallbackMap };
          snapshot.forEach((docSnap) => {
            const raw = docSnap.data() as Record<string, unknown>;
            const {
              pinToken: _ignoredToken,
              authNonce: _ignoredNonce,
              ...publicRaw
            } = raw;
            const seedTie = seedById.get(docSnap.id);
            const mergedDisciplines = mergeCloudDisciplinesOntoSeed(
              publicRaw.disciplines,
              seedTie,
            );
            const parsed = TieSchema.safeParse({
              ...(seedTie ?? {}),
              ...publicRaw,
              id: docSnap.id,
              disciplines: mergedDisciplines,
            });
            if (parsed.success) {
              cloudOverrides[parsed.data.id] = {
                ...parsed.data,
                syncSource: 'firebase',
              };
            } else {
              console.warn(
                '[firebase] Ungültiges Cloud-Dokument übersprungen:',
                docSnap.id,
                parsed.error.issues,
              );
            }
          });

          const localOverrides = isArchived ? {} : readLocalOverrides(seasonId);
          const combined: Record<string, Tie> = { ...localOverrides };
          const isServerSnapshot = !snapshot.metadata.fromCache;
          const pendingTieIds = isArchived
            ? new Set<string>()
            : new Set(readPendingQueue(seasonId).map((q) => q.tieId));
          let localNeedsPersist = false;
          for (const [id, cloudTie] of Object.entries(cloudOverrides)) {
            const localTie = combined[id];
            const cloudTime = new Date(cloudTie.updatedAt).getTime();
            const localTime = localTie
              ? new Date(localTie.updatedAt).getTime()
              : -Infinity;
            const shouldAcceptCloud =
              (isServerSnapshot && !pendingTieIds.has(id)) ||
              !localTie ||
              cloudTie.revision > localTie.revision ||
              (cloudTie.revision === localTie.revision && cloudTime >= localTime);
            if (shouldAcceptCloud) {
              const differsFromLocal =
                !localTie ||
                localTie.revision !== cloudTie.revision ||
                localTie.updatedAt !== cloudTie.updatedAt;
              combined[id] = cloudTie;
              if (differsFromLocal && !isArchived) {
                localNeedsPersist = true;
              }
            }
          }

          if (localNeedsPersist && Object.keys(cloudOverrides).length > 0) {
            writeLocalOverrides(combined, seasonId);
          }

          const isOnline =
            typeof navigator === 'undefined' ? true : navigator.onLine;
          const nextStatus: SyncStatus =
            (!isArchived && getPendingQueueCount(seasonId) > 0) || !isOnline
              ? 'offline_queued'
              : snapshot.metadata.fromCache
                ? 'idle'
                : 'synced_live';

          onUpdate(mergeTiesWithOverrides(seedTies, combined), nextStatus);
        };

        let lastSnapshot: import('firebase/firestore').QuerySnapshot<
          import('firebase/firestore').DocumentData
        > | null = null;

        // One-time read-only backward-compatibility check for legacy root `/ties` docs
        if (!legacyChecked) {
          legacyChecked = true;
          void fs
            .getDocs(fs.collection(db, 'ties'))
            .then((legacySnap) => {
              if (!active || legacySnap.empty) return;
              const nextLegacy: Record<string, Tie> = {};
              legacySnap.forEach((docSnap) => {
                const raw = docSnap.data() as Record<string, unknown>;
                const { pinToken: _ignoredToken, ...publicRaw } = raw;
                const seedTie = seedById.get(docSnap.id);
                const mergedDisciplines = mergeCloudDisciplinesOntoSeed(
                  publicRaw.disciplines,
                  seedTie,
                );
                const parsed = TieSchema.safeParse({
                  ...(seedTie ?? {}),
                  ...publicRaw,
                  id: docSnap.id,
                  disciplines: mergedDisciplines,
                });
                if (parsed.success) {
                  nextLegacy[parsed.data.id] = {
                    ...parsed.data,
                    syncSource: 'firebase',
                  };
                }
              });
              if (Object.keys(nextLegacy).length > 0) {
                legacyFallbackMap = nextLegacy;
                if (lastSnapshot) {
                  applyCloudSnapshot(lastSnapshot);
                }
              }
            })
            .catch(() => {
              // Fail-soft: legacy collection is optional
            });
        }

        unsubscribeSnapshot = fs.onSnapshot(
          tiesCol,
          { includeMetadataChanges: true },
          (snapshot) => {
            lastSnapshot = snapshot;
            applyCloudSnapshot(snapshot);
          },
          (err) => {
            if (!active) return;
            onError?.(err);
            onUpdate(
              mergeTiesWithOverrides(
                seedTies,
                isArchived ? {} : readLocalOverrides(seasonId),
              ),
              isPermanentFirestoreError(err) ? 'sync_error' : 'offline_queued',
            );
          },
        );
      })
      .catch((err) => {
        if (!active) return;
        onError?.(err instanceof Error ? err : new Error(String(err)));
        onUpdate(
          mergeTiesWithOverrides(
            seedTies,
            isArchived ? {} : readLocalOverrides(seasonId),
          ),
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

  async saveTie(
    tie: Tie,
    seasonId: string = this.activeSeasonId,
    seasonStatus: SeasonStatus = 'active',
  ): Promise<{ tie: Tie; status: SyncStatus }> {
    if (seasonStatus === 'archived') {
      throw new Error('Archivierte Saisons sind schreibgeschützt.');
    }

    const nextTie: Tie = {
      ...tie,
      revision: tie.revision + 1,
      updatedAt: new Date().toISOString(),
      lockedByCaptain: true,
      syncSource: 'firebase',
    };

    const overrides = readLocalOverrides(seasonId);
    const previousOverride = overrides[nextTie.id];
    overrides[nextTie.id] = nextTie;
    writeLocalOverrides(overrides, seasonId);

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      enqueuePendingMutation(nextTie, undefined, seasonId);
      return { tie: nextTie, status: 'offline_queued' };
    }

    const rollbackLocal = () => {
      const current = readLocalOverrides(seasonId);
      if (previousOverride) current[nextTie.id] = previousOverride;
      else delete current[nextTie.id];
      writeLocalOverrides(current, seasonId);
    };

    try {
      const pinToken = getStoredCaptainPinToken();
      if (!pinToken) {
        rollbackLocal();
        return { tie: previousOverride ?? tie, status: 'sync_error' };
      }
      const { db, fs } = await this.getFirestoreClient();
      const tiePath = `seasons/${seasonId}/ties/${nextTie.id}`;
      const docRef = fs.doc(db, 'seasons', seasonId, 'ties', nextTie.id);
      const disciplineMap: Record<string, DisciplineMatch> = {};
      for (const d of nextTie.disciplines) {
        disciplineMap[d.code] = d;
      }
      const {
        guestLineupToken: _ignoredGuestToken,
        syncSource: _ignoredSyncSource,
        ...publicTie
      } = nextTie;
      const guestLineupEnabled =
        nextTie.guestLineupEnabled ?? Boolean(_ignoredGuestToken);
      const batch = fs.writeBatch(db);
      const authNonce = attachCaptainProofToBatch(
        fs,
        db,
        batch,
        tiePath,
        pinToken,
        nextTie.updatedAt,
      );
      batch.set(
        docRef,
        {
          ...stripUndefined({
            ...publicTie,
            disciplines: disciplineMap,
            guestLineupEnabled,
            authNonce,
          }),
          pinToken: fs.deleteField(),
          guestLineupToken: fs.deleteField(),
        },
        { merge: true },
      );
      await withTimeout(batch.commit(), FIRESTORE_WRITE_TIMEOUT_MS);
      return { tie: { ...nextTie, guestLineupEnabled }, status: 'synced_live' };
    } catch (err) {
      if (isPermanentFirestoreError(err)) {
        console.warn(
          '[firebase] Schreibzugriff abgelehnt (PIN-Token oder Firestore-Regeln prüfen):',
          err,
        );
        rollbackLocal();
        return { tie: previousOverride ?? tie, status: 'sync_error' };
      }
      enqueuePendingMutation(nextTie, undefined, seasonId);
      return { tie: nextTie, status: 'offline_queued' };
    }
  }

  async saveDiscipline(
    tie: Tie,
    disciplineCode: DisciplineCode,
    discipline: DisciplineMatch,
    seasonId: string = this.activeSeasonId,
    seasonStatus: SeasonStatus = 'active',
  ): Promise<{ tie: Tie; status: SyncStatus }> {
    if (seasonStatus === 'archived') {
      throw new Error('Archivierte Saisons sind schreibgeschützt.');
    }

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

    const overrides = readLocalOverrides(seasonId);
    const previousOverride = overrides[nextTie.id];
    overrides[nextTie.id] = nextTie;
    writeLocalOverrides(overrides, seasonId);

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      enqueuePendingMutation(nextTie, disciplineCode, seasonId);
      return { tie: nextTie, status: 'offline_queued' };
    }

    const rollbackLocal = () => {
      const current = readLocalOverrides(seasonId);
      if (previousOverride) current[nextTie.id] = previousOverride;
      else delete current[nextTie.id];
      writeLocalOverrides(current, seasonId);
    };

    try {
      const pinToken = getStoredCaptainPinToken();
      if (!pinToken) {
        rollbackLocal();
        return { tie: previousOverride ?? tie, status: 'sync_error' };
      }
      const { db, fs } = await this.getFirestoreClient();
      const tiePath = `seasons/${seasonId}/ties/${nextTie.id}`;
      const docRef = fs.doc(db, 'seasons', seasonId, 'ties', nextTie.id);
      const guestLineupEnabled =
        nextTie.guestLineupEnabled ?? Boolean(nextTie.guestLineupToken);
      const batch = fs.writeBatch(db);
      const authNonce = attachCaptainProofToBatch(
        fs,
        db,
        batch,
        tiePath,
        pinToken,
        nowIso,
      );
      batch.set(
        docRef,
        {
          ...stripUndefined({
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
            guestLineupEnabled,
            disciplines: { [disciplineCode]: stampedDiscipline },
            authNonce,
          }),
          pinToken: fs.deleteField(),
          guestLineupToken: fs.deleteField(),
        },
        { merge: true },
      );
      await withTimeout(batch.commit(), FIRESTORE_WRITE_TIMEOUT_MS);
      return { tie: nextTie, status: 'synced_live' };
    } catch (err) {
      if (isPermanentFirestoreError(err)) {
        console.warn(
          '[firebase] Schreibzugriff abgelehnt (PIN-Token oder Firestore-Regeln prüfen):',
          err,
        );
        rollbackLocal();
        return { tie: previousOverride ?? tie, status: 'sync_error' };
      }
      enqueuePendingMutation(nextTie, disciplineCode, seasonId);
      return { tie: nextTie, status: 'offline_queued' };
    }
  }

  exportTiesJson(ties: Tie[]): string {
    return this.fallbackLocal.exportTiesJson(ties);
  }

  async importTiesJson(
    rawJson: string,
    existingTies: Tie[],
    seasonId: string = this.activeSeasonId,
    seasonStatus: SeasonStatus = 'active',
  ): Promise<{ result: ImportResult; ties: Tie[] }> {
    const imported = await this.fallbackLocal.importTiesJson(
      rawJson,
      existingTies,
      seasonId,
      seasonStatus,
    );
    if (imported.result.ok) {
      const captainTies = imported.ties.filter((t) => t.lockedByCaptain);
      const results = await Promise.allSettled(
        captainTies.map((t) => this.saveTie(t, seasonId, seasonStatus)),
      );
      const failedCount = results.filter(
        (r) =>
          r.status === 'rejected' ||
          (r.status === 'fulfilled' && r.value.status === 'sync_error'),
      ).length;
      if (failedCount > 0) {
        return {
          ...imported,
          result: {
            ...imported.result,
            error: `${failedCount} Begegnung(en) konnten nicht in die Cloud hochgeladen werden.`,
          },
        };
      }
    }
    return imported;
  }

  async resetLocalOverrides(
    seasonId: string = this.activeSeasonId,
  ): Promise<void> {
    clearPendingQueue(seasonId);
    await this.fallbackLocal.resetLocalOverrides(seasonId);
  }

  getPendingCount(seasonId: string = this.activeSeasonId): number {
    return getPendingQueueCount(seasonId);
  }
}

import { TieSchema } from '../../domain/schemas';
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
import {
  LocalStorageAdapter,
  mergeTiesWithOverrides,
  readLocalOverrides,
  writeLocalOverrides,
} from './localAdapter';
import {
  clearPendingQueue,
  enqueuePendingMutation,
  getPendingQueueCount,
} from './offlineQueue';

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
 * Lazy-loaded Firestore Spark Free Tier adapter.
 *
 * Notice how `firebase/app` and `firebase/firestore` are dynamically imported
 * so Zero-Backend Local Mode pays 0 KB of Firebase SDK bundle weight.
 */
export class FirebaseFirestoreAdapter implements DataAdapter {
  readonly mode = 'firebase' as const;
  private readonly fallbackLocal = new LocalStorageAdapter();
  private readonly firebaseConfig: FirebaseConfigEnv;
  private dbPromise: Promise<unknown> | null = null;
  private firestoreModPromise: Promise<typeof import('firebase/firestore')> | null =
    null;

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

    // Emit baseline + local overrides immediately for zero-delay paint
    onUpdate(
      mergeTiesWithOverrides(seedTies, readLocalOverrides()),
      getPendingQueueCount() > 0 ? 'offline_queued' : 'idle',
    );

    void this.getFirestoreClient()
      .then(({ db, fs }) => {
        if (!active) return;
        const tiesCol = fs.collection(db, 'ties');
        unsubscribeSnapshot = fs.onSnapshot(
          tiesCol,
          (snapshot) => {
            if (!active) return;
            const cloudOverrides: Record<string, Tie> = {};
            snapshot.forEach((docSnap) => {
              const raw = docSnap.data();
              // Support disciplines stored either as array or as atomic map
              const normalizedRaw =
                raw &&
                typeof raw === 'object' &&
                raw.disciplines &&
                !Array.isArray(raw.disciplines)
                  ? {
                      ...raw,
                      disciplines: Object.values(
                        raw.disciplines as Record<string, unknown>,
                      ),
                    }
                  : raw;
              const parsed = TieSchema.safeParse({
                ...normalizedRaw,
                id: docSnap.id,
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

            if (snapshot.metadata.fromCache && getPendingQueueCount() > 0) {
              onUpdate(
                mergeTiesWithOverrides(seedTies, combined),
                'offline_queued',
              );
            } else {
              onUpdate(
                mergeTiesWithOverrides(seedTies, combined),
                snapshot.metadata.fromCache ? 'offline_queued' : 'synced_live',
              );
            }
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

    // Always write optimistic local backup first for gym-WiFi safety
    const overrides = readLocalOverrides();
    overrides[nextTie.id] = nextTie;
    writeLocalOverrides(overrides);

    try {
      const { db, fs } = await this.getFirestoreClient();
      const docRef = fs.doc(db, 'ties', nextTie.id);
      const disciplineMap: Record<string, DisciplineMatch> = {};
      for (const d of nextTie.disciplines) {
        disciplineMap[d.code] = d;
      }
      await fs.setDoc(
        docRef,
        {
          ...nextTie,
          disciplines: disciplineMap,
        },
        { merge: true },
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

    // Optimistic local backup
    const overrides = readLocalOverrides();
    overrides[nextTie.id] = nextTie;
    writeLocalOverrides(overrides);

    try {
      const { db, fs } = await this.getFirestoreClient();
      const docRef = fs.doc(db, 'ties', nextTie.id);
      // Use atomic dotted field write (`disciplines.1HD`) so two captains
      // scoring different courts simultaneously never overwrite each other.
      await fs.setDoc(
        docRef,
        {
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
        },
        { merge: true },
      );
      await fs.updateDoc(docRef, {
        [`disciplines.${disciplineCode}`]: stampedDiscipline,
        revision: nextTie.revision,
        updatedAt: nowIso,
      });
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
      // Push imported ties in background best-effort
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

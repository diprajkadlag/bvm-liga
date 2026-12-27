import {
  FeedbackArraySchema,
  FeedbackEntrySchema,
} from '../../domain/schemas';
import {
  getFirebaseEnvConfig,
  stripUndefined,
} from '../data/firebaseAdapter';
import type {
  FeedbackCategory,
  FeedbackEntry,
  FeedbackStatus,
  FeedbackSyncSource,
} from '../../types/feedback';

export const FEEDBACK_LOCAL_KEY = 'bvm_liga_v1_feedback';
export const FEEDBACK_AUTHOR_KEY = 'bvm_liga_feedback_author';

function readLocalFeedback(): FeedbackEntry[] {
  try {
    const raw = localStorage.getItem(FEEDBACK_LOCAL_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    const valid = FeedbackArraySchema.safeParse(parsed);
    if (!valid.success) {
      localStorage.removeItem(FEEDBACK_LOCAL_KEY);
      return [];
    }
    return valid.data.sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  } catch {
    return [];
  }
}

function writeLocalFeedback(entries: FeedbackEntry[]): void {
  try {
    localStorage.setItem(FEEDBACK_LOCAL_KEY, JSON.stringify(entries));
  } catch {
    // Ignore quota / restricted browsing errors
  }
}

export function readSavedAuthorName(): string {
  try {
    return localStorage.getItem(FEEDBACK_AUTHOR_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveAuthorName(name: string): void {
  try {
    if (name.trim()) {
      localStorage.setItem(FEEDBACK_AUTHOR_KEY, name.trim().slice(0, 60));
    }
  } catch {
    // Ignore storage errors
  }
}

function mergeFeedbackLists(
  cloudEntries: FeedbackEntry[],
  localEntries: FeedbackEntry[],
): FeedbackEntry[] {
  const byId = new Map<string, FeedbackEntry>();
  for (const e of localEntries) {
    byId.set(e.id, e);
  }
  for (const e of cloudEntries) {
    const local = byId.get(e.id);
    if (!local) {
      byId.set(e.id, e);
      continue;
    }
    const cloudTime = new Date(e.updatedAt ?? e.createdAt).getTime();
    const localTime = new Date(local.updatedAt ?? local.createdAt).getTime();
    if (cloudTime >= localTime) {
      byId.set(e.id, e);
    }
  }
  return Array.from(byId.values()).sort(
    (a, b) =>
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

let firestoreClientPromise: Promise<{
  db: import('firebase/firestore').Firestore;
  fs: typeof import('firebase/firestore');
}> | null = null;

async function getFirestoreClient() {
  const cfg = getFirebaseEnvConfig();
  if (!cfg) return null;
  if (!firestoreClientPromise) {
    firestoreClientPromise = (async () => {
      const [appMod, fs] = await Promise.all([
        import('firebase/app'),
        import('firebase/firestore'),
      ]);
      const app =
        appMod.getApps().length > 0
          ? appMod.getApp()
          : appMod.initializeApp(cfg);
      let db: import('firebase/firestore').Firestore;
      try {
        db = fs.initializeFirestore(app, {
          localCache: fs.persistentLocalCache({
            tabManager: fs.persistentMultipleTabManager(),
          }),
        });
      } catch {
        db = fs.getFirestore(app);
      }
      return { db, fs };
    })();
  }
  return firestoreClientPromise;
}

function isPermissionDenied(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = 'code' in err ? String(err.code) : '';
  const msg = 'message' in err ? String(err.message) : '';
  return (
    code.includes('permission-denied') ||
    msg.toLowerCase().includes('missing or insufficient permissions')
  );
}

export function subscribeFeedback(
  onUpdate: (entries: FeedbackEntry[], source: FeedbackSyncSource) => void,
): () => void {
  let active = true;
  let unsubscribeSnapshot: (() => void) | null = null;

  const localNow = readLocalFeedback();
  const hasFirebase = Boolean(getFirebaseEnvConfig());
  onUpdate(localNow, hasFirebase ? 'offline' : 'local');

  if (!hasFirebase) {
    return () => {
      active = false;
    };
  }

  void getFirestoreClient()
    .then((client) => {
      if (!active || !client) return;
      const { db, fs } = client;
      const q = fs.query(
        fs.collection(db, 'feedback'),
        fs.orderBy('createdAt', 'desc'),
      );
      unsubscribeSnapshot = fs.onSnapshot(
        q,
        { includeMetadataChanges: true },
        (snapshot) => {
          if (!active) return;
          const cloudEntries: FeedbackEntry[] = [];
          snapshot.forEach((docSnap) => {
            const parsed = FeedbackEntrySchema.safeParse({
              ...docSnap.data(),
              id: docSnap.id,
            });
            if (parsed.success) {
              cloudEntries.push(parsed.data);
            }
          });
          const merged = mergeFeedbackLists(cloudEntries, readLocalFeedback());
          const isOnline =
            typeof navigator === 'undefined' ? true : navigator.onLine;
          onUpdate(
            merged,
            !isOnline
              ? 'offline'
              : snapshot.metadata.fromCache
                ? 'local'
                : 'live',
          );
        },
        (err) => {
          if (!active) return;
          onUpdate(
            readLocalFeedback(),
            isPermissionDenied(err) ? 'rules_needed' : 'offline',
          );
        },
      );
    })
    .catch(() => {
      if (!active) return;
      onUpdate(readLocalFeedback(), 'offline');
    });

  return () => {
    active = false;
    unsubscribeSnapshot?.();
  };
}

export interface SubmitFeedbackInput {
  authorName: string;
  category: FeedbackCategory;
  area?: string;
  message: string;
}

export async function submitFeedback(
  input: SubmitFeedbackInput,
): Promise<{
  ok: boolean;
  entry?: FeedbackEntry;
  source?: FeedbackSyncSource;
  error?: string;
}> {
  const id = `fb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const candidate: FeedbackEntry = {
    id,
    authorName: input.authorName.trim(),
    category: input.category,
    ...(input.area?.trim() ? { area: input.area.trim() } : {}),
    message: input.message.trim(),
    status: 'open',
    createdAt: new Date().toISOString(),
  };

  const validation = FeedbackEntrySchema.safeParse(candidate);
  if (!validation.success) {
    return {
      ok: false,
      error: validation.error.issues[0]?.message ?? 'Eingabe ungültig.',
    };
  }

  const entry = validation.data;
  saveAuthorName(entry.authorName);

  // Optimistic local save so feedback is never lost on poor gym WiFi
  const localNext = [entry, ...readLocalFeedback()];
  writeLocalFeedback(localNext);

  const client = await getFirestoreClient();
  if (!client) {
    return { ok: true, entry, source: 'local' };
  }

  try {
    const { db, fs } = client;
    const payload = { ...entry };
    if (!payload.area) {
      delete payload.area;
    }
    await fs.setDoc(fs.doc(db, 'feedback', entry.id), stripUndefined(payload));
    return { ok: true, entry, source: 'live' };
  } catch (err) {
    return {
      ok: true,
      entry,
      source: isPermissionDenied(err) ? 'rules_needed' : 'offline',
    };
  }
}

export async function updateFeedbackStatus(
  entry: FeedbackEntry,
  nextStatus: FeedbackStatus,
): Promise<{ entry: FeedbackEntry; source: FeedbackSyncSource }> {
  const updated: FeedbackEntry = {
    ...entry,
    status: nextStatus,
    updatedAt: new Date().toISOString(),
  };

  const localNext = readLocalFeedback().map((e) =>
    e.id === entry.id ? updated : e,
  );
  if (!localNext.some((e) => e.id === entry.id)) {
    localNext.unshift(updated);
  }
  writeLocalFeedback(localNext);

  const client = await getFirestoreClient();
  if (!client) {
    return { entry: updated, source: 'local' };
  }

  try {
    const { db, fs } = client;
    await fs.updateDoc(
      fs.doc(db, 'feedback', entry.id),
      stripUndefined({
        status: nextStatus,
        updatedAt: updated.updatedAt,
      }),
    );
    return { entry: updated, source: 'live' };
  } catch (err) {
    return {
      entry: updated,
      source: isPermissionDenied(err) ? 'rules_needed' : 'offline',
    };
  }
}

const CATEGORY_HEADINGS: Record<FeedbackCategory, string> = {
  bug: 'Fehler / Bugs',
  improvement: 'Verbesserungen',
  suggestion: 'Vorschläge',
  praise: 'Lob',
};

/**
 * Formats all open feedback entries as crisp Markdown so the maintainer can
 * paste the entire club backlog into chat in one tap.
 */
export function formatOpenFeedbackForChat(entries: FeedbackEntry[]): string {
  const openItems = entries.filter((e) => e.status === 'open');
  if (openItems.length === 0) {
    return 'Aktuell gibt es kein offenes Feedback in BVM Liga.';
  }

  const sections: string[] = ['# Offenes BVM Liga Feedback'];
  for (const cat of ['bug', 'improvement', 'suggestion', 'praise'] as const) {
    const group = openItems.filter((e) => e.category === cat);
    if (group.length === 0) continue;
    sections.push(`\n## ${CATEGORY_HEADINGS[cat]} (${group.length})`);
    for (const item of group) {
      const areaTag = item.area ? ` [${item.area}]` : '';
      sections.push(`- **${item.authorName}**${areaTag}: ${item.message}`);
    }
  }
  return sections.join('\n');
}

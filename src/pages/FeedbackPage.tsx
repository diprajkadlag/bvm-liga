import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useAutoAnimate } from '@formkit/auto-animate/react';
import {
  AlertTriangle,
  Archive,
  BookOpen,
  Bug,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Lightbulb,
  MessageSquarePlus,
  RefreshCw,
  Send,
  Sparkles,
  ThumbsUp,
  Undo2,
  Wifi,
} from 'lucide-react';
import { AppDocumentationSection } from '../components/feedback/AppDocumentationSection';
import { RollingNumber } from '../components/ui/RollingNumber';
import { useCaptainAuth } from '../context/CaptainAuthContext';
import { useLeagueData } from '../context/LeagueDataContext';
import { formatGermanTimestamp } from '../domain/timezone';
import { sortTeamsCanonical } from '../types/domain';
import {
  formatOpenFeedbackForChat,
  readSavedAuthorName,
  submitFeedback,
  subscribeFeedback,
  syncPendingFeedbackToCloud,
  updateFeedbackStatus,
} from '../services/feedback/feedbackService';
import type {
  FeedbackCategory,
  FeedbackEntry,
  FeedbackSyncSource,
} from '../types/feedback';

type FilterMode =
  | 'all'
  | 'open'
  | 'done'
  | 'improvement'
  | 'bug'
  | 'suggestion'
  | 'praise';

const CATEGORY_META: Record<
  FeedbackCategory,
  {
    label: string;
    short: string;
    icon: typeof Sparkles;
    pillCls: string;
    activeCls: string;
  }
> = {
  improvement: {
    label: 'Verbesserung',
    short: 'Verbesserung',
    icon: Sparkles,
    pillCls:
      'bg-sky-50 text-sky-800 ring-1 ring-sky-200/80 dark:bg-sky-950/60 dark:text-sky-300 dark:ring-sky-800/70',
    activeCls:
      'border-sky-600 bg-sky-600 text-white dark:border-sky-500 dark:bg-sky-500 dark:text-slate-950',
  },
  bug: {
    label: 'Fehler / Bug',
    short: 'Fehler',
    icon: Bug,
    pillCls:
      'bg-rose-50 text-rose-800 ring-1 ring-rose-200/80 dark:bg-rose-950/60 dark:text-rose-300 dark:ring-rose-800/70',
    activeCls:
      'border-rose-600 bg-rose-600 text-white dark:border-rose-500 dark:bg-rose-500 dark:text-white',
  },
  suggestion: {
    label: 'Vorschlag',
    short: 'Vorschlag',
    icon: Lightbulb,
    pillCls:
      'bg-amber-50 text-amber-800 ring-1 ring-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-800/70',
    activeCls:
      'border-amber-500 bg-amber-500 text-slate-950 dark:border-amber-400 dark:bg-amber-400 dark:text-slate-950',
  },
  praise: {
    label: 'Lob',
    short: 'Lob',
    icon: ThumbsUp,
    pillCls:
      'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800/70',
    activeCls:
      'border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-slate-950',
  },
};

const AREA_OPTIONS = [
  'Allgemein',
  'Live',
  'Spielplan',
  'Spielbericht / PDF',
  'Live-Scoring',
  'Teams',
  '1. BV Mülheim 1',
  '1. BV Mülheim 2',
  '1. BV Mülheim 3',
  '1. BV Mülheim 4',
  '1. BV Mülheim 5',
  '1. BV Mülheim 6',
  '1. BV Mülheim 7',
];

const COOLDOWN_MS = 5000;

/** The visitor gets plain words, the technical reason goes to the console. */
function logReason(reason?: string) {
  if (reason) console.warn('[feedback] Nicht gesendet:', reason);
}

interface FeedbackPageProps {
  /** Changes with each visit, also when the page is already open */
  visit?: string;
}

export function FeedbackPage({ visit }: FeedbackPageProps) {
  const { isUnlocked } = useCaptainAuth();
  const { teams, adapterMode } = useLeagueData();
  const isCloudMode = adapterMode === 'firebase';
  const [listRef] = useAutoAnimate<HTMLDivElement>({
    duration: 200,
    easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
  });

  const [entries, setEntries] = useState<FeedbackEntry[]>([]);
  const [syncSource, setSyncSource] = useState<FeedbackSyncSource>('local');
  const [unsyncedIds, setUnsyncedIds] = useState<Set<string>>(() => new Set());
  const [retryingSync, setRetryingSync] = useState(false);
  const [filter, setFilter] = useState<FilterMode>('all');

  const [authorName, setAuthorName] = useState<string>(readSavedAuthorName);
  const [category, setCategory] = useState<FeedbackCategory>('improvement');
  const [area, setArea] = useState<string>('Allgemein');
  const [message, setMessage] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [formNotice, setFormNotice] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [copiedChat, setCopiedChat] = useState(false);

  useEffect(() => {
    const unsubscribe = subscribeFeedback((nextEntries, nextSource, meta) => {
      setEntries(nextEntries);
      setSyncSource(nextSource);
      if (meta) {
        setUnsyncedIds(new Set(meta.unsyncedIds));
        logReason(meta.lastError);
      }
    });
    return unsubscribe;
  }, []);

  // Support deep link #/feedback?section=dokumentation without requiring a Router hook
  const wasOpenRef = useRef(false);
  useEffect(() => {
    const wasOpen = wasOpenRef.current;
    wasOpenRef.current = true;
    if (!window.location.hash.includes('section=dokumentation')) return;
    const timer = window.setTimeout(() => {
      // After "back" the page is already at its old position
      if (!wasOpen && window.scrollY > 0) return;
      document
        .getElementById('dokumentation')
        ?.scrollIntoView?.({ behavior: 'auto', block: 'start' });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [visit]);

  const handleManualSync = async () => {
    setRetryingSync(true);
    const res = await syncPendingFeedbackToCloud();
    setRetryingSync(false);
    setSyncSource(res.source);
    setUnsyncedIds(new Set(res.unsyncedIds));
    logReason(res.lastError);
    if (res.failedCount === 0 && res.syncedCount > 0) {
      setFormNotice({
        type: 'ok',
        text: `${res.syncedCount === 1 ? '1 Eintrag' : `${res.syncedCount} Einträge`} gesendet.`,
      });
    } else if (res.failedCount > 0) {
      setFormNotice({
        type: 'err',
        text: 'Senden nicht möglich. Bitte Internet oder Werbeblocker prüfen und noch einmal versuchen.',
      });
    }
  };

  const areaOptions = useMemo(() => {
    if (teams.length === 0) return AREA_OPTIONS;
    const base = [
      'Allgemein',
      'Live',
      'Spielplan',
      'Spielbericht / PDF',
      'Live-Scoring',
      'Teams',
    ];
    const teamLabels = sortTeamsCanonical(teams).map((t) => t.name);
    return [...base, ...teamLabels];
  }, [teams]);

  const publicEntries = useMemo(
    () => entries.filter((e) => e.status !== 'archived'),
    [entries],
  );

  const openCount = useMemo(
    () => publicEntries.filter((e) => e.status === 'open').length,
    [publicEntries],
  );

  const doneCount = useMemo(
    () => publicEntries.filter((e) => e.status === 'done').length,
    [publicEntries],
  );

  const filteredEntries = useMemo(() => {
    return publicEntries.filter((e) => {
      if (filter === 'all') return true;
      if (filter === 'open') return e.status === 'open';
      if (filter === 'done') return e.status === 'done';
      return e.category === filter;
    });
  }, [publicEntries, filter]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormNotice(null);

    const now = Date.now();
    if (now < cooldownUntil) {
      setFormNotice({
        type: 'err',
        text: 'Bitte kurz warten, bevor du einen weiteren Eintrag absendest.',
      });
      return;
    }

    if (!authorName.trim()) {
      setFormNotice({ type: 'err', text: 'Bitte deinen Namen eingeben.' });
      return;
    }
    if (message.trim().length < 3) {
      setFormNotice({
        type: 'err',
        text: 'Bitte schreibe mindestens 3 Zeichen Feedback.',
      });
      return;
    }

    setSubmitting(true);
    const result = await submitFeedback({
      authorName,
      category,
      area,
      message,
    });
    setSubmitting(false);

    if (!result.ok || !result.entry) {
      setFormNotice({
        type: 'err',
        text: result.error ?? 'Feedback konnte nicht gespeichert werden.',
      });
      return;
    }

    // Optimistically reflect right away (especially in Local Mode without snapshot)
    setEntries((prev) =>
      prev.some((x) => x.id === result.entry!.id)
        ? prev
        : [result.entry!, ...prev],
    );
    if (result.source) {
      setSyncSource(result.source);
    }
    if (result.source === 'live') {
      setUnsyncedIds((prev) => {
        const next = new Set(prev);
        next.delete(result.entry!.id);
        return next;
      });
    } else if (isCloudMode) {
      setUnsyncedIds((prev) => new Set(prev).add(result.entry!.id));
      logReason(result.syncError);
    }
    setMessage('');
    setCooldownUntil(Date.now() + COOLDOWN_MS);
    setFormNotice({
      type:
        isCloudMode && result.source !== 'live' ? 'err' : 'ok',
      text:
        result.source === 'live'
          ? 'Vielen Dank! Dein Feedback ist jetzt für alle sichtbar.'
          : result.source === 'rules_needed'
            ? 'Nur auf diesem Gerät gespeichert. Das Feedback-Board nimmt gerade keine Einträge an.'
            : isCloudMode
              ? 'Nur auf diesem Gerät gespeichert. Bitte Internet oder Werbeblocker prüfen und dann „Jetzt synchronisieren“ antippen.'
              : 'Vielen Dank! Dein Feedback wurde lokal gespeichert.',
    });
  };

  const handleStatusToggle = async (
    entry: FeedbackEntry,
    nextStatus: 'open' | 'done' | 'archived',
  ) => {
    const res = await updateFeedbackStatus(entry, nextStatus);
    setEntries((prev) => prev.map((e) => (e.id === entry.id ? res.entry : e)));
    setSyncSource(res.source);
  };

  const handleCopyForChat = async () => {
    const md = formatOpenFeedbackForChat(publicEntries);
    try {
      await navigator.clipboard.writeText(md);
      setCopiedChat(true);
      window.setTimeout(() => setCopiedChat(false), 2200);
    } catch {
      window.prompt('Offenes Feedback kopieren:', md);
    }
  };

  return (
    <div className="space-y-6">
      {/* Submission Broadcast Card */}
      <section className="doc-print-hide overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-[#111827]">
        <div className="bg-slate-950 px-5 py-4 text-white sm:px-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">
                <MessageSquarePlus
                  className="h-3.5 w-3.5 text-red-500"
                  aria-hidden="true"
                />
                Feedback &amp; More
              </span>
              <h1 className="mt-1 text-xl font-black tracking-tight sm:text-2xl">
                Feedback &amp; More
              </h1>
              <p className="mt-1 text-xs text-slate-300">
                Fehler, Ideen oder Wünsche teilen — plus kurze App-Dokumentation
                unten auf dieser Seite.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  document
                    .getElementById('dokumentation')
                    ?.scrollIntoView?.({ behavior: 'smooth' })
                }
                className="press-scale touch-manipulation inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-900 px-3 py-1 text-[11px] font-semibold text-slate-200 transition-colors hover:border-slate-500 hover:text-white"
              >
                <BookOpen
                  className="h-3.5 w-3.5 text-red-400"
                  aria-hidden="true"
                />
                <span>Dokumentation ↓</span>
              </button>

              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                  syncSource === 'live'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : syncSource === 'rules_needed'
                      ? 'bg-amber-500/20 text-amber-300'
                      : 'bg-slate-800 text-slate-300'
                }`}
              >
                <Wifi className="h-3 w-3" aria-hidden="true" />
                <span>
                  {syncSource === 'live'
                    ? 'Live für alle'
                    : syncSource === 'rules_needed'
                      ? 'Nicht verbunden'
                      : syncSource === 'offline'
                        ? 'Offline gepuffert'
                        : 'Lokal'}
                </span>
              </span>
            </div>
          </div>
        </div>
        <div className="h-[2px] bg-bvm-crimson dark:bg-bvm-red-dark" />

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 p-5 sm:p-7">
          {syncSource === 'rules_needed' && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/50 dark:text-amber-200">
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>
                Das Feedback-Board nimmt gerade keine Einträge an. Neue Einträge
                bleiben so lange auf diesem Gerät.
                {isUnlocked &&
                  ' Für den Betreiber: Bitte die Datei firestore.rules in der Firebase Console veröffentlichen.'}
              </span>
            </div>
          )}

          {/* Category Selector */}
          <div className="space-y-1.5">
            <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Kategorie
            </span>
            <div
              className="flex flex-wrap gap-2"
              role="group"
              aria-label="Kategorie wählen"
            >
              {(
                ['improvement', 'bug', 'suggestion', 'praise'] as const
              ).map((key) => {
                const meta = CATEGORY_META[key];
                const Icon = meta.icon;
                const active = category === key;
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setCategory(key)}
                    className={`press-scale touch-manipulation inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-bold transition-colors ${
                      active
                        ? meta.activeCls
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{meta.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="feedback-author"
                className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
              >
                Dein Name *
              </label>
              <input
                id="feedback-author"
                type="text"
                maxLength={60}
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                placeholder="z. B. Lukas oder Max (M7)"
                required
                className="h-11 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-sm text-slate-950 caret-red-600 transition-colors placeholder:text-slate-400 focus:border-red-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:caret-red-400 dark:placeholder:text-slate-500 dark:focus:border-red-500 dark:focus:bg-slate-950"
              />
            </div>

            <div>
              <label
                htmlFor="feedback-area"
                className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
              >
                Bereich / Team (optional)
              </label>
              <select
                id="feedback-area"
                value={area}
                onChange={(e) => setArea(e.target.value)}
                className="h-11 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm font-medium text-slate-950 caret-red-600 transition-colors placeholder:text-slate-400 focus:border-red-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:caret-red-400 dark:placeholder:text-slate-500 dark:focus:border-red-500 dark:focus:bg-slate-950"
              >
                {areaOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="feedback-message"
                className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
              >
                Was können wir verbessern? *
              </label>
              <span className="tabular-nums text-[11px] text-slate-400">
                {message.length}/1200
              </span>
            </div>
            <textarea
              id="feedback-message"
              rows={3}
              maxLength={1200}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Beschreibe kurz den Fehler, die Idee oder was dir aufgefallen ist…"
              className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3.5 text-sm leading-relaxed text-slate-950 caret-red-600 transition-colors placeholder:text-slate-400 focus:border-red-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:caret-red-400 dark:placeholder:text-slate-500 dark:focus:border-red-500 dark:focus:bg-slate-950"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Hinweis: Einträge sind öffentlich für alle sichtbar, die den Link
              nutzen.
            </p>

            <button
              type="submit"
              disabled={submitting}
              className="press-scale touch-manipulation inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-bvm-crimson px-5 text-sm font-bold text-white shadow-xs transition-colors hover:bg-bvm-crimson-hover disabled:opacity-60 dark:bg-bvm-crimson-dark dark:hover:bg-red-800"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              <span>{submitting ? 'Sende…' : 'Feedback absenden'}</span>
            </button>
          </div>

          {formNotice && (
            <div
              role="status"
              className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                formNotice.type === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300'
                  : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300'
              }`}
            >
              {formNotice.text}
            </div>
          )}
        </form>
      </section>

      {/* Public Feedback Board */}
      <section className="doc-print-hide space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 px-1">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-sm font-extrabold uppercase tracking-[0.12em] text-slate-700 dark:text-slate-200">
              Alle Rückmeldungen
            </h2>
            <div className="flex items-center gap-2 text-xs font-bold">
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-200/80 px-2.5 py-0.5 text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                <RollingNumber value={openCount} />
                <span>Offen</span>
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                <RollingNumber value={doneCount} />
                <span>Erledigt</span>
              </span>
            </div>
          </div>

          {isUnlocked && (
            <button
              type="button"
              onClick={() => void handleCopyForChat()}
              className="press-scale touch-manipulation inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {copiedChat ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  <span>Kopiert</span>
                </>
              ) : (
                <>
                  <ClipboardCopy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Offenes Feedback kopieren</span>
                </>
              )}
            </button>
          )}
        </div>

        {/* Filter Chips */}
        <div
          className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5"
          role="group"
          aria-label="Feedback filtern"
        >
          {(
            [
              ['all', 'Alle'],
              ['open', 'Offen'],
              ['improvement', 'Verbesserung'],
              ['bug', 'Fehler'],
              ['suggestion', 'Vorschlag'],
              ['praise', 'Lob'],
              ['done', 'Erledigt'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
              className={`press-scale touch-manipulation min-h-[36px] shrink-0 rounded-full border px-3.5 py-1 text-xs font-bold transition-colors ${
                filter === key
                  ? 'border-slate-950 bg-slate-950 text-white dark:border-white dark:bg-white dark:text-slate-950'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Unsynced Local Feedback Banner (only in Cloud/Firebase mode) */}
        {isCloudMode && unsyncedIds.size > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-100">
            <div className="flex items-start gap-2">
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
                aria-hidden="true"
              />
              <div>
                <strong>
                  {unsyncedIds.size}{' '}
                  {unsyncedIds.size === 1
                    ? 'Eintrag ist'
                    : 'Einträge sind'}{' '}
                  noch nur lokal auf diesem Gerät gespeichert
                </strong>{' '}
                (noch nicht auf anderen Geräten sichtbar).
              </div>
            </div>
            <button
              type="button"
              disabled={retryingSync}
              onClick={() => void handleManualSync()}
              className="press-scale touch-manipulation inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg bg-amber-700 px-3 text-xs font-bold text-white transition-colors hover:bg-amber-800 disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${retryingSync ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>
                {retryingSync ? 'Synchronisiere…' : 'Jetzt synchronisieren'}
              </span>
            </button>
          </div>
        )}

        {/* Feedback Entries List */}
        {filteredEntries.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-12 text-center dark:border-slate-700 dark:bg-[#111827]">
            <MessageSquarePlus
              className="mx-auto h-7 w-7 text-slate-300 dark:text-slate-600"
              aria-hidden="true"
            />
            <p className="mt-2 text-sm font-semibold text-slate-700 dark:text-slate-300">
              {publicEntries.length === 0
                ? 'Noch kein Feedback vorhanden'
                : 'Keine Einträge in diesem Filter'}
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {publicEntries.length === 0
                ? 'Schreibe oben die erste Idee oder Fehlermeldung!'
                : 'Wähle oben einen anderen Filter.'}
            </p>
          </div>
        ) : (
          <div ref={listRef} className="space-y-2.5">
            {filteredEntries.map((entry) => {
              const meta = CATEGORY_META[entry.category];
              const Icon = meta.icon;
              const isDone = entry.status === 'done';

              return (
                <article
                  key={entry.id}
                  className={`rounded-2xl border bg-white p-4 shadow-xs transition-colors sm:p-5 dark:bg-[#111827] ${
                    isDone
                      ? 'border-emerald-200/80 opacity-85 dark:border-emerald-900/60'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${meta.pillCls}`}
                      >
                        <Icon className="h-3 w-3" aria-hidden="true" />
                        <span>{meta.short}</span>
                      </span>
                      {entry.area && entry.area !== 'Allgemein' && (
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {entry.area}
                        </span>
                      )}
                      {isDone && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          Erledigt
                        </span>
                      )}
                      {isCloudMode && unsyncedIds.has(entry.id) && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-900 ring-1 ring-amber-300/80 dark:bg-amber-950/70 dark:text-amber-200 dark:ring-amber-800">
                          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                          Nur lokal
                        </span>
                      )}
                    </div>

                    <span className="tabular-nums text-[11px] text-slate-400">
                      {formatGermanTimestamp(entry.createdAt)}
                    </span>
                  </div>

                  <p className="mt-2.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-800 dark:text-slate-100">
                    {entry.message}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      — {entry.authorName}
                    </span>

                    {isUnlocked && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void handleStatusToggle(
                              entry,
                              isDone ? 'open' : 'done',
                            )
                          }
                          className="touch-manipulation inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          {isDone ? (
                            <>
                              <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Wieder öffnen</span>
                            </>
                          ) : (
                            <>
                              <CheckCircle2
                                className="h-3.5 w-3.5 text-emerald-600"
                                aria-hidden="true"
                              />
                              <span>Erledigt</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handleStatusToggle(entry, 'archived')
                          }
                          title="Aus der öffentlichen Liste ausblenden"
                          className="touch-manipulation inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-[11px] font-semibold text-slate-500 hover:bg-rose-50 hover:text-rose-700 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-rose-950/40 dark:hover:text-rose-300"
                        >
                          <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Archivieren</span>
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <AppDocumentationSection />
    </div>
  );
}

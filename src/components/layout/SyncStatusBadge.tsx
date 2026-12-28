import {
  AlertTriangle,
  CheckCircle2,
  CloudOff,
  Radio,
  Wifi,
} from 'lucide-react';
import type { AdapterMode, SyncStatus } from '../../types/sync';

interface SyncStatusBadgeProps {
  status: SyncStatus;
  adapterMode: AdapterMode;
  pendingCount: number;
  compact?: boolean;
}

export function SyncStatusBadge({
  status,
  adapterMode,
  pendingCount,
  compact = false,
}: SyncStatusBadgeProps) {
  if (status === 'offline_queued') {
    const label =
      pendingCount > 0
        ? `Offline gepuffert (${pendingCount})`
        : 'Offline gepuffert';
    return (
      <span
        role="img"
        className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/60 dark:text-amber-300"
        title={label}
        aria-label={label}
      >
        <CloudOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {!compact && <span className="whitespace-nowrap">{label}</span>}
      </span>
    );
  }

  if (status === 'sync_error') {
    return (
      <span
        role="img"
        className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/60 dark:text-rose-300"
        title="Sync-Fehler"
        aria-label="Sync-Fehler"
      >
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {!compact && <span className="whitespace-nowrap">Sync-Fehler</span>}
      </span>
    );
  }

  if (status === 'synced_live') {
    return (
      <span
        role="img"
        className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/60 dark:text-emerald-300"
        title="Live synchronisiert"
        aria-label="Live synchronisiert"
      >
        <Wifi className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {!compact && (
          <span className="whitespace-nowrap">Live synchronisiert</span>
        )}
      </span>
    );
  }

  if (status === 'saved_local') {
    return (
      <span
        role="img"
        className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/60 dark:text-emerald-300"
        title="Gespeichert (lokal)"
        aria-label="Gespeichert (lokal)"
      >
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {!compact && <span className="whitespace-nowrap">Gespeichert</span>}
      </span>
    );
  }

  const idleLabel = adapterMode === 'firebase' ? 'Cloud bereit' : 'Lokal-Modus';
  return (
    <span
      role="img"
      className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300"
      title={idleLabel}
      aria-label={idleLabel}
    >
      <Radio className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      {!compact && <span className="whitespace-nowrap">{idleLabel}</span>}
    </span>
  );
}

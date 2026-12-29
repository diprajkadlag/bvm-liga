import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Download,
  RotateCcw,
  Share2,
  ShieldCheck,
  Upload,
  UserCheck,
  Users,
} from 'lucide-react';
import { useLeagueData } from '../../context/LeagueDataContext';
import { summarizeTie } from '../../domain/aggregation';
import { formatIsoDateForFilename } from '../../domain/timezone';
import {
  getDisciplineOrderForTie,
  isBundesligaTie,
  type Tie,
  type TieStatus,
} from '../../types/domain';
import type { ImportResult } from '../../types/sync';
import { downloadFile } from '../../utils/downloadFile';

interface CaptainToolbarProps {
  tie: Tie;
  filledLineupCount?: number;
  guestLinkActive?: boolean;
  guestSubmitted?: boolean;
  onOpenLineupWizard?: () => void;
  onOpenOpponentShare?: () => void;
  onShareLiveLink?: () => void;
  /** Gives back `false` when the entries are still there */
  onResetMatch?: () => Promise<boolean>;
  onUpdateTie: (next: Tie) => Promise<void>;
  onExportJson: () => string;
  onImportJson: (raw: string) => Promise<ImportResult>;
  onResetLocal: () => Promise<void>;
}

const STATUS_OPTIONS: { value: TieStatus; label: string }[] = [
  { value: 'scheduled', label: 'Geplant' },
  { value: 'live', label: 'Live' },
  { value: 'completed', label: 'Beendet' },
];

const labelOf = (status: TieStatus) =>
  STATUS_OPTIONS.find((option) => option.value === status)?.label ?? status;

export function CaptainToolbar({
  tie,
  filledLineupCount = 0,
  guestLinkActive = false,
  guestSubmitted = false,
  onOpenLineupWizard,
  onOpenOpponentShare,
  onShareLiveLink,
  onResetMatch,
  onUpdateTie,
  onExportJson,
  onImportJson,
  onResetLocal,
}: CaptainToolbarProps) {
  const { adapterMode, pendingCount } = useLeagueData();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [confirmComplete, setConfirmComplete] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const summary = summarizeTie(tie);
  const totalMatches = getDisciplineOrderForTie(tie).length;
  const source = isBundesligaTie(tie) ? 'badminton.de' : 'turnier.de';

  // The app never hides a result or a cancellation of turnier.de
  const isFixedByLeague =
    tie.syncSource === 'github-sync' &&
    (tie.status === 'completed' || tie.status === 'cancelled');
  const refuseChange = () =>
    setMessage({
      type: 'err',
      text: `Status und Wertung kommen von ${source}. Sie lassen sich hier nicht ändern.`,
    });

  const handleStatusChange = async (nextStatus: TieStatus) => {
    if (nextStatus === tie.status) return;
    if (isFixedByLeague) {
      refuseChange();
      return;
    }
    if (
      nextStatus === 'completed' &&
      !tie.tieWalkover &&
      summary.decidedDisciplines < totalMatches
    ) {
      setConfirmComplete(true);
      return;
    }
    await onUpdateTie({ ...tie, status: nextStatus });
    setMessage({
      type: 'ok',
      text: `Status auf „${labelOf(nextStatus)}“ gesetzt.`,
    });
  };

  const handleTieWalkover = async (
    value: 'none' | 'home_walkover_win' | 'away_walkover_win',
  ) => {
    if (isFixedByLeague) {
      refuseChange();
    } else if (value === 'none') {
      const regular: Tie = { ...tie, tieWalkover: null };
      const hasStarted = tie.disciplines.some(
        (d) => d.sets.length > 0 || d.outcome !== 'pending',
      );
      // "Kampflos" had set "Beendet". Without it the results say how far the match is.
      const status: TieStatus =
        tie.officialHeadlineScore ||
        summarizeTie(regular).decidedDisciplines === totalMatches
          ? 'completed'
          : hasStarted
            ? 'live'
            : 'scheduled';
      await onUpdateTie({ ...regular, status });
      setMessage({
        type: 'ok',
        text: `„Kampflos“ zurückgenommen. Der Status ist jetzt „${labelOf(status)}“.`,
      });
    } else {
      await onUpdateTie({
        ...tie,
        tieWalkover: value,
        status: 'completed',
      });
      setMessage({
        type: 'ok',
        text:
          value === 'home_walkover_win'
            ? `Gesamtspiel kampflos für Heim (${totalMatches}:0) gewertet.`
            : `Gesamtspiel kampflos für Gast (0:${totalMatches}) gewertet.`,
      });
    }
  };

  const handleExport = () => {
    downloadFile(
      new Blob([onExportJson()], { type: 'application/json' }),
      `ties_${formatIsoDateForFilename(new Date().toISOString())}.json`,
    );
    setMessage({ type: 'ok', text: 'JSON-Backup: Download gestartet.' });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    const result = await onImportJson(text);
    if (result.ok) {
      setMessage({
        type: 'ok',
        text: `${result.importedCount} Begegnung(en) importiert (${result.skippedCount} übersprungen).`,
      });
    } else {
      setMessage({
        type: 'err',
        text: result.error ?? 'Import fehlgeschlagen.',
      });
    }
  };

  const handleResetMatch = async () => {
    if (!onResetMatch) return;
    const isOnline = adapterMode === 'firebase';
    const ok = window.confirm(
      `Alle Eingaben zu dieser Begegnung${isOnline ? ' auf allen Geräten' : ''} löschen? Spielstände, Namen, Gegner-Link und Unterschriften werden entfernt. Danach gilt wieder der Stand von ${source}.`,
    );
    if (!ok) return;
    if (await onResetMatch()) {
      setMessage({
        type: 'ok',
        text: `Eingaben gelöscht. Es gilt wieder der Stand von ${source}.`,
      });
    } else {
      setMessage({
        type: 'err',
        text: `Zurücksetzen nicht möglich. Die Eingaben sind noch da.${isOnline ? ' Bitte die Team-PIN prüfen.' : ''}`,
      });
    }
  };

  const handleReset = async () => {
    const unsent =
      pendingCount > 0
        ? ` Achtung: Noch nicht gesendete Eingaben gehen dabei verloren (Anzahl: ${pendingCount}).`
        : '';
    const promptText =
      adapterMode === 'firebase'
        ? `Nur den lokalen Browser-Cache leeren? Cloud-Spielstände bleiben erhalten und werden neu geladen.${unsent}`
        : 'Achtung (Lokal-Modus): Alle lokal gespeicherten Spielstände und Gegner-Aufstellungen in diesem Browser werden unwiderruflich gelöscht. Vorher bei Bedarf mit „Export JSON“ sichern. Fortfahren?';
    const ok = window.confirm(promptText);
    if (!ok) return;
    await onResetLocal();
    setMessage({
      type: 'ok',
      text:
        adapterMode === 'firebase'
          ? 'Browser-Cache geleert.'
          : 'Lokale Änderungen gelöscht.',
    });
  };

  return (
    <section className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 sm:p-5 dark:border-emerald-900/70 dark:bg-emerald-950/25">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          <span>Kapitän-Steuerung</span>
        </div>

        {/* Status Stepper */}
        <div
          className="inline-flex rounded-xl border border-emerald-200 bg-white p-1 dark:border-emerald-800/70 dark:bg-slate-900"
          role="group"
          aria-label="Begegnungsstatus"
        >
          {STATUS_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              aria-pressed={tie.status === opt.value}
              onClick={() => void handleStatusChange(opt.value)}
              className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors ${
                tie.status === opt.value
                  ? opt.value === 'live'
                    ? 'bg-red-600 text-white'
                    : opt.value === 'completed'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* 3 Big Senior-Friendly Primary Actions */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        {onOpenLineupWizard && (
          <button
            type="button"
            onClick={onOpenLineupWizard}
            className="press-scale touch-manipulation flex min-h-[52px] items-center justify-between gap-2 rounded-xl bg-slate-950 px-4 py-2.5 text-left text-sm font-bold text-white shadow-xs transition-colors hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
          >
            <span className="inline-flex items-center gap-2">
              <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Aufstellung (alle {totalMatches} Spiele)</span>
            </span>
            <span className="tabular-nums shrink-0 rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-extrabold dark:bg-slate-950/15">
              {filledLineupCount}/{totalMatches}
            </span>
          </button>
        )}

        {onOpenOpponentShare && (
          <button
            type="button"
            onClick={onOpenOpponentShare}
            className="press-scale touch-manipulation flex min-h-[52px] items-center justify-between gap-2 rounded-xl border border-emerald-300 bg-white px-4 py-2.5 text-left text-sm font-bold text-emerald-900 shadow-xs transition-colors hover:bg-emerald-50 dark:border-emerald-700 dark:bg-slate-900 dark:text-emerald-200 dark:hover:bg-emerald-950/50"
          >
            <span className="inline-flex items-center gap-2">
              <UserCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <span>Gegner-Link (nur Aufstellung)</span>
            </span>
            {guestLinkActive && (
              <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                {guestSubmitted ? '✓ Gesendet' : 'Aktiv'}
              </span>
            )}
          </button>
        )}

        {onShareLiveLink && (
          <button
            type="button"
            onClick={onShareLiveLink}
            className="press-scale touch-manipulation flex min-h-[52px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-900 shadow-xs transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:hover:bg-slate-800"
          >
            <Share2 className="h-4 w-4 shrink-0 text-bvm-crimson dark:text-bvm-crimson-accent" aria-hidden="true" />
            <span>Live-Link teilen (Zuschauer)</span>
          </button>
        )}
      </div>

      {/* Confirmation Guard when ending a tie with open disciplines */}
      {confirmComplete && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Erst {summary.decidedDisciplines} von {totalMatches} Disziplinen sind
              entschieden. Trotzdem als <strong>Beendet</strong> markieren?
            </span>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setConfirmComplete(false)}
              className="rounded-md border border-amber-400 px-2.5 py-1 font-semibold hover:bg-amber-100 dark:hover:bg-amber-900/50"
            >
              Abbrechen
            </button>
            <button
              type="button"
              onClick={async () => {
                setConfirmComplete(false);
                await onUpdateTie({ ...tie, status: 'completed' });
                setMessage({
                  type: 'ok',
                  text: 'Begegnung als „Beendet“ markiert.',
                });
              }}
              className="rounded-md bg-amber-700 px-2.5 py-1 font-semibold text-white hover:bg-amber-800"
            >
              Ja, beenden
            </button>
          </div>
        </div>
      )}

      {/* Expandable Secondary Admin / Backup Tools */}
      <div className="border-t border-emerald-200/70 pt-2.5 dark:border-emerald-900/50">
        <button
          type="button"
          onClick={() => setShowAdvanced((prev) => !prev)}
          aria-expanded={showAdvanced}
          className="inline-flex min-h-[34px] items-center gap-1.5 text-xs font-semibold text-emerald-900/80 hover:text-emerald-950 dark:text-emerald-300/80 dark:hover:text-emerald-200"
        >
          <span>Weitere Optionen (Backup / Kampflos)</span>
          {showAdvanced ? (
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          )}
        </button>

        {showAdvanced && (
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor="tie-walkover-select">
              Gesamtspiel Sonderwertung
            </label>
            <select
              id="tie-walkover-select"
              value={tie.tieWalkover ?? 'none'}
              onChange={(e) =>
                void handleTieWalkover(
                  e.target.value as
                    | 'none'
                    | 'home_walkover_win'
                    | 'away_walkover_win',
                )
              }
              className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value="none">Gesamtspiel: Regulär</option>
              <option value="home_walkover_win">
                Kampflos für Heim ({totalMatches}:0)
              </option>
              <option value="away_walkover_win">
                Kampflos für Gast (0:{totalMatches})
              </option>
            </select>

            <button
              type="button"
              onClick={handleExport}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Export JSON</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Import JSON</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => void handleImportFile(e)}
            />

            {onResetMatch && (
              <button
                type="button"
                onClick={() => void handleResetMatch()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 text-xs font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950/70"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Begegnung zurücksetzen</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleReset()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 hover:bg-rose-50 hover:text-rose-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-rose-950/40 dark:hover:text-rose-300"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Browser-Cache leeren</span>
            </button>
          </div>
        )}
      </div>

      {message && (
        <p
          className={`text-xs font-bold ${
            message.type === 'ok'
              ? 'text-emerald-800 dark:text-emerald-300'
              : 'text-rose-700 dark:text-rose-300'
          }`}
          role="status"
        >
          {message.text}
        </p>
      )}
    </section>
  );
}

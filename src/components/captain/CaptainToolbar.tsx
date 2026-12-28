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
import { getDisciplineOrderForTie, type Tie, type TieStatus } from '../../types/domain';
import type { ImportResult } from '../../types/sync';

interface CaptainToolbarProps {
  tie: Tie;
  filledLineupCount?: number;
  guestLinkActive?: boolean;
  guestSubmitted?: boolean;
  onOpenLineupWizard?: () => void;
  onOpenOpponentShare?: () => void;
  onShareLiveLink?: () => void;
  onResetMatch?: () => Promise<void>;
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
  const { adapterMode } = useLeagueData();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [confirmComplete, setConfirmComplete] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const summary = summarizeTie(tie);
  const totalMatches = getDisciplineOrderForTie(tie).length;

  const handleStatusChange = async (nextStatus: TieStatus) => {
    if (nextStatus === tie.status) return;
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
      text: `Status auf „${STATUS_OPTIONS.find((s) => s.value === nextStatus)?.label ?? nextStatus}“ gesetzt.`,
    });
  };

  const handleTieWalkover = async (
    value: 'none' | 'home_walkover_win' | 'away_walkover_win',
  ) => {
    if (value === 'none') {
      await onUpdateTie({ ...tie, tieWalkover: null });
      setMessage({ type: 'ok', text: 'Gesamt-Kampflos zurückgesetzt.' });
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
    const content = onExportJson();
    const blob = new Blob([content], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ties_${formatIsoDateForFilename(new Date().toISOString())}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setMessage({ type: 'ok', text: 'JSON-Backup heruntergeladen.' });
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
    const ok = window.confirm(
      'Diese Begegnung komplett zurücksetzen? Alle Spielstände, Spielernamen und der Gegner-Link werden auf allen Geräten geleert.',
    );
    if (!ok) return;
    await onResetMatch();
    setMessage({
      type: 'ok',
      text: 'Begegnung auf allen Geräten zurückgesetzt.',
    });
  };

  const handleReset = async () => {
    const promptText =
      adapterMode === 'firebase'
        ? 'Nur den lokalen Browser-Cache leeren? Cloud-Spielstände bleiben erhalten und werden neu geladen.'
        : 'Achtung (Lokal-Modus): Alle lokal gespeicherten Spielstände und Gegner-Aufstellungen in diesem Browser werden unwiderruflich gelöscht. Vorher ggf. „JSON-Backup“ herunterladen. Fortfahren?';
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
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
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
                <span>Begegnung zurücksetzen (Testdaten)</span>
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

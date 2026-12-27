import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Download,
  RotateCcw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { summarizeTie } from '../../domain/aggregation';
import { formatIsoDateForFilename } from '../../domain/timezone';
import type { Tie, TieStatus } from '../../types/domain';
import type { ImportResult } from '../../types/sync';

interface CaptainToolbarProps {
  tie: Tie;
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
  onUpdateTie,
  onExportJson,
  onImportJson,
  onResetLocal,
}: CaptainToolbarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [confirmComplete, setConfirmComplete] = useState(false);

  const summary = summarizeTie(tie);

  const handleStatusChange = async (nextStatus: TieStatus) => {
    if (nextStatus === tie.status) return;
    if (
      nextStatus === 'completed' &&
      !tie.tieWalkover &&
      summary.decidedDisciplines < 8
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
            ? 'Gesamtspiel kampflos für Heim (8:0) gewertet.'
            : 'Gesamtspiel kampflos für Gast (0:8) gewertet.',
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

  const handleReset = async () => {
    const ok = window.confirm(
      'Alle lokalen Änderungen im Browser verwerfen und Standarddaten wiederherstellen?',
    );
    if (!ok) return;
    await onResetLocal();
    setMessage({ type: 'ok', text: 'Lokale Änderungen zurückgesetzt.' });
  };

  return (
    <section className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 dark:border-emerald-900/70 dark:bg-emerald-950/25">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          <span>Kapitän-Steuerung</span>
        </div>

        {/* Status Stepper */}
        <div
          className="inline-flex rounded-lg border border-emerald-200 bg-white p-1 dark:border-emerald-800/70 dark:bg-slate-900"
          role="group"
          aria-label="Begegnungsstatus"
        >
          {STATUS_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => void handleStatusChange(opt.value)}
              className={`rounded-md px-3 py-1.5 text-xs font-bold transition-colors ${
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

      {/* Confirmation Guard when ending a tie with open disciplines */}
      {confirmComplete && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Erst {summary.decidedDisciplines} von 8 Disziplinen sind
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

      {/* Secondary Controls */}
      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-emerald-200/70 pt-3 dark:border-emerald-900/50">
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
            Kampflos für Heim (8:0)
          </option>
          <option value="away_walkover_win">
            Kampflos für Gast (0:8)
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

        <button
          type="button"
          onClick={() => void handleReset()}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 hover:bg-rose-50 hover:text-rose-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-rose-950/40 dark:hover:text-rose-300"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Zurücksetzen</span>
        </button>
      </div>

      {message && (
        <p
          className={`mt-2.5 text-xs font-medium ${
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

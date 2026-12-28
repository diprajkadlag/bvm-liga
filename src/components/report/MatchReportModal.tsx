import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ChevronDown,
  FileDown,
  Loader2,
  PenLine,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import { SignaturePreview } from './SignaturePreview';
import { SignatureScreen } from './SignatureScreen';
import {
  buildIncidentText,
  buildReportContent,
  fingerprintReport,
  isSameReport,
  listMissingFields,
  reportLabel,
  type ReportDetails,
  type SignatureSlot,
} from '../../domain/matchReport';
import type { Signature } from '../../domain/signature';
import { formatGermanTimestamp } from '../../domain/timezone';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import { createReportFile } from '../../services/report/createReportFile';
import {
  loadReport,
  reportStorageKey,
  saveReport,
  type StoredReport,
} from '../../services/report/reportStorage';
import type { Team, TeamRoster, Tie, Venue } from '../../types/domain';
import { downloadFile } from '../../utils/downloadFile';

interface MatchReportModalProps {
  tie: Tie;
  team?: Team;
  venue?: Venue;
  rostersByTeamId: Map<string, TeamRoster>;
  onClose: () => void;
}

const labelClass =
  'mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400';
// 16 px on a phone: an iPhone enlarges the page for a field with smaller text
const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 text-base text-slate-900 disabled:opacity-60 sm:text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';
const warningClass =
  'rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100';
const summaryClass =
  'touch-manipulation flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-2 px-3.5 text-xs font-bold text-slate-700 [&::-webkit-details-marker]:hidden dark:text-slate-200';

const isProtestSlot = (slot: SignatureSlot) =>
  slot === 'protestHome' || slot === 'protestAway';

function removeSlot<T extends Partial<Record<SignatureSlot, Signature>>>(
  signatures: T,
  slot: SignatureSlot,
): T {
  const rest = { ...signatures };
  delete rest[slot];
  return rest;
}

/** `true` when this device can hand a PDF to WhatsApp, e-mail and other apps */
function canShareFiles(): boolean {
  const probe = new File([''], 'x.pdf', { type: 'application/pdf' });
  return Boolean(navigator.canShare?.({ files: [probe] }));
}

/**
 * Match report for the captain: add remarks, let both captains sign on this
 * device, then save or share the official form as a PDF.
 */
export function MatchReportModal({
  tie,
  team,
  venue,
  rostersByTeamId,
  onClose,
}: MatchReportModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const [report, setReport] = useState(() => loadReport(tie.id));
  const [signingSlot, setSigningSlot] = useState<SignatureSlot | null>(null);
  const [busy, setBusy] = useState<'download' | 'share' | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const isUnsaved = useRef(false);

  useDialogA11y(true, dialogRef, onClose);

  // The same report can be open in a second window of this browser
  useEffect(() => {
    const takeOver = (event: StorageEvent) => {
      if (event.key === reportStorageKey(tie.id)) setReport(loadReport(tie.id));
    };
    window.addEventListener('storage', takeOver);
    return () => window.removeEventListener('storage', takeOver);
  }, [tie.id]);

  // Sharing works only right after a tap. So the PDF library must be there
  // before the tap, and not start to load after it.
  useEffect(() => {
    void import('jspdf').catch(() => {});
  }, []);

  const { details, signed, protestSignatures } = report;
  const isProtestSigned = Object.keys(protestSignatures).length > 0;
  const currentContent = useMemo(
    () =>
      buildReportContent({
        tie,
        team,
        venue,
        rosters: rostersByTeamId.values(),
        details,
      }),
    [tie, team, venue, rostersByTeamId, details],
  );
  const content = signed?.content ?? currentContent;
  const changedAfterSigning =
    signed !== null && !isSameReport(signed.content, currentContent);
  const takesPlace = tie.status !== 'cancelled' && !tie.tieWalkover;
  // An official total can be there without the single matches
  const openMatches = content.rows.filter((row) => row.matches === null).length;
  const hasOpenMatches =
    openMatches > 0 &&
    (openMatches < content.rows.length || content.winner === null);
  const missingFields = listMissingFields(content);

  // Changes the stored version: a second window can have signed in the meantime
  const update = (change: (latest: StoredReport) => StoredReport) => {
    const next = change(isUnsaved.current ? report : loadReport(tie.id));
    const isSaved = saveReport(tie.id, next);
    isUnsaved.current = !isSaved;
    setReport(next);
    setMessage(
      isSaved
        ? null
        : 'Dieser Browser speichert nichts. Bitte das PDF sofort herunterladen.',
    );
  };
  const updateDetails = (change: Partial<ReportDetails>) =>
    update((latest) => {
      const isProtest = 'protestReason' in change || 'protestTime' in change;
      const isFixed =
        latest.signed !== null ||
        (isProtest && Object.keys(latest.protestSignatures).length > 0);
      if (isFixed) return latest;
      return { ...latest, details: { ...latest.details, ...change } };
    });

  const addSignature = async (slot: SignatureSlot, signature: Signature) => {
    setSigningSlot(null);
    if (isProtestSlot(slot)) {
      update((latest) => ({
        ...latest,
        protestSignatures: { ...latest.protestSignatures, [slot]: signature },
      }));
      return;
    }
    const fingerprint = await fingerprintReport(content);
    update((latest) => {
      // Never put a signature under a version that was not on this screen
      if (latest.signed && !isSameReport(latest.signed.content, content)) {
        return latest;
      }
      const signatures = { ...latest.signed?.signatures, [slot]: signature };
      return { ...latest, signed: { content, fingerprint, signatures } };
    });
  };
  const removeSignature = (slot: SignatureSlot) => {
    const { side, teamName } = signerOf(slot);
    if (!window.confirm(`Unterschrift ${side} (${teamName}) löschen?`)) return;
    update((latest) => {
      const signatures = removeSlot(latest.signed?.signatures ?? {}, slot);
      return {
        ...latest,
        protestSignatures: removeSlot(latest.protestSignatures, slot),
        signed:
          latest.signed && Object.keys(signatures).length > 0
            ? { ...latest.signed, signatures }
            : null,
      };
    });
  };
  const takeNewData = () => {
    const isSure = window.confirm(
      'Die Unterschriften zum Spielbericht werden gelöscht. Beide Mannschaftsführer müssen neu unterschreiben. Fortfahren?',
    );
    if (isSure) update((latest) => ({ ...latest, signed: null }));
  };

  const exportPdf = async (action: 'download' | 'share') => {
    setBusy(action);
    setMessage(null);
    try {
      const file = await createReportFile(tie, content, report);
      if (action === 'share') {
        await navigator.share({ files: [file], title: file.name });
      } else {
        downloadFile(file, file.name);
        setMessage(`Download gestartet: ${file.name}`);
      }
    } catch (error) {
      // "AbortError": the user closed the share menu
      if ((error as Error | null)?.name !== 'AbortError') {
        setMessage(
          action === 'share'
            ? 'Teilen ist hier nicht möglich. Bitte das PDF herunterladen.'
            : 'Das PDF konnte nicht erstellt werden. Bitte mit Internet noch einmal versuchen.',
        );
      }
    } finally {
      setBusy(null);
    }
  };

  const signerOf = (slot: SignatureSlot) =>
    slot === 'home' || slot === 'protestHome'
      ? {
          side: 'Heim',
          teamName: content.homeTeam,
          role: 'Mannschaftsführer Heimmannschaft',
        }
      : {
          side: 'Gast',
          teamName: content.awayTeam,
          role: 'Mannschaftsführer Gastmannschaft',
        };

  const resultText = content.totals.matches
    ? content.totals.matches.join(' : ')
    : '– : –';
  const winnerText =
    content.winner === 'draw'
      ? 'Unentschieden'
      : content.winner
        ? `Sieger: ${content.winner === 'home' ? content.homeTeam : content.awayTeam}`
        : 'Noch kein Endergebnis';

  const renderSignatureCard = (slot: SignatureSlot) => {
    const { side, teamName } = signerOf(slot);
    const signature = { ...signed?.signatures, ...protestSignatures }[slot];
    return (
      <div
        key={slot}
        className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/60"
      >
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {side}
        </div>
        <div className="truncate text-sm font-black text-slate-950 dark:text-white">
          {teamName}
        </div>
        {signature && (
          <div className="mt-2 rounded-lg bg-white px-2 py-1 text-slate-950">
            <SignaturePreview
              signature={signature}
              label={`Unterschrift ${teamName}`}
            />
            <div className="text-center text-[11px] text-slate-500">
              {formatGermanTimestamp(signature.signedAt)}
            </div>
          </div>
        )}
        <div className="mt-2 flex gap-2">
          <button
            type="button"
            disabled={changedAfterSigning && !isProtestSlot(slot)}
            onClick={() => setSigningSlot(slot)}
            className={`press-scale touch-manipulation inline-flex min-h-[44px] min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-bold disabled:opacity-40 ${
              signature
                ? 'border border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                : 'bg-bvm-crimson text-white hover:bg-bvm-crimson-hover dark:bg-bvm-crimson-dark'
            }`}
          >
            <PenLine className="h-4 w-4" aria-hidden="true" />
            <span>{signature ? 'Neu' : 'Unterschreiben'}</span>
            <span className="sr-only">
              {signature ? ` unterschreiben (${side})` : ` (${side})`}
            </span>
          </button>
          {signature && (
            <button
              type="button"
              onClick={() => removeSignature(slot)}
              aria-label={`Unterschrift ${side} löschen`}
              className="touch-manipulation inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-600 hover:text-rose-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.16 }}
        className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-xs sm:items-center sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="match-report-title"
        onClick={onClose}
      >
        <motion.div
          ref={dialogRef}
          initial={{ opacity: 0, y: 36, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 36, scale: 0.98 }}
          transition={{ type: 'spring', stiffness: 420, damping: 38 }}
          className="flex max-h-[94dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl sm:rounded-2xl dark:border-slate-800 dark:bg-[#111827]"
          onClick={(event) => event.stopPropagation()}
        >
          <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 pb-3 pt-4 dark:border-slate-800">
            <div className="min-w-0">
              <h2
                id="match-report-title"
                className="text-base font-black text-slate-950 sm:text-lg dark:text-white"
              >
                Spielbericht
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {content.homeTeam} – {content.awayTeam}
                <br />
                {content.date}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Dialog schließen"
              className="touch-manipulation inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
            <div className="flex items-center gap-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/60">
              <div className="shrink-0 text-2xl font-black tabular-nums text-slate-950 dark:text-white">
                {resultText}
              </div>
              <div className="min-w-0 text-xs text-slate-600 dark:text-slate-300">
                <div className="font-bold">{winnerText}</div>
                {content.totals.sets && content.totals.points && (
                  <div className="tabular-nums">
                    Sätze {content.totals.sets.join(':')} · Punkte{' '}
                    {content.totals.points.join(':')}
                  </div>
                )}
              </div>
            </div>

            {!takesPlace && (
              <p className={warningClass}>
                Dieses Spiel findet nicht statt. Dafür wird kein Spielbericht
                ausgefüllt (SpO § 46).
              </p>
            )}

            {takesPlace && (hasOpenMatches || missingFields.length > 0) && (
              <p className={`flex items-start gap-2 ${warningClass}`}>
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span>
                  {hasOpenMatches &&
                    (openMatches === 1
                      ? 'Ein Spiel hat noch kein Ergebnis. '
                      : `${openMatches} Spiele haben noch kein Ergebnis. `)}
                  {missingFields.length > 0 &&
                    `Es fehlt noch: ${missingFields.join(', ')}. `}
                  Erst unterschreiben, wenn alles eingetragen ist.
                </span>
              </p>
            )}

            {changedAfterSigning && (
              <div
                role="alert"
                className={`space-y-2 ${warningClass}`}
              >
                <p>
                  <strong>Nach der Unterschrift geändert:</strong> Das Spiel hat
                  jetzt andere Daten. Dieser Bericht zeigt weiter die
                  unterschriebene Fassung.
                </p>
                <button
                  type="button"
                  onClick={takeNewData}
                  className="touch-manipulation min-h-[40px] rounded-lg bg-slate-950 px-3 text-xs font-bold text-white dark:bg-white dark:text-slate-950"
                >
                  Neue Daten übernehmen (Unterschriften löschen)
                </button>
              </div>
            )}

            <fieldset disabled={signed !== null} className="space-y-3">
              <div>
                <div className="flex items-end justify-between gap-2">
                  <label htmlFor="report-incidents" className={labelClass}>
                    Besondere Vorkommnisse
                  </label>
                  {details.incidents !== null && !signed && (
                    <button
                      type="button"
                      onClick={() => updateDetails({ incidents: null })}
                      className="touch-manipulation mb-1 text-[11px] font-bold text-bvm-crimson underline-offset-2 hover:underline dark:text-bvm-crimson-accent"
                    >
                      Text der App nehmen
                    </button>
                  )}
                </div>
                <textarea
                  id="report-incidents"
                  rows={3}
                  value={
                    signed?.content.incidents ??
                    buildIncidentText(tie, team, details)
                  }
                  onChange={(event) =>
                    updateDetails({
                      incidents: event.target.value,
                      knownIncidents: buildIncidentText(tie, team),
                    })
                  }
                  placeholder="z. B. Aufgabe, Verletzung, später Beginn"
                  className={`${inputClass} py-2`}
                />
              </div>
              <div>
                <label htmlFor="report-substitutes" className={labelClass}>
                  Ersatzspieler (eingesetzt oder vorgesehen)
                </label>
                <input
                  id="report-substitutes"
                  type="text"
                  value={details.substitutes}
                  onChange={(event) =>
                    updateDetails({ substitutes: event.target.value })
                  }
                  placeholder="z. B. Max Muster (Heim)"
                  className={`${inputClass} h-11`}
                />
              </div>

              <details className="group rounded-xl border border-slate-200 dark:border-slate-800">
                <summary className={summaryClass}>
                  <span>Spielfolge (optional)</span>
                  <ChevronDown
                    className="h-4 w-4 transition-transform group-open:rotate-180"
                    aria-hidden="true"
                  />
                </summary>
                <div className="grid grid-cols-4 gap-2 px-3.5 pb-3.5">
                  {content.rows.map(({ code }) => (
                    <label
                      key={code}
                      className="text-center text-[11px] font-bold text-slate-500 dark:text-slate-400"
                    >
                      {reportLabel(code)}
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={2}
                        value={details.playOrder[code] ?? ''}
                        onChange={(event) =>
                          updateDetails({
                            playOrder: {
                              ...details.playOrder,
                              [code]: event.target.value.replace(/\D/g, ''),
                            },
                          })
                        }
                        className={`${inputClass} mt-1 h-11 text-center tabular-nums`}
                      />
                    </label>
                  ))}
                </div>
              </details>

              <details
                className="group rounded-xl border border-slate-200 dark:border-slate-800"
                open={details.protestReason !== '' || undefined}
              >
                <summary className={summaryClass}>
                  <span>Protestvorbehalt (nur bei einem Protest)</span>
                  <ChevronDown
                    className="h-4 w-4 transition-transform group-open:rotate-180"
                    aria-hidden="true"
                  />
                </summary>
                <fieldset
                  disabled={isProtestSigned}
                  className="grid min-w-0 grid-cols-[1fr_6rem] gap-2 px-3.5 pb-3.5"
                >
                  <label className={labelClass}>
                    Protestgrund
                    <input
                      type="text"
                      value={details.protestReason}
                      onChange={(event) =>
                        updateDetails({ protestReason: event.target.value })
                      }
                      className={`${inputClass} mt-1 h-11 font-normal normal-case tracking-normal`}
                    />
                  </label>
                  <label className={labelClass}>
                    Uhrzeit
                    <input
                      type="time"
                      value={details.protestTime}
                      onChange={(event) =>
                        updateDetails({ protestTime: event.target.value })
                      }
                      className={`${inputClass} mt-1 h-11 font-normal normal-case tracking-normal`}
                    />
                  </label>
                </fieldset>
              </details>
            </fieldset>

            <section aria-labelledby="report-signatures-title">
              <h3
                id="report-signatures-title"
                className="text-sm font-black text-slate-950 dark:text-white"
              >
                Unterschriften
              </h3>
              <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">
                Beide Mannschaftsführer unterschreiben nacheinander auf diesem
                Handy. Die Unterschriften bleiben nur auf diesem Gerät und im
                PDF.
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                {renderSignatureCard('home')}
                {renderSignatureCard('away')}
              </div>
              {content.protestReason && (
                <>
                  <h4 className="mb-2 mt-3 text-xs font-bold text-slate-700 dark:text-slate-200">
                    Unterschriften zum Protestvorbehalt
                  </h4>
                  <div className="grid grid-cols-2 gap-2.5">
                    {renderSignatureCard('protestHome')}
                    {renderSignatureCard('protestAway')}
                  </div>
                  {!signed && (
                    <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                      {isProtestSigned
                        ? 'Grund und Uhrzeit des Protests sind jetzt fest. Zum Ändern zuerst diese Unterschriften löschen.'
                        : 'Bitte sofort unterschreiben. Fest sind danach nur Grund und Uhrzeit, die Ergebnisse bleiben offen.'}
                    </p>
                  )}
                </>
              )}
              {signed && !changedAfterSigning && (
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  Die Angaben oben sind jetzt fest. Zum Ändern zuerst die
                  Unterschriften löschen.
                </p>
              )}
            </section>
          </div>

          <div className="shrink-0 border-t border-slate-200 bg-slate-50 px-5 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] dark:border-slate-800 dark:bg-slate-900/70">
            {message && (
              <p
                role="status"
                className="mb-2 break-words text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                {message}
              </p>
            )}
            <div className="flex gap-2.5">
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void exportPdf('download')}
                className="press-scale touch-manipulation inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-bvm-crimson px-3 text-sm font-black text-white hover:bg-bvm-crimson-hover disabled:opacity-60 dark:bg-bvm-crimson-dark dark:hover:bg-red-800"
              >
                {busy === 'download' ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <FileDown className="h-4 w-4" aria-hidden="true" />
                )}
                <span>PDF herunterladen</span>
              </button>
              {canShareFiles() && (
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void exportPdf('share')}
                  className="press-scale touch-manipulation inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-slate-950 px-3 text-sm font-black text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-white dark:text-slate-950"
                >
                  <Share2 className="h-4 w-4" aria-hidden="true" />
                  <span>PDF teilen</span>
                </button>
              )}
            </div>
          </div>
        </motion.div>
      </motion.div>

      {signingSlot && (
        <SignatureScreen
          role={signerOf(signingSlot).role}
          teamName={signerOf(signingSlot).teamName}
          summary={
            isProtestSlot(signingSlot)
              ? `Protestvorbehalt ${content.protestTime}: ${content.protestReason}`
              : `${content.homeTeam} ${resultText} ${content.awayTeam} · Die Richtigkeit wird bescheinigt.`
          }
          onCancel={() => setSigningSlot(null)}
          onDone={(signature) => void addSignature(signingSlot, signature)}
        />
      )}
    </>
  );
}

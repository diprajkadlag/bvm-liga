import { useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Check,
  Copy,
  Lock,
  MessageCircle,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import {
  buildGuestLineupUrl,
  buildWhatsAppShareUrl,
} from '../../domain/guestLineup';
import { formatGermanDate, formatGermanTimestamp } from '../../domain/timezone';
import type { GuestLineup, Tie } from '../../types/domain';
import { copyText } from '../../utils/shareLink';

interface OpponentLineupShareModalProps {
  tie: Tie;
  seasonId: string;
  token: string;
  /** The database does not know this link yet */
  isWaiting?: boolean;
  guestLineup: GuestLineup | null;
  onClearGuestLineup?: () => Promise<void>;
  onRevokeToken: () => Promise<void>;
  onClose: () => void;
}

export function OpponentLineupShareModal({
  tie,
  seasonId,
  token,
  isWaiting = false,
  guestLineup,
  onClearGuestLineup,
  onRevokeToken,
  onClose,
}: OpponentLineupShareModalProps) {
  const [copied, setCopied] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);

  useDialogA11y(true, dialogRef, onClose);

  const guestUrl = buildGuestLineupUrl(tie.id, seasonId, token);
  const whatsAppMsg = [
    `Hallo! Hier könnt ihr vorab eure Aufstellung für ${tie.homeTeamName} vs. ${tie.awayTeamName} (${formatGermanDate(tie.scheduledAt)}) eintragen.`,
    'Hinweis: Dieser Link erlaubt nur die Eingabe eurer Spielernamen — keine Spielstände.',
    guestUrl,
  ].join('\n\n');

  const handleCopy = async () => {
    if (!(await copyText(guestUrl, 'Gegner-Link kopieren:'))) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2500);
  };

  const handleClear = async () => {
    if (!onClearGuestLineup) return;
    setClearing(true);
    await onClearGuestLineup();
    setClearing(false);
  };

  const handleRevoke = async () => {
    setRevoking(true);
    await onRevokeToken();
    setRevoking(false);
    onClose();
  };

  const submittedCount = guestLineup
    ? Object.values(guestLineup.lineup).filter(
        (arr) => Array.isArray(arr) && arr.some((s) => s.trim().length > 0),
      ).length
    : 0;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16 }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="opponent-share-title"
      onClick={onClose}
    >
      <motion.div
        ref={dialogRef}
        initial={{ opacity: 0, y: 36, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 36, scale: 0.98 }}
        transition={{ type: 'spring', stiffness: 420, damping: 38 }}
        className="max-h-[94dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] shadow-2xl sm:rounded-2xl dark:border-slate-800 dark:bg-[#111827]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="opponent-share-title"
              className="text-base font-black text-slate-950 sm:text-lg dark:text-white"
            >
              Gegner-Link für Aufstellung
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {tie.opponentName} · {formatGermanDate(tie.scheduledAt)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Dialog schließen"
            className="touch-manipulation inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Clear Security Notice */}
        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs leading-relaxed text-emerald-900 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-200">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          <span>
            <strong>Nur Aufstellung:</strong> Der Gegner kann ausschließlich
            seine eigenen Spielernamen eintragen — <strong>keine Ergebnisse</strong>{' '}
            und keine BVM-Spieler ändern.
          </span>
        </div>

        {/* Submission Status */}
        <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300">
          {isWaiting ? (
            <span>
              <strong className="text-amber-800 dark:text-amber-300">
                Link ist noch nicht aktiv.
              </strong>{' '}
              Er funktioniert, sobald dieses Handy senden kann (Internet und
              richtige Team-PIN nötig).
            </span>
          ) : submittedCount > 0 && guestLineup ? (
            <span>
              <strong className="text-emerald-700 dark:text-emerald-400">
                ✓ Aufstellung eingegangen
              </strong>{' '}
              ({submittedCount} Disziplinen
              {guestLineup.submittedBy ? ` · ${guestLineup.submittedBy}` : ''} ·{' '}
              {formatGermanTimestamp(guestLineup.updatedAt)})
            </span>
          ) : (
            <span>Status: Link ist aktiv · Gegner hat noch nicht gesendet.</span>
          )}
        </div>

        {/* Share URL Box */}
        <div className="mt-3">
          <label
            htmlFor="guest-lineup-url-box"
            className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
          >
            Link für den Gegner
          </label>
          <input
            id="guest-lineup-url-box"
            type="text"
            readOnly
            value={guestUrl}
            onFocus={(e) => e.currentTarget.select()}
            className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-[11px] text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          />
        </div>

        {/* Primary Share Actions */}
        <div className="mt-4 space-y-2.5">
          <a
            href={buildWhatsAppShareUrl(whatsAppMsg)}
            target="_blank"
            rel="noopener noreferrer"
            className="press-scale touch-manipulation flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-black text-white shadow-xs hover:bg-emerald-700"
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            <span>Per WhatsApp senden</span>
          </a>

          <button
            type="button"
            onClick={() => void handleCopy()}
            className="press-scale touch-manipulation flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-slate-950 px-4 text-sm font-bold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4 text-emerald-400 dark:text-emerald-600" aria-hidden="true" />
                <span>Gegner-Link kopiert!</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" aria-hidden="true" />
                <span>Gegner-Link kopieren</span>
              </>
            )}
          </button>

          {submittedCount > 0 && onClearGuestLineup && (
            <button
              type="button"
              disabled={clearing}
              onClick={() => void handleClear()}
              className="touch-manipulation flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-4 text-xs font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-60 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {clearing ? 'Leert…' : 'Gegner-Aufstellung leeren'}
              </span>
            </button>
          )}

          <button
            type="button"
            disabled={revoking}
            onClick={() => void handleRevoke()}
            className="touch-manipulation flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-60 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-300"
          >
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {revoking ? 'Sperrt…' : 'Gegner-Link sperren (Änderungen stoppen)'}
            </span>
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

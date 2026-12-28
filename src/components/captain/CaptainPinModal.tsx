import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Eye, EyeOff, Lock, ShieldAlert, X } from 'lucide-react';
import { useCaptainAuth } from '../../context/CaptainAuthContext';
import { useLeagueData } from '../../context/LeagueDataContext';
import { useDialogA11y } from '../../hooks/useDialogA11y';

const SHEET_SPRING = {
  type: 'spring' as const,
  stiffness: 440,
  damping: 38,
  mass: 0.78,
};

export function CaptainPinModal() {
  const { isPinModalOpen, closePinModal, unlockWithPin } = useCaptainAuth();
  const { clubConfig } = useLeagueData();
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [rememberDevice, setRememberDevice] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockedUntil, setLockedUntil] = useState<number>(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useDialogA11y(isPinModalOpen, dialogRef, closePinModal);

  useEffect(() => {
    if (isPinModalOpen) {
      setPin('');
      setShowPin(false);
      setRememberDevice(false);
      setError(null);
      window.setTimeout(() => inputRef.current?.focus(), 80);
    }
  }, [isPinModalOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const now = Date.now();
    if (lockedUntil > now) {
      const waitSec = Math.ceil((lockedUntil - now) / 1000);
      setError(`Zu viele Fehlversuche. Bitte ${waitSec} Sekunden warten.`);
      return;
    }
    if (pin.trim().length < 4) {
      setError('Bitte mindestens 4 Zeichen eingeben.');
      return;
    }
    setSubmitting(true);
    setError(null);
    const ok = await unlockWithPin(pin, rememberDevice);
    setSubmitting(false);
    if (!ok) {
      const nextAttempts = failedAttempts + 1;
      setFailedAttempts(nextAttempts);
      if (nextAttempts >= 5) {
        setLockedUntil(Date.now() + 15_000);
        setError('Zu viele Fehlversuche. Bitte 15 Sekunden warten.');
      } else {
        setError('PIN nicht korrekt. Bitte erneut versuchen.');
      }
      setPin('');
      inputRef.current?.focus();
    } else {
      setFailedAttempts(0);
      setLockedUntil(0);
    }
  };

  return (
    <AnimatePresence>
      {isPinModalOpen && (
        <motion.div
          key="captain-pin-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-xs sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="captain-pin-title"
          onClick={closePinModal}
        >
          <motion.div
            ref={dialogRef}
            key="captain-pin-sheet"
            initial={{ opacity: 0, y: 40, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 36, scale: 0.98 }}
            transition={SHEET_SPRING}
            className="w-full max-w-sm rounded-t-3xl border border-slate-200 bg-white p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] shadow-2xl sm:rounded-2xl dark:border-slate-800 dark:bg-[#111827]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Mobile grab handle */}
            <div
              className="mx-auto mb-4 h-1 w-10 rounded-full bg-slate-300 sm:hidden dark:bg-slate-700"
              aria-hidden="true"
            />

            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-slate-950 text-white dark:bg-red-600">
                  <Lock className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h2
                    id="captain-pin-title"
                    className="text-base font-extrabold text-slate-950 dark:text-white"
                  >
                    Kapitän / Live-Eingabe
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Geschützter Bereich für Mannschaftsführer
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closePinModal}
                aria-label="Dialog schließen"
                className="touch-manipulation inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="captain-pin-input"
                  className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Team-PIN
                </label>
                <div className="relative">
                  <input
                    ref={inputRef}
                    id="captain-pin-input"
                    type={showPin ? 'text' : 'password'}
                    inputMode={clubConfig?.pinAuth.digitsOnly ? 'numeric' : 'text'}
                    autoComplete="one-time-code"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    aria-invalid={error !== null}
                    aria-describedby={error ? 'captain-pin-error' : undefined}
                    placeholder="••••"
                    className={`tabular-nums h-12 w-full rounded-xl border border-slate-300 bg-slate-50 px-12 text-center font-bold ${pin.length > 8 ? 'text-lg tracking-wider' : 'text-2xl tracking-[0.4em]'} text-slate-950 caret-red-600 placeholder:text-slate-400 focus:border-red-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:caret-red-400 dark:placeholder:text-slate-500 dark:focus:border-red-500 dark:focus:bg-slate-950`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPin((prev) => !prev)}
                    aria-label={showPin ? 'PIN verbergen' : 'PIN anzeigen'}
                    className="touch-manipulation absolute right-1 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  >
                    {showPin ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <label
                htmlFor="captain-remember-device"
                className="touch-manipulation flex cursor-pointer items-center gap-2.5 rounded-lg px-1 py-1 text-xs font-medium text-slate-700 select-none dark:text-slate-300"
              >
                <input
                  id="captain-remember-device"
                  type="checkbox"
                  checked={rememberDevice}
                  onChange={(e) => setRememberDevice(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-[#930404] dark:border-slate-600"
                />
                <span>Auf diesem Gerät merken</span>
              </label>

              {error && (
                <div
                  id="captain-pin-error"
                  role="alert"
                  className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
                >
                  <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="press-scale touch-manipulation inline-flex h-12 w-full items-center justify-center rounded-xl bg-bvm-crimson text-sm font-bold text-white transition-colors hover:bg-bvm-crimson-hover disabled:opacity-60 dark:bg-bvm-crimson-dark dark:hover:bg-red-800"
              >
                {submitting ? 'Prüfe PIN…' : 'Entsperren'}
              </button>

              <p className="text-center text-[11px] leading-relaxed text-slate-400">
                Hinweis: Diese PIN schützt vor versehentlichen Änderungen.
              </p>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

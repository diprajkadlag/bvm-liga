import { useEffect } from 'react';

interface DataErrorCardProps {
  /** Technical reason, only for the browser console */
  message: string;
  onRetry: () => void;
}

/** Shown on every data page when the match data could not be loaded. */
export function DataErrorCard({ message, onRetry }: DataErrorCardProps) {
  useEffect(() => {
    console.warn('[data] Spieldaten nicht geladen:', message);
  }, [message]);

  return (
    <div
      role="alert"
      className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center dark:border-rose-900 dark:bg-rose-950/40"
    >
      <h1 className="text-base font-bold text-rose-800 dark:text-rose-200">
        Spieldaten konnten nicht geladen werden
      </h1>
      <p className="mt-1 text-xs text-rose-700 dark:text-rose-300">
        {navigator.onLine === false
          ? 'Du bist offline und die Spieldaten sind auf dem Gerät noch nicht gespeichert.'
          : 'Meistens hilft ein neuer Versuch. Bleibt die Meldung, schreib uns bitte über „Feedback & More“.'}
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 rounded-lg bg-rose-700 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-800"
      >
        Erneut versuchen
      </button>
    </div>
  );
}

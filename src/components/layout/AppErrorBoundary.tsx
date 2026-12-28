import { Component, type ReactNode } from 'react';

interface AppErrorBoundaryProps {
  children: ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
}

/**
 * Shows a message with a reload button instead of a white page when a part of
 * the app fails, for example when a page was never opened online before and the
 * device is offline now.
 */
export class AppErrorBoundary extends Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  state: AppErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): AppErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: unknown): void {
    console.error('[app] Seite konnte nicht angezeigt werden:', error);
  }

  render(): ReactNode {
    if (!this.state.hasError) return this.props.children;
    const isOffline =
      typeof navigator !== 'undefined' && navigator.onLine === false;
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#F6F7F9] p-4 dark:bg-[#090D16]">
        <div
          role="alert"
          className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center dark:border-slate-800 dark:bg-[#111827]"
        >
          <h1 className="text-base font-bold text-slate-950 dark:text-white">
            Diese Seite konnte nicht geladen werden
          </h1>
          <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
            {isOffline
              ? 'Du bist offline und diese Seite ist auf dem Gerät noch nicht gespeichert.'
              : 'Meistens hilft es, die App neu zu laden.'}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-lg bg-bvm-crimson px-4 py-2 text-xs font-semibold text-white hover:bg-bvm-crimson-hover"
            >
              Neu laden
            </button>
            <button
              type="button"
              onClick={() => {
                window.location.hash = '#/teams';
                window.location.reload();
              }}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              Zur Startseite
            </button>
          </div>
        </div>
      </div>
    );
  }
}

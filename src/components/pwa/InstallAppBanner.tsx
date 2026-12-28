import { useRef } from 'react';
import { Download, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import { usePwaInstall } from '../../context/PwaInstallContext';
import { useDialogA11y } from '../../hooks/useDialogA11y';

export function InstallAppBanner() {
  const {
    canPromptInstall,
    isIosSafari,
    isInstalled,
    isBannerDismissed,
    isIosHelpOpen,
    promptInstall,
    dismissBanner,
    openIosHelp,
    closeIosHelp,
  } = usePwaInstall();

  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(isIosHelpOpen, dialogRef, closeIosHelp);

  const shouldShowBanner =
    !isInstalled && !isBannerDismissed && (canPromptInstall || isIosSafari);

  return (
    <>
      {shouldShowBanner && (
        <aside
          aria-label="App installieren"
          className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-slate-800 dark:bg-[#111827]"
        >
          <div className="flex min-w-0 items-center gap-3">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white dark:bg-red-600">
              <Smartphone className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                {canPromptInstall
                  ? 'BVM Liga als App installieren'
                  : 'Auf den Home-Bildschirm legen'}
              </div>
              <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                Schneller Zugriff & Offline-Spielplan direkt vom Smartphone
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {canPromptInstall ? (
              <button
                type="button"
                onClick={() => void promptInstall()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-bvm-crimson px-3.5 text-xs font-bold text-white transition-colors hover:bg-bvm-crimson-hover dark:bg-bvm-crimson-dark dark:hover:bg-red-800"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Installieren</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={openIosHelp}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 text-xs font-bold text-white transition-colors hover:bg-slate-800 dark:bg-white dark:text-slate-950"
              >
                <span>Anleitung</span>
              </button>
            )}

            <button
              type="button"
              onClick={dismissBanner}
              aria-label="Hinweis schließen"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </aside>
      )}

      {/* iOS Safari 2-step installation modal */}
      {isIosHelpOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-title"
          onClick={closeIosHelp}
        >
          <div
            ref={dialogRef}
            className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-[#111827]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="ios-install-title"
                  className="text-base font-extrabold text-slate-900 dark:text-white"
                >
                  iPhone / iPad Installation
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  In 2 Schritten direkt auf dem Home-Bildschirm
                </p>
              </div>
              <button
                type="button"
                onClick={closeIosHelp}
                aria-label="Schließen"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <ol className="mt-5 space-y-3 text-sm text-slate-700 dark:text-slate-200">
              <li className="flex items-start gap-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-900">
                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-xs font-bold text-white dark:bg-red-600">
                  1
                </span>
                <div className="flex flex-wrap items-center gap-1 text-xs leading-relaxed">
                  <span>Unten in Safari das</span>
                  <span className="inline-flex items-center gap-1 rounded bg-white px-1.5 py-0.5 font-semibold text-slate-900 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-white dark:ring-slate-700">
                    <Share className="h-3.5 w-3.5" aria-hidden="true" />
                    Teilen-Symbol
                  </span>
                  <span>antippen.</span>
                </div>
              </li>
              <li className="flex items-start gap-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-900">
                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-xs font-bold text-white dark:bg-red-600">
                  2
                </span>
                <div className="flex flex-wrap items-center gap-1 text-xs leading-relaxed">
                  <span>Nach unten scrollen und</span>
                  <span className="inline-flex items-center gap-1 rounded bg-white px-1.5 py-0.5 font-semibold text-slate-900 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-white dark:ring-slate-700">
                    <PlusSquare className="h-3.5 w-3.5" aria-hidden="true" />
                    Zum Home-Bildschirm
                  </span>
                  <span>wählen.</span>
                </div>
              </li>
            </ol>

            <button
              type="button"
              onClick={closeIosHelp}
              className="mt-5 inline-flex h-10 w-full items-center justify-center rounded-xl bg-slate-900 text-xs font-bold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950"
            >
              Verstanden
            </button>
          </div>
        </div>
      )}
    </>
  );
}

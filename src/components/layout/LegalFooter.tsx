import { Link } from 'react-router-dom';
import { Download } from 'lucide-react';
import { clubConfig as brandConfig } from '../../config/clubConfig';
import { useLeagueData } from '../../context/LeagueDataContext';
import { usePwaInstall } from '../../context/PwaInstallContext';

export function LegalFooter() {
  const { adapterMode, clubConfig, currentSeason, withSeasonParam } =
    useLeagueData();
  const { canPromptInstall, isIosSafari, isInstalled, promptInstall, openIosHelp } =
    usePwaInstall();
  const seasonLabel = currentSeason.label;
  const clubName = clubConfig?.clubName ?? brandConfig.clubName;
  const showInstallLink = !isInstalled && (canPromptInstall || isIosSafari);

  return (
    <footer className="mt-12 border-t border-slate-200 bg-white/70 py-6 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-400">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 sm:flex-row sm:px-6">
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 sm:justify-start">
          <span className="font-semibold text-slate-700 dark:text-slate-200">
            BVM Liga
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {clubName} · {seasonLabel}
          </span>
          <span aria-hidden="true">·</span>
          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            {adapterMode === 'firebase' ? 'Cloud Live-Sync' : 'Lokal-Modus'}
          </span>
          {brandConfig.isPrototypeMode && (
            <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-amber-200/80 dark:bg-amber-950/50 dark:text-amber-300 dark:ring-amber-900/60">
              {brandConfig.prototypeNoticeText}
            </span>
          )}
        </div>

        <nav
          aria-label="Rechtliche Hinweise"
          className="flex flex-wrap items-center justify-center gap-4"
        >
          {showInstallLink && (
            <button
              type="button"
              onClick={() => {
                if (canPromptInstall) {
                  void promptInstall();
                } else {
                  openIosHelp();
                }
              }}
              className="inline-flex items-center gap-1 font-semibold text-bvm-crimson transition-colors hover:text-bvm-crimson-hover dark:text-bvm-crimson-accent dark:hover:text-red-300"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>App installieren</span>
            </button>
          )}
          <Link
            to={withSeasonParam('/feedback')}
            className="transition-colors hover:text-slate-900 dark:hover:text-white"
          >
            Feedback &amp; More
          </Link>
          <Link
            to="/impressum"
            className="transition-colors hover:text-slate-900 dark:hover:text-white"
          >
            Impressum
          </Link>
          <Link
            to="/datenschutz"
            className="transition-colors hover:text-slate-900 dark:hover:text-white"
          >
            Datenschutz
          </Link>
        </nav>
      </div>
    </footer>
  );
}

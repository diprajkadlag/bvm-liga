import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Download, RefreshCw } from 'lucide-react';
import { clubConfig as brandConfig } from '../../config/clubConfig';
import { useLeagueData } from '../../context/LeagueDataContext';
import { usePwaInstall } from '../../context/PwaInstallContext';
import {
  formatGermanSyncStamp,
  getLatestSyncTimestamp,
} from '../../domain/timezone';
import { isBundesligaTie } from '../../types/domain';

export function LegalFooter() {
  const {
    adapterMode,
    clubConfig,
    currentSeason,
    isArchivedSeason,
    standings,
    ties,
    withSeasonParam,
  } = useLeagueData();
  const { canPromptInstall, isIosSafari, isInstalled, promptInstall, openIosHelp } =
    usePwaInstall();
  const seasonLabel = currentSeason.label;
  const clubName = clubConfig?.clubName ?? brandConfig.clubName;
  const showInstallLink = !isInstalled && (canPromptInstall || isIosSafari);

  const latestSyncIso = useMemo(
    () =>
      getLatestSyncTimestamp([
        standings,
        // Entries of a captain do not come from turnier.de
        ties.filter((t) => t.syncSource === 'github-sync'),
      ]),
    [standings, ties],
  );
  const syncStamp = latestSyncIso ? formatGermanSyncStamp(latestSyncIso) : null;
  const sources = useMemo(
    () =>
      ties.some(isBundesligaTie)
        ? 'dbv.turnier.de und badminton.de'
        : 'dbv.turnier.de',
    [ties],
  );

  return (
    <footer className="mt-12 border-t border-slate-200 bg-white/70 py-6 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-400">
      <div className="mx-auto max-w-6xl space-y-4 px-4 sm:px-6">
        <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 sm:justify-start">
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              BVM Liga
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {clubName} · {seasonLabel}
            </span>
            <span aria-hidden="true">·</span>
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-2xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {adapterMode === 'firebase' ? 'Cloud Live-Sync' : 'Lokal-Modus'}
            </span>
            {brandConfig.isPrototypeMode && (
              <span className="rounded bg-amber-50 px-1.5 py-0.5 text-2xs font-medium text-amber-800 ring-1 ring-amber-200/80 dark:bg-amber-950/50 dark:text-amber-300 dark:ring-amber-900/60">
                {brandConfig.prototypeNoticeText}
              </span>
            )}
          </div>

          <nav
            aria-label="Rechtliche Hinweise"
            className="flex flex-wrap items-center justify-center gap-x-3 gap-y-3 sm:gap-4"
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
                className="-my-1 inline-flex items-center gap-1 py-1 font-semibold text-bvm-crimson transition-colors hover:text-bvm-crimson-hover dark:text-bvm-crimson-accent dark:hover:text-red-300"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>App installieren</span>
              </button>
            )}
            <Link
              to={withSeasonParam('/feedback')}
              className="-my-1 py-1 transition-colors hover:text-slate-900 dark:hover:text-white"
            >
              Feedback &amp; More
            </Link>
            <Link
              to={withSeasonParam('/feedback?section=dokumentation')}
              className="-my-1 py-1 transition-colors hover:text-slate-900 dark:hover:text-white"
            >
              Anleitung
            </Link>
            <Link
              to={withSeasonParam('/impressum')}
              className="-my-1 py-1 transition-colors hover:text-slate-900 dark:hover:text-white"
            >
              Impressum
            </Link>
            <Link
              to={withSeasonParam('/datenschutz')}
              className="-my-1 py-1 transition-colors hover:text-slate-900 dark:hover:text-white"
            >
              Datenschutz
            </Link>
          </nav>
        </div>

        {/* Bottom-corner data freshness & regular sync schedule */}
        <div className="flex items-start justify-center border-t border-slate-200/70 pt-3 sm:justify-start dark:border-slate-800/80">
          <div className="flex items-start gap-2 text-left text-2xs leading-snug text-slate-500 dark:text-slate-400">
            <RefreshCw
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-slate-500"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <div className="tabular-nums font-semibold text-slate-700 dark:text-slate-200">
                {syncStamp
                  ? `Stand ${sources}: ${syncStamp}`
                  : `Stand ${sources}`}
              </div>
              <div className="mt-0.5 text-3xs text-slate-500 dark:text-slate-400">
                {isArchivedSeason
                  ? `BLV-NRW ${currentSeason.shortLabel} · Saison abgeschlossen (Archiv)`
                  : `BLV-NRW ${currentSeason.shortLabel} · Abgleich: täglich gegen 7:00 und 22:30 Uhr, sonntags auch gegen 20:30 Uhr${
                      adapterMode === 'firebase' ? ' · Live in Echtzeit' : ''
                    }`}
              </div>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}

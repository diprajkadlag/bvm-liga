import React, { useMemo, useRef } from 'react';
import { LayoutGroup, motion } from 'motion/react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  Archive,
  CalendarDays,
  Lock,
  MessageSquarePlus,
  Moon,
  Radio,
  ShieldCheck,
  Sun,
  Users,
} from 'lucide-react';
import { clubConfig } from '../../config/clubConfig';
import { useCaptainAuth } from '../../context/CaptainAuthContext';
import { useLeagueData } from '../../context/LeagueDataContext';
import { useTheme } from '../../context/ThemeContext';
import { ClubLogo } from '../brand/ClubLogo';
import { InstallAppBanner } from '../pwa/InstallAppBanner';
import { LegalFooter } from './LegalFooter';
import { SeasonSwitcher } from './SeasonSwitcher';
import { SyncStatusBadge } from './SyncStatusBadge';
import { useIsPageSlow, usePageChange } from './usePageChange';

const NAV_SPRING = {
  type: 'spring' as const,
  stiffness: 520,
  damping: 38,
  mass: 0.7,
};

/** Name of each page for the window title and for the screen reader */
const PAGE_NAMES: Record<string, string> = {
  live: 'Live',
  spielplan: 'Spielplan',
  match: 'Spielbericht',
  feedback: 'Feedback & More',
  impressum: 'Impressum',
  datenschutz: 'Datenschutz',
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const { theme, toggleTheme } = useTheme();
  const {
    ties,
    adapterMode,
    syncStatus,
    pendingCount,
    currentSeason,
    isArchivedSeason,
    withSeasonParam,
  } = useLeagueData();
  const { isUnlocked, openPinModal, lock } = useCaptainAuth();
  const location = useLocation();

  const liveCount = useMemo(
    () => ties.filter((t) => t.status === 'live').length,
    [ties],
  );

  const activeTab: 'teams' | 'live' | 'spielplan' | 'feedback' | null = useMemo(() => {
    const p = location.pathname;
    if (p === '/' || p.startsWith('/teams')) return 'teams';
    if (p.startsWith('/live')) return 'live';
    if (p.startsWith('/spielplan') || p.startsWith('/match')) return 'spielplan';
    if (p.startsWith('/feedback')) return 'feedback';
    return null;
  }, [location.pathname]);

  const [, section = '', tieId = ''] = location.pathname.split('/');
  const openedTie =
    section === 'match' ? ties.find((t) => t.id === tieId) : undefined;
  const pageName = openedTie
    ? `${openedTie.homeTeamName} – ${openedTie.awayTeamName}`
    : (PAGE_NAMES[section] ?? 'Mannschaften');
  const mainRef = useRef<HTMLElement>(null);
  usePageChange(mainRef, pageName);
  const isPageSlow = useIsPageSlow();

  const navItems = [
    { id: 'teams' as const, to: '/teams', label: 'Teams', icon: Users },
    { id: 'live' as const, to: '/live', label: 'Live', icon: Radio },
    {
      id: 'spielplan' as const,
      to: '/spielplan',
      label: 'Spielplan',
      icon: CalendarDays,
    },
    {
      id: 'feedback' as const,
      to: '/feedback',
      label: 'Feedback & More',
      icon: MessageSquarePlus,
    },
  ];

  return (
    <div className="flex min-h-[100dvh] flex-col bg-[#F6F7F9] text-slate-900 transition-colors dark:bg-[#090D16] dark:text-slate-50">
      {/* Desktop & Mobile Top Header */}
      <header className="doc-print-hide sticky top-0 z-40 border-b border-slate-200/90 bg-white/92 pt-[env(safe-area-inset-top,0px)] backdrop-blur-md dark:border-slate-800/90 dark:bg-[#090D16]/92">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-3 max-[359px]:px-2 sm:h-16 sm:gap-3 sm:px-5 md:max-[949px]:gap-2 md:max-[949px]:px-3 lg:px-6">
          <Link
            to={withSeasonParam('/teams')}
            className="press-scale flex h-8 min-w-8 flex-wrap content-start items-center gap-x-2 gap-y-2 overflow-hidden [overflow-clip-margin:3px] focus-visible:rounded-lg supports-[overflow:clip]:overflow-clip sm:h-10 sm:gap-x-2.5 md:shrink-0"
          >
            <ClubLogo
              size="md"
              surface="auto"
              className="h-8 w-8 sm:h-10 sm:w-10"
            />
            <div className="leading-tight">
              <div className="flex items-center gap-1.5 text-sm/tight font-black tracking-tight text-slate-950 sm:text-base dark:text-white">
                <span>
                  BVM{' '}
                  <span className="text-bvm-crimson dark:text-bvm-crimson-accent">
                    Liga
                  </span>
                </span>
              </div>
              <div className="hidden text-2xs font-medium text-slate-500 xl:block dark:text-slate-400">
                {clubConfig.clubName} Matchcenter
              </div>
            </div>
          </Link>

          {/* Desktop Segmented Navigation with Spring Active Pill. Below 950 px
              the small icons give their room to the words, so the header fits
              on an upright tablet and on a phone that lies on its side.
              Each device has its own font. When a wide font needs more room,
              the icons step into a hidden second line first, and then the word
              on the captain button does the same. On a phone below 310 px the
              words "BVM Liga" do it, and the logo stays. */}
          <LayoutGroup id="desktop-nav">
            <nav
              aria-label="Hauptnavigation"
              className="hidden shrink-[99999] items-center gap-0.5 rounded-xl border border-slate-200/80 bg-slate-100/90 p-1 md:flex lg:gap-1 dark:border-slate-800 dark:bg-slate-900/90"
            >
              {navItems.map(({ id, to, label, icon: Icon }) => {
                const isActive = activeTab === id;
                const showsLiveDot = id === 'live' && liveCount > 0;
                return (
                  <NavLink
                    key={id}
                    to={withSeasonParam(to)}
                    aria-label={label}
                    className={`relative inline-flex h-9 items-center justify-center whitespace-nowrap rounded-lg px-2 text-xs max-[799px]:px-1.5 font-semibold transition-colors min-[950px]:px-2.5 lg:px-3 lg:text-sm ${
                      isActive
                        ? 'text-white dark:text-slate-950'
                        : 'text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="desktop-nav-pill"
                        transition={NAV_SPRING}
                        className="absolute inset-0 rounded-lg bg-slate-950 shadow-xs dark:bg-white"
                      />
                    )}
                    <span
                      className={`relative z-10 -my-1.5 flex h-8 flex-row-reverse items-center justify-center gap-x-1.5 gap-y-2 py-1.5 ${
                        showsLiveDot
                          ? ''
                          : 'flex-wrap content-start overflow-hidden'
                      }`}
                    >
                      <span className="leading-5">{label}</span>
                      <span
                        className={`relative inline-flex items-center ${
                          showsLiveDot ? '' : 'h-5 max-[949px]:hidden'
                        }`}
                      >
                        <Icon
                          className="h-4 w-4 max-[949px]:hidden"
                          aria-hidden="true"
                        />
                        {showsLiveDot && (
                          <span
                            className="animate-bvm-pulse absolute -right-1 -top-1 h-2 w-2 rounded-full bg-red-500 ring-2 ring-white dark:ring-slate-950"
                            aria-label={`${liveCount} Live-Begegnungen`}
                          />
                        )}
                      </span>
                    </span>
                  </NavLink>
                );
              })}
            </nav>
          </LayoutGroup>

          {/* Header Controls */}
          <div className="flex shrink-0 items-center gap-1.5 max-[359px]:gap-1 sm:gap-2 md:min-w-0 md:shrink">
            <SeasonSwitcher />

            <div className="hidden shrink-0 xl:block">
              <SyncStatusBadge
                status={syncStatus}
                adapterMode={adapterMode}
                pendingCount={pendingCount}
              />
            </div>
            <div className="shrink-0 xl:hidden">
              <SyncStatusBadge
                status={syncStatus}
                adapterMode={adapterMode}
                pendingCount={pendingCount}
                compact
              />
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={
                theme === 'dark'
                  ? 'Helles Design aktivieren'
                  : 'Dunkles Design aktivieren'
              }
              className="press-scale touch-manipulation inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-100 sm:h-10 sm:w-10 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            {isArchivedSeason ? (
              <span
                className="hidden h-10 min-w-10 flex-wrap content-start items-center justify-center gap-x-1.5 overflow-hidden whitespace-nowrap rounded-lg border border-amber-300 bg-amber-50 px-3 text-xs font-semibold text-amber-900 md:inline-flex dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
                title="Archivierte Saison ist schreibgeschützt"
              >
                <Archive className="h-full w-3.5 shrink-0" aria-hidden="true" />
                <span className="leading-[38px]">Archiv</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => (isUnlocked ? lock() : openPinModal())}
                className={`press-scale touch-manipulation hidden h-10 min-w-10 flex-wrap content-start items-center justify-center gap-x-1.5 overflow-hidden whitespace-nowrap rounded-lg border px-3 text-xs font-semibold transition-colors md:inline-flex ${
                  isUnlocked
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                }`}
                title={
                  isUnlocked
                    ? 'Kapitän-Modus aktiv — klicken zum Sperren'
                    : 'Kapitän / Live-Eingabe entsperren'
                }
              >
                {isUnlocked ? (
                  <>
                    <ShieldCheck className="h-full w-4 shrink-0" aria-hidden="true" />
                    <span className="leading-[38px]">
                      Kapitän<span className="max-[1099px]:sr-only"> aktiv</span>
                    </span>
                  </>
                ) : (
                  <>
                    <Lock className="h-full w-3.5 shrink-0" aria-hidden="true" />
                    <span className="leading-[38px]">Kapitän</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Discreet Prototype Notice Strip (controlled by clubConfig.isPrototypeMode) */}
        {clubConfig.isPrototypeMode && (
          <div className="border-t border-amber-200/80 bg-amber-50/90 px-4 py-1 text-center text-2xs font-semibold text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/60 dark:text-amber-200">
            <span className="inline-block truncate max-w-full align-middle">
              {clubConfig.prototypeNoticeText}
            </span>
          </div>
        )}

        {/* Archived Season Banner */}
        {isArchivedSeason && (
          <div
            role="status"
            className="border-t border-amber-300 bg-amber-100/95 px-4 py-1.5 text-center text-xs font-semibold text-amber-950 dark:border-amber-800/80 dark:bg-amber-950/85 dark:text-amber-200"
          >
            <span className="inline-flex items-center gap-1.5">
              <Archive className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                Archiv · {currentSeason.label} — Schreibgeschützte Ansicht
              </span>
            </span>
          </div>
        )}

        {/* Active Captain Mode Strip */}
        {isUnlocked && (
          <div className="border-t border-emerald-200 bg-emerald-50/95 px-4 py-1.5 text-xs font-medium text-emerald-900 dark:border-emerald-900/70 dark:bg-emerald-950/80 dark:text-emerald-200">
            <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 sm:px-2">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {/* On a phone the sign for "no internet" has no word */}
                <span role="status">
                  {syncStatus === 'offline_queued' && pendingCount > 0
                    ? `Kein Internet: ${
                        pendingCount === 1
                          ? '1 Eintrag wartet hier und wird'
                          : `${pendingCount} Einträge warten hier und werden`
                      } später gesendet.`
                    : 'Kapitän-Modus aktiv · Disziplin antippen zum Zählen.'}
                </span>
              </span>
              <button
                type="button"
                onClick={lock}
                className="touch-manipulation -my-1 shrink-0 rounded px-2 py-1.5 font-semibold underline hover:no-underline"
              >
                Sperren
              </button>
            </div>
          </div>
        )}

        {isPageSlow && (
          <div
            role="status"
            className="absolute inset-x-0 top-full border-y border-slate-200 bg-slate-50/95 px-4 py-1.5 text-center text-xs font-semibold text-slate-700 dark:border-slate-800 dark:bg-slate-900/95 dark:text-slate-200"
          >
            Seite wird geladen …
          </div>
        )}
      </header>

      {/* Main Content */}
      <main
        ref={mainRef}
        tabIndex={-1}
        aria-label={pageName}
        className="mx-auto w-full max-w-7xl flex-1 px-4 pt-5 pb-safe-nav outline-none sm:px-6 sm:pt-7 md:pb-8"
      >
        <div className="doc-print-hide">
          <InstallAppBanner />
        </div>
        {children}
      </main>

      <div className="doc-print-hide pb-safe-nav md:pb-0">
        <LegalFooter />
      </div>

      {/* Mobile Fixed Bottom Navigation with Spring Top Pill */}
      <LayoutGroup id="mobile-nav">
        <nav
          aria-label="Mobile Navigation"
          className="doc-print-hide bottom-nav-safe fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/90 bg-white/95 backdrop-blur-md md:hidden dark:border-slate-800 dark:bg-[#090D16]/95"
        >
          <div className="mx-auto flex max-w-lg items-stretch justify-around px-1 py-1">
            {navItems.map(({ id, to, label, icon: Icon }) => {
              const isActive = activeTab === id;
              return (
                <NavLink
                  key={id}
                  to={withSeasonParam(to)}
                  aria-label={label}
                  className={`touch-manipulation relative flex min-h-[54px] min-w-0 flex-1 max-[359px]:flex-auto flex-col items-center justify-start gap-1 rounded-xl px-0.5 pt-2 pb-1.5 text-3xs font-semibold transition-colors sm:text-2xs ${
                    isActive
                      ? 'text-bvm-crimson dark:text-bvm-crimson-accent'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="mobile-nav-pill"
                      transition={NAV_SPRING}
                      className="absolute inset-x-2 top-0 h-[2.5px] rounded-full bg-bvm-crimson dark:bg-bvm-red-dark"
                    />
                  )}
                  <span className="relative">
                    <Icon className="h-[22px] w-[22px]" aria-hidden="true" />
                    {id === 'live' && liveCount > 0 && (
                      <span className="animate-bvm-pulse absolute -right-1 -top-1 h-2 w-2 rounded-full bg-red-500 ring-2 ring-white dark:ring-[#090D16]" />
                    )}
                  </span>
                  {id === 'feedback' ? (
                    <span className="text-center leading-[1.08]">
                      Feedback
                      <br className="sm:hidden" />
                      <span className="hidden sm:inline"> </span>
                      &amp; More
                    </span>
                  ) : (
                    <span className="whitespace-nowrap">{label}</span>
                  )}
                </NavLink>
              );
            })}

            {isArchivedSeason ? (
              <span
                className="flex min-h-[54px] min-w-0 flex-1 max-[359px]:flex-auto flex-col items-center justify-start gap-1 rounded-xl px-0.5 pt-2 pb-1.5 text-3xs font-semibold text-amber-700 sm:text-2xs dark:text-amber-300"
                title="Archivierte Saison (schreibgeschützt)"
              >
                <Archive className="h-[22px] w-[22px]" aria-hidden="true" />
                <span className="whitespace-nowrap">Archiv</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => (isUnlocked ? lock() : openPinModal())}
                className={`touch-manipulation flex min-h-[54px] min-w-0 flex-1 max-[359px]:flex-auto flex-col items-center justify-start gap-1 rounded-xl px-0.5 pt-2 pb-1.5 text-3xs font-semibold transition-colors sm:text-2xs ${
                  isUnlocked
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {isUnlocked ? (
                  <ShieldCheck className="h-[22px] w-[22px]" aria-hidden="true" />
                ) : (
                  <Lock className="h-[22px] w-[22px]" aria-hidden="true" />
                )}
                <span className="whitespace-nowrap">{isUnlocked ? 'Aktiv' : 'Kapitän'}</span>
              </button>
            )}
          </div>
        </nav>
      </LayoutGroup>
    </div>
  );
}

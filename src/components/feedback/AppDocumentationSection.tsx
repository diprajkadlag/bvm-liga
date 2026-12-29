import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Archive,
  ArrowUp,
  CalendarPlus,
  Download,
  FileDown,
  List,
  MessageSquarePlus,
  PenLine,
  Printer,
  RefreshCw,
  Share2,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import { usePwaInstall } from '../../context/PwaInstallContext';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import { ClubLogo } from '../brand/ClubLogo';
import {
  DOC_CHAPTER_CHIPS,
  DOC_SCREENSHOTS,
  DOC_TOC_ITEMS,
  type DocScreenshotMeta,
} from './docContent';
import {
  DocLightboxModal,
  DocScreenshotFigure,
} from './DocScreenshotLightbox';

function DocSectionHeading({
  num,
  title,
  id,
}: {
  num: string;
  title: string;
  id: string;
}) {
  return (
    <div className="flex items-start gap-2.5">
      <span
        aria-hidden="true"
        className="mt-0.5 inline-flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full bg-bvm-crimson px-1.5 text-xs font-black text-white shadow-2xs dark:bg-bvm-crimson-dark"
      >
        {num}
      </span>
      <h3
        id={`${id}-heading`}
        className="min-w-0 text-base font-black leading-snug tracking-tight text-slate-950 sm:text-lg dark:text-white"
      >
        {title}
      </h3>
    </div>
  );
}

function DocStep({
  num,
  children,
}: {
  num: string;
  children: ReactNode;
}) {
  return (
    <li className="grid grid-cols-[1.35rem_minmax(0,1fr)] items-start gap-1">
      <span
        aria-hidden="true"
        className="tabular-nums pt-[1px] text-xsm font-bold text-slate-400 dark:text-slate-500"
      >
        {num}.
      </span>
      <div className="min-w-0">{children}</div>
    </li>
  );
}

function DocSubStep({
  letter,
  children,
}: {
  letter: string;
  children: ReactNode;
}) {
  return (
    <li className="grid grid-cols-[1.25rem_minmax(0,1fr)] items-start gap-1">
      <span
        aria-hidden="true"
        className="pt-[1px] text-xs font-bold text-slate-400 dark:text-slate-500"
      >
        {letter}.
      </span>
      <div className="min-w-0">{children}</div>
    </li>
  );
}

function DocTippBox({ children }: { children: ReactNode }) {
  return (
    <div className="print-avoid-break mt-4 rounded-xl border border-slate-200/90 border-l-[3px] border-l-bvm-crimson bg-slate-50/90 px-3.5 py-2.5 text-xs leading-relaxed text-slate-700 dark:border-slate-700/80 dark:border-l-bvm-red-dark dark:bg-slate-900/70 dark:text-slate-300">
      <strong className="font-extrabold text-slate-950 dark:text-white">
        Tipp:
      </strong>{' '}
      {children}
    </div>
  );
}

function scrollToDocId(id: string) {
  const el = document.getElementById(id);
  if (el && typeof el.scrollIntoView === 'function') {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

export function AppDocumentationSection() {
  const { canPromptInstall, isIosSafari, isInstalled, promptInstall, openIosHelp } =
    usePwaInstall();

  const [activeId, setActiveId] = useState<string>('doc-1');
  const [zoomShot, setZoomShot] = useState<DocScreenshotMeta | null>(null);
  const [mobileTocOpen, setMobileTocOpen] = useState(false);
  const [docInView, setDocInView] = useState(false);
  const mobileTocRef = useRef<HTMLDivElement>(null);

  useDialogA11y(mobileTocOpen, mobileTocRef, () => setMobileTocOpen(false));

  // Scrollspy for active TOC item + mobile floating button visibility
  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      typeof IntersectionObserver === 'undefined'
    ) {
      return;
    }

    const docRoot = document.getElementById('dokumentation');
    const rootObserver = docRoot
      ? new IntersectionObserver(
          (entries) => {
            setDocInView(Boolean(entries[0]?.isIntersecting));
          },
          { rootMargin: '-40px 0px -80px 0px', threshold: 0.01 },
        )
      : null;
    if (docRoot && rootObserver) rootObserver.observe(docRoot);

    const sectionObserver = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort(
            (a, b) => a.boundingClientRect.top - b.boundingClientRect.top,
          );
        if (visible[0]?.target.id) {
          setActiveId(visible[0].target.id);
        }
      },
      { rootMargin: '-96px 0px -60% 0px', threshold: 0 },
    );

    for (const item of DOC_TOC_ITEMS) {
      const el = document.getElementById(item.id);
      if (el) sectionObserver.observe(el);
    }

    return () => {
      rootObserver?.disconnect();
      sectionObserver.disconnect();
    };
  }, []);

  const handleJump = useCallback((id: string) => {
    setActiveId(id);
    setMobileTocOpen(false);
    scrollToDocId(id);
  }, []);

  const handlePrint = () => {
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
    }
  };

  return (
    <section
      id="dokumentation"
      aria-labelledby="dokumentation-heading"
      className="scroll-mt-24 space-y-6 pt-2"
    >
      {/* Document Hero Header */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-[#111827]">
        <div className="px-5 py-5 sm:px-7 sm:py-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <ClubLogo
                size="sm"
                surface="auto"
                className="mt-0.5 h-10 w-10 shrink-0"
              />
              <div className="min-w-0">
                <div className="text-2xs font-extrabold uppercase tracking-[0.14em] text-bvm-crimson dark:text-bvm-crimson-accent">
                  1. BV Mülheim · BVM Liga
                </div>
                <h2
                  id="dokumentation-heading"
                  className="mt-0.5 text-2xl font-black tracking-tight text-slate-950 sm:text-3xl dark:text-white"
                >
                  Dokumentation
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 sm:text-xsm dark:text-slate-300">
                  Teams, Spielplan, Live-Stand, Aufstellungs-Planer &amp;
                  Kapitän-Modus — Schritt für Schritt
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handlePrint}
              className="doc-print-hide press-scale touch-manipulation inline-flex min-h-[40px] w-full shrink-0 items-center justify-center gap-2 rounded-full border border-slate-300 bg-white px-4 text-xs font-bold text-slate-800 shadow-2xs transition-colors hover:border-slate-400 hover:bg-slate-50 sm:w-auto dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
            >
              <Printer className="h-3.5 w-3.5 text-bvm-crimson dark:text-bvm-crimson-accent" aria-hidden="true" />
              <span>Als PDF speichern</span>
            </button>
          </div>
        </div>
        <div className="h-[3px] bg-bvm-crimson dark:bg-bvm-red-dark" />

        <div className="space-y-4 px-5 py-5 sm:px-7">
          <p className="max-w-3xl text-xsm leading-relaxed text-slate-700 dark:text-slate-300">
            BVM Liga zeigt alle Spielpläne, Tabellen, Bilanzen, Meldelisten und
            Live-Spielstände des <strong>1. BV Mülheim</strong> (
            <span className="font-semibold text-slate-900 dark:text-white">
              Alle · Senioren · Jugend
            </span>
            : BVM 1–7 &amp; J1–M5) übersichtlich auf Handy und Desktop. Für
            Spieler, Eltern und Zuschauer ist{' '}
            <strong>kein Benutzerkonto nötig</strong>. Auf dieser Seite findest
            du alle Schritte von der App-Installation über den
            Aufstellungs-Planer bis zum Kapitän-Live-Scoring.
          </p>

          {/* 8-Chip Quick-Jump Overview */}
          <nav
            aria-label="Ablauf auf einen Blick"
            className="doc-print-hide flex flex-wrap gap-2"
          >
            {DOC_CHAPTER_CHIPS.map((chip) => {
              const isActive =
                activeId === chip.targetId ||
                activeId.startsWith(`doc-${chip.num}-`);
              return (
                <button
                  key={chip.num}
                  type="button"
                  onClick={() => handleJump(chip.targetId)}
                  className={`press-scale touch-manipulation inline-flex min-h-[34px] items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold transition-colors ${
                    isActive
                      ? 'border-bvm-crimson/40 bg-red-50 text-bvm-crimson dark:border-bvm-red-dark/50 dark:bg-red-950/50 dark:text-bvm-crimson-accent'
                      : 'border-slate-200 bg-slate-50/90 text-slate-700 hover:border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-bvm-crimson text-3xs font-black text-white dark:bg-bvm-crimson-dark"
                  >
                    {chip.num}
                  </span>
                  <span>{chip.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* 2-Column Documentation Workspace (Sticky TOC + Main Content) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[232px_minmax(0,1fr)] lg:items-start lg:gap-7">
        {/* Desktop Sticky Scrollspy Table of Contents */}
        <nav
          aria-label="Inhaltsverzeichnis"
          className="doc-print-hide hidden lg:sticky lg:top-24 lg:block"
        >
          <div className="max-h-[calc(100dvh-7rem)] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs [scrollbar-width:thin] dark:border-slate-800 dark:bg-[#111827]">
            <div className="px-2 pb-2 text-3xs font-extrabold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">
              Anleitung
            </div>
            <ul className="space-y-0.5">
              {DOC_TOC_ITEMS.map((item) => {
                const isActive = activeId === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => handleJump(item.id)}
                      className={`flex w-full items-start gap-2 rounded-xl px-2 py-1.5 text-left text-xs leading-snug transition-colors ${
                        isActive
                          ? 'bg-red-50 font-bold text-bvm-crimson dark:bg-red-950/45 dark:text-bvm-crimson-accent'
                          : 'font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-white'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`mt-0.5 inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1 text-3xs font-black transition-colors ${
                          isActive
                            ? 'bg-bvm-crimson text-white dark:bg-bvm-crimson-dark'
                            : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                      >
                        {item.num}
                      </span>
                      <span className="min-w-0 break-words">{item.title}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </nav>

        {/* Main Documentation Sections */}
        <div className="min-w-0 space-y-5">
          {/* 1. App aufs Handy holen (Full-width with BVM Liga Icon Preview) */}
          <article
            id="doc-1"
            aria-labelledby="doc-1-heading"
            className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-800 dark:bg-[#111827]"
          >
            <DocSectionHeading
              num="1"
              title="App aufs Handy holen"
              id="doc-1"
            />
            <div className="mt-4 space-y-4 text-xsm leading-relaxed text-slate-700 dark:text-slate-300">
              <p>
                BVM Liga ist eine Web-App. Du brauchst keinen App-Store. Sie ist
                kostenlos, und du kannst sie auf den Startbildschirm legen.
              </p>

              {/* Original BVM Liga App Icon Preview Tile */}
              <div className="print-avoid-break flex flex-wrap items-center gap-4 rounded-2xl border border-slate-200/90 bg-slate-50/80 p-4 dark:border-slate-700/80 dark:bg-slate-900/60">
                <div className="flex flex-col items-center gap-1.5">
                  <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700">
                    <ClubLogo size="md" surface="light" className="h-12 w-12" />
                  </div>
                  <span className="text-2xs font-bold text-slate-700 dark:text-slate-200">
                    BVM Liga
                  </span>
                </div>
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900 dark:text-white">
                    <Smartphone
                      className="h-3.5 w-3.5 text-bvm-crimson dark:text-bvm-crimson-accent"
                      aria-hidden="true"
                    />
                    <span>So erscheint das App-Symbol auf deinem Handy</span>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    Mit dem offiziellen 1. BV Mülheim Wappen — inklusive
                    Offline-Speicher für schlechten Empfang in der Sporthalle.
                  </p>
                  {!isInstalled && (canPromptInstall || isIosSafari) && (
                    <button
                      type="button"
                      onClick={() => {
                        if (canPromptInstall) {
                          void promptInstall();
                        } else {
                          openIosHelp();
                        }
                      }}
                      className="doc-print-hide press-scale touch-manipulation inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-bvm-crimson px-3.5 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-bvm-crimson-hover dark:bg-bvm-crimson-dark"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {canPromptInstall
                          ? 'App jetzt installieren'
                          : 'iPhone-Anleitung öffnen'}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              <ol className="space-y-3">
                <DocStep num="1">
                  Öffne den BVM Liga Link auf deinem Smartphone oder Computer im
                  Browser (z. B. <strong>Chrome</strong> auf Android oder{' '}
                  <strong>Safari</strong> auf dem iPhone).
                </DocStep>
                <DocStep num="2">
                  Füge die Seite zum Startbildschirm hinzu:
                  <ol className="mt-2.5 space-y-2 rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-xsm dark:border-slate-800 dark:bg-slate-900/50">
                    <DocSubStep letter="a">
                      <strong>Android (Chrome):</strong> Tippe oben rechts auf
                      das Drei-Punkte-Menü (<code>⋮</code>) und wähle{' '}
                      <strong>„App installieren“</strong> oder{' '}
                      <strong>„Zum Startbildschirm hinzufügen“</strong>.
                    </DocSubStep>
                    <DocSubStep letter="b">
                      <strong>iPhone / iPad (Safari):</strong> Tippe unten auf
                      das <strong>Teilen-Symbol</strong> (Quadrat mit Pfeil nach
                      oben), scrolle nach unten und wähle{' '}
                      <strong>„Zum Home-Bildschirm“</strong>.
                    </DocSubStep>
                    <DocSubStep letter="c">
                      <strong>Neueres iPhone-Safari:</strong> Falls das
                      Teilen-Symbol im Drei-Punkte-/Linien-Menü versteckt ist:
                      Menü öffnen → <strong>„Teilen“</strong> →{' '}
                      <strong>„Mehr anzeigen“</strong> →{' '}
                      <strong>„Zum Home-Bildschirm“</strong>.
                    </DocSubStep>
                    <DocSubStep letter="d">
                      <strong>Desktop (Chrome / Edge):</strong> Klicke rechts in
                      der Adresszeile auf das kleine Installieren-Symbol und
                      bestätige mit <strong>„Installieren“</strong>.
                    </DocSubStep>
                  </ol>
                </DocStep>
                <DocStep num="3">
                  Starte <strong>BVM Liga</strong> künftig einfach über das neue
                  App-Symbol — sie öffnet sich im Vollbildmodus ohne störende
                  Browserleiste.
                </DocStep>
              </ol>

              <DocTippBox>
                Erscheint unten <strong>„Neue Version verfügbar“</strong>, tippe
                auf <strong>„Jetzt laden“</strong>. Siehst du noch eine alte
                Ansicht, schließe die App ganz und öffne sie neu.
              </DocTippBox>
            </div>
          </article>

          {/* 2.1 Startseite „Teams“ & Meine Mannschaft */}
          <article
            id="doc-2-1"
            aria-labelledby="doc-2-1-heading"
            className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-800 dark:bg-[#111827]"
          >
            <DocSectionHeading
              num="2.1"
              title="Startseite „Teams“ & Meine Mannschaft"
              id="doc-2-1"
            />
            <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-[minmax(0,1fr)_236px] md:items-start md:gap-7 xl:grid-cols-[minmax(0,1fr)_256px]">
              <div className="space-y-4 text-xsm leading-relaxed text-slate-700 dark:text-slate-300">
                <p>
                  Die Startseite <strong>Teams</strong> listet alle
                  Mannschaften des 1. BV Mülheim kompakt und übersichtlich auf —
                  ohne überladene Karten.
                </p>
                <ol className="space-y-2.5">
                  <DocStep num="1">
                    Tippe oben auf <strong>„Meine Mannschaft wählen“</strong>{' '}
                    und suche dein Team aus (z. B. <em>1. BV Mülheim 7</em>).
                    Dein Favorit wird lokal im Gerät gespeichert und in{' '}
                    <strong>Spielplan</strong> &amp; <strong>Live</strong>{' '}
                    automatisch vorausgewählt und mit Stern hervorgehoben.
                  </DocStep>
                  <DocStep num="2">
                    Wechsle über den Kategoriefilter zwischen{' '}
                    <strong>Alle</strong>, <strong>Senioren</strong> (BVM 1–7)
                    und <strong>Jugend</strong> (J1–M5).
                  </DocStep>
                  <DocStep num="3">
                    Über die Reiterleiste (<strong>Übersicht</strong>,{' '}
                    <strong>Tabelle</strong>, <strong>Bilanzen</strong>,{' '}
                    <strong>Meldeliste</strong>,{' '}
                    <strong>Aufstellungs-Planer</strong>,{' '}
                    <strong>Spielplan</strong>) springst du direkt in jedes
                    Team-Detail.
                  </DocStep>
                  <DocStep num="4">
                    Tippe auf ein <strong>Team-Banner</strong>, um es
                    aufzuklappen: Sofort erscheinen{' '}
                    <strong>S–U–N, Punkte, Spiele, Sätze</strong>, das nächste und
                    das letzte Spiel sowie Schnelllinks zu Tabelle, Bilanzen,
                    Meldeliste, Planer (nur bei 8 Spielen), Spielplan und DBV.
                  </DocStep>
                </ol>
                <DocTippBox>
                  Du kannst deine ausgewählte Mannschaft jederzeit über das
                  kleine <strong>×</strong> neben dem Namen wieder zurücksetzen.
                </DocTippBox>
              </div>
              <DocScreenshotFigure
                shot={DOC_SCREENSHOTS.teamsHome}
                onZoom={setZoomShot}
              />
            </div>
          </article>

          {/* 2.2 Tabelle, Bilanzen & Meldeliste */}
          <article
            id="doc-2-2"
            aria-labelledby="doc-2-2-heading"
            className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-800 dark:bg-[#111827]"
          >
            <DocSectionHeading
              num="2.2"
              title="Tabelle, Bilanzen & Meldeliste"
              id="doc-2-2"
            />
            <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-[minmax(0,1fr)_236px] md:items-start md:gap-7 xl:grid-cols-[minmax(0,1fr)_256px]">
              <div className="space-y-4 text-xsm leading-relaxed text-slate-700 dark:text-slate-300">
                <p>
                  Jede Mannschaft besitzt eine eigene Detailansicht mit
                  aktueller Ligatabelle, automatisch berechneten
                  Spieler-Bilanzen und der offiziellen DBV-Meldeliste. Bei den
                  Bundesliga-Teams (BVM 1 und 2) ist es der Kader von
                  badminton.de.
                </p>
                <ol className="space-y-2.5">
                  <DocStep num="1">
                    Wähle in der Reiterleiste den gewünschten Bereich:{' '}
                    <strong>Tabelle</strong>, <strong>Bilanzen</strong>,{' '}
                    <strong>Meldeliste</strong>,{' '}
                    <strong>Aufstellungs-Planer</strong> oder{' '}
                    <strong>Spielplan</strong>.
                  </DocStep>
                  <DocStep num="2">
                    Über das schwarze <strong>Mannschafts-Dropdown</strong>{' '}
                    wechselst du direkt zu einem anderen Team. Es zeigt die
                    Teams der gewählten Kategorie.
                  </DocStep>
                  <DocStep num="3">
                    In der <strong>Tabelle</strong> ist die eigene{' '}
                    <strong>1. BV Mülheim</strong>-Zeile farbig markiert; grüne
                    bzw. rote Randstreifen zeigen Auf- und Abstiegsplätze. Auf
                    dem Handy tippst du eine Zeile an, um{' '}
                    <strong>S–U–N, Sätze &amp; Bälle</strong> einzublenden.
                  </DocStep>
                </ol>
                <ul className="space-y-1.5 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 text-xs leading-relaxed dark:border-slate-800 dark:bg-slate-900/50">
                  <li>
                    <strong>• Bilanzen:</strong> Automatisch aus allen
                    abgeschlossenen Spielen berechnet — filterbar nach{' '}
                    <em>Gesamt, Einzel, Doppel, Mixed</em> mit Siegquote, Sätzen
                    und Bällen.
                  </li>
                  <li>
                    <strong>• Meldeliste:</strong> Herren &amp; Damen nach
                    offizieller Vereinsrangliste (z. B. <code>7-53</code>),
                    Aktiv-Status, Bemerkungen und Saison-Bilanz (inkl.
                    Schalter{' '}
                    <em>„Nur aktive Spieler“</em>). Wer aus einem anderen Team
                    aushilft, steht darunter bei{' '}
                    <em>„Spieler aus anderen Mannschaften“</em>.
                  </li>
                </ul>
              </div>
              <DocScreenshotFigure
                shot={DOC_SCREENSHOTS.teamDetails}
                onZoom={setZoomShot}
              />
            </div>
          </article>

          {/* 3.1 Spielplan, Ansichten & Filter */}
          <article
            id="doc-3-1"
            aria-labelledby="doc-3-1-heading"
            className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-800 dark:bg-[#111827]"
          >
            <DocSectionHeading
              num="3.1"
              title="Spielplan, Ansichten & Filter"
              id="doc-3-1"
            />
            <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-[minmax(0,1fr)_236px] md:items-start md:gap-7 xl:grid-cols-[minmax(0,1fr)_256px]">
              <div className="space-y-4 text-xsm leading-relaxed text-slate-700 dark:text-slate-300">
                <p>
                  Im <strong>Spielplan</strong> findest du alle Begegnungen der
                  Saison mit <strong>5 Ansichten</strong>, Vereinswappen und
                  direkter Tabellen-Seitenleiste (Desktop) bzw. aufklappbarer
                  Tabelle (Handy).
                </p>
                <ol className="space-y-2.5">
                  <DocStep num="1">
                    Wähle über die Auswahl <strong>„Mannschaften“</strong>{' '}
                    ein einzelnes Team (z. B. <em>1. BV Mülheim 7</em>) oder alle
                    Teams der gewählten Kategorie (<strong>Alle · Senioren · Jugend</strong>).
                  </DocStep>
                  <DocStep num="2">
                    Wechsle zwischen den <strong>5 Ansichten</strong>:{' '}
                    <strong>Karten</strong> (Standard), <strong>Liste</strong>,{' '}
                    <strong>Kalender</strong>, <strong>Wochenende</strong> und{' '}
                    <strong>Hallen</strong>.
                  </DocStep>
                  <DocStep num="3">
                    Grenze Spiele ein nach{' '}
                    <strong>Alle / Heim / Auswärts</strong>,{' '}
                    <strong>Alle / Anstehend / Beendet</strong> und schalte
                    zwischen <strong>Teamfarben</strong> und{' '}
                    <strong>Vereinsrot</strong> um.
                  </DocStep>
                  <DocStep num="4">
                    Jede Karte zeigt Datum und Uhrzeit, beide Teams mit Wappen,
                    das Ergebnis oder <strong>„Anstehend“</strong>, Straße und Ort
                    der Halle, den Spieltag, die Liga und{' '}
                    <strong>„Heim“</strong> oder <strong>„Auswärts“</strong>. So
                    unterscheiden sich die Karten:
                    <ul className="mt-1.5 space-y-1 text-xs">
                      <li>
                        • <strong>Beendet:</strong> Helle weiße Karte mit
                        farbigem Ergebnis (Sieg / Remis / Niederlage).
                      </li>
                      <li>
                        • <strong>Anstehend / Verlegt:</strong> Dezente graue
                        Karte mit gestricheltem Rahmen und{' '}
                        <strong>Uhrensymbol</strong> — sofort erkennbar, was
                        noch kommt.
                      </li>
                      <li>
                        • <strong>Offen:</strong> Das Spiel ist vorbei, aber auf
                        dbv.turnier.de fehlt noch das Ergebnis.
                      </li>
                      <li>
                        • <strong>Abgesagt:</strong> Das Spiel findet nicht
                        statt, zum Beispiel weil eine Mannschaft zurückgezogen
                        wurde. Es zählt nicht für die Tabelle.
                      </li>
                    </ul>
                  </DocStep>
                  <DocStep num="5">
                    <strong>„Details“:</strong> Ein Tipp darauf zeigt alle
                    Spiele, Sätze und Bälle. Gibt es noch keine Spiele, siehst du
                    die Halle. Darunter stehen Hinweise und die
                    Kommentare von turnier.de in voller Länge. In der Liste
                    zeigt eine kleine Zahl, wie viele davon es gibt.
                  </DocStep>
                </ol>
                <DocTippBox>
                  Auf breiten Bildschirmen erscheint links automatisch die
                  aktuelle Ligatabelle des gewählten Teams — mit Klick auf{' '}
                  <strong>„Details“</strong> gelangst du zur vollständigen
                  Tabelle.
                </DocTippBox>
              </div>
              <DocScreenshotFigure
                shot={DOC_SCREENSHOTS.spielplanKarten}
                onZoom={setZoomShot}
              />
            </div>
          </article>

          {/* 3.2 Kalender, Wochenende & Hallen */}
          <article
            id="doc-3-2"
            aria-labelledby="doc-3-2-heading"
            className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-800 dark:bg-[#111827]"
          >
            <DocSectionHeading
              num="3.2"
              title="Kalender, Wochenende & Hallen"
              id="doc-3-2"
            />
            <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-[minmax(0,1fr)_236px] md:items-start md:gap-7 xl:grid-cols-[minmax(0,1fr)_256px]">
              <div className="space-y-4 text-xsm leading-relaxed text-slate-700 dark:text-slate-300">
                <p>
                  Neben Karten und Liste bietet der Spielplan drei praktische
                  Spezialansichten für die Saisonplanung und Auswärtsfahrten:
                </p>
                <ol className="space-y-2.5">
                  <DocStep num="1">
                    Mit <strong>„Nur Woche zeigen“</strong> schaltest du den
                    Monatskalender auf eine kompakte Wochenleiste um. Mit{' '}
                    <strong>„Ganzen Monat zeigen“</strong> geht es zurück.
                  </DocStep>
                  <DocStep num="2">
                    Tippe auf <strong>„Nächster Spieltag“</strong>, um direkt
                    zum nächsten anstehenden Spieltermin zu springen — farbige
                    Punkte im Kalender zeigen dir sofort alle Spieltage.
                  </DocStep>
                  <DocStep num="3">
                    Direkt <strong>unter dem Kalender</strong> erscheinen alle
                    Begegnungen des ausgewählten Tages als Karten (anstehende
                    Spiele wieder im grauen, gestrichelten Stil).
                  </DocStep>
                </ol>
                <ul className="space-y-1.5 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 text-xs leading-relaxed dark:border-slate-800 dark:bg-slate-900/50">
                  <li>
                    <strong>• Wochenende (Gesamtspielplan):</strong> Gruppiert
                    alle BVM-Teams nach Spielwochenende — inkl. Hervorhebung von{' '}
                    <strong>Heimspieltagen</strong>, wenn mehrere Teams in der
                    eigenen Halle spielen.
                  </li>
                  <li>
                    <strong>• Hallen (Hallenverzeichnis):</strong> Durchsuchbare
                    Liste aller Spielorte (BVM-Heimhalle oben angepinnt) mit{' '}
                    <strong>„Route (Google Maps)“</strong>,{' '}
                    <strong>„Adresse kopieren“</strong> und Anzahl kommender
                    Spiele.
                  </li>
                </ul>
              </div>
              <DocScreenshotFigure
                shot={DOC_SCREENSHOTS.spielplanKalender}
                onZoom={setZoomShot}
              />
            </div>
          </article>

          {/* 3.3 Spielbericht im Detail */}
          <article
            id="doc-3-3"
            aria-labelledby="doc-3-3-heading"
            className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-800 dark:bg-[#111827]"
          >
            <DocSectionHeading
              num="3.3"
              title="Spielbericht im Detail"
              id="doc-3-3"
            />
            <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-[minmax(0,1fr)_236px] md:items-start md:gap-7 xl:grid-cols-[minmax(0,1fr)_256px]">
              <div className="space-y-4 text-xsm leading-relaxed text-slate-700 dark:text-slate-300">
                <p>
                  Ein Tipp auf den Spielstand oder auf{' '}
                  <strong>„Spielbericht“</strong> öffnet die komplette Detailseite
                  mit allen Disziplinen (<strong>8 Standard</strong>,{' '}
                  <strong>6 Mini-Spiele</strong>: 1D/2D, 1E–4E oder{' '}
                  <strong>7 Spiele</strong> in der Bundesliga), Spielernamen,
                  Satzergebnissen und Hallendaten. In der Bundesliga zählt ein
                  Satz bis 11, und eine Halle fehlt manchmal.
                </p>
                <ol className="space-y-2.5">
                  <DocStep num="1">
                    <strong>Teilen:</strong> Öffnet das Teilen-Menü deines
                    Handys mit dem schreibgeschützten <em>Live-Link</em> für
                    Mitspieler, Fans oder die WhatsApp-Gruppe. Ein Gerät ohne
                    Teilen-Menü kopiert den Link.
                  </DocStep>
                  <DocStep num="2">
                    <strong>In Kalender speichern (.ics):</strong> Legt genau
                    diese Begegnung inkl. Hallenadresse (wenn sie bekannt ist)
                    und direktem App-Link in deinem Kalender an.
                  </DocStep>
                  <DocStep num="3">
                    <strong>Spielbericht als PDF:</strong> Erstellt ein
                    A4-PDF, das aufgebaut ist wie der offizielle
                    Spielberichtsbogen. Mehr dazu steht in Abschnitt 5.
                  </DocStep>
                  <DocStep num="4">
                    Die dunkle <strong>Spielstand-Kopfzeile</strong> zeigt live{' '}
                    <strong>Spiele, Sätze, Bälle &amp; Punkte</strong> sowie
                    Datum, Uhrzeit und den direkten <strong>Maps-Link</strong>{' '}
                    zur Halle, wenn die Halle bekannt ist.
                  </DocStep>
                </ol>
                <DocTippBox>
                  Jede Begegnung hat einen eigenen Link (z. B.{' '}
                  <code>#/match/…</code>). Ein geteilter Link öffnet immer genau
                  dieses eine Spiel.
                </DocTippBox>
              </div>
              <DocScreenshotFigure
                shot={DOC_SCREENSHOTS.matchDetail}
                onZoom={setZoomShot}
              />
            </div>
          </article>

          {/* 4.1 Spieltag live verfolgen */}
          <article
            id="doc-4-1"
            aria-labelledby="doc-4-1-heading"
            className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-800 dark:bg-[#111827]"
          >
            <DocSectionHeading
              num="4.1"
              title="Spieltag live verfolgen"
              id="doc-4-1"
            />
            <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-[minmax(0,1fr)_236px] md:items-start md:gap-7 xl:grid-cols-[minmax(0,1fr)_256px]">
              <div className="space-y-4 text-xsm leading-relaxed text-slate-700 dark:text-slate-300">
                <p>
                  Der Tab <strong>Live</strong> zeigt alle Spiele von heute,
                  laufende Spiele in Echtzeit und ganz oben. Ist heute kein
                  Spiel, steht dort groß <strong>„Heute spielfrei“</strong>.
                  Darunter siehst du, in wie vielen Tagen der nächste Spieltag
                  ist, das nächste Spiel mit seiner Halle und das letzte
                  Ergebnis.
                </p>
                <ol className="space-y-2.5">
                  <DocStep num="1">
                    Wische in der horizontalen <strong>Datumsleiste</strong>{' '}
                    links/rechts (oder nutze am Desktop die Pfeile), um zwischen
                    vergangenen, heutigen und kommenden Spieltagen zu wechseln.
                    Mit <strong>„Zurück zu Heute“</strong> kommst du wieder
                    zurück.
                  </DocStep>
                  <DocStep num="2">
                    An spielfreien Tagen wählst du mit den{' '}
                    <strong>Team-Buttons</strong> (<em>Alle, BVM 1, BVM 2 …</em>)
                    deine Mannschaft. Hast du unter <em>Teams</em> dein Team
                    gespeichert, ist es hier schon automatisch ausgewählt.{' '}
                    <strong>„Alle … Spiele“</strong> zeigt den ganzen nächsten
                    Spieltag, <strong>„Alle ansehen“</strong> alle Ergebnisse.
                    Spielt dein Team an einem Tag mit anderen, wechselst du
                    zwischen <strong>„Nur …“</strong> (mit dem Namen deines Teams)
                    und <strong>„Alle“</strong>.
                  </DocStep>
                  <DocStep num="3">
                    Tippe auf ein <strong>Spiel</strong> (an Spieltagen auf{' '}
                    <strong>„Spielbericht öffnen“</strong>), um alle Einzelspiele
                    zu sehen. Läuft das Spiel gerade, siehst du den Live-Stand.{' '}
                    <strong>„Route“</strong> zeigt dir den Weg zur Halle.
                  </DocStep>
                </ol>
                <DocTippBox>
                  Ein kleiner <strong>roter Punkt</strong> im Live-Tab bzw. in
                  der Datumsleiste signalisiert aktive Spiele; ein{' '}
                  <strong>bernsteinfarbener Punkt</strong> markiert Spieltage
                  deiner gespeicherten Mannschaft.
                </DocTippBox>
              </div>
              <DocScreenshotFigure
                shot={DOC_SCREENSHOTS.liveTab}
                onZoom={setZoomShot}
              />
            </div>
          </article>

          {/* 4.2 Aufstellungs-Planer & BLV-NRW-Regelcheck */}
          <article
            id="doc-4-2"
            aria-labelledby="doc-4-2-heading"
            className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-800 dark:bg-[#111827]"
          >
            <DocSectionHeading
              num="4.2"
              title="Aufstellungs-Planer & BLV-NRW-Regelcheck"
              id="doc-4-2"
            />
            <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-[minmax(0,1fr)_236px] md:items-start md:gap-7 xl:grid-cols-[minmax(0,1fr)_256px]">
              <div className="space-y-4 text-xsm leading-relaxed text-slate-700 dark:text-slate-300">
                <p>
                  Unter <strong>Teams → Aufstellungs-Planer</strong> planst du
                  vor dem Spieltag die komplette 8-Spiele-Aufstellung (für
                  Teams mit 8 Spielen) mit
                  sofortiger Prüfung der wichtigsten BLV-NRW-Regeln. Einsätze in
                  anderen Mannschaften und Spielberechtigungen prüft die App
                  nicht.
                </p>
                <ol className="space-y-2.5">
                  <DocStep num="1">
                    Der <strong>HD-Summenvergleich</strong> rechnet live die
                    echte Vereinsranglisten-Summe beider Herrendoppel aus (z. B.{' '}
                    <code>55+56=111</code> muss vor <code>53+60=113</code> als{' '}
                    <strong>1. HD</strong> spielen; bei gleicher Summe spielt
                    der bestplatzierte Herr im 1. HD).
                  </DocStep>
                  <DocStep num="2">
                    Ein Tipp auf <strong>„Auto-Sortieren (HD &amp; HE)“</strong>{' '}
                    bringt Herrendoppel und Herreneinzel (
                    <code>1. HE &lt; 2. HE &lt; 3. HE</code>) sofort in
                    die Reihenfolge der Rangliste.
                  </DocStep>
                  <DocStep num="3">
                    Tippe zuerst unter <strong>„Wer ist dabei?“</strong> an, wer
                    spielen kann. Die Stammkräfte sind schon ausgewählt. Weise
                    dann in den <strong>Disziplin-Feldern</strong> diese Spieler
                    zu — kontrolliert werden zusätzlich{' '}
                    <strong>max. 2 Spiele pro Person</strong>, Geschlecht,
                    Doppelnennungen, Inaktive (Warnung), höhere Teams (Sperre)
                    &amp; Ersatz aus tieferen Teams.
                  </DocStep>
                </ol>
                <DocTippBox>
                  Unten kannst du die fertige Aufstellung mit einem Klick{' '}
                  <strong>„Für WhatsApp kopieren“</strong> oder (mit
                  Kapitän-PIN) direkt{' '}
                  <strong>„In Spielbericht übernehmen“</strong>.
                </DocTippBox>
              </div>
              <DocScreenshotFigure
                shot={DOC_SCREENSHOTS.lineupPlanner}
                onZoom={setZoomShot}
              />
            </div>
          </article>

          {/* 5. Spielbericht als PDF, .ics & Teilen (Full-width) */}
          <article
            id="doc-5"
            aria-labelledby="doc-5-heading"
            className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-800 dark:bg-[#111827]"
          >
            <DocSectionHeading
              num="5"
              title="Spielbericht als PDF, .ics & Teilen"
              id="doc-5"
            />
            <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-[minmax(0,1fr)_236px] md:items-start md:gap-7 xl:grid-cols-[minmax(0,1fr)_256px]">
              <div className="space-y-4 text-xsm leading-relaxed text-slate-700 dark:text-slate-300">
                <div className="flex flex-wrap gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-bvm-crimson px-3 py-1.5 text-xs font-bold text-white shadow-2xs dark:bg-bvm-crimson-dark">
                    <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Spielbericht als PDF</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                    <CalendarPlus
                      className="h-3.5 w-3.5 text-bvm-crimson dark:text-bvm-crimson-accent"
                      aria-hidden="true"
                    />
                    <span>In Kalender speichern (.ics)</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                    <Share2
                      className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400"
                      aria-hidden="true"
                    />
                    <span>Live-Link teilen</span>
                  </span>
                </div>

                <ul className="space-y-2.5">
                  <li className="flex items-start gap-2.5">
                    <FileDown
                      className="mt-0.5 h-4 w-4 shrink-0 text-bvm-crimson dark:text-bvm-crimson-accent"
                      aria-hidden="true"
                    />
                    <span>
                      <strong>Spielbericht wie der offizielle Bogen:</strong> Das
                      A4-PDF hat den Aufbau des Spielberichtsbogens vom
                      Badminton-Landesverband NRW, für 8 Spiele und für Mini-Teams
                      mit 6 Spielen. Für die Bundesliga hat es 7 Spiele, dort ist
                      es kein amtlicher Bogen. Die Sieger, die gewonnenen Sätze und das
                      Endergebnis stehen fett. Es klappt für jede Begegnung, auch
                      im Archiv und ohne Internet.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CalendarPlus
                      className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                      aria-hidden="true"
                    />
                    <span>
                      <strong>Kalender-Export (.ics):</strong> Einzelne Spiele
                      direkt aus dem Spielbericht oder den gesamten Team-Spielplan
                      über <strong>„Spielplan als .ics exportieren“</strong> in
                      Google Calendar, Apple Kalender oder Outlook importieren.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Share2
                      className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400"
                      aria-hidden="true"
                    />
                    <span>
                      <strong>Zuschauer-Link vs. Gegner-Link:</strong> Der normale{' '}
                      <strong>Live-Link</strong> zeigt allen den aktuellen Stand
                      ohne Bearbeitungsrechte. Nur der spezielle{' '}
                      <strong>Gegner-Link</strong> erlaubt dem Kapitän der anderen
                      Mannschaft das Eintragen seiner eigenen Spielernamen.
                    </span>
                  </li>
                </ul>

                <p className="flex items-start gap-2.5">
                  <PenLine
                    className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
                    aria-hidden="true"
                  />
                  <span>
                    <strong>Unterschriften beider Mannschaftsführer:</strong> Nach
                    dem letzten Spiel tippt der Kapitän (mit PIN) auf{' '}
                    <strong>„Zum Spielbericht“</strong>. Dann geht es so:
                  </span>
                </p>
                <ol className="space-y-2.5">
                  <DocStep num="1">
                    Prüfe das Ergebnis. Trage bei Bedarf{' '}
                    <strong>„Besondere Vorkommnisse“</strong> oder{' '}
                    <strong>„Ersatzspieler“</strong> ein. Nach der ersten
                    Unterschrift kannst du sie nicht mehr ändern.
                  </DocStep>
                  <DocStep num="2">
                    Eine Seite (<strong>Heim</strong> oder <strong>Gast</strong>)
                    tippt auf <strong>„Unterschreiben“</strong>. Das Feld füllt den
                    ganzen Bildschirm. Unterschreibe mit dem Finger und tippe auf{' '}
                    <strong>„Fertig“</strong>.
                  </DocStep>
                  <DocStep num="3">
                    Gib das Handy weiter. Die andere Seite unterschreibt genauso
                    auf demselben Handy.
                  </DocStep>
                  <DocStep num="4">
                    Tippe auf <strong>„PDF herunterladen“</strong> oder{' '}
                    <strong>„PDF teilen“</strong>. Beide Unterschriften stehen im
                    PDF. Sie bleiben nur auf diesem Handy und im PDF.
                  </DocStep>
                </ol>
              </div>
              <DocScreenshotFigure
                shot={DOC_SCREENSHOTS.signature}
                onZoom={setZoomShot}
              />
            </div>
          </article>

          {/* 6. Saison-Archiv, Design & Datenstand (Full-width) */}
          <article
            id="doc-6"
            aria-labelledby="doc-6-heading"
            className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-800 dark:bg-[#111827]"
          >
            <DocSectionHeading
              num="6"
              title="Saison-Archiv, Design & Datenstand"
              id="doc-6"
            />
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex items-start gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-xs leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300">
                <Archive
                  className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
                  aria-hidden="true"
                />
                <div>
                  <strong className="text-slate-950 dark:text-white">
                    Saison-Archiv:
                  </strong>{' '}
                  Oben in der Kopfzeile wechselst du zwischen der aktiven Saison
                  (<strong>2026/27</strong>) und archivierten Saisons (
                  <strong>2025/26</strong>). Archive sind schreibgeschützt —
                  alle Ergebnisse, Tabellen und PDF-Exporte bleiben abrufbar.
                </div>
              </div>
              <div className="flex items-start gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-xs leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300">
                <RefreshCw
                  className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400"
                  aria-hidden="true"
                />
                <div>
                  <strong className="text-slate-950 dark:text-white">
                    Datenstand &amp; Abgleich:
                  </strong>{' '}
                  Offizielle Ergebnisse &amp; Tabellen stammen von{' '}
                  <strong>dbv.turnier.de</strong>, für die Bundesliga (Teams 1
                  und 2) von <strong>badminton.de</strong> und{' '}
                  <strong>badmintonticker.de</strong>. Im Fußbereich steht immer
                  der letzte Aktualisierungsstand (automatischer Abgleich:{' '}
                  <strong>
                    täglich gegen 7:00 und 22:30 Uhr, sonntags auch gegen 20:30
                    Uhr
                  </strong>
                  ;
                  in der Sommerzeit eine Stunde später. Live-Spiele in Echtzeit).
                </div>
              </div>
              <div className="flex items-start gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-xs leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300">
                <WifiOff
                  className="mt-0.5 h-4 w-4 shrink-0 text-bvm-crimson dark:text-bvm-crimson-accent"
                  aria-hidden="true"
                />
                <div>
                  <strong className="text-slate-950 dark:text-white">
                    Offline-Reserven in der Halle:
                  </strong>{' '}
                  Spielpläne, die du schon geladen hast, siehst du auch ohne
                  Internet. Eingaben des Kapitäns bleiben dann auf dem Handy. Die
                  App sendet sie später von selbst.
                </div>
              </div>
              <div className="flex items-start gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-xs leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300">
                <Download
                  className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
                <div>
                  <strong className="text-slate-950 dark:text-white">
                    Hell/Dunkel-Modus &amp; Backup:
                  </strong>{' '}
                  Über das Mond-/Sonnensymbol oben rechts wechselst du das
                  Design. Im Kapitän-Modus stehen zusätzlich{' '}
                  <strong>„Export JSON“</strong> und{' '}
                  <strong>„Import JSON“</strong> bereit.
                </div>
              </div>
            </div>
          </article>

          {/* 7. Feedback & Verbesserungsvorschläge (Full-width) */}
          <article
            id="doc-7"
            aria-labelledby="doc-7-heading"
            className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-800 dark:bg-[#111827]"
          >
            <DocSectionHeading
              num="7"
              title="Feedback & Verbesserungsvorschläge"
              id="doc-7"
            />
            <div className="mt-4 space-y-3 text-xsm leading-relaxed text-slate-700 dark:text-slate-300">
              <p>
                Hast du einen Fehler entdeckt, fehlt eine Halle oder hast du
                eine Idee für eine neue Funktion? Direkt über das Formular ganz
                oben auf <strong>Feedback &amp; More</strong> kannst du ohne
                Login eine Rückmeldung posten.
              </p>
              <ul className="space-y-1.5 text-xs leading-relaxed">
                <li className="flex items-start gap-2">
                  <MessageSquarePlus
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-bvm-crimson dark:text-bvm-crimson-accent"
                    aria-hidden="true"
                  />
                  <span>
                    Wähle Kategorie (<em>Verbesserung, Fehler / Bug, Vorschlag, Lob</em>
                    ), trage deinen Namen und optional den Bereich ein. Alle
                    Einträge kann jeder lesen, der die App öffnet.
                  </span>
                </li>
                <li>
                  • Hinweis zur Datenquelle: Bei Abweichungen zählt stets das
                  offizielle Protokoll auf <strong>dbv.turnier.de</strong>, in
                  der Bundesliga das auf <strong>badminton.de</strong>.
                </li>
              </ul>
            </div>
          </article>

          {/* 8.1 Kapitän-Modus entsperren (Full-width) */}
          <article
            id="doc-8-1"
            aria-labelledby="doc-8-1-heading"
            className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-800 dark:bg-[#111827]"
          >
            <DocSectionHeading
              num="8.1"
              title="Kapitän-Modus entsperren"
              id="doc-8-1"
            />
            <div className="mt-4 space-y-4 text-xsm leading-relaxed text-slate-700 dark:text-slate-300">
              <p>
                Mannschaftsführer benötigen <strong>keinen eigenen Account</strong>{' '}
                und keine E-Mail-Registrierung — zum Schutz vor versehentlichen
                Änderungen genügt die Team-PIN der aktuellen Saison.
              </p>
              <ol className="space-y-2.5">
                <DocStep num="1">
                  Tippe auf <strong>„Kapitän“</strong> (Desktop oben rechts,
                  Handy unten rechts in der Navigationsleiste).
                </DocStep>
                <DocStep num="2">
                  Gib die aktuelle <strong>Team-PIN</strong> ein und bestätige
                  mit <strong>„Entsperren“</strong>.
                </DocStep>
                <DocStep num="3">
                  Aktiviere optional{' '}
                  <strong>„Auf diesem Gerät merken“</strong>, damit du die PIN
                  auf deinem Handy nur einmal pro Saison eintippen musst. Über{' '}
                  <strong>„Sperren“</strong> beendest du den Modus jederzeit.
                </DocStep>
              </ol>
              <DocTippBox>
                Archivierte Saisons (z. B. 2025/26) sind automatisch gesperrt,
                damit historische Spielstände nicht versehentlich verändert
                werden.
              </DocTippBox>
            </div>
          </article>

          {/* 8.2 Live-Spiele & Ergebnisse eintragen */}
          <article
            id="doc-8-2"
            aria-labelledby="doc-8-2-heading"
            className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-800 dark:bg-[#111827]"
          >
            <DocSectionHeading
              num="8.2"
              title="Live-Spiele & Ergebnisse eintragen"
              id="doc-8-2"
            />
            <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-[minmax(0,1fr)_236px] md:items-start md:gap-7 xl:grid-cols-[minmax(0,1fr)_256px]">
              <div className="space-y-4 text-xsm leading-relaxed text-slate-700 dark:text-slate-300">
                <p>
                  Sobald der Kapitän-Modus entsperrt ist, erscheint in jeder
                  Begegnung der aktiven Saison die große, seniorengerechte{' '}
                  <strong>Kapitän-Steuerung</strong>.
                </p>
                <ol className="space-y-2.5">
                  <DocStep num="1">
                    <strong>Status setzen:</strong> Schalte von{' '}
                    <em>Geplant</em> auf <strong>Live</strong>, damit das Spiel
                    im Live-Tab erscheint, und am Ende auf{' '}
                    <strong>Beendet</strong>.
                  </DocStep>
                  <DocStep num="2">
                    <strong>„Aufstellung (alle 8 Spiele)“</strong> (Mini: 6,
                    Bundesliga: 7): Öffne den geführten Assistenten und tippe die
                    Spieler beider Mannschaften in ihren Meldelisten an. Dort
                    stehen auch die <em>„Spieler aus anderen Mannschaften“</em>.
                    Mit <strong>„Zum Gegner“</strong> springst du zur anderen
                    Mannschaft. Für das eigene Team prüft die App die
                    BLV-NRW-Regeln (nicht in der Bundesliga). Tippe am Ende auf{' '}
                    <strong>„Aufstellung speichern“</strong>.
                  </DocStep>
                  <DocStep num="3">
                    <strong>Gegner-Link (nur Aufstellung):</strong> Sende dem
                    Kapitän der Gegner einen eigenen Link, damit er nur die
                    Namen seines Teams eintragen kann (ohne Zugriff auf Ergebnisse,
                    jederzeit sperr- oder leerbar).
                  </DocStep>
                  <DocStep num="4">
                    <strong>Live-Link teilen (Zuschauer):</strong> Teile den
                    reinen Zuschauer-Link. Tippe anschließend unten auf eine
                    Disziplin. Im <strong>„Live-Zähler“</strong> zählst du mit{' '}
                    <strong>„+ 1 Punkt“</strong> und{' '}
                    <strong>„− 1 Korrektur“</strong>, oder du nutzt die{' '}
                    <strong>„Direkteingabe“</strong> (automatische Prüfung:{' '}
                    <code>21</code>, 2 Vorsprung, max. <code>30:29</code>,{' '}
                    <em>kampflos</em> &amp; <em>Aufgabe</em>). In der Bundesliga
                    zählst du nicht selbst: Die Ergebnisse kommen von
                    badminton.de.
                  </DocStep>
                  <DocStep num="5">
                    <strong>Unterschreiben:</strong> Nach dem letzten Spiel
                    tippst du auf <strong>„Zum Spielbericht“</strong>. Beide
                    Mannschaftsführer unterschreiben auf demselben Handy (siehe
                    Abschnitt 5).
                  </DocStep>
                </ol>
                <DocTippBox>
                  Unter{' '}
                  <strong>„Weitere Optionen (Backup / Kampflos)“</strong> in der
                  Kapitän-Steuerung findest du Gesamt-Kampflos, JSON-Backup,{' '}
                  <em>Begegnung zurücksetzen</em> und{' '}
                  <em>Browser-Cache leeren</em>.
                </DocTippBox>
              </div>
              <div className="space-y-4">
                <DocScreenshotFigure
                  shot={DOC_SCREENSHOTS.captainScoring}
                  onZoom={setZoomShot}
                />
                <DocScreenshotFigure
                  shot={DOC_SCREENSHOTS.playerChoice}
                  onZoom={setZoomShot}
                />
              </div>
            </div>
          </article>
        </div>
      </div>

      {/* Mobile Floating Back-to-Top & TOC Drawer Pill */}
      {docInView && (
        <div className="doc-print-hide fixed bottom-[calc(4.85rem+env(safe-area-inset-bottom,0px))] left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 lg:hidden">
          <button
            type="button"
            onClick={() => scrollToDocId('dokumentation')}
            aria-label="Nach oben zur Dokumentation"
            className="press-scale touch-manipulation inline-flex h-10 w-10 items-center justify-center rounded-full border border-slate-300 bg-white/95 text-slate-800 shadow-lg backdrop-blur-md dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-100"
          >
            <ArrowUp className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setMobileTocOpen(true)}
            aria-label="Inhaltsverzeichnis öffnen"
            className="press-scale touch-manipulation inline-flex h-10 items-center gap-2 rounded-full border border-slate-800 bg-slate-950/95 px-4 text-xs font-extrabold text-white shadow-lg backdrop-blur-md dark:border-slate-200 dark:bg-white dark:text-slate-950"
          >
            <List className="h-4 w-4 text-red-400 dark:text-bvm-crimson" aria-hidden="true" />
            <span>Inhalt</span>
          </button>
        </div>
      )}

      {/* Mobile Bottom-Sheet TOC Drawer */}
      {mobileTocOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Inhaltsverzeichnis"
          onClick={() => setMobileTocOpen(false)}
          className="doc-print-hide fixed inset-0 z-50 flex items-end bg-slate-950/60 backdrop-blur-xs lg:hidden"
        >
          <div
            ref={mobileTocRef}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[80dvh] w-full flex-col rounded-t-3xl border-t border-slate-200 bg-white pb-[calc(1rem+env(safe-area-inset-bottom,0px))] shadow-2xl dark:border-slate-800 dark:bg-[#111827]"
          >
            <div className="flex justify-center pt-2.5 pb-1">
              <span
                aria-hidden="true"
                className="h-1 w-10 rounded-full bg-slate-300 dark:bg-slate-700"
              />
            </div>
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-5 pb-3 pt-1 dark:border-slate-800">
              <div>
                <div className="text-3xs font-extrabold uppercase tracking-[0.14em] text-bvm-crimson dark:text-bvm-crimson-accent">
                  Anleitung
                </div>
                <div className="text-base font-black text-slate-950 dark:text-white">
                  Inhalt
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileTocOpen(false)}
                aria-label="Inhaltsverzeichnis schließen"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto px-4 py-3">
              {DOC_TOC_ITEMS.map((item) => {
                const isActive = activeId === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => handleJump(item.id)}
                      className={`flex w-full items-start gap-2.5 rounded-xl px-3 py-2.5 text-left text-xsm leading-snug transition-colors ${
                        isActive
                          ? 'bg-red-50 font-bold text-bvm-crimson dark:bg-red-950/45 dark:text-bvm-crimson-accent'
                          : 'font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`mt-0.5 inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1 text-3xs font-black ${
                          isActive
                            ? 'bg-bvm-crimson text-white dark:bg-bvm-crimson-dark'
                            : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                      >
                        {item.num}
                      </span>
                      <span className="min-w-0 flex-1 break-words">
                        {item.title}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}

      <DocLightboxModal shot={zoomShot} onClose={() => setZoomShot(null)} />
    </section>
  );
}

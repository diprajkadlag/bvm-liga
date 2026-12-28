import {
  Archive,
  BookOpen,
  Calculator,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  ClipboardCopy,
  Download,
  FileDown,
  KeyRound,
  Lock,
  Radio,
  Scale,
  Share2,
  Smartphone,
  Users,
  WifiOff,
} from 'lucide-react';

const APP_AREAS = [
  {
    title: 'Live',
    icon: Radio,
    badge: 'Echtzeit',
    accentCls:
      'bg-red-50 text-bvm-crimson ring-1 ring-red-200/80 dark:bg-red-950/60 dark:text-bvm-crimson-accent dark:ring-red-900/70',
    description:
      'Scrollbare Datumsleiste für vergangene & kommende Spieltage, laufende Spiele in Echtzeit (Alle, BVM 1–7 & J1–M5), Countdown & Live-Link für Zuschauer.',
  },
  {
    title: 'Spielplan',
    icon: CalendarDays,
    badge: '5 Ansichten',
    accentCls:
      'bg-sky-50 text-sky-700 ring-1 ring-sky-200/80 dark:bg-sky-950/60 dark:text-sky-300 dark:ring-sky-900/70',
    description:
      'Filterbar nach Alle · Senioren · Jugend — Karten (Vereinswappen & Hinweise), Liste, Kalender, Wochenende & Hallen plus Tabellen-Sidebar und .ics Export.',
  },
  {
    title: 'Teams',
    icon: Users,
    badge: 'Startseite',
    accentCls:
      'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-900/70',
    description:
      'Startseite mit „Meine Mannschaft wählen“ (automatische Vorauswahl & Hervorhebung in Spielplan & Live) sowie aufklappbaren Team-Bannern (Alle · Senioren · Jugend) für BVM 1–7 & J1–M5.',
  },
  {
    title: 'Saison & App',
    icon: Smartphone,
    badge: 'PWA',
    accentCls:
      'bg-amber-50 text-amber-800 ring-1 ring-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-900/70',
    description:
      'Saison-Wechsler zwischen aktiver Saison (2026/27) & Archiv (2025/26), Hell/Dunkel-Modus und Installation als Handy-App.',
  },
];

const PLANNER_HIGHLIGHTS = [
  {
    title: 'HD-Platzziffernsumme',
    icon: Scale,
    badge: '1. HD < 2. HD',
    detail:
      'Prüft automatisch die echte Vereinsrangliste (z. B. 55+56=111 vor 53+60=113; gleiche Summe frei wählbar) — mit 1-Klick „Auto-Sortieren“.',
  },
  {
    title: 'Einzel & Einsatzlimit',
    icon: Calculator,
    badge: 'Max. 2 Spiele',
    detail:
      'Kontrolliert 1. HE < 2. HE < 3. HE, Geschlecht, Doppelnennungen, Inaktive (Warnung), höhere Teams (Sperre) & Ersatz aus tieferen Teams.',
  },
  {
    title: 'WhatsApp & Spielbericht',
    icon: ClipboardCopy,
    badge: '1-Klick',
    detail:
      'Fertige Aufstellung sauber für WhatsApp kopieren oder mit Kapitän-PIN direkt in den Spielbericht der Begegnung übernehmen.',
  },
];

const CAPTAIN_UNLOCK_STEPS = [
  {
    step: '1',
    icon: Lock,
    title: 'Kapitän antippen',
    detail: 'Desktop oben rechts, Handy unten rechts in der Navigationsleiste.',
  },
  {
    step: '2',
    icon: KeyRound,
    title: 'Team-PIN eingeben',
    detail:
      'Einfach die aktuelle Saison-PIN nutzen — kein Account & kein Passwort nötig.',
  },
  {
    step: '3',
    icon: CheckCircle2,
    title: 'Optional merken',
    detail:
      '„Auf diesem Gerät merken“ aktivieren — über „Sperren“ jederzeit wieder beenden.',
  },
];

const SCORING_STEPS = [
  {
    step: '1',
    chip: 'Assistent · 6 / 8 Spiele',
    title: 'Aufstellung per Klick',
    detail:
      'Über „Aufstellung“ Namen aus der Meldeliste antippen — für 8-Spiele-Teams inkl. BLV-NRW-Regelcheck & für Mini-Teams (6 Spiele: 1D/2D, 1E–4E).',
  },
  {
    step: '2',
    chip: 'Nur Namen',
    title: 'Gegner-Link senden',
    detail:
      'Per „Gegner-Link (nur Aufstellung)“ trägt der Gegner selbst seine Namen ein — ohne Zugriff auf Ergebnisse, jederzeit sperrbar.',
  },
  {
    step: '3',
    chip: '+1 Punkt · 21:18',
    title: 'Live zählen oder direkt tippen',
    detail:
      'Große Spielfeldrand-Tasten (+1 Punkt / -1 Korrektur) oder Direkteingabe — automatische Regelprüfung (21, 2 Vorsprung, max. 30:29, kampflos & Aufgabe).',
  },
  {
    step: '4',
    chip: 'Geplant → Live → Beendet',
    title: 'Auf „Live“ schalten',
    detail:
      'Status auf „Live“ setzen, damit die Partie im Live-Tab erscheint — Spiele, Sätze & Bälle synchronisieren sofort für alle.',
  },
];

export function AppDocumentationSection() {
  return (
    <section
      id="dokumentation"
      aria-labelledby="dokumentation-heading"
      className="scroll-mt-24 space-y-4 pt-2"
    >
      {/* Broadcast Header Card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-[#111827]">
        <div className="bg-slate-950 px-5 py-4 text-white sm:px-7">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">
                <BookOpen
                  className="h-3.5 w-3.5 text-red-500"
                  aria-hidden="true"
                />
                Kurzanleitung
              </span>
              <h2
                id="dokumentation-heading"
                className="mt-1 text-xl font-black tracking-tight sm:text-2xl"
              >
                Dokumentation
              </h2>
              <p className="mt-1 text-xs text-slate-300">
                Alle Funktionen von BVM Liga auf einen Blick — für Spieler,
                Zuschauer &amp; Kapitäne.
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <span className="rounded-full bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200">
                App-Überblick
              </span>
              <span className="rounded-full bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200">
                Aufstellungs-Planer
              </span>
              <span className="rounded-full bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200">
                Kapitän &amp; Live
              </span>
              <span className="rounded-full bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200">
                PDF &amp; Kalender
              </span>
            </div>
          </div>
        </div>
        <div className="h-[2px] bg-bvm-crimson dark:bg-bvm-red-dark" />

        {/* Module 1: App Overview */}
        <div className="p-5 sm:p-7">
          <h3 className="text-xs font-extrabold uppercase tracking-[0.12em] text-slate-600 dark:text-slate-300">
            Die wichtigsten Bereiche
          </h3>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {APP_AREAS.map(
              ({ title, icon: Icon, badge, accentCls, description }) => (
                <div
                  key={title}
                  className="flex flex-col rounded-xl border border-slate-200/90 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/60"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex h-9 w-9 items-center justify-center rounded-xl ${accentCls}`}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-600 ring-1 ring-slate-200/80 dark:bg-slate-950 dark:text-slate-300 dark:ring-slate-800">
                      {badge}
                    </span>
                  </div>
                  <div className="mt-3 flex items-center gap-1.5 text-sm font-black text-slate-950 dark:text-white">
                    {title === 'Live' && (
                      <span
                        className="h-2 w-2 rounded-full bg-red-500"
                        aria-hidden="true"
                      />
                    )}
                    <span>{title}</span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {description}
                  </p>
                </div>
              ),
            )}
          </div>
        </div>
      </div>

      {/* Module 2: Aufstellungs-Planer & BLV-NRW Regelcheck */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-black tracking-tight text-slate-950 sm:text-base dark:text-white">
            Aufstellungs-Planer &amp; BLV-NRW Regelcheck
          </h3>
          <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold text-sky-800 ring-1 ring-sky-200/80 dark:bg-sky-950/60 dark:text-sky-300 dark:ring-sky-900/70">
            Teams → Aufstellungs-Planer
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
          {PLANNER_HIGHLIGHTS.map(({ title, icon: Icon, badge, detail }) => (
            <div
              key={title}
              className="flex flex-col rounded-xl border border-slate-200/90 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/60"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-950 text-white dark:bg-white dark:text-slate-950">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="tabular-nums rounded-md bg-white px-2 py-0.5 text-[10px] font-bold text-slate-700 ring-1 ring-slate-200/90 dark:bg-slate-950 dark:text-slate-200 dark:ring-slate-800">
                  {badge}
                </span>
              </div>
              <div className="mt-3 text-sm font-bold text-slate-950 dark:text-white">
                {title}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {detail}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Module 3: Captain Unlock Strip */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-black tracking-tight text-slate-950 sm:text-base dark:text-white">
            Kapitän-Modus entsperren
          </h3>
          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 ring-1 ring-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-900/70">
            Ohne Account · Nur PIN
          </span>
        </div>

        <ol className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
          {CAPTAIN_UNLOCK_STEPS.map(({ step, icon: Icon, title, detail }) => (
            <li
              key={step}
              className="flex items-start gap-3 rounded-xl border border-slate-200/90 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/60"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-950 text-xs font-black text-white dark:bg-white dark:text-slate-950">
                {step}
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-sm font-bold text-slate-950 dark:text-white">
                  <Icon
                    className="h-3.5 w-3.5 shrink-0 text-bvm-crimson dark:text-bvm-crimson-accent"
                    aria-hidden="true"
                  />
                  <span>{title}</span>
                </div>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {detail}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </div>

      {/* Module 4: Live Scoring Flow */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-black tracking-tight text-slate-950 sm:text-base dark:text-white">
            Live-Spiele &amp; Ergebnisse eintragen
          </h3>
          <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-[11px] font-bold text-bvm-crimson ring-1 ring-red-200/80 dark:bg-red-950/60 dark:text-bvm-crimson-accent dark:ring-red-900/70">
            Für den Spielfeldrand optimiert
          </span>
        </div>

        <ol className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {SCORING_STEPS.map(({ step, chip, title, detail }) => (
            <li
              key={step}
              className="flex flex-col rounded-xl border border-slate-200/90 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/60"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-bvm-crimson text-xs font-black text-white dark:bg-bvm-crimson-dark">
                  {step}
                </span>
                <span className="tabular-nums truncate rounded-md bg-white px-2 py-0.5 text-[10px] font-bold text-slate-700 ring-1 ring-slate-200/90 dark:bg-slate-950 dark:text-slate-200 dark:ring-slate-800">
                  {chip}
                </span>
              </div>
              <div className="mt-3 text-sm font-bold text-slate-950 dark:text-white">
                {title}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {detail}
              </p>
            </li>
          ))}
        </ol>
      </div>

      {/* Modules 5 & 6: PDF, .ics & Share + Gym Tips */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-black tracking-tight text-slate-950 sm:text-base dark:text-white">
              Spielbericht als PDF, .ics &amp; Teilen
            </h3>
            <span className="tabular-nums rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              A4 · ~23 KB · Offline
            </span>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-bvm-crimson px-3 py-1.5 text-xs font-bold text-white shadow-xs dark:bg-bvm-crimson-dark">
              <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Spielbericht als PDF</span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
              <CalendarPlus
                className="h-3.5 w-3.5 text-bvm-crimson dark:text-bvm-crimson-accent"
                aria-hidden="true"
              />
              <span>In Kalender (.ics)</span>
            </span>
          </div>

          <ul className="mt-4 space-y-3 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            <li className="flex items-start gap-2.5">
              <FileDown
                className="mt-0.5 h-4 w-4 shrink-0 text-bvm-crimson dark:text-bvm-crimson-accent"
                aria-hidden="true"
              />
              <span>
                In jeder Begegnung (laufend oder beendet) auf{' '}
                <strong className="text-slate-900 dark:text-white">
                  Spielbericht als PDF
                </strong>{' '}
                tippen — druckfertiges A4-PDF mit 1. BVM-Logo, allen
                Disziplinen (8 Standard / 6 Mini), Summen &amp; Unterschriftszeilen.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <CalendarPlus
                className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                aria-hidden="true"
              />
              <span>
                Über{' '}
                <strong className="text-slate-900 dark:text-white">
                  In Kalender speichern (.ics)
                </strong>{' '}
                oder{' '}
                <strong className="text-slate-900 dark:text-white">
                  Spielplan als .ics exportieren
                </strong>{' '}
                Termine direkt in Google, Apple oder Outlook übernehmen.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <Share2
                className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400"
                aria-hidden="true"
              />
              <span>
                Über{' '}
                <strong className="text-slate-900 dark:text-white">
                  Live-Link teilen
                </strong>{' '}
                den reinen Zuschauer-Link kopieren (alle sehen den Live-Stand,
                niemand kann etwas verändern).
              </span>
            </li>
          </ul>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-800 dark:bg-[#111827]">
          <h3 className="text-sm font-black tracking-tight text-slate-950 sm:text-base dark:text-white">
            Sporthallen-Tipps: Offline, Export &amp; Archiv
          </h3>

          <ul className="mt-4 space-y-3.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            <li className="flex items-start gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/60">
              <WifiOff
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
                aria-hidden="true"
              />
              <div>
                <strong className="text-slate-900 dark:text-white">
                  Schwaches Hallen-WLAN?
                </strong>{' '}
                Eingaben werden als{' '}
                <span className="font-semibold text-amber-800 dark:text-amber-300">
                  Offline gepuffert
                </span>{' '}
                gesichert und automatisch synchronisiert, sobald wieder Netz da
                ist.
              </div>
            </li>
            <li className="flex items-start gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/60">
              <Download
                className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400"
                aria-hidden="true"
              />
              <div>
                <strong className="text-slate-900 dark:text-white">
                  Manuelles Backup:
                </strong>{' '}
                Im Kapitän-Modus stehen jederzeit{' '}
                <strong className="text-slate-900 dark:text-white">
                  JSON-Export &amp; Import
                </strong>{' '}
                bereit.
              </div>
            </li>
            <li className="flex items-start gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/60">
              <Archive
                className="mt-0.5 h-4 w-4 shrink-0 text-slate-600 dark:text-slate-300"
                aria-hidden="true"
              />
              <div>
                <strong className="text-slate-900 dark:text-white">
                  Archiv-Schutz:
                </strong>{' '}
                Vergangene Saisons (z. B. 2025/26) sind schreibgeschützt —
                Ergebnisse und PDF-Export bleiben immer abrufbar.
              </div>
            </li>
          </ul>
        </div>
      </div>
    </section>
  );
}

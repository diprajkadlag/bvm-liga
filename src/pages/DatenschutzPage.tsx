import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useLeagueData } from '../context/LeagueDataContext';

export function DatenschutzPage() {
  const { adapterMode, clubConfig, withSeasonParam } = useLeagueData();

  return (
    <article className="mx-auto max-w-3xl space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8 dark:border-slate-800 dark:bg-[#111827]">
      <Link
        to={withSeasonParam('/live')}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        Zurück zum Matchcenter
      </Link>

      <header>
        <h1 className="hyphens-auto text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
          Datenschutzerklärung
        </h1>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Informationen zur Verarbeitung personenbezogener Daten gemäß DSGVO —
          Vorlage
        </p>
      </header>

      <section className="space-y-4 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
        <div>
          <h2 className="font-bold text-slate-900 dark:text-white">
            1. Verantwortliche Stelle
          </h2>
          <p className="mt-1">
            [Vereinsname / Betreiber], [Adresse], E-Mail:{' '}
            [datenschutz@beispiel-verein.de].
          </p>
        </div>

        <div>
          <h2 className="font-bold text-slate-900 dark:text-white">
            2. Hosting über GitHub Pages
          </h2>
          <p className="mt-1">
            Diese Anwendung wird als statische Website über GitHub Pages
            (GitHub Inc., USA) bereitgestellt. Beim Aufruf können technisch
            notwendige Verbindungsdaten (z. B. IP-Adresse, Zeitpunkt, Browsertyp)
            in Server-Logs verarbeitet werden.
          </p>
        </div>

        <div>
          <h2 className="font-bold text-slate-900 dark:text-white">
            3. Cookies, Tracking & lokaler Speicher (localStorage)
          </h2>
          <p className="mt-1">
            BVM Liga setzt <strong>keine Werbe- oder Analyse-Cookies</strong>{' '}
            ein. Im lokalen Speicher Ihres Browsers (<code>localStorage</code>{' '}
            / <code>sessionStorage</code> / Cache) liegen nur Daten, die die App
            für ihre Funktionen braucht: Einstellungen (Design, Farben, „Mein
            Team“), Seiten und Spieldaten für die Nutzung ohne Internet, die
            Anmeldung und die Eingaben im Kapitän-Modus (Ergebnisse, geplante
            Aufstellungen, Gegner-Links), eine Aufstellung aus dem Gegner-Link,
            Bemerkungen und Unterschriften zum Spielbericht sowie Name und
            Einträge aus dem Feedback-Bereich.
          </p>
        </div>

        <div>
          <h2 className="font-bold text-slate-900 dark:text-white">
            4. Anzeige von Spielernamen &amp; Meldelisten-Daten
          </h2>
          <p className="mt-1">
            Aktuelle Namensanzeige:{' '}
            <strong>
              {clubConfig?.privacy.playerNameMode === 'firstNameInitial'
                ? 'Abgekürzte Vornamen (z. B. L. Weber)'
                : 'Vollständige Namen (z. B. Lukas Weber)'}
            </strong>
            . Sensible Meldelisten-Felder (<strong>Spieler-ID</strong> und{' '}
            <strong>Geburtsjahr</strong>, insbesondere bei Jugendspielerinnen
            und -spielern) werden von dieser App weder gespeichert noch
            angezeigt. Von den Meldelisten der Gegner speichert die App nur
            Ranglistennummer und Name, und nur solange noch ein Spiel gegen die
            Mannschaft ansteht. Namen und Ergebnisse übernimmt die App von
            dbv.turnier.de, bei den Bundesliga-Teams von badminton.de und
            badmintonticker.de. Kommentare zu Begegnungen kommen von
            dbv.turnier.de. Telefonnummern und E-Mail-Adressen lässt die App
            dabei weg.
          </p>
        </div>

        <div>
          <h2 className="font-bold text-slate-900 dark:text-white">
            5. Optionales Echtzeit-Backend (Firebase Firestore) &amp; Feedback
          </h2>
          <p className="mt-1">
            Aktueller Modus:{' '}
            <strong>
              {adapterMode === 'firebase'
                ? 'Cloud Live-Sync aktiv (Google Firebase Firestore)'
                : 'Lokal-Modus aktiv (keine externe Datenbank)'}
            </strong>
            . Wird Firebase Firestore konfiguriert, erfolgt die
            Live-Synchronisation von Spielergebnissen, Gegner-Aufstellungen und
            des öffentlichen Feedback-Boards über Infrastruktur der Google
            Ireland Limited / Google LLC. Einträge im Bereich{' '}
            <strong>Feedback &amp; More</strong> (Name, Kategorie, Nachricht)
            sind für alle Besucher sichtbar.
          </p>
        </div>

        <div>
          <h2 className="font-bold text-slate-900 dark:text-white">
            6. Externe Links, PDF-Erstellung &amp; Unterschriften
          </h2>
          <p className="mt-1">
            Der PDF-Spielbericht wird vollständig lokal in Ihrem Browser erzeugt
            (keine Serverübertragung). Unterschriften der Mannschaftsführer
            stehen nur in diesem Browser und im PDF. Die App überträgt sie nicht.
            Sie lassen sich im Spielbericht wieder löschen. Erst beim aktiven
            Anklicken eines Links zu Google Maps, turnier.de oder WhatsApp
            verlassen Sie diese Seite.
          </p>
        </div>
      </section>
    </article>
  );
}

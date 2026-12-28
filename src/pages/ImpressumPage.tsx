import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useLeagueData } from '../context/LeagueDataContext';

export function ImpressumPage() {
  const { withSeasonParam } = useLeagueData();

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
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
          Impressum
        </h1>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Angaben gemäß § 5 DDG (Digitale-Dienste-Gesetz) — Vorlage für den
          Verein / Betreiber
        </p>
      </header>

      <section className="space-y-4 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
        <div>
          <h2 className="font-bold text-slate-900 dark:text-white">
            Verantwortlich für den Inhalt
          </h2>
          <p className="mt-1">
            [Vereinsname / z. B. 1. Badminton-Verein Mülheim an der Ruhr e. V.]
            <br />
            [Straße und Hausnummer]
            <br />
            [PLZ Ort, z. B. 45468 Mülheim an der Ruhr]
          </p>
        </div>

        <div>
          <h2 className="font-bold text-slate-900 dark:text-white">
            Vertreten durch
          </h2>
          <p className="mt-1">[Vorstand / Mannschaftsverantwortliche Person]</p>
        </div>

        <div>
          <h2 className="font-bold text-slate-900 dark:text-white">Kontakt</h2>
          <p className="mt-1">
            E-Mail: [kontakt@beispiel-verein.de]
            <br />
            Telefon: [optional]
          </p>
        </div>

        <div>
          <h2 className="font-bold text-slate-900 dark:text-white">
            Vereinsregister
          </h2>
          <p className="mt-1">
            Registergericht: [Amtsgericht]
            <br />
            Registernummer: [VR-Nummer]
          </p>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
          <strong>Hinweis für den Betreiber:</strong> Bitte ersetzen Sie alle in
          eckigen Klammern gesetzten Platzhalter vor der öffentlichen Nutzung
          durch die offiziellen Angaben des Vereins oder der verantwortlichen
          Person.
        </div>
      </section>
    </article>
  );
}

import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  Copy,
  ExternalLink,
  Home,
  Info,
  MapPin,
  Search,
} from 'lucide-react';
import { useLeagueData } from '../../context/LeagueDataContext';
import { isCurrentOrAhead } from '../../domain/tieStatus';
import {
  buildGoogleMapsUrl,
  formatGermanDate,
  formatGermanTime,
} from '../../domain/timezone';
import type { Hall, Team, Tie } from '../../types/domain';
import { copyText } from '../../utils/shareLink';

interface HallDirectoryViewProps {
  halls: Hall[];
  ties: Tie[];
  teamsById: Map<string, Team>;
  isArchivedSeason: boolean;
}

export function HallDirectoryView({
  halls,
  ties,
  teamsById,
  isArchivedSeason,
}: HallDirectoryViewProps) {
  const { withSeasonParam } = useLeagueData();
  const [query, setQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const sortedHalls = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...halls]
      .filter((h) => {
        if (!q) return true;
        const haystack = [
          h.name,
          h.clubAffiliation ?? '',
          h.street,
          h.postalCode,
          h.city,
          h.notes ?? '',
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      })
      .sort((a, b) => {
        if (Boolean(a.isHomeHall) !== Boolean(b.isHomeHall)) {
          return a.isHomeHall ? -1 : 1;
        }
        const cityCmp = a.city.localeCompare(b.city, 'de');
        if (cityCmp !== 0) return cityCmp;
        return a.name.localeCompare(b.name, 'de');
      });
  }, [halls, query]);

  const tiesByHallId = useMemo(() => {
    const map = new Map<string, Tie[]>();
    const relevant = [...ties]
      .filter((t) =>
        isArchivedSeason ? t.status !== 'cancelled' : isCurrentOrAhead(t),
      )
      .sort(
        (a, b) =>
          new Date(a.scheduledAt).getTime() -
          new Date(b.scheduledAt).getTime(),
      );
    for (const tie of relevant) {
      const list = map.get(tie.venueId);
      if (list) list.push(tie);
      else map.set(tie.venueId, [tie]);
    }
    return map;
  }, [ties, isArchivedSeason]);

  const handleCopyAddress = async (hall: Hall) => {
    const text = [
      hall.name,
      hall.street,
      `${hall.postalCode} ${hall.city}`.trim(),
    ]
      .filter(Boolean)
      .join(', ');
    if (!(await copyText(text, 'Adresse kopieren:'))) return;
    setCopiedId(hall.id);
    window.setTimeout(() => {
      setCopiedId((prev) => (prev === hall.id ? null : prev));
    }, 2000);
  };

  return (
    <div className="space-y-4">
      {/* Search Bar */}
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
          aria-hidden="true"
        />
        <input
          type="search"
          aria-label="Halle oder Ort suchen"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Halle, Verein, Straße oder Stadt suchen…"
          className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-2 text-sm text-slate-900 placeholder:text-xs placeholder:text-slate-400 focus:border-bvm-crimson focus:outline-none dark:border-slate-800 dark:bg-[#111827] dark:text-white dark:placeholder:text-slate-500"
        />
      </div>

      {sortedHalls.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-12 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-[#111827] dark:text-slate-400">
          Keine Halle gefunden für „{query}“.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {sortedHalls.map((hall) => {
            const hallTies = tiesByHallId.get(hall.id) ?? [];
            const isCopied = copiedId === hall.id;

            return (
              <article
                key={hall.id}
                className={`flex min-w-0 flex-col rounded-2xl border bg-white p-3.5 shadow-xs transition-colors sm:p-5 dark:bg-[#111827] ${
                  hall.isHomeHall
                    ? 'border-bvm-crimson/40 ring-1 ring-bvm-crimson/15 dark:border-red-900/70'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {hall.isHomeHall && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-bvm-crimson px-2.5 py-0.5 text-3xs font-extrabold uppercase tracking-wider text-white dark:bg-bvm-crimson-dark">
                          <Home className="h-3 w-3" aria-hidden="true" />
                          Heimhalle
                        </span>
                      )}
                      {hall.clubAffiliation && (
                        <span className="max-w-full break-words rounded-md bg-slate-100 px-2 py-0.5 text-3xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {hall.clubAffiliation}
                        </span>
                      )}
                      {hall.courtCount && (
                        <span className="rounded-md bg-sky-50 px-2 py-0.5 text-3xs font-bold text-sky-800 dark:bg-sky-950/60 dark:text-sky-300">
                          {hall.courtCount} Felder
                        </span>
                      )}
                    </div>
                    <h2 className="mt-2 break-words text-base font-black tracking-tight text-slate-950 dark:text-white">
                      {hall.name}
                    </h2>
                  </div>

                  <span className="tabular-nums shrink-0 rounded-lg bg-slate-100 px-2.5 py-1 text-center text-xs font-extrabold text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                    {hallTies.length}{' '}
                    <span className="font-semibold text-slate-500 dark:text-slate-400">
                      {isArchivedSeason ? 'Sp.' : 'off.'}
                    </span>
                  </span>
                </div>

                <div className="mt-2 flex items-start gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                  <MapPin
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-bvm-crimson dark:text-bvm-crimson-accent"
                    aria-hidden="true"
                  />
                  <span className="min-w-0 break-words">
                    {hall.street ? `${hall.street}, ` : ''}
                    {hall.postalCode} {hall.city}
                  </span>
                </div>

                {hall.notes && (
                  <div className="mt-2.5 flex items-start gap-1.5 rounded-xl bg-slate-50 px-3 py-2 text-2xs leading-normal text-slate-600 sm:leading-relaxed dark:bg-slate-900/70 dark:text-slate-400">
                    <Info
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400"
                      aria-hidden="true"
                    />
                    <span>{hall.notes}</span>
                  </div>
                )}

                <div className="mt-2.5 flex flex-wrap gap-2 sm:mt-3.5">
                  <a
                    href={buildGoogleMapsUrl(hall)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="press-scale touch-manipulation inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-slate-950 px-3 text-2xs font-bold sm:px-3.5 sm:text-xs text-white transition-colors hover:bg-slate-800 dark:bg-white dark:text-slate-950"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Route (Google Maps)</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => void handleCopyAddress(hall)}
                    className="press-scale touch-manipulation inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-2xs font-semibold text-slate-700 sm:text-xs transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    {isCopied ? (
                      <>
                        <Check
                          className="h-3.5 w-3.5 text-emerald-600"
                          aria-hidden="true"
                        />
                        <span>Kopiert</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Adresse kopieren</span>
                      </>
                    )}
                  </button>
                </div>

                {hallTies.length > 0 && (
                  <div className="mt-3 border-t border-slate-100 pt-2.5 sm:mt-4 sm:pt-3 dark:border-slate-800">
                    <div className="mb-1.5 text-3xs font-bold uppercase tracking-wider text-slate-400">
                      {isArchivedSeason
                        ? 'Spiele in dieser Saison'
                        : 'Nächste Spiele in dieser Halle'}
                    </div>
                    <ul className="space-y-1.5">
                      {hallTies.slice(0, 3).map((tie) => {
                        const tMeta = teamsById.get(tie.teamId);
                        return (
                          <li key={tie.id} className="min-w-0">
                            <Link
                              to={withSeasonParam(`/match/${tie.id}`)}
                              className="flex min-w-0 flex-wrap items-center justify-between gap-x-2 rounded-lg bg-slate-50 px-2.5 py-1 sm:py-1.5 text-2xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:bg-slate-900/60 dark:text-slate-300 dark:hover:bg-slate-800"
                            >
                              <span className="min-w-0 flex-[1_1_8.5rem] break-words">
                                <strong className="text-slate-950 dark:text-white">
                                  {tMeta?.shortName ?? tie.teamId}
                                </strong>{' '}
                                vs. {tie.opponentName}
                              </span>
                              <span className="tabular-nums shrink-0 text-slate-500 dark:text-slate-400">
                                {formatGermanDate(tie.scheduledAt)} ·{' '}
                                {formatGermanTime(tie.scheduledAt)}
                              </span>
                            </Link>
                          </li>
                        );
                      })}
                      {hallTies.length > 3 && (
                        <li className="px-1 text-3xs font-semibold text-slate-400">
                          + {hallTies.length - 3} weitere Spiele
                        </li>
                      )}
                    </ul>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

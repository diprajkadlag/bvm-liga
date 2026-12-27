import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  MapPin,
  Star,
  Users,
} from 'lucide-react';
import { formatPlayerName } from '../../domain/privacy';
import type {
  PlayerNameMode,
  Team,
  TeamRecord,
  Venue,
} from '../../types/domain';

interface TeamOverviewCardProps {
  team: Team;
  record: TeamRecord;
  venue?: Venue;
  isFeatured: boolean;
  playerNameMode: PlayerNameMode;
}

export function TeamOverviewCard({
  team,
  record,
  venue,
  isFeatured,
  playerNameMode,
}: TeamOverviewCardProps) {
  const [expanded, setExpanded] = useState(isFeatured);

  const men = team.roster.filter((p) => p.gender === 'm');
  const women = team.roster.filter((p) => p.gender === 'w');

  return (
    <article
      className={`flex flex-col overflow-hidden rounded-2xl border bg-white shadow-sm transition-shadow hover:shadow-md dark:bg-[#111827] ${
        isFeatured
          ? 'border-red-300 ring-1 ring-red-200 dark:border-red-800 dark:ring-red-900/60'
          : 'border-slate-200 dark:border-slate-800'
      }`}
    >
      {isFeatured && <div className="h-1 bg-red-600" />}

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
                {team.name}
              </h2>
              {isFeatured && (
                <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-red-700 dark:bg-red-950/60 dark:text-red-300">
                  <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                  Fokus
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs font-medium text-slate-500 dark:text-slate-400">
              {team.division}
              {team.staffelCode ? ` · ${team.staffelCode}` : ''}
            </p>
          </div>

          <div className="rounded-xl bg-slate-100 px-3 py-1.5 text-center dark:bg-slate-800">
            <div className="tabular-nums text-base font-black text-slate-900 dark:text-white">
              {record.leaguePointsFor}:{record.leaguePointsAgainst}
            </div>
            <div className="text-[10px] font-semibold uppercase text-slate-500 dark:text-slate-400">
              Punkte
            </div>
          </div>
        </div>

        {/* Record Metrics */}
        <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-slate-100 bg-slate-50/80 p-3 text-center dark:border-slate-800 dark:bg-slate-900/60">
          <div>
            <div className="text-[10px] font-semibold uppercase text-slate-400">
              Bilanz (S-U-N)
            </div>
            <div className="tabular-nums mt-0.5 text-sm font-extrabold text-slate-900 dark:text-white">
              {record.wins}-{record.draws}-{record.losses}
            </div>
          </div>
          <div className="border-x border-slate-200 dark:border-slate-800">
            <div className="text-[10px] font-semibold uppercase text-slate-400">
              Spiele
            </div>
            <div className="tabular-nums mt-0.5 text-sm font-extrabold text-slate-900 dark:text-white">
              {record.matchesFor}:{record.matchesAgainst}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase text-slate-400">
              Sätze
            </div>
            <div className="tabular-nums mt-0.5 text-sm font-extrabold text-slate-900 dark:text-white">
              {record.setsFor}:{record.setsAgainst}
            </div>
          </div>
        </div>

        {venue && (
          <div className="mt-3 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{venue.name}</span>
          </div>
        )}

        {/* Roster Accordion */}
        <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="flex w-full items-center justify-between text-xs font-semibold text-slate-700 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
            aria-expanded={expanded}
          >
            <span className="inline-flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              Kader ({team.roster.length} Spieler)
            </span>
            {expanded ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          {expanded && (
            <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
              <div>
                <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Herren ({men.length})
                </div>
                <ul className="space-y-1 text-slate-700 dark:text-slate-300">
                  {men.map((p) => (
                    <li key={p.id}>
                      {formatPlayerName(
                        `${p.firstName} ${p.lastName}`,
                        playerNameMode,
                      )}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Damen ({women.length})
                </div>
                <ul className="space-y-1 text-slate-700 dark:text-slate-300">
                  {women.map((p) => (
                    <li key={p.id}>
                      {formatPlayerName(
                        `${p.firstName} ${p.lastName}`,
                        playerNameMode,
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>

        {/* Footer CTA */}
        <div className="mt-auto pt-4">
          <Link
            to={`/spielplan?team=${team.id}`}
            className={`inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold transition-colors ${
              isFeatured
                ? 'bg-red-600 text-white hover:bg-red-700'
                : 'border border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            <span>Zum Spielplan</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  );
}

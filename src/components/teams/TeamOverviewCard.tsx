import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Users,
} from 'lucide-react';
import { getTeamColor } from '../../config/teamColors';
import { useLeagueData } from '../../context/LeagueDataContext';
import { formatPlayerName } from '../../domain/privacy';
import type {
  PlayerNameMode,
  Team,
  TeamRecord,
} from '../../types/domain';

interface TeamOverviewCardProps {
  team: Team;
  record: TeamRecord;
  playerNameMode: PlayerNameMode;
  rank?: number | null;
  onOpenDetails?: (teamId: string) => void;
}

export function TeamOverviewCard({
  team,
  record,
  playerNameMode,
  rank,
  onOpenDetails,
}: TeamOverviewCardProps) {
  const { withSeasonParam } = useLeagueData();
  const [expanded, setExpanded] = useState(false);
  const teamColor = getTeamColor(team);

  const men = team.roster.filter((p) => p.gender === 'm');
  const women = team.roster.filter((p) => p.gender === 'w');

  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-[#111827] dark:hover:border-slate-700">
      <div
        className="h-[3.5px] w-full shrink-0"
        style={{ backgroundColor: teamColor.accentHex }}
        aria-hidden="true"
      />
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: teamColor.accentHex }}
                aria-hidden="true"
              />
              <h2 className="text-lg font-black tracking-tight text-slate-950 dark:text-white">
                {team.name}
              </h2>
              {rank && (
                <span className="tabular-nums rounded-md bg-red-50 px-1.5 py-0.5 text-[10px] font-extrabold text-bvm-crimson ring-1 ring-red-200/80 dark:bg-red-950/60 dark:text-bvm-crimson-accent dark:ring-red-900/70">
                  Pl. {rank}
                </span>
              )}
            </div>
            <p className="mt-0.5 truncate text-xs font-medium text-slate-500 dark:text-slate-400">
              {team.division}
              {team.staffelCode ? ` · ${team.staffelCode}` : ''}
            </p>
          </div>

          <div className="shrink-0 rounded-xl bg-slate-100 px-3 py-1.5 text-center dark:bg-slate-800">
            <div className="tabular-nums text-base font-black text-slate-950 dark:text-white">
              {record.leaguePointsFor}:{record.leaguePointsAgainst}
            </div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Punkte
            </div>
          </div>
        </div>

        {/* Flat Hairline Metrics Strip */}
        <div className="mt-4 grid grid-cols-3 divide-x divide-slate-200 border-y border-slate-100 py-3 text-center dark:divide-slate-800 dark:border-slate-800">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              S-U-N
            </div>
            <div className="tabular-nums mt-0.5 text-sm font-extrabold text-slate-950 dark:text-white">
              {record.wins}-{record.draws}-{record.losses}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Spiele
            </div>
            <div className="tabular-nums mt-0.5 text-sm font-extrabold text-slate-950 dark:text-white">
              {record.matchesFor}:{record.matchesAgainst}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Sätze
            </div>
            <div className="tabular-nums mt-0.5 text-sm font-extrabold text-slate-950 dark:text-white">
              {record.setsFor}:{record.setsAgainst}
            </div>
          </div>
        </div>

        {/* Roster Accordion */}
        <div className="mt-3">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="touch-manipulation flex min-h-[36px] w-full items-center justify-between text-xs font-semibold text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white"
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
            <div className="mt-2.5 grid grid-cols-2 gap-3 text-xs">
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

        {/* Footer CTA (consistent single-row baseline across all cards) */}
        <div className="mt-auto flex items-center gap-2 pt-4">
          {onOpenDetails ? (
            <button
              type="button"
              onClick={() => onOpenDetails(team.id)}
              className="press-scale touch-manipulation inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-950 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
            >
              <span>Tabelle &amp; Details</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : (
            <Link
              to={withSeasonParam(`/spielplan?team=${team.id}`)}
              className="press-scale touch-manipulation inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-950 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
            >
              <span>Zum Spielplan</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          )}
          <Link
            to={withSeasonParam(`/spielplan?team=${team.id}`)}
            title={`Spielplan für ${team.name}`}
            aria-label={`Spielplan für ${team.name}`}
            className="press-scale touch-manipulation inline-flex h-[42px] shrink-0 items-center justify-center rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Spielplan
          </Link>
          {team.externalUrl && (
            <a
              href={team.externalUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="Offizielle DBV-Seite öffnen"
              aria-label={`Offizielle DBV-Seite für ${team.name}`}
              className="press-scale touch-manipulation inline-flex h-[42px] shrink-0 items-center justify-center gap-1 rounded-xl border border-slate-200 px-2.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <span>DBV</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          )}
        </div>
      </div>
    </article>
  );
}

import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  CalendarDays,
  ChevronDown,
  ClipboardList,
  ExternalLink,
  ListChecks,
  Star,
  TableProperties,
  Users,
} from 'lucide-react';
import { getTeamColor, type TeamColorMode } from '../../config/teamColors';
import { useLeagueData } from '../../context/LeagueDataContext';
import { formatPlayerName } from '../../domain/privacy';
import { formatGermanShortDate, formatGermanTime } from '../../domain/timezone';
import type {
  PlayerNameMode,
  Team,
  TeamRecord,
  Tie,
} from '../../types/domain';

interface TeamBannerRowProps {
  team: Team;
  record: TeamRecord;
  playerNameMode: PlayerNameMode;
  rank?: number | null;
  nextTie?: Tie;
  lastTie?: Tie;
  expanded: boolean;
  isMyTeam?: boolean;
  colorMode?: TeamColorMode;
  onToggle: () => void;
  onOpenTab: (
    tab: 'tabelle' | 'bilanzen' | 'meldeliste' | 'planer' | 'spielplan',
    teamId: string,
  ) => void;
}

function rankBadgeTone(rank: number): string {
  if (rank === 1) {
    return 'bg-amber-100 text-amber-900 ring-1 ring-amber-300/80 dark:bg-amber-950/70 dark:text-amber-200 dark:ring-amber-700/70';
  }
  if (rank === 2) {
    return 'bg-slate-200 text-slate-800 ring-1 ring-slate-300 dark:bg-slate-700 dark:text-slate-100 dark:ring-slate-600';
  }
  if (rank === 3) {
    return 'bg-orange-100 text-orange-900 ring-1 ring-orange-300/80 dark:bg-orange-950/60 dark:text-orange-200 dark:ring-orange-800/70';
  }
  return 'bg-slate-100 text-slate-700 ring-1 ring-slate-200/80 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700';
}

export function TeamBannerRow({
  team,
  record,
  playerNameMode,
  rank,
  nextTie,
  lastTie,
  expanded,
  isMyTeam = false,
  colorMode = 'team',
  onToggle,
  onOpenTab,
}: TeamBannerRowProps) {
  const { withSeasonParam } = useLeagueData();
  const teamColor = getTeamColor(team, undefined, undefined, colorMode);
  const isMini = team.scoringFormat === 'nrw-6-21';
  const men = team.roster.filter((p) => p.gender === 'm');
  const women = team.roster.filter((p) => p.gender === 'w');

  const subtitleTie = nextTie;
  const isYouth = team.category === 'jugend';
  const badgeTop = team.badgeCode || String(team.number);

  return (
    <article
      style={{
        borderLeftWidth: '4px',
        borderLeftColor: teamColor.accentHex,
      }}
      className={`overflow-hidden rounded-xl border bg-white transition-colors hover:border-slate-300 dark:bg-[#111827] dark:hover:border-slate-700 ${
        isMyTeam
          ? 'border-amber-300 ring-2 ring-amber-400/75 dark:border-amber-600/80 dark:ring-amber-500/60'
          : 'border-slate-200 dark:border-slate-800'
      }`}
    >
      {/* Compact ~62px flat expandable banner header */}
      <button
        type="button"
        aria-expanded={expanded}
        onClick={onToggle}
        className="touch-manipulation flex min-h-[62px] w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-slate-50/70 sm:gap-3.5 sm:px-4 dark:hover:bg-slate-800/40"
      >
        {/* Solid team-colored badge: `1..7` for Senioren, stacked `J1 / U19` for Jugend */}
        <span
          className="inline-flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-xl text-white shadow-2xs sm:h-11 sm:w-11"
          style={{ backgroundColor: teamColor.accentHex }}
          aria-hidden="true"
        >
          <span
            className={
              isYouth
                ? 'text-[13px] font-black leading-none tracking-tight'
                : 'tabular-nums text-base font-black leading-none'
            }
          >
            {badgeTop}
          </span>
          {isYouth && team.ageGroup && (
            <span className="mt-0.5 text-[8.5px] font-bold leading-none opacity-90">
              {team.ageGroup}
            </span>
          )}
        </span>

        {/* Center metadata: Team name + division + next fixture OR season record */}
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <h3 className="truncate text-sm font-black tracking-tight text-slate-950 sm:text-[15px] dark:text-white">
              {team.name}
            </h3>
            {isMyTeam && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-900 ring-1 ring-amber-300/80 dark:bg-amber-950/70 dark:text-amber-200 dark:ring-amber-700/70">
                <Star
                  className="h-2.5 w-2.5 fill-amber-500 text-amber-500"
                  aria-hidden="true"
                />
                <span>Mein Team</span>
              </span>
            )}
            {(subtitleTie || record.played > 0) && (
              <span className="hidden truncate text-[11px] font-medium text-slate-500 sm:inline dark:text-slate-400">
                {team.division}
              </span>
            )}
            {isMini && (
              <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-slate-600 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700">
                6er Mini
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-600 dark:text-slate-400">
            {subtitleTie ? (
              <>
                <span className="truncate font-semibold text-slate-700 dark:text-slate-200">
                  {subtitleTie.isHome ? 'gegen' : 'bei'}{' '}
                  {subtitleTie.opponentName}
                </span>
                <span className="tabular-nums shrink-0 text-slate-500 dark:text-slate-400">
                  {formatGermanShortDate(subtitleTie.scheduledAt)} ·{' '}
                  {formatGermanTime(subtitleTie.scheduledAt)}
                </span>
                <span
                  className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider ${
                    subtitleTie.isHome
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
                  }`}
                >
                  {subtitleTie.isHome ? 'Heim' : 'Auswärts'}
                </span>
              </>
            ) : record.played > 0 ? (
              <span className="tabular-nums truncate font-medium">
                {team.division} · {record.played} Sp. · {record.wins}-
                {record.draws}-{record.losses} · {record.matchesFor}:
                {record.matchesAgainst} Spiele
              </span>
            ) : (
              <span className="truncate font-medium">
                {team.division}
                {team.number <= 2 && team.category === 'senioren'
                  ? ' · Details & Spielplan auf DBV'
                  : ''}
              </span>
            )}
          </div>
        </div>

        {/* Right: Rank pill + Points + Expand chevron */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {rank && (
            <span
              className={`tabular-nums inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-extrabold ${rankBadgeTone(rank)}`}
            >
              Pl. {rank}
            </span>
          )}
          {record.played > 0 && (
            <span className="tabular-nums hidden rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-extrabold text-slate-800 sm:inline dark:bg-slate-800 dark:text-slate-100">
              {record.leaguePointsFor}:{record.leaguePointsAgainst}
            </span>
          )}
          <ChevronDown
            className={`h-4 w-4 text-slate-400 transition-transform duration-200 ${
              expanded ? 'rotate-180 text-slate-900 dark:text-white' : ''
            }`}
            aria-hidden="true"
          />
        </div>
      </button>

      {/* Expandable Inline Details Panel */}
      {expanded && (
        <div className="space-y-3 border-t border-slate-100 bg-slate-50/70 px-3.5 py-3.5 sm:px-4 dark:border-slate-800 dark:bg-slate-900/50">
          {/* Metrics Strip */}
          <div className="grid grid-cols-4 divide-x divide-slate-200 rounded-xl border border-slate-200/80 bg-white py-2.5 text-center dark:divide-slate-800 dark:border-slate-800 dark:bg-[#111827]">
            <div>
              <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                S-U-N
              </div>
              <div className="tabular-nums mt-0.5 text-xs font-black text-slate-950 sm:text-sm dark:text-white">
                {record.wins}-{record.draws}-{record.losses}
              </div>
            </div>
            <div>
              <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                Punkte
              </div>
              <div className="tabular-nums mt-0.5 text-xs font-black text-slate-950 sm:text-sm dark:text-white">
                {record.leaguePointsFor}:{record.leaguePointsAgainst}
              </div>
            </div>
            <div>
              <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                Spiele
              </div>
              <div className="tabular-nums mt-0.5 text-xs font-black text-slate-950 sm:text-sm dark:text-white">
                {record.matchesFor}:{record.matchesAgainst}
              </div>
            </div>
            <div>
              <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                Sätze
              </div>
              <div className="tabular-nums mt-0.5 text-xs font-black text-slate-950 sm:text-sm dark:text-white">
                {record.setsFor}:{record.setsAgainst}
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onOpenTab('tabelle', team.id)}
              className="press-scale touch-manipulation inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-slate-950 px-3 text-xs font-bold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
            >
              <TableProperties className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Tabelle</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenTab('bilanzen', team.id)}
              className="press-scale touch-manipulation inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Bilanzen</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenTab('meldeliste', team.id)}
              className="press-scale touch-manipulation inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Meldeliste</span>
            </button>
            {!isMini && (
              <button
                type="button"
                onClick={() => onOpenTab('planer', team.id)}
                className="press-scale touch-manipulation inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Planer</span>
              </button>
            )}
            <Link
              to={withSeasonParam(`/spielplan?cat=${team.category}&team=${team.id}`)}
              className="press-scale touch-manipulation inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Spielplan</span>
            </Link>
            {team.externalUrl && (
              <a
                href={team.externalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="press-scale touch-manipulation inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              >
                <span>DBV</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            )}
          </div>

          {/* Direct Next / Last Match Link */}
          {(nextTie || lastTie) && (
            <div className="flex flex-wrap gap-2 text-xs">
              {nextTie && (
                <Link
                  to={withSeasonParam(`/match/${nextTie.id}`)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-slate-700 hover:border-slate-300 hover:text-bvm-crimson dark:border-slate-800 dark:bg-[#111827] dark:text-slate-200"
                >
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                    Nächstes
                  </span>
                  <span className="truncate">
                    {nextTie.isHome ? 'vs.' : 'bei'} {nextTie.opponentName}
                  </span>
                  <ArrowRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                </Link>
              )}
              {lastTie && (
                <Link
                  to={withSeasonParam(`/match/${lastTie.id}`)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-slate-700 hover:border-slate-300 hover:text-bvm-crimson dark:border-slate-800 dark:bg-[#111827] dark:text-slate-200"
                >
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                    Letztes
                  </span>
                  <span className="truncate">
                    {lastTie.isHome ? 'vs.' : 'bei'} {lastTie.opponentName}
                  </span>
                  <ArrowRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                </Link>
              )}
            </div>
          )}

          {/* Compact Roster Preview */}
          {team.roster.length > 0 && (
            <div className="rounded-xl border border-slate-200/80 bg-white px-3 py-2.5 dark:border-slate-800 dark:bg-[#111827]">
              <div className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <Users className="h-3 w-3" aria-hidden="true" />
                <span>
                  Kader ({team.roster.length} Spieler · {team.division}
                  {team.staffelCode ? ` · ${team.staffelCode}` : ''})
                </span>
              </div>
              <div className="grid gap-2.5 text-xs sm:grid-cols-2">
                <div>
                  <div className="mb-1 text-[9.5px] font-bold uppercase tracking-wider text-slate-400">
                    {isYouth ? 'Jungen' : 'Herren'} ({men.length})
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {men.slice(0, 12).map((p) => (
                      <span
                        key={p.id}
                        className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      >
                        {formatPlayerName(
                          `${p.firstName} ${p.lastName}`,
                          playerNameMode,
                        )}
                      </span>
                    ))}
                    {men.length > 12 && (
                      <span className="px-1 py-0.5 text-[11px] font-bold text-slate-400">
                        +{men.length - 12}
                      </span>
                    )}
                  </div>
                </div>
                <div>
                  <div className="mb-1 text-[9.5px] font-bold uppercase tracking-wider text-slate-400">
                    {isYouth ? 'Mädchen' : 'Damen'} ({women.length})
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {women.slice(0, 12).map((p) => (
                      <span
                        key={p.id}
                        className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      >
                        {formatPlayerName(
                          `${p.firstName} ${p.lastName}`,
                          playerNameMode,
                        )}
                      </span>
                    ))}
                    {women.length > 12 && (
                      <span className="px-1 py-0.5 text-[11px] font-bold text-slate-400">
                        +{women.length - 12}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </article>
  );
}

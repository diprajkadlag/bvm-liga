import { Fragment, useState } from 'react';
import { ChevronDown, ChevronUp, ExternalLink } from 'lucide-react';
import { formatLeaguePoints } from '../../domain/aggregation';
import type { Team, TeamStandings } from '../../types/domain';
import { TeamClubCrest } from '../brand/TeamClubCrest';

interface StandingsTableProps {
  standings?: TeamStandings;
  team?: Team;
}

function RankBadge({ rank }: { rank: number }) {
  const medalCls =
    rank === 1
      ? 'ring-2 ring-amber-400 bg-amber-50 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200'
      : rank === 2
        ? 'ring-2 ring-slate-300 bg-slate-50 text-slate-800 dark:ring-slate-500 dark:bg-slate-800 dark:text-slate-100'
        : rank === 3
          ? 'ring-2 ring-orange-400/80 bg-orange-50 text-orange-900 dark:bg-orange-950/60 dark:text-orange-200'
          : 'text-slate-700 dark:text-slate-300';
  return (
    <span
      className={`tabular-nums inline-flex h-6 w-6 items-center justify-center rounded-full text-2xs font-black ${medalCls}`}
    >
      {rank}
    </span>
  );
}

export function StandingsTable({ standings, team }: StandingsTableProps) {
  const [expandedRow, setExpandedRow] = useState<string | null>(null);
  const toggleRow = (teamName: string) =>
    setExpandedRow((prev) => (prev === teamName ? null : teamName));

  if (!standings || standings.rows.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-700 dark:bg-[#111827]">
        <h3 className="text-sm font-black text-slate-900 dark:text-white">
          {team?.name ?? 'Mannschaft'} · {team?.division ?? 'Tabelle'}
        </h3>
        <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
          Daten nicht verfügbar: Für diese Spielklasse liegt hier keine Tabelle
          vor.
        </p>
        {(standings?.sourceUrl || team?.externalUrl) && (
          <a
            href={standings?.sourceUrl || team?.externalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="press-scale mt-4 inline-flex items-center gap-1.5 rounded-xl bg-slate-950 px-4 py-2 text-xs font-bold text-white dark:bg-white dark:text-slate-950"
          >
            <span>Offizielle DBV-Seite</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        )}
      </div>
    );
  }

  // The official order: turnier.de also ranks teams with equal or without results
  const { rows } = standings;
  const hasZones = rows.some((r) => r.zone !== 'none');
  const isBundesliga = team?.scoringFormat === 'bl-7-11';

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-[#111827]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3 sm:px-5 dark:border-slate-800 dark:bg-slate-900/70">
        <div>
          <h3 className="text-sm font-black tracking-tight text-slate-950 dark:text-white">
            Tabelle · {standings.division}
          </h3>
          <p className="text-2xs font-medium text-slate-500 dark:text-slate-400">
            Saison {standings.season}
            {standings.staffelCode ? ` · ${standings.staffelCode}` : ''}
          </p>
        </div>

        {standings.sourceUrl && (
          <a
            href={standings.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-2xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
          >
            <span>Quelle DBV</span>
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
        )}
      </div>

      {/* Desktop Full 8-Column BLV-NRW Table */}
      <div className="hidden md:block">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70 text-3xs font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-400">
              <th className="py-2.5 pl-4 pr-2 text-center w-12">Pl.</th>
              <th className="px-2 py-2.5">Mannschaft</th>
              <th className="px-2 py-2.5 text-center">Sp.</th>
              <th className="px-2 py-2.5 text-center">S–U–N</th>
              <th className="px-2 py-2.5 text-center">Pkt.</th>
              <th className="px-2 py-2.5 text-center">Spiele</th>
              <th className="px-2 py-2.5 text-center">Sätze</th>
              <th className="py-2.5 pl-2 pr-4 text-right">Bälle</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map((row) => {
              const zoneCls =
                row.zone === 'promotion'
                  ? 'border-l-4 border-l-emerald-500'
                  : row.zone === 'relegation'
                    ? 'border-l-4 border-l-rose-500'
                    : 'border-l-4 border-l-transparent';
              return (
                <tr
                  key={row.teamName}
                  className={`${zoneCls} transition-colors ${
                    row.isBvm
                      ? 'bg-red-50/80 font-bold text-slate-950 dark:bg-red-950/35 dark:text-white'
                      : 'text-slate-700 hover:bg-slate-50/70 dark:text-slate-300 dark:hover:bg-slate-800/30'
                  }`}
                >
                  <td className="tabular-nums py-3 pl-3 pr-2 text-center font-black">
                    <RankBadge rank={row.rank} />
                  </td>
                  <td className="px-2 py-3">
                    <div className="flex items-center gap-2">
                      <TeamClubCrest teamName={row.teamName} size="xs" />
                      <span
                        className={
                          row.isBvm
                            ? 'text-bvm-crimson dark:text-bvm-crimson-accent'
                            : ''
                        }
                      >
                        {row.teamName}
                      </span>
                    </div>
                  </td>
                  <td className="tabular-nums px-2 py-3 text-center">
                    {row.played}
                  </td>
                  <td className="tabular-nums px-2 py-3 text-center">
                    {row.wins}–{row.draws}–{row.losses}
                  </td>
                  <td className="tabular-nums px-2 py-3 text-center font-black text-slate-950 dark:text-white">
                    {formatLeaguePoints(row)}
                  </td>
                  <td className="tabular-nums px-2 py-3 text-center">
                    {row.matchesFor}:{row.matchesAgainst}
                  </td>
                  <td className="tabular-nums px-2 py-3 text-center text-slate-500 dark:text-slate-400">
                    {row.setsFor}:{row.setsAgainst}
                  </td>
                  <td className="tabular-nums py-3 pl-2 pr-4 text-right text-slate-500 dark:text-slate-400">
                    {row.pointsFor}:{row.pointsAgainst}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Compact 375px-Safe Table (tap row to expand S-U-N, Sätze, Bälle) */}
      <div className="md:hidden">
        <table className="w-full table-fixed text-left text-2xs">
          <thead>
            <tr className="border-b border-slate-200 whitespace-nowrap bg-slate-50/70 text-3xs font-bold uppercase max-[309px]:tracking-tight min-[360px]:tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-400">
              <th className="w-9 py-2 pl-1.5 pr-1 text-center max-[309px]:w-8">Pl.</th>
              <th className="px-1 py-2">Mannschaft</th>
              <th className="w-8 px-1 py-2 text-center max-[309px]:w-7">Sp.</th>
              <th className="w-12 px-1 py-2 text-center max-[309px]:w-10">Pkt.</th>
              <th className="w-16 py-2 pl-0.5 pr-2 text-right max-[359px]:w-14">Spiele</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map((row) => {
              const isOpen = expandedRow === row.teamName;
              const zoneCls =
                row.zone === 'promotion'
                  ? 'border-l-4 border-l-emerald-500'
                  : row.zone === 'relegation'
                    ? 'border-l-4 border-l-rose-500'
                    : 'border-l-4 border-l-transparent';

              return (
                <Fragment key={row.teamName}>
                  <tr
                    onClick={() => toggleRow(row.teamName)}
                    className={`cursor-pointer ${zoneCls} ${
                      row.isBvm
                        ? 'bg-red-50/85 font-bold text-slate-950 dark:bg-red-950/35 dark:text-white'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <td className="tabular-nums py-2.5 pl-1.5 pr-1 text-center font-black">
                      {row.rank}.
                    </td>
                    <td className="px-1 py-2.5">
                      <div className="flex items-center justify-between gap-1">
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span className="inline-flex shrink-0 max-[309px]:hidden">
                            <TeamClubCrest teamName={row.teamName} size="xs" />
                          </span>
                          <span
                            className={`min-w-0 hyphens-auto break-words leading-tight [hyphenate-limit-chars:9] ${
                              row.isBvm
                                ? 'text-bvm-crimson dark:text-bvm-crimson-accent'
                                : ''
                            }`}
                          >
                            {row.teamName}
                          </span>
                        </span>
                        {/* Real button, so keyboard and screen reader users can open the row */}
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          aria-label={`Details zu ${row.teamName}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleRow(row.teamName);
                          }}
                          className="shrink-0 rounded"
                        >
                          {isOpen ? (
                            <ChevronUp
                              className="h-3 w-3 text-slate-400"
                              aria-hidden="true"
                            />
                          ) : (
                            <ChevronDown
                              className="h-3 w-3 text-slate-400"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      </div>
                    </td>
                    <td className="tabular-nums px-1 py-2.5 text-center">
                      {row.played}
                    </td>
                    <td className="tabular-nums px-1 py-2.5 text-center font-black text-slate-950 dark:text-white">
                      {formatLeaguePoints(row)}
                    </td>
                    <td className="tabular-nums py-2.5 pl-1 pr-2 text-right">
                      {row.matchesFor}:{row.matchesAgainst}
                    </td>
                  </tr>
                  {isOpen && (
                    <tr className="bg-slate-50/90 dark:bg-slate-900/60">
                      <td colSpan={5} className="px-3 py-2">
                        <div className="grid grid-cols-3 gap-2 text-center text-3xs">
                          <div>
                            <div className="font-bold uppercase tracking-wider text-slate-400">
                              S–U–N
                            </div>
                            <div className="tabular-nums mt-0.5 font-bold text-slate-900 dark:text-white">
                              {row.wins}–{row.draws}–{row.losses}
                            </div>
                          </div>
                          <div>
                            <div className="font-bold uppercase tracking-wider text-slate-400">
                              Sätze
                            </div>
                            <div className="tabular-nums mt-0.5 font-bold text-slate-900 dark:text-white">
                              {row.setsFor}:{row.setsAgainst}
                            </div>
                          </div>
                          <div>
                            <div className="font-bold uppercase tracking-wider text-slate-400">
                              Bälle
                            </div>
                            <div className="tabular-nums mt-0.5 font-bold text-slate-900 dark:text-white">
                              {row.pointsFor}:{row.pointsAgainst}
                            </div>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Promotion / Relegation Legend */}
      {hasZones && (
        <div className="flex flex-wrap items-center gap-4 border-t border-slate-100 bg-slate-50/60 px-4 py-2.5 text-2xs font-medium text-slate-600 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" aria-hidden="true" />
            <span>Aufstieg</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-rose-500" aria-hidden="true" />
            <span>Abstieg</span>
          </span>
          <span className="ml-auto hidden text-3xs text-slate-400 sm:inline">
            {isBundesliga
              ? 'Stand: offizielle Wertung der Bundesliga'
              : 'Stand: offizielle BLV-NRW Wertung'}
          </span>
        </div>
      )}
    </div>
  );
}

import { useMemo, useState } from 'react';
import { Calculator, Eye, EyeOff, Users } from 'lucide-react';
import { formatPlayerName } from '../../domain/privacy';
import type {
  PlayerNameMode,
  RankedRosterEntry,
  Team,
  TeamRoster,
  Tie,
} from '../../types/domain';
import { buildPlayerRecordMap } from '../../utils/playerStats';

interface RosterPanelProps {
  roster?: TeamRoster;
  team?: Team;
  ties: Tie[];
  playerNameMode: PlayerNameMode;
  onOpenStats: () => void;
  onOpenPlanner?: () => void;
}

export function RosterPanel({
  roster,
  team,
  ties,
  playerNameMode,
  onOpenStats,
  onOpenPlanner,
}: RosterPanelProps) {
  const [activeOnly, setActiveOnly] = useState(true);

  const recordMap = useMemo(
    () => buildPlayerRecordMap(ties, team?.id ?? 'all'),
    [ties, team?.id],
  );

  // Without any match of the team, "0–0" would be a wrong result
  const hasMatches = ties.some((t) => t.teamId === team?.id);

  const allMen = roster?.men ?? [];
  const allWomen = roster?.women ?? [];
  const otherMen = roster?.fromOtherTeams?.men ?? [];
  const otherWomen = roster?.fromOtherTeams?.women ?? [];
  const inactiveCount = [
    ...allMen,
    ...allWomen,
    ...otherMen,
    ...otherWomen,
  ].filter((p) => !p.aktiv).length;

  const isYouth = team?.category === 'jugend';
  const menTitle = isYouth ? 'Jungen' : 'Herren';
  const womenTitle = isYouth ? 'Mädchen' : 'Damen';

  if (allMen.length === 0 && allWomen.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white py-12 text-center dark:border-slate-700 dark:bg-[#111827]">
        <Users
          className="h-7 w-7 text-slate-300 dark:text-slate-600"
          aria-hidden="true"
        />
        <p className="mt-2 text-sm font-semibold text-slate-700 dark:text-slate-300">
          Meldeliste nicht verfügbar
        </p>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          {team?.name ?? 'Dieses Team'} führt die Meldeliste extern (z. B.
          Bundesliga-Portal).
        </p>
      </div>
    );
  }

  const renderGroup = (
    title: string,
    list: RankedRosterEntry[],
    isOwnTeam = true,
  ) => {
    const entries = activeOnly ? list.filter((p) => p.aktiv) : list;
    const Heading = isOwnTeam ? 'h3' : 'h4';
    return (
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3 sm:px-5 dark:border-slate-800 dark:bg-slate-900/70">
          <Heading className="text-sm font-black tracking-tight text-slate-950 dark:text-white">
            {title}
          </Heading>
          <span className="tabular-nums rounded-full bg-white px-2.5 py-0.5 text-2xs font-bold text-slate-600 ring-1 ring-slate-200/80 dark:bg-slate-950 dark:text-slate-300 dark:ring-slate-800">
            {entries.length === list.length
              ? entries.length
              : `${entries.length} / ${list.length}`}
          </span>
        </div>

        {entries.length === 0 ? (
          <div className="px-4 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
            Keine aktiven Einträge in dieser Liste.
          </div>
        ) : (
          <div
            className="overflow-x-auto"
            role="region"
            aria-label={`Meldeliste ${title}`}
            tabIndex={0}
          >
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/60 text-3xs font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-400">
                  <th className="whitespace-nowrap px-2 py-2.5 max-sm:pl-3.5 max-[389px]:px-1.5 max-[389px]:pl-3 sm:px-4">
                    Rang
                  </th>
                  <th className="px-2 py-2.5 max-[389px]:px-1.5 sm:min-w-[140px] sm:px-3">Name</th>
                  <th className="whitespace-nowrap px-2 py-2.5 max-[389px]:px-1.5 sm:px-3">Aktiv</th>
                  <th className="hidden min-w-[110px] px-3 py-2.5 sm:table-cell">Bemerkungen</th>
                  <th className="whitespace-nowrap px-2 py-2.5 text-right max-sm:pr-3.5 max-[389px]:px-1.5 max-[389px]:pr-3 sm:px-4">
                    Bilanz
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {entries.map((p) => {
                  const fullName = p.name || `${p.firstName} ${p.lastName}`;
                  const rec =
                    recordMap.get(fullName) ??
                    recordMap.get(`${p.firstName} ${p.lastName}`);
                  return (
                    <tr
                      key={p.id}
                      className={`transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40 ${
                        !p.aktiv ? 'opacity-70' : ''
                      }`}
                    >
                      <td className="whitespace-nowrap px-2 py-2.5 max-sm:pl-3.5 max-[389px]:px-1.5 max-[389px]:pl-3 sm:px-4">
                        <div className="flex items-center gap-1.5">
                          <span className="tabular-nums rounded-md bg-slate-950 px-1.5 py-0.5 text-2xs font-black text-white dark:bg-slate-800">
                            {p.rangCode}
                          </span>
                          {isOwnTeam && (
                            <span className="tabular-nums text-3xs font-semibold text-slate-400 max-[389px]:hidden">
                              #{p.teamLocalRank}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="hyphens-auto px-2 py-2.5 font-semibold wrap-anywhere text-slate-900 [hyphenate-limit-chars:10] max-[389px]:px-1.5 sm:px-3 dark:text-slate-100">
                        {formatPlayerName(fullName, playerNameMode)}
                        {p.bemerkungen && (
                          <span className="block text-2xs font-normal text-slate-500 sm:hidden dark:text-slate-400">
                            {p.bemerkungen}
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2.5 max-[389px]:px-1.5 sm:px-3">
                        {p.aktiv ? (
                          <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-3xs font-bold text-emerald-800 ring-1 ring-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-900/70">
                            Aktiv
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-3xs font-bold text-slate-600 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:ring-slate-700">
                            Inaktiv
                          </span>
                        )}
                      </td>
                      <td className="hidden px-3 py-2.5 text-2xs text-slate-500 sm:table-cell dark:text-slate-400">
                        {p.bemerkungen || '—'}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2.5 text-right max-sm:pr-3.5 max-[389px]:px-1.5 max-[389px]:pr-3 sm:px-4">
                        {rec ? (
                          <button
                            type="button"
                            onClick={onOpenStats}
                            title="Zu Spieler-Bilanzen wechseln"
                            className="tabular-nums press-scale touch-manipulation inline-flex rounded-full bg-emerald-50 px-2.5 py-0.5 text-2xs font-bold text-emerald-800 ring-1 ring-emerald-200/80 transition-colors hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-900/70"
                          >
                            {rec.wins}–{rec.losses}
                          </button>
                        ) : (
                          <span className="tabular-nums text-2xs font-medium text-slate-400">
                            {hasMatches ? '0–0' : '—'}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    );
  };

  return (
    <div className="space-y-4">
      {/* Toolbar: Active Filter + Jump to Aufstellungs-Planer */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-xs dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            role="switch"
            aria-checked={activeOnly}
            onClick={() => setActiveOnly((prev) => !prev)}
            className={`press-scale touch-manipulation inline-flex min-h-[36px] items-center gap-2 rounded-full border px-3 text-xs font-bold transition-colors ${
              activeOnly
                ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
                : 'border-slate-300 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            {activeOnly ? (
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>Nur aktive Spieler</span>
            {inactiveCount > 0 && (
              <span className="tabular-nums rounded-full bg-white/80 px-1.5 py-0.5 text-3xs font-extrabold text-slate-700 dark:bg-slate-950/70 dark:text-slate-200">
                {activeOnly
                  ? `+${inactiveCount} inaktiv`
                  : `${inactiveCount} inaktiv`}
              </span>
            )}
          </button>
        </div>

        {onOpenPlanner && (
          <button
            type="button"
            onClick={onOpenPlanner}
            className="press-scale touch-manipulation inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-slate-950 px-3.5 text-xs font-bold text-white transition-colors hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-100"
          >
            <Calculator className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Im Aufstellungs-Planer öffnen</span>
          </button>
        )}
      </div>

      <div className="space-y-4">
        {renderGroup(menTitle, allMen)}
        {renderGroup(womenTitle, allWomen)}
      </div>

      {otherMen.length + otherWomen.length > 0 && (
        <div className="space-y-4 pt-2">
          <div className="px-1">
            <h3 className="text-2xs font-extrabold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
              Spieler aus anderen Mannschaften
            </h3>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              In einem anderen Team gemeldet, aber für dieses Team im Einsatz.
            </p>
          </div>
          {otherMen.length > 0 && renderGroup(menTitle, otherMen, false)}
          {otherWomen.length > 0 && renderGroup(womenTitle, otherWomen, false)}
        </div>
      )}
    </div>
  );
}

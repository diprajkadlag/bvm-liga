import { useMemo, useState } from 'react';
import { Calculator, Eye, EyeOff, Lock, Users } from 'lucide-react';
import {
  canViewSensitiveRosterFields,
  clubConfig as brandConfig,
} from '../../config/clubConfig';
import { useCaptainAuth } from '../../context/CaptainAuthContext';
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
  const { isUnlocked } = useCaptainAuth();
  const [activeOnly, setActiveOnly] = useState(true);

  const showSensitive = canViewSensitiveRosterFields(
    brandConfig.showSensitiveRosterFields,
    isUnlocked,
  );

  const recordMap = useMemo(
    () => buildPlayerRecordMap(ties, team?.id ?? 'all'),
    [ties, team?.id],
  );

  const allMen = useMemo(() => roster?.men ?? [], [roster?.men]);
  const allWomen = useMemo(() => roster?.women ?? [], [roster?.women]);
  const inactiveCount =
    allMen.filter((p) => !p.aktiv).length +
    allWomen.filter((p) => !p.aktiv).length;

  const men = useMemo(
    () => (activeOnly ? allMen.filter((p) => p.aktiv) : allMen),
    [allMen, activeOnly],
  );
  const women = useMemo(
    () => (activeOnly ? allWomen.filter((p) => p.aktiv) : allWomen),
    [allWomen, activeOnly],
  );

  if (allMen.length === 0 && allWomen.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white py-12 text-center dark:border-slate-700 dark:bg-[#111827]">
        <Users
          className="h-7 w-7 text-slate-300 dark:text-slate-600"
          aria-hidden="true"
        />
        <p className="mt-2 text-sm font-semibold text-slate-700 dark:text-slate-300">
          Keine Meldeliste hinterlegt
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
    entries: RankedRosterEntry[],
    totalCount: number,
  ) => (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-[#111827]">
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3 sm:px-5 dark:border-slate-800 dark:bg-slate-900/70">
        <h3 className="text-sm font-black tracking-tight text-slate-950 dark:text-white">
          {title}
        </h3>
        <span className="tabular-nums rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-slate-600 ring-1 ring-slate-200/80 dark:bg-slate-950 dark:text-slate-300 dark:ring-slate-800">
          {entries.length === totalCount
            ? entries.length
            : `${entries.length} / ${totalCount}`}
        </span>
      </div>

      {entries.length === 0 ? (
        <div className="px-4 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
          Keine aktiven Einträge in dieser Liste.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-400">
                <th className="whitespace-nowrap px-3.5 py-2.5 sm:px-4">
                  Rang
                </th>
                <th className="min-w-[140px] px-3 py-2.5">Name</th>
                {showSensitive && (
                  <>
                    <th className="whitespace-nowrap px-3 py-2.5">
                      Spieler-ID
                    </th>
                    <th className="whitespace-nowrap px-3 py-2.5">
                      Geburtsjahr
                    </th>
                  </>
                )}
                <th className="whitespace-nowrap px-3 py-2.5">Aktiv</th>
                <th className="min-w-[110px] px-3 py-2.5">Bemerkungen</th>
                <th className="whitespace-nowrap px-3.5 py-2.5 text-right sm:px-4">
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
                    <td className="whitespace-nowrap px-3.5 py-2.5 sm:px-4">
                      <div className="flex items-center gap-1.5">
                        <span className="tabular-nums rounded-md bg-slate-950 px-1.5 py-0.5 text-[11px] font-black text-white dark:bg-slate-800">
                          {p.rangCode}
                        </span>
                        <span className="tabular-nums text-[10px] font-semibold text-slate-400">
                          #{p.teamLocalRank}
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 font-semibold text-slate-900 dark:text-slate-100">
                      {formatPlayerName(fullName, playerNameMode)}
                    </td>
                    {showSensitive && (
                      <>
                        <td className="tabular-nums whitespace-nowrap px-3 py-2.5 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                          {p.spielerId || '—'}
                        </td>
                        <td className="tabular-nums whitespace-nowrap px-3 py-2.5 text-slate-600 dark:text-slate-300">
                          {p.geburtsjahr ?? '—'}
                        </td>
                      </>
                    )}
                    <td className="whitespace-nowrap px-3 py-2.5">
                      {p.aktiv ? (
                        <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800 ring-1 ring-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-900/70">
                          Aktiv
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:ring-slate-700">
                          Inaktiv
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {p.bemerkungen || '—'}
                    </td>
                    <td className="whitespace-nowrap px-3.5 py-2.5 text-right sm:px-4">
                      {rec ? (
                        <button
                          type="button"
                          onClick={onOpenStats}
                          title="Zu Spieler-Bilanzen wechseln"
                          className="tabular-nums press-scale touch-manipulation inline-flex rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 ring-1 ring-emerald-200/80 transition-colors hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-900/70"
                        >
                          {rec.wins}–{rec.losses}
                        </button>
                      ) : (
                        <span className="tabular-nums text-[11px] font-medium text-slate-400">
                          0–0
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

  return (
    <div className="space-y-4">
      {/* Toolbar: Active Filter + Privacy Hint + Jump to Aufstellungs-Planer */}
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
              <span className="tabular-nums rounded-full bg-white/80 px-1.5 py-0.5 text-[10px] font-extrabold text-slate-700 dark:bg-slate-950/70 dark:text-slate-200">
                {activeOnly
                  ? `+${inactiveCount} inaktiv`
                  : `${inactiveCount} inaktiv`}
              </span>
            )}
          </button>

          {!showSensitive && brandConfig.showSensitiveRosterFields === 'captainOnly' && (
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              <Lock className="h-3 w-3" aria-hidden="true" />
              <span>Spieler-ID &amp; Geburtsjahr nur für Kapitän</span>
            </span>
          )}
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
        {renderGroup('Herren', men, allMen.length)}
        {renderGroup('Damen', women, allWomen.length)}
      </div>
    </div>
  );
}

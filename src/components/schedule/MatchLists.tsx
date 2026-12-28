import { useMemo } from 'react';
import { useAutoAnimate } from '@formkit/auto-animate/react';
import type { TeamColorMode } from '../../config/teamColors';
import { formatGermanMonthYear, getBerlinMonthKey } from '../../domain/timezone';
import type { Team, Tie, Venue } from '../../types/domain';
import { TieListCard } from './TieListCard';
import { TieMatchCard } from './TieMatchCard';
import { SHORT_LIST, useGrowingCount } from './useGrowingCount';

interface MatchListProps {
  ties: Tie[];
  /** Changes with each filter, because then a new list starts */
  listKey: string;
  teamsById: Map<string, Team>;
  venuesById: Map<string, Venue>;
  colorMode: TeamColorMode;
}

type ScheduleRow =
  | { kind: 'month'; key: string; label: string }
  | { kind: 'tie'; key: string; tie: Tie };

type ScheduleMonthGroup = {
  key: string;
  label: string;
  ties: Tie[];
};

/** View "Karten": the matches of each month as cards. */
export function MatchCards({
  ties,
  listKey,
  teamsById,
  venuesById,
  colorMode,
  onFilterTeam,
}: MatchListProps & { onFilterTeam: (teamId: string) => void }) {
  // From 1280 px on, two cards stand side by side
  const count = useGrowingCount(
    ties.length,
    listKey,
    window.innerWidth >= 1280 ? 120 : 240,
  );

  // Grouped months for Karten mode (preserves exact <h2> month order)
  const monthGroups = useMemo<ScheduleMonthGroup[]>(() => {
    const groups: ScheduleMonthGroup[] = [];
    for (const tie of ties.slice(0, count)) {
      const monthKey = getBerlinMonthKey(tie.scheduledAt);
      const last = groups[groups.length - 1];
      if (!last || last.key !== monthKey) {
        groups.push({
          key: monthKey,
          label: formatGermanMonthYear(tie.scheduledAt),
          ties: [tie],
        });
      } else {
        last.ties.push(tie);
      }
    }
    return groups;
  }, [ties, count]);

  return (
    <div className="space-y-6">
      {monthGroups.map((group) => (
        <section key={group.key} className="space-y-3">
          <h2 className="px-1 text-xs font-bold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
            {group.label}
          </h2>
          <div className="grid grid-cols-1 gap-3.5 xl:grid-cols-2">
            {group.ties.map((tie) => (
              <TieMatchCard
                key={tie.id}
                tie={tie}
                team={teamsById.get(tie.teamId)}
                venue={venuesById.get(tie.venueId)}
                colorMode={colorMode}
                onFilterTeam={onFilterTeam}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

/** View "Liste": one row for each match, with the months in between. */
export function MatchRows({
  ties,
  listKey,
  teamsById,
  venuesById,
  colorMode,
}: MatchListProps) {
  const count = useGrowingCount(ties.length, listKey, 110);
  const [listRef] = useAutoAnimate<HTMLDivElement>({
    duration: 200,
    easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
  });

  const rows = useMemo<ScheduleRow[]>(() => {
    const out: ScheduleRow[] = [];
    let lastMonth = '';
    for (const tie of ties.slice(0, count)) {
      const monthKey = getBerlinMonthKey(tie.scheduledAt);
      if (monthKey !== lastMonth) {
        lastMonth = monthKey;
        out.push({
          kind: 'month',
          key: `month-${monthKey}`,
          label: formatGermanMonthYear(tie.scheduledAt),
        });
      }
      out.push({ kind: 'tie', key: tie.id, tie });
    }
    return out;
  }, [ties, count]);

  return (
    // The animation measures each row every 2 seconds, so only a short list has it
    <div
      ref={ties.length <= SHORT_LIST ? listRef : undefined}
      className="space-y-2.5"
    >
      {rows.map((row) =>
        row.kind === 'month' ? (
          <h2
            key={row.key}
            className="px-1 pt-3 text-xs font-bold uppercase tracking-[0.12em] text-slate-500 first:pt-0 dark:text-slate-400"
          >
            {row.label}
          </h2>
        ) : (
          <TieListCard
            key={row.key}
            tie={row.tie}
            team={teamsById.get(row.tie.teamId)}
            venue={venuesById.get(row.tie.venueId)}
            colorMode={colorMode}
          />
        ),
      )}
    </div>
  );
}

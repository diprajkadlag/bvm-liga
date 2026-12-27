import { getBerlinMonthKey } from './timezone';
import type { Tie } from '../types/domain';

export type ScheduleStatusFilter = 'all' | 'upcoming' | 'completed';

function compareAsc(a: Tie, b: Tie): number {
  const diff =
    new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime();
  if (diff !== 0) return diff;
  return a.teamId.localeCompare(b.teamId);
}

function compareDesc(a: Tie, b: Tie): number {
  const diff =
    new Date(b.scheduledAt).getTime() - new Date(a.scheduledAt).getTime();
  if (diff !== 0) return diff;
  return a.teamId.localeCompare(b.teamId);
}

/**
 * Context-aware chronological sorting for the Spielplan view:
 * - `completed` (`Beendet`): newest completed match first (descending).
 * - `upcoming` (`Anstehend`): soonest upcoming match first (ascending: Jan -> Feb -> Mar).
 * - `all` (`Alle`, including `Heim` / `Auswärts` when status is `Alle`):
 *   1. Current month and future months first, ascending (e.g. Dec -> Jan -> Feb -> Mar).
 *   2. Earlier past months afterwards, descending (most recent past month first: Nov -> Sep).
 */
export function sortScheduleTies(
  ties: Tie[],
  status: ScheduleStatusFilter,
  referenceIso: string = new Date().toISOString(),
): Tie[] {
  const copy = [...ties];

  if (status === 'completed') {
    return copy.sort(compareDesc);
  }

  if (status === 'upcoming') {
    return copy.sort(compareAsc);
  }

  const currentMonthKey = getBerlinMonthKey(referenceIso);
  const currentAndFuture: Tie[] = [];
  const earlierPast: Tie[] = [];

  for (const tie of copy) {
    if (getBerlinMonthKey(tie.scheduledAt) >= currentMonthKey) {
      currentAndFuture.push(tie);
    } else {
      earlierPast.push(tie);
    }
  }

  currentAndFuture.sort(compareAsc);
  earlierPast.sort(compareDesc);
  return [...currentAndFuture, ...earlierPast];
}

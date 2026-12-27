import type { Tie } from '../types/domain';

export interface CalendarCell {
  dateKey: string;
  year: number;
  month: number; // 1-12
  dayOfMonth: number;
  inCurrentMonth: boolean;
  isWeekend: boolean;
}

const BERLIN_DATE_FMT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Berlin',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const DE_MONTH_FMT = new Intl.DateTimeFormat('de-DE', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

export function getBerlinDateKey(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso.slice(0, 10);
  return BERLIN_DATE_FMT.format(date);
}

export function getBerlinYearMonth(iso: string): {
  year: number;
  month: number;
} {
  const key = getBerlinDateKey(iso);
  const [y, m] = key.split('-').map(Number);
  return {
    year: Number.isFinite(y) ? y! : new Date().getUTCFullYear(),
    month: Number.isFinite(m) ? m! : new Date().getUTCMonth() + 1,
  };
}

export function groupTiesByBerlinDate(ties: Tie[]): Map<string, Tie[]> {
  const map = new Map<string, Tie[]>();
  for (const tie of ties) {
    const key = getBerlinDateKey(tie.scheduledAt);
    const list = map.get(key);
    if (list) list.push(tie);
    else map.set(key, [tie]);
  }
  for (const list of map.values()) {
    list.sort(
      (a, b) =>
        new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime(),
    );
  }
  return map;
}

export function formatGermanMonthLabel(year: number, month: number): string {
  const dt = new Date(Date.UTC(year, month - 1, 1));
  return DE_MONTH_FMT.format(dt);
}

export function shiftYearMonth(
  year: number,
  month: number,
  deltaMonths: number,
): { year: number; month: number } {
  const dt = new Date(Date.UTC(year, month - 1 + deltaMonths, 1));
  return { year: dt.getUTCFullYear(), month: dt.getUTCMonth() + 1 };
}

/**
 * Builds a Monday-first German calendar grid (always full weeks: 35 or 42 cells).
 */
export function buildMonthGrid(year: number, month: number): CalendarCell[] {
  const firstOfMonth = new Date(Date.UTC(year, month - 1, 1));
  const jsWeekday = firstOfMonth.getUTCDay(); // 0=Sun..6=Sat
  const leadingDays = (jsWeekday + 6) % 7; // 0=Mon..6=Sun

  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const totalCells = leadingDays + daysInMonth > 35 ? 42 : 35;

  const startUtc = new Date(Date.UTC(year, month - 1, 1 - leadingDays));
  const cells: CalendarCell[] = [];

  for (let i = 0; i < totalCells; i++) {
    const d = new Date(startUtc.getTime());
    d.setUTCDate(startUtc.getUTCDate() + i);
    const cy = d.getUTCFullYear();
    const cm = d.getUTCMonth() + 1;
    const cd = d.getUTCDate();
    const dow = d.getUTCDay();
    const dateKey = `${cy}-${String(cm).padStart(2, '0')}-${String(cd).padStart(2, '0')}`;
    cells.push({
      dateKey,
      year: cy,
      month: cm,
      dayOfMonth: cd,
      inCurrentMonth: cy === year && cm === month,
      isWeekend: dow === 0 || dow === 6,
    });
  }

  return cells;
}

/**
 * Picks the most useful initial calendar month:
 * 1. Month of the earliest upcoming tie (`>= now - 1h`)
 * 2. Else month of the latest tie (for archived / completed seasons)
 * 3. Else current Europe/Berlin month
 */
export function pickInitialCalendarMonth(
  ties: Tie[],
  nowIso: string = new Date().toISOString(),
): { year: number; month: number } {
  if (ties.length === 0) {
    return getBerlinYearMonth(nowIso);
  }

  const nowMs = new Date(nowIso).getTime();
  const sortedAsc = [...ties].sort(
    (a, b) =>
      new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime(),
  );

  const nextUpcoming = sortedAsc.find(
    (t) =>
      (t.status === 'scheduled' ||
        t.status === 'live' ||
        t.status === 'postponed') &&
      new Date(t.scheduledAt).getTime() >= nowMs - 3600_000,
  );

  if (nextUpcoming) {
    return getBerlinYearMonth(nextUpcoming.scheduledAt);
  }

  const last = sortedAsc[sortedAsc.length - 1]!;
  return getBerlinYearMonth(last.scheduledAt);
}

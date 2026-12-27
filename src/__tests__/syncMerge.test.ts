import { describe, expect, it } from 'vitest';
// @ts-expect-error ESM Node script without .d.ts declaration
import { mergeSyncedTies } from '../../scripts/sync-schedule.mjs';

describe('Non-destructive GitHub Actions sync merge', () => {
  it('updates schedule metadata and adds new fixtures without losing captain data', () => {
    const existing = [
      {
        id: 't-scheduled',
        season: '2026/27',
        teamId: 'bvm-7',
        category: 'senioren',
        matchday: 5,
        scheduledAt: '2027-01-09T18:00:00+01:00',
        isHome: true,
        homeTeamName: '1. BV Mülheim 7',
        awayTeamName: 'Gladbecker FC 2',
        opponentName: 'Gladbecker FC 2',
        venueId: 'westenergie',
        status: 'scheduled',
        disciplines: [],
        revision: 1,
        updatedAt: '2026-12-15T12:00:00+01:00',
      },
      {
        id: 't-locked',
        season: '2026/27',
        teamId: 'bvm-7',
        category: 'senioren',
        matchday: 4,
        scheduledAt: '2026-12-12T18:00:00+01:00',
        isHome: true,
        homeTeamName: '1. BV Mülheim 7',
        awayTeamName: 'Bottroper BG 3',
        opponentName: 'Bottroper BG 3',
        venueId: 'westenergie',
        status: 'completed',
        lockedByCaptain: true,
        disciplines: [
          {
            code: '1HD',
            homePlayers: ['Lukas Weber', 'Maximilian Richter'],
            awayPlayers: ['Stefan Becker', 'Thomas Braun'],
            sets: [{ home: 21, away: 14 }, { home: 21, away: 16 }],
            outcome: 'completed',
          },
        ],
        revision: 5,
        updatedAt: '2026-12-12T21:00:00+01:00',
      },
    ];

    const incoming = [
      {
        id: 't-scheduled',
        scheduledAt: '2027-01-09T19:00:00+01:00',
        officialHeadlineScore: { home: 5, away: 3 },
      },
      {
        id: 't-locked',
        scheduledAt: '2026-12-12T19:00:00+01:00',
        officialHeadlineScore: { home: 4, away: 4 },
      },
      {
        id: 't-new',
        teamId: 'bvm-7',
        matchday: 9,
        scheduledAt: '2027-03-13T18:00:00+01:00',
        isHome: true,
        opponentName: 'TV Werden 2',
        venueId: 'westenergie',
      },
    ];

    const res = mergeSyncedTies(existing, incoming);
    expect(res.addedCount).toBe(1);
    expect(res.updatedCount).toBe(1);
    expect(res.skippedLockedCount).toBe(1);

    const updatedScheduled = res.ties.find(
      (t: { id: string }) => t.id === 't-scheduled',
    );
    expect(updatedScheduled.scheduledAt).toBe('2027-01-09T19:00:00+01:00');
    expect(updatedScheduled.officialHeadlineScore).toEqual({
      home: 5,
      away: 3,
    });
    expect(updatedScheduled.status).toBe('completed');

    const lockedTie = res.ties.find((t: { id: string }) => t.id === 't-locked');
    expect(lockedTie.disciplines[0].sets[0]).toEqual({ home: 21, away: 14 });
    expect(lockedTie.scheduledAt).toBe('2026-12-12T18:00:00+01:00');
  });
});

import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  loadActiveSeason,
  mergeSyncedTies,
  validateSyncPayload,
  // @ts-expect-error ESM Node script without .d.ts declaration
} from '../../scripts/sync-schedule.mjs';

describe('Non-destructive GitHub Actions sync merge & safety guards', () => {
  it('loads strictly the active season from public/data/seasons.json', () => {
    const { season, dataDir } = loadActiveSeason(
      path.resolve(process.cwd(), 'public/data/seasons.json'),
    );
    expect(season.id).toBe('2026-27');
    expect(season.status).toBe('active');
    expect(dataDir.endsWith(path.join('data', '2026-27'))).toBe(true);
  });

  it('rejects empty or corrupt payloads before overwriting JSON files', () => {
    expect(validateSyncPayload({ venues: [], teams: [], ties: [] }).valid).toBe(
      false,
    );
    expect(
      validateSyncPayload({
        venues: [{ id: 'v1', name: 'Halle', city: 'Mülheim' }],
        teams: [{ id: 't1', name: 'BVM 7', division: 'Kreisliga' }],
        ties: [{ id: '', scheduledAt: 'invalid', homeTeamName: '', awayTeamName: '', status: 'bad' }],
      }).valid,
    ).toBe(false);
    expect(
      validateSyncPayload({
        venues: [{ id: 'v1', name: 'Halle', city: 'Mülheim' }],
        teams: [{ id: 't1', name: 'BVM 7', division: 'Kreisliga' }],
        ties: [
          {
            id: 'tie-1',
            scheduledAt: '2027-01-16T18:00:00+01:00',
            homeTeamName: '1. BV Mülheim 7',
            awayTeamName: 'TV Test',
            status: 'scheduled',
          },
        ],
      }).valid,
    ).toBe(true);
  });

  it('updates schedule metadata and preserves richer player/set data even when unlocked', () => {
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
        id: 't-rich-unlocked',
        season: '2026/27',
        teamId: 'bvm-7',
        category: 'senioren',
        matchday: 6,
        scheduledAt: '2026-12-05T18:00:00+01:00',
        isHome: true,
        homeTeamName: '1. BV Mülheim 7',
        awayTeamName: 'Tbd. Osterfeld 2',
        opponentName: 'Tbd. Osterfeld 2',
        venueId: 'westenergie',
        status: 'completed',
        disciplines: [
          {
            code: '1HD',
            homePlayers: ['Anna Zeidler', 'Mona Steinbeck'],
            awayPlayers: ['P1', 'P2'],
            sets: [{ home: 21, away: 12 }, { home: 21, away: 11 }],
            outcome: 'completed',
          },
        ],
        revision: 2,
        updatedAt: '2026-12-05T21:00:00+01:00',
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
        id: 't-rich-unlocked',
        scheduledAt: '2026-12-05T18:30:00+01:00',
        officialHeadlineScore: { home: 6, away: 2 },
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
    expect(res.updatedCount).toBe(2);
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

    const richTie = res.ties.find(
      (t: { id: string }) => t.id === 't-rich-unlocked',
    );
    expect(richTie.scheduledAt).toBe('2026-12-05T18:30:00+01:00');
    expect(richTie.officialHeadlineScore).toEqual({ home: 6, away: 2 });
    expect(richTie.disciplines[0].homePlayers).toEqual([
      'Anna Zeidler',
      'Mona Steinbeck',
    ]);

    const lockedTie = res.ties.find((t: { id: string }) => t.id === 't-locked');
    expect(lockedTie.disciplines[0].sets[0]).toEqual({ home: 21, away: 14 });
    expect(lockedTie.scheduledAt).toBe('2026-12-12T18:00:00+01:00');
  });
});

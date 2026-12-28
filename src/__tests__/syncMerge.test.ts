import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  loadActiveSeason,
  loadSeasonById,
  mergeSyncedTies,
  validateSyncPayload,
  // @ts-expect-error ESM Node script without .d.ts declaration
} from '../../scripts/sync-schedule.mjs';
import { summarizeTie } from '../domain/aggregation';
import type { Tie } from '../types/domain';
import {
  disciplinesWith,
  emptyDisciplines,
  makeTie,
  PUBLIC_DATA_DIR,
  sets,
} from './helpers/leagueFixtures';

describe('Which season the sync writes', () => {
  let folder: string;
  let seasonsPath: string;
  const writeSeasons = (seasons: unknown) =>
    fs.writeFileSync(seasonsPath, JSON.stringify(seasons), 'utf8');

  beforeEach(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'bvm-liga-seasons-'));
    seasonsPath = path.join(folder, 'seasons.json');
  });
  afterEach(() => {
    fs.rmSync(folder, { recursive: true, force: true });
  });

  it('takes the active season and its folder, at any place in the list', () => {
    writeSeasons([
      { id: '2026-27', status: 'archived' },
      { id: '2027-28', status: 'active' },
    ]);
    expect(loadActiveSeason(seasonsPath)).toEqual({
      season: { id: '2027-28', status: 'active' },
      dataDir: path.join(folder, '2027-28'),
    });
    expect(loadSeasonById('2026-27', seasonsPath).dataDir).toBe(
      path.join(folder, '2026-27'),
    );
  });

  it('stops when the active season is not clear', () => {
    expect(() => loadActiveSeason(seasonsPath)).toThrow(/nicht gefunden/);
    writeSeasons([]);
    expect(() => loadActiveSeason(seasonsPath)).toThrow(/nicht-leeres Array/);
    writeSeasons([{ id: '2026-27', status: 'archived' }]);
    expect(() => loadActiveSeason(seasonsPath)).toThrow(/gefunden: 0/);
    writeSeasons([
      { id: '2026-27', status: 'active' },
      { id: '2027-28', status: 'active' },
    ]);
    expect(() => loadActiveSeason(seasonsPath)).toThrow(/gefunden: 2/);
    writeSeasons([{ id: '../src', status: 'active' }]);
    expect(() => loadActiveSeason(seasonsPath)).toThrow(/Ungültige/);
    expect(() => loadSeasonById('2030-31', seasonsPath)).toThrow(
      /nicht gefunden/,
    );
  });

  it('finds the folder of the real active season', () => {
    const { season, dataDir } = loadActiveSeason(
      path.join(PUBLIC_DATA_DIR, 'seasons.json'),
    );
    expect(season.status).toBe('active');
    expect(fs.existsSync(path.join(dataDir, 'ties.json'))).toBe(true);
  });
});

describe('Non-destructive GitHub Actions sync merge & safety guards', () => {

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

describe('Merge of official data into the known matches', () => {
  const PLAYED = disciplinesWith({
    '1HD': {
      homePlayers: ['Lukas Weber', 'Jan Paul'],
      awayPlayers: ['Paul Gast', 'Tim Gast'],
      sets: sets('21:14', '21:16'),
      outcome: 'completed',
    },
  });

  /** Merges one official entry into one known match and returns the new match. */
  function mergeOne(known: Tie, official: Partial<Tie>): Tie {
    const { ties } = mergeSyncedTies([known], [{ id: known.id, ...official }]);
    expect(ties).toHaveLength(1);
    return ties[0];
  }

  it('removes a walkover when the official data has none any more', () => {
    const known = makeTie({
      status: 'completed',
      tieWalkover: 'home_walkover_win',
      officialHeadlineScore: { home: 8, away: 0 },
    });
    const merged = mergeOne(known, {
      status: 'completed',
      tieWalkover: null,
      disciplines: PLAYED,
    });
    expect(merged.tieWalkover).toBeNull();
    expect(merged.officialHeadlineScore).toBeUndefined();
    expect(summarizeTie(merged)).toMatchObject({ homeMatches: 1, homeSets: 2 });
    expect(merged.revision).toBe(known.revision + 1);
  });

  it('keeps a known walkover when the scorecard could not be read this time', () => {
    const known = makeTie({
      status: 'completed',
      tieWalkover: 'away_walkover_win',
      officialHeadlineScore: { home: 0, away: 8 },
    });
    const merged = mergeOne(known, {
      status: 'completed',
      officialHeadlineScore: { home: 0, away: 8 },
      disciplines: emptyDisciplines(),
    });
    expect(merged.tieWalkover).toBe('away_walkover_win');
  });

  it('cancels a planned match and also a match that has a result', () => {
    expect(mergeOne(makeTie(), { status: 'cancelled' }).status).toBe(
      'cancelled',
    );
    const played = makeTie({ status: 'completed', disciplines: PLAYED });
    const merged = mergeOne(played, {
      status: 'cancelled',
      disciplines: emptyDisciplines(),
    });
    expect(merged.status).toBe('cancelled');
    expect(summarizeTie(merged).bvmOutcome).toBe('pending');
  });

  it('plans a cancelled match again, but never opens a finished one', () => {
    expect(
      mergeOne(makeTie({ status: 'cancelled' }), { status: 'scheduled' })
        .status,
    ).toBe('scheduled');
    const finished = mergeOne(
      makeTie({ status: 'completed', disciplines: PLAYED }),
      { status: 'scheduled', disciplines: emptyDisciplines() },
    );
    expect(finished.status).toBe('completed');
    expect(finished.disciplines).toEqual(PLAYED);
  });

  it('changes nothing in a match that the captain locked', () => {
    const locked = makeTie({ lockedByCaptain: true, disciplines: PLAYED });
    const res = mergeSyncedTies(
      [locked],
      [
        {
          id: locked.id,
          status: 'cancelled',
          tieWalkover: 'home_walkover_win',
          scheduledAt: '2027-03-01T10:00:00+01:00',
        },
      ],
    );
    expect(res.skippedLockedCount).toBe(1);
    expect(res.ties).toEqual([locked]);
  });

  it('gives a match no new revision when nothing changed', () => {
    const known = makeTie({ status: 'completed', disciplines: PLAYED });
    const res = mergeSyncedTies([known], [structuredClone(known)]);
    expect(res.updatedCount).toBe(0);
    expect(res.ties).toEqual([known]);
  });

  it('keeps two matches of one team on the same day apart, sorted by time', () => {
    const early = makeTie({
      id: '2026-27-bvm-7-m1',
      scheduledAt: '2027-01-16T11:00:00+01:00',
    });
    const late = makeTie({
      id: '2026-27-bvm-7-m2',
      scheduledAt: '2027-01-16T17:00:00+01:00',
    });
    const { ties } = mergeSyncedTies(
      [late, early],
      [{ id: early.id, officialHeadlineScore: { home: 5, away: 3 } }],
    );
    expect(ties.map((t: Tie) => [t.id, t.status])).toEqual([
      ['2026-27-bvm-7-m1', 'completed'],
      ['2026-27-bvm-7-m2', 'scheduled'],
    ]);
  });

  it('works with empty lists and skips entries without an ID', () => {
    const nothing = { ties: [], addedCount: 0, updatedCount: 0, skippedLockedCount: 0 };
    expect(mergeSyncedTies([], [])).toEqual(nothing);
    expect(mergeSyncedTies([], [null, {}, { id: ' ' }])).toEqual(nothing);
    const known = makeTie();
    expect(mergeSyncedTies([known], []).ties).toEqual([known]);
  });
});

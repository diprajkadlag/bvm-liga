import { describe, expect, it } from 'vitest';
import {
  keepPreviousWhenEmpty,
  parseDisciplineScoreCell,
  parseGroup,
  parseOfficialScoreCell,
  // @ts-expect-error ESM Node script without .d.ts declaration
} from '../../scripts/sync-schedule.mjs';
import { evaluateDiscipline } from '../domain/scoring';
import type { DisciplineMatch } from '../types/domain';
import { sets } from './helpers/leagueFixtures';

// The cells have the form of dbv.turnier.de (seasons 2025-26 and 2026-27). The
// texts for the other side, such as "Umwertung gegen Heim" or "Aufgabe durch
// Gast", are made from the real ones. The names are invented.

describe('Result cell of the official match list', () => {
  it.each([
    ['5-3', { home: 5, away: 3, withoutPlay: false }],
    ['4-4', { home: 4, away: 4, withoutPlay: false }],
    ['2-4', { home: 2, away: 4, withoutPlay: false }],
    // Changed afterwards by the association ("Umwertung")
    ['{7-1}', { home: 7, away: 1, withoutPlay: false }],
    ['{4-4}', { home: 4, away: 4, withoutPlay: false }],
    // Awarded without play: "o.K." stands next to the losing side
    ['[8-0  o.K.]', { home: 8, away: 0, withoutPlay: true }],
    ['[o.K. 0-8]', { home: 0, away: 8, withoutPlay: true }],
    ['[6-0 o.K.]', { home: 6, away: 0, withoutPlay: true }],
  ])('%s', (cell, expected) => {
    expect(parseOfficialScoreCell(cell)).toEqual(expected);
  });

  it.each(['', '   ', undefined, 'abgesagt', '-', '5-3 5-3', '21-15'])(
    'reads no result from %j',
    (cell) => {
      expect(parseOfficialScoreCell(cell)).toBeNull();
    },
  );
});

describe('Score cell of one discipline in the official scorecard', () => {
  const HOME = ['Lukas Weber', 'Tom Schneider'];
  const AWAY = ['Paul Gast', 'Tim Gast'];
  const NOBODY = ['', ''];

  /** What the app shows and counts for this cell: matches, sets and points. */
  function counted(cell: string, home = HOME, away = AWAY) {
    const parsed = parseDisciplineScoreCell(cell, home, away);
    const ev = evaluateDiscipline({
      code: '1HD',
      homePlayers: home,
      awayPlayers: away,
      ...parsed,
    } as DisciplineMatch);
    return {
      outcome: parsed.outcome,
      matches: ev.matchPoints.join(':'),
      sets: ev.setsWon.join(':'),
      points: ev.points.join(':'),
    };
  }

  it('counts a played match as it was played', () => {
    expect(counted('21-14 19-21 11-21')).toEqual({
      outcome: 'completed',
      matches: '0:1',
      sets: '1:2',
      points: '51:56',
    });
    expect(parseDisciplineScoreCell('27-25 21-13', HOME, AWAY).sets).toEqual(
      sets('27:25', '21:13'),
    );
  });

  it('counts a re-rated match as 42:0 for the other side, also when the punished side had won', () => {
    expect(counted('6-21 12-21 Umwertung gegen Gast')).toEqual({
      outcome: 'home_walkover_win',
      matches: '1:0',
      sets: '2:0',
      points: '42:0',
    });
    expect(counted('21-8 21-8 Umwertung gegen Heim')).toEqual({
      outcome: 'away_walkover_win',
      matches: '0:1',
      sets: '0:2',
      points: '0:42',
    });
    expect(counted('21-8 21-8 Umwertung gegen beide')).toEqual({
      outcome: 'double_walkover',
      matches: '0:0',
      sets: '0:0',
      points: '0:0',
    });
  });

  it('keeps the played sets of a re-rated match in the note', () => {
    expect(
      parseDisciplineScoreCell('21-13 21-10 Umwertung gegen Gast', HOME, AWAY)
        .note,
    ).toBe('Umwertung gegen Gast (gespielt 21:13, 21:10)');
    expect(
      parseDisciplineScoreCell('Umwertung gegen Gast', HOME, AWAY).note,
    ).toBe('Umwertung gegen Gast');
  });

  it('gives the match to the side that has players when the other side has none', () => {
    expect(
      counted(
        '21-0 21-0 Nicht gespielt, Gast hatte keine Spieler',
        HOME,
        NOBODY,
      ).outcome,
    ).toBe('home_walkover_win');
    expect(
      counted(
        '0-21 0-21 Nicht gespielt, Heim hatte keine Spieler',
        NOBODY,
        AWAY,
      ).outcome,
    ).toBe('away_walkover_win');
    expect(
      counted(
        'Spiel wird nicht gewertet (kein Spiel oder keine spielberechtigten Spieler)',
        NOBODY,
        NOBODY,
      ),
    ).toMatchObject({ outcome: 'double_walkover', points: '0:0' });
  });

  it('gives a retired match to the other side', () => {
    expect(counted('0-21 0-21 Aufgabe durch Heim')).toMatchObject({
      outcome: 'home_retired',
      matches: '0:1',
      points: '0:42',
    });
    expect(counted('21-19 21-3 Aufgabe durch Gast')).toMatchObject({
      outcome: 'away_retired',
      matches: '1:0',
    });
  });

  it('does not give a winner to a match without a decision', () => {
    const open = { outcome: 'pending', matches: '0:0' };
    expect(counted('21-14 19-21')).toMatchObject(open);
    // turnier.de shows an empty cell until a club enters the result
    expect(counted('')).toMatchObject(open);
    expect(counted('', NOBODY, NOBODY)).toMatchObject(open);
  });
});

describe('Group of a team (header of the match report)', () => {
  it.each([
    [
      'O19-N1 – O19-N1-KL – (065) Kreisliga Nord 1',
      { groupCode: 'O19-N1-KL', groupNumber: '065' },
    ],
    [
      'U19-GW – U15-GW-OL – (S001) U15 NRW-Oberliga Nord',
      { groupCode: 'U15-GW-OL', groupNumber: 'S001' },
    ],
    ['', {}],
  ])('%s', (label, expected) => {
    expect(parseGroup(label)).toEqual(expected);
  });
});

describe('An empty official page never replaces good data', () => {
  const isEmpty = (entry: { rows: number[] }) => entry.rows.length === 0;

  it('keeps the old table when the new one is empty, and takes a filled one', () => {
    const before = [
      { teamId: 'bvm-6', rows: [1] },
      { teamId: 'bvm-7', rows: [1, 2] },
    ];
    const now = [
      { teamId: 'bvm-6', rows: [3] },
      { teamId: 'bvm-7', rows: [] },
    ];
    expect(keepPreviousWhenEmpty(before, now, isEmpty)).toEqual([
      { teamId: 'bvm-6', rows: [3] },
      { teamId: 'bvm-7', rows: [1, 2] },
    ]);
  });

  it('compares teams by their own ID', () => {
    expect(
      keepPreviousWhenEmpty(
        [{ id: 'bvm-7', rows: [1] }],
        [
          { id: 'bvm-7', rows: [] },
          { id: 'bvm-8', rows: [] },
        ],
        isEmpty,
      ),
    ).toEqual([
      { id: 'bvm-7', rows: [1] },
      { id: 'bvm-8', rows: [] },
    ]);
  });

  it('works in a new season without any old data', () => {
    const now = [{ teamId: 'bvm-7', rows: [] }];
    expect(keepPreviousWhenEmpty([], now, isEmpty)).toEqual(now);
    expect(keepPreviousWhenEmpty(undefined, now, isEmpty)).toEqual(now);
    expect(keepPreviousWhenEmpty([], [], isEmpty)).toEqual([]);
  });
});

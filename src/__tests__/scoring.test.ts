import { describe, expect, it } from 'vitest';
import {
  canIncrementScore,
  evaluateDiscipline,
  findDuplicatePlayers,
  getSetWinner,
  isThirdSetAllowed,
  validateDisciplineSets,
  validateSetScore,
} from '../domain/scoring';
import type { DisciplineMatch } from '../types/domain';

describe('Badminton set scoring rules (21pt, 2-pt lead, 30-pt cap)', () => {
  it('accepts standard 21-point wins (21:0 .. 21:19)', () => {
    expect(getSetWinner({ home: 21, away: 0 })).toBe('home');
    expect(getSetWinner({ home: 21, away: 19 })).toBe('home');
    expect(getSetWinner({ home: 14, away: 21 })).toBe('away');
    expect(getSetWinner({ home: 19, away: 21 })).toBe('away');
  });

  it('accepts overtime deuce wins (22:20 .. 29:27)', () => {
    expect(getSetWinner({ home: 22, away: 20 })).toBe('home');
    expect(getSetWinner({ home: 24, away: 22 })).toBe('home');
    expect(getSetWinner({ home: 27, away: 29 })).toBe('away');
  });

  it('accepts BOTH 30:28 and 30:29 sudden-death cap outcomes', () => {
    expect(getSetWinner({ home: 30, away: 28 })).toBe('home');
    expect(getSetWinner({ home: 30, away: 29 })).toBe('home');
    expect(getSetWinner({ home: 28, away: 30 })).toBe('away');
    expect(getSetWinner({ home: 29, away: 30 })).toBe('away');
  });

  it('rejects unfinished or impossible scores in final mode', () => {
    expect(validateSetScore({ home: 21, away: 20 }, 'final').valid).toBe(false);
    expect(validateSetScore({ home: 20, away: 20 }, 'final').valid).toBe(false);
    expect(validateSetScore({ home: 22, away: 19 }, 'final').valid).toBe(false);
    expect(validateSetScore({ home: 30, away: 27 }, 'final').valid).toBe(false);
    expect(validateSetScore({ home: 31, away: 29 }, 'final').valid).toBe(false);
    expect(validateSetScore({ home: -1, away: 21 }, 'final').valid).toBe(false);
    expect(validateSetScore({ home: 21.5, away: 18 }, 'final').valid).toBe(
      false,
    );
  });

  it('allows valid in-progress scores in live mode', () => {
    expect(validateSetScore({ home: 0, away: 0 }, 'live').valid).toBe(true);
    expect(validateSetScore({ home: 18, away: 16 }, 'live').valid).toBe(true);
    expect(validateSetScore({ home: 21, away: 20 }, 'live').valid).toBe(true);
    expect(validateSetScore({ home: 29, away: 29 }, 'live').valid).toBe(true);
  });

  it('blocks live stepper increments past a finished set', () => {
    expect(canIncrementScore({ home: 20, away: 18 }, 'home')).toBe(true);
    expect(canIncrementScore({ home: 21, away: 18 }, 'home')).toBe(false);
    expect(canIncrementScore({ home: 21, away: 18 }, 'away')).toBe(false);
    expect(canIncrementScore({ home: 29, away: 29 }, 'home')).toBe(true);
    expect(canIncrementScore({ home: 30, away: 29 }, 'away')).toBe(false);
  });

  it('blocks Set 3 after a 2:0 decision', () => {
    expect(
      isThirdSetAllowed([
        { home: 21, away: 15 },
        { home: 21, away: 18 },
      ]),
    ).toBe(false);
    expect(
      isThirdSetAllowed([
        { home: 21, away: 15 },
        { home: 18, away: 21 },
      ]),
    ).toBe(true);

    const validation = validateDisciplineSets(
      [
        { home: 21, away: 15 },
        { home: 21, away: 18 },
        { home: 5, away: 3 },
      ],
      'completed',
    );
    expect(validation.valid).toBe(false);
    expect(validation.errors.some((e) => e.includes('3. Satz'))).toBe(true);
  });
});

describe('Special outcomes (walkover, double walkover, retirement)', () => {
  const base: DisciplineMatch = {
    code: '1HE',
    homePlayers: ['Lukas Weber'],
    awayPlayers: ['Tom Schneider'],
    sets: [],
    outcome: 'pending',
  };

  it('evaluates home_walkover_win as 1:0, 2:0 sets, 42:0 points', () => {
    const ev = evaluateDiscipline({ ...base, outcome: 'home_walkover_win' });
    expect(ev.matchPoints).toEqual([1, 0]);
    expect(ev.setsWon).toEqual([2, 0]);
    expect(ev.points).toEqual([42, 0]);
    expect(ev.isDecided).toBe(true);
  });

  it('evaluates away_walkover_win as 0:1, 0:2 sets, 0:42 points', () => {
    const ev = evaluateDiscipline({ ...base, outcome: 'away_walkover_win' });
    expect(ev.matchPoints).toEqual([0, 1]);
    expect(ev.setsWon).toEqual([0, 2]);
    expect(ev.points).toEqual([0, 42]);
    expect(ev.isDecided).toBe(true);
  });

  it('evaluates double_walkover as 0:0, 0:0 sets, 0:0 points', () => {
    const ev = evaluateDiscipline({ ...base, outcome: 'double_walkover' });
    expect(ev.matchPoints).toEqual([0, 0]);
    expect(ev.setsWon).toEqual([0, 0]);
    expect(ev.points).toEqual([0, 0]);
    expect(ev.isDecided).toBe(true);
    expect(ev.winner).toBeNull();
  });

  it('preserves partial sets and completes winner sets on home_retired', () => {
    const ev = evaluateDiscipline({
      ...base,
      outcome: 'home_retired',
      sets: [
        { home: 21, away: 19 },
        { home: 11, away: 14 },
      ],
    });
    expect(ev.matchPoints).toEqual([0, 1]);
    expect(ev.setsWon).toEqual([1, 2]);
    // Set 1: 21:19, Set 2 completed to 11:21, Set 3 unplayed 0:21 -> 32:61
    expect(ev.points).toEqual([32, 61]);
    expect(ev.displaySets).toEqual(['21:19', '11:14 Aufg.']);
    expect(ev.isDecided).toBe(true);
  });

  it('detects duplicate player names case-insensitively', () => {
    expect(findDuplicatePlayers(['Lukas Weber', 'lukas weber'])).toEqual([
      'lukas weber',
    ]);
    expect(findDuplicatePlayers(['Lukas Weber', 'David Schmidt'])).toEqual([]);
  });
});

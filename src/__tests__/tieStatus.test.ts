import { describe, expect, it } from 'vitest';
import { isAwaitingResult, isCurrentOrAhead } from '../domain/tieStatus';
import type { TieStatus } from '../types/domain';
import { makeTie } from './helpers/leagueFixtures';

const START = '2027-01-16T17:00:00+01:00';
const at = (iso: string) => new Date(iso).getTime();
const startsAt = (scheduledAt: string, status: TieStatus = 'scheduled') =>
  makeTie({ scheduledAt, status });

describe('Match that is running or still to come', () => {
  it('counts a live match for its whole time, also after midnight', () => {
    const live = startsAt(START, 'live');
    expect(isCurrentOrAhead(live, at('2027-01-16T18:00:01+01:00'))).toBe(true);
    expect(isCurrentOrAhead(live, at('2027-01-16T20:30:00+01:00'))).toBe(true);
    expect(isCurrentOrAhead(live, at('2027-01-17T00:30:00+01:00'))).toBe(true);
  });

  it('counts a planned match until one hour after its start', () => {
    const tie = startsAt(START);
    expect(isCurrentOrAhead(tie, at('2026-12-28T12:00:00+01:00'))).toBe(true);
    expect(isCurrentOrAhead(tie, at('2027-01-16T18:00:00+01:00'))).toBe(true);
    expect(isCurrentOrAhead(tie, at('2027-01-16T18:00:01+01:00'))).toBe(false);
  });

  // "Verlegt" comes from the league: the match lost its date and has no new one yet
  it.each(['completed', 'cancelled', 'postponed'] as const)(
    'never counts a %s match, also when its date is ahead',
    (status) => {
      const before = at('2026-12-28T12:00:00+01:00');
      expect(isCurrentOrAhead(startsAt(START, status), before)).toBe(false);
    },
  );
});

describe('Match that is over but has no result ("Offen")', () => {
  it('starts four hours after the start of the match', () => {
    const tie = startsAt(START);
    expect(isAwaitingResult(tie, at('2027-01-16T16:00:00+01:00'))).toBe(false);
    expect(isAwaitingResult(tie, at('2027-01-16T21:00:00+01:00'))).toBe(false);
    expect(isAwaitingResult(tie, at('2027-01-16T21:00:01+01:00'))).toBe(true);
    expect(isAwaitingResult(tie, at('2027-02-20T12:00:00+01:00'))).toBe(true);
  });

  it.each(['live', 'completed', 'postponed', 'cancelled'] as const)(
    'is never true for a %s match',
    (status) => {
      expect(
        isAwaitingResult(startsAt(START, status), at('2027-02-20T12:00:00Z')),
      ).toBe(false);
    },
  );

  it('counts real hours in the night of the change to summer time', () => {
    // 28 March 2027: the clock jumps from 02:00 to 03:00
    const tie = startsAt('2027-03-27T22:30:00+01:00');
    expect(isAwaitingResult(tie, at('2027-03-28T03:29:00+02:00'))).toBe(false);
    expect(isAwaitingResult(tie, at('2027-03-28T03:31:00+02:00'))).toBe(true);
  });

  it('gives a match with a broken date no label by mistake', () => {
    const broken = startsAt('bald');
    expect(isAwaitingResult(broken, at(START))).toBe(false);
    expect(isCurrentOrAhead(broken, at(START))).toBe(false);
  });
});

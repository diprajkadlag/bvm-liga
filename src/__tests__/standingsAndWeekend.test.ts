import { describe, expect, it } from 'vitest';
import { getTeamStandingRank, sortStandingsRows } from '../domain/standings';
import { groupTiesByWeekend } from '../domain/weekendGrouping';
import type { StandingsRow, TeamStandings, Tie, Venue } from '../types/domain';

function makeRow(partial: Partial<StandingsRow> & { teamName: string }): StandingsRow {
  return {
    rank: 1,
    isBvm: false,
    played: 4,
    wins: 2,
    draws: 0,
    losses: 2,
    leaguePointsFor: 4,
    leaguePointsAgainst: 4,
    matchesFor: 16,
    matchesAgainst: 16,
    setsFor: 32,
    setsAgainst: 32,
    pointsFor: 1000,
    pointsAgainst: 1000,
    zone: 'none',
    ...partial,
  };
}

describe('sortStandingsRows & getTeamStandingRank', () => {
  it('breaks ties using BLV-NRW order (points -> match diff -> set diff -> ball diff -> name)', () => {
    const unsorted: StandingsRow[] = [
      makeRow({ teamName: 'Zeta', leaguePointsFor: 6, leaguePointsAgainst: 2, matchesFor: 18, matchesAgainst: 14 }),
      makeRow({ teamName: 'Alpha', leaguePointsFor: 6, leaguePointsAgainst: 2, matchesFor: 18, matchesAgainst: 14 }),
      makeRow({ teamName: 'Top', leaguePointsFor: 8, leaguePointsAgainst: 0 }),
      makeRow({ teamName: 'SetWin', leaguePointsFor: 6, leaguePointsAgainst: 2, matchesFor: 18, matchesAgainst: 14, setsFor: 38, setsAgainst: 30 }),
      makeRow({ teamName: 'BallWin', leaguePointsFor: 6, leaguePointsAgainst: 2, matchesFor: 18, matchesAgainst: 14, setsFor: 38, setsAgainst: 30, pointsFor: 1200, pointsAgainst: 900 }),
      makeRow({ teamName: 'FewerLoss', leaguePointsFor: 6, leaguePointsAgainst: 0 }),
      makeRow({ teamName: 'BigMatch', leaguePointsFor: 6, leaguePointsAgainst: 2, matchesFor: 22, matchesAgainst: 10 }),
    ];

    const sorted = sortStandingsRows(unsorted);
    expect(sorted.map((r) => r.teamName)).toEqual([
      'Top',
      'FewerLoss',
      'BigMatch',
      'BallWin',
      'SetWin',
      'Alpha',
      'Zeta',
    ]);
    expect(sorted.map((r) => r.rank)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('finds BVM rank or returns null for empty standings', () => {
    const tables: TeamStandings[] = [
      {
        teamId: 'bvm-7',
        season: '2026/27',
        division: 'Kreisliga Nord 1',
        updatedAt: '2026-12-27T00:00:00Z',
        rows: [
          makeRow({ rank: 1, teamName: 'Other', isBvm: false }),
          makeRow({ rank: 2, teamName: '1. BV Mülheim 7', isBvm: true }),
        ],
      },
      {
        teamId: 'bvm-1',
        season: '2026/27',
        division: '1. Bundesliga',
        updatedAt: '2026-12-27T00:00:00Z',
        rows: [],
      },
    ];

    expect(getTeamStandingRank(tables, 'bvm-7')).toBe(2);
    expect(getTeamStandingRank(tables, 'bvm-1')).toBeNull();
    expect(getTeamStandingRank(tables, 'bvm-99')).toBeNull();
  });
});

describe('groupTiesByWeekend', () => {
  it('groups Fri/Sat/Sun ties into weekend buckets and detects home-hall clusters', () => {
    const venuesById = new Map<string, Venue>([
      [
        'ludwig-wolker',
        {
          id: 'ludwig-wolker',
          name: 'Sporthalle',
          street: 'Ludwig-Wolker-Str. 35',
          postalCode: '45468',
          city: 'Mülheim an der Ruhr',
        },
      ],
    ]);

    const makeTie = (id: string, teamId: string, scheduledAt: string, isHome: boolean): Tie => ({
      id,
      season: '2026/27',
      teamId,
      category: 'senioren',
      matchday: 1,
      scheduledAt,
      isHome,
      homeTeamName: isHome ? `1. BV Mülheim ${teamId.slice(-1)}` : 'Gegner',
      awayTeamName: isHome ? 'Gegner' : `1. BV Mülheim ${teamId.slice(-1)}`,
      opponentName: 'Gegner',
      venueId: 'ludwig-wolker',
      status: 'scheduled',
      disciplines: [],
      revision: 1,
      updatedAt: scheduledAt,
    });

    const ties: Tie[] = [
      makeTie('t-sun', 'bvm-4', '2027-01-24T11:00:00+01:00', false),
      makeTie('t-sat-2', 'bvm-7', '2027-01-23T18:00:00+01:00', true),
      makeTie('t-sat-1', 'bvm-5', '2027-01-23T16:00:00+01:00', true),
      makeTie('t-mon', 'bvm-3', '2027-01-25T20:00:00+01:00', false),
      makeTie('t-next', 'bvm-6', '2027-02-06T18:00:00+01:00', true),
    ];

    const groups = groupTiesByWeekend(ties, venuesById);
    expect(groups).toHaveLength(2);
    expect(groups[0]?.label).toBe('22.01. – 24.01.2027');
    expect(groups[0]?.ties.map((t) => t.id)).toEqual([
      't-sat-1',
      't-sat-2',
      't-sun',
      't-mon',
    ]);
    expect(groups[0]?.homeHallClusters).toHaveLength(1);
    expect(groups[0]?.homeHallClusters[0]?.ties.map((t) => t.id)).toEqual([
      't-sat-1',
      't-sat-2',
    ]);
    expect(groups[1]?.homeHallClusters).toHaveLength(0);
  });
});

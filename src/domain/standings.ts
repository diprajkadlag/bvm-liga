import type { StandingsRow, TeamStandings } from '../types/domain';

/**
 * Sorts standings rows according to BLV-NRW tiebreakers:
 * 1. League points won (desc)
 * 2. League points conceded (asc)
 * 3. Match difference (desc), then matches won (desc)
 * 4. Set difference (desc), then sets won (desc)
 * 5. Ball/point difference (desc), then points won (desc)
 * 6. Team name (alphabetical, German locale)
 */
export function sortStandingsRows(rows: StandingsRow[]): StandingsRow[] {
  const sorted = [...rows].sort((a, b) => {
    if (b.leaguePointsFor !== a.leaguePointsFor) {
      return b.leaguePointsFor - a.leaguePointsFor;
    }
    if (a.leaguePointsAgainst !== b.leaguePointsAgainst) {
      return a.leaguePointsAgainst - b.leaguePointsAgainst;
    }
    const aMatchDiff = a.matchesFor - a.matchesAgainst;
    const bMatchDiff = b.matchesFor - b.matchesAgainst;
    if (bMatchDiff !== aMatchDiff) return bMatchDiff - aMatchDiff;
    if (b.matchesFor !== a.matchesFor) return b.matchesFor - a.matchesFor;

    const aSetDiff = a.setsFor - a.setsAgainst;
    const bSetDiff = b.setsFor - b.setsAgainst;
    if (bSetDiff !== aSetDiff) return bSetDiff - aSetDiff;
    if (b.setsFor !== a.setsFor) return b.setsFor - a.setsFor;

    const aPtDiff = a.pointsFor - a.pointsAgainst;
    const bPtDiff = b.pointsFor - b.pointsAgainst;
    if (bPtDiff !== aPtDiff) return bPtDiff - aPtDiff;
    if (b.pointsFor !== a.pointsFor) return b.pointsFor - a.pointsFor;

    return a.teamName.localeCompare(b.teamName, 'de');
  });

  return sorted.map((row, idx) => ({
    ...row,
    rank: idx + 1,
  }));
}

export function getTeamStandingRank(
  standings: TeamStandings[],
  teamId: string,
): number | null {
  const table = standings.find((s) => s.teamId === teamId);
  if (!table || table.rows.length === 0) return null;
  const target = table.rows.find((r) => r.isBvm);
  return target ? target.rank : null;
}

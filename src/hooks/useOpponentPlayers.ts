import { useEffect, useState } from 'react';
import { useLeagueData } from '../context/LeagueDataContext';
import { loadOpponentPlayers } from '../services/data/localAdapter';
import type { PlayerChoices } from '../types/domain';

/**
 * The players that a captain can choose for the other team. The file loads only
 * when somebody needs it, so it does not delay the first page.
 */
export function useOpponentPlayers(
  opponentName: string | undefined,
  isNeeded: boolean,
): PlayerChoices | undefined {
  const { seasonId, teams, rostersByTeamId } = useLeagueData();
  const [loaded, setLoaded] = useState<{
    seasonId: string;
    players: Record<string, PlayerChoices>;
  }>();

  // `teams` is a new list after each load of the season data. The players of the
  // other teams then load again, too.
  useEffect(() => {
    if (!isNeeded || teams.length === 0) return;
    let active = true;
    void loadOpponentPlayers(seasonId).then((players) => {
      if (active && players) setLoaded({ seasonId, players });
    });
    return () => {
      active = false;
    };
  }, [seasonId, teams, isNeeded]);

  if (!opponentName) return undefined;
  // Two own teams can play against each other
  const ownTeam = teams.find((t) => t.name === opponentName);
  if (ownTeam) return rostersByTeamId.get(ownTeam.id);
  return loaded?.seasonId === seasonId ? loaded.players[opponentName] : undefined;
}

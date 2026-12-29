import {
  DISCIPLINE_META,
  type DisciplineCode,
  type PlayerChoice,
  type PlayerChoices,
  type Team,
  type TeamRoster,
} from '../types/domain';

/** The official list of an own team. Without it: the short list of the team page. */
export function getOwnPlayerChoices(
  team: Team | undefined,
  rostersByTeamId?: Map<string, TeamRoster>,
): PlayerChoices {
  if (!team) return { men: [], women: [] };
  const official = rostersByTeamId?.get(team.id);
  if (official) return official;
  const ofGender = (gender: 'm' | 'w') =>
    team.roster
      .filter((p) => p.gender === gender)
      .map((p, idx) => ({
        rangCode: `${team.number}-${p.rank ?? idx + 1}`,
        name: `${p.firstName} ${p.lastName}`,
      }));
  return { men: ofGender('m'), women: ofGender('w') };
}

/** The players who can play this game: men first, then women. */
export function playersForGame<T extends PlayerChoice>(
  code: DisciplineCode,
  lists: { men: T[]; women: T[] } | undefined,
): T[] {
  if (!lists) return [];
  const { allowedGenders } = DISCIPLINE_META[code];
  return [
    ...(allowedGenders.includes('m') ? lists.men : []),
    ...(allowedGenders.includes('w') ? lists.women : []),
  ];
}

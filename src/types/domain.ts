export type TeamCategory = 'senioren' | 'jugend';

export type ScoringFormat = 'nrw-8-21';

export type DisciplineCode =
  | '1HD'
  | '2HD'
  | 'DD'
  | '1HE'
  | '2HE'
  | '3HE'
  | 'DE'
  | 'GD';

export const DISCIPLINE_ORDER: readonly DisciplineCode[] = [
  '1HD',
  '2HD',
  'DD',
  '1HE',
  '2HE',
  '3HE',
  'DE',
  'GD',
] as const;

export interface DisciplineMeta {
  code: DisciplineCode;
  shortLabel: string;
  fullLabel: string;
  type: 'doubles' | 'singles';
  playerSlots: 1 | 2;
  allowedGenders: ('m' | 'w')[];
}

export const DISCIPLINE_META: Record<DisciplineCode, DisciplineMeta> = {
  '1HD': {
    code: '1HD',
    shortLabel: '1. HD',
    fullLabel: '1. Herrendoppel',
    type: 'doubles',
    playerSlots: 2,
    allowedGenders: ['m'],
  },
  '2HD': {
    code: '2HD',
    shortLabel: '2. HD',
    fullLabel: '2. Herrendoppel',
    type: 'doubles',
    playerSlots: 2,
    allowedGenders: ['m'],
  },
  DD: {
    code: 'DD',
    shortLabel: 'DD',
    fullLabel: 'Damendoppel',
    type: 'doubles',
    playerSlots: 2,
    allowedGenders: ['w'],
  },
  '1HE': {
    code: '1HE',
    shortLabel: '1. HE',
    fullLabel: '1. Herreneinzel',
    type: 'singles',
    playerSlots: 1,
    allowedGenders: ['m'],
  },
  '2HE': {
    code: '2HE',
    shortLabel: '2. HE',
    fullLabel: '2. Herreneinzel',
    type: 'singles',
    playerSlots: 1,
    allowedGenders: ['m'],
  },
  '3HE': {
    code: '3HE',
    shortLabel: '3. HE',
    fullLabel: '3. Herreneinzel',
    type: 'singles',
    playerSlots: 1,
    allowedGenders: ['m'],
  },
  DE: {
    code: 'DE',
    shortLabel: 'DE',
    fullLabel: 'Dameneinzel',
    type: 'singles',
    playerSlots: 1,
    allowedGenders: ['w'],
  },
  GD: {
    code: 'GD',
    shortLabel: 'GD',
    fullLabel: 'Gemischtes Doppel',
    type: 'doubles',
    playerSlots: 2,
    allowedGenders: ['m', 'w'],
  },
};

export interface Venue {
  id: string;
  name: string;
  street: string;
  postalCode: string;
  city: string;
  courtCount?: number;
  notes?: string;
}

export interface Hall extends Venue {
  clubAffiliation?: string;
  isHomeHall?: boolean;
}

export type StandingsZone = 'promotion' | 'relegation' | 'none';

export interface StandingsRow {
  rank: number;
  teamName: string;
  isBvm: boolean;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  leaguePointsFor: number;
  leaguePointsAgainst: number;
  matchesFor: number;
  matchesAgainst: number;
  setsFor: number;
  setsAgainst: number;
  pointsFor: number;
  pointsAgainst: number;
  zone: StandingsZone;
}

export interface TeamStandings {
  teamId: string;
  season: string;
  division: string;
  staffelCode?: string;
  sourceUrl?: string;
  updatedAt: string;
  rows: StandingsRow[];
}

export interface RankedRosterEntry {
  id: string;
  teamNumber: number;
  vrlRank: number;
  rangCode: string;
  teamLocalRank: number;
  /** Backward-compatible alias for `teamLocalRank`. */
  rank: number;
  gender: 'M' | 'F';
  name: string;
  firstName: string;
  lastName: string;
  spielerId: string;
  geburtsjahr: number | null;
  aktiv: boolean;
  bemerkungen: string;
}

export interface TeamRoster {
  teamId: string;
  season: string;
  men: RankedRosterEntry[];
  women: RankedRosterEntry[];
}

export interface RosterPlayer {
  id: string;
  firstName: string;
  lastName: string;
  gender: 'm' | 'w';
  rank?: number;
}

export interface Team {
  id: string;
  number: number;
  name: string;
  shortName: string;
  category: TeamCategory;
  isFeatured?: boolean;
  season: string;
  division: string;
  staffelCode?: string;
  scoringFormat: ScoringFormat;
  defaultVenueId: string;
  roster: RosterPlayer[];
  externalUrl?: string;
}

export interface SetScore {
  home: number;
  away: number;
}

/**
 * Unambiguous outcome labels prevent Home/Away sign-inversion bugs:
 * - 'home_walkover_win': Away failed to field -> Home awarded 1:0, 2:0 sets, 42:0 pts
 * - 'away_walkover_win': Home failed to field -> Away awarded 0:1, 0:2 sets, 0:42 pts
 * - 'double_walkover':   Neither side fielded -> 0:0 match, 0:0 sets, 0:0 pts
 * - 'home_retired':      Home retired mid-match -> Away wins match (partial sets preserved + official credit)
 * - 'away_retired':      Away retired mid-match -> Home wins match (partial sets preserved + official credit)
 */
export type DisciplineOutcome =
  | 'pending'
  | 'live'
  | 'completed'
  | 'home_walkover_win'
  | 'away_walkover_win'
  | 'double_walkover'
  | 'home_retired'
  | 'away_retired';

export interface DisciplineMatch {
  code: DisciplineCode;
  court?: number;
  homePlayers: string[];
  awayPlayers: string[];
  sets: SetScore[];
  outcome: DisciplineOutcome;
  note?: string;
  updatedAt?: string;
}

export type TieStatus =
  | 'scheduled'
  | 'live'
  | 'completed'
  | 'postponed'
  | 'cancelled';

export interface Tie {
  id: string;
  season: string;
  teamId: string;
  category: TeamCategory;
  matchday: number;
  scheduledAt: string;
  isHome: boolean;
  homeTeamName: string;
  awayTeamName: string;
  opponentName: string;
  venueId: string;
  venueOverride?: Venue;
  status: TieStatus;
  tieWalkover?: 'home_walkover_win' | 'away_walkover_win' | null;
  disciplines: DisciplineMatch[];
  officialHeadlineScore?: { home: number; away: number };
  revision: number;
  updatedAt: string;
  lockedByCaptain?: boolean;
  guestLineupToken?: string | null;
  syncSource?: 'seed' | 'local' | 'firebase' | 'github-sync';
}

export interface GuestLineup {
  tieId: string;
  season: string;
  guestToken: string;
  lineup: Partial<Record<DisciplineCode, string[]>>;
  submittedBy?: string;
  updatedAt: string;
}

export interface TieSummary {
  homeMatches: number;
  awayMatches: number;
  homeSets: number;
  awaySets: number;
  homePoints: number;
  awayPoints: number;
  decidedDisciplines: number;
  liveDisciplines: number;
  winner: 'home' | 'away' | 'draw' | 'pending';
  bvmOutcome: 'win' | 'draw' | 'loss' | 'pending';
  leaguePoints: { home: number; away: number };
  usesHeadlineFallback: boolean;
}

export interface TeamRecord {
  teamId: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  leaguePointsFor: number;
  leaguePointsAgainst: number;
  matchesFor: number;
  matchesAgainst: number;
  setsFor: number;
  setsAgainst: number;
  pointsFor: number;
  pointsAgainst: number;
}

export type PlayerNameMode = 'full' | 'firstNameInitial';

export type SeasonStatus = 'active' | 'archived';

export interface TurnierDeConfig {
  sourceType: 'dbv-turnier' | 'json' | 'csv' | 'turnier';
  tournamentId?: string;
  clubId?: string;
  sourceUrl?: string;
}

export interface SeasonManifestEntry {
  id: string;
  label: string;
  shortLabel: string;
  status: SeasonStatus;
  turnierDeConfig?: TurnierDeConfig;
}

export interface ClubConfig {
  clubName: string;
  clubFullName: string;
  season: string;
  featuredTeamId?: string | null;
  enableYouthCategory: boolean;
  privacy: {
    playerNameMode: PlayerNameMode;
  };
  pinAuth: {
    algorithm: 'sha256';
    salt: string;
    defaultPinHash: string;
    teamPinHashes?: Record<string, string>;
  };
}

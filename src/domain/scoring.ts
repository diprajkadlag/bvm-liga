import {
  BUNDESLIGA_FORMAT,
  DISCIPLINE_META,
  getDisciplineOrderForTie,
  type DisciplineMatch,
  type DisciplineOutcome,
  type ScoringFormat,
  type SetScore,
} from '../types/domain';

export interface SetValidationResult {
  valid: boolean;
  isFinished: boolean;
  winner: 'home' | 'away' | null;
  error?: string;
}

export interface DisciplineValidationResult {
  valid: boolean;
  errors: string[];
  setResults: SetValidationResult[];
  canPlayThirdSet: boolean;
}

export interface OfficialSet extends SetScore {
  /** True when the points were not all played, but awarded (walkover, retirement). */
  credited: boolean;
}

export interface DisciplineEvaluation {
  matchPoints: [number, number];
  setsWon: [number, number];
  points: [number, number];
  isDecided: boolean;
  isLive: boolean;
  winner: 'home' | 'away' | null;
  displaySets: string[];
  /** The sets with the points that count for the table. Their sum equals `points`. */
  officialSets: OfficialSet[];
  officialCompletionNote?: string;
}

interface SetRules {
  setsToWin: number;
  maxSets: number;
  setTo: number;
  /** The set ends here at the latest, also with one point ahead */
  cap: number;
}

const NRW_SET_RULES: SetRules = { setsToWin: 2, maxSets: 3, setTo: 21, cap: 30 };

/** §15 of the Spielordnung of the DBLV: best of 5 sets to 11, 15:14 at the latest */
const BUNDESLIGA_SET_RULES: SetRules = {
  setsToWin: 3,
  maxSets: 5,
  setTo: 11,
  cap: 15,
};

export function getSetRules(format?: ScoringFormat): SetRules {
  return format === BUNDESLIGA_FORMAT ? BUNDESLIGA_SET_RULES : NRW_SET_RULES;
}

function isIntInRange(value: number, min: number, max: number): boolean {
  return Number.isInteger(value) && value >= min && value <= max;
}

/**
 * Returns the winner of a single standard 21-point rally-point badminton set,
 * or null if the set is unfinished or invalid.
 *
 * Official win conditions:
 * - Standard: 21 with opponent <= 19 (e.g. 21:0 .. 21:19)
 * - Deuce / overtime: 22..29 with exact 2-point lead (e.g. 22:20 .. 29:27)
 * - Sudden-death cap: 30:28 OR 30:29 (30:28 occurs after 28:28 -> 29:28 -> 30:28)
 *
 * The Bundesliga plays the same way to 11, with the cap at 15.
 */
export function getSetWinner(
  set: SetScore,
  format?: ScoringFormat,
): 'home' | 'away' | null {
  const { home, away } = set;
  const { setTo, cap } = getSetRules(format);
  if (!isIntInRange(home, 0, cap) || !isIntInRange(away, 0, cap)) {
    return null;
  }
  const hi = Math.max(home, away);
  const lo = Math.min(home, away);

  const isStandardWin = hi === setTo && lo <= setTo - 2;
  const isOvertimeWin = hi > setTo && hi < cap && hi - lo === 2;
  const isCapWin = hi === cap && (lo === cap - 2 || lo === cap - 1);

  if (!isStandardWin && !isOvertimeWin && !isCapWin) {
    return null;
  }
  return home > away ? 'home' : 'away';
}

/**
 * Validates a single set score either in 'live' (in-progress allowed)
 * or 'final' (must have a legal finished winner) mode.
 */
export function validateSetScore(
  set: SetScore,
  mode: 'live' | 'final',
  format?: ScoringFormat,
): SetValidationResult {
  const { home, away } = set;
  const { setTo, cap } = getSetRules(format);

  if (!Number.isInteger(home) || !Number.isInteger(away)) {
    return {
      valid: false,
      isFinished: false,
      winner: null,
      error: 'Nur ganze Zahlen sind erlaubt.',
    };
  }

  if (home < 0 || away < 0) {
    return {
      valid: false,
      isFinished: false,
      winner: null,
      error: 'Punkte dürfen nicht negativ sein.',
    };
  }

  if (home > cap || away > cap) {
    return {
      valid: false,
      isFinished: false,
      winner: null,
      error: `Maximal ${cap} Punkte pro Satz (Sudden Death bei ${cap - 1}:${cap - 1}).`,
    };
  }

  const hi = Math.max(home, away);
  const lo = Math.min(home, away);

  if (hi > setTo && hi < cap && hi - lo > 2) {
    return {
      valid: false,
      isFinished: false,
      winner: null,
      error: `Nach ${setTo - 1}:${setTo - 1} sind höchstens 2 Punkte Vorsprung möglich.`,
    };
  }

  if (hi === cap && (lo < cap - 2 || lo === cap)) {
    return {
      valid: false,
      isFinished: false,
      winner: null,
      error: `Bei ${cap} Punkten hat der Gegner ${cap - 2} oder ${cap - 1} Punkte (${cap}:${cap - 2} oder ${cap}:${cap - 1}).`,
    };
  }

  const winner = getSetWinner(set, format);
  if (winner !== null) {
    return { valid: true, isFinished: true, winner };
  }

  if (mode === 'final') {
    if (hi < setTo) {
      return {
        valid: false,
        isFinished: false,
        winner: null,
        error: `Ein Satz endet frühestens bei ${setTo} Punkten.`,
      };
    }
    return {
      valid: false,
      isFinished: false,
      winner: null,
      error: `Es fehlen 2 Punkte Vorsprung (oder ${cap}:${cap - 1} / ${cap}:${cap - 2}).`,
    };
  }

  return { valid: true, isFinished: false, winner: null };
}

/**
 * Checks whether the live stepper can increment a side's score without
 * exceeding the badminton set-end rules.
 */
export function canIncrementScore(
  set: SetScore,
  side: 'home' | 'away',
): boolean {
  if (getSetWinner(set) !== null) {
    return false;
  }
  const next: SetScore =
    side === 'home'
      ? { home: set.home + 1, away: set.away }
      : { home: set.home, away: set.away + 1 };
  return validateSetScore(next, 'live').valid;
}

/**
 * Checks whether a 3rd set is legally allowed given Sets 1 and 2.
 */
export function isThirdSetAllowed(sets: SetScore[]): boolean {
  if (sets.length < 2) {
    return false;
  }
  const w1 = sets[0] ? getSetWinner(sets[0]) : null;
  const w2 = sets[1] ? getSetWinner(sets[1]) : null;
  if (!w1 || !w2) {
    return false;
  }
  return w1 !== w2;
}

/**
 * Infers whether a discipline's recorded sets already decide the match
 * (best of 3, in the Bundesliga best of 5).
 */
export function getWinnerFromSets(
  sets: SetScore[],
  format?: ScoringFormat,
): 'home' | 'away' | null {
  const { setsToWin, maxSets } = getSetRules(format);
  let homeWins = 0;
  let awayWins = 0;
  for (let i = 0; i < Math.min(sets.length, maxSets); i++) {
    const s = sets[i];
    if (!s) continue;
    const w = getSetWinner(s, format);
    if (w === 'home') homeWins++;
    if (w === 'away') awayWins++;
    if (homeWins === setsToWin) return 'home';
    if (awayWins === setsToWin) return 'away';
  }
  return null;
}

/**
 * Validates all sets of a discipline match according to its outcome.
 */
export function validateDisciplineSets(
  sets: SetScore[],
  outcome: DisciplineOutcome,
  format?: ScoringFormat,
): DisciplineValidationResult {
  const { setsToWin, maxSets } = getSetRules(format);
  const errors: string[] = [];

  if (
    outcome === 'home_walkover_win' ||
    outcome === 'away_walkover_win' ||
    outcome === 'double_walkover'
  ) {
    return {
      valid: true,
      errors: [],
      setResults: [],
      canPlayThirdSet: false,
    };
  }

  if (sets.length > maxSets) {
    errors.push(`Es sind maximal ${maxSets} Sätze erlaubt.`);
  }

  const bounded = sets.slice(0, maxSets);
  const canPlayThirdSet = isThirdSetAllowed(bounded);
  const setResults: SetValidationResult[] = [];
  let homeWins = 0;
  let awayWins = 0;

  for (let i = 0; i < bounded.length; i++) {
    const current = bounded[i]!;
    if (homeWins === setsToWin || awayWins === setsToWin) {
      const hasPoints = current.home > 0 || current.away > 0;
      if (hasPoints) {
        const msg =
          format === BUNDESLIGA_FORMAT
            ? `Ein ${i + 1}. Satz ist nach 3 Gewinnsätzen nicht zulässig.`
            : 'Ein 3. Satz ist nach einer 2:0-Entscheidung nicht zulässig.';
        errors.push(msg);
        setResults.push({
          valid: false,
          isFinished: false,
          winner: null,
          error: msg,
        });
      } else {
        setResults.push({ valid: true, isFinished: false, winner: null });
      }
      continue;
    }

    const isLastSet = i === bounded.length - 1;
    const mode: 'live' | 'final' =
      outcome === 'completed'
        ? 'final'
        : outcome === 'home_retired' || outcome === 'away_retired'
          ? isLastSet
            ? 'live'
            : 'final'
          : isLastSet
            ? 'live'
            : 'final';

    const res = validateSetScore(current, mode, format);
    setResults.push(res);
    if (!res.valid && res.error) {
      errors.push(`Satz ${i + 1}: ${res.error}`);
    }
    if (res.winner === 'home') homeWins++;
    if (res.winner === 'away') awayWins++;
  }

  if (outcome === 'completed') {
    if (bounded.length < setsToWin) {
      errors.push(
        `Für ein beendetes Spiel sind mindestens ${setsToWin} Sätze nötig.`,
      );
    } else if (homeWins !== setsToWin && awayWins !== setsToWin) {
      errors.push(
        `Ein beendetes Spiel benötigt genau ${setsToWin} Gewinnsätze.`,
      );
    }
  } else if (
    // The other side can have all its sets: turnier.de fills them up after a retirement
    (outcome === 'home_retired' && homeWins >= setsToWin) ||
    (outcome === 'away_retired' && awayWins >= setsToWin)
  ) {
    errors.push(
      `Spiel war bereits nach ${setsToWin} Sätzen entschieden — Aufgabe nicht zulässig.`,
    );
  }

  return {
    valid: errors.length === 0,
    errors,
    setResults,
    canPlayThirdSet,
  };
}

/**
 * Evaluates a single discipline match into match points, sets won, rally points,
 * and human-readable German set strings.
 *
 * For retirements (`home_retired` / `away_retired`):
 * - Actual completed sets are preserved verbatim.
 * - An unfinished set in progress credits the retiring side with their scored points
 *   and completes the winner's score to `Math.min(30, Math.max(21, loser + 2))`.
 * - Any remaining unplayed set required to give the winner 2 sets adds `21:0` (or `0:21`).
 */
export function evaluateDiscipline(
  match: DisciplineMatch,
): DisciplineEvaluation {
  const rules = getSetRules(match.format);
  const { setsToWin, setTo } = rules;

  if (
    match.outcome === 'home_walkover_win' ||
    match.outcome === 'away_walkover_win'
  ) {
    const homeWins = match.outcome === 'home_walkover_win';
    const set = homeWins ? { home: setTo, away: 0 } : { home: 0, away: setTo };
    const total = setsToWin * setTo;
    return {
      matchPoints: homeWins ? [1, 0] : [0, 1],
      setsWon: homeWins ? [setsToWin, 0] : [0, setsToWin],
      points: homeWins ? [total, 0] : [0, total],
      isDecided: true,
      isLive: false,
      winner: homeWins ? 'home' : 'away',
      displaySets: Array.from(
        { length: setsToWin },
        () => `${set.home}:${set.away}`,
      ),
      officialSets: Array.from({ length: setsToWin }, () => ({
        ...set,
        credited: true,
      })),
      officialCompletionNote: homeWins
        ? 'kampflos (Gast nicht angetreten)'
        : 'kampflos (Heim nicht angetreten)',
    };
  }

  if (match.outcome === 'double_walkover') {
    return {
      matchPoints: [0, 0],
      setsWon: [0, 0],
      points: [0, 0],
      isDecided: true,
      isLive: false,
      winner: null,
      displaySets: [],
      officialSets: [],
      officialCompletionNote: 'beidseitig kampflos',
    };
  }

  if (
    match.outcome === 'home_retired' ||
    match.outcome === 'away_retired'
  ) {
    const winner: 'home' | 'away' =
      match.outcome === 'home_retired' ? 'away' : 'home';
    let homeSets = 0;
    let awaySets = 0;
    let homePoints = 0;
    let awayPoints = 0;
    const displaySets: string[] = [];
    const officialSets: OfficialSet[] = [];

    for (let i = 0; i < Math.min(match.sets.length, rules.maxSets); i++) {
      const s = match.sets[i];
      if (!s) continue;
      if (homeSets === setsToWin || awaySets === setsToWin) break;

      const setWinner = getSetWinner(s, match.format);
      if (setWinner) {
        homePoints += s.home;
        awayPoints += s.away;
        if (setWinner === 'home') homeSets++;
        else awaySets++;
        displaySets.push(`${s.home}:${s.away}`);
        // turnier.de delivers the last set of a retirement already filled up.
        // Without a second won set the player gave up after this set.
        const isFilledUp =
          i === match.sets.length - 1 &&
          (winner === 'home' ? homeSets : awaySets) === setsToWin;
        officialSets.push({
          home: s.home,
          away: s.away,
          credited:
            setWinner === winner &&
            (isFilledUp || Math.min(s.home, s.away) === 0),
        });
      } else if (s.home > 0 || s.away > 0 || i === match.sets.length - 1) {
        // Incomplete set at time of retirement: preserve retiring side's points
        const loserPts = winner === 'home' ? s.away : s.home;
        const completedWinnerPts = Math.min(
          rules.cap,
          Math.max(setTo, loserPts + 2),
        );
        if (winner === 'home') {
          homePoints += completedWinnerPts;
          awayPoints += loserPts;
          homeSets++;
        } else {
          homePoints += loserPts;
          awayPoints += completedWinnerPts;
          awaySets++;
        }
        displaySets.push(`${s.home}:${s.away} Aufg.`);
        officialSets.push({
          home: winner === 'home' ? completedWinnerPts : loserPts,
          away: winner === 'home' ? loserPts : completedWinnerPts,
          credited: true,
        });
        break;
      }
    }

    // Reject impossible retirement where the retiring side already won the match
    if (
      (winner === 'away' && homeSets >= setsToWin) ||
      (winner === 'home' && awaySets >= setsToWin)
    ) {
      return {
        matchPoints: [0, 0],
        setsWon: [0, 0],
        points: [0, 0],
        isDecided: false,
        isLive: false,
        winner: null,
        displaySets: [],
        officialSets: [],
      };
    }

    // Add remaining unplayed sets (21:0 / 0:21) until the winner has all sets
    while ((winner === 'home' ? homeSets : awaySets) < setsToWin) {
      if (winner === 'home') {
        homeSets++;
        homePoints += setTo;
        displaySets.push(`${setTo}:0`);
        officialSets.push({ home: setTo, away: 0, credited: true });
      } else {
        awaySets++;
        awayPoints += setTo;
        displaySets.push(`0:${setTo}`);
        officialSets.push({ home: 0, away: setTo, credited: true });
      }
    }

    return {
      matchPoints: winner === 'home' ? [1, 0] : [0, 1],
      setsWon: [homeSets, awaySets],
      points: [homePoints, awayPoints],
      isDecided: true,
      isLive: false,
      winner,
      displaySets,
      officialSets,
      officialCompletionNote:
        winner === 'home' ? 'Aufgabe Gast' : 'Aufgabe Heim',
    };
  }

  // Normal pending / live / completed evaluation
  let homeSets = 0;
  let awaySets = 0;
  let homePoints = 0;
  let awayPoints = 0;
  const displaySets: string[] = [];
  const officialSets: OfficialSet[] = [];

  for (let i = 0; i < Math.min(match.sets.length, rules.maxSets); i++) {
    const s = match.sets[i];
    if (!s) continue;
    // Ignore illegal sets after the decision
    if (homeSets === setsToWin || awaySets === setsToWin) break;

    if (match.outcome === 'completed') {
      const check = validateSetScore(s, 'final', match.format);
      if (!check.valid || !check.winner) {
        return {
          matchPoints: [0, 0],
          setsWon: [0, 0],
          points: [0, 0],
          isDecided: false,
          isLive: false,
          winner: null,
          displaySets: [...displaySets, `${s.home}:${s.away}`],
          officialSets: [],
        };
      }
      homePoints += s.home;
      awayPoints += s.away;
      if (check.winner === 'home') homeSets++;
      else awaySets++;
      displaySets.push(`${s.home}:${s.away}`);
      officialSets.push({ home: s.home, away: s.away, credited: false });
      continue;
    }

    const validation = validateSetScore(s, 'live', match.format);
    if (!validation.valid) continue;

    homePoints += s.home;
    awayPoints += s.away;
    displaySets.push(`${s.home}:${s.away}`);
    officialSets.push({ home: s.home, away: s.away, credited: false });

    if (validation.winner === 'home') homeSets++;
    if (validation.winner === 'away') awaySets++;
  }

  const winner: 'home' | 'away' | null =
    homeSets === setsToWin
      ? 'home'
      : awaySets === setsToWin
        ? 'away'
        : null;
  const isDecided =
    winner !== null || (match.outcome === 'completed' && winner !== null);
  const isLive = match.outcome === 'live' && !isDecided;

  return {
    matchPoints: winner === 'home' ? [1, 0] : winner === 'away' ? [0, 1] : [0, 0],
    setsWon: [homeSets, awaySets],
    points: [homePoints, awayPoints],
    isDecided,
    isLive,
    winner,
    displaySets,
    officialSets,
  };
}

/**
 * Generates empty disciplines in official BLV-NRW order (8-match standard or
 * 6-match Mini-Mannschaft format) or the 7 games of the Bundesliga.
 */
export function createEmptyDisciplines(
  format: ScoringFormat = 'nrw-8-21',
): DisciplineMatch[] {
  const order = getDisciplineOrderForTie([], format);
  return order.map((code) => {
    const slots = DISCIPLINE_META[code].playerSlots;
    return {
      code,
      ...(format === BUNDESLIGA_FORMAT && { format }),
      homePlayers: Array.from({ length: slots }, () => ''),
      awayPlayers: Array.from({ length: slots }, () => ''),
      sets: [],
      outcome: 'pending',
    };
  });
}

/**
 * Returns duplicate player names (case-insensitive) within a player list,
 * ignoring empty entries.
 */
export function findDuplicatePlayers(players: string[]): string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const raw of players) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = trimmed.toLocaleLowerCase('de-DE');
    if (seen.has(key)) {
      duplicates.add(trimmed);
    } else {
      seen.add(key);
    }
  }
  return Array.from(duplicates);
}

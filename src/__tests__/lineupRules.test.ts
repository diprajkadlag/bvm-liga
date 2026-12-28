import { describe, expect, it } from 'vitest';
import {
  canViewSensitiveRosterFields,
  clubConfig,
} from '../config/clubConfig';
import { createEmptyDisciplines } from '../domain/scoring';
import type { RankedRosterEntry, TeamRoster } from '../types/domain';
import {
  applyAssignmentToDisciplines,
  applyAutoSortToDisciplines,
  autoOrderHerrendoppel,
  autoSortHerreneinzel,
  autoSortLineup,
  createEmptyLineupAssignment,
  formatLineupForWhatsApp,
  lookupRosterPlayerByName,
  swapHerrendoppel,
  validateDisciplineLineupFromNames,
  validateLineup,
} from '../utils/lineupRules';

function makePlayer(overrides: Partial<RankedRosterEntry>): RankedRosterEntry {
  const teamNumber = overrides.teamNumber ?? 7;
  const vrlRank = overrides.vrlRank ?? 53;
  const teamLocalRank = overrides.teamLocalRank ?? 1;
  const firstName = overrides.firstName ?? 'Max';
  const lastName = overrides.lastName ?? 'Test';
  return {
    id: overrides.id ?? `bvm-${teamNumber}-${vrlRank}`,
    teamNumber,
    vrlRank,
    rangCode: overrides.rangCode ?? `${teamNumber}-${vrlRank}`,
    teamLocalRank,
    rank: overrides.rank ?? teamLocalRank,
    gender: overrides.gender ?? 'M',
    name: overrides.name ?? `${firstName} ${lastName}`,
    firstName,
    lastName,
    spielerId: overrides.spielerId ?? `01-1000${vrlRank}`,
    geburtsjahr: overrides.geburtsjahr ?? 1995,
    aktiv: overrides.aktiv ?? true,
    bemerkungen: overrides.bemerkungen ?? '',
  };
}

// Mirrors real 1. BV Mülheim 7 (2026-27) VRL ranks
const peter = makePlayer({ id: 'p53', vrlRank: 53, teamLocalRank: 1, firstName: 'Peter', lastName: 'McNeice' });
const thomas = makePlayer({ id: 'p54', vrlRank: 54, teamLocalRank: 2, firstName: 'Thomas', lastName: 'Ponczek' });
const henrik = makePlayer({ id: 'p55', vrlRank: 55, teamLocalRank: 3, firstName: 'Henrik', lastName: 'Köhler' });
const niklas = makePlayer({ id: 'p56', vrlRank: 56, teamLocalRank: 4, firstName: 'Niklas', lastName: 'Windhuis' });
const deepraj = makePlayer({ id: 'p60', vrlRank: 60, teamLocalRank: 8, firstName: 'Kadlag', lastName: 'Dipraj', bemerkungen: 'nachgemeldet' });
const inactiveMan = makePlayer({ id: 'p65', vrlRank: 65, teamLocalRank: 11, firstName: 'Mats', lastName: 'Müther', aktiv: false, bemerkungen: 'Pausiert' });

const anna = makePlayer({ id: 'w33', vrlRank: 33, teamLocalRank: 1, gender: 'F', firstName: 'Anna', lastName: 'Zeidler' });
const pauline = makePlayer({ id: 'w34', vrlRank: 34, teamLocalRank: 2, gender: 'F', firstName: 'Pauline', lastName: 'Holla' });

const higherTeamPlayer = makePlayer({ id: 'h6-45', teamNumber: 6, vrlRank: 45, teamLocalRank: 1, firstName: 'Lucas', lastName: 'Oberteam' });
const lowerTeamSub = makePlayer({ id: 's8-70', teamNumber: 8, vrlRank: 70, teamLocalRank: 1, firstName: 'Tim', lastName: 'Ersatz' });

function makeRostersMap(): Map<string, TeamRoster> {
  return new Map([
    [
      'bvm-7',
      {
        teamId: 'bvm-7',
        season: '2026/27',
        men: [peter, thomas, henrik, niklas, deepraj, inactiveMan],
        women: [anna, pauline],
      },
    ],
    [
      'bvm-6',
      {
        teamId: 'bvm-6',
        season: '2026/27',
        men: [higherTeamPlayer],
        women: [],
      },
    ],
    [
      'bvm-8',
      {
        teamId: 'bvm-8',
        season: '2026/27',
        men: [lowerTeamSub],
        women: [],
      },
    ],
  ]);
}

describe('BLV-NRW lineup rules engine (lineupRules.ts)', () => {
  it('enforces HD rank-sum rule: 55+56=111 MUST be 1. HD and 53+60=113 MUST be 2. HD', () => {
    // Valid order: 1. HD = 111, 2. HD = 113
    const valid = createEmptyLineupAssignment();
    valid['1HD'] = [henrik, niklas];
    valid['2HD'] = [peter, deepraj];
    const okRes = validateLineup(valid, 7);
    expect(okRes.isValid).toBe(true);
    expect(okRes.hdComparison.hd1Sum).toBe(111);
    expect(okRes.hdComparison.hd2Sum).toBe(113);
    expect(okRes.hdComparison.status).toBe('valid');

    // Reversed invalid order: 1. HD = 113, 2. HD = 111
    const invalid = createEmptyLineupAssignment();
    invalid['1HD'] = [peter, deepraj];
    invalid['2HD'] = [henrik, niklas];
    const errRes = validateLineup(invalid, 7);
    expect(errRes.isValid).toBe(false);
    expect(errRes.hdComparison.status).toBe('swapped_error');
    expect(errRes.errors.some((e) => e.code === 'hd_order')).toBe(true);

    // Auto-order fixes the swap
    const fixed = autoOrderHerrendoppel(invalid);
    expect(fixed['1HD']).toEqual([henrik, niklas]);
    expect(fixed['2HD']).toEqual([peter, deepraj]);
    expect(validateLineup(fixed, 7).isValid).toBe(true);

    // Manual swap toggles back
    const swapped = swapHerrendoppel(fixed);
    expect(swapped['1HD']).toEqual([peter, deepraj]);
  });

  it('allows equal HD rank sums (53+56=109 vs 54+55=109) with free-choice info', () => {
    const equal = createEmptyLineupAssignment();
    equal['1HD'] = [peter, niklas];
    equal['2HD'] = [thomas, henrik];
    const res = validateLineup(equal, 7);
    expect(res.isValid).toBe(true);
    expect(res.hdComparison.hd1Sum).toBe(109);
    expect(res.hdComparison.hd2Sum).toBe(109);
    expect(res.hdComparison.status).toBe('equal');
    expect(res.infos.some((i) => i.code === 'hd_equal_sum')).toBe(true);
    // Auto-order leaves equal sums untouched
    expect(autoOrderHerrendoppel(equal)['1HD']).toEqual([peter, niklas]);
  });

  it('enforces ascending Herreneinzel order (1. HE < 2. HE < 3. HE) and auto-sorts', () => {
    const bad = createEmptyLineupAssignment();
    bad['1HE'] = [deepraj]; // 60
    bad['2HE'] = [peter]; // 53
    bad['3HE'] = [henrik]; // 55
    const errRes = validateLineup(bad, 7);
    expect(errRes.isValid).toBe(false);
    expect(errRes.errors.filter((e) => e.code === 'he_order').length).toBeGreaterThanOrEqual(2);

    const fixed = autoSortHerreneinzel(bad);
    expect(fixed['1HE']).toEqual([peter]);
    expect(fixed['2HE']).toEqual([henrik]);
    expect(fixed['3HE']).toEqual([deepraj]);
    expect(validateLineup(fixed, 7).isValid).toBe(true);

    // Full autoSortLineup handles both HD & HE together
    bad['1HD'] = [peter, deepraj];
    bad['2HD'] = [henrik, niklas];
    const fullFixed = autoSortLineup(bad);
    expect(fullFixed['1HD']).toEqual([henrik, niklas]);
    expect(fullFixed['1HE']).toEqual([peter]);
  });

  it('validates max 2 matches, duplicates in pairs, and duplicate discipline groups', () => {
    const ok = createEmptyLineupAssignment();
    ok['1HD'] = [peter, thomas];
    ok['1HE'] = [peter];
    ok.DD = [anna, pauline];
    ok.DE = [anna];
    ok.GD = [thomas, pauline];
    expect(validateLineup(ok, 7).isValid).toBe(true);

    // 3 matches for Peter -> error
    const three = createEmptyLineupAssignment();
    three['1HD'] = [peter, thomas];
    three['1HE'] = [peter];
    three.GD = [peter, anna];
    const threeRes = validateLineup(three, 7);
    expect(threeRes.isValid).toBe(false);
    expect(threeRes.errors.some((e) => e.code === 'max_matches_exceeded')).toBe(true);

    // Same player in 1. HD and 2. HD -> error
    const bothHd = createEmptyLineupAssignment();
    bothHd['1HD'] = [peter, thomas];
    bothHd['2HD'] = [peter, niklas];
    const hdDupRes = validateLineup(bothHd, 7);
    expect(hdDupRes.isValid).toBe(false);
    expect(hdDupRes.errors.some((e) => e.code === 'duplicate_discipline_group')).toBe(true);

    // Same player in 1. HE and 2. HE -> error
    const bothHe = createEmptyLineupAssignment();
    bothHe['1HE'] = [peter];
    bothHe['2HE'] = [peter];
    expect(
      validateLineup(bothHe, 7).errors.some((e) => e.code === 'duplicate_discipline_group'),
    ).toBe(true);

    // Same player twice in same doubles pair -> error
    const selfPair = createEmptyLineupAssignment();
    selfPair['1HD'] = [peter, peter];
    expect(
      validateLineup(selfPair, 7).errors.some((e) => e.code === 'duplicate_in_pair'),
    ).toBe(true);
  });

  it('validates gender compatibility for HD, HE, DD, DE, and GD', () => {
    const bad = createEmptyLineupAssignment();
    bad['1HD'] = [anna, peter];
    bad.DD = [peter, anna];
    bad.GD = [peter, thomas];
    const res = validateLineup(bad, 7);
    expect(res.isValid).toBe(false);
    expect(res.errors.filter((e) => e.code === 'gender_mismatch').length).toBeGreaterThanOrEqual(3);
  });

  it('flags inactive players as warning, lower-team subs as info, and higher-team players as error', () => {
    const lineup = createEmptyLineupAssignment();
    lineup['1HD'] = [inactiveMan, lowerTeamSub];
    lineup['1HE'] = [higherTeamPlayer];
    const res = validateLineup(lineup, 7);

    expect(res.isValid).toBe(false);
    expect(res.warnings.some((w) => w.code === 'inactive_player' && w.message.includes('Pausiert'))).toBe(true);
    expect(res.infos.some((i) => i.code === 'lower_team_substitute')).toBe(true);
    expect(res.errors.some((e) => e.code === 'higher_team_player')).toBe(true);
  });

  it('bridges DisciplineMatch[] <-> LineupAssignment, auto-sorts preserving opponent data, and formats WhatsApp text', () => {
    const rosters = makeRostersMap();
    expect(lookupRosterPlayerByName('McNeice, Peter', 'bvm-7', rosters)?.id).toBe('p53');
    expect(lookupRosterPlayerByName('Tim Ersatz', 'bvm-7', rosters)?.id).toBe('s8-70');
    expect(lookupRosterPlayerByName('Unbekannt', 'bvm-7', rosters)).toBeNull();

    const base = createEmptyDisciplines();
    const assignment = createEmptyLineupAssignment();
    assignment['1HD'] = [peter, deepraj]; // 113
    assignment['2HD'] = [henrik, niklas]; // 111
    assignment['1HE'] = [deepraj]; // 60
    assignment['2HE'] = [thomas]; // 54
    assignment.DD = [anna, pauline];

    const withBvm = applyAssignmentToDisciplines(base, assignment, false);
    // Add opponent names that must survive auto-sort untouched
    const hd1 = withBvm.find((d) => d.code === '1HD')!;
    hd1.homePlayers = ['Opponent A', 'Opponent B'];

    const before = validateDisciplineLineupFromNames(withBvm, false, 7, 'bvm-7', rosters);
    expect(before.isValid).toBe(false);

    const sorted = applyAutoSortToDisciplines(withBvm, false, 'bvm-7', rosters);
    expect(sorted.find((d) => d.code === '1HD')?.awayPlayers).toEqual(['Henrik Köhler', 'Niklas Windhuis']);
    expect(sorted.find((d) => d.code === '1HD')?.homePlayers).toEqual(['Opponent A', 'Opponent B']);
    expect(sorted.find((d) => d.code === '1HE')?.awayPlayers).toEqual(['Thomas Ponczek']);
    expect(sorted.find((d) => d.code === '2HE')?.awayPlayers).toEqual(['Kadlag Dipraj']);

    const after = validateDisciplineLineupFromNames(sorted, false, 7, 'bvm-7', rosters);
    expect(after.isValid).toBe(true);

    const wa = formatLineupForWhatsApp({
      teamName: '1. BV Mülheim 7',
      opponentName: 'Tbd. Osterfeld 2',
      matchDateLabel: 'Sa., 10.01., 18:00',
      assignment: autoSortLineup(assignment),
      validation: after,
    });
    expect(wa).toContain('*Aufstellung 1. BV Mülheim 7*');
    expect(wa).toContain('[Summe 111]');
    expect(wa).toContain('regelkonform (BLV-NRW)');
  });

  it('evaluates sensitive roster field privacy guardrail correctly', () => {
    expect(clubConfig.showSensitiveRosterFields).toBe('captainOnly');
    expect(canViewSensitiveRosterFields('always', false)).toBe(true);
    expect(canViewSensitiveRosterFields('captainOnly', false)).toBe(false);
    expect(canViewSensitiveRosterFields('captainOnly', true)).toBe(true);
    expect(canViewSensitiveRosterFields('never', true)).toBe(false);
  });

  it('deduplicates discipline codes before checking max-2 matches on duplicate_in_pair', () => {
    const assignment = createEmptyLineupAssignment();
    assignment['1HD'] = [peter, peter];
    assignment['1HE'] = [peter];
    const res = validateLineup(assignment, 7);
    expect(res.issues.some((i) => i.code === 'duplicate_in_pair')).toBe(true);
    expect(res.issues.some((i) => i.code === 'max_matches_exceeded')).toBe(false);
  });
});

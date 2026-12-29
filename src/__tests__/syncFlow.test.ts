import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  HallArraySchema,
  OpponentPlayersSchema,
  TeamArraySchema,
  TeamRosterArraySchema,
  TeamStandingsArraySchema,
  VenueArraySchema,
} from '../domain/schemas';
import { sets } from './helpers/leagueFixtures';
import {
  closeOfficialSite,
  EMPTY_PAGE,
  EMPTY_SCORECARD,
  matchPage,
  type OfficialSite,
  openOfficialSite,
  PLAYED_SCORECARD,
  readSeason,
  ROSTER_PAGE,
  runSync,
  SCORE,
  scoreOf,
  TABLE_PAGE,
  team7Page,
} from './helpers/officialSite';

/** Runs the whole sync script in memory, see `helpers/officialSite`. */
const disk = vi.hoisted(() => new Map<string, string>());

vi.mock('node:fs', async (importOriginal) => {
  const { memoryFs } = await import('./helpers/officialSite');
  return memoryFs(await importOriginal<typeof import('node:fs')>(), disk);
});

const { readFile, readTies, tieOf, commentsOf } = readSeason(disk);
let site: OfficialSite;

beforeEach(() => {
  site = openOfficialSite(disk);
});

afterEach(closeOfficialSite);

describe('First sync of a season', () => {
  it('writes files that the app can read, and only for the active season', async () => {
    const { exitCode } = await runSync();
    expect(exitCode).toBe(0);
    expect([...disk.keys()]).toEqual(
      expect.arrayContaining([
        '2026-27/halls.json',
        '2026-27/opponents.json',
        '2026-27/rosters.json',
        '2026-27/standings.json',
        '2026-27/teams.json',
        '2026-27/ties.json',
        '2026-27/venues.json',
      ]),
    );
    expect(
      [...disk.keys()].filter((f) => !/^(2026-27\/)?[a-z-]+\.json$/.test(f)),
    ).toEqual([]);
    expect(VenueArraySchema.parse(readFile('venues'))).toHaveLength(2);
    expect(HallArraySchema.parse(readFile('halls'))).toHaveLength(2);
    expect(
      TeamArraySchema.parse(readFile('teams')).map((t) => [
        t.id,
        t.scoringFormat,
        t.groupCode,
        t.groupNumber,
      ]),
    ).toEqual([
      ['bvm-7', 'nrw-8-21', 'O19-N1-KL', '065'],
      ['bvm-m1', 'nrw-6-21', 'U19-N1-BL', 'M03'],
    ]);
    expect(readTies()).toHaveLength(8);
  });

  it('writes no player ID and no birth year', async () => {
    await runSync();
    const written = [...disk.values()].join('\n');
    expect(written).toContain('Lukas Weber');
    expect(written).not.toMatch(/07-0\d{5}/);
    expect(written).not.toMatch(/\b(1971|1988|1994|2001|1979)\b/);
    expect(written).not.toMatch(/spielerId|geburt/i);
  });

  it('takes the newest half of the season and no substitutes from other teams', async () => {
    await runSync();
    const roster = TeamRosterArraySchema.parse(readFile('rosters'))[0];
    expect(roster?.men.map((p) => [p.rangCode, p.name])).toEqual([
      ['7-55', 'Lukas Weber'],
      ['7-60', 'Jan Paul von der Heide'],
    ]);
    expect(roster?.women.map((p) => p.name)).toEqual(['Laura Schulz']);
  });

  it('reads the played match with all sets, and drops the headline when both agree', async () => {
    await runSync();
    const tie = tieOf(1);
    expect(tie.status).toBe('completed');
    expect(scoreOf(tie)).toBe('5:3 win');
    expect(tie.officialHeadlineScore).toBeUndefined();
    expect(tie.scheduledAt).toBe('2026-09-12T18:00:00+02:00');
    expect(tie.disciplines[3]).toMatchObject({
      code: '1HE',
      homePlayers: ['Lukas Weber'],
      sets: sets('21:14', '19:21', '21:18'),
    });
  });

  it('cancels the struck match of a withdrawn team', async () => {
    await runSync();
    const tie = tieOf(2);
    expect(tie.status).toBe('cancelled');
    expect(tie.officialHeadlineScore).toBeUndefined();
    expect(scoreOf(tie)).toBe('0:0 pending');
  });

  it('gives a match without play to the right side and asks for no scorecard', async () => {
    await runSync();
    expect(tieOf(3).tieWalkover).toBe('home_walkover_win');
    expect(scoreOf(tieOf(3))).toBe('8:0 win');
    expect(tieOf(4).tieWalkover).toBe('away_walkover_win');
    expect(scoreOf(tieOf(4))).toBe('0:8 win');
    expect(scoreOf(tieOf(12))).toBe('6:0 win');
    expect(
      site.requested.filter((r) => /^teammatch\.aspx.*match=(2|3|4|12)$/.test(r)),
    ).toEqual([]);
  });

  it('counts the re-rated disciplines of a {6-2} match for the other side', async () => {
    await runSync();
    const tie = tieOf(5);
    expect(scoreOf(tie)).toBe('6:2 win');
    expect(tie.officialHeadlineScore).toBeUndefined();
    expect(tie.disciplines[2]).toMatchObject({
      code: 'DD',
      outcome: 'home_walkover_win',
      note: 'Umwertung gegen Gast (gespielt 6:21, 12:21)',
    });
    // The note in the head of the scorecard belongs to the mixed only
    expect(tie.disciplines[7]).toMatchObject({
      code: 'GD',
      outcome: 'home_retired',
      note: 'Mixed verletzungsbedingt nicht gespielt',
    });
  });

  it('reads a Mini match with its 6 disciplines', async () => {
    await runSync();
    const tie = tieOf(11);
    expect(tie.disciplines.map((d) => d.code)).toEqual([
      '1D',
      '2D',
      '1E',
      '2E',
      '3E',
      '4E',
    ]);
    expect(scoreOf(tie)).toBe('4:2 win');
  });

  it('leaves the coming match open, in winter time', async () => {
    await runSync();
    const tie = tieOf(6);
    expect(tie).toMatchObject({
      status: 'scheduled',
      matchday: 8,
      scheduledAt: '2027-01-16T17:00:00+01:00',
      tieWalkover: null,
    });
    expect(scoreOf(tie)).toBe('0:0 pending');
  });

  it('publishes the comments of a coming match', async () => {
    await runSync();
    expect(commentsOf(6)).toEqual([
      {
        text: 'Verlegung auf 17 Uhr',
        author: 'Homberger TV',
        postedAt: '2026-12-13T18:25:00+01:00',
      },
    ]);
  });
});

describe('Next sync: a broken page does not delete good data', () => {
  beforeEach(async () => {
    await runSync();
    vi.restoreAllMocks();
  });

  it('keeps the table when the table page is empty', async () => {
    site.table = EMPTY_PAGE;
    expect((await runSync()).exitCode).toBe(0);
    const tables = TeamStandingsArraySchema.parse(readFile('standings'));
    expect(tables.map((t) => t.rows.length)).toEqual([2, 2]);
  });

  it('keeps the table when the table page answers with an error', async () => {
    site.failing.add('draw.aspx');
    expect((await runSync()).exitCode).toBe(0);
    const tables = TeamStandingsArraySchema.parse(readFile('standings'));
    expect(tables.map((t) => t.rows.length)).toEqual([2, 2]);
  });

  it('keeps the players when the roster page of one team is empty', async () => {
    site.rosters['107'] = EMPTY_PAGE;
    expect((await runSync()).exitCode).toBe(0);
    const roster = TeamRosterArraySchema.parse(readFile('rosters'))[0];
    expect(roster?.men).toHaveLength(2);
    expect(TeamArraySchema.parse(readFile('teams'))[0]?.roster).toHaveLength(3);
  });

  it('keeps the matches and their halls when the match page of one team is empty', async () => {
    site.matches['107'] = EMPTY_PAGE;
    expect((await runSync()).exitCode).toBe(0);
    expect(readTies()).toHaveLength(8);
    const hallIds = HallArraySchema.parse(readFile('halls')).map((h) => h.id);
    expect(hallIds).toContain(tieOf(2).venueId);
    expect(
      VenueArraySchema.parse(readFile('venues')).map((v) => v.id),
    ).toContain(tieOf(2).venueId);
  });

  it('keeps the players and sets when one scorecard cannot be read', async () => {
    const before = tieOf(1);
    delete site.scorecards['1'];
    expect((await runSync()).exitCode).toBe(0);
    expect(tieOf(1).disciplines).toEqual(before.disciplines);
    expect(scoreOf(tieOf(1))).toBe('5:3 win');
  });

  it('keeps the comments until the page can be read again', async () => {
    const before = commentsOf(6);
    delete site.scorecards['6'];
    expect((await runSync()).exitCode).toBe(0);
    expect(commentsOf(6)).toEqual(before);

    site.scorecards['6'] = EMPTY_PAGE;
    await runSync();
    expect(commentsOf(6)).toEqual(before);

    // The real page of the match, but without a comment
    site.scorecards['6'] = EMPTY_SCORECARD;
    await runSync();
    expect(commentsOf(6)).toBeUndefined();
  });

  it('stops without writing when a match page answers with an error', async () => {
    const before = new Map(disk);
    site.failing.add('teammatches.aspx');
    const { exitCode, lines } = await runSync();
    expect(exitCode).toBe(1);
    expect(lines.join('\n')).toContain('HTTP 500');
    expect(new Map(disk)).toEqual(before);
  });

  it('stops without writing when the list of teams is empty', async () => {
    const before = new Map(disk);
    site.clubTeams = EMPTY_PAGE;
    const { exitCode, lines } = await runSync();
    expect(exitCode).toBe(1);
    expect(lines.join('\n')).toContain('Seite ist nicht vollständig');
    expect(new Map(disk)).toEqual(before);
  });
});

describe('Next sync: the association changed a result', () => {
  beforeEach(async () => {
    await runSync();
    vi.restoreAllMocks();
  });

  it('cancels a planned match that is struck now', async () => {
    site.matches['107'] = matchPage([
      { id: 6, date: 'Sa 16.01.2027 17:00', matchday: 8, home: '1. BV Mülheim 7', away: 'Homberger TV 2', struck: true, score: SCORE.struck },
    ]);
    await runSync();
    expect(tieOf(6).status).toBe('cancelled');
  });

  it('replaces a walkover when the match was played after all', async () => {
    site.matches['107'] = matchPage([
      { id: 3, date: 'Sa 10.10.2026 18:00', home: '1. BV Mülheim 7', away: 'TV Werden 2', score: SCORE.normal('5-3') },
    ]);
    site.scorecards['3'] = PLAYED_SCORECARD;
    await runSync();
    expect(tieOf(3).tieWalkover).toBeNull();
    expect(tieOf(3).officialHeadlineScore).toBeUndefined();
    expect(scoreOf(tieOf(3))).toBe('5:3 win');
  });

  it('turns a played match into a walkover', async () => {
    site.matches['107'] = matchPage([
      { id: 1, date: 'Sa 12.09.2026 18:00', home: '1. BV Mülheim 7', away: 'Tbd. Osterfeld 2', score: SCORE.awayWithoutPlay('0-8') },
    ]);
    await runSync();
    expect(tieOf(1).tieWalkover).toBe('away_walkover_win');
    expect(scoreOf(tieOf(1))).toBe('0:8 loss');
  });

  it('moves a match to its new date', async () => {
    site.matches['107'] = matchPage([
      { id: 6, date: 'Sa 27.03.2027 17:00', matchday: 8, home: '1. BV Mülheim 7', away: 'Homberger TV 2' },
    ]);
    await runSync();
    expect(tieOf(6).scheduledAt).toBe('2027-03-27T17:00:00+01:00');
  });
});

describe('Player lists of the opponents', () => {
  const NAME = 'Homberger TV 2';
  const readOpponents = () => OpponentPlayersSchema.parse(readFile('opponents'));
  const RealDate = Date;
  const setDaysBeforeMatch = (days: number) => {
    const now = RealDate.parse('2027-01-16T17:00:00+01:00') - days * 24 * 3_600_000;
    vi.stubGlobal(
      'Date',
      class extends RealDate {
        static now = () => now;
      },
    );
  };

  beforeEach(() => {
    setDaysBeforeMatch(6);
    // Each team name in the table of the group links to the page of the team
    site.table = TABLE_PAGE.replace(
      'Tbd. Osterfeld 2',
      `<a class="teamname" href="team.aspx?id=X&amp;team=309">${NAME}</a>`,
    ).replace('1. BV Mülheim 7', '<a href="team.aspx?id=X&amp;team=107">1. BV Mülheim 7</a>');
    site.rosters['309'] = ROSTER_PAGE.replace('<td>1994</td><td>ja</td>', '<td>1994</td><td>nein</td>');
  });

  it('has the active players of each team that we still play against, with number and name only', async () => {
    await runSync();
    expect(readFile('opponents')).toEqual({
      [NAME]: {
        men: [{ rangCode: '7-55', name: 'Lukas Weber' }],
        women: [{ rangCode: '7-31', name: 'Laura Schulz' }],
        fromOtherTeams: { men: [{ rangCode: '6-49', name: 'Max Ersatz' }], women: [] },
      },
    });
  });

  it('keeps the list when the page of the opponent is empty or fails', async () => {
    await runSync();
    const before = readOpponents();
    site.rosters['309'] = EMPTY_PAGE;
    await runSync();
    expect(readOpponents()).toEqual(before);
    delete site.rosters['309'];
    const { exitCode } = await runSync();
    expect(exitCode).toBe(0);
    expect(readOpponents()).toEqual(before);
  });

  it('keeps the list and names the team when the table does not have it', async () => {
    await runSync();
    const before = readOpponents();
    site.table = TABLE_PAGE;
    const { lines } = await runSync();
    expect(lines.join('\n')).toContain(`Gegner ohne Eintrag in einer Tabelle`);
    expect(lines.join('\n')).toContain(NAME);
    expect(readOpponents()).toEqual(before);
  });

  it('reads a stored list again before the match, and else once in a week', async () => {
    const isReadBefore = async (days: number) => {
      setDaysBeforeMatch(days);
      site.requested.length = 0;
      await runSync();
      return site.requested.some((r) => /^teamrankingplayers.*tid=309$/.test(r));
    };
    expect(await isReadBefore(60)).toBe(true);
    const nextWeek = [];
    for (let days = 59; days > 52; days--) nextWeek.push(await isReadBefore(days));
    expect(nextWeek.filter(Boolean)).toHaveLength(1);
    expect(await isReadBefore(7)).toBe(true);
    expect(await isReadBefore(6)).toBe(true);
  });

  it('drops the list after the last match against this team', async () => {
    await runSync();
    site.matches['107'] = team7Page({ 6: { score: SCORE.normal('5-3') } });
    site.scorecards['6'] = PLAYED_SCORECARD;
    await runSync();
    expect(tieOf(6).status).toBe('completed');
    expect(readOpponents()).toEqual({});
  });
});

describe('Options of the script', () => {
  it('writes nothing in a dry run', async () => {
    const { exitCode } = await runSync('--dry-run');
    expect(exitCode).toBe(0);
    expect([...disk.keys()]).toEqual(['seasons.json']);
  });

  it('never touches an archived season without --allow-archived', async () => {
    const { exitCode, lines } = await runSync('--season=2025-26');
    expect(exitCode).toBe(1);
    expect(lines.join('\n')).toContain('schreibgeschützt');
    expect(site.requested).toEqual([]);
    expect([...disk.keys()]).toEqual(['seasons.json']);
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  parseDisciplineScoreCell,
  parseOfficialScoreCell,
  withoutContactData,
  // @ts-expect-error ESM Node script without .d.ts declaration
} from '../../scripts/sync-schedule.mjs';
import {
  HallArraySchema,
  TeamArraySchema,
  TeamRosterArraySchema,
  TeamStandingsArraySchema,
} from '../domain/schemas';
import { reconcileTie } from '../domain/tieReconcile';
import type { Tie } from '../types/domain';
import { sets } from './helpers/leagueFixtures';
import {
  AWAY_HALL_TEXT,
  closeOfficialSite,
  clubPage,
  clubTeamRow,
  commentTable,
  EMPTY_SCORECARD,
  G,
  H,
  HOME_HALL_TEXT,
  matchPage,
  MINI_SCORECARD,
  type OfficialSite,
  openOfficialSite,
  PLAYED_SCORECARD,
  readSeason,
  RERATED_SCORECARD,
  ROSTER_PAGE,
  runSync,
  SCORE,
  type ScorecardRow,
  scorecardPage,
  scoreOf,
  TABLE_PAGE,
  TEAM_7_MATCHES,
  team7Page,
} from './helpers/officialSite';

/** Runs the whole sync script in memory, see `helpers/officialSite`. */
const disk = vi.hoisted(() => new Map<string, string>());

vi.mock('node:fs', async (importOriginal) => {
  const { memoryFs } = await import('./helpers/officialSite');
  return memoryFs(await importOriginal<typeof import('node:fs')>(), disk);
});

const { readFile, readTies, tieOf, commentsOf } = readSeason(disk);
const readTeams = () => TeamArraySchema.parse(readFile('teams'));
const readRosters = () => TeamRosterArraySchema.parse(readFile('rosters'));
const readTables = () => TeamStandingsArraySchema.parse(readFile('standings'));
const readHalls = () => HallArraySchema.parse(readFile('halls'));
const matchNumbers = () => readTies().map((t) => Number(t.id.split('-m').pop()));

const TEAM_7 = clubTeamRow(107, '1. BV Mülheim 7', 'O19-N1 – O19-N1-KL – (065) Kreisliga Nord 1');
const TEAM_M1 = clubTeamRow(201, '1. BV Mülheim M1', 'U19-N1 – U19-N1-BL – (M03) U19 Bezirksliga Nord 1');

/** Complete scorecard. The home side wins the first disciplines. */
const cardWith = (homeWins: number, home = H, away = G) =>
  scorecardPage(
    ['HD1', 'HD2', 'DD', 'HE1', 'HE2', 'HE3', 'DE', 'GD'].map(
      (label, i): ScorecardRow => [
        label,
        label.includes('E') ? home.slice(0, 1) : home,
        label.includes('E') ? away.slice(0, 1) : away,
        SCORE.normal(i < homeWins ? '21-14</span> <span>21-16' : '14-21</span> <span>16-21'),
      ],
    ),
  );

let site: OfficialSite;

beforeEach(() => {
  site = openOfficialSite(disk);
});

afterEach(closeOfficialSite);

describe('Official total while single results are missing', () => {
  it('does not say "Nicht ausgetragen" for rows that are not entered yet', async () => {
    site.scorecards['1'] = EMPTY_SCORECARD;
    await runSync();
    expect(tieOf(1).disciplines.map((d) => d.outcome)).toEqual(
      Array(8).fill('pending'),
    );
    expect(scoreOf(tieOf(1))).toBe('5:3 win');
  });

  it('keeps the total and the three disciplines that are entered', async () => {
    const played = SCORE.normal('21-14</span> <span>21-16');
    site.scorecards['1'] = scorecardPage([
      ['HD1', H, G, played],
      ['HD2', H, G, played],
      ['DD', [], [], ''],
      ['HE1', H.slice(0, 1), G.slice(0, 1), played],
      ['HE2', [], [], ''],
      ['HE3', [], [], ''],
      ['DE', [], [], ''],
      ['GD', [], [], ''],
    ]);
    await runSync();
    expect(scoreOf(tieOf(1))).toBe('5:3 win');
    expect(
      tieOf(1).disciplines.map((d) => (d.outcome === 'pending' ? '' : d.code)),
    ).toEqual(['1HD', '2HD', '', '1HE', '', '', '', '']);
  });

  it('does not hide the complete scorecard of the captain', async () => {
    await runSync();
    const entered: Tie = { ...tieOf(1), syncSource: 'local' };
    disk.delete('2026-27/ties.json');
    site.scorecards['1'] = EMPTY_SCORECARD;
    await runSync();

    const shown = reconcileTie(tieOf(1), entered);
    expect(scoreOf(shown)).toBe('5:3 win');
    expect(shown.disciplines[0]?.homePlayers).toEqual(H);
  });

  it('does not call a played 8:0 "Kampflos"', async () => {
    site.matches['107'] = team7Page({ 1: { score: SCORE.normal('8-0') } });
    site.scorecards['1'] = EMPTY_SCORECARD;
    await runSync();
    expect(tieOf(1).tieWalkover).toBeNull();
    expect(scoreOf(tieOf(1))).toBe('8:0 win');
  });
});

describe('An official entry that cannot be right', () => {
  it.each([
    ['a set that does not exist', '25-20 21-15'],
    ['a set without a winner', '21-20 21-15'],
    ['only one set', '21-14'],
    ['a third set after 2:0', '21-14 21-16 5-21'],
    ['a retirement of the side that has won', '21-14 21-10 Aufgabe durch Heim'],
    ['an unknown text', 'wird nachgetragen'],
  ])('becomes a note and no result: %s', (_label, cell) => {
    expect(parseDisciplineScoreCell(cell, H, G)).toEqual({
      sets: [],
      outcome: 'pending',
      note: `Unklares Ergebnis auf turnier.de: ${cell}`,
    });
  });

  it('keeps a retirement and leaves out the set that does not exist', () => {
    expect(
      parseDisciplineScoreCell('25-20 14-21 11-5 Aufgabe durch Gast', H, G),
    ).toEqual({
      sets: sets('14:21', '11:5'),
      outcome: 'away_retired',
      note: 'Aufgabe durch Gast',
    });
  });

  it('does not make the match file unreadable for the app, and the total counts', async () => {
    site.scorecards['1'] = PLAYED_SCORECARD.replace(
      '21-14</span> <span>19-21</span> <span>21-18',
      '25-20</span> <span>21-18',
    );
    expect((await runSync()).exitCode).toBe(0);
    expect(tieOf(1).disciplines[3]?.note).toBe(
      'Unklares Ergebnis auf turnier.de: 25-20 21-18',
    );
    expect(scoreOf(tieOf(1))).toBe('5:3 win');
  });

  it('cuts a remark with more than 300 characters', async () => {
    const remark = 'Der Gast hat Protest eingelegt. '.repeat(12);
    site.scorecards['5'] = RERATED_SCORECARD.replace(
      'Mixed verletzungsbedingt nicht gespielt',
      `Mixed: ${remark}`,
    );
    expect((await runSync()).exitCode).toBe(0);
    expect(tieOf(5).disciplines[7]?.note).toMatch(/^Mixed: Der Gast .*…$/);
  });

  it('takes no total with more matches than the team plays', () => {
    expect(parseOfficialScoreCell('9-0')).toBeNull();
    expect(parseOfficialScoreCell('5-4')).toBeNull();
    expect(parseOfficialScoreCell('5-2', 6)).toBeNull();
    expect(parseOfficialScoreCell('5-3')).toMatchObject({ home: 5, away: 3 });
  });

  it('keeps the stored walkover when the total has an unknown form', async () => {
    await runSync();
    site.matches['107'] = team7Page({ 3: { score: SCORE.normal('8-0 k. A.') } });
    const { lines } = await runSync();
    expect(tieOf(3).tieWalkover).toBe('home_walkover_win');
    expect(lines.join('\n')).toContain('Unbekanntes Ergebnis "8-0 k. A."');
  });
});

describe('The association changes a match', () => {
  it('changes the side of the own team together with the home right', async () => {
    await runSync();
    const swapped = {
      home: 'Homberger TV 2',
      away: '1. BV Mülheim 7',
      hall: AWAY_HALL_TEXT,
      score: SCORE.normal('6-2'),
    };
    site.matches['107'] = team7Page({ 6: swapped });
    delete site.scorecards['6'];
    await runSync();
    expect(tieOf(6)).toMatchObject({ homeTeamName: 'Homberger TV 2', isHome: false });
    expect(scoreOf(tieOf(6))).toBe('6:2 loss');
  });

  it('changes the sides of a played match only together with its players', async () => {
    await runSync();
    const before = tieOf(1);
    site.matches['107'] = team7Page({
      1: { home: 'Tbd. Osterfeld 2', away: '1. BV Mülheim 7', score: SCORE.normal('3-5') },
    });
    delete site.scorecards['1'];
    await runSync();
    expect(tieOf(1)).toEqual(before);

    site.scorecards['1'] = cardWith(3, G, H);
    await runSync();
    expect(tieOf(1).disciplines[0]?.awayPlayers).toEqual(H);
    expect(scoreOf(tieOf(1))).toBe('3:5 win');
  });

  it('keeps a match without a date, and does not add a new one before it has a date', async () => {
    await runSync();
    const newMatch = { id: 7, home: '1. BV Mülheim 7', away: 'TB Osterfeld 3' };
    site.matches['107'] = matchPage([
      ...TEAM_7_MATCHES.map((m) =>
        m.id === 6 ? { ...m, date: '' } : m.id === 1 ? { ...m, date: 'Sa 12.09.2026' } : m,
      ),
      { ...newMatch, date: '' },
    ]);
    expect((await runSync()).exitCode).toBe(0);
    expect(matchNumbers()).toEqual([1, 11, 2, 12, 3, 4, 5, 6]);
    expect(tieOf(6)).toMatchObject({
      status: 'postponed',
      scheduledAt: '2027-01-16T17:00:00+01:00',
    });
    expect(scoreOf(tieOf(1))).toBe('5:3 win');

    site.matches['107'] = matchPage([
      ...TEAM_7_MATCHES.map((m) =>
        m.id === 6 ? { ...m, date: 'Sa 27.03.2027 17:00' } : m,
      ),
      { ...newMatch, date: 'Sa 10.04.2027 18:00' },
    ]);
    await runSync();
    expect(tieOf(6)).toMatchObject({
      status: 'scheduled',
      scheduledAt: '2027-03-27T17:00:00+01:00',
    });
    expect(matchNumbers()).toContain(7);
  });

  it('does not send the team to its own hall when the hall of an away match is open', async () => {
    const away = { home: 'Homberger TV 2', away: '1. BV Mülheim 7', hall: '' };
    site.matches['107'] = team7Page({ 6: away });
    await runSync();
    expect(readHalls().map((h) => h.id)).not.toContain(tieOf(6).venueId);

    // A known hall stays
    const hallBefore = tieOf(4).venueId;
    site.matches['107'] = team7Page({ 4: { hall: '' }, 6: away });
    await runSync();
    expect(tieOf(4).venueId).toBe(hallBefore);
  });

  it('gives the 4:2 of a match between two own teams to one of them only', async () => {
    site.clubTeams = clubPage([
      TEAM_7,
      TEAM_M1,
      clubTeamRow(202, '1. BV Mülheim M2', 'U19-N1 – U19-N1-BL – (M03) U19 Bezirksliga Nord 1'),
    ]);
    const derby = matchPage([
      { id: 21, date: 'Sa 21.11.2026 11:00', home: '1. BV Mülheim M1', away: '1. BV Mülheim M2', score: SCORE.normal('4-2') },
    ]);
    site.matches['201'] = derby;
    site.matches['202'] = derby;
    site.rosters['202'] = ROSTER_PAGE;
    site.scorecards['21'] = MINI_SCORECARD;
    await runSync();
    const both = readTies().filter((t) => t.id.endsWith('-m21'));
    expect(
      both.map((t) => `${t.teamId} against ${t.opponentName}: ${scoreOf(t)}`).sort(),
    ).toEqual([
      'bvm-m1 against 1. BV Mülheim M2: 4:2 win',
      'bvm-m2 against 1. BV Mülheim M1: 4:2 loss',
    ]);
  });
});

describe('The association deletes a result', () => {
  beforeEach(async () => {
    await runSync();
  });

  it('plans the match again', async () => {
    const before = tieOf(1);
    site.matches['107'] = team7Page({ 1: { date: 'Sa 13.03.2027 18:00', score: '' } });
    const { lines } = await runSync();
    expect(tieOf(1)).toMatchObject({
      status: 'scheduled',
      scheduledAt: '2027-03-13T18:00:00+01:00',
      revision: before.revision + 1,
    });
    expect(tieOf(1).disciplines.flatMap((d) => [...d.homePlayers, ...d.sets]).filter(Boolean)).toEqual([]);
    expect(scoreOf(tieOf(1))).toBe('0:0 pending');
    expect(lines.join('\n')).toContain('Ergebnis auf turnier.de gelöscht: 2026-27-bvm-7-m1');
  });

  it('plans the match again after a walkover, too', async () => {
    site.matches['107'] = team7Page({ 3: { date: 'Sa 27.02.2027 18:00', score: '' } });
    await runSync();
    expect(tieOf(3)).toMatchObject({ status: 'scheduled', tieWalkover: null });
    expect(scoreOf(tieOf(3))).toBe('0:0 pending');
  });

  it('keeps the results and warns when more than two are gone at once', async () => {
    const before = readTies();
    site.matches['107'] = team7Page({ 1: { score: '' }, 3: { score: '' }, 5: { score: '' } });
    const { lines } = await runSync();
    expect(readTies()).toEqual(before);
    expect(lines.join('\n')).toContain('3 Ergebnisse fehlen auf einmal');
  });
});

describe('A list on turnier.de is too short', () => {
  it('keeps all data of a team that is missing in the list of the club', async () => {
    const TEAM_J1 = clubTeamRow(301, '1. BV Mülheim J1', 'U19-N1 – U19-N1-LL – (J01) U19 Landesliga').replace(
      HOME_HALL_TEXT,
      '45481 Mülheim/Ruhr, Halle am Bach, Bachstr. 1',
    );
    site.clubTeams = clubPage([TEAM_7, TEAM_J1, TEAM_M1]);
    site.rosters['301'] = ROSTER_PAGE;
    site.matches['301'] = matchPage([
      { id: 31, date: 'Sa 23.01.2027 11:00', home: '1. BV Mülheim J1', away: 'TV Werden J1', hasComment: true },
    ]);
    site.scorecards['31'] = EMPTY_SCORECARD + commentTable('Wir spielen um 12 Uhr');
    await runSync();
    const before = [readTies(), readTeams(), readRosters(), readHalls(), readFile('comments')];

    site.clubTeams = clubPage([TEAM_7, TEAM_M1]);
    const { exitCode, lines } = await runSync();
    expect(exitCode).toBe(0);
    expect([readTies(), readTeams(), readRosters(), readHalls(), readFile('comments')]).toEqual(before);
    expect(readTables().map((t) => t.teamId)).toEqual(['bvm-7', 'bvm-j1', 'bvm-m1']);
    expect(lines.join('\n')).toContain('Mannschaften fehlen in der Vereinsliste');

    // The club really has no J1 any more: somebody deletes its entry (see README)
    disk.set(
      '2026-27/teams.json',
      JSON.stringify(readTeams().filter((t) => t.id !== 'bvm-j1')),
    );
    await runSync();
    for (const list of [readTeams().map((t) => t.id), readTables().map((t) => t.teamId), readRosters().map((r) => r.teamId)]) {
      expect(list).toEqual(['bvm-7', 'bvm-m1']);
    }
    expect(matchNumbers()).not.toContain(31);
  });

  it('keeps the matches that are missing in the list of a team, but lets single ones go', async () => {
    await runSync();
    const before = readTies();
    site.matches['107'] = team7Page({ 1: null, 2: null, 3: null });
    const { lines } = await runSync();
    expect(readTies()).toEqual(before);
    expect(lines.join('\n')).toContain('3 Begegnungen fehlen in der Liste');

    // The opponent left the group
    site.matches['107'] = team7Page({ 6: null });
    await runSync();
    expect(matchNumbers()).toEqual([1, 11, 2, 12, 3, 4, 5]);

    // A new draw gives new numbers to all matches
    site.matches['107'] = matchPage(
      TEAM_7_MATCHES.map((m) => ({ ...m, id: m.id + 40, score: '' })),
    );
    await runSync();
    expect(matchNumbers()).toEqual([41, 11, 42, 12, 43, 44, 45, 46]);
  });

  it('keeps the table when our own team or more than two other teams are missing', async () => {
    const row = /<tr class="">.*?<\/tr>/.exec(site.table)![0];
    const withRows = (count: number) => TABLE_PAGE.replace(row, row.repeat(count));
    site.table = withRows(5);
    await runSync();
    const rowCounts = () => readTables().map((t) => t.rows.length);
    expect(rowCounts()).toEqual([6, 6]);

    site.table = withRows(2);
    const { exitCode, lines } = await runSync();
    expect(exitCode).toBe(0);
    expect(rowCounts()).toEqual([6, 6]);
    expect(lines.join('\n')).toContain('Tabelle bvm-7: 3 statt 6 Mannschaften');

    site.table = withRows(5).replace('1. BV Mülheim 7', 'TV Werden 2');
    await runSync();
    expect(rowCounts()).toEqual([6, 6]);
    expect(readTables()[0]!.rows.some((r) => r.isBvm)).toBe(true);

    // Two teams left the group
    site.table = withRows(3);
    await runSync();
    expect(rowCounts()).toEqual([4, 4]);
  });

  it('takes a new 8th team, and names a team that it does not know', async () => {
    site.clubTeams = clubPage([
      TEAM_7,
      clubTeamRow(108, '1. BV Mülheim 8', 'O19-N1 – O19-N1-KK – (071) Kreisklasse'),
      clubTeamRow(109, '1. BV Mülheim Hobby', 'Hobbyliga'),
      TEAM_M1,
    ]);
    site.rosters['108'] = ROSTER_PAGE;
    site.matches['108'] = matchPage([
      { id: 81, date: 'Sa 23.01.2027 18:00', home: '1. BV Mülheim 8', away: 'TV Werden 4' },
    ]);
    const { lines } = await runSync();
    expect(readTeams().map((t) => t.id)).toEqual(['bvm-7', 'bvm-8', 'bvm-m1']);
    expect(tieOf(81).teamId).toBe('bvm-8');
    expect(lines.join('\n')).toContain('Unbekannte Mannschaft "1. BV Mülheim Hobby"');
  });
});

describe('A page of turnier.de is broken', () => {
  it('keeps a complete scorecard when the new one has only a part of the disciplines', async () => {
    await runSync();
    const before = tieOf(1);
    site.scorecards['1'] = scorecardPage([['HD1', H, G, SCORE.normal('21-14</span> <span>21-16')]]);
    await runSync();
    expect(tieOf(1)).toEqual(before);
  });

  it('keeps scorecards and comments when all match pages show an error with status 200', async () => {
    site.matches['107'] = team7Page({ 1: { score: SCORE.normal('8-0') } });
    site.scorecards['1'] = cardWith(8);
    await runSync();
    const before = [readTies(), commentsOf(6)];
    site.change = (page, html) =>
      page === 'teammatch.aspx' ? '<html><body>Fehler</body></html>' : html;
    expect((await runSync()).exitCode).toBe(0);
    expect([readTies(), commentsOf(6)]).toEqual(before);
    expect(tieOf(1).tieWalkover).toBeNull();
  });

  it('keeps the women when the roster page was cut before them', async () => {
    await runSync();
    const before = readRosters();
    site.change = (page, html) =>
      page === 'teamrankingplayers.aspx'
        ? html.slice(0, html.indexOf('<table class="ruler"><caption>Damen'))
        : html;
    await runSync();
    expect(readRosters()).toEqual(before);
  });

  it('tries a page again that failed one time', async () => {
    site.failingOnce.add('clubteams.aspx').add('teammatches.aspx').add('teammatch.aspx');
    expect((await runSync()).exitCode).toBe(0);
    expect(readTies()).toHaveLength(8);
    expect(scoreOf(tieOf(1))).toBe('5:3 win');
  });

  it('does not wait for ever when a page starts but never ends', async () => {
    const answer = globalThis.fetch;
    let isFirst = true;
    vi.stubGlobal('fetch', async (url: string, options: RequestInit) => {
      if (!isFirst || !url.includes('draw.aspx')) return answer(url, options);
      isFirst = false;
      const body = new ReadableStream({
        start: (stream) =>
          options.signal?.addEventListener('abort', () => stream.error(new Error('abort'))),
      });
      return new Response(body);
    });
    expect((await runSync()).exitCode).toBe(0);
    expect(readTables().map((t) => t.rows.length)).toEqual([2, 2]);
  });

  it('updates the other teams when the pages of one team fail', async () => {
    await runSync();
    const teamBefore = [readTeams()[1], readRosters()[1], tieOf(11), tieOf(12)];
    delete site.rosters['201'];
    delete site.matches['201'];
    site.matches['107'] = team7Page({ 6: { date: 'Sa 27.03.2027 17:00' } });
    const { exitCode, lines } = await runSync();
    expect(exitCode).toBe(0);
    expect(tieOf(6).scheduledAt).toBe('2027-03-27T17:00:00+01:00');
    expect([readTeams()[1], readRosters()[1], tieOf(11), tieOf(12)]).toEqual(teamBefore);
    expect(lines.join('\n')).toContain('Spielplan 1. BV Mülheim M1: HTTP 404');
  });
});

describe('A table of turnier.de has a new column', () => {
  it.each([
    ['list of the teams', 'clubteams.aspx', 'Disziplin'],
    ['players', 'teamrankingplayers.aspx', 'Spieler'],
    ['matches', 'teammatches.aspx', 'Heim'],
    ['scorecard', 'teammatch.aspx', 'Ergebnis'],
    ['comments', 'teammatch.aspx', 'Nachricht'],
    ['league table', 'draw.aspx', 'gespielt'],
  ])('stops and writes nothing: %s', async (_label, page, heading) => {
    await runSync();
    const before = new Map(disk);
    site.change = (name, html) =>
      name === page
        ? html.replace(`<td>${heading}</td>`, `<td>Feld</td><td>${heading}</td>`)
        : html;
    const { exitCode, lines } = await runSync();
    expect(exitCode).toBe(1);
    expect(lines.join('\n')).toContain('hat neue Spalten');
    expect(new Map(disk)).toEqual(before);
  });

  it('goes on when the new column is the last one', async () => {
    site.change = (_name, html) =>
      html.replaceAll('</tr></thead>', '<td>Neu</td></tr></thead>');
    expect((await runSync()).exitCode).toBe(0);
    expect(scoreOf(tieOf(1))).toBe('5:3 win');
  });
});

describe('Only seasons.json names the season, the league and the club', () => {
  it('ignores old values in the environment', async () => {
    vi.stubEnv('SYNC_TOURNAMENT_ID', 'OLD');
    vi.stubEnv('SYNC_CLUB_ID', '99');
    await runSync();
    expect(site.requested).toContain('clubteams.aspx?id=X&cid=30');
    expect(site.requested.join('\n')).not.toMatch(/OLD|99/);
  });

  it('stops when the club ID is missing, because it is different in each season', async () => {
    disk.set('seasons.json', disk.get('seasons.json')!.replaceAll('"clubId":"30"', '"clubId":""'));
    const { exitCode, lines } = await runSync();
    expect(exitCode).toBe(1);
    expect(lines.join('\n')).toContain('fehlt tournamentId oder clubId');
    expect(site.requested).toEqual([]);
  });

  it('gives also the matches of a CSV file the name of the active season', async () => {
    const nextYear = disk
      .get('seasons.json')!
      .replaceAll('2026-27', '2027-28')
      .replaceAll('2026/27', '2027/28');
    disk.set('seasons.json', nextYear);
    vi.stubEnv('SYNC_SOURCE_URL', 'https://example.org/plan.csv');
    vi.stubGlobal(
      'fetch',
      async () => new Response('id,scheduledAt,opponentName\nm1,2027-09-18T18:00:00+02:00,Bottroper BG 4'),
    );
    await runSync('--source=csv');
    const [match] = JSON.parse(disk.get('2027-28/ties.json')!);
    expect(match).toMatchObject({ id: 'm1', season: '2027/28' });
  });

  it('checks the new data in the workflow before they are public', async () => {
    const fs = await vi.importActual<typeof import('node:fs')>('node:fs');
    const workflow = fs.readFileSync('.github/workflows/sync-data.yml', 'utf8');
    expect(workflow).not.toContain('SYNC_');
    const steps = ['sync-schedule.mjs', 'publicDataPrivacy.test.ts', 'git push'];
    const places = steps.map((step) => workflow.indexOf(step));
    expect(places).not.toContain(-1);
    expect(places).toEqual([...places].sort((a, b) => a - b));
  });
});

describe('Contact data stay on turnier.de', () => {
  it.each([
    '0176.123.45678',
    '0208.1234567',
    '0208 – 123456',
    '0176 / 12 34 56 78',
    '(0208) 123456',
    '+49.176.1234567',
    '+49 (0) 176 1234567',
    '0049 176 1234567',
    '49 176 1234567',
    '+31 6 12345678',
    'wa.me/4917612345678',
    'max.muster (at) web.de',
    'max.muster[at]web.de',
    'jörg@müller-verein.de',
    '14-012345',
  ])('leaves out %s', (contact) => {
    expect(withoutContactData(`Fragen an ${contact}, danke`)).toMatch(
      /^Fragen an (wa\.me\/|\()?\[(Telefon|E-Mail|Spieler-ID) siehe turnier\.de\], danke$/,
    );
  });

  it.each([
    'HD2 0-21 0-21, HE1 21-0 21-0',
    'Neuer Termin 09-12-2026, nicht 05.12.2026 09:30',
    'Treffen 0830 - 1030, Spiel 13.02.2027 - 17h',
    'Hallo @Matthias. Passt das? Siehe turnier.de',
    'Heimteam (01-0048-7)',
    '01067 Dresden, Halle 3',
  ])('keeps "%s"', (text) => {
    expect(withoutContactData(text)).toBe(text);
  });

  it('checks each text that people write on the site', async () => {
    const phone = '0176.1234567';
    site.matches['107'] = team7Page({ 4: { hall: `${AWAY_HALL_TEXT} (Hausmeister ${phone})` } });
    site.rosters['107'] = ROSTER_PAGE.replaceAll(
      '<td>ja</td><td></td>',
      `<td>ja</td><td>nachgemeldet, ${phone}</td>`,
    );
    site.scorecards['5'] = RERATED_SCORECARD.replace(
      'Mixed verletzungsbedingt',
      `Mixed: Fragen an ${phone}, verletzungsbedingt`,
    );
    site.scorecards['6'] =
      EMPTY_SCORECARD +
      commentTable(`Ruf an: ${phone}`).replace('>Homberger TV<', '>max@web.de<');
    await runSync();
    expect([...disk.values()].join('\n')).not.toMatch(/1234567|max@/);
    expect(commentsOf(6)?.[0]?.text).toBe('Ruf an: [Telefon siehe turnier.de]');
    expect(tieOf(5).disciplines[7]?.note).toMatch(/^Mixed: Fragen an \[Telefon/);
    expect(readRosters()[0]?.men[0]?.bemerkungen).toMatch(/^nachgemeldet, \[Telefon/);
  });
});

describe('Club name of a hall that several clubs use', () => {
  const inHall = (id: number, home: string, away: string) => ({
    id,
    date: `Sa 1${id}.02.2027 18:00`,
    home,
    away,
    hall: AWAY_HALL_TEXT,
  });
  const clubOfHall = () =>
    readHalls().find((h) => h.name === 'TH Friesenhügel')?.clubAffiliation;

  it('is the club with the most home matches there', async () => {
    const matches = [
      inHall(1, '1. BV Mülheim 7', 'TV Werden 2'),
      inHall(2, 'Tbd. Osterfeld 2', '1. BV Mülheim 7'),
    ];
    site.matches['107'] = matchPage([...matches, inHall(3, 'Tbd. Osterfeld 3', '1. BV Mülheim 7')]);
    await runSync();
    expect(clubOfHall()).toBe('Tbd. Osterfeld');
  });

  it('is empty when no club has more home matches than the others', async () => {
    site.matches['107'] = matchPage([
      inHall(1, '1. BV Mülheim 7', 'TV Werden 2'),
      inHall(2, 'Tbd. Osterfeld 2', '1. BV Mülheim 7'),
    ]);
    await runSync();
    expect(clubOfHall()).toBeUndefined();
  });
});

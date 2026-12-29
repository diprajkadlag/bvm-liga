import { load } from 'cheerio';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addBundesliga,
  parseBundesligaTable,
  parseHomeHalls,
  parseMatchday,
  parseSquad,
  parseTickerCard,
  // @ts-expect-error ESM Node script without .d.ts declaration
} from '../../scripts/sync-bundesliga.mjs';
// @ts-expect-error ESM Node script without .d.ts declaration
import { mergeSyncedTies } from '../../scripts/sync-schedule.mjs';
import { computeTeamRecord } from '../domain/aggregation';
import { TieArraySchema } from '../domain/schemas';
import type { Tie } from '../types/domain';

/** Small copies of the four kinds of pages. All players and results are invented. */
const OWN = '1. BV Mülheim';
const TEAMS: [name: string, slug: string][] = [
  ['TV Musterstadt', 'tv-musterstadt'],
  ['BC Beispiel', 'bc-beispiel'],
  [OWN, '1-bv-muelheim'],
];
const TABLE_VALUES = '<td>2</td><td>5</td><td>1</td><td>0</td><td>1</td><td>7:7</td><td>25:26</td><td>480:500</td>';

const tablePage = ({ heading = 'Punkte', teams = TEAMS } = {}) => `
  <table class="bundesliga-big-table table"><thead><tr>${['Pl.', 'Verein', '', 'Spiele', heading, 'G', 'U', 'V', 'Spiele', 'Sätze', 'Punkte', '']
    .map((h) => `<th>${h}</th>`)
    .join('')}</tr></thead><tbody>${teams
    .map(
      ([name, slug], i) => `<tr class="">
      <td class="${i === 0 ? 'champion' : i === teams.length - 1 ? 'relegated' : ''}">${i + 1}</td>
      <td><img alt="${name}" /></td><td>${name}</td>${TABLE_VALUES}
      <td><a href="/bundesliga/mannschaft/${slug}/"><span></span></a></td></tr>`,
    )
    .join('')}</tbody></table>
  <div><span class="legend-box champion"></span><p>Aufstieg</p></div>
  <div><span class="legend-box relegated"></span><p>Abstieg</p></div>`;

type Row = [date: string, home: string, score: string, away: string, match: number];
/** Three teams play six matchdays, and on each of them one team has a break. */
const MATCHDAYS: Row[] = [
  ['12.09.2026 · 17:00', OWN, '5:2', 'TV Musterstadt', 11],
  ['10.10.2026 · 18:00', 'BC Beispiel', '4:3', OWN, 12],
  ['25.10.2026 · 11:00', 'TV Musterstadt', '7:0', 'BC Beispiel', 13],
  ['16.01.2027 · 17:00', 'TV Musterstadt', '-:-', OWN, 14],
  ['17.01.2027 · 14:00', OWN, '-:-', 'BC Beispiel', 15],
  ['20.03.2027 · 16:00', 'BC Beispiel', '-:-', 'TV Musterstadt', 16],
];
const matchdayPage = (day: number, rows: Row[] = [MATCHDAYS[day - 1]!]) => {
  const table = (cls: string) => `<table class="table matchplan ${cls}">${rows
    .map(
      ([date, home, score, away, match]) => `<tr class="even">
      <td><span class="matchday">${day}. Spieltag</span><br/> ${date} </td>
      <td><img/></td><td> ${home} </td><td> ${score} </td><td><img/></td><td> ${away} </td>
      <td><a href="https://www.turnier.de/sport/teammatch.aspx?id=X&amp;match=${match}"></a></td></tr>`,
    )
    .join('')}</table>`;
  return `<div>${table('')}</div><div>${table('mobile-matchplan')}</div>`;
};

const squadPage = `<h2>Kader</h2><h5>Herren</h5>
  <div class="team-number"><p>1</p></div><div class="team-player"> Jan<br/><span class="lastname">van den Muster</span></div>
  <div class="team-number"><p>2</p></div><div class="team-player"> Olaf<br/><span class="lastname">Test</span></div>
  <h5>Frauen</h5><div class="team-number"><p>1</p></div><div class="team-player"> Eva<br/><span class="lastname">Probe</span></div>`;

const homePage = ({ hall = 'SpH, Ludwig-Wolker-Str. 35, 45468 Mülheim/Ruhr' } = {}) =>
  `<table><tr><td>So, 17.01.2027</td><td>15:00</td><td>${OWN}</td><td>BC Beispiel</td><td>${hall}</td></tr></table>`;

type Game = [code: string, home: string, away: string, ...sets: string[]];
const WIN = ['11:5', '11:7', '15:14'];
const LOSS = ['5:11', '12:10', '8:11', '9:11'];
/** The ticker writes our names with another letter ("ss" for "ß"). */
const CARD: Game[] = [
  ['HD1', 'Weiss, Tom|Kern, Lars', 'Alt, Ulf|Neu, Rolf', ...WIN],
  ['DD', 'Blum, Pia|Feld, Ida', 'Rot, Eva|Grün, Ada', ...LOSS],
  ['HD2', 'Berg, Kai|Wald, Jan', 'Quer, Udo|Lang, Bo', ...WIN],
  ['HE1', 'Weiss, Tom', 'Alt, Ulf', ...WIN],
  ['DE', 'Blum, Pia', 'Rot, Eva', ...LOSS],
  ['GD', 'Feld, Ida|Kern, Lars', 'Neu, Rolf|Grün, Ada', ...WIN],
  ['HE2', 'Berg, Kai', 'Quer, Udo', ...WIN],
];
const tickerPage = ({
  label = '1. Spieltag&emsp;&#183;&emsp;Sa 12.09.2026&emsp;&#183;&emsp;17:00',
  home = '1.BV Mülheim',
  games = CARD,
} = {}) => {
  const names = (list: string) => {
    const html = list
      .split('|')
      .filter(Boolean)
      .map((n) => n.replace(/^([^,]+)/, '<span>$1</span>'))
      .join('<br>');
    return list.includes('|') ? html : `<p>${html}</p>`;
  };
  const points = (side: string, i: number, sets: string[]) =>
    [0, 1, 2, 3, 4]
      .map((s) => `<div id="${side}${i}_${s + 1}" class="pkt">${sets[s]?.split(':')[side === 'H' ? 0 : 1] ?? ''}</div>`)
      .join('');
  return `<select><option value="?spt=2">2. Spieltag</option><option value="./" selected>${label}</option></select>
    <p id="H">${home}</p><p id="G">Gast</p>${games
      .map(
        ([code, h, g, ...sets], i) => `<div id="${i + 1}" name="bottom"><div class="dis"><p>${code}</p></div>
        <div id="H${i + 1}_0" class="name">${names(h)}</div>${points('H', i + 1, sets)}
        <div id="G${i + 1}_0" class="name">${names(g)}</div>${points('G', i + 1, sets)}</div>`,
      )
      .join('')}`;
};
/** The same games seen from the other side, with 4:3 for the host. */
const AWAY_CARD: Game[] = CARD.map(([code, h, g, ...sets], i) => {
  const turned = sets.map((s) => s.split(':').reverse().join(':'));
  return i === 6 || i === 5
    ? [code, g, h, ...sets]
    : [code, g, h, ...turned];
});

describe('Reader of the Bundesliga pages', () => {
  it('reads the table with the zones of the legend and only one number of points', () => {
    const table = parseBundesligaTable(load(tablePage()));
    expect(table).toHaveLength(3);
    expect(table[0]).toEqual({
      slug: 'tv-musterstadt',
      row: {
        rank: 1, teamName: 'TV Musterstadt', isBvm: false, played: 2,
        leaguePointsFor: 5, wins: 1, draws: 0, losses: 1,
        matchesFor: 7, matchesAgainst: 7, setsFor: 25, setsAgainst: 26,
        pointsFor: 480, pointsAgainst: 500, zone: 'promotion',
      },
    });
    expect(table.map((t: { row: { zone: string } }) => t.row.zone)).toEqual([
      'promotion', 'none', 'relegation',
    ]);
    expect(() => parseBundesligaTable(load(tablePage({ heading: 'Neu' })))).toThrow('neue Form');
  });

  it('reads a matchday once, although the page has it twice', () => {
    expect(parseMatchday(load(matchdayPage(2)), 2)).toEqual([
      {
        matchday: 2, scheduledAt: '2026-10-10T18:00:00+02:00',
        home: 'BC Beispiel', away: OWN, total: { home: 4, away: 3 }, matchNumber: '12',
      },
    ]);
    expect(parseMatchday(load(matchdayPage(4)), 4)[0].total).toBeNull();
  });

  it('refuses the answer for another matchday and an unknown result', () => {
    expect(() => parseMatchday(load(matchdayPage(1)), 7)).toThrow('neue Form');
    const live = matchdayPage(1, [['12.09.2026 · 17:00', OWN, 'live', 'BC Beispiel', 1]]);
    expect(() => parseMatchday(load(live), 1)).toThrow('neue Form');
    expect(() => parseMatchday(load('<html></html>'), 1)).toThrow('neue Form');
  });

  it('reads a player list with number and name only', () => {
    expect(parseSquad(load(squadPage))).toEqual({
      men: [
        { rangCode: '1', name: 'Jan van den Muster' },
        { rangCode: '2', name: 'Olaf Test' },
      ],
      women: [{ rangCode: '1', name: 'Eva Probe' }],
    });
  });

  it('gives a home hall the known id', () => {
    const halls = parseHomeHalls(load(homePage()));
    expect(halls.get(`${OWN} 2027-01-17`)).toMatchObject({
      id: 'ludwig-wolker', postalCode: '45468', city: 'Mülheim an der Ruhr',
    });
    const other = parseHomeHalls(
      load(homePage({ hall: 'Westenergie Sporthalle, An den Sportstätten 6, 45468 Mülheim/Ruhr' })),
    );
    expect(other.get(`${OWN} 2027-01-17`)).toMatchObject({ id: 'westenergie' });
  });

  it('reads the games in the order of the app, with names and up to 5 sets', () => {
    const card = parseTickerCard(load(tickerPage()));
    expect(card).toMatchObject({
      matchday: 1, isHome: true, total: { home: 5, away: 2 },
      scheduledAt: '2026-09-12T17:00:00+02:00',
    });
    expect(card.disciplines.map((d: { code: string }) => d.code)).toEqual([
      '1HD', '2HD', 'DD', '1HE', '2HE', 'DE', 'GD',
    ]);
    expect(card.disciplines[2]).toEqual({
      code: 'DD', format: 'bl-7-11',
      homePlayers: ['Pia Blum', 'Ida Feld'], awayPlayers: ['Eva Rot', 'Ada Grün'],
      sets: [
        { home: 5, away: 11 }, { home: 12, away: 10 },
        { home: 8, away: 11 }, { home: 9, away: 11 },
      ],
      outcome: 'completed',
    });
  });

  it.each([
    ['a set that cannot be right', ['HE2', 'Berg, Kai', 'Quer, Udo', '11:10', '11:5', '11:5']],
    ['a game without its end', ['HE2', 'Berg, Kai', 'Quer, Udo', '11:5', '11:5']],
    ['a set after the end', ['HE2', 'Berg, Kai', 'Quer, Udo', ...WIN, '11:2']],
    ['a missing name', ['HD2', 'Berg, Kai', 'Quer, Udo|Lang, Bo', ...WIN]],
  ])('gives no scorecard for %s', (_, wrong) => {
    const games = CARD.map((g) => (g[0] === wrong[0] ? (wrong as Game) : g));
    expect(parseTickerCard(load(tickerPage({ games }))).disciplines).toBeNull();
  });

  it('reads a game without an opponent as a walkover', () => {
    const games = CARD.map((g): Game =>
      g[0] === 'HE2' ? ['HE2', 'Berg, Kai', '', '11:0', '11:0', '11:0'] : g,
    );
    const { disciplines } = parseTickerCard(load(tickerPage({ games })));
    expect(disciplines[4]).toMatchObject({
      homePlayers: ['Kai Berg'], awayPlayers: [''], sets: [], outcome: 'home_walkover_win',
    });
  });
});

describe('Bundesliga part of the data job', () => {
  const config = {
    gameDetails: true,
    homeHallsUrl: 'https://verein.example/',
    teams: [
      {
        teamId: 'bvm-1', league: 1, tablePage: '1-bundesliga', slug: '1-bv-muelheim',
        ticker: 'https://ticker.example/',
      },
    ],
  };
  const NOW = Date.parse('2026-12-29T12:00:00+01:00');
  let requests: { url: string; agent: string }[];
  let warnings: string[];
  /** Overrides by a part of the address. `null` is a page that fails. */
  let pages: Record<string, string | null>;

  const answer = (url: string): string | null => {
    const special = Object.keys(pages).find((part) => url.includes(part));
    if (special) return pages[special]!;
    if (url.includes('/1-bundesliga/')) return tablePage();
    const day = Number(url.match(/matchday=(\d+)/)?.[1]);
    if (day) return matchdayPage(day);
    if (url.includes('/mannschaft/')) return squadPage;
    if (url.includes('verein.example')) return homePage();
    if (url.includes('spt=1.')) return tickerPage();
    if (url.includes('spt=2.')) {
      return tickerPage({
        label: '2. Spieltag · Sa 10.10.2026 · 18:00', home: 'BC Beispiel', games: AWAY_CARD,
      });
    }
    return null;
  };

  const createSynced = () => ({
    ties: [] as Record<string, unknown>[],
    venues: [] as { id: string }[],
    opponents: {} as Record<string, unknown>,
    teams: [{ id: 'bvm-1', name: '1. BV Mülheim 1', scoringFormat: 'nrw-8-21', externalUrl: '' }],
    rosters: [
      { teamId: 'bvm-1', men: [{ name: 'Tom Weiß' }, { name: 'Lars Kern' }], women: [] },
    ],
    standings: [{ teamId: 'bvm-1', rows: [] as { teamName: string; isBvm: boolean }[], sourceUrl: '' }],
  });
  const run = async (stored: Tie[] = [], options = {}) => {
    const synced = createSynced();
    requests = [];
    await addBundesliga(synced, {
      config: { ...config, ...options },
      season: { id: '2026-27', shortLabel: '2026/27' },
      stored, openVenueId: 'offen', now: NOW, waitMs: 0,
    });
    return synced;
  };
  const store = (synced: { ties: unknown[] }, stored: Tie[] = []): Tie[] =>
    TieArraySchema.parse(mergeSyncedTies(stored, synced.ties, '2026/27').ties) as Tie[];

  beforeEach(() => {
    pages = {};
    requests = [];
    warnings = [];
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation((text) => void warnings.push(String(text)));
    // A page that fails is tried again after 2 and 10 seconds
    vi.stubGlobal('setTimeout', (fn: () => void, ms: number) => {
      if (ms < 15_000) queueMicrotask(fn);
      return 0;
    });
    vi.stubGlobal('fetch', async (url: string, init: { headers: Record<string, string> }) => {
      requests.push({ url, agent: init.headers['User-Agent'] ?? '' });
      const body = answer(url);
      return { ok: body !== null, status: body === null ? 503 : 200, headers: {}, text: async () => body ?? '' };
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('brings matches, results, names, table, halls and player lists', async () => {
    const synced = await run();
    const ties = store(synced);
    expect(warnings).toEqual([]);
    expect(ties.map((t) => [t.id, t.matchday, t.status, t.isHome, t.venueId])).toEqual([
      ['2026-27-bvm-1-m11', 1, 'completed', true, 'offen'],
      ['2026-27-bvm-1-m12', 2, 'completed', false, 'offen'],
      ['2026-27-bvm-1-m14', 4, 'scheduled', false, 'offen'],
      // The page of the club has another time for this match, but the same day
      ['2026-27-bvm-1-m15', 5, 'scheduled', true, 'ludwig-wolker'],
    ]);
    expect(ties[0]).toMatchObject({ homeTeamName: '1. BV Mülheim 1', opponentName: 'TV Musterstadt' });
    // The spelling of our own player list, so that one person has one record
    expect(ties[0]!.disciplines[0]!.homePlayers).toEqual(['Tom Weiß', 'Lars Kern']);
    expect(ties[0]!.officialHeadlineScore).toBeUndefined();
    expect(ties[2]!.disciplines.every((d) => d.outcome === 'pending')).toBe(true);
    // 5:2 gives 2 points, 3:4 gives 1
    expect(computeTeamRecord('bvm-1', ties)).toMatchObject({
      played: 2, wins: 1, losses: 1, leaguePointsFor: 3, matchesFor: 8, matchesAgainst: 6,
    });

    expect(synced.teams[0]).toMatchObject({
      scoringFormat: 'bl-7-11',
      externalUrl: 'https://www.badminton.de/bundesliga/mannschaft/1-bv-muelheim/',
    });
    expect(synced.standings[0]!.rows.filter((r) => r.isBvm).map((r) => r.teamName)).toEqual([
      '1. BV Mülheim 1',
    ]);
    expect(Object.keys(synced.opponents)).toEqual(['TV Musterstadt', 'BC Beispiel']);
    expect(synced.venues.map((v) => v.id)).toEqual(['ludwig-wolker']);
  });

  it('sends no name and no address of the owner', async () => {
    await run();
    expect(requests.length).toBeGreaterThan(0);
    expect([...new Set(requests.map((r) => r.agent))]).toEqual(['Club-Schedule-Sync/1.0']);
  });

  it('changes nothing in the second run and does not read the scorecards again', async () => {
    const first = store(await run());
    const synced = await run(first);
    const { updatedCount, addedCount } = mergeSyncedTies(first, synced.ties, '2026/27');
    expect([addedCount, updatedCount]).toEqual([0, 0]);
    expect(requests.filter((r) => r.url.includes('ticker.example'))).toEqual([]);
  });

  it.each([
    ['the table fails', { '/1-bundesliga/': null }],
    ['the table has a new form', { '/1-bundesliga/': tablePage({ heading: 'Neu' }) }],
    [
      'the numbers of the table do not fit',
      { '/1-bundesliga/': tablePage().replaceAll('<td>7:7</td>', '<td>9:7</td>') },
    ],
    ['a result has 8 games', { 'matchday=3': matchdayPage(3, [['25.10.2026 · 11:00', 'TV Musterstadt', '8:0', 'BC Beispiel', 13]]) }],
    ['our team is missing', { '/1-bundesliga/': tablePage({ teams: TEAMS.slice(0, 2) }) }],
    ['one matchday fails', { 'matchday=3': null }],
    ['a matchday is another one', { 'matchday=3': matchdayPage(1) }],
    [
      'the next season has started',
      { 'matchday=1': matchdayPage(1, [['11.09.2027 · 17:00', OWN, '-:-', 'BC Beispiel', 1]]) },
    ],
  ])('keeps the stored data and only warns when %s', async (_, broken) => {
    pages = broken;
    const synced = await run();
    expect(synced.ties).toEqual([]);
    expect(synced.standings[0]!.rows).toEqual([]);
    expect(warnings.join()).toContain('Die gespeicherten Daten bleiben.');
  });

  it.each([
    ['cannot be read', null],
    ['shows another match', tickerPage({ label: '4. Spieltag · Sa 12.09.2026 · 17:00' })],
    ['shows another day', tickerPage({ label: '1. Spieltag · So 13.09.2026 · 17:00' })],
    ['has another total', tickerPage({ games: AWAY_CARD })],
  ])('takes only the official total when the ticker %s', async (_, page) => {
    pages = { 'spt=1.': page };
    const [first, second] = store(await run());
    expect(first).toMatchObject({ status: 'completed', officialHeadlineScore: { home: 5, away: 2 } });
    expect(first!.disciplines.every((d) => d.outcome === 'pending')).toBe(true);
    expect(second!.disciplines.every((d) => d.outcome === 'completed')).toBe(true);
    expect(warnings.join()).toContain('1. Spieltag');
  });

  it('reads no scorecard when the switch is off', async () => {
    const [first] = store(await run([], { gameDetails: false }));
    expect(first!.officialHeadlineScore).toEqual({ home: 5, away: 2 });
    expect(requests.some((r) => r.url.includes('ticker.example'))).toBe(false);
  });

  it('waits for the end of a match that is still running', async () => {
    pages = {
      'matchday=1': matchdayPage(1, [['29.12.2026 · 11:00', OWN, '2:1', 'TV Musterstadt', 11]]),
    };
    const running = store(await run()).find((t) => t.matchday === 1);
    expect(running).toMatchObject({ status: 'scheduled' });
    expect(running!.officialHeadlineScore).toBeUndefined();
  });

  it('goes on without the halls and without a player list', async () => {
    pages = { 'verein.example': null, '/tv-musterstadt/': null };
    const synced = await run();
    expect(store(synced).map((t) => t.venueId)).toEqual(['offen', 'offen', 'offen', 'offen']);
    expect(Object.keys(synced.opponents)).toEqual(['BC Beispiel']);
    expect(warnings).toHaveLength(2);
  });
});

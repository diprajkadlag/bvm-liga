import path from 'node:path';
import { vi } from 'vitest';
import { summarizeTie } from '../../domain/aggregation';
import { SeasonCommentsSchema, TieArraySchema } from '../../domain/schemas';
import type { Tie } from '../../types/domain';

/**
 * A small dbv.turnier.de in memory for tests of the sync script. Nothing is
 * requested from the real site, and `disk` stands for `public/data`.
 */
type Disk = Map<string, string>;

/** For `vi.mock('node:fs')`: the script reads and writes `disk` instead of real files. */
export function memoryFs(actual: typeof import('node:fs'), disk: Disk) {
  const key = (filePath: unknown) =>
    String(filePath).replaceAll('\\', '/').split('/public/data/')[1] ?? '';
  const memory = {
    existsSync: (p: unknown) => disk.has(key(p)),
    readFileSync: (p: unknown) => {
      const text = disk.get(key(p));
      if (text === undefined) throw new Error(`ENOENT ${String(p)}`);
      return text;
    },
    writeFileSync: (p: unknown, text: string) => void disk.set(key(p), text),
    renameSync: (from: unknown, to: unknown) => {
      disk.set(key(to), disk.get(key(from)) ?? '');
      disk.delete(key(from));
    },
    mkdirSync: () => undefined,
  };
  return { ...actual, ...memory, default: { ...actual, ...memory } };
}

// --- Pages in the markup of dbv.turnier.de -------------------------------------

export const HOME_HALL_TEXT =
  '45468 Mülheim/Ruhr, Sporthalle, Ludwig-Wolker-Str. 35';
export const AWAY_HALL_TEXT =
  '46119 Oberhausen-Osterfeld, TH Friesenhügel, Kapellenstr. 84';

export const SCORE = {
  normal: (score: string) =>
    `<span class="score"><span>${score}</span></span>`,
  rerated: (score: string) =>
    `{<span class="score"><span>${score}</span></span>}`,
  homeWithoutPlay: (score: string) =>
    `[<span class="score"><span>${score}</span>  o.K.</span>]`,
  awayWithoutPlay: (score: string) =>
    `[<span class="score">o.K. <span>${score}</span></span>]`,
  struck: '<s></s>',
  none: '',
};

/** "Punkte*3" is a heading over three columns. */
function table(caption: string, headings: string, rows: string, cls = 'ruler') {
  const head = headings.split('|').map((text) => {
    const [label, columns] = text.split('*');
    return `<td${columns ? ` colspan="${columns}"` : ''}>${label}</td>`;
  });
  return `<table class="${cls}"><caption>${caption}</caption><thead><tr>${head.join('')}</tr></thead><tbody>${rows}</tbody></table>`;
}

interface MatchRow {
  id: number;
  /** "Sa 12.09.2026 18:00" */
  date: string;
  matchday?: number;
  home: string;
  away: string;
  score?: string;
  struck?: boolean;
  hall?: string;
  hasComment?: boolean;
}

function matchRow(m: MatchRow): string {
  const strike = (text: string) => (m.struck ? `<s>${text}</s>` : text);
  const [day, time] = m.date.split(/ (?=\d\d:\d\d$)/);
  const when = time ? `${day} <span class="time">${time}</span>` : m.date;
  return `<tr>
    <td></td>
    <td class="plannedtime" align="right">${strike(when)}</td>
    <td><a href="./draw.aspx?id=X&amp;draw=86">O19-N1 – O19-N1-KL – (065) Kreisliga Nord 1</a></td>
    <td align="right">${m.matchday ?? 1}</td><td align="right">H</td><td>22</td>
    <td class="nowrap" align="right"><a class="teamname" href="teammatch.aspx?id=X&amp;match=${m.id}">${strike(m.home)}</a></td>
    <td align="center">-</td>
    <td class="nowrap"><a class="teamname highlighted" href="teammatch.aspx?id=X&amp;match=${m.id}">${strike(m.away)}</a></td>
    <td>${m.score ?? SCORE.none}</td>
    <td><a href="matchcalendarhandler.ashx">Export Calendar</a></td>
    <td><a href="./location.aspx?id=X&amp;lid=573">${m.hall ?? HOME_HALL_TEXT}</a></td>
    <td>${m.hasComment ? '<img class="icon_comment" src="comment.png">' : ''}</td>
    <td></td><td></td><td></td><td></td><td></td>
  </tr>`;
}

export const matchPage = (rows: MatchRow[]) =>
  table(
    'Spiele Export Calendar',
    '|Spieltermin|Staffel|Spieltag|Runde|Nr|Heim|-|Gast|Ergebnis||Spielort|Status*5|',
    rows.map(matchRow).join(''),
    'ruler matches',
  );

export type ScorecardRow = [
  label: string,
  home: string[],
  away: string[],
  cell: string,
];

export function scorecardPage(rows: ScorecardRow[], note = ''): string {
  const players = (names: string[]) =>
    `<table><tbody>${names
      .map((n) => `<tr><td><a href="player.aspx?id=X">${n}</a></td></tr>`)
      .join('')}</tbody></table>`;
  return `<table>
    <tr><th>Spielaufgabe (Disziplin, Namen, Spielstand bei Aufgabe, Nichtantritt):</th><td>${note}</td></tr>
    <tr><th>weitere 'Besondere Vorkommnisse' lt. Original-Spielbericht:</th><td></td></tr>
  </table>
  ${table(
    'Spielübersicht',
    'Disziplin|Heimteam (01-0048-7)|-|Gastteam (01-0099-2)|Ergebnis',
    rows
      .map(
        ([label, home, away, cell]) =>
          `<tr><td>${label}</td><td align="right">${players(home)}</td><td align="center">-</td><td>${players(away)}</td><td>${cell}</td></tr>`,
      )
      .join(''),
    'ruler matches',
  )}`;
}

/** The site shows empty rows until a club enters the details. */
export const EMPTY_SCORECARD = scorecardPage(
  ['HD1', 'HD2', 'DD', 'HE1', 'HE2', 'HE3', 'DE', 'GD'].map(
    (label): ScorecardRow => [label, [], [], ''],
  ),
);

export const commentTable = (text: string) =>
  table(
    'Kommentar',
    '|Nachricht|Benutzer|Zeitpunkt Eintrag',
    `<tr><td></td><td>${text}</td><td><a href="member.aspx">Homberger TV</a></td><td>So 13.12.2026 <span class="time">18:25</span></td></tr>`,
  );

/** Row of the roster page. The site also shows player ID and birth year. */
const rosterRow = (rank: string, name: string, id: string, birthYear: number) =>
  `<tr><td>${rank}</td><td></td><td><a href="player.aspx?id=X">${name}</a></td><td></td><td>${id}</td><td>${birthYear}</td><td>ja</td><td></td><td></td></tr>`;

const rosterTable = (caption: string, rows: string) =>
  table(
    caption,
    'lfd. Nr.||Spieler||Spieler-ID|GJahr|Aktiv|Bemerkungen|Herkunftsverein',
    rows,
  );

export const ROSTER_PAGE = `<h3>Stammspieler</h3>
  ${rosterTable(
    'Herren',
    `<tr><th colspan="9">Hinrunde</th></tr>
    ${rosterRow('7-53', 'Alt, Erste Runde', '07-011111', 1971)}
    <tr><th colspan="9">Rückrunde</th></tr>
    ${rosterRow('7-55', 'Weber, Lukas', '07-012345', 1988)}
    ${rosterRow('7-60', 'von der Heide, Jan Paul', '07-023456', 1994)}`,
  )}
  ${rosterTable('Damen', rosterRow('7-31', 'Schulz, Laura', '07-034567', 2001))}
  <h3>Spieler aus anderen Mannschaften</h3>
  ${rosterTable('Herren', rosterRow('6-49', 'Ersatz, Max', '07-045678', 1979))}`;

const tableRow = (
  cls: string,
  [rank, name, played, pf, pa, w, d, l, mf, ma, sf, sa, bf, ba]: (
    | string
    | number
  )[],
) =>
  `<tr class="${cls}"><td>${rank}</td><td>${name}</td><td>${played}</td><td>${pf}</td><td>-</td><td>${pa}</td><td>${w}</td><td>${d}</td><td>${l}</td><td>${mf}</td><td>-</td><td>${ma}</td><td>${sf}</td><td>-</td><td>${sa}</td><td>${bf}</td><td>-</td><td>${ba}</td></tr>`;

export const TABLE_PAGE = table(
  'Tabelle O19-N1 – O19-N1-KL – (065) Kreisliga Nord 1',
  '||gespielt|Punkte*3|GEW|REM|VER|Spiele*3|Sätze*3|Spielpunkte*3',
  tableRow('promote', [1, '1. BV Mülheim 7', 1, 2, 0, 1, 0, 0, 5, 3, 11, 7, 330, 301]) +
    tableRow('', [2, 'Tbd. Osterfeld 2', 1, 0, 2, 0, 0, 1, 3, 5, 7, 11, 301, 330]),
);

/** Row of the club list. */
export const clubTeamRow = (id: number, name: string, group: string) =>
  `<tr><td><a href="team.aspx?id=X&amp;team=${id}">${name}</a></td><td>${group}</td><td>${HOME_HALL_TEXT}</td><td>12</td><td>8</td><td>4</td></tr>`;

/** An error page of the site. It also comes with status 200. */
export const EMPTY_PAGE = '<p>Es ist ein Fehler aufgetreten</p>';

export const H = ['Lukas Weber', 'Jan Paul von der Heide'];
export const HW = ['Laura Schulz', 'Anna Klein'];
export const G = ['Paul Gast', 'Tim Gast'];
export const GW = ['Eva Gast', 'Ida Gast'];

/** 5:3 for the home team. */
export const PLAYED_SCORECARD = scorecardPage([
  ['HD1', H, G, SCORE.normal('21-14</span> <span>21-16')],
  ['HD2', H, G, SCORE.normal('14-21</span> <span>16-21')],
  ['DD', HW, GW, SCORE.normal('21-14</span> <span>21-16')],
  ['HE1', [H[0]!], [G[0]!], SCORE.normal('21-14</span> <span>19-21</span> <span>21-18')],
  ['HE2', [H[1]!], [G[1]!], SCORE.normal('14-21</span> <span>16-21')],
  ['HE3', [H[1]!], [G[1]!], SCORE.normal('21-14</span> <span>21-16')],
  ['DE', [HW[0]!], [GW[0]!], SCORE.normal('14-21</span> <span>16-21')],
  ['GD', [H[0]!, HW[0]!], [G[0]!, GW[0]!], SCORE.normal('21-14</span> <span>21-16')],
]);

/** Played 4:4, but two disciplines were re-rated: officially {6-2} for the home team. */
export const RERATED_SCORECARD = scorecardPage(
  [
    ['HD1', H, G, SCORE.normal('11-21</span> <span>18-21')],
    ['HD2', H, G, SCORE.normal('21-12</span> <span>21-18')],
    ['DD', HW, GW, `${SCORE.normal('6-21</span> <span>12-21')} Umwertung gegen Gast`],
    ['HE1', [H[0]!], [G[0]!], SCORE.normal('21-12</span> <span>21-18')],
    ['HE2', [H[1]!], [G[1]!], SCORE.normal('21-14</span> <span>21-18')],
    ['HE3', [H[1]!], [G[1]!], SCORE.normal('21-11</span> <span>21-18')],
    ['DE', [HW[0]!], [GW[0]!], `${SCORE.normal('6-21</span> <span>10-21')} Umwertung gegen Gast`],
    ['GD', [H[0]!, HW[0]!], [G[0]!, GW[0]!], `${SCORE.normal('0-21</span> <span>0-21')} Aufgabe durch Heim`],
  ],
  'Mixed verletzungsbedingt nicht gespielt',
);

export const MINI_SCORECARD = scorecardPage([
  ['Doppel1', H, G, SCORE.normal('21-14</span> <span>21-16')],
  ['Doppel2', H, G, SCORE.normal('14-21</span> <span>16-21')],
  ['Einzel1', [H[0]!], [G[0]!], SCORE.normal('21-14</span> <span>21-16')],
  ['Einzel2', [H[1]!], [G[1]!], SCORE.normal('21-14</span> <span>21-16')],
  ['Einzel3', [HW[0]!], [GW[0]!], SCORE.normal('21-14</span> <span>21-16')],
  ['Einzel4', [HW[1]!], [GW[1]!], SCORE.normal('14-21</span> <span>16-21')],
]);

/** The rows of team 7. A test can take them, change one and build a new page. */
export const TEAM_7_MATCHES: MatchRow[] = [
  { id: 1, date: 'Sa 12.09.2026 18:00', home: '1. BV Mülheim 7', away: 'Tbd. Osterfeld 2', score: SCORE.normal('5-3') },
  { id: 2, date: 'Sa 26.09.2026 17:00', home: 'Gladbecker FC 6', away: '1. BV Mülheim 7', struck: true, score: SCORE.struck, hall: AWAY_HALL_TEXT },
  { id: 3, date: 'Sa 10.10.2026 18:00', home: '1. BV Mülheim 7', away: 'TV Werden 2', score: SCORE.homeWithoutPlay('8-0') },
  { id: 4, date: 'Sa 07.11.2026 15:00', home: 'BV RW Wesel 3', away: '1. BV Mülheim 7', score: SCORE.awayWithoutPlay('0-8') },
  { id: 5, date: 'Sa 05.12.2026 15:00', home: '1. BV Mülheim 7', away: 'VfB GW Mülheim 4', score: SCORE.rerated('6-2') },
  { id: 6, date: 'Sa 16.01.2027 17:00', matchday: 8, home: '1. BV Mülheim 7', away: 'Homberger TV 2', hasComment: true },
];

/** The match list of team 7, with changes to single matches. `null` removes a row. */
export const team7Page = (
  changes: Record<number, Partial<MatchRow> | null> = {},
) =>
  matchPage(
    TEAM_7_MATCHES.filter((m) => changes[m.id] !== null).map((m) => ({
      ...m,
      ...changes[m.id],
    })),
  );

const TEAM_7_ROW = clubTeamRow(107, '1. BV Mülheim 7', 'O19-N1 – O19-N1-KL – (065) Kreisliga Nord 1');
const TEAM_M1_ROW = clubTeamRow(201, '1. BV Mülheim M1', 'U19-N1 – U19-N1-BL – (M03) U19 Bezirksliga Nord 1');

export const clubPage = (rows: string[] = [TEAM_7_ROW, TEAM_M1_ROW]) =>
  table(
    '',
    'Mannschaft|Disziplin|Spielort|Spieler|Herren|Damen',
    rows.join(''),
    'clublist clubteams ruler',
  );

/** Each test can change a page before it runs the sync. */
function createOfficialSite() {
  return {
    clubTeams: clubPage(),
    rosters: { '107': ROSTER_PAGE, '201': ROSTER_PAGE } as Record<string, string>,
    matches: {
      '107': team7Page(),
      '201': matchPage([
        { id: 11, date: 'Sa 19.09.2026 11:00', home: '1. BV Mülheim M1', away: 'Bottroper BG M4', score: SCORE.normal('4-2') },
        { id: 12, date: 'So 04.10.2026 11:00', home: '1. BV Mülheim M1', away: 'TV Werden M1', score: SCORE.homeWithoutPlay('6-0') },
      ]),
    } as Record<string, string>,
    scorecards: {
      '1': PLAYED_SCORECARD,
      '5': RERATED_SCORECARD,
      '6': EMPTY_SCORECARD + commentTable('Verlegung auf 17 Uhr'),
      '11': MINI_SCORECARD,
    } as Record<string, string>,
    table: TABLE_PAGE,
    /** Page names that answer with HTTP 500. */
    failing: new Set<string>(),
    /** Page names that answer with HTTP 500 one time only. */
    failingOnce: new Set<string>(),
    /** Changes a complete page, for example to cut it. */
    change: (_page: string, html: string) => html,
    requested: [] as string[],
  };
}

export type OfficialSite = ReturnType<typeof createOfficialSite>;

function answer(site: OfficialSite, input: string | URL): Response {
  const url = new URL(String(input));
  const page = url.pathname.split('/').pop() ?? '';
  site.requested.push(`${page}${url.search}`);
  if (site.failing.has(page) || site.failingOnce.delete(page)) {
    return new Response('', { status: 500 });
  }
  const id = (name: string) => url.searchParams.get(name) ?? '';
  const content: Record<string, string | undefined> = {
    Save: '',
    'clubteams.aspx': site.clubTeams,
    'teamrankingplayers.aspx': site.rosters[id('tid')],
    'teammatches.aspx': site.matches[id('team')],
    'teammatch.aspx': site.scorecards[id('match')],
    'team.aspx': '<a href="../sport/draw.aspx?id=X&amp;draw=86">Tabelle</a>',
    'draw.aspx': site.table,
  };
  if (content[page] === undefined) return new Response('', { status: 404 });
  const html = `<!DOCTYPE html><html><body>${content[page]}</body></html>\r\n`;
  return new Response(site.change(page, html), {
    headers: { 'Set-Cookie': 'st=c=1; path=/' },
  });
}

/** Opens the site for one test. `disk` then has only the list of the seasons. */
export function openOfficialSite(disk: Disk): OfficialSite {
  const site = createOfficialSite();
  vi.stubEnv('SYNC_SOURCE_TYPE', '');
  vi.stubEnv('SYNC_SOURCE_URL', '');
  vi.stubGlobal('fetch', async (input: string | URL) => answer(site, input));
  const season = (id: string, status: string, tournamentId: string) => ({
    id,
    label: `Saison ${id.replace('-', '/')}`,
    shortLabel: id.replace('-', '/'),
    status,
    turnierDeConfig: { sourceType: 'dbv-turnier', tournamentId, clubId: '30' },
  });
  disk.clear();
  disk.set(
    'seasons.json',
    JSON.stringify([
      season('2025-26', 'archived', 'OLD'),
      season('2026-27', 'active', 'X'),
    ]),
  );
  return site;
}

/** Undoes `openOfficialSite` and `runSync`. */
export function closeOfficialSite() {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
}

/** Starts the script as `node scripts/sync-schedule.mjs <args>` and waits for its end. */
export async function runSync(...args: string[]) {
  vi.restoreAllMocks();
  const lines: string[] = [];
  const collect = (...parts: unknown[]) => void lines.push(parts.join(' '));
  vi.spyOn(console, 'log').mockImplementation(collect);
  vi.spyOn(console, 'warn').mockImplementation(collect);
  vi.spyOn(console, 'error').mockImplementation(collect);
  const exit = vi
    .spyOn(process, 'exit')
    .mockImplementation(() => undefined as never);
  const isDone = () =>
    exit.mock.calls.length > 0 ||
    lines.some((l) => /Atomar gespeichert|atomar aktualisiert|Keine Dateien geschrieben/.test(l));

  const argvBefore = process.argv;
  process.argv = [
    'node',
    path.resolve(process.cwd(), 'scripts/sync-schedule.mjs'),
    ...args,
  ];
  // The script waits between two pages, and longer before it tries a page again
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  try {
    vi.resetModules();
    // @ts-expect-error ESM Node script without .d.ts declaration
    await import('../../../scripts/sync-schedule.mjs');
    const deadline = performance.now() + 25_000;
    while (!isDone() && performance.now() < deadline) {
      await vi.advanceTimersByTimeAsync(150);
    }
  } finally {
    vi.useRealTimers();
    process.argv = argvBefore;
  }
  if (!isDone()) throw new Error(`Sync ohne Ende:\n${lines.join('\n')}`);
  return { exitCode: Number(exit.mock.calls[0]?.[0] ?? 0), lines };
}

/** Reads the files of the active season as the app does. */
export function readSeason(disk: Disk) {
  const readFile = (name: string): unknown =>
    JSON.parse(disk.get(`2026-27/${name}.json`) ?? 'null');
  const readTies = () => TieArraySchema.parse(readFile('ties')) as Tie[];
  const tieOf = (match: number): Tie => {
    const tie = readTies().find((t) => t.id.endsWith(`-m${match}`));
    if (!tie) throw new Error(`Spiel ${match} fehlt`);
    return tie;
  };
  const commentsOf = (match: number) =>
    SeasonCommentsSchema.parse(readFile('comments')).comments[tieOf(match).id];
  return { readFile, readTies, tieOf, commentsOf };
}

/** "5:3 win" */
export function scoreOf(tie: Tie): string {
  const { homeMatches, awayMatches, bvmOutcome } = summarizeTie(tie);
  return `${homeMatches}:${awayMatches} ${bvmOutcome}`;
}

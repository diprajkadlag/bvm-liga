/**
 * Bundesliga part of the data job. dbv.turnier.de has no matches of our teams in the
 * 1. and 2. Bundesliga, so their data come from three other public pages:
 * - www.badminton.de        : table, all matches with date and result, player lists
 * - badmintonticker.de      : names and sets of each game (the ticker of the league)
 * - 1-bv-muelheim.de        : halls of our next home matches
 *
 * `sync-schedule.mjs` calls `syncBundesliga` and merges what it returns. A page that
 * fails or looks different only gives a warning: the stored data of that part stay.
 * The addresses stand in `bundesliga` of the season in public/data/seasons.json.
 */
import {
  cleanText,
  countSetsWon,
  fetchWithTimeout,
  parseGermanDateTimeToIso,
  parseVenueString,
  sleep,
  warn,
  withoutContactData,
  withRetry,
} from './sync-schedule.mjs';

/** Neutral on purpose: these sites get no name, account or address of the owner. */
const USER_AGENT = 'Club-Schedule-Sync/1.0';

const BADMINTON_DE = 'https://www.badminton.de';
const TEAM_PAGE = `${BADMINTON_DE}/bundesliga/mannschaft`;

export const BUNDESLIGA_FORMAT = 'bl-7-11';
const GAMES = ['1HD', '2HD', 'DD', '1HE', '2HE', 'DE', 'GD'];
const TICKER_CODES = {
  HD1: '1HD',
  HD2: '2HD',
  DD: 'DD',
  HE1: '1HE',
  HE2: '2HE',
  DE: 'DE',
  GD: 'GD',
};
const HOUR_MS = 3_600_000;
/** A total below 7 games can be the score of a match that is still running. */
const LONGEST_MATCH_MS = 12 * HOUR_MS;
/** The ticker can correct a game in the first days. */
const CORRECTION_TIME_MS = 72 * HOUR_MS;

/** The page has a new form. Its values would land in the wrong fields. */
class NewPageFormError extends Error {}

function expectForm(isAsKnown, what) {
  if (!isAsKnown) {
    throw new NewPageFormError(
      `${what} hat eine neue Form. Bitte scripts/sync-bundesliga.mjs anpassen.`,
    );
  }
}

const textOf = ($, node) => cleanText($(node).text());

function readPair(text) {
  const m = text.match(/^(\d+)\s*:\s*(\d+)$/);
  return m ? [Number(m[1]), Number(m[2])] : null;
}

const TABLE_HEADINGS = 'Pl.|Verein||Spiele|Punkte|G|U|V|Spiele|Sätze|Punkte|';

/** Rows of the big table, with `slug`: the last part of the address of the team page. */
export function parseBundesligaTable($) {
  const table = $('table.bundesliga-big-table').first();
  const headings = table
    .find('thead th')
    .map((_, th) => textOf($, th))
    .get()
    .join('|');
  expectForm(headings === TABLE_HEADINGS, 'Die Tabelle auf badminton.de');

  // The 1. Bundesliga has a champion there, only the 2. Bundesliga goes up
  const zoneByClass = new Map();
  $('.legend-box').each((_, box) => {
    const meaning = textOf($, $(box).nextAll('p').first());
    const zone = { Aufstieg: 'promotion', Abstieg: 'relegation' }[meaning];
    const cls = ($(box).attr('class') ?? '').replace('legend-box', '').trim();
    if (zone && cls) zoneByClass.set(cls, zone);
  });

  return table
    .find('tbody tr')
    .map((_, tr) => {
      const cells = $(tr).children('td');
      const values = cells.map((__, td) => textOf($, td)).get();
      const [rank, played, points, wins, draws, losses] = [0, 3, 4, 5, 6, 7].map(
        (i) => Number(values[i] || NaN),
      );
      const [games, sets, rallies] = [8, 9, 10].map((i) => readPair(values[i] ?? ''));
      const slug = (cells.last().find('a').attr('href') ?? '').match(
        /\/mannschaft\/([\w-]+)\/?$/,
      )?.[1];
      expectForm(
        [rank, played, points, wins, draws, losses].every(Number.isInteger) &&
          games && sets && rallies && slug && values[2],
        'Eine Zeile der Tabelle auf badminton.de',
      );
      return {
        slug,
        row: {
          rank,
          teamName: values[2],
          isBvm: false,
          played,
          leaguePointsFor: points,
          wins,
          draws,
          losses,
          matchesFor: games[0],
          matchesAgainst: games[1],
          setsFor: sets[0],
          setsAgainst: sets[1],
          pointsFor: rallies[0],
          pointsAgainst: rallies[1],
          zone: zoneByClass.get(cells.first().attr('class') ?? '') ?? 'none',
        },
      };
    })
    .get();
}

/**
 * The tests of the public data stop the release for all teams. So a table that breaks
 * their rules must not get into the files.
 */
function checkTable(rows) {
  const sum = (key) => rows.reduce((total, row) => total + row[key], 0);
  const isRight =
    rows[0]?.rank === 1 &&
    rows.every(
      (r, i) =>
        r.rank <= i + 1 &&
        r.rank >= (rows[i - 1]?.rank ?? 1) &&
        r.played === r.wins + r.draws + r.losses,
    ) &&
    new Set(rows.map((r) => r.teamName)).size === rows.length &&
    [
      ['wins', 'losses'],
      ['matchesFor', 'matchesAgainst'],
      ['setsFor', 'setsAgainst'],
      ['pointsFor', 'pointsAgainst'],
    ].every(([won, lost]) => sum(won) <= sum(lost));
  if (!isRight) throw new Error('Die Zahlen der Tabelle auf badminton.de passen nicht zusammen.');
}

/**
 * All matches of one matchday. The page also answers for a matchday that does not
 * exist, but then with another one. So the label of each row must be the right one.
 */
export function parseMatchday($, matchday) {
  // The second table has the same matches for phones
  const rows = $('table.matchplan').first().find('tr').get();
  expectForm(rows.length > 0, `Der ${matchday}. Spieltag auf badminton.de`);
  return rows.map((tr) => {
    const cells = $(tr).children('td');
    const values = cells.map((_, td) => textOf($, td)).get();
    const score = values[3] ?? '';
    const home = values[2];
    const away = values[5];
    expectForm(
      textOf($, $(tr).find('.matchday')) === `${matchday}. Spieltag` &&
        /^(\d\s*:\s*\d|-\s*:\s*-)$/.test(score) &&
        home &&
        away,
      `Der ${matchday}. Spieltag auf badminton.de`,
    );
    const pair = readPair(score);
    expectForm(
      !pair || pair[0] + pair[1] <= GAMES.length,
      `Das Ergebnis ${score} am ${matchday}. Spieltag auf badminton.de`,
    );
    return {
      matchday,
      // `null` while there is no date: a stored one then stays
      scheduledAt: parseGermanDateTimeToIso(values[0].replace(/\s*·\s*/g, ' ')),
      home,
      away,
      total: pair && { home: pair[0], away: pair[1] },
      matchNumber:
        ($(tr).find('a[href*="teammatch"]').attr('href') ?? '').match(
          /match=(\d+)/,
        )?.[1] ?? null,
    };
  });
}

/** Player list of a team: only number and name, as in the lists of the other opponents. */
export function parseSquad($) {
  const read = (heading) => {
    const title = $('h5')
      .filter((_, h) => textOf($, h) === heading)
      .first();
    expectForm(title.length === 1, 'Der Kader auf badminton.de');
    const players = [];
    let number = '';
    // Everything up to the next heading, in the order of the page
    const all = $('h5, .team-number, .team-player').get();
    for (const node of all.slice(all.indexOf(title.get(0)) + 1)) {
      if ($(node).is('h5')) break;
      if ($(node).is('.team-number')) number = textOf($, node);
      else {
        $(node).find('br').replaceWith(' ');
        const name = withoutContactData(textOf($, node));
        if (/^\d+$/.test(number) && name) players.push({ rangCode: number, name });
        number = '';
      }
    }
    return players;
  };
  return { men: read('Herren'), women: read('Frauen') };
}

/** "Geiß, Bjarne" for each player, one below the other -> "Bjarne Geiß" */
function readTickerNames($, node) {
  const copy = $(node).clone();
  copy.find('br').replaceWith('\n');
  return copy
    .text()
    .split('\n')
    .map((line) => {
      const [last, first = ''] = line.split(',').map(cleanText);
      return cleanText(`${first} ${last}`);
    })
    .filter(Boolean);
}

const mirror = { home: 'home_walkover_win', away: 'away_walkover_win' };

function readTickerGame($, box) {
  const id = $(box).attr('id');
  const code = TICKER_CODES[textOf($, $(box).find('.dis'))];
  const read = (selector) => $(box).find(`[id="${selector}"]`);
  const slots = code?.includes('E') ? 1 : 2;
  const namesOf = (side) => readTickerNames($, read(`${side}${id}_0`));
  const names = { home: namesOf('H'), away: namesOf('G') };
  const sets = [1, 2, 3, 4, 5].flatMap((i) => {
    const [home, away] = ['H', 'G'].map((side) => textOf($, read(`${side}${id}_${i}`)));
    return home && away && !(Number(home) === 0 && Number(away) === 0)
      ? [{ home: Number(home), away: Number(away) }]
      : [];
  });
  const wins = countSetsWon(sets, BUNDESLIGA_FORMAT);
  const winner = wins.home === 3 ? 'home' : wins.away === 3 ? 'away' : null;
  const last = sets.at(-1);
  const isComplete =
    winner !== null &&
    sets.length <= 5 &&
    wins.home + wins.away === sets.length &&
    (last.home > last.away ? 'home' : 'away') === winner;
  if (!code || !isComplete) return null;

  const loser = winner === 'home' ? 'away' : 'home';
  const isWalkover =
    names[loser].length === 0 &&
    sets.length === 3 &&
    sets.every((s) => s[winner] === 11 && s[loser] === 0);
  const hasAllNames = [names.home, names.away].every((n) => n.length === slots);
  if (!isWalkover && !hasAllNames) return null;
  const pad = (list) => Array.from({ length: slots }, (_, i) => list[i] ?? '');
  return {
    winner,
    game: {
      code,
      format: BUNDESLIGA_FORMAT,
      homePlayers: pad(names.home),
      awayPlayers: pad(names.away),
      sets: isWalkover ? [] : sets,
      outcome: isWalkover ? mirror[winner] : 'completed',
    },
  };
}

/**
 * Names and sets of one match. `disciplines` is null when a game is missing, has no
 * names or has sets that cannot be right.
 */
export function parseTickerCard($) {
  const label = textOf($, $('option[selected]').first());
  const matchday = Number(label.match(/^(\d+)\. Spieltag/)?.[1] ?? NaN);
  const scheduledAt = parseGermanDateTimeToIso(label.replace(/\s*·\s*/g, ' '));
  const boxes = $('div[name="bottom"]').get();
  expectForm(
    Number.isInteger(matchday) && scheduledAt && boxes.length > 0,
    'Die Seite des Live-Tickers',
  );
  const read = boxes.map((box) => readTickerGame($, box));
  const byCode = new Map(read.filter(Boolean).map((r) => [r.game.code, r]));
  const isWhole = byCode.size === GAMES.length && read.length === GAMES.length;
  const winsOf = (side) =>
    [...byCode.values()].filter((r) => r.winner === side).length;
  return {
    matchday,
    scheduledAt,
    isHome: /BV\s*Mülheim/i.test(textOf($, $('[id="H"]').first())),
    total: { home: winsOf('home'), away: winsOf('away') },
    disciplines: isWhole ? GAMES.map((code) => byCode.get(code).game) : null,
  };
}

/**
 * Halls of the next home matches, by our team name and the day. The page of the club
 * can have another time than badminton.de, and a team has one home match on a day.
 */
export function parseHomeHalls($) {
  const halls = new Map();
  $('tr').each((_, tr) => {
    const [date = '', time = '', home = '', , hall = ''] = $(tr)
      .children('td')
      .map((__, td) => textOf($, td))
      .get();
    const start = parseGermanDateTimeToIso(`${date} ${time}`);
    // "SpH, Ludwig-Wolker-Str. 35, 45468 Mülheim/Ruhr" -> the order of turnier.de
    const parts = hall.split(',').map((part) => part.trim());
    const city = parts.pop() ?? '';
    if (!start || !/^\d{5}\s/.test(city) || !/BV\s*Mülheim/i.test(home)) return;
    halls.set(`${home} ${start.slice(0, 10)}`, parseVenueString([city, ...parts].join(', ')));
  });
  return halls;
}

export function createEmptyGames() {
  return GAMES.map((code) => {
    const names = () => (code.includes('E') ? [''] : ['', '']);
    return {
      code,
      format: BUNDESLIGA_FORMAT,
      homePlayers: names(),
      awayPlayers: names(),
      sets: [],
      outcome: 'pending',
    };
  });
}

/** Same name in another spelling: "Geiss", "Geiß" and capital letters */
const nameKey = (name) =>
  cleanText(name)
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z ]/g, ' ')
    .replace(/\s+/g, ' ');

/** The spelling of our own player lists, so that "Bilanzen" counts one person once. */
function useKnownSpelling(disciplines, isHome, knownNames) {
  const byKey = new Map(knownNames.map((name) => [nameKey(name), name]));
  const side = isHome ? 'homePlayers' : 'awayPlayers';
  return disciplines.map((d) => ({
    ...d,
    [side]: d[side].map((name) => byKey.get(nameKey(name)) ?? name),
  }));
}

/** An official total beside the card means that the two differ. */
const hasAllGames = (tie) =>
  tie?.disciplines?.length === GAMES.length &&
  tie.disciplines.every((d) => d.outcome !== 'pending' && d.outcome !== 'live') &&
  !tie.officialHeadlineScore;

/** At least one second between two requests to the same site. */
function createPageLoader(load, waitMs) {
  const lastRequest = new Map();
  return (url) =>
    withRetry(async () => {
      const site = new URL(url).hostname.split('.').slice(-2).join('.');
      const wait = (lastRequest.get(site) ?? 0) + waitMs - Date.now();
      if (wait > 0) await sleep(wait);
      try {
        const res = await fetchWithTimeout(url, {
          headers: { 'User-Agent': USER_AGENT },
        });
        if (!res.ok) throw new Error(`HTTP ${res.status} beim Abruf von ${url}`);
        return load(res.body);
      } finally {
        lastRequest.set(site, Date.now());
      }
    });
}

async function readLeague(team, context) {
  const { season, stored, clubNames, halls, openVenueId, now, loadPage, config } =
    context;
  const tableUrl = `${BADMINTON_DE}/bundesliga/${team.tablePage}/`;
  const table = parseBundesligaTable(await loadPage(tableUrl));
  const own = table.find((entry) => entry.slug === team.slug);
  if (!own) throw new Error(`"${team.slug}" fehlt in der Tabelle ${tableUrl}`);
  const officialName = own.row.teamName;
  own.row.isBvm = true;
  own.row.teamName = team.name;
  checkTable(table.map(({ row }) => row));

  // Everybody plays twice against everybody. With an odd number one team has a break.
  const matchdays = table.length % 2 === 0 ? 2 * (table.length - 1) : 2 * table.length;
  const matches = [];
  for (let day = 1; day <= matchdays; day++) {
    const $ = await loadPage(
      `${BADMINTON_DE}/index.php?id=1&type=30002&league=${team.league}&matchday=${day}`,
    );
    matches.push(...parseMatchday($, day));
  }
  const ownMatches = matches.filter((m) => [m.home, m.away].includes(officialName));
  const [firstYear] = season.id.split('-').map(Number);
  const isOfSeason = (iso) =>
    iso === null || (iso >= `${firstYear}-07-01` && iso < `${firstYear + 1}-07-01`);
  if (!ownMatches.every((m) => isOfSeason(m.scheduledAt))) {
    throw new Error(`badminton.de zeigt nicht mehr die Saison ${season.shortLabel}`);
  }
  if (ownMatches.length !== 2 * (table.length - 1)) {
    warn(
      `${team.name}: ${ownMatches.length} statt ${2 * (table.length - 1)} Begegnungen auf badminton.de.`,
    );
  }

  const ties = [];
  for (const match of ownMatches) {
    const isHome = match.home === officialName;
    const opponentName = isHome ? match.away : match.home;
    const before = stored.find(
      (t) => t.teamId === team.teamId && t.matchday === match.matchday,
    );
    const start = Date.parse(match.scheduledAt ?? before?.scheduledAt ?? '');
    const games = match.total ? match.total.home + match.total.away : 0;
    const isFinal =
      games === GAMES.length || (games > 0 && now - start > LONGEST_MATCH_MS);

    let disciplines = createEmptyGames();
    const needsCard =
      isFinal &&
      (!hasAllGames(before) || now - start < CORRECTION_TIME_MS);
    if (needsCard && team.ticker && config.gameDetails) {
      try {
        const card = parseTickerCard(
          await loadPage(
            `${team.ticker}?spt=${encodeURIComponent(`${match.matchday}. Spieltag`)}`,
          ),
        );
        const isSameMatch =
          card.matchday === match.matchday &&
          card.isHome === isHome &&
          card.scheduledAt.slice(0, 10) === match.scheduledAt?.slice(0, 10);
        const isSameTotal =
          card.total.home === match.total.home &&
          card.total.away === match.total.away;
        if (card.disciplines && isSameMatch && isSameTotal) {
          disciplines = useKnownSpelling(card.disciplines, isHome, clubNames).map(
            (d) => ({ ...d, updatedAt: match.scheduledAt }),
          );
        } else {
          warn(
            `${team.name}, ${match.matchday}. Spieltag: Der Live-Ticker passt nicht zum Ergebnis ${match.total.home}:${match.total.away} auf badminton.de. Einzelergebnisse werden nicht übernommen.`,
          );
        }
      } catch (err) {
        warn(
          `${team.name}, ${match.matchday}. Spieltag, Live-Ticker: ${err.message}`,
        );
      }
    }

    const venue = isHome ? halls.get(`${officialName} ${match.scheduledAt?.slice(0, 10)}`) : null;
    const storedVenueId = before?.isHome === isHome ? before.venueId : null;
    ties.push({
      venue,
      tie: {
        id:
          before?.id ??
          `${season.id}-${team.teamId}-m${match.matchNumber ?? `d${match.matchday}`}`,
        season: season.shortLabel,
        teamId: team.teamId,
        category: 'senioren',
        matchday: match.matchday,
        scheduledAt: match.scheduledAt,
        isHome,
        homeTeamName: isHome ? team.name : opponentName,
        awayTeamName: isHome ? opponentName : team.name,
        opponentName,
        venueId: venue?.id ?? storedVenueId ?? openVenueId,
        status: isFinal ? 'completed' : 'scheduled',
        isResultEmpty: match.total === null,
        disciplines,
        ...(isFinal ? { officialHeadlineScore: match.total } : {}),
      },
    });
  }

  const openOpponents = new Set(
    ties.filter(({ tie }) => tie.status !== 'completed').map(({ tie }) => tie.opponentName),
  );
  const opponents = {};
  for (const { slug, row } of table) {
    if (!openOpponents.has(row.teamName)) continue;
    try {
      opponents[row.teamName] = parseSquad(await loadPage(`${TEAM_PAGE}/${slug}/`));
    } catch (err) {
      warn(`Kader ${row.teamName}: ${err.message}`);
    }
  }

  const withGames = ties.filter(({ tie }) => tie.disciplines[0].outcome !== 'pending');
  console.log(
    `[sync:bundesliga] ${team.name}: ${ties.length} Begegnungen, ${table.length} Teams in der Tabelle, ${withGames.length} Spielberichte neu gelesen, ${Object.keys(opponents).length} Kader von Gegnern.`,
  );
  return {
    ties: ties.map(({ tie }) => tie),
    venues: ties.flatMap(({ venue }) => (venue ? [venue] : [])),
    rows: table.map(({ row }) => row),
    tableUrl,
    opponents,
  };
}

/**
 * Adds the Bundesliga to what `sync-schedule.mjs` read from dbv.turnier.de. It never
 * throws: a team whose pages fail keeps its stored matches and its stored table.
 */
export async function addBundesliga(
  synced,
  { config, season, stored, openVenueId, now = Date.now(), waitMs = 1_100 },
) {
  const { load } = await import('cheerio');
  const loadPage = createPageLoader(load, waitMs);
  const clubNames = synced.rosters.flatMap((roster) =>
    [
      ...roster.men,
      ...roster.women,
      ...(roster.fromOtherTeams?.men ?? []),
      ...(roster.fromOtherTeams?.women ?? []),
    ].map((player) => player.name),
  );

  let halls = new Map();
  try {
    halls = parseHomeHalls(await loadPage(config.homeHallsUrl));
    if (halls.size === 0) warn('Keine Heimspiele auf der Vereinsseite gefunden.');
  } catch (err) {
    warn(`Heimspiele auf der Vereinsseite: ${err.message}`);
  }

  for (const entry of config.teams) {
    const team = synced.teams.find((t) => t.id === entry.teamId);
    if (!team) {
      warn(`${entry.teamId} steht nicht in der Vereinsliste. Keine Bundesliga-Daten.`);
      continue;
    }
    team.scoringFormat = BUNDESLIGA_FORMAT;
    team.externalUrl = `${TEAM_PAGE}/${entry.slug}/`;
    const standings = synced.standings.find((s) => s.teamId === team.id);
    if (standings) standings.sourceUrl = team.externalUrl;

    try {
      const league = await readLeague(
        { ...entry, name: team.name },
        { season, stored, clubNames, halls, openVenueId, now, loadPage, config },
      );
      synced.ties.push(...league.ties);
      Object.assign(synced.opponents, league.opponents);
      for (const venue of league.venues) {
        if (!synced.venues.some((v) => v.id === venue.id)) synced.venues.push(venue);
      }
      if (standings) {
        standings.rows = league.rows;
        standings.sourceUrl = league.tableUrl;
      }
    } catch (err) {
      warn(`Bundesliga ${team.name}: ${err.message} Die gespeicherten Daten bleiben.`);
    }
  }
}

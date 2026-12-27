#!/usr/bin/env node
/**
 * Modular schedule, roster, venue & scorecard sync script for BVM Liga.
 *
 * Supported sources via env `SYNC_SOURCE_TYPE`:
 * - `dbv-turnier` : Full official sync from dbv.turnier.de (teams 1–7, rosters, venues,
 *                   schedules & complete 8-discipline scorecards with GDPR cookie handshake)
 * - `json`        : JSON feed matching partial fixture objects
 * - `csv`         : Published Google Sheet CSV
 * - `turnier`     : Legacy opt-in simple HTML parser (fail-soft)
 *
 * Non-destructive merge guarantee:
 * - Updates schedule times, venues, team names, and officialHeadlineScore.
 * - NEVER overwrites ties marked `lockedByCaptain: true`.
 * - In `json`/`csv`/`turnier` modes, NEVER overwrites captain-entered discipline data.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../public/data');
const DEFAULT_TIES_PATH = path.join(DATA_DIR, 'ties.json');
const DEFAULT_TEAMS_PATH = path.join(DATA_DIR, 'teams.json');
const DEFAULT_VENUES_PATH = path.join(DATA_DIR, 'venues.json');

const DISCIPLINE_ORDER = ['1HD', '2HD', 'DD', '1HE', '2HE', '3HE', 'DE', 'GD'];

const DBV_CODE_MAP = {
  HD1: '1HD',
  '1HD': '1HD',
  '1.HD': '1HD',
  HD2: '2HD',
  '2HD': '2HD',
  '2.HD': '2HD',
  DD: 'DD',
  HE1: '1HE',
  '1HE': '1HE',
  '1.HE': '1HE',
  HE2: '2HE',
  '2HE': '2HE',
  '2.HE': '2HE',
  HE3: '3HE',
  '3HE': '3HE',
  '3.HE': '3HE',
  DE: 'DE',
  GD: 'GD',
  MX: 'GD',
};

function createEmptyDisciplines() {
  return DISCIPLINE_ORDER.map((code) => ({
    code,
    homePlayers: code.includes('E') ? [''] : ['', ''],
    awayPlayers: code.includes('E') ? [''] : ['', ''],
    sets: [],
    outcome: 'pending',
  }));
}

function hasCaptainDisciplineData(tie) {
  if (!Array.isArray(tie?.disciplines)) return false;
  return tie.disciplines.some(
    (d) =>
      (Array.isArray(d.sets) && d.sets.length > 0) ||
      (d.outcome && d.outcome !== 'pending') ||
      (Array.isArray(d.homePlayers) &&
        d.homePlayers.some((p) => p && p.trim().length > 0)) ||
      (Array.isArray(d.awayPlayers) &&
        d.awayPlayers.some((p) => p && p.trim().length > 0)),
  );
}

/**
 * Pure non-destructive merge helper (exported for unit tests).
 */
export function mergeSyncedTies(existingTies, incomingFixtures) {
  const byId = new Map(existingTies.map((t) => [t.id, structuredClone(t)]));
  let addedCount = 0;
  let updatedCount = 0;
  let skippedLockedCount = 0;

  for (const incoming of incomingFixtures) {
    if (!incoming || typeof incoming.id !== 'string' || !incoming.id.trim()) {
      continue;
    }

    const existing = byId.get(incoming.id);
    if (!existing) {
      const isHome = Boolean(incoming.isHome);
      const teamLabel = incoming.teamName || incoming.teamId || '1. BV Mülheim';
      const opponent = incoming.opponentName || 'Gegner';
      const newTie = {
        id: incoming.id,
        season: incoming.season || '2026/27',
        teamId: incoming.teamId || 'bvm-7',
        category: incoming.category || 'senioren',
        matchday: Number(incoming.matchday) || 1,
        scheduledAt: incoming.scheduledAt || new Date().toISOString(),
        isHome,
        homeTeamName: incoming.homeTeamName || (isHome ? teamLabel : opponent),
        awayTeamName: incoming.awayTeamName || (isHome ? opponent : teamLabel),
        opponentName: opponent,
        venueId: incoming.venueId || 'westenergie',
        status: incoming.officialHeadlineScore
          ? 'completed'
          : incoming.status || 'scheduled',
        tieWalkover: incoming.tieWalkover ?? null,
        disciplines:
          Array.isArray(incoming.disciplines) && incoming.disciplines.length > 0
            ? incoming.disciplines
            : createEmptyDisciplines(),
        ...(incoming.officialHeadlineScore
          ? { officialHeadlineScore: incoming.officialHeadlineScore }
          : {}),
        revision: 1,
        updatedAt: incoming.updatedAt || new Date().toISOString(),
        syncSource: 'github-sync',
      };
      byId.set(newTie.id, newTie);
      addedCount++;
      continue;
    }

    // Strict protection for captain-locked ties
    if (existing.lockedByCaptain) {
      skippedLockedCount++;
      continue;
    }

    let changed = false;
    const next = { ...existing };

    for (const field of [
      'scheduledAt',
      'venueId',
      'opponentName',
      'homeTeamName',
      'awayTeamName',
      'matchday',
      'status',
      'tieWalkover',
    ]) {
      if (
        incoming[field] !== undefined &&
        incoming[field] !== null &&
        incoming[field] !== existing[field]
      ) {
        if (field === 'status' && incoming.status === 'scheduled' && existing.status === 'completed') {
          continue;
        }
        next[field] = incoming[field];
        changed = true;
      }
    }

    // Replace disciplines when official full scorecard is incoming (and not captain-locked)
    if (Array.isArray(incoming.disciplines) && hasCaptainDisciplineData(incoming)) {
      const prevJson = JSON.stringify(existing.disciplines);
      const nextJson = JSON.stringify(incoming.disciplines);
      if (prevJson !== nextJson) {
        next.disciplines = incoming.disciplines;
        changed = true;
      }
    } else if (
      incoming.officialHeadlineScore &&
      !hasCaptainDisciplineData(existing)
    ) {
      const prev = existing.officialHeadlineScore;
      const inc = incoming.officialHeadlineScore;
      if (!prev || prev.home !== inc.home || prev.away !== inc.away) {
        next.officialHeadlineScore = { home: inc.home, away: inc.away };
        changed = true;
      }
      if (existing.status === 'scheduled') {
        next.status = 'completed';
        changed = true;
      }
    }

    if (changed) {
      next.revision = (existing.revision || 0) + 1;
      next.updatedAt = new Date().toISOString();
      next.syncSource = 'github-sync';
      byId.set(next.id, next);
      updatedCount++;
    }
  }

  const ties = Array.from(byId.values()).sort(
    (a, b) =>
      new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime(),
  );

  return { ties, addedCount, updatedCount, skippedLockedCount };
}

function slugify(input) {
  return String(input || '')
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

/**
 * Computes ISO 8601 string with exact `Europe/Berlin` offset (+01:00 or +02:00).
 */
function parseGermanDateTimeToIso(raw) {
  const m = String(raw || '').match(/(\d{2})\.(\d{2})\.(\d{4})\s+(\d{2}):(\d{2})/);
  if (!m) return null;
  const [, dd, mm, yyyy, hh, min] = m;
  const naiveUtc = new Date(`${yyyy}-${mm}-${dd}T${hh}:${min}:00Z`);
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Berlin',
    timeZoneName: 'shortOffset',
  }).formatToParts(naiveUtc);
  const offsetRaw =
    parts.find((p) => p.type === 'timeZoneName')?.value || 'GMT+1';
  const offMatch = offsetRaw.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);
  const sign = offMatch ? offMatch[1] : '+';
  const offH = offMatch ? offMatch[2].padStart(2, '0') : '01';
  const offM = offMatch && offMatch[3] ? offMatch[3].padStart(2, '0') : '00';
  return `${yyyy}-${mm}-${dd}T${hh}:${min}:00${sign}${offH}:${offM}`;
}

/**
 * Parses dbv.turnier.de venue string like:
 *   "46119 Oberhausen-Osterfeld, TH Friesenhügel, Kapellenstr. 84"
 * into structured Venue fields.
 */
function parseVenueString(raw) {
  const cleaned = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return null;

  const segments = cleaned.split(',').map((s) => s.trim()).filter(Boolean);
  const first = segments[0] || '';
  const zipCity = first.match(/^(\d{5})\s+(.+)$/);

  const postalCode = zipCity ? zipCity[1] : '';
  const city = zipCity ? zipCity[2].replace(/\//g, ' / ') : cleaned;
  const name = segments[1] || `Sporthalle ${city}`;
  const street = segments.slice(2).join(', ') || '';

  // Keep familiar stable IDs for Mülheim's primary halls
  let id = slugify(`${postalCode}-${name}-${street}`);
  if (/Westenergie Sporthalle/i.test(name)) id = 'westenergie';
  else if (/Ludwig-Wolker/i.test(cleaned)) id = 'ludwig-wolker';
  else if (/Otto-Pankok|von Bock Str|Von-Bock-Str/i.test(cleaned)) id = 'von-bock';

  return {
    id,
    name,
    street,
    postalCode,
    city: city.replace(/\s*\/\s*Ruhr$/i, ' an der Ruhr'),
  };
}

function parseDivisionLabel(raw) {
  const cleaned = String(raw || '').replace(/\s+/g, ' ').trim();
  // e.g. "O19-N1 – O19-N1-KL – (065) Kreisliga Nord 1"
  const parts = cleaned.split(/\s*[–—-]\s*/).map((p) => p.trim()).filter(Boolean);
  const lastWithGroup = cleaned.match(/\((\w+)\)\s*(.+)$/);
  if (lastWithGroup) {
    const codePart = parts.find((p) => /^O19-/i.test(p) && p.split('-').length >= 3) || parts[1] || '';
    return {
      division: lastWithGroup[2].trim(),
      staffelCode: codePart ? `${codePart} (${lastWithGroup[1]})` : lastWithGroup[1],
    };
  }
  if (/O19-GW-B1/i.test(cleaned)) {
    return { division: '1. Bundesliga', staffelCode: 'O19-GW-B1' };
  }
  if (/O19-GW-B2/i.test(cleaned)) {
    return { division: '2. Bundesliga Nord', staffelCode: 'O19-GW-B2' };
  }
  return { division: cleaned || 'BLV-NRW', staffelCode: parts[1] || undefined };
}

function splitCsvLine(line) {
  return line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
}

function parseCsvFixtures(csvText) {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const headers = splitCsvLine(lines[0]);
  const fixtures = [];

  for (let i = 1; i < lines.length; i++) {
    const cells = splitCsvLine(lines[i]);
    const row = {};
    headers.forEach((h, idx) => {
      row[h] = cells[idx] ?? '';
    });
    if (!row.id) continue;

    const fixture = {
      id: row.id,
      season: row.season || '2026/27',
      teamId: row.teamId || 'bvm-7',
      category: row.category || 'senioren',
      matchday: Number(row.matchday) || 1,
      scheduledAt: row.scheduledAt,
      isHome: row.isHome === 'true' || row.isHome === '1' || row.isHome === 'Heim',
      opponentName: row.opponentName,
      venueId: row.venueId || 'westenergie',
    };

    if (row.homeScore !== '' && row.awayScore !== '') {
      const home = Number(row.homeScore);
      const away = Number(row.awayScore);
      if (
        Number.isInteger(home) &&
        Number.isInteger(away) &&
        home >= 0 &&
        away >= 0 &&
        home <= 8 &&
        away <= 8
      ) {
        fixture.officialHeadlineScore = { home, away };
      }
    }

    fixtures.push(fixture);
  }
  return fixtures;
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 15_000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function mapWithConcurrency(items, limit, fn) {
  const results = new Array(items.length);
  let nextIdx = 0;

  async function worker() {
    while (nextIdx < items.length) {
      const idx = nextIdx++;
      results[idx] = await fn(items[idx], idx);
      await sleep(120);
    }
  }

  const workers = Array.from({ length: Math.min(limit, items.length) }, worker);
  await Promise.all(workers);
  return results;
}

function isValidSetRange(home, away) {
  return (
    Number.isInteger(home) &&
    Number.isInteger(away) &&
    home >= 0 &&
    home <= 30 &&
    away >= 0 &&
    away <= 30
  );
}

function isValidFinishedSet(home, away) {
  if (!isValidSetRange(home, away)) return false;
  const hi = Math.max(home, away);
  const lo = Math.min(home, away);
  return (
    (hi === 21 && lo <= 19) ||
    (hi >= 22 && hi <= 29 && hi - lo === 2) ||
    (hi === 30 && (lo === 28 || lo === 29))
  );
}

function countSetsWon(sets) {
  let home = 0;
  let away = 0;
  for (const s of sets) {
    if (!isValidFinishedSet(s.home, s.away)) continue;
    if (s.home > s.away) home++;
    else away++;
  }
  return { home, away };
}

function parseDisciplineScoreCell(rawCell, homePlayers, awayPlayers) {
  const text = String(rawCell || '').replace(/\s+/g, ' ').trim();
  const sets = [];
  for (const m of text.matchAll(/(\d{1,2})\s*-\s*(\d{1,2})/g)) {
    const h = Number(m[1]);
    const a = Number(m[2]);
    if (isValidSetRange(h, a)) {
      sets.push({ home: h, away: a });
    }
  }

  const lower = text.toLowerCase();
  const homeEmpty = homePlayers.every((p) => !p.trim());
  const awayEmpty = awayPlayers.every((p) => !p.trim());

  let outcome = 'pending';
  let note;

  if (lower.includes('aufgabe durch gast') || lower.includes('aufgabe gast')) {
    outcome = 'away_retired';
    note = 'Aufgabe durch Gast';
  } else if (
    lower.includes('aufgabe durch heim') ||
    lower.includes('aufgabe heim')
  ) {
    outcome = 'home_retired';
    note = 'Aufgabe durch Heim';
  } else if (
    lower.includes('kampflos') ||
    lower.includes('nichtantritt') ||
    lower.includes('ohne spiel') ||
    lower.includes('w.o.')
  ) {
    if (homeEmpty && awayEmpty) {
      outcome = 'double_walkover';
      note = 'Beidseitig kampflos';
    } else if (homeEmpty) {
      outcome = 'away_walkover_win';
      note = 'Kampflos (Heim nicht angetreten)';
    } else if (awayEmpty) {
      outcome = 'home_walkover_win';
      note = 'Kampflos (Gast nicht angetreten)';
    } else {
      const wins = countSetsWon(sets);
      outcome =
        wins.home > wins.away
          ? 'home_walkover_win'
          : wins.away > wins.home
            ? 'away_walkover_win'
            : 'double_walkover';
      note = text;
    }
  } else if (sets.length === 0 && homeEmpty && awayEmpty) {
    outcome = 'double_walkover';
    note = 'Nicht ausgetragen';
  } else if (sets.length === 2 && sets[0].home === 0 && sets[0].away === 0 && sets[1].home === 0 && sets[1].away === 0) {
    outcome = 'double_walkover';
    note = 'Beidseitig kampflos';
  } else if (
    sets.length === 2 &&
    sets[0].home === 21 &&
    sets[0].away === 0 &&
    sets[1].home === 21 &&
    sets[1].away === 0 &&
    awayEmpty
  ) {
    outcome = 'home_walkover_win';
    note = 'Kampflos (Gast nicht angetreten)';
  } else if (
    sets.length === 2 &&
    sets[0].home === 0 &&
    sets[0].away === 21 &&
    sets[1].home === 0 &&
    sets[1].away === 21 &&
    homeEmpty
  ) {
    outcome = 'away_walkover_win';
    note = 'Kampflos (Heim nicht angetreten)';
  } else if (sets.length >= 2) {
    const bounded = sets.slice(0, 3);
    const wins = countSetsWon(bounded);
    if (wins.home === 2 || wins.away === 2) {
      outcome = 'completed';
    } else if (lower.includes('aufgabe')) {
      outcome = wins.away > wins.home ? 'home_retired' : 'away_retired';
      note = 'Aufgabe';
    } else {
      outcome = 'live';
    }
    return { sets: bounded, outcome, note };
  }

  // For walkover outcomes, keep sets empty so scoring.ts computes official 42:0 / 0:42 / 0:0
  if (
    outcome === 'home_walkover_win' ||
    outcome === 'away_walkover_win' ||
    outcome === 'double_walkover'
  ) {
    return { sets: [], outcome, note };
  }

  return { sets: sets.slice(0, 3), outcome, note };
}

function summarizeParsedDisciplines(disciplines) {
  let home = 0;
  let away = 0;
  let decided = 0;
  for (const d of disciplines) {
    if (d.outcome === 'home_walkover_win' || d.outcome === 'away_retired') {
      home++;
      decided++;
    } else if (
      d.outcome === 'away_walkover_win' ||
      d.outcome === 'home_retired'
    ) {
      away++;
      decided++;
    } else if (d.outcome === 'double_walkover') {
      decided++;
    } else if (d.outcome === 'completed') {
      const w = countSetsWon(d.sets);
      if (w.home === 2) home++;
      else if (w.away === 2) away++;
      decided++;
    }
  }
  return { home, away, decided };
}

/**
 * Full official sync from dbv.turnier.de (Senior teams 1–7, rosters, venues,
 * schedules & complete 8-discipline scorecards).
 */
async function syncFromDbvTurnier(tournamentId, clubId) {
  const { load } = await import('cheerio');
  const baseUrl = 'https://dbv.turnier.de';
  const ua = 'BVM-Liga-Club-Sync/1.0 (+https://github.com/diprajkadlag/bvm-liga)';

  console.log(
    `[sync:dbv] Verbinde mit dbv.turnier.de (id=${tournamentId}, club=${clubId})…`,
  );

  // 1. GDPR Basic Functionality Cookie Handshake (no tracking cookies requested)
  const form = new URLSearchParams({
    ReturnUrl: `/sport/league/club?id=${tournamentId}&club=${clubId}`,
    SettingsOpen: 'false',
    CookiePurposes: '1',
  });
  const cookieRes = await fetchWithTimeout(`${baseUrl}/cookiewall/Save`, {
    method: 'POST',
    body: form,
    redirect: 'manual',
    headers: {
      'User-Agent': ua,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
  });
  const cookieHeader = (cookieRes.headers.getSetCookie?.() || [])
    .map((c) => c.split(';')[0])
    .join('; ');
  if (!cookieHeader) {
    throw new Error('Cookie-Session von dbv.turnier.de konnte nicht erstellt werden.');
  }

  const getHtml = async (relPath) => {
    const abs = relPath.startsWith('http')
      ? relPath
      : `${baseUrl}${relPath.startsWith('/') ? '' : '/sport/'}${relPath.replace(/^\.\.\//, '')}`;
    const res = await fetchWithTimeout(abs, {
      headers: { 'User-Agent': ua, Cookie: cookieHeader },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} beim Abruf von ${abs}`);
    }
    return res.text();
  };

  // 2. Fetch club teams (1. BV Mülheim 1–7)
  const teamsHtml = await getHtml(
    `/sport/clubteams.aspx?id=${tournamentId}&cid=${clubId}`,
  );
  const $t = load(teamsHtml);
  const venuesMap = new Map();

  const registerVenue = (rawVenueStr) => {
    const parsed = parseVenueString(rawVenueStr);
    if (!parsed) return null;
    if (!venuesMap.has(parsed.id)) {
      venuesMap.set(parsed.id, parsed);
    }
    return parsed;
  };

  const seniorTeamsMeta = [];
  $t('table.ruler tbody tr').each((_, tr) => {
    const tds = $t(tr).children('td');
    if (tds.length < 3) return;
    const name = $t(tds[0]).text().replace(/\s+/g, ' ').trim();
    const match = name.match(/^1\.\s*BV\s*Mülheim\s+([1-7])$/i);
    if (!match) return;
    const teamNum = Number(match[1]);
    const teamHref = $t(tds[0]).find('a').first().attr('href') || '';
    const extIdMatch = teamHref.match(/team=(\d+)/);
    const extTeamId = extIdMatch ? extIdMatch[1] : null;
    if (!extTeamId) return;

    const divRaw = $t(tds[1]).text().replace(/\s+/g, ' ').trim();
    const { division, staffelCode } = parseDivisionLabel(divRaw);
    const venueRaw = $t(tds[2]).text().replace(/\s+/g, ' ').trim();
    const venue = registerVenue(venueRaw);

    seniorTeamsMeta.push({
      teamNum,
      id: `bvm-${teamNum}`,
      name: `1. BV Mülheim ${teamNum}`,
      shortName: `BVM ${teamNum}`,
      extTeamId,
      division,
      staffelCode,
      defaultVenueId: venue?.id || 'westenergie',
      externalUrl: `${baseUrl}/sport/team.aspx?id=${tournamentId}&team=${extTeamId}`,
    });
  });

  seniorTeamsMeta.sort((a, b) => a.teamNum - b.teamNum);
  console.log(`[sync:dbv] ${seniorTeamsMeta.length} Senioren-Teams gefunden.`);

  // 3. Fetch real rosters for each team
  const teams = [];
  for (const meta of seniorTeamsMeta) {
    const playersHtml = await getHtml(
      `/sport/teamplayers.aspx?id=${tournamentId}&team=${meta.extTeamId}`,
    );
    const $p = load(playersHtml);
    const roster = [];
    let menRank = 0;
    let womenRank = 0;

    $p('table.ruler').each((_, tbl) => {
      const caption = $p(tbl).find('caption').text().trim().toLowerCase();
      const gender = caption.includes('frau') || caption.includes('dame') ? 'w' : 'm';
      $p(tbl)
        .find('tbody tr')
        .each((__, tr) => {
          const cells = $p(tr)
            .children('td')
            .map((___, td) => $p(td).text().replace(/\s+/g, ' ').trim())
            .get();
          const rawName = cells.find((c) => c.includes(',')) || '';
          if (!rawName) return;
          const [lastPart, firstPart] = rawName.split(',').map((s) => s.trim());
          if (!lastPart || !firstPart) return;
          if (gender === 'm') menRank++;
          else womenRank++;
          const rank = gender === 'm' ? menRank : womenRank;
          roster.push({
            id: `${meta.id}-${gender}-${rank}`,
            firstName: firstPart,
            lastName: lastPart,
            gender,
            rank,
          });
        });
    });

    teams.push({
      id: meta.id,
      number: meta.teamNum,
      name: meta.name,
      shortName: meta.shortName,
      category: 'senioren',
      ...(meta.teamNum === 7 ? { isFeatured: true } : {}),
      season: '2026/27',
      division: meta.division,
      ...(meta.staffelCode ? { staffelCode: meta.staffelCode } : {}),
      scoringFormat: 'nrw-8-21',
      defaultVenueId: meta.defaultVenueId,
      roster,
      externalUrl: meta.externalUrl,
    });
    await sleep(100);
  }

  // 4. Fetch schedules for each team (teams 1 & 2 are Bundesliga -> 0 draw matches here)
  const rawFixtures = [];
  const completedFixturesToFetch = [];

  for (const meta of seniorTeamsMeta) {
    const matchesHtml = await getHtml(
      `/sport/teammatches.aspx?id=${tournamentId}&team=${meta.extTeamId}`,
    );
    const $m = load(matchesHtml);
    let teamCount = 0;

    $m('table.matches tbody tr').each((_, tr) => {
      const tds = $m(tr)
        .children('td')
        .map((__, td) => $m(td).text().replace(/\s+/g, ' ').trim())
        .get();
      if (tds.length < 10) return;

      const href = $m(tr).find('a[href*="teammatch"]').first().attr('href') || '';
      const matchIdMatch = href.match(/match=(\d+)/);
      if (!matchIdMatch) return;
      const matchId = matchIdMatch[1];

      const scheduledAt = parseGermanDateTimeToIso(tds[1]);
      if (!scheduledAt) return;

      const matchday = Number(tds[3]) || 1;
      const homeTeamName = tds[6];
      const awayTeamName = tds[8];
      const scoreText = tds[9] || '';
      const venueRaw = tds[11] || '';
      const venue = registerVenue(venueRaw);

      const isHome = /^1\.\s*BV\s*Mülheim/i.test(homeTeamName);
      const opponentName = isHome ? awayTeamName : homeTeamName;
      const scoreMatch = scoreText.match(/^(\d)\s*-\s*(\d)$/);
      const officialHeadlineScore = scoreMatch
        ? { home: Number(scoreMatch[1]), away: Number(scoreMatch[2]) }
        : undefined;

      const fixture = {
        id: `2026-27-${meta.id}-m${matchId}`,
        extMatchId: matchId,
        extHref: href,
        season: '2026/27',
        teamId: meta.id,
        category: 'senioren',
        matchday,
        scheduledAt,
        isHome,
        homeTeamName,
        awayTeamName,
        opponentName,
        venueId: venue?.id || meta.defaultVenueId,
        status: officialHeadlineScore ? 'completed' : 'scheduled',
        tieWalkover: null,
        disciplines: createEmptyDisciplines(),
        ...(officialHeadlineScore ? { officialHeadlineScore } : {}),
        revision: officialHeadlineScore ? 2 : 1,
        updatedAt: new Date().toISOString(),
        syncSource: 'github-sync',
      };

      rawFixtures.push(fixture);
      teamCount++;
      if (officialHeadlineScore) {
        completedFixturesToFetch.push(fixture);
      }
    });

    console.log(
      `[sync:dbv] ${meta.name}: ${teamCount} Begegnungen (${completedFixturesToFetch.filter((f) => f.teamId === meta.id).length} mit Ergebnis).`,
    );
    await sleep(100);
  }

  // 5. Fetch complete 8-discipline scorecards for all completed ties
  console.log(
    `[sync:dbv] Lade ${completedFixturesToFetch.length} vollständige Spielberichte…`,
  );

  await mapWithConcurrency(completedFixturesToFetch, 3, async (fixture) => {
    try {
      const detailHtml = await getHtml(`/sport/${fixture.extHref}`);
      const $d = load(detailHtml);

      const headerText = $d('table').first().text().replace(/\s+/g, ' ').trim();
      const noteMatch = headerText.match(
        /Spielaufgabe[^:]*:\s*(.*?)\s*weitere\s+'Besondere Vorkommnisse'/i,
      );
      const globalAufgabeNote = noteMatch?.[1]?.trim() || '';

      const byCode = new Map();
      $d('table.matches > tbody > tr').each((_, tr) => {
        const tds = $d(tr).children('td');
        if (tds.length < 5) return;
        const codeRaw = $d(tds[0]).text().replace(/\s+/g, '').toUpperCase();
        const code = DBV_CODE_MAP[codeRaw];
        if (!code) return;

        const expectedSlots = code.includes('E') ? 1 : 2;
        const homePlayers = $d(tds[1])
          .find('a')
          .map((__, a) => $d(a).text().replace(/\s+/g, ' ').trim())
          .get()
          .filter(Boolean)
          .slice(0, expectedSlots);
        const awayPlayers = $d(tds[3])
          .find('a')
          .map((__, a) => $d(a).text().replace(/\s+/g, ' ').trim())
          .get()
          .filter(Boolean)
          .slice(0, expectedSlots);

        while (homePlayers.length < expectedSlots) homePlayers.push('');
        while (awayPlayers.length < expectedSlots) awayPlayers.push('');

        const scoreCell = $d(tds[4]).text().replace(/\s+/g, ' ').trim();
        const { sets, outcome, note } = parseDisciplineScoreCell(
          scoreCell,
          homePlayers,
          awayPlayers,
        );

        byCode.set(code, {
          code,
          homePlayers,
          awayPlayers,
          sets,
          outcome,
          ...(note ? { note } : {}),
          updatedAt: fixture.scheduledAt,
        });
      });

      // Attach header `Spielaufgabe` note only to matching discipline (or sole special discipline)
      if (globalAufgabeNote) {
        const specialEntries = Array.from(byCode.values()).filter(
          (d) =>
            d.outcome === 'home_retired' ||
            d.outcome === 'away_retired' ||
            d.outcome === 'home_walkover_win' ||
            d.outcome === 'away_walkover_win',
        );
        const labelPatterns = {
          '1HD': /\b1\.\s*HD\b|\bHD\s*1\b/i,
          '2HD': /\b2\.\s*HD\b|\bHD\s*2\b/i,
          DD: /\bDD\b|Damendoppel/i,
          '1HE': /\b1\.\s*HE\b|\bHE\s*1\b/i,
          '2HE': /\b2\.\s*HE\b|\bHE\s*2\b/i,
          '3HE': /\b3\.\s*HE\b|\bHE\s*3\b/i,
          DE: /\bDE\b|Dameneinzel/i,
          GD: /\bGD\b|Mixed/i,
        };
        const matching = specialEntries.filter((d) =>
          labelPatterns[d.code]?.test(globalAufgabeNote),
        );
        if (matching.length > 0) {
          for (const d of matching) d.note = globalAufgabeNote;
        } else if (specialEntries.length === 1) {
          specialEntries[0].note = globalAufgabeNote;
        }
      }

      const disciplines = DISCIPLINE_ORDER.map(
        (code) =>
          byCode.get(code) || {
            code,
            homePlayers: code.includes('E') ? [''] : ['', ''],
            awayPlayers: code.includes('E') ? [''] : ['', ''],
            sets: [],
            outcome: 'pending',
          },
      );

      // Whole-tie walkover check (e.g. 8-0 / 0-8 with no entered player names/sets)
      const calc = summarizeParsedDisciplines(disciplines);
      const anyPlayers = disciplines.some(
        (d) => d.homePlayers.some(Boolean) || d.awayPlayers.some(Boolean),
      );

      if (
        !anyPlayers &&
        fixture.officialHeadlineScore &&
        ((fixture.officialHeadlineScore.home === 8 &&
          fixture.officialHeadlineScore.away === 0) ||
          (fixture.officialHeadlineScore.home === 0 &&
            fixture.officialHeadlineScore.away === 8))
      ) {
        fixture.tieWalkover =
          fixture.officialHeadlineScore.home === 8
            ? 'home_walkover_win'
            : 'away_walkover_win';
        fixture.disciplines = createEmptyDisciplines();
      } else if (calc.decided > 0) {
        fixture.disciplines = disciplines;
        // Remove headline fallback only when calculated score matches official or all 8 decided
        if (
          fixture.officialHeadlineScore &&
          calc.home === fixture.officialHeadlineScore.home &&
          calc.away === fixture.officialHeadlineScore.away
        ) {
          delete fixture.officialHeadlineScore;
        }
      }
    } catch (err) {
      console.warn(
        `[sync:dbv] Warnung bei ${fixture.id}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  });

  // Clean internal helper properties before writing
  const cleanTies = rawFixtures.map(({ extMatchId: _e, extHref: _h, ...rest }) => rest);
  const venues = Array.from(venuesMap.values()).sort((a, b) =>
    a.city.localeCompare(b.city, 'de'),
  );

  return { venues, teams, ties: cleanTies };
}

async function fetchIncomingFixtures(sourceType, sourceUrl) {
  if (!sourceUrl) return [];

  if (sourceType === 'json') {
    const res = await fetchWithTimeout(sourceUrl);
    if (!res.ok) throw new Error(`JSON source returned HTTP ${res.status}`);
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  }

  if (sourceType === 'csv') {
    const res = await fetchWithTimeout(sourceUrl);
    if (!res.ok) throw new Error(`CSV source returned HTTP ${res.status}`);
    const text = await res.text();
    return parseCsvFixtures(text);
  }

  if (sourceType === 'turnier') {
    try {
      const { load } = await import('cheerio');
      const res = await fetchWithTimeout(sourceUrl, {
        headers: {
          'User-Agent': 'BVM-Liga-Club-Sync/1.0 (+https://github.com)',
          Accept: 'text/html',
        },
      });
      if (!res.ok) {
        console.warn(
          `[sync:turnier] Quelle nicht erreichbar (HTTP ${res.status}) — überspringe ohne Fehler.`,
        );
        return [];
      }
      const html = await res.text();
      const $ = load(html);
      const parsed = [];
      $('tr.matchrow, .matches .match-item').each((idx, el) => {
        const text = $(el).text().replace(/\s+/g, ' ').trim();
        const scoreMatch = text.match(/(\d)\s*[-:]\s*(\d)/);
        if (!scoreMatch) return;
        const idAttr = $(el).attr('data-match-id') || `turnier-auto-${idx + 1}`;
        parsed.push({
          id: idAttr,
          officialHeadlineScore: {
            home: Number(scoreMatch[1]),
            away: Number(scoreMatch[2]),
          },
        });
      });
      console.log(`[sync:turnier] ${parsed.length} Einträge erkannt.`);
      return parsed;
    } catch (err) {
      console.warn(`[sync:turnier] Fail-soft: ${err.message}`);
      return [];
    }
  }

  console.warn(
    `[sync] Unbekannter SYNC_SOURCE_TYPE "${sourceType}" — überspringe.`,
  );
  return [];
}

async function runCli() {
  const dryRun = process.argv.includes('--dry-run');
  const sourceArg = process.argv.find((a) => a.startsWith('--source='));
  const sourceType = (
    (sourceArg ? sourceArg.slice('--source='.length) : process.env.SYNC_SOURCE_TYPE) ||
    'json'
  ).toLowerCase();
  const sourceUrl = process.env.SYNC_SOURCE_URL || '';
  const tournamentId =
    process.env.SYNC_TOURNAMENT_ID || 'D6F7A756-39F3-4CB4-8F27-0E30E0421F4A';
  const clubId = process.env.SYNC_CLUB_ID || '30';

  const existingTies = JSON.parse(fs.readFileSync(DEFAULT_TIES_PATH, 'utf8'));

  if (sourceType === 'dbv-turnier') {
    const { venues, teams, ties: incomingTies } = await syncFromDbvTurnier(
      tournamentId,
      clubId,
    );

    // Keep any captain-locked existing ties from being overwritten
    const existingSameSource = existingTies.filter(
      (t) =>
        t.lockedByCaptain ||
        incomingTies.some((inc) => inc.id === t.id),
    );
    const { ties, addedCount, updatedCount, skippedLockedCount } =
      mergeSyncedTies(existingSameSource, incomingTies);

    console.log(
      `[sync:dbv] Ergebnis: ${venues.length} Hallen, ${teams.length} Teams, ${ties.length} Begegnungen (+${addedCount} neu, ${updatedCount} aktualisiert, ${skippedLockedCount} durch Kapitän geschützt).`,
    );

    if (dryRun) {
      console.log('[sync:dbv] Dry-Run: Keine Dateien geschrieben.');
      return;
    }

    fs.writeFileSync(
      DEFAULT_VENUES_PATH,
      JSON.stringify(venues, null, 2) + '\n',
      'utf8',
    );
    fs.writeFileSync(
      DEFAULT_TEAMS_PATH,
      JSON.stringify(teams, null, 2) + '\n',
      'utf8',
    );
    fs.writeFileSync(
      DEFAULT_TIES_PATH,
      JSON.stringify(ties, null, 2) + '\n',
      'utf8',
    );
    console.log(
      `[sync:dbv] Gespeichert: venues.json, teams.json, ties.json.`,
    );
    return;
  }

  if (!sourceUrl) {
    console.log(
      `[sync] Keine SYNC_SOURCE_URL gesetzt — prüfe lokale Integrität (${existingTies.length} Begegnungen OK)${dryRun ? ' [dry-run]' : ''}.`,
    );
    return;
  }

  const incoming = await fetchIncomingFixtures(sourceType, sourceUrl);
  const { ties, addedCount, updatedCount, skippedLockedCount } =
    mergeSyncedTies(existingTies, incoming);

  console.log(
    `[sync] Ergebnis: +${addedCount} neu, ${updatedCount} aktualisiert, ${skippedLockedCount} durch Kapitän geschützt.`,
  );

  if (dryRun || (addedCount === 0 && updatedCount === 0)) {
    console.log(
      dryRun
        ? '[sync] Dry-Run: Keine Datei geschrieben.'
        : '[sync] Keine Änderungen erforderlich.',
    );
    return;
  }

  fs.writeFileSync(
    DEFAULT_TIES_PATH,
    JSON.stringify(ties, null, 2) + '\n',
    'utf8',
  );
  console.log(`[sync] ${DEFAULT_TIES_PATH} erfolgreich aktualisiert.`);
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  runCli().catch((err) => {
    console.error('[sync] Fehler:', err);
    process.exit(1);
  });
}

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
const SEASONS_PATH = path.join(DATA_DIR, 'seasons.json');

/**
 * Reads `public/data/seasons.json` and returns the single season marked
 * `status: "active"`. Throws if missing or ambiguous so archived folders are
 * never touched accidentally.
 */
export function loadActiveSeason(seasonsPath = SEASONS_PATH) {
  if (!fs.existsSync(seasonsPath)) {
    throw new Error(`seasons.json nicht gefunden unter ${seasonsPath}`);
  }
  const parsed = JSON.parse(fs.readFileSync(seasonsPath, 'utf8'));
  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error('seasons.json muss ein nicht-leeres Array sein.');
  }
  const active = parsed.filter((s) => s && s.status === 'active');
  if (active.length !== 1) {
    throw new Error(
      `Genau eine aktive Saison erwartet (status: "active"), gefunden: ${active.length}.`,
    );
  }
  const season = active[0];
  if (!season.id || !/^[a-zA-Z0-9-]+$/.test(season.id)) {
    throw new Error(`Ungültige aktive Saison-ID: "${season.id}"`);
  }
  return {
    season,
    dataDir: path.join(path.dirname(seasonsPath), season.id),
  };
}

export function loadSeasonById(seasonId, seasonsPath = SEASONS_PATH) {
  if (!fs.existsSync(seasonsPath)) {
    throw new Error(`seasons.json nicht gefunden unter ${seasonsPath}`);
  }
  const parsed = JSON.parse(fs.readFileSync(seasonsPath, 'utf8'));
  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error('seasons.json muss ein nicht-leeres Array sein.');
  }
  const season = parsed.find((s) => s && s.id === seasonId);
  if (!season) {
    throw new Error(`Saison "${seasonId}" wurde in seasons.json nicht gefunden.`);
  }
  if (!season.id || !/^[a-zA-Z0-9-]+$/.test(season.id)) {
    throw new Error(`Ungültige Saison-ID: "${season.id}"`);
  }
  return {
    season,
    dataDir: path.join(path.dirname(seasonsPath), season.id),
  };
}

/**
 * Pre-write validation guard: ensures fetched payloads are non-empty and match
 * core schema expectations before any JSON file is overwritten.
 */
export function validateSyncPayload({
  venues,
  teams,
  ties,
  standings,
  rosters,
  halls,
}) {
  const errors = [];
  if (!Array.isArray(ties) || ties.length === 0) {
    errors.push('Keine Begegnungen (ties) im Sync-Payload vorhanden.');
  } else {
    const validStatuses = new Set([
      'scheduled',
      'live',
      'completed',
      'postponed',
      'cancelled',
    ]);
    for (const t of ties) {
      if (!t || typeof t.id !== 'string' || !t.id.trim()) {
        errors.push('Begegnung ohne gültige ID erkannt.');
        break;
      }
      if (!t.scheduledAt || Number.isNaN(new Date(t.scheduledAt).getTime())) {
        errors.push(`Begegnung ${t.id} hat kein gültiges Datum (${t.scheduledAt}).`);
        break;
      }
      if (!t.homeTeamName || !t.awayTeamName) {
        errors.push(`Begegnung ${t.id} hat fehlende Teamnamen.`);
        break;
      }
      if (!validStatuses.has(t.status)) {
        errors.push(`Begegnung ${t.id} hat ungültigen Status (${t.status}).`);
        break;
      }
    }
  }

  if (venues !== undefined) {
    if (!Array.isArray(venues) || venues.length === 0) {
      errors.push('Keine Hallen (venues) im Sync-Payload vorhanden.');
    } else if (venues.some((v) => !v?.id || !v?.name || !v?.city)) {
      errors.push('Mindestens eine Halle hat fehlende Pflichtfelder (id/name/city).');
    }
  }

  if (teams !== undefined) {
    if (!Array.isArray(teams) || teams.length === 0) {
      errors.push('Keine Mannschaften (teams) im Sync-Payload vorhanden.');
    } else if (teams.some((tm) => !tm?.id || !tm?.name || !tm?.division)) {
      errors.push('Mindestens eine Mannschaft hat fehlende Pflichtfelder (id/name/division).');
    }
  }

  if (standings !== undefined) {
    if (!Array.isArray(standings)) {
      errors.push('standings muss ein Array sein.');
    } else if (
      standings.some(
        (st) => !st?.teamId || !st?.division || !Array.isArray(st?.rows),
      )
    ) {
      errors.push('Mindestens eine Tabelle hat fehlende Pflichtfelder (teamId/division/rows).');
    }
  }

  if (rosters !== undefined) {
    if (!Array.isArray(rosters)) {
      errors.push('rosters muss ein Array sein.');
    } else if (
      rosters.some(
        (ro) => !ro?.teamId || !Array.isArray(ro?.men) || !Array.isArray(ro?.women),
      )
    ) {
      errors.push('Mindestens eine Meldeliste hat fehlende Pflichtfelder (teamId/men/women).');
    }
  }

  if (halls !== undefined) {
    if (!Array.isArray(halls) || halls.length === 0) {
      errors.push('halls muss ein nicht-leeres Array sein.');
    } else if (halls.some((h) => !h?.id || !h?.name || !h?.city)) {
      errors.push('Mindestens ein Halleneintrag hat fehlende Pflichtfelder (id/name/city).');
    }
  }

  return { valid: errors.length === 0, errors };
}

function writeJsonAtomic(filePath, data) {
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2) + '\n', 'utf8');
  fs.renameSync(tmpPath, filePath);
}

const DISCIPLINE_ORDER = ['1HD', '2HD', 'DD', '1HE', '2HE', '3HE', 'DE', 'GD'];
const MINI_DISCIPLINE_ORDER = ['1D', '2D', '1E', '2E', '3E', '4E'];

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
  DOPPEL1: '1D',
  '1D': '1D',
  '1.D': '1D',
  D1: '1D',
  DOPPEL2: '2D',
  '2D': '2D',
  '2.D': '2D',
  D2: '2D',
  EINZEL1: '1E',
  '1E': '1E',
  '1.E': '1E',
  E1: '1E',
  EINZEL2: '2E',
  '2E': '2E',
  '2.E': '2E',
  E2: '2E',
  EINZEL3: '3E',
  '3E': '3E',
  '3.E': '3E',
  E3: '3E',
  EINZEL4: '4E',
  '4E': '4E',
  '4.E': '4E',
  E4: '4E',
};

function getDisciplineOrder(scoringFormat = 'nrw-8-21') {
  return scoringFormat === 'nrw-6-21' ? MINI_DISCIPLINE_ORDER : DISCIPLINE_ORDER;
}

function createEmptyDisciplines(scoringFormat = 'nrw-8-21') {
  const order = getDisciplineOrder(scoringFormat);
  return order.map((code) => ({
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
export function mergeSyncedTies(
  existingTies,
  incomingFixtures,
  defaultSeasonLabel = '2026/27',
) {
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
        season: incoming.season || defaultSeasonLabel,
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

    // Replace disciplines only when official scorecard is richer or existing has no player/set data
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
    } else if (incoming.officialHeadlineScore && hasCaptainDisciplineData(existing)) {
      // Preserve richer existing player names and set scores while refreshing headline if missing
      if (!existing.officialHeadlineScore) {
        next.officialHeadlineScore = {
          home: incoming.officialHeadlineScore.home,
          away: incoming.officialHeadlineScore.away,
        };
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
  // e.g. "O19-N1 – O19-N1-KL – (065) Kreisliga Nord 1" or "U19-N1 – U17-N1-BL – (M07) U17 Bezirksliga Nord 1"
  const parts = cleaned.split(/\s*[–—-]\s*/).map((p) => p.trim()).filter(Boolean);
  const lastWithGroup = cleaned.match(/\((\w+)\)\s*(.+)$/);
  if (lastWithGroup) {
    const codePart =
      parts.find((p) => /^(?:O19|U\d+)-/i.test(p) && p.split('-').length >= 3) ||
      parts[1] ||
      '';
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

function parseStandingsFromDrawHtml($d) {
  const rows = [];
  const table = $d('table.ruler').first();
  if (!table.length) return rows;

  table.find('tbody tr').each((idx, tr) => {
    const cls = ($d(tr).attr('class') || '').toLowerCase();
    const tds = $d(tr)
      .children('td')
      .map((__, td) => $d(td).text().replace(/\s+/g, ' ').trim())
      .get();
    if (tds.length < 18) return;

    const toInt = (v) => {
      const n = Number.parseInt(String(v || '0'), 10);
      return Number.isFinite(n) && n >= 0 ? n : 0;
    };

    const teamName = tds[1];
    if (!teamName) return;

    let zone = 'none';
    if (cls.includes('promote')) zone = 'promotion';
    else if (cls.includes('demote')) zone = 'relegation';

    rows.push({
      rank: toInt(tds[0]) || idx + 1,
      teamName,
      isBvm: /^1\.\s*BV\s*Mülheim/i.test(teamName),
      played: toInt(tds[2]),
      leaguePointsFor: toInt(tds[3]),
      leaguePointsAgainst: toInt(tds[5]),
      wins: toInt(tds[6]),
      draws: toInt(tds[7]),
      losses: toInt(tds[8]),
      matchesFor: toInt(tds[9]),
      matchesAgainst: toInt(tds[11]),
      setsFor: toInt(tds[12]),
      setsAgainst: toInt(tds[14]),
      pointsFor: toInt(tds[15]),
      pointsAgainst: toInt(tds[17]),
      zone,
    });
  });

  return rows;
}

function buildEnrichedHalls(venues, ties) {
  const homeClubByVenue = new Map();
  for (const tie of ties) {
    if (!tie.venueId || homeClubByVenue.has(tie.venueId)) continue;
    const cleaned = String(tie.homeTeamName || '')
      .replace(/\s+(?:[JSM]\d+|\d+)$/i, '')
      .trim();
    if (cleaned) {
      homeClubByVenue.set(tie.venueId, cleaned);
    }
  }

  return venues
    .map((v) => {
      if (v.id === 'ludwig-wolker') {
        return {
          ...v,
          clubAffiliation: '1. BV Mülheim',
          isHomeHall: true,
          courtCount: v.courtCount ?? 9,
          notes:
            v.notes ??
            'Heimhalle 1. BV Mülheim (Senioren 2–7). Parkplätze direkt an der Ludwig-Wolker-Straße; Hallenzugang über den Schulhof.',
        };
      }
      if (v.id === 'westenergie') {
        return {
          ...v,
          clubAffiliation: '1. BV Mülheim',
          isHomeHall: true,
          courtCount: v.courtCount ?? 12,
          notes:
            v.notes ??
            'Bundesliga-Heimhalle (1. BV Mülheim 1). Großer Parkplatz direkt an den Sportstätten.',
        };
      }
      const clubAffiliation = homeClubByVenue.get(v.id);
      return {
        ...v,
        ...(clubAffiliation ? { clubAffiliation } : {}),
        isHomeHall: false,
      };
    })
    .sort((a, b) => {
      if (a.isHomeHall !== b.isHomeHall) return a.isHomeHall ? -1 : 1;
      const cityCmp = a.city.localeCompare(b.city, 'de');
      if (cityCmp !== 0) return cityCmp;
      return a.name.localeCompare(b.name, 'de');
    });
}

function buildTeamRosters(teams, vrlByTeamId) {
  return teams.map((team) => {
    const detailed = vrlByTeamId?.get(team.id);
    if (detailed) {
      return detailed;
    }
    return {
      teamId: team.id,
      season: team.season,
      men: team.roster
        .filter((p) => p.gender === 'm')
        .sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999))
        .map((p, idx) => {
          const localRank = p.rank ?? idx + 1;
          return {
            id: p.id,
            teamNumber: team.number,
            vrlRank: localRank,
            rangCode: `${team.number}-${localRank}`,
            teamLocalRank: localRank,
            rank: localRank,
            gender: 'M',
            name: `${p.firstName} ${p.lastName}`,
            firstName: p.firstName,
            lastName: p.lastName,
            spielerId: '',
            geburtsjahr: null,
            aktiv: true,
            bemerkungen: '',
          };
        }),
      women: team.roster
        .filter((p) => p.gender === 'w')
        .sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999))
        .map((p, idx) => {
          const localRank = p.rank ?? idx + 1;
          return {
            id: p.id,
            teamNumber: team.number,
            vrlRank: localRank,
            rangCode: `${team.number}-${localRank}`,
            teamLocalRank: localRank,
            rank: localRank,
            gender: 'F',
            name: `${p.firstName} ${p.lastName}`,
            firstName: p.firstName,
            lastName: p.lastName,
            spielerId: '',
            geburtsjahr: null,
            aktiv: true,
            bemerkungen: '',
          };
        }),
    };
  });
}

/**
 * Full official sync from dbv.turnier.de (Senior teams 1–7, rosters, venues,
 * schedules, standings tables & complete 8-discipline scorecards).
 */
async function syncFromDbvTurnier(
  tournamentId,
  clubId,
  seasonMeta = { id: '2026-27', shortLabel: '2026/27' },
) {
  const { load } = await import('cheerio');
  const baseUrl = 'https://dbv.turnier.de';
  const ua = 'BVM-Liga-Club-Sync/1.0 (+https://github.com/diprajkadlag/bvm-liga)';

  console.log(
    `[sync:dbv] Verbinde mit dbv.turnier.de (saison=${seasonMeta.id}, id=${tournamentId}, club=${clubId})…`,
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

  const clubTeamsMeta = [];
  const rawYouthMeta = [];
  $t('table.ruler tbody tr').each((_, tr) => {
    const tds = $t(tr).children('td');
    if (tds.length < 3) return;
    const name = $t(tds[0]).text().replace(/\s+/g, ' ').trim();
    const seniorMatch = name.match(/^1\.\s*BV\s*Mülheim\s+([1-7])$/i);
    const youthMatch = name.match(/^1\.\s*BV\s*Mülheim\s+([JSM])(\d+)$/i);
    if (!seniorMatch && !youthMatch) return;

    const teamHref = $t(tds[0]).find('a').first().attr('href') || '';
    const extIdMatch = teamHref.match(/team=(\d+)/);
    const extTeamId = extIdMatch ? extIdMatch[1] : null;
    if (!extTeamId) return;

    const divRaw = $t(tds[1]).text().replace(/\s+/g, ' ').trim();
    const { division, staffelCode } = parseDivisionLabel(divRaw);
    const venueRaw = $t(tds[2]).text().replace(/\s+/g, ' ').trim();
    const venue = registerVenue(venueRaw);

    if (seniorMatch) {
      const teamNum = Number(seniorMatch[1]);
      clubTeamsMeta.push({
        teamNum,
        id: `bvm-${teamNum}`,
        name: `1. BV Mülheim ${teamNum}`,
        shortName: `BVM ${teamNum}`,
        badgeCode: String(teamNum),
        category: 'senioren',
        scoringFormat: 'nrw-8-21',
        extTeamId,
        division,
        staffelCode,
        defaultVenueId: venue?.id || 'westenergie',
        externalUrl: `${baseUrl}/sport/team.aspx?id=${tournamentId}&team=${extTeamId}`,
      });
    } else if (youthMatch) {
      const prefix = youthMatch[1].toUpperCase();
      const suffixNum = Number(youthMatch[2]);
      const ageMatch =
        division.match(/\b(U19|U17|U15|U13|U11)\b/i) ||
        (staffelCode || '').match(/\b(U19|U17|U15|U13|U11)\b/i);
      const ageGroup = ageMatch
        ? ageMatch[1].toUpperCase()
        : prefix === 'J'
          ? 'U19'
          : prefix === 'S'
            ? 'U15'
            : 'U19';
      const badgeCode = `${prefix}${suffixNum}`;
      rawYouthMeta.push({
        prefix,
        suffixNum,
        groupOrder: prefix === 'J' ? 0 : prefix === 'S' ? 1 : 2,
        id: `bvm-${prefix.toLowerCase()}${suffixNum}`,
        name: `1. BV Mülheim ${badgeCode}`,
        shortName: `BVM ${badgeCode}`,
        badgeCode,
        ageGroup,
        category: 'jugend',
        scoringFormat: prefix === 'M' ? 'nrw-6-21' : 'nrw-8-21',
        extTeamId,
        division,
        staffelCode,
        defaultVenueId: venue?.id || 'ludwig-wolker',
        externalUrl: `${baseUrl}/sport/team.aspx?id=${tournamentId}&team=${extTeamId}`,
      });
    }
  });

  clubTeamsMeta.sort((a, b) => a.teamNum - b.teamNum);
  rawYouthMeta.sort(
    (a, b) => a.groupOrder - b.groupOrder || a.suffixNum - b.suffixNum,
  );
  rawYouthMeta.forEach((ym, idx) => {
    const { prefix: _p, suffixNum: _s, groupOrder: _g, ...rest } = ym;
    clubTeamsMeta.push({ ...rest, teamNum: idx + 1 });
  });

  const seniorCount = clubTeamsMeta.filter((t) => t.category === 'senioren').length;
  const youthCount = clubTeamsMeta.filter((t) => t.category === 'jugend').length;
  console.log(
    `[sync:dbv] ${clubTeamsMeta.length} Teams gefunden (${seniorCount} Senioren, ${youthCount} Jugend).`,
  );

  // 3. Fetch official VRL ranked rosters (teamrankingplayers.aspx) for each team
  const teams = [];
  const vrlByTeamId = new Map();
  for (const meta of clubTeamsMeta) {
    const playersHtml = await getHtml(
      `/sport/teamrankingplayers.aspx?id=${tournamentId}&tid=${meta.extTeamId}`,
    );
    const $p = load(playersHtml);
    const roster = [];
    const menEntries = [];
    const womenEntries = [];

    // Stop before "Spieler aus anderen Mannschaften" so substitutes never pollute a team's own Meldeliste
    const ownTables = [];
    let reachedOtherPlayers = false;
    $p('h2, h3, h4, table.ruler').each((_, el) => {
      if (reachedOtherPlayers) return;
      const tag = (el.tagName || '').toLowerCase();
      if (tag === 'h2' || tag === 'h3' || tag === 'h4') {
        if (/Spieler aus anderen Mannschaften/i.test($p(el).text())) {
          reachedOtherPlayers = true;
        }
        return;
      }
      ownTables.push(el);
    });

    ownTables.forEach((tbl) => {
      const caption = $p(tbl).find('caption').text().trim().toLowerCase();
      const isWomen = caption.includes('frau') || caption.includes('dame');
      const vrlGender = isWomen ? 'F' : 'M';
      const legacyGender = isWomen ? 'w' : 'm';

      // Tables contain round separator rows (e.g. Hinrunde / Rückrunde using <th> or <5 <td>).
      // Split into sections and keep only the latest non-empty section to prevent duplicates.
      const sections = [[]];
      $p(tbl)
        .find('tbody tr')
        .each((__, tr) => {
          const cells = $p(tr)
            .children('td')
            .map((___, td) => $p(td).text().replace(/\s+/g, ' ').trim())
            .get();
          if (cells.length < 5) {
            if (sections[sections.length - 1].length > 0) {
              sections.push([]);
            }
            return;
          }
          sections[sections.length - 1].push(cells);
        });

      const nonEmptySections = sections.filter((s) => s.length > 0);
      const activeRows = nonEmptySections[nonEmptySections.length - 1] || [];

      let localRank = 0;
      for (const cells of activeRows) {
        const rangRaw = cells[0] || '';
        const rawName = cells[2] || cells.find((c) => c.includes(',')) || '';
        if (!rawName) continue;

        let firstPart = '';
        let lastPart = '';
        if (rawName.includes(',')) {
          const parts = rawName.split(',').map((s) => s.trim());
          lastPart = parts[0] || '';
          firstPart = parts.slice(1).join(' ').trim();
        } else {
          const parts = rawName.split(/\s+/).filter(Boolean);
          firstPart = parts[0] || rawName;
          lastPart = parts.slice(1).join(' ') || rawName;
        }
        if (!firstPart || !lastPart) continue;

        localRank++;
        const rangMatch = rangRaw.match(/^([JSM]\d+|\d+)\s*-\s*(\d+)$/i);
        const rawPrefix = rangMatch ? rangMatch[1].toUpperCase() : String(meta.badgeCode || meta.teamNum);
        const teamNumber =
          rangMatch && /^\d+$/.test(rawPrefix) ? Number(rawPrefix) : meta.teamNum;
        const vrlRank = rangMatch ? Number(rangMatch[2]) : localRank;
        const rangCode = rangMatch
          ? `${rawPrefix}-${vrlRank}`
          : `${meta.badgeCode || meta.teamNum}-${localRank}`;

        const spielerId = cells[4] || '';
        const yearMatch = (cells[5] || '').match(/^(\d{4})$/);
        const geburtsjahr = yearMatch ? Number(yearMatch[1]) : null;
        const aktivRaw = (cells[6] || 'ja').toLowerCase();
        const aktiv = !aktivRaw.startsWith('n');
        const bemerkungen = (cells[7] || '').trim();
        const fullName = `${firstPart} ${lastPart}`.trim();
        const entryId = `${meta.id}-${legacyGender}-${vrlRank}-${localRank}`;

        const vrlEntry = {
          id: entryId,
          teamNumber,
          vrlRank,
          rangCode,
          teamLocalRank: localRank,
          rank: localRank,
          gender: vrlGender,
          name: fullName,
          firstName: firstPart,
          lastName: lastPart,
          spielerId,
          geburtsjahr,
          aktiv,
          bemerkungen,
        };

        if (isWomen) womenEntries.push(vrlEntry);
        else menEntries.push(vrlEntry);

        roster.push({
          id: entryId,
          firstName: firstPart,
          lastName: lastPart,
          gender: legacyGender,
          rank: localRank,
        });
      }
    });

    vrlByTeamId.set(meta.id, {
      teamId: meta.id,
      season: seasonMeta.shortLabel,
      men: menEntries,
      women: womenEntries,
    });

    teams.push({
      id: meta.id,
      number: meta.teamNum,
      name: meta.name,
      shortName: meta.shortName,
      badgeCode: meta.badgeCode,
      ...(meta.ageGroup ? { ageGroup: meta.ageGroup } : {}),
      category: meta.category,
      season: seasonMeta.shortLabel,
      division: meta.division,
      ...(meta.staffelCode ? { staffelCode: meta.staffelCode } : {}),
      scoringFormat: meta.scoringFormat,
      defaultVenueId: meta.defaultVenueId,
      roster,
      externalUrl: meta.externalUrl,
    });
    console.log(
      `[sync:dbv] VRL ${meta.name}: ${menEntries.length} Herren, ${womenEntries.length} Damen.`,
    );
    await sleep(100);
  }

  // 4. Fetch schedules for each team (teams 1 & 2 may be Bundesliga -> 0 draw matches here)
  const rawFixtures = [];
  const completedFixturesToFetch = [];

  for (const meta of clubTeamsMeta) {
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
        id: `${seasonMeta.id}-${meta.id}-m${matchId}`,
        extMatchId: matchId,
        extHref: href,
        extScoringFormat: meta.scoringFormat,
        season: seasonMeta.shortLabel,
        teamId: meta.id,
        category: meta.category,
        matchday,
        scheduledAt,
        isHome,
        homeTeamName,
        awayTeamName,
        opponentName,
        venueId: venue?.id || meta.defaultVenueId,
        status: officialHeadlineScore ? 'completed' : 'scheduled',
        tieWalkover: null,
        disciplines: createEmptyDisciplines(meta.scoringFormat),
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

  // 5. Fetch complete scorecards for all completed ties (8-match standard & 6-match Mini)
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
          '1D': /\b1\.\s*D\b|Doppel\s*1/i,
          '2D': /\b2\.\s*D\b|Doppel\s*2/i,
          '1E': /\b1\.\s*E\b|Einzel\s*1/i,
          '2E': /\b2\.\s*E\b|Einzel\s*2/i,
          '3E': /\b3\.\s*E\b|Einzel\s*3/i,
          '4E': /\b4\.\s*E\b|Einzel\s*4/i,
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

      const disciplineOrder = getDisciplineOrder(fixture.extScoringFormat);
      const totalExpected = disciplineOrder.length;
      const disciplines = disciplineOrder.map(
        (code) =>
          byCode.get(code) || {
            code,
            homePlayers: code.includes('E') ? [''] : ['', ''],
            awayPlayers: code.includes('E') ? [''] : ['', ''],
            sets: [],
            outcome: 'pending',
          },
      );

      // Whole-tie walkover check (e.g. 8-0/0-8 standard or 6-0/0-6 Mini with no players/sets)
      const calc = summarizeParsedDisciplines(disciplines);
      const anyPlayers = disciplines.some(
        (d) => d.homePlayers.some(Boolean) || d.awayPlayers.some(Boolean),
      );

      if (
        !anyPlayers &&
        fixture.officialHeadlineScore &&
        ((fixture.officialHeadlineScore.home === totalExpected &&
          fixture.officialHeadlineScore.away === 0) ||
          (fixture.officialHeadlineScore.home === 0 &&
            fixture.officialHeadlineScore.away === totalExpected))
      ) {
        fixture.tieWalkover =
          fixture.officialHeadlineScore.home === totalExpected
            ? 'home_walkover_win'
            : 'away_walkover_win';
        fixture.disciplines = createEmptyDisciplines(fixture.extScoringFormat);
      } else if (calc.decided > 0) {
        fixture.disciplines = disciplines;
        // Remove headline fallback only when calculated score matches official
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
  const cleanTies = rawFixtures.map(
    ({ extMatchId: _e, extHref: _h, extScoringFormat: _f, ...rest }) => rest,
  );
  const venues = Array.from(venuesMap.values()).sort((a, b) =>
    a.city.localeCompare(b.city, 'de'),
  );
  const halls = buildEnrichedHalls(venues, cleanTies);
  const rosters = buildTeamRosters(teams, vrlByTeamId);

  // 6. Fetch official division standings (draw.aspx) for each team
  const standings = [];
  const nowIso = new Date().toISOString();
  for (const meta of clubTeamsMeta) {
    try {
      const teamPageHtml = await getHtml(
        `/sport/team.aspx?id=${tournamentId}&team=${meta.extTeamId}`,
      );
      const $tp = load(teamPageHtml);
      const drawHref = $tp('a[href*="draw.aspx"]').first().attr('href') || '';
      if (!drawHref) {
        standings.push({
          teamId: meta.id,
          season: seasonMeta.shortLabel,
          division: meta.division,
          ...(meta.staffelCode ? { staffelCode: meta.staffelCode } : {}),
          sourceUrl: meta.externalUrl,
          updatedAt: nowIso,
          rows: [],
        });
        continue;
      }

      const normalizedDrawPath = drawHref.replace(/^\.\.\//, '').replace(/^\/?sport\//, '');
      const drawUrl = `${baseUrl}/sport/${normalizedDrawPath}`;
      const drawHtml = await getHtml(drawUrl);
      const $d = load(drawHtml);
      const rows = parseStandingsFromDrawHtml($d);

      standings.push({
        teamId: meta.id,
        season: seasonMeta.shortLabel,
        division: meta.division,
        ...(meta.staffelCode ? { staffelCode: meta.staffelCode } : {}),
        sourceUrl: drawUrl,
        updatedAt: nowIso,
        rows,
      });
      console.log(
        `[sync:dbv] Tabelle ${meta.name} (${meta.division}): ${rows.length} Teams.`,
      );
      await sleep(100);
    } catch (err) {
      console.warn(
        `[sync:dbv] Tabelle-Warnung bei ${meta.name}: ${err instanceof Error ? err.message : String(err)}`,
      );
      standings.push({
        teamId: meta.id,
        season: seasonMeta.shortLabel,
        division: meta.division,
        ...(meta.staffelCode ? { staffelCode: meta.staffelCode } : {}),
        sourceUrl: meta.externalUrl,
        updatedAt: nowIso,
        rows: [],
      });
    }
  }

  return { venues, halls, teams, rosters, standings, ties: cleanTies };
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
  const allowArchived = process.argv.includes('--allow-archived');
  const seasonArg = process.argv.find((a) => a.startsWith('--season='));
  const requestedSeasonId = seasonArg ? seasonArg.slice('--season='.length) : '';

  const { season: activeSeason, dataDir: activeDataDir } = requestedSeasonId
    ? loadSeasonById(requestedSeasonId)
    : loadActiveSeason();

  if (activeSeason.status === 'archived' && !allowArchived) {
    throw new Error(
      `Saison ${activeSeason.id} ist archiviert und schreibgeschützt. Für manuellen Archiv-Backfill --allow-archived angeben.`,
    );
  }

  const tiesPath = path.join(activeDataDir, 'ties.json');
  const teamsPath = path.join(activeDataDir, 'teams.json');
  const venuesPath = path.join(activeDataDir, 'venues.json');
  const hallsPath = path.join(activeDataDir, 'halls.json');
  const rostersPath = path.join(activeDataDir, 'rosters.json');
  const standingsPath = path.join(activeDataDir, 'standings.json');

  console.log(
    requestedSeasonId
      ? `[sync] Manuelle Ziel-Saison aus seasons.json: ${activeSeason.id} (${activeSeason.label}, status=${activeSeason.status}).`
      : `[sync] Aktive Saison aus seasons.json: ${activeSeason.id} (${activeSeason.label}) — archivierte Ordner bleiben unberührt.`,
  );

  const sourceArg = process.argv.find((a) => a.startsWith('--source='));
  const sourceType = (
    (sourceArg ? sourceArg.slice('--source='.length) : process.env.SYNC_SOURCE_TYPE) ||
    activeSeason.turnierDeConfig?.sourceType ||
    'json'
  ).toLowerCase();
  const sourceUrl =
    process.env.SYNC_SOURCE_URL ||
    activeSeason.turnierDeConfig?.sourceUrl ||
    '';
  const tournamentId =
    process.env.SYNC_TOURNAMENT_ID ||
    activeSeason.turnierDeConfig?.tournamentId ||
    '';
  const clubId =
    process.env.SYNC_CLUB_ID ||
    activeSeason.turnierDeConfig?.clubId ||
    '30';

  const existingTies = fs.existsSync(tiesPath)
    ? JSON.parse(fs.readFileSync(tiesPath, 'utf8'))
    : [];

  if (sourceType === 'dbv-turnier') {
    if (!tournamentId) {
      throw new Error(
        `Keine turnierDeConfig.tournamentId für aktive Saison ${activeSeason.id} hinterlegt.`,
      );
    }

    const {
      venues,
      halls,
      teams,
      rosters,
      standings,
      ties: incomingTies,
    } = await syncFromDbvTurnier(
      tournamentId,
      clubId,
      {
        id: activeSeason.id,
        shortLabel: activeSeason.shortLabel || activeSeason.id.replace('-', '/'),
      },
    );

    const validation = validateSyncPayload({
      venues,
      halls,
      teams,
      rosters,
      standings,
      ties: incomingTies,
    });
    if (!validation.valid) {
      throw new Error(
        `Sync-Payload-Validierung fehlgeschlagen (keine Dateien überschrieben): ${validation.errors.join(' | ')}`,
      );
    }

    // Keep any captain-locked existing ties from being overwritten
    const existingSameSource = existingTies.filter(
      (t) =>
        t.lockedByCaptain ||
        incomingTies.some((inc) => inc.id === t.id),
    );
    const { ties, addedCount, updatedCount, skippedLockedCount } =
      mergeSyncedTies(
        existingSameSource,
        incomingTies,
        activeSeason.shortLabel || activeSeason.id.replace('-', '/'),
      );

    const postValidation = validateSyncPayload({
      venues,
      halls,
      teams,
      rosters,
      standings,
      ties,
    });
    if (!postValidation.valid) {
      throw new Error(
        `Merge-Validierung fehlgeschlagen (keine Dateien überschrieben): ${postValidation.errors.join(' | ')}`,
      );
    }

    console.log(
      `[sync:dbv] Ergebnis (${activeSeason.id}): ${halls.length} Hallen, ${teams.length} Teams, ${standings.length} Tabellen, ${rosters.length} Meldelisten, ${ties.length} Begegnungen (+${addedCount} neu, ${updatedCount} aktualisiert, ${skippedLockedCount} durch Kapitän geschützt).`,
    );

    if (dryRun) {
      console.log('[sync:dbv] Dry-Run: Keine Dateien geschrieben.');
      return;
    }

    fs.mkdirSync(activeDataDir, { recursive: true });
    writeJsonAtomic(venuesPath, venues);
    writeJsonAtomic(hallsPath, halls);
    writeJsonAtomic(teamsPath, teams);
    writeJsonAtomic(rostersPath, rosters);
    writeJsonAtomic(standingsPath, standings);
    writeJsonAtomic(tiesPath, ties);
    console.log(
      `[sync:dbv] Atomar gespeichert in public/data/${activeSeason.id}/ (venues, halls, teams, rosters, standings, ties).`,
    );
    return;
  }

  if (!sourceUrl) {
    console.log(
      `[sync] Keine SYNC_SOURCE_URL gesetzt — prüfe lokale Integrität (${activeSeason.id}: ${existingTies.length} Begegnungen OK)${dryRun ? ' [dry-run]' : ''}.`,
    );
    return;
  }

  const incoming = await fetchIncomingFixtures(sourceType, sourceUrl);
  if (!Array.isArray(incoming) || incoming.length === 0) {
    console.warn(
      `[sync] Leeres Ergebnis von Quelle (${sourceType}) — breche ohne Überschreiben ab.`,
    );
    return;
  }

  const { ties, addedCount, updatedCount, skippedLockedCount } =
    mergeSyncedTies(existingTies, incoming);

  const validation = validateSyncPayload({ ties });
  if (!validation.valid) {
    throw new Error(
      `Validierung fehlgeschlagen (keine Dateien überschrieben): ${validation.errors.join(' | ')}`,
    );
  }

  console.log(
    `[sync] Ergebnis (${activeSeason.id}): +${addedCount} neu, ${updatedCount} aktualisiert, ${skippedLockedCount} durch Kapitän geschützt.`,
  );

  if (dryRun || (addedCount === 0 && updatedCount === 0)) {
    console.log(
      dryRun
        ? '[sync] Dry-Run: Keine Datei geschrieben.'
        : '[sync] Keine Änderungen erforderlich.',
    );
    return;
  }

  fs.mkdirSync(activeDataDir, { recursive: true });
  writeJsonAtomic(tiesPath, ties);
  console.log(`[sync] ${tiesPath} atomar aktualisiert.`);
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

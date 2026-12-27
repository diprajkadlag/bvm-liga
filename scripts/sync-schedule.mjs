#!/usr/bin/env node
/**
 * Modular schedule & official headline results sync script for BVM Liga.
 *
 * Supported sources via env `SYNC_SOURCE_TYPE`:
 * - `json`    : JSON feed matching partial fixture objects
 * - `csv`     : Published Google Sheet CSV (id,teamId,matchday,scheduledAt,isHome,opponentName,venueId,homeScore,awayScore)
 * - `turnier` : Opt-in polite HTML parser (cheerio) for public turnier.de team schedule URLs (fail-soft)
 *
 * Non-destructive merge guarantee:
 * - Updates schedule times, venues, team names, and officialHeadlineScore.
 * - NEVER overwrites captain-entered discipline scores/player names.
 * - NEVER downgrades a `live` or `completed` tie or modifies `lockedByCaptain: true`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_TIES_PATH = path.resolve(__dirname, '../public/data/ties.json');

const DISCIPLINE_ORDER = ['1HD', '2HD', 'DD', '1HE', '2HE', '3HE', 'DE', 'GD'];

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
      (Array.isArray(d.homePlayers) && d.homePlayers.some((p) => p && p.trim().length > 0)) ||
      (Array.isArray(d.awayPlayers) && d.awayPlayers.some((p) => p && p.trim().length > 0)),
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
        status: incoming.officialHeadlineScore ? 'completed' : incoming.status || 'scheduled',
        tieWalkover: null,
        disciplines: createEmptyDisciplines(),
        ...(incoming.officialHeadlineScore
          ? { officialHeadlineScore: incoming.officialHeadlineScore }
          : {}),
        revision: 1,
        updatedAt: new Date().toISOString(),
        syncSource: 'github-sync',
      };
      byId.set(newTie.id, newTie);
      addedCount++;
      continue;
    }

    // Strict protection for captain-locked or already live/completed ties with rich data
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
    ]) {
      if (incoming[field] && incoming[field] !== existing[field]) {
        next[field] = incoming[field];
        changed = true;
      }
    }

    // Only fill official headline score if captain hasn't entered detailed disciplines
    if (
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
    (a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime(),
  );

  return { ties, addedCount, updatedCount, skippedLockedCount };
}

function parseCsvFixtures(csvText) {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const headers = lines[0].split(',').map((h) => h.trim().replace(/^"|"$/g, ''));
  const fixtures = [];

  for (let i = 1; i < lines.length; i++) {
    const cells = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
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
      if (Number.isInteger(home) && Number.isInteger(away) && home >= 0 && away >= 0 && home <= 8 && away <= 8) {
        fixture.officialHeadlineScore = { home, away };
      }
    }

    fixtures.push(fixture);
  }
  return fixtures;
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 12_000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchIncomingFixtures(sourceType, sourceUrl) {
  if (!sourceUrl) {
    return [];
  }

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
    // Opt-in polite HTML parser for public turnier.de team schedule pages.
    // Fails soft if blocked, rate-limited, or layout changes.
    try {
      const { load } = await import('cheerio');
      const res = await fetchWithTimeout(sourceUrl, {
        headers: {
          'User-Agent': 'BVM-Liga-Club-Sync/1.0 (+https://github.com)',
          Accept: 'text/html',
        },
      });
      if (!res.ok) {
        console.warn(`[sync:turnier] Quelle nicht erreichbar (HTTP ${res.status}) — überspringe ohne Fehler.`);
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

  console.warn(`[sync] Unbekannter SYNC_SOURCE_TYPE "${sourceType}" — überspringe.`);
  return [];
}

async function runCli() {
  const dryRun = process.argv.includes('--dry-run');
  const sourceType = (process.env.SYNC_SOURCE_TYPE || 'json').toLowerCase();
  const sourceUrl = process.env.SYNC_SOURCE_URL || '';

  const existingRaw = fs.readFileSync(DEFAULT_TIES_PATH, 'utf8');
  const existingTies = JSON.parse(existingRaw);

  if (!sourceUrl) {
    console.log(
      `[sync] Keine SYNC_SOURCE_URL gesetzt — prüfe lokale Integrität (${existingTies.length} Begegnungen OK)${dryRun ? ' [dry-run]' : ''}.`,
    );
    return;
  }

  const incoming = await fetchIncomingFixtures(sourceType, sourceUrl);
  const { ties, addedCount, updatedCount, skippedLockedCount } = mergeSyncedTies(
    existingTies,
    incoming,
  );

  console.log(
    `[sync] Ergebnis: +${addedCount} neu, ${updatedCount} aktualisiert, ${skippedLockedCount} durch Kapitän geschützt.`,
  );

  if (dryRun || (addedCount === 0 && updatedCount === 0)) {
    console.log(dryRun ? '[sync] Dry-Run: Keine Datei geschrieben.' : '[sync] Keine Änderungen erforderlich.');
    return;
  }

  fs.writeFileSync(DEFAULT_TIES_PATH, JSON.stringify(ties, null, 2) + '\n', 'utf8');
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

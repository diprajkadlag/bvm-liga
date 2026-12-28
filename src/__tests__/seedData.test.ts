import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { summarizeTie } from '../domain/aggregation';
import {
  ClubConfigSchema,
  HallArraySchema,
  SeasonManifestArraySchema,
  TeamArraySchema,
  TeamRosterArraySchema,
  TeamStandingsArraySchema,
  TieArraySchema,
  VenueArraySchema,
} from '../domain/schemas';

function readJson(relPath: string): unknown {
  return JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'public/data', relPath), 'utf8'),
  );
}

describe('Multi-season manifest & seed data integrity', () => {
  it('validates seasons.json with exactly one active season and official 7-team archived 2025-26 data', () => {
    const seasons = SeasonManifestArraySchema.parse(readJson('seasons.json'));
    const active = seasons.filter((s) => s.status === 'active');
    const archived = seasons.filter((s) => s.status === 'archived');
    expect(active).toHaveLength(1);
    expect(active[0]?.id).toBe('2026-27');
    const s25 = archived.find((s) => s.id === '2025-26');
    expect(s25).toBeDefined();
    expect(s25?.turnierDeConfig?.tournamentId).toBe(
      '925D6245-1FA1-496D-9810-1439487E5801',
    );
    expect(s25?.turnierDeConfig?.clubId).toBe('36');

    const venues25 = VenueArraySchema.parse(readJson('2025-26/venues.json'));
    const teams25 = TeamArraySchema.parse(readJson('2025-26/teams.json'));
    const ties25 = TieArraySchema.parse(readJson('2025-26/ties.json'));

    expect(teams25).toHaveLength(13);
    for (let n = 1; n <= 7; n++) {
      expect(
        teams25.some((t) => t.id === `bvm-${n}` && t.season === '2025/26' && t.category === 'senioren'),
      ).toBe(true);
    }
    for (const id of ['bvm-j1', 'bvm-j2', 'bvm-s1', 'bvm-m1', 'bvm-m2', 'bvm-m3']) {
      expect(
        teams25.some((t) => t.id === id && t.season === '2025/26' && t.category === 'jugend'),
      ).toBe(true);
    }
    expect(ties25.length).toBeGreaterThanOrEqual(120);
    const vIds25 = new Set(venues25.map((v) => v.id));
    const tIds25 = new Set(teams25.map((t) => t.id));
    for (const tie of ties25) {
      expect(tie.season).toBe('2025/26');
      expect(vIds25.has(tie.venueId)).toBe(true);
      expect(tIds25.has(tie.teamId)).toBe(true);
    }
    const fullScorecards = ties25.filter(
      (t) =>
        t.status === 'completed' && !summarizeTie(t).usesHeadlineFallback,
    );
    expect(fullScorecards.length).toBeGreaterThanOrEqual(30);
  });

  it('validates active 2026/27 club-config, venues, teams (Senioren + Jugend), and ties against Zod v4 schemas', () => {
    const config = ClubConfigSchema.parse(readJson('club-config.json'));
    const venues = VenueArraySchema.parse(readJson('2026-27/venues.json'));
    const teams = TeamArraySchema.parse(readJson('2026-27/teams.json'));
    const ties = TieArraySchema.parse(readJson('2026-27/ties.json'));

    expect(config.featuredTeamId ?? null).toBeNull();
    expect(config.enableYouthCategory).toBe(true);
    expect(teams).toHaveLength(15);
    expect(teams.filter((t) => t.category === 'senioren')).toHaveLength(7);
    expect(teams.filter((t) => t.category === 'jugend')).toHaveLength(8);
    expect(teams.some((t) => t.isFeatured)).toBe(false);
    expect(teams.find((t) => t.id === 'bvm-m2')?.scoringFormat).toBe('nrw-6-21');
    expect(teams.find((t) => t.id === 'bvm-j1')?.scoringFormat).toBe('nrw-8-21');
    expect(venues.length).toBeGreaterThanOrEqual(10);
    expect(ties.length).toBeGreaterThanOrEqual(150);

    // Ensure 6-match Mini ties contain Mini discipline codes
    const m2Completed = ties.find((t) => t.teamId === 'bvm-m2' && t.status === 'completed');
    expect(m2Completed).toBeDefined();
    expect(m2Completed?.disciplines).toHaveLength(6);
    expect(m2Completed?.disciplines.map((d) => d.code)).toEqual([
      '1D',
      '2D',
      '1E',
      '2E',
      '3E',
      '4E',
    ]);

    const venueIds = new Set(venues.map((v) => v.id));
    const teamIds = new Set(teams.map((t) => t.id));
    for (const tie of ties) {
      expect(venueIds.has(tie.venueId)).toBe(true);
      expect(teamIds.has(tie.teamId)).toBe(true);
    }
  });

  it('contains exact Dec 19, 2026 scorecard for 1. BV Mülheim 7 (match 3802)', () => {
    const ties = TieArraySchema.parse(readJson('2026-27/ties.json'));
    const dec19 = ties.find((t) => t.id === '2026-27-bvm-7-m3802');
    expect(dec19).toBeDefined();
    expect(dec19?.homeTeamName).toBe('Tbd. Osterfeld 2');
    expect(dec19?.awayTeamName).toBe('1. BV Mülheim 7');
    expect(dec19?.status).toBe('completed');

    const summary = summarizeTie(dec19!);
    expect(summary.homeMatches).toBe(6);
    expect(summary.awayMatches).toBe(2);
    expect(summary.usesHeadlineFallback).toBe(false);

    const he3 = dec19!.disciplines.find((d) => d.code === '3HE');
    expect(he3?.awayPlayers).toEqual(['Kadlag Dipraj']);
    expect(he3?.sets).toEqual([
      { home: 17, away: 21 },
      { home: 13, away: 21 },
    ]);

    const gd = dec19!.disciplines.find((d) => d.code === 'GD');
    expect(gd?.awayPlayers).toEqual(['Heiko Riedel', 'Anna Zeidler']);
  });

  it('validates official standings.json, rosters.json, and halls.json for both 2026-27 and 2025-26', () => {
    const expectedCounts = { '2026-27': 15, '2025-26': 13 } as const;
    for (const seasonId of ['2026-27', '2025-26'] as const) {
      const halls = HallArraySchema.parse(readJson(`${seasonId}/halls.json`));
      const rosters = TeamRosterArraySchema.parse(
        readJson(`${seasonId}/rosters.json`),
      );
      const standings = TeamStandingsArraySchema.parse(
        readJson(`${seasonId}/standings.json`),
      );

      expect(halls.length).toBeGreaterThanOrEqual(10);
      expect(halls.some((h) => h.isHomeHall)).toBe(true);
      expect(rosters).toHaveLength(expectedCounts[seasonId]);
      expect(standings).toHaveLength(expectedCounts[seasonId]);

      const bvm7Table = standings.find((s) => s.teamId === 'bvm-7');
      expect(bvm7Table?.rows.length).toBeGreaterThanOrEqual(6);
      expect(bvm7Table?.rows.some((r) => r.isBvm)).toBe(true);

      // Verify upgraded DBV VRL roster schema fields
      const bvm7Roster = rosters.find((r) => r.teamId === 'bvm-7');
      expect(bvm7Roster?.men.length).toBeGreaterThanOrEqual(10);
      expect(bvm7Roster?.women.length).toBeGreaterThanOrEqual(5);
      for (const entry of [...(bvm7Roster?.men ?? []), ...(bvm7Roster?.women ?? [])]) {
        expect(entry.rangCode).toMatch(/^7-\d+$/);
        expect(entry.teamNumber).toBe(7);
        expect(entry.vrlRank).toBeGreaterThan(0);
        expect(entry.gender === 'M' || entry.gender === 'F').toBe(true);
        expect(typeof entry.aktiv).toBe('boolean');
        expect(entry.spielerId).toMatch(/^\d{2}-\d+$/);
      }
    }

    // Active 2026-27 BVM 7 contains expected official VRL ranks (7-53..7-60)
    const rosters26 = TeamRosterArraySchema.parse(readJson('2026-27/rosters.json'));
    const m7_26 = rosters26.find((r) => r.teamId === 'bvm-7')!.men;
    expect(m7_26.find((p) => p.rangCode === '7-53')?.name).toBe('Peter McNeice');
    expect(m7_26.find((p) => p.rangCode === '7-55')?.name).toBe('Henrik Köhler');
    expect(m7_26.find((p) => p.rangCode === '7-56')?.name).toBe('Niklas Windhuis');
    expect(m7_26.find((p) => p.rangCode === '7-60')?.name).toBe('Kadlag Dipraj');
    expect(m7_26.find((p) => p.rangCode === '7-60')?.bemerkungen).toContain('nachgemeldet');

    // Active 2026-27 BVM 6 contains real inactive player (6-26 Sagana Jeyarajan)
    const m6_26_all = [
      ...rosters26.find((r) => r.teamId === 'bvm-6')!.men,
      ...rosters26.find((r) => r.teamId === 'bvm-6')!.women,
    ];
    expect(m6_26_all.some((p) => p.rangCode === '6-26' && !p.aktiv)).toBe(true);

    // Archived 2025-26 BVM 7 reflects official Rückrunde VRL ranks
    const rosters25 = TeamRosterArraySchema.parse(readJson('2025-26/rosters.json'));
    const m7_25 = rosters25.find((r) => r.teamId === 'bvm-7')!.men;
    expect(m7_25.find((p) => p.rangCode === '7-55')?.name).toBe('Peter McNeice');
    expect(m7_25.find((p) => p.rangCode === '7-56')?.name).toBe('Henrik Köhler');
  });

  it('captures retirement note in 1. BV Mülheim 7 vs Homberger TV 2 (match 3819)', () => {
    const ties = TieArraySchema.parse(readJson('2026-27/ties.json'));
    const md1 = ties.find((t) => t.id === '2026-27-bvm-7-m3819');
    expect(md1).toBeDefined();
    const summary = summarizeTie(md1!);
    expect(summary.homeMatches).toBe(5);
    expect(summary.awayMatches).toBe(3);

    const he3 = md1!.disciplines.find((d) => d.code === '3HE');
    expect(he3?.outcome).toBe('away_retired');
    expect(he3?.note).toContain('Arno Hohmann');
  });
});

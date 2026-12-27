import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { summarizeTie } from '../domain/aggregation';
import {
  ClubConfigSchema,
  SeasonManifestArraySchema,
  TeamArraySchema,
  TieArraySchema,
  VenueArraySchema,
} from '../domain/schemas';

function readJson(relPath: string): unknown {
  return JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'public/data', relPath), 'utf8'),
  );
}

describe('Multi-season manifest & seed data integrity', () => {
  it('validates seasons.json with exactly one active season and valid archived 2025-26 data', () => {
    const seasons = SeasonManifestArraySchema.parse(readJson('seasons.json'));
    const active = seasons.filter((s) => s.status === 'active');
    const archived = seasons.filter((s) => s.status === 'archived');
    expect(active).toHaveLength(1);
    expect(active[0]?.id).toBe('2026-27');
    expect(archived.some((s) => s.id === '2025-26')).toBe(true);

    const venues25 = VenueArraySchema.parse(readJson('2025-26/venues.json'));
    const teams25 = TeamArraySchema.parse(readJson('2025-26/teams.json'));
    const ties25 = TieArraySchema.parse(readJson('2025-26/ties.json'));

    expect(teams25.some((t) => t.id === 'bvm-7')).toBe(true);
    expect(ties25.length).toBeGreaterThanOrEqual(5);
    const vIds25 = new Set(venues25.map((v) => v.id));
    for (const tie of ties25) {
      expect(tie.status).toBe('completed');
      expect(vIds25.has(tie.venueId)).toBe(true);
      expect(summarizeTie(tie).usesHeadlineFallback).toBe(false);
    }
  });

  it('validates active 2026/27 club-config, venues, teams, and ties against Zod v4 schemas', () => {
    const config = ClubConfigSchema.parse(readJson('club-config.json'));
    const venues = VenueArraySchema.parse(readJson('2026-27/venues.json'));
    const teams = TeamArraySchema.parse(readJson('2026-27/teams.json'));
    const ties = TieArraySchema.parse(readJson('2026-27/ties.json'));

    expect(config.featuredTeamId ?? null).toBeNull();
    expect(teams).toHaveLength(7);
    expect(teams.some((t) => t.isFeatured)).toBe(false);
    expect(venues.length).toBeGreaterThanOrEqual(10);
    expect(ties.length).toBeGreaterThanOrEqual(60);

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

import { describe, expect, it } from 'vitest';
import { stripUndefined } from '../services/data/firebaseAdapter';
import {
  LocalStorageAdapter,
  TIE_OVERRIDES_STORAGE_KEY,
  mergeTiesWithOverrides,
  readLocalOverrides,
} from '../services/data/localAdapter';
import type { Tie } from '../types/domain';

const seedTie: Tie = {
  id: '2026-27-bvm-7-md05',
  season: '2026/27',
  teamId: 'bvm-7',
  category: 'senioren',
  matchday: 5,
  scheduledAt: '2027-01-09T18:00:00+01:00',
  isHome: true,
  homeTeamName: '1. BV Mülheim 7',
  awayTeamName: 'Gladbecker FC 2',
  opponentName: 'Gladbecker FC 2',
  venueId: 'westenergie',
  status: 'scheduled',
  tieWalkover: null,
  disciplines: [
    {
      code: '1HD',
      homePlayers: ['', ''],
      awayPlayers: ['', ''],
      sets: [],
      outcome: 'pending',
    },
  ],
  revision: 1,
  updatedAt: '2026-12-15T12:00:00+01:00',
  syncSource: 'seed',
};

describe('LocalStorageAdapter & override resilience', () => {
  it('merges newer localStorage overrides over seed data', () => {
    const override: Tie = {
      ...seedTie,
      status: 'live',
      revision: 3,
      updatedAt: '2027-01-09T18:20:00+01:00',
    };
    const merged = mergeTiesWithOverrides([seedTie], { [override.id]: override });
    expect(merged[0]?.status).toBe('live');
    expect(merged[0]?.revision).toBe(3);
  });

  it('recovers gracefully from corrupted localStorage JSON', () => {
    localStorage.setItem(TIE_OVERRIDES_STORAGE_KEY, '{not-valid-json');
    expect(readLocalOverrides()).toEqual({});
    expect(localStorage.getItem(TIE_OVERRIDES_STORAGE_KEY)).toBeNull();
  });

  it('exports valid JSON and rejects malformed imports via Zod', async () => {
    const adapter = new LocalStorageAdapter();
    const exported = adapter.exportTiesJson([seedTie]);
    const validImport = await adapter.importTiesJson(exported, [seedTie]);
    expect(validImport.result.ok).toBe(true);
    expect(validImport.result.importedCount).toBe(1);

    const invalidSyntax = await adapter.importTiesJson('nope', [seedTie]);
    expect(invalidSyntax.result.ok).toBe(false);

    const invalidSchema = await adapter.importTiesJson(
      JSON.stringify([{ id: '', bad: true }]),
      [seedTie],
    );
    expect(invalidSchema.result.ok).toBe(false);
  });

  it('strips nested undefined keys before Firestore writes', () => {
    const cleaned = stripUndefined({
      id: 't1',
      note: undefined,
      disciplines: [{ code: '1HD', court: undefined, sets: [{ home: 21, away: 14 }] }],
    });
    expect('note' in cleaned).toBe(false);
    expect('court' in cleaned.disciplines[0]!).toBe(false);
    expect(cleaned.disciplines[0]?.sets[0]).toEqual({ home: 21, away: 14 });
  });
});

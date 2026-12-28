import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  hasStoredCaptainPinToken,
  hashPin,
  isCaptainSessionUnlocked,
  setCaptainSessionUnlocked,
  verifyCaptainPin,
} from '../services/auth/pinAuth';
import { createDataAdapter } from '../services/data/dataAdapter';
import { stripUndefined } from '../services/data/firebaseAdapter';
import {
  LocalStorageAdapter,
  TIE_OVERRIDES_STORAGE_KEY,
  mergeTiesWithOverrides,
  readLocalOverrides,
} from '../services/data/localAdapter';
import {
  clearPendingQueue,
  dequeuePendingMutation,
  enqueuePendingMutation,
  getPendingQueueCount,
  readPendingQueue,
} from '../services/data/offlineQueue';
import type { ClubConfig, Tie } from '../types/domain';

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
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('falls back to LocalStorageAdapter when Firebase env vars are missing', () => {
    vi.stubEnv('VITE_FIREBASE_API_KEY', '');
    vi.stubEnv('VITE_FIREBASE_PROJECT_ID', '');
    const adapter = createDataAdapter();
    expect(adapter.mode).toBe('local');
  });

  it('preserves 100% of completed, scheduled (empty), and walkover ties across Export -> Import round-trip', async () => {
    const completedTie: Tie = {
      ...seedTie,
      id: 'roundtrip-completed',
      status: 'completed',
      disciplines: [
        {
          code: '1HD',
          homePlayers: ['Max Mustermann', 'Lukas Weber'],
          awayPlayers: ['Tom Schneider', 'Jan Klein'],
          sets: [
            { home: 21, away: 18 },
            { home: 19, away: 21 },
            { home: 21, away: 17 },
          ],
          outcome: 'completed',
        },
      ],
    };
    const scheduledEmptyTie: Tie = {
      ...seedTie,
      id: 'roundtrip-scheduled',
      status: 'scheduled',
      disciplines: [],
    };
    const walkoverTie: Tie = {
      ...seedTie,
      id: 'roundtrip-walkover',
      status: 'completed',
      tieWalkover: 'home_walkover_win',
      disciplines: [],
    };
    const input = [completedTie, scheduledEmptyTie, walkoverTie];

    const adapter = new LocalStorageAdapter();
    const exported = adapter.exportTiesJson(input);
    const { result, ties } = await adapter.importTiesJson(exported, input);

    expect(result.ok).toBe(true);
    expect(result.importedCount).toBe(3);
    expect(result.skippedCount).toBe(0);
    expect(ties).toHaveLength(3);
    expect(ties.find((t) => t.id === 'roundtrip-completed')?.disciplines[0]?.sets).toEqual([
      { home: 21, away: 18 },
      { home: 19, away: 21 },
      { home: 21, away: 17 },
    ]);
    expect(ties.find((t) => t.id === 'roundtrip-scheduled')?.status).toBe('scheduled');
    expect(ties.find((t) => t.id === 'roundtrip-walkover')?.tieWalkover).toBe(
      'home_walkover_win',
    );
  });

  it('persists, dequeues, clears, and recovers offlineQueue safely', () => {
    clearPendingQueue();
    expect(getPendingQueueCount()).toBe(0);

    enqueuePendingMutation(seedTie, '1HD');
    const q1 = enqueuePendingMutation({ ...seedTie, revision: 2 }, '1HD');
    expect(getPendingQueueCount()).toBe(1); // deduped by tieId + disciplineCode
    expect(q1[0]?.tieSnapshot.revision).toBe(2);

    const q2 = enqueuePendingMutation({ ...seedTie, id: 'tie-2' });
    expect(getPendingQueueCount()).toBe(2);

    dequeuePendingMutation(q1[0]!.id);
    expect(getPendingQueueCount()).toBe(1);
    expect(readPendingQueue()[0]?.id).toBe(q2[1]?.id);

    clearPendingQueue();
    expect(getPendingQueueCount()).toBe(0);

    localStorage.setItem('bvm_liga_pending_queue_2026-27', '{bad-json');
    expect(readPendingQueue()).toEqual([]);
  });

  it('hashes and verifies Captain PINs including per-team override hashes and session state', async () => {
    const salt = 'bvm-test-salt';
    const defaultPinHash = await hashPin('2026', salt);
    const team7Hash = await hashPin('7777', salt);
    const cfg: ClubConfig = {
      clubName: '1. BV Mülheim',
      clubFullName: '1. BV Mülheim e. V.',
      season: '2026/27',
      enableYouthCategory: false,
      privacy: { playerNameMode: 'full' },
      pinAuth: {
        algorithm: 'sha256',
        salt,
        defaultPinHash,
        teamPinHashes: { 'bvm-7': team7Hash },
      },
    };

    expect(await verifyCaptainPin('2026', cfg)).toBe(true);
    expect(await verifyCaptainPin('9999', cfg)).toBe(false);
    expect(await verifyCaptainPin('   ', cfg)).toBe(false);
    expect(await verifyCaptainPin('7777', cfg, 'bvm-7')).toBe(true);
    expect(await verifyCaptainPin('7777', cfg, 'bvm-6')).toBe(false);

    expect(isCaptainSessionUnlocked()).toBe(false);
    // Calling without a valid 64-char SHA-256 token must stay locked (no literal 'unlocked' bypass)
    setCaptainSessionUnlocked(true);
    expect(isCaptainSessionUnlocked()).toBe(false);
    expect(hasStoredCaptainPinToken()).toBe(false);
    setCaptainSessionUnlocked(true, {
      rememberDevice: true,
      pinToken: defaultPinHash,
    });
    expect(isCaptainSessionUnlocked()).toBe(true);
    expect(hasStoredCaptainPinToken()).toBe(true);
    setCaptainSessionUnlocked(false);
    expect(isCaptainSessionUnlocked()).toBe(false);
    expect(hasStoredCaptainPinToken()).toBe(false);
  });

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

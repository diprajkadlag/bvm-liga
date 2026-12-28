import { beforeEach, describe, expect, it } from 'vitest';
import {
  FeedbackEntrySchema,
  SetScoreSchema,
  TeamSchema,
  TeamStandingsSchema,
} from '../domain/schemas';
import {
  getStoredCaptainPinToken,
  hashPin,
  isCaptainSessionUnlocked,
  isTokenValidForConfig,
  setCaptainSessionUnlocked,
  verifyCaptainPinWithToken,
} from '../services/auth/pinAuth';
import { sanitizeForPdf } from '../services/pdf/matchReportPdf';
import type { ClubConfig } from '../types/domain';

describe('PIN auth hardening, schema hardening & PDF transliteration', () => {
  const sampleConfig: ClubConfig = {
    clubName: '1. BV Mülheim',
    clubFullName: '1. BV Mülheim e. V.',
    season: '2026/27',
    enableYouthCategory: true,
    privacy: { playerNameMode: 'full' },
    pinAuth: {
      algorithm: 'sha256',
      salt: 'bvm-test-salt',
      defaultPinHash: '',
    },
  };

  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
  });

  it('rejects literal "unlocked" token tampering and accepts only valid 64-char SHA-256 hashes', async () => {
    const validHash = await hashPin('2026', sampleConfig.pinAuth.salt);
    sampleConfig.pinAuth.defaultPinHash = validHash;
    expect(validHash).toMatch(/^[a-f0-9]{64}$/);

    localStorage.setItem('bvm_liga_captain_device_v1', 'unlocked');
    sessionStorage.setItem('bvm_liga_captain_session_v1', 'unlocked');
    expect(isCaptainSessionUnlocked()).toBe(false);
    expect(getStoredCaptainPinToken()).toBeNull();

    setCaptainSessionUnlocked(true); // missing pinToken -> must clear/refuse
    expect(isCaptainSessionUnlocked()).toBe(false);

    const matched = await verifyCaptainPinWithToken('2026', sampleConfig);
    expect(matched).toBe(validHash);
    expect(isTokenValidForConfig(validHash, sampleConfig)).toBe(true);
    expect(isTokenValidForConfig('0'.repeat(64), sampleConfig)).toBe(false);

    setCaptainSessionUnlocked(true, { rememberDevice: true, pinToken: validHash });
    expect(isCaptainSessionUnlocked()).toBe(true);
    expect(getStoredCaptainPinToken()).toBe(validHash);

    setCaptainSessionUnlocked(false);
    expect(isCaptainSessionUnlocked()).toBe(false);
  });

  it('rejects javascript: URLs, invalid SetScore, and non-date Feedback createdAt', () => {
    expect(
      TeamSchema.safeParse({
        id: 't1',
        number: 1,
        name: 'Team 1',
        shortName: 'T1',
        category: 'senioren',
        season: '2026/27',
        division: 'Test',
        scoringFormat: 'nrw-8-21',
        defaultVenueId: 'v1',
        roster: [],
        externalUrl: 'javascript:alert(1)',
      }).success,
    ).toBe(false);

    expect(
      TeamStandingsSchema.safeParse({
        teamId: 't1',
        season: '2026/27',
        division: 'Test',
        sourceUrl: 'javascript:alert(1)',
        updatedAt: '2026-12-28T10:00:00Z',
        rows: [],
      }).success,
    ).toBe(false);

    expect(SetScoreSchema.safeParse({ home: 30, away: 0 }).success).toBe(false);
    expect(SetScoreSchema.safeParse({ home: 21, away: 19 }).success).toBe(true);

    expect(
      FeedbackEntrySchema.safeParse({
        id: 'fb-bad',
        authorName: 'Max',
        category: 'bug',
        message: 'Valid feedback message',
        status: 'open',
        createdAt: 'not-a-date',
      }).success,
    ).toBe(false);
  });

  it('transliterates common European diacritics in sanitizeForPdf while keeping German umlauts', () => {
    expect(sanitizeForPdf('Łukasz Şahin Ğül')).toBe('Lukasz Sahin Gül');
    expect(sanitizeForPdf('Müller-Schröder · Straße')).toBe('Müller-Schröder · Straße');
  });
});

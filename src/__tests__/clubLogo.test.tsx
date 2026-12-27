import fs from 'node:fs';
import path from 'node:path';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ClubLogo } from '../components/brand/ClubLogo';
import { TeamClubCrest } from '../components/brand/TeamClubCrest';
import { clubConfig, getClubLogoUrl, getClubPdfLogoUrl } from '../config/clubConfig';
import { generateMatchReportPdf } from '../services/pdf/matchReportPdf';
import type { ClubConfig, Team, Tie, Venue } from '../types/domain';

const savePdfMock = vi.fn();

vi.mock('jspdf', async (importOriginal) => {
  const actual = await importOriginal<typeof import('jspdf')>();
  class TestJsPDF extends actual.jsPDF {
    constructor(...args: ConstructorParameters<typeof actual.jsPDF>) {
      super(...args);
      this.save = ((filename?: string) => {
        savePdfMock(filename);
        return this;
      }) as unknown as typeof this.save;
    }
  }
  return { ...actual, jsPDF: TestJsPDF };
});

const sampleClubConfig: ClubConfig = {
  clubName: '1. BV Mülheim',
  clubFullName: '1. Badminton-Verein Mülheim an der Ruhr e. V.',
  season: '2026/27',
  enableYouthCategory: false,
  privacy: { playerNameMode: 'full' },
  pinAuth: {
    algorithm: 'sha256',
    salt: 'test-salt',
    defaultPinHash: '0'.repeat(64),
  },
};

const sampleTeam: Team = {
  id: 'bvm-7',
  number: 7,
  name: '1. BV Mülheim 7',
  shortName: 'BVM 7',
  category: 'senioren',
  season: '2026/27',
  division: 'Kreisliga Nord 1',
  scoringFormat: 'nrw-8-21',
  defaultVenueId: 'westenergie',
  roster: [],
};

const sampleVenue: Venue = {
  id: 'westenergie',
  name: 'Westenergie Sporthalle',
  street: 'An den Sportstätten 6',
  postalCode: '45468',
  city: 'Mülheim an der Ruhr',
};

const sampleTie: Tie = {
  id: 'test-tie-1',
  season: '2026/27',
  teamId: 'bvm-7',
  category: 'senioren',
  matchday: 1,
  scheduledAt: '2026-09-12T18:00:00+02:00',
  isHome: true,
  homeTeamName: '1. BV Mülheim 7',
  awayTeamName: 'TV Test 1',
  opponentName: 'TV Test 1',
  venueId: 'westenergie',
  status: 'completed',
  tieWalkover: null,
  disciplines: [
    {
      code: '1HD',
      homePlayers: ['Max Mustermann', 'Lukas Weber'],
      awayPlayers: ['Stefan Becker', 'Thomas Braun'],
      sets: [
        { home: 21, away: 14 },
        { home: 21, away: 18 },
      ],
      outcome: 'completed',
    },
  ],
  revision: 1,
  updatedAt: '2026-09-12T20:00:00+02:00',
};

describe('Official 1. BV Mülheim club logo & branding', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    savePdfMock.mockClear();
  });

  it('stores a valid transparent RGBA PNG at public/club-logo.png', () => {
    const logoPath = path.resolve(process.cwd(), 'public', clubConfig.logoPath);
    expect(fs.existsSync(logoPath)).toBe(true);

    const buf = fs.readFileSync(logoPath);
    const pngMagic = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    expect(buf.length).toBeGreaterThan(1000);
    expect(buf.subarray(0, 8).equals(pngMagic)).toBe(true);

    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    const colorType = buf[25];
    expect(width).toBeGreaterThanOrEqual(256);
    expect(height).toBeGreaterThanOrEqual(256);
    expect(width).toBe(height);
    expect(colorType).toBe(6); // RGBA with alpha transparency
  });

  it('stores a compact opaque RGB PNG at public/club-logo-pdf.png for PDF export', () => {
    const pdfLogoPath = path.resolve(
      process.cwd(),
      'public',
      clubConfig.pdfLogoPath,
    );
    expect(fs.existsSync(pdfLogoPath)).toBe(true);

    const buf = fs.readFileSync(pdfLogoPath);
    const pngMagic = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    expect(buf.subarray(0, 8).equals(pngMagic)).toBe(true);
    expect(buf.readUInt32BE(16)).toBe(192);
    expect(buf.readUInt32BE(20)).toBe(192);
    expect(buf[25]).toBe(2); // opaque RGB, zero alpha/SMask bloat
    expect(buf.length).toBeLessThan(25_000);
  });

  it('resolves logo URL cleanly for relative and subpath GitHub Pages bases', () => {
    expect(getClubLogoUrl('./')).toBe('./club-logo.png');
    expect(getClubLogoUrl('/')).toBe('/club-logo.png');
    expect(getClubLogoUrl('/bvm-liga/')).toBe('/bvm-liga/club-logo.png');
    expect(getClubLogoUrl('/bvm-liga')).toBe('/bvm-liga/club-logo.png');
    expect(getClubLogoUrl('')).toBe('./club-logo.png');
    expect(getClubPdfLogoUrl('./')).toBe('./club-logo-pdf.png');
    expect(getClubPdfLogoUrl('/bvm-liga/')).toBe('/bvm-liga/club-logo-pdf.png');
  });

  it('renders the local official logo image and falls back to inline BvmCrest SVG on error', () => {
    const { container } = render(<ClubLogo size="md" surface="dark" />);

    const img = screen.getByRole('img', { name: '1. BV Mülheim' });
    expect(img.getAttribute('src')).toContain('club-logo.png');
    expect(container.querySelector('svg')).not.toBeInTheDocument();

    fireEvent.error(img);

    expect(
      screen.queryByRole('img', { name: '1. BV Mülheim' }),
    ).not.toBeInTheDocument();
    expect(container.querySelector('svg')).toBeInTheDocument();
  });

  it('embeds the compact flattened PNG logo inside the exported Spielbericht PDF', async () => {
    const logoBytes = fs.readFileSync(
      path.resolve(process.cwd(), 'public', clubConfig.pdfLogoPath),
    );
    const logoArrayBuffer = logoBytes.buffer.slice(
      logoBytes.byteOffset,
      logoBytes.byteOffset + logoBytes.byteLength,
    );

    const fetchMock = vi.fn(async (_url: string) => ({
      ok: true,
      arrayBuffer: async () => logoArrayBuffer,
    }));
    vi.stubGlobal('fetch', fetchMock);

    const { jsPDF } = await import('jspdf');
    const addImageSpy = vi.spyOn(
      jsPDF.API as unknown as { addImage: (...args: unknown[]) => unknown },
      'addImage',
    );

    const filename = await generateMatchReportPdf({
      tie: sampleTie,
      team: sampleTeam,
      venue: sampleVenue,
      clubConfig: sampleClubConfig,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('club-logo-pdf.png');
    expect(filename).toMatch(/^Spielbericht_BVM7_ST1_\d{4}-\d{2}-\d{2}\.pdf$/);
    expect(addImageSpy).toHaveBeenCalledTimes(1);
    const firstCall = addImageSpy.mock.calls[0] as unknown[] | undefined;
    expect(firstCall?.[1]).toBe('PNG');
    expect(String(firstCall?.[0])).toMatch(/^data:image\/png;base64,/);
    expect(savePdfMock).toHaveBeenCalledWith(filename);
  });

  it('still exports the PDF cleanly when local logo fetch fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('offline');
      }),
    );

    const { jsPDF } = await import('jspdf');
    const addImageSpy = vi.spyOn(
      jsPDF.API as unknown as { addImage: (...args: unknown[]) => unknown },
      'addImage',
    );

    const filename = await generateMatchReportPdf({
      tie: sampleTie,
      team: sampleTeam,
      venue: sampleVenue,
      clubConfig: sampleClubConfig,
    });

    expect(filename).toContain('Spielbericht_BVM7_ST1_');
    expect(addImageSpy).not.toHaveBeenCalled();
    expect(savePdfMock).toHaveBeenCalledWith(filename);
  });

  it('renders newly added opponent club logos eagerly inside TeamClubCrest with SVG fallback on error', () => {
    const { container } = render(<TeamClubCrest teamName="TV Refrath 1" size="sm" />);
    const img = screen.getByRole('img', { name: 'Vereinswappen TV Refrath' });
    expect(img.getAttribute('src')).toContain('logos/tv-refrath.png');
    expect(img.getAttribute('loading')).toBe('eager');
    expect(img.parentElement?.className).toContain('bg-white');

    fireEvent.error(img);
    expect(screen.queryByRole('img', { name: 'Vereinswappen TV Refrath' })).not.toBeInTheDocument();
    expect(container.querySelector('svg')).toBeInTheDocument();
  });
});

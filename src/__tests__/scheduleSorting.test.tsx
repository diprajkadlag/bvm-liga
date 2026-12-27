import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';

const mockConfig = {
  clubName: '1. BV Mülheim',
  clubFullName: '1. Badminton-Verein Mülheim an der Ruhr e. V.',
  season: '2026/27',
  enableYouthCategory: false,
  privacy: { playerNameMode: 'full' },
  pinAuth: {
    algorithm: 'sha256',
    salt: 'bvm-liga-2026-27',
    defaultPinHash:
      'd0e175843f2b4744041a9b70a7969ac4687235e3335a884080a8503190321965',
  },
};

const mockVenues = [
  {
    id: 'westenergie',
    name: 'Westenergie Sporthalle',
    street: 'An den Sportstätten 6',
    postalCode: '45468',
    city: 'Mülheim an der Ruhr',
  },
];

const mockTeams = [
  {
    id: 'bvm-1',
    number: 1,
    name: '1. BV Mülheim 1',
    shortName: 'BVM 1',
    category: 'senioren',
    season: '2026/27',
    division: '2. Bundesliga',
    scoringFormat: 'nrw-8-21',
    defaultVenueId: 'westenergie',
    roster: [],
  },
  {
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
  },
];

const mockTies = [
  {
    id: 'tie-bvm7-sep',
    season: '2026/27',
    teamId: 'bvm-7',
    category: 'senioren',
    matchday: 1,
    scheduledAt: '2026-09-12T18:00:00+02:00',
    isHome: true,
    homeTeamName: '1. BV Mülheim 7',
    awayTeamName: 'Opponent September',
    opponentName: 'Opponent September',
    venueId: 'westenergie',
    status: 'completed',
    tieWalkover: null,
    disciplines: [],
    revision: 1,
    updatedAt: '2026-09-12T21:00:00+02:00',
  },
  {
    id: 'tie-bvm7-dec',
    season: '2026/27',
    teamId: 'bvm-7',
    category: 'senioren',
    matchday: 7,
    scheduledAt: '2026-12-19T18:00:00+01:00',
    isHome: false,
    homeTeamName: 'Opponent December',
    awayTeamName: '1. BV Mülheim 7',
    opponentName: 'Opponent December',
    venueId: 'westenergie',
    status: 'completed',
    tieWalkover: null,
    disciplines: [],
    revision: 1,
    updatedAt: '2026-12-19T21:00:00+01:00',
  },
  {
    id: 'tie-bvm1-dec',
    season: '2026/27',
    teamId: 'bvm-1',
    category: 'senioren',
    matchday: 7,
    scheduledAt: '2026-12-19T18:00:00+01:00',
    isHome: true,
    homeTeamName: '1. BV Mülheim 1',
    awayTeamName: 'Opponent SameTime BVM1',
    opponentName: 'Opponent SameTime BVM1',
    venueId: 'westenergie',
    status: 'completed',
    tieWalkover: null,
    disciplines: [],
    revision: 1,
    updatedAt: '2026-12-19T21:00:00+01:00',
  },
  {
    id: 'tie-bvm7-jan',
    season: '2026/27',
    teamId: 'bvm-7',
    category: 'senioren',
    matchday: 8,
    scheduledAt: '2027-01-16T18:00:00+01:00',
    isHome: true,
    homeTeamName: '1. BV Mülheim 7',
    awayTeamName: 'Opponent January',
    opponentName: 'Opponent January',
    venueId: 'westenergie',
    status: 'scheduled',
    tieWalkover: null,
    disciplines: [],
    revision: 1,
    updatedAt: '2026-12-19T21:00:00+01:00',
  },
  {
    id: 'tie-bvm1-mar',
    season: '2026/27',
    teamId: 'bvm-1',
    category: 'senioren',
    matchday: 12,
    scheduledAt: '2027-03-14T11:00:00+01:00',
    isHome: false,
    homeTeamName: 'Opponent March',
    awayTeamName: '1. BV Mülheim 1',
    opponentName: 'Opponent March',
    venueId: 'westenergie',
    status: 'scheduled',
    tieWalkover: null,
    disciplines: [],
    revision: 1,
    updatedAt: '2026-12-19T21:00:00+01:00',
  },
];

function stubSeedFetch() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string | URL) => {
      const url = String(input);
      if (url.includes('club-config.json')) {
        return { ok: true, json: async () => mockConfig };
      }
      if (url.includes('venues.json')) {
        return { ok: true, json: async () => mockVenues };
      }
      if (url.includes('teams.json')) {
        return { ok: true, json: async () => mockTeams };
      }
      if (url.includes('ties.json')) {
        return { ok: true, json: async () => mockTies };
      }
      return { ok: false, status: 404 };
    }),
  );
}

function expectBefore(earlier: HTMLElement, later: HTMLElement) {
  expect(
    earlier.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
}

describe('SchedulePage latest-first sorting', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.location.hash = '';
  });

  it('shows completed BVM 7 matches latest-first (Dec 2026 before Sep 2026)', async () => {
    stubSeedFetch();
    window.location.hash = '#/spielplan?team=bvm-7&status=completed';
    render(<App />);

    const decMatch = await screen.findByText(/Opponent December/i);
    const sepMatch = screen.getByText(/Opponent September/i);
    expectBefore(decMatch, sepMatch);

    const decHeading = screen.getByRole('heading', { name: /Dezember 2026/i });
    const sepHeading = screen.getByRole('heading', { name: /September 2026/i });
    expectBefore(decHeading, sepHeading);
  });

  it('sorts all teams descending and breaks equal kickoff ties by teamId', async () => {
    stubSeedFetch();
    window.location.hash = '#/spielplan?team=all&venue=all&status=all';
    render(<App />);

    const marMatch = await screen.findByText(/Opponent March/i);
    const janMatch = screen.getByText(/Opponent January/i);
    const bvm1Dec = screen.getByText(/Opponent SameTime BVM1/i);
    const bvm7Dec = screen.getByText(/Opponent December/i);
    const sepMatch = screen.getByText(/Opponent September/i);

    expectBefore(marMatch, janMatch);
    expectBefore(janMatch, bvm1Dec);
    expectBefore(bvm1Dec, bvm7Dec);
    expectBefore(bvm7Dec, sepMatch);
  });

  it('sorts home, away, and upcoming filters latest-first', async () => {
    stubSeedFetch();
    window.location.hash = '#/spielplan?venue=home';
    const { unmount } = render(<App />);

    const homeJan = await screen.findByText(/Opponent January/i);
    const homeDec = screen.getByText(/Opponent SameTime BVM1/i);
    const homeSep = screen.getByText(/Opponent September/i);
    expectBefore(homeJan, homeDec);
    expectBefore(homeDec, homeSep);
    unmount();

    window.location.hash = '#/spielplan?venue=away';
    const { unmount: unmountAway } = render(<App />);
    const awayMar = await screen.findByText(/Opponent March/i);
    const awayDec = screen.getByText(/Opponent December/i);
    expectBefore(awayMar, awayDec);
    unmountAway();

    window.location.hash = '#/spielplan?status=upcoming';
    render(<App />);
    await waitFor(() => {
      expect(screen.getByText(/Opponent March/i)).toBeInTheDocument();
    });
    expectBefore(
      screen.getByText(/Opponent March/i),
      screen.getByText(/Opponent January/i),
    );
  });
});

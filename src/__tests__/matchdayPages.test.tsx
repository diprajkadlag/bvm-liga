import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import type { Team, Tie } from '../types/domain';
import {
  disciplinesWith,
  makeTeam,
  makeTie,
  sets,
  stubLeagueFetch,
} from './helpers/leagueFixtures';

const TEAM_6 = makeTeam({
  id: 'bvm-6',
  number: 6,
  name: '1. BV Mülheim 6',
  shortName: 'BVM 6',
});
const WON = disciplinesWith({
  '1HD': { sets: sets('21:15', '21:18'), outcome: 'completed' },
});

function openPage(
  hash: string,
  now: string,
  ties: Tie[],
  teams: Team[] = [makeTeam()],
) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(now));
  stubLeagueFetch({ ties, teams });
  window.location.hash = hash;
  return render(<App />);
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  window.location.hash = '';
});

describe('Live page on a matchday (Saturday, 16 January 2027)', () => {
  const finished = makeTie({
    id: 'finished',
    status: 'completed',
    disciplines: WON,
  });

  it('shows the results in the evening and does not say "spielfrei"', async () => {
    openPage(
      '#/live',
      '2027-01-16T22:00:00+01:00',
      [
        finished,
        makeTie({
          id: 'finished-6',
          teamId: 'bvm-6',
          homeTeamName: '1. BV Mülheim 6',
          status: 'completed',
          disciplines: WON,
        }),
        makeTie({ id: 'later', scheduledAt: '2027-01-23T17:00:00+01:00' }),
      ],
      [TEAM_6, makeTeam()],
    );
    expect(
      await screen.findByRole('heading', { name: 'Ergebnisse von heute' }),
    ).toBeInTheDocument();
    expect(screen.getByText('2 Begegnungen beendet')).toBeInTheDocument();
    expect(screen.getAllByText('Sieg')).toHaveLength(2);
    expect(screen.queryByText('Heute spielfrei')).not.toBeInTheDocument();
  });

  it('counts running and finished matches', async () => {
    openPage(
      '#/live',
      '2027-01-16T19:30:00+01:00',
      [
        finished,
        makeTie({
          id: 'live-6',
          teamId: 'bvm-6',
          homeTeamName: '1. BV Mülheim 6',
          status: 'live',
        }),
      ],
      [TEAM_6, makeTeam()],
    );
    expect(
      await screen.findByRole('heading', { name: 'Live-Spieltag' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('1 aktive Begegnung heute · 1 beendet'),
    ).toBeInTheDocument();
  });

  it('still shows a match that is running after midnight', async () => {
    openPage('#/live', '2027-01-17T00:20:00+01:00', [
      makeTie({ status: 'live', scheduledAt: '2027-01-16T20:30:00+01:00' }),
    ]);
    expect(
      await screen.findByRole('heading', { name: 'Live-Spieltag' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Heute spielfrei')).not.toBeInTheDocument();
  });

  it('says "spielfrei" when the only match of the day is cancelled', async () => {
    openPage('#/live', '2027-01-16T12:00:00+01:00', [
      makeTie({ id: 'cancelled', status: 'cancelled' }),
      makeTie({
        id: 'next',
        awayTeamName: 'VfB GW Mülheim 5',
        scheduledAt: '2027-01-23T17:00:00+01:00',
      }),
    ]);
    expect(await screen.findByText('Heute spielfrei')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /VfB GW Mülheim 5/ }),
    ).toBeInTheDocument();
  });
});

describe('Live page on a day without a match (Friday, 15 January 2027)', () => {
  const NOW = '2027-01-15T20:00:00+01:00';
  const TEAM_5 = makeTeam({
    id: 'bvm-5',
    number: 5,
    name: '1. BV Mülheim 5',
    shortName: 'BVM 5',
  });
  const teams = [TEAM_5, TEAM_6, makeTeam()];
  const nextOf6 = makeTie({
    id: 'next-6',
    teamId: 'bvm-6',
    homeTeamName: '1. BV Mülheim 6',
    awayTeamName: 'Homberger TV 2',
    scheduledAt: '2027-01-16T18:00:00+01:00',
  });
  const lastOf7 = makeTie({
    id: 'last-7',
    status: 'completed',
    disciplines: WON,
    scheduledAt: '2026-12-19T17:00:00+01:00',
  });
  const section = (name: string) =>
    within(screen.getByRole('heading', { name }).closest('section')!);

  it('tells how many days are left, for the club and for each team', async () => {
    openPage(
      '#/live',
      NOW,
      [
        nextOf6,
        makeTie({ id: 'next-7', scheduledAt: '2027-01-23T17:00:00+01:00' }),
        lastOf7,
      ],
      teams,
    );
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Heute spielfrei' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Nächster Spieltag morgen')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'BVM 7' }));
    expect(
      screen.getByText('Nächster Spieltag von BVM 7 in 8 Tagen'),
    ).toBeInTheDocument();
    expect(
      section('Als Nächstes').getByRole('link', { name: /Tbd\. Osterfeld 2/ }),
    ).toHaveAttribute('href', '#/match/next-7');
    const last = section('Letztes Ergebnis');
    expect(last.getByText('Sieg')).toBeInTheDocument();
    expect(last.getByText('Heim')).toBeInTheDocument();
    expect(last.getByRole('link', { name: 'Alle ansehen' })).toHaveAttribute(
      'href',
      '#/spielplan?team=bvm-7&status=completed',
    );

    fireEvent.click(screen.getByRole('button', { name: 'BVM 5' }));
    expect(
      screen.getByText('Für BVM 5 ist kein weiterer Spieltag geplant'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Als Nächstes')).not.toBeInTheDocument();
    expect(screen.queryByText('Letztes Ergebnis')).not.toBeInTheDocument();
  });

  it('shows the place of the next match and the way to the hall', async () => {
    openPage('#/live', NOW, [makeTie()]);
    await screen.findByText('Heute spielfrei');
    const next = section('Als Nächstes');
    expect(next.getByRole('article')).toHaveTextContent(
      'Ludwig-Wolker-Str. 35, Mülheim an der Ruhr',
    );
    expect(next.getByRole('link', { name: 'Route zu Sporthalle' })).toHaveAttribute(
      'href',
      expect.stringContaining('google.com/maps'),
    );
  });

  it('opens all matches of the next matchday, also with a favourite team', async () => {
    localStorage.setItem('bvm_liga_my_team_v1', 'bvm-7');
    openPage('#/live', NOW, [nextOf6, makeTie({ id: 'next-7' })], teams);
    expect(
      await screen.findByText('Nächster Spieltag von BVM 7 morgen'),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Alle' }));
    fireEvent.click(screen.getByRole('button', { name: 'Alle 2 Spiele' }));

    await screen.findByRole('heading', { name: 'Samstag, 16. Januar 2027' });
    expect(screen.getByRole('button', { name: 'Alle (2)' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getAllByRole('article')).toHaveLength(2);
  });

  it('goes back to "Heute spielfrei" from the matches of another day', async () => {
    openPage('#/live', NOW, [nextOf6, makeTie({ id: 'next-7' })], teams);
    fireEvent.click(await screen.findByRole('button', { name: 'Alle 2 Spiele' }));
    await screen.findByRole('heading', { name: 'Samstag, 16. Januar 2027' });
    // The button is gone, so the keyboard and the screen reader start in the new view
    expect(screen.getByRole('main', { name: 'Live' })).toHaveFocus();

    act(() => window.history.back());
    expect(await screen.findByText('Heute spielfrei')).toBeInTheDocument();
  });

  it('keeps the chosen team in the address', async () => {
    localStorage.setItem('bvm_liga_my_team_v1', 'bvm-7');
    const { unmount } = openPage('#/live?team=bvm-6', NOW, [nextOf6, makeTie()], teams);
    expect(
      await screen.findByText('Nächster Spieltag von BVM 6 morgen'),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Alle' }));
    expect(screen.getByText('Nächster Spieltag morgen')).toBeInTheDocument();
    expect(window.location.hash).toBe('#/live?team=all');
    unmount();

    openPage('#/live?team=unbekannt', NOW, [nextOf6, makeTie()], teams);
    expect(await screen.findByText('Nächster Spieltag morgen')).toBeInTheDocument();
  });

  it('shows both matches when a team plays two times on one day', async () => {
    openPage('#/live?team=bvm-7', NOW, [
      makeTie({ id: 'noon', scheduledAt: '2027-01-16T12:00:00+01:00' }),
      makeTie({
        id: 'evening',
        isHome: false,
        homeTeamName: 'Homberger TV 2',
        awayTeamName: '1. BV Mülheim 7',
      }),
      // A walkover is not played, so it is not a match that comes next
      makeTie({ id: 'walkover', status: 'completed', tieWalkover: 'home_walkover_win' }),
    ]);
    await screen.findByText('Nächster Spieltag von BVM 7 morgen');
    const next = section('Als Nächstes');
    const [noon, evening] = next.getAllByRole('article');
    expect(next.getAllByRole('article')).toHaveLength(2);
    expect(noon).toHaveTextContent('Sa., 16.01. · 12:00 UhrHeim');
    expect(evening).toHaveTextContent('Sa., 16.01. · 17:00 UhrAuswärts');
    expect(next.queryByRole('button', { name: /^Alle/ })).not.toBeInTheDocument();
  });

  it('does not count the days to the old date of a moved match', async () => {
    openPage('#/live', NOW, [
      makeTie({ id: 'moved', status: 'postponed' }),
      makeTie({ id: 'fixed', scheduledAt: '2027-01-23T17:00:00+01:00' }),
    ]);
    expect(
      await screen.findByText('Nächster Spieltag in 8 Tagen'),
    ).toBeInTheDocument();
    expect(
      section('Als Nächstes').getByRole('link', { name: /Osterfeld/ }),
    ).toHaveAttribute('href', '#/match/fixed');
  });

  it('does not take a walkover of a later day for the last result', async () => {
    openPage('#/live', NOW, [
      makeTie({ status: 'completed', disciplines: WON }),
      lastOf7,
    ]);
    expect(
      await screen.findByText('Zurzeit ist kein weiterer Spieltag geplant'),
    ).toBeInTheDocument();
    expect(section('Letztes Ergebnis').getByRole('link', { name: /Osterfeld/ })).toHaveAttribute(
      'href',
      '#/match/last-7',
    );
  });
});

describe('Next match of a team', () => {
  const ties = [
    makeTie({ id: 'today', status: 'live' }),
    makeTie({
      id: 'later',
      opponentName: 'VfB GW Mülheim 5',
      scheduledAt: '2027-01-23T17:00:00+01:00',
    }),
  ];

  async function openTeam() {
    fireEvent.click(await screen.findByRole('button', { name: /1\. BV Mülheim 7/ }));
    return screen.getByRole('link', { name: /Nächstes/ });
  }

  it('is not in the list of teams, only in the opened team', async () => {
    openPage('#/teams', '2027-01-16T20:30:00+01:00', ties);
    const row = await screen.findByRole('button', { name: /1\. BV Mülheim 7/ });
    expect(row).not.toHaveTextContent(/Osterfeld|Heim|Auswärts|\d{2}:\d{2}/);
    expect(await openTeam()).toHaveTextContent('Tbd. Osterfeld 2');
  });

  it('stays the running match, also hours after its start', async () => {
    openPage('#/teams', '2027-01-16T20:30:00+01:00', ties);
    expect(await openTeam()).toHaveTextContent('Tbd. Osterfeld 2');
  });

  it('is the following one as soon as the match has ended', async () => {
    openPage('#/teams', '2027-01-16T20:30:00+01:00', [
      { ...ties[0]!, status: 'completed', disciplines: WON },
      ties[1]!,
    ]);
    expect(await openTeam()).toHaveTextContent('VfB GW Mülheim 5');
  });
});

describe('Label of a match without a result', () => {
  async function labelOfTheCard(view: string, now: string) {
    const { unmount } = openPage(`#/spielplan?view=${view}`, now, [makeTie()]);
    const [opponent] = await screen.findAllByText('Tbd. Osterfeld 2');
    const card = opponent!.closest<HTMLElement>('[data-tie-state]')!;
    const label = within(card).getByText(/^(Offen|Anstehend)$/).textContent;
    unmount();
    return label;
  }

  it.each(['karten', 'liste', 'wochenende'])(
    'is "Anstehend" before the match and "Offen" on the next day (%s)',
    async (view) => {
      expect(await labelOfTheCard(view, '2027-01-16T10:00:00+01:00')).toBe(
        'Anstehend',
      );
      expect(await labelOfTheCard(view, '2027-01-17T10:00:00+01:00')).toBe(
        'Offen',
      );
    },
  );
});

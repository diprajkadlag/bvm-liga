import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { jsPDF } from 'jspdf';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { RosterPanel } from '../components/teams/RosterPanel';
import { computeTeamRecord, formatLeaguePoints, summarizeTie } from '../domain/aggregation';
import { buildReportContent, listMissingFields } from '../domain/matchReport';
import { TieArraySchema, TolerantTieSchema } from '../domain/schemas';
import {
  createEmptyDisciplines,
  evaluateDiscipline,
  getSetWinner,
  getWinnerFromSets,
  validateDisciplineSets,
} from '../domain/scoring';
import { reconcileTie } from '../domain/tieReconcile';
import { renderMatchReport } from '../services/pdf/matchReportPdf';
import {
  getDisciplineOrderForTie,
  type DisciplineMatch,
  type RankedRosterEntry,
  type Tie,
} from '../types/domain';
import { buildPlayerRecordMap } from '../utils/playerStats';
import {
  disciplinesWith,
  makeTeam,
  makeTie,
  sets,
  stubLeagueFetch,
} from './helpers/leagueFixtures';

/** The Bundesliga: 7 games, best of 5 sets to 11. All players are invented. */
const FORMAT = 'bl-7-11';
const game = (home: string[], away: string[], ...scores: string[]): Partial<DisciplineMatch> => ({
  homePlayers: home,
  awayPlayers: away,
  sets: sets(...scores),
  outcome: 'completed',
});
const CARD = disciplinesWith(
  {
    '1HD': game(['Tom Weiß', 'Lars Kern'], ['Ulf Alt', 'Rolf Neu'], '11:5', '5:11', '15:14', '9:11', '12:10'),
    '2HD': game(['Kai Berg', 'Jan Wald'], ['Udo Quer', 'Bo Lang'], '11:5', '11:7', '11:9'),
    DD: game(['Pia Blum', 'Ida Feld'], ['Eva Rot', 'Ada Grün'], '5:11', '7:11', '9:11'),
    '1HE': game(['Tom Weiß'], ['Ulf Alt'], '11:5', '11:7', '11:9'),
    '2HE': game(['Kai Berg'], ['Udo Quer'], '5:11', '7:11', '9:11'),
    DE: game(['Pia Blum'], ['Eva Rot'], '5:11', '7:11', '9:11'),
    GD: game(['Lars Kern', 'Ida Feld'], ['Rolf Neu', 'Ada Grün'], '11:5', '11:7', '11:9'),
  },
  FORMAT,
);
const TEAM = makeTeam({
  id: 'bvm-1',
  number: 1,
  name: '1. BV Mülheim 1',
  shortName: 'BVM 1',
  division: '1. Bundesliga',
  scoringFormat: FORMAT,
  groupCode: 'O19-GW-B1',
  groupNumber: undefined,
  externalUrl: 'https://www.badminton.de/bundesliga/mannschaft/1-bv-muelheim/',
});
const makeBundesligaTie = (overrides: Partial<Tie> = {}) =>
  makeTie({
    id: '2026-27-bvm-1-m31',
    teamId: 'bvm-1',
    homeTeamName: '1. BV Mülheim 1',
    awayTeamName: 'TV Musterstadt',
    opponentName: 'TV Musterstadt',
    venueId: 'offen',
    disciplines: createEmptyDisciplines(FORMAT),
    ...overrides,
  });
const PLAYED = makeBundesligaTie({ status: 'completed', disciplines: CARD });

describe('Rules of the Bundesliga', () => {
  it.each([
    ['11:9', 'home'],
    ['10:12', 'away'],
    ['14:12', 'home'],
    ['15:13', 'home'],
    ['14:15', 'away'],
    ['11:10', null],
    ['13:10', null],
    ['15:12', null],
    ['16:14', null],
    ['21:15', null],
  ])('set %s: winner %s', (score, winner) => {
    expect(getSetWinner(sets(score)[0]!, FORMAT)).toBe(winner);
  });

  it('needs three sets, and the other leagues still need two', () => {
    expect(getWinnerFromSets(sets('11:5', '11:5'), FORMAT)).toBeNull();
    expect(getWinnerFromSets(sets('11:5', '11:5', '11:5'), FORMAT)).toBe('home');
    expect(getWinnerFromSets(sets('21:5', '21:5'))).toBe('home');
    const full = sets('11:5', '5:11', '11:5', '5:11', '11:5');
    expect(validateDisciplineSets(full, 'completed', FORMAT).errors).toEqual([]);
    expect(validateDisciplineSets(full.slice(0, 2), 'completed', FORMAT).valid).toBe(false);
    expect(
      validateDisciplineSets(sets('11:5', '11:5', '11:5', '11:5'), 'completed', FORMAT).valid,
    ).toBe(false);
  });

  it('rates a walkover with 33:0 points and fills up the sets of a retirement', () => {
    const base = CARD[3]!;
    expect(evaluateDiscipline({ ...base, sets: [], outcome: 'home_walkover_win' })).toMatchObject({
      setsWon: [3, 0], points: [33, 0], displaySets: ['11:0', '11:0', '11:0'],
    });
    expect(
      evaluateDiscipline({ ...base, sets: sets('11:5', '3:7'), outcome: 'away_retired' }),
    ).toMatchObject({ winner: 'home', setsWon: [3, 0], points: [33, 12] });
  });

  it.each([
    [7, 0, 3, 0],
    [6, 1, 3, 0],
    [5, 2, 2, 0],
    [4, 3, 2, 1],
    [3, 4, 1, 2],
    [1, 6, 0, 3],
  ])('%i:%i gives %i:%i points', (home, away, pointsHome, pointsAway) => {
    const tie = makeBundesligaTie({ status: 'completed', officialHeadlineScore: { home, away } });
    expect(summarizeTie(tie).leaguePoints).toEqual({ home: pointsHome, away: pointsAway });
  });

  it('rates a team that did not come with 7:0, 21:0 and 231:0', () => {
    const tie = makeBundesligaTie({ status: 'completed', tieWalkover: 'away_walkover_win' });
    expect(summarizeTie(tie)).toMatchObject({
      awayMatches: 7, awaySets: 21, awayPoints: 231, leaguePoints: { home: 0, away: 3 },
    });
  });

  it('has a record without minus points', () => {
    const record = computeTeamRecord('bvm-1', [PLAYED]);
    expect(record).toMatchObject({ wins: 1, leaguePointsFor: 2, matchesFor: 4, setsFor: 12 });
    expect(formatLeaguePoints(record)).toBe('2');
    expect(formatLeaguePoints({ leaguePointsFor: 9, leaguePointsAgainst: 5 })).toBe('9:5');
  });

  it('counts the games of a player', () => {
    expect(buildPlayerRecordMap([PLAYED], 'bvm-1').get('Kai Berg')).toMatchObject({
      played: 2, wins: 1, losses: 1,
    });
  });

  it('stays the same when the app stores and reads it', () => {
    expect(TieArraySchema.parse([PLAYED])[0]!.disciplines).toEqual(CARD);
    expect(TolerantTieSchema.parse(PLAYED).disciplines).toEqual(CARD);
  });

  it('keeps 7 games when a captain entered a line-up before the match', () => {
    const entered = makeBundesligaTie({
      disciplines: disciplinesWith({ '1HE': { homePlayers: ['Tom Weiß'] } }, FORMAT),
      updatedAt: '2027-01-16T10:00:00.000Z',
    });
    const merged = reconcileTie(makeBundesligaTie(), entered);
    expect(getDisciplineOrderForTie(merged)).toHaveLength(7);
    expect(merged.disciplines.find((d) => d.code === '1HE')?.homePlayers).toEqual(['Tom Weiß']);
  });
});

describe('Match report of the Bundesliga', () => {
  const content = buildReportContent({ tie: PLAYED, team: TEAM });

  it('has 7 rows and does not ask for a number that the Bundesliga has not', () => {
    expect(content.rows).toHaveLength(7);
    expect(content.totals.matches).toEqual([4, 3]);
    expect(listMissingFields(content)).toEqual(['Austragungsstätte']);
    const other = buildReportContent({ tie: makeTie(), team: makeTeam() });
    expect(other).not.toHaveProperty('bundesliga');
  });

  it('draws five sets side by side on one page', () => {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: false });
    renderMatchReport(doc, content);
    const raw = doc.output();
    expect(doc.getNumberOfPages()).toBe(1);
    for (const text of ['1. Satz', '5. Satz', 'HE2', 'GD']) expect(raw).toContain(`(${text}) Tj`);
    expect(raw).not.toContain('(HE3) Tj');
    expect(raw).not.toContain('BLV-NRW');
  });
});

describe('Pages with a Bundesliga match', () => {
  function openPage(hash: string, ties: Tie[]) {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2027-01-16T12:00:00+01:00'));
    stubLeagueFetch({ ties, teams: [TEAM] });
    window.location.hash = hash;
    return render(<App />);
  }
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    window.location.hash = '';
  });
  const matchPage = '#/match/2026-27-bvm-1-m31';

  it('shows 7 games with 5 sets', async () => {
    openPage(matchPage, [PLAYED]);
    expect(await screen.findByText('Spielbericht · 7 Disziplinen')).toBeInTheDocument();
    const table = screen.getByRole('table');
    expect(within(table).getByText('Satz 5')).toBeInTheDocument();
    expect(within(table).queryByText('3. HE')).not.toBeInTheDocument();
    expect(within(table).getByLabelText('15:14')).toBeInTheDocument();
    expect(screen.getByText('Spielort nicht verfügbar')).toBeInTheDocument();
  });

  it('says that there are no single results and links to the official page', async () => {
    openPage(matchPage, [
      makeBundesligaTie({ status: 'completed', officialHeadlineScore: { home: 6, away: 1 } }),
    ]);
    expect(await screen.findByText('Einzelergebnisse nicht verfügbar.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Zur offiziellen Seite' })).toHaveAttribute(
      'href',
      TEAM.externalUrl,
    );
  });

  it('gives a captain the line-up, but no counting to 21', async () => {
    openPage(matchPage, [makeBundesligaTie()]);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /Live-Eingabe/ }));
    await user.type(await screen.findByLabelText('Team-PIN'), '2026');
    await user.click(screen.getByRole('button', { name: 'Entsperren' }));
    expect(await screen.findByText('Ergebnisse kommen automatisch')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByRole('button', { name: /Zählen|bearbeiten/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Aufstellung \(alle 7 Spiele\)/ }));
    expect(await screen.findByText(/Schritt 1 von 7/)).toBeInTheDocument();
  });

  it('says that there are no data when the season has no match of the team', async () => {
    openPage('#/teams?tab=bilanzen&team=bvm-1', []);
    expect(await screen.findByText('Daten nicht verfügbar')).toBeInTheDocument();
    expect(screen.queryByText(/^Noch keine/)).not.toBeInTheDocument();
  });

  it.each([
    ['0–0', [PLAYED]],
    ['—', []],
  ])('shows %s for a player without a game', (record, ties) => {
    const player: RankedRosterEntry = {
      id: 'p1',
      teamNumber: 1,
      vrlRank: 1,
      rangCode: '1-1',
      teamLocalRank: 1,
      rank: 1,
      gender: 'M',
      name: 'Nils Ersatz',
      firstName: 'Nils',
      lastName: 'Ersatz',
      aktiv: true,
      bemerkungen: 'neu',
    };
    render(
      <RosterPanel
        roster={{ teamId: 'bvm-1', season: '2026/27', men: [player], women: [] }}
        team={TEAM}
        ties={ties}
        playerNameMode="full"
        onOpenStats={() => {}}
      />,
    );
    const row = screen.getByText('Nils Ersatz').closest('tr')!;
    expect(within(row).getAllByRole('cell').at(-1)).toHaveTextContent(record);
  });

  it('has a text and no 8-game planner in the tab "Planer"', async () => {
    openPage('#/teams?tab=planer&team=bvm-1', [PLAYED]);
    expect(await screen.findByText(/In der Bundesliga gibt es 7 Spiele/)).toBeInTheDocument();
  });
});

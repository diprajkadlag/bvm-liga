import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { CourtScorerDrawer } from '../components/captain/CourtScorerDrawer';
import { LineupWizardModal } from '../components/captain/LineupWizardModal';
import { LineupPlannerPanel } from '../components/teams/LineupPlannerPanel';
import type {
  DisciplineCode,
  DisciplineMatch,
  PlayerChoice,
  PlayerChoices,
  RankedRosterEntry,
  TeamRoster,
} from '../types/domain';
import {
  disciplinesWith,
  emptyDisciplines,
  makeTeam,
  makeTie,
  stubLeagueFetch,
} from './helpers/leagueFixtures';

const choice = (rangCode: string, name: string): PlayerChoice => ({ rangCode, name });

function ranked(rangCode: string, name: string, gender: 'M' | 'F' = 'M'): RankedRosterEntry {
  const [firstName = '', lastName = ''] = name.split(' ');
  const [team = 0, vrlRank = 0] = rangCode.split('-').map(Number);
  return {
    id: `${rangCode}-${gender}`,
    teamNumber: team,
    vrlRank,
    rangCode,
    teamLocalRank: 1,
    rank: 1,
    gender,
    name,
    firstName,
    lastName,
    aktiv: true,
    bemerkungen: '',
  };
}

const OPPONENT = 'Tbd. Osterfeld 2';
const OPPONENT_PLAYERS: PlayerChoices = {
  men: [choice('2-8', 'Stefan Becker'), choice('2-9', 'Thomas Braun')],
  women: [choice('2-3', 'Petra Sommer')],
  fromOtherTeams: {
    men: [choice('M1-1', 'Levin Hartwig')],
    women: [choice('3-6', 'Tanja Ebert')],
  },
};

const TEAM_7 = makeTeam();
const TEAM_8 = makeTeam({ id: 'bvm-8', number: 8, name: '1. BV Mülheim 8', shortName: 'BVM 8' });
const ROSTER_7: TeamRoster = {
  teamId: 'bvm-7',
  season: '2026/27',
  men: [ranked('7-55', 'Lukas Weber')],
  women: [ranked('7-31', 'Laura Schulz', 'F')],
  fromOtherTeams: { men: [ranked('8-70', 'Max Ersatz')], women: [] },
};
const ROSTER_8: TeamRoster = {
  teamId: 'bvm-8',
  season: '2026/27',
  men: [ranked('8-70', 'Max Ersatz'), ranked('8-71', 'Udo Acht')],
  women: [],
};
const ROSTERS = new Map([
  ['bvm-7', ROSTER_7],
  ['bvm-8', ROSTER_8],
]);

const namesOf = (isHomeBvm: boolean) => ({
  homeTeamName: isHomeBvm ? TEAM_7.name : OPPONENT,
  awayTeamName: isHomeBvm ? OPPONENT : TEAM_7.name,
  isHomeBvm,
});

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
  window.location.hash = '';
});

describe('Lineup wizard: lists of both teams', () => {
  function openWizard({
    disciplines = disciplinesWith({}),
    isHomeBvm = true,
    hasOpponentList = true,
  } = {}) {
    const user = userEvent.setup();
    const onSaveAll = vi.fn(async (next: DisciplineMatch[]) => void next);
    render(
      <LineupWizardModal
        disciplines={disciplines}
        {...namesOf(isHomeBvm)}
        opponentName={OPPONENT}
        bvmTeam={TEAM_7}
        allTeams={[TEAM_7, TEAM_8]}
        rostersByTeamId={ROSTERS}
        opponentPlayers={hasOpponentList ? OPPONENT_PLAYERS : undefined}
        opponentSlotsFromGuest={new Set()}
        onSaveAll={onSaveAll}
        onClose={() => undefined}
      />,
    );
    return {
      user,
      tap: (name: string | RegExp) => user.click(screen.getByRole('button', { name })),
      save: async (code: DisciplineCode) => {
        await user.click(screen.getByRole('button', { name: 'Aufstellung speichern' }));
        await waitFor(() => expect(onSaveAll).toHaveBeenCalledOnce());
        return onSaveAll.mock.calls[0]![0].find((d) => d.code === code)!;
      },
    };
  }

  it.each([
    ['at home', true],
    ['away', false],
  ])('puts tapped players of both teams on their side, %s', async (_, isHomeBvm) => {
    const wizard = openWizard({ isHomeBvm });
    await wizard.tap(/Lukas Weber/);
    await wizard.tap(/Max Ersatz/);
    await wizard.tap(/Levin Hartwig/);
    await wizard.tap(/Stefan Becker/);
    // A second tap takes a name out again
    await wizard.tap(/Levin Hartwig/);
    await wizard.tap(/Thomas Braun/);

    const own = ['Lukas Weber', 'Max Ersatz'];
    const opponent = ['Thomas Braun', 'Stefan Becker'];
    expect(await wizard.save('1HD')).toMatchObject({
      homePlayers: isHomeBvm ? own : opponent,
      awayPlayers: isHomeBvm ? opponent : own,
    });
  });

  it('offers only players who can play the game, and counts their games', async () => {
    const wizard = openWizard({
      disciplines: disciplinesWith({
        '1HD': { awayPlayers: ['Stefan Becker', 'Thomas Braun'] },
        '1HE': { awayPlayers: ['Stefan Becker'] },
      }),
    });
    expect(screen.getByRole('button', { name: '2-8 Stefan Becker 2×' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.queryByText('Petra Sommer')).toBeNull();

    await wizard.tap('DD');
    expect(screen.getByRole('button', { name: '2-3 Petra Sommer' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '3-6 Tanja Ebert' })).toBeInTheDocument();
    expect(screen.queryByText('Stefan Becker')).toBeNull();

    await wizard.tap('GD');
    expect(screen.getAllByText('Herren (1 wählen)')).toHaveLength(2);
    expect(screen.getByRole('button', { name: /Stefan Becker/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Petra Sommer/ })).toBeInTheDocument();
  });

  it('shows an own player from another team only one time', async () => {
    const wizard = openWizard();
    await wizard.tap('Ersatz aus tieferen Teams (+1)');
    expect(screen.getByRole('button', { name: /Udo Acht/ })).toBeInTheDocument();
    expect(screen.getAllByText('Max Ersatz')).toHaveLength(1);
  });

  it('offers a typed name again when no list has it', async () => {
    const wizard = openWizard({
      disciplines: disciplinesWith({
        '1HD': { awayPlayers: ['Stefan Becker', 'Gast Spieler'] },
      }),
    });
    await wizard.tap('2. HD');
    expect(screen.queryByRole('button', { name: '+ Stefan Becker' })).toBeNull();
    await wizard.tap('+ Gast Spieler');
    await wizard.tap('+ Gast Spieler');
    expect((await wizard.save('2HD')).awayPlayers).toEqual(['Gast Spieler', '']);
  });

  it('jumps to the opponent, and works without a list as before', async () => {
    const wizard = openWizard({ hasOpponentList: false });
    expect(screen.queryByText('Meldeliste des Gegners')).toBeNull();
    await wizard.tap('Zum Gegner');
    expect(screen.getByRole('heading', { name: `Gegner · ${OPPONENT}` })).toHaveFocus();
    await wizard.user.type(screen.getByLabelText('Gegner Spieler 1'), 'Gast Spieler');
    expect((await wizard.save('1HD')).awayPlayers).toEqual(['Gast Spieler', '']);
  });
});

describe('Scorer: lists of both teams', () => {
  async function openLineup(code: DisciplineCode, isHomeBvm = true) {
    const user = userEvent.setup();
    const saved: DisciplineMatch[] = [];
    render(
      <CourtScorerDrawer
        discipline={emptyDisciplines().find((d) => d.code === code)!}
        {...namesOf(isHomeBvm)}
        bvmTeam={TEAM_7}
        allTeams={[TEAM_7, TEAM_8]}
        rostersByTeamId={ROSTERS}
        opponentPlayers={OPPONENT_PLAYERS}
        onSave={async (next) => void saved.push(next)}
        onClose={() => undefined}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Aufstellung' }));
    return {
      user,
      tap: (name: string | RegExp) => user.click(screen.getByRole('button', { name })),
      lastSaved: () => saved.at(-1),
    };
  }

  it('puts tapped players of both teams on their side', async () => {
    const scorer = await openLineup('GD', false);
    expect(screen.getByText(`Meldeliste ${OPPONENT}`)).toBeInTheDocument();
    await scorer.tap('#1 Lukas Weber');
    await scorer.tap('2-9 Thomas Braun');
    await scorer.tap('3-6 Tanja Ebert');
    expect(scorer.lastSaved()).toMatchObject({
      homePlayers: ['Thomas Braun', 'Tanja Ebert'],
      awayPlayers: ['Lukas Weber', ''],
    });
    await scorer.tap('2-9 Thomas Braun');
    expect(scorer.lastSaved()?.homePlayers).toEqual(['', 'Tanja Ebert']);
  });

  it('searches in the list of one team only', async () => {
    const scorer = await openLineup('1HD');
    await scorer.user.type(screen.getByLabelText('Spieler des Gegners suchen'), 'brau');
    expect(screen.getByRole('button', { name: /Thomas Braun/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Stefan Becker/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Levin Hartwig/ })).toBeNull();
    expect(screen.getByRole('button', { name: /Lukas Weber/ })).toBeInTheDocument();
  });

  it('shows an own player from another team only one time', async () => {
    const scorer = await openLineup('1HE');
    expect(screen.getByRole('button', { name: '8-70 Max Ersatz' })).toBeInTheDocument();
    await scorer.tap('Ersatz (+1)');
    expect(screen.getByRole('button', { name: 'BVM 8 Udo Acht' })).toBeInTheDocument();
    expect(screen.getAllByText('Max Ersatz')).toHaveLength(1);
  });
});

describe('Lineup planner: players from other teams', () => {
  it('offers them in step 1, and not a second time as substitutes', async () => {
    const user = userEvent.setup();
    render(
      <LineupPlannerPanel
        team={TEAM_7}
        roster={ROSTER_7}
        allTeams={[TEAM_7, TEAM_8]}
        rostersByTeamId={ROSTERS}
        teamTies={[]}
        isArchivedSeason={false}
        isCaptainUnlocked
        onUnlockCaptain={() => undefined}
        onApplyToTie={async () => undefined}
      />,
    );
    expect(screen.getByText('Spieler aus anderen Mannschaften')).toBeInTheDocument();
    await user.click(screen.getByRole('switch', { name: 'Ersatz aus unterer Mannschaft' }));
    expect(screen.getByRole('button', { name: /Udo Acht/ })).toBeInTheDocument();

    const helper = screen.getByRole('button', { name: /Max Ersatz/ });
    await user.click(helper);
    expect(helper).toHaveAttribute('aria-pressed', 'true');
    expect(
      within(screen.getByLabelText('1. HE Spieler/in')).getByRole('option', {
        name: /Max Ersatz/,
      }),
    ).toBeInTheDocument();
  });
});

describe('Match page: where the list of the opponent comes from', () => {
  async function openWizardOfMatch(opponentName: string, moreFiles: Record<string, unknown>) {
    const tie = makeTie({ opponentName, awayTeamName: opponentName });
    const { fetchMock } = stubLeagueFetch({
      ties: [tie],
      teams: [TEAM_7, TEAM_8],
      moreFiles: { 'rosters.json': [ROSTER_7, ROSTER_8], ...moreFiles },
    });
    const isRequested = () =>
      fetchMock.mock.calls.some(([url]) => String(url).includes('opponents.json'));
    window.location.hash = `#/match/${tie.id}`;
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole('button', { name: 'Live-Eingabe' }));
    // A visitor does not need the file
    expect(isRequested()).toBe(false);
    await user.type(await screen.findByLabelText('Team-PIN'), '2026');
    await user.click(screen.getByRole('button', { name: 'Entsperren' }));
    await user.click(await screen.findByRole('button', { name: /Aufstellung \(alle 8 Spiele\)/ }));
    await waitFor(() => expect(isRequested()).toBe(true));
    return within(await screen.findByRole('dialog', { name: /Aufstellung \(alle 8 Spiele\)/ }));
  }

  it('is the file of the season, and only the captain loads it', async () => {
    const wizard = await openWizardOfMatch(OPPONENT, {
      'opponents.json': { [OPPONENT]: OPPONENT_PLAYERS },
    });
    expect(await wizard.findByRole('button', { name: '2-8 Stefan Becker' })).toBeInTheDocument();
  });

  it('is the own roster when two teams of the club play against each other', async () => {
    const wizard = await openWizardOfMatch(TEAM_8.name, { 'opponents.json': {} });
    expect(await wizard.findByText('Meldeliste des Gegners')).toBeInTheDocument();
    expect(wizard.getByRole('button', { name: '8-71 Udo Acht' })).toBeInTheDocument();
  });

  it('is empty when the file is missing, and names can still be typed', async () => {
    const wizard = await openWizardOfMatch(OPPONENT, {});
    expect(wizard.getByLabelText('Gegner Spieler 1')).toBeInTheDocument();
    expect(wizard.queryByText('Meldeliste des Gegners')).toBeNull();
  });
});

import { expect, test } from './fixtures';
import {
  expectNoHorizontalScroll,
  openMatchAsCaptain,
  openScorer,
  shownText,
  unlockCaptainInNavigation,
} from './helpers';

test.describe('Meldeliste', () => {
  test('shows rank and name, but no player ID and no birth year, also not to a captain', async ({
    page,
  }) => {
    // On a phone the remark stands under the name, so that the record fits into the card
    const isPhone = (page.viewportSize()?.width ?? 0) < 640;
    const columns = ['Rang', 'Name', 'Aktiv', ...(isPhone ? [] : ['Bemerkungen']), 'Bilanz'];

    await page.goto('#/teams?tab=meldeliste&team=bvm-7');
    await expect(page.getByRole('heading', { name: 'Herren' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Damen' })).toBeVisible();
    // One table for the men and one for the women
    await expect(page.getByRole('columnheader')).toHaveText([...columns, ...columns]);

    const men = page.locator('section', {
      has: page.getByRole('heading', { name: 'Herren' }),
    });
    await expect(men.getByRole('row', { name: '7-53' })).toContainText('Peter M.');
    await expect(men.getByRole('row', { name: '7-60' })).toContainText('Kadlag D.');
    await expectNoHorizontalScroll(page);
    const hiddenWidth = await page
      .getByRole('region', { name: 'Meldeliste Herren' })
      .evaluate((table) => table.scrollWidth - table.clientWidth);
    expect(hiddenWidth).toBe(0);

    await unlockCaptainInNavigation(page);
    await expect(page.getByRole('columnheader')).toHaveText([...columns, ...columns]);
    await expect(page.getByText(/Spieler-ID|Geburtsjahr|Jahrgang/)).toHaveCount(0);
  });

  test('shows inactive players only after a click on the switch, and also the archived season', async ({
    page,
  }) => {
    await page.goto('#/teams?tab=meldeliste&team=bvm-6&season=2026-27');
    await expect(page.getByText('6-25', { exact: true })).toBeVisible();
    await expect(page.getByText('6-26', { exact: true })).toHaveCount(0);
    await page.getByRole('switch', { name: /Nur aktive Spieler/ }).click();
    await expect(page.getByRole('row', { name: '6-26' })).toContainText('Inaktiv');
    await expectNoHorizontalScroll(page);

    await page.goto('#/teams?tab=meldeliste&team=bvm-7&season=2025-26');
    await expect(page.getByText(/Archiv · Saison 2025\/26/)).toBeVisible();
    await expect(page.getByText('7-55', { exact: true }).first()).toBeVisible();
    await expectNoHorizontalScroll(page);
  });
});

test.describe('Aufstellungs-Planer', () => {
  test('finds a wrong order, sorts it, copies it for WhatsApp and saves it into the match', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          writeText: async (text: string) => {
            (window as unknown as { __copiedLineup?: string }).__copiedLineup = text;
          },
        },
        configurable: true,
      });
    });

    await page.goto('#/teams?tab=planer&team=bvm-7&season=2026-27');
    await expect(page.getByRole('heading', { name: 'Wer ist dabei?' })).toBeVisible();
    await expectNoHorizontalScroll(page);

    // Kadlag D. (7-60) plays too, in addition to the first four men (7-53 to 7-56)
    await page.getByRole('button', { name: /7-60\s*Kadlag D\./ }).click();

    // Wrong on purpose: 1. HD has 53 + 60 = 113, 2. HD has 55 + 56 = 111
    const pick = (slot: string, label: string) =>
      page.getByLabel(slot).selectOption({ label });
    await pick('1. HD Spieler 1', '7-53 · #1 Peter M. (0/2)');
    await pick('1. HD Spieler 2', '7-60 · #8 Kadlag D. (0/2)');
    await pick('2. HD Spieler 1', '7-55 · #3 Henrik K. (0/2)');
    await pick('2. HD Spieler 2', '7-56 · #4 Niklas W. (0/2)');

    const sums = page.getByTestId('hd-sum-comparison');
    const rules = page.getByTestId('lineup-compliance-banner');
    await expect(sums).toContainText('Summe 113');
    await expect(sums).toContainText('Summe 111');
    await expect(rules).toContainText('Aufstellungsfehler');

    // Also wrong: the 1. HE has a lower place on the list than the 2. HE
    await pick('1. HE Spieler/in', '7-60 · #8 Kadlag D. (1/2)');
    await pick('2. HE Spieler/in', '7-53 · #1 Peter M. (1/2)');

    await page.getByRole('button', { name: 'Auto-Sortieren (HD & HE)' }).click();
    await expect(rules).toContainText('Bisher keine Regelfehler gefunden');
    await expect(sums).toContainText('HD-Reihenfolge korrekt: 111 < 113');

    await page.getByRole('button', { name: 'Für WhatsApp kopieren' }).click();
    const copied = await page.evaluate(
      () => (window as unknown as { __copiedLineup?: string }).__copiedLineup,
    );
    expect(copied).toContain('*Aufstellung 1. BV Mülheim 7*');
    expect(copied).toContain('[Summe 111]');
    expect(copied).toContain('Bisher keine Regelfehler gefunden');

    // The first click asks for the PIN, the second click saves
    await page.getByRole('button', { name: 'In Spielbericht übernehmen' }).click();
    await page.getByLabel('Team-PIN').fill('2026');
    await page.getByRole('button', { name: 'Entsperren' }).click();
    await expect(page.locator('#planner-target-tie')).toHaveValue('2026-27-bvm-7-m3800');
    await page.getByRole('button', { name: 'In Spielbericht übernehmen' }).click();
    await expect(
      page.getByText('Aufstellung in Spielbericht übernommen'),
    ).toBeVisible();

    await page.goto('#/match/2026-27-bvm-7-m3800');
    await page.reload();
    await expect(shownText(page, 'Henrik K. / Niklas W.')).toBeVisible();
    await expect(shownText(page, 'Peter M. / Kadlag D.')).toBeVisible();
    await expectNoHorizontalScroll(page);
  });

  test('a plan with empty places keeps the names that are already in the match', async ({
    page,
  }) => {
    await openMatchAsCaptain(page, '2026-27-bvm-7-m3800');
    const scorer = await openScorer(page, '1. HD');
    await scorer.getByRole('button', { name: 'Aufstellung' }).click();
    await scorer.getByLabel('Heim Spieler 1').fill('Gegner Eins');
    await scorer.getByLabel('Gast Spieler 1').fill('Heiko R.');
    await scorer.getByLabel('Gast Spieler 2').fill('Kitti Y.');
    await scorer.getByRole('button', { name: 'Fertig' }).click();
    await expect(scorer).toBeHidden();

    // The plan has the 1. HE and one half of the 2. HD
    await page.goto('#/teams?tab=planer&team=bvm-7');
    await page
      .getByLabel('1. HE Spieler/in')
      .selectOption({ label: '7-53 · #1 Peter M. (0/2)' });
    await page
      .getByLabel('2. HD Spieler 1')
      .selectOption({ label: '7-55 · #3 Henrik K. (0/2)' });
    await expect(page.locator('#planner-target-tie')).toHaveValue('2026-27-bvm-7-m3800');
    await page.getByRole('button', { name: 'In Spielbericht übernehmen' }).click();
    await expect(
      page.getByText('Leere Plätze blieben dort unverändert.'),
    ).toBeVisible();

    await page.goto('#/match/2026-27-bvm-7-m3800');
    await page.reload();
    await expect(shownText(page, 'Peter M.')).toBeVisible();
    await expect(shownText(page, 'Henrik K.')).toBeVisible();
    await expect(shownText(page, 'Heiko R. / Kitti Y.')).toBeVisible();
    await expect(shownText(page, 'Gegner Eins')).toBeVisible();
  });
});

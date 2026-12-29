import { expect, test } from './fixtures';
import { createGuestLink, openMatchAsCaptain, openScorer } from './helpers';

test('the keyboard stays inside an open dialog', async ({ page }) => {
  await page.goto('#/teams');
  await page
    .getByRole('button', { name: 'Kapitän', exact: true })
    .filter({ visible: true })
    .click();
  await expect(page.getByRole('dialog')).toBeVisible();
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Tab');
    const isInside = await page.evaluate(() =>
      Boolean(document.activeElement?.closest('[role="dialog"]')),
    );
    expect(isInside, `Focus after ${i + 1} times Tab`).toBe(true);
  }
  await page.getByLabel('Team-PIN').fill('2026');
  await page.getByRole('button', { name: 'Entsperren' }).click();
  await expect(page.getByText(/Kapitän-Modus aktiv/)).toBeVisible();
});

test('a youth team gets only youth players as substitutes', async ({ page }) => {
  await openMatchAsCaptain(page, '2026-27-bvm-m2-m7784');
  await expect(page.getByText('Spielbericht · 6 Disziplinen')).toBeVisible();
  const scorer = await openScorer(page, '1. D');
  await scorer.getByRole('button', { name: 'Aufstellung' }).click();
  await scorer.getByRole('button', { name: /^Ersatz \(\+\d+\)/ }).click();
  await expect(scorer.getByText('BVM M3').first()).toBeVisible();
  // The seniors have the same team numbers as the youth teams
  await expect(scorer.getByText(/^BVM \d$/)).toHaveCount(0);
});

test('an impossible score is not saved', async ({ page }) => {
  await openMatchAsCaptain(page, '2026-27-bvm-7-m3833');
  const scorer = await openScorer(page, '1. HD');
  await scorer.getByRole('button', { name: 'Direkteingabe' }).click();
  const savedSets = () =>
    page.evaluate(() => {
      const saved = localStorage.getItem('bvm_liga_data_2026-27') ?? '';
      return saved.match(/"home":\d+,"away":\d+/g);
    });

  await scorer.getByLabel('Satz 1 Gast').fill('28');
  await scorer.getByLabel('Satz 1 Heim').fill('30');
  await expect(scorer.getByText('Auto-Save aktiv')).toBeVisible();
  await expect.poll(savedSets).toEqual(['"home":30,"away":28']);

  // With 30 points the other side has 28 or 29
  await scorer.getByLabel('Satz 1 Gast').fill('20');
  await expect(scorer.getByText('Noch nicht gespeichert')).toBeVisible();
  let question = '';
  page.once('dialog', (dialog) => {
    question = dialog.message();
    void dialog.accept();
  });
  await scorer.getByRole('button', { name: 'Schließen' }).click();
  await expect(scorer).toBeHidden();
  expect(question).toContain('nicht gültig und deshalb nicht gespeichert');
  expect(await savedSets()).toEqual(['"home":30,"away":28']);
});

test('a link without a season leaves the archive', async ({ page }) => {
  await page.goto('#/spielplan?season=2025-26');
  await expect(page.getByText(/Archiv · Saison 2025\/26/)).toBeVisible();
  await page.goto('#/match/2026-27-bvm-7-m3802');
  await expect(page.getByText('Spielbericht · 8 Disziplinen')).toBeVisible();
  await expect(page.getByText('Begegnung nicht gefunden')).toHaveCount(0);
});

test('the opponent finds the sent lineup again after a reload', async ({ page }) => {
  await openMatchAsCaptain(page, '2026-27-bvm-7-m3800');
  await page.goto(await createGuestLink(page));
  await page.getByLabel('1. HD Gegner Spieler 1').fill('Guest Persisted');
  await page.getByRole('button', { name: 'Aufstellung absenden' }).click();
  await expect(page.getByText(/Vielen Dank! Eure Aufstellung/)).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('1. HD Gegner Spieler 1')).toHaveValue('Guest Persisted');
});

test('on a laptop both side columns scroll, so the last entry can be opened', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'a phone has no side column');
  await page.setViewportSize({ width: 1366, height: 650 });
  await page.goto('#/spielplan');
  await page
    .getByRole('complementary', { name: 'Ligatabelle und Mannschaftsübersicht' })
    .getByRole('button', { name: /^BVM M5/ })
    // A longer time would let the test scroll to the end of the season, where the button appears
    .click({ timeout: 5_000 });
  await expect(page).toHaveURL(/team=bvm-m5/);

  await page.goto('#/feedback?section=dokumentation');
  const lastChapter = page
    .getByRole('navigation', { name: 'Inhaltsverzeichnis' })
    .getByRole('button')
    .last();
  await lastChapter.click();
  await expect(lastChapter).toBeInViewport({ ratio: 1 });
});

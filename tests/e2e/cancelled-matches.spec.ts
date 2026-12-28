import { expect, test } from './fixtures';

// The team M1 left the league: all its 14 matches are cancelled
const CANCELLED_TIE = '2026-27-bvm-m1-m7511';
const LOOKS_PLAYED_OR_PLANNED = /Anstehend|Offen|Remis|Unentschieden|\b0 ?: ?0\b/;

for (const { view, address, row } of [
  { view: 'Karten', address: '#/spielplan?view=karten&team=bvm-m1', row: 'article' },
  { view: 'Liste', address: '#/spielplan?view=liste&team=bvm-m1', row: 'a' },
  { view: 'Wochenende', address: '#/spielplan?view=wochenende&team=bvm-m1', row: 'a' },
  { view: 'Teams', address: '#/teams?tab=spielplan&team=bvm-m1', row: 'a' },
]) {
  test(`${view}: a cancelled match says "Abgesagt" and shows no result`, async ({ page }) => {
    await page.goto(address);
    const matches = page.locator(`${row}[data-tie-state]`);
    await expect(matches).toHaveCount(14);
    await expect(matches.filter({ hasText: 'Abgesagt' })).toHaveCount(14);
    await expect(matches.filter({ hasText: LOOKS_PLAYED_OR_PLANNED })).toHaveCount(0);
    await expect(page.locator(`${row}[data-tie-state="cancelled"]`)).toHaveCount(14);
  });
}

test('Kalender: a cancelled match is struck through or pale, and its card says "Abgesagt"', async ({
  page,
  isMobile,
}) => {
  await page.goto('#/spielplan?view=kalender&team=bvm-m1');
  const day = page.getByRole('button', { name: /, 1 Spiele?$/ }).first();
  await day.click();
  if (isMobile) {
    await expect(day.locator('.rounded-full').last()).toHaveCSS('opacity', '0.3');
  } else {
    await expect(day.getByText(/^M1 · /).locator('..')).toHaveCSS(
      'text-decoration-line',
      'line-through',
    );
  }
  const card = page.getByRole('article');
  await expect(card).toHaveAttribute('data-tie-state', 'cancelled');
  await expect(card).toContainText('Abgesagt');
  await expect(card).not.toContainText(LOOKS_PLAYED_OR_PLANNED);
});

test('match page: a cancelled match has a clear note', async ({ page }) => {
  await page.goto(`#/match/${CANCELLED_TIE}`);
  await expect(page.getByText('Abgesagt', { exact: true }).first()).toBeVisible();
  await expect(
    page.getByText('Diese Begegnung ist abgesagt und zählt nicht für die Tabelle.'),
  ).toBeVisible();
  await expect(page.getByText(/Remis|Unentschieden/)).toHaveCount(0);
});

test('Live page: a cancelled match is not part of the matchday', async ({ page }) => {
  await page.goto('#/live?date=2026-12-19');
  await expect(page.getByText('10 Begegnungen an diesem Spieltag')).toBeVisible();
  await expect(page.locator('a[href="#/match/2026-27-bvm-7-m3802"]').first()).toBeVisible();
  await expect(page.locator(`a[href="#/match/${CANCELLED_TIE}"]`)).toHaveCount(0);
});

test('a match without a result says "Offen" in each list, not "Anstehend"', async ({ page }) => {
  const openMatch = page
    .locator('[data-tie-state]')
    .filter({ hasText: '1. BV Mülheim 4' })
    .filter({ hasText: 'Bottroper BG 1' })
    .filter({ hasText: /19\.12\./ });
  for (const address of [
    '#/spielplan?view=karten&team=bvm-4',
    '#/spielplan?view=liste&team=bvm-4',
    '#/spielplan?view=wochenende&team=bvm-4',
    '#/teams?tab=spielplan&team=bvm-4',
  ]) {
    await page.goto(address);
    await expect(openMatch, address).toHaveCount(1);
    await expect(openMatch, address).toContainText('Offen');
    await expect(openMatch, address).not.toContainText('Anstehend');
  }
});

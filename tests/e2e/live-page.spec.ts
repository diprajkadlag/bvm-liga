import { expect, test } from './fixtures';
import { openMatchAsCaptain, openScorer } from './helpers';

const HERO_WITHOUT_MATCH = 'Heute spielfrei';

for (const { now, day, tieId } of [
  { now: '2026-12-13T21:00:00+01:00', day: '13 December', tieId: '2026-27-bvm-3-m237' },
  { now: '2026-12-20T20:00:00+01:00', day: '20 December', tieId: '2026-27-bvm-3-m238' },
]) {
  test.describe(`evening of ${day}`, () => {
    test.use({ now });

    test('Live page shows the result of the match that is over', async ({ page }) => {
      await page.goto('#/live');
      await expect(page.getByRole('heading', { name: 'Ergebnisse von heute' })).toBeVisible();
      await expect(page.getByText('1 Begegnung beendet')).toBeVisible();
      const card = page
        .getByRole('article')
        .filter({ has: page.locator(`a[href="#/match/${tieId}"]`) });
      await expect(card).toHaveAttribute('data-tie-state', 'completed');
      await card.getByRole('button', { name: 'Details' }).click();
      await expect(card).toContainText('Sätze:');
      await expect(page.getByText(HERO_WITHOUT_MATCH)).toHaveCount(0);
    });
  });
}

test.describe('Saturday 16 January 2027, 19:30', () => {
  test.use({ now: '2027-01-16T19:30:00+01:00' });

  test('a running match is on top and stays the next match, a finished one moves down', async ({
    page,
  }) => {
    const tieId = '2026-27-bvm-7-m3800';
    await page.goto('#/live');
    await expect(page.getByText('6 Begegnungen heute')).toBeVisible();
    await expect(page.getByText(HERO_WITHOUT_MATCH)).toHaveCount(0);

    await openMatchAsCaptain(page, tieId);
    const status = page.getByRole('group', { name: 'Begegnungsstatus' });
    await status.getByRole('button', { name: 'Live', exact: true }).click();
    const scorer = await openScorer(page, '1. HD');
    await scorer.getByRole('button', { name: 'Direkteingabe' }).click();
    await scorer.getByLabel('Satz 1 Heim').fill('11');
    await scorer.getByLabel('Satz 1 Gast').fill('9');
    await scorer.getByRole('button', { name: 'Fertig' }).click();

    await page.goto('#/live');
    const firstCard = page.getByRole('article').first();
    await expect(firstCard.locator(`a[href="#/match/${tieId}"]`)).toBeVisible();
    await expect(firstCard.getByText('Live', { exact: true }).first()).toBeVisible();
    await expect(firstCard.getByText('1. HD')).toBeVisible();
    await expect(page.getByText('1 aktive Begegnung heute · 5 weitere')).toBeVisible();

    await page.goto('#/teams');
    await page.getByRole('button', { name: /1\. BV Mülheim 7/ }).click();
    await expect(page.getByRole('link', { name: /Nächstes/ })).toHaveAttribute(
      'href',
      `#/match/${tieId}`,
    );

    await page.goto(`#/match/${tieId}`);
    await status.getByRole('button', { name: 'Beendet', exact: true }).click();
    await page.getByRole('button', { name: 'Ja, beenden' }).click();
    await page.goto('#/live');
    await expect(page.getByText('5 Begegnungen heute · 1 beendet')).toBeVisible();
    await expect(page.getByRole('article').last()).toHaveAttribute(
      'data-tie-state',
      'completed',
    );
  });
});

test('a live match appears today, also when it was planned for another day', async ({ page }) => {
  await page.goto('#/live');
  await expect(page.getByText(HERO_WITHOUT_MATCH)).toBeVisible();

  // Planned for 16 January, but the captain starts it on 28 December
  await openMatchAsCaptain(page, '2026-27-bvm-7-m3800');
  await page
    .getByRole('group', { name: 'Begegnungsstatus' })
    .getByRole('button', { name: 'Live', exact: true })
    .click();
  await page.goto('#/live');
  await expect(page.getByText('1 aktive Begegnung heute')).toBeVisible();
  await expect(page.locator('a[href="#/match/2026-27-bvm-7-m3800"]')).toBeVisible();
  await expect(page.getByText(HERO_WITHOUT_MATCH)).toHaveCount(0);
});

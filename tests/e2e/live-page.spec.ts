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

test('a day without a match says so first, and shows the next matches and the last result', async ({
  page,
}) => {
  await page.goto('#/live');
  const title = page.getByRole('heading', { level: 1, name: HERO_WITHOUT_MATCH });
  await expect(title).toBeVisible();
  await expect(page.getByText('Nächster Spieltag in 12 Tagen')).toBeVisible();

  // No other text of the page is as large as this one
  const larger = await title.evaluate((heading) => {
    const sizeOf = (el: Element) => parseFloat(getComputedStyle(el).fontSize);
    return Array.from(document.querySelectorAll('main *'))
      .filter((el) => el !== heading && sizeOf(el) >= sizeOf(heading))
      .map((el) => el.outerHTML.slice(0, 80));
  });
  expect(larger).toEqual([]);

  const next = page.locator('section', { has: page.getByRole('heading', { name: 'Als Nächstes' }) });
  const last = page.locator('section', { has: page.getByRole('heading', { name: 'Letztes Ergebnis' }) });
  await expect(next.getByRole('article')).toHaveCount(1);
  await expect(last.getByRole('article')).toHaveCount(1);

  await page.getByRole('button', { name: 'BVM 7', exact: true }).click();
  await expect(page.getByText('Nächster Spieltag von BVM 7 in 19 Tagen')).toBeVisible();
  await expect(next.getByRole('article')).toContainText('Friesenplatz 1, Duisburg');
  await expect(next.getByRole('article')).toContainText('Sa., 16.01. · 18:00 UhrAuswärts');
  await expect(next.getByRole('link', { name: /^Route zu/ })).toHaveAttribute('href', /Friesenplatz/);
  const result = last.locator('a[href="#/match/2026-27-bvm-7-m3802"]');
  await expect(result).toHaveAccessibleName(
    'Tbd. Osterfeld 2 gegen 1. BV Mülheim 7, 6 zu 2, Niederlage',
  );
  await expect(result).toHaveText('Tbd. Osterfeld 261. BV Mülheim 72');
  await expect(last.getByRole('article')).toContainText('NiederlageAuswärts');
  await expect(last.getByRole('link', { name: 'Alle ansehen' })).toHaveAttribute('href', /team=bvm-7/);

  // "Back" from the match returns to the chosen team
  await result.click();
  await expect(page).toHaveURL(/#\/match\/2026-27-bvm-7-m3802/);
  await page.goBack();
  await expect(page.getByText('Nächster Spieltag von BVM 7 in 19 Tagen')).toBeVisible();

  await page.getByRole('button', { name: 'Alle', exact: true }).click();
  await next.getByRole('button', { name: 'Alle 7 Spiele' }).click();
  await expect(page).toHaveURL(/#\/live\?team=all&date=2027-01-09$/);
  await expect(page.getByText('7 Begegnungen an diesem Spieltag')).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Sa 9.1.' })).toBeInViewport();

  await page.goBack();
  await expect(title).toBeVisible();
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

import { expect, test } from './fixtures';

async function assertNoHorizontalOverflow(
  page: import('@playwright/test').Page,
) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(
    scrollWidth,
    `Expected zero horizontal overflow (${scrollWidth} <= ${clientWidth})`,
  ).toBeLessThanOrEqual(clientWidth);
}

test('Live page date strip scrolls horizontally and opens past & upcoming matchdays cleanly', async ({
  page,
}) => {
  // 1. Default Live route selects Heute
  await page.goto('#/live');
  const strip = page.getByRole('tablist', { name: 'Spieltage nach Datum' });
  await expect(strip).toBeVisible();
  await expect(strip.getByRole('tab', { name: 'Heute' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await assertNoHorizontalOverflow(page);

  // 2. Click past matchday (Sa 19.12.) -> shows completed match cards with scores
  await strip.getByRole('tab', { name: 'Sa 19.12.' }).click();
  await expect(strip.getByRole('tab', { name: 'Sa 19.12.' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page).toHaveURL(/#\/live\?date=2026-12-19$/);
  await expect(
    page.getByRole('heading', { name: /Samstag.*19.*Dezember.*2026/i }),
  ).toBeVisible();
  await expect(
    page.locator('a[href="#/match/2026-27-bvm-7-m3802"]').first(),
  ).toBeVisible();
  await assertNoHorizontalOverflow(page);

  // 3. Click upcoming matchday (Sa 16.1.) -> shows upcoming fixtures incl. 1. BV Mülheim 7
  await strip.getByRole('tab', { name: 'Sa 16.1.' }).click();
  await expect(page).toHaveURL(/#\/live\?date=2027-01-16$/);
  await expect(
    page.getByRole('heading', { name: /Samstag.*16.*Januar.*2027/i }),
  ).toBeVisible();
  await expect(
    page.getByText('1. BV Mülheim 7').locator('visible=true').first(),
  ).toBeVisible();
  await assertNoHorizontalOverflow(page);

  // 4. Return to Heute via "Zurück zu Heute" button
  await page.getByRole('button', { name: 'Zurück zu Heute' }).click();
  await expect(page).toHaveURL(/#\/live$/);
  await expect(strip.getByRole('tab', { name: 'Heute' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(
    page.getByRole('heading', { name: 'Nächstes Spiel im Blick' }),
  ).toBeVisible();
});

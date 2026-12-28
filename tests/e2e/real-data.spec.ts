import { expect, test } from './fixtures';

// All other specs use the frozen data. This one opens the data files of the build on the date of
// today, so a broken file stops a release. It only checks what is true on each day.
test.use({ now: null, frozenData: false });

test('the data of this build opens on the main pages', async ({ page }) => {
  const main = page.getByRole('main');
  const response = await page.request.get('data/seasons.json');
  const seasons = (await response.json()) as { label: string; status: string }[];
  const active = seasons.find((season) => season.status === 'active');

  await page.goto('#/teams');
  await expect(main.getByRole('heading', { name: 'Mannschaften' })).toBeVisible();
  // The line of an older season says "(Archiv)" after the name
  await expect(main.getByText(`${active?.label} · `), 'The active season is open').toBeVisible();

  await page.goto('#/live');
  await expect(main.getByRole('heading', { level: 1 })).toBeVisible();

  await page.goto('#/spielplan?view=liste');
  await expect(main.getByRole('heading', { name: 'Spielplan' })).toBeVisible();
  await main.locator('a[data-tie-state]').first().click();
  await expect(main.getByRole('heading', { name: /^Spielbericht · \d+ Disziplinen$/ })).toBeVisible();
});

import { expect, test } from './fixtures';

// On this day the match of 19 December still has no result
test.use({ now: '2027-01-20T10:00:00+01:00' });

test('calendar opens the month of the next matchday, not an old one', async ({ page }) => {
  await page.goto('#/spielplan?view=kalender');
  const nextMatchday = page.getByRole('button', { name: /^23\. Januar 2027, \d+ Spiele$/ });

  await expect(page.getByRole('heading', { name: 'Januar 2027' })).toBeVisible();
  await expect(nextMatchday).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText(/Spiele am .*23\.01\.2027/)).toBeVisible();

  await page.getByRole('button', { name: 'Vorheriger Monat' }).click();
  await expect(page.getByRole('heading', { name: 'Dezember 2026' })).toBeVisible();
  await page.getByRole('button', { name: 'Nächster Spieltag' }).click();
  await expect(page.getByRole('heading', { name: 'Januar 2027' })).toBeVisible();
  await expect(nextMatchday).toHaveAttribute('aria-pressed', 'true');
});

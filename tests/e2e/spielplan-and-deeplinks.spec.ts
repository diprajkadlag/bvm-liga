import { expect, test } from './fixtures';

test('filters every team, venue, status, enforces latest-first order, and reloads match deep link', async ({
  page,
}) => {
  await page.goto('#/spielplan');
  await expect(page.getByRole('heading', { name: 'Spielplan' })).toBeVisible();

  const teamGroup = page.getByRole('group', { name: 'Mannschaft filtern' });
  for (const label of ['Alle Teams', 'M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7']) {
    await teamGroup.getByRole('button', { name: label, exact: true }).click();
  }

  const venueGroup = page.getByRole('group', { name: 'Spielort filtern' });
  await venueGroup.getByRole('button', { name: 'Heim', exact: true }).click();
  await venueGroup
    .getByRole('button', { name: 'Auswärts', exact: true })
    .click();
  await venueGroup.getByRole('button', { name: 'Alle', exact: true }).click();

  const statusGroup = page.getByRole('group', { name: 'Status filtern' });
  await statusGroup
    .getByRole('button', { name: 'Anstehend', exact: true })
    .click();
  await statusGroup
    .getByRole('button', { name: 'Beendet', exact: true })
    .click();

  // Verify M7 completed matches are sorted latest-first (Dezember 2026 before September 2026)
  await expect(
    page.getByRole('heading', { name: /Dezember 2026/i }).first(),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: /September 2026/i }).first(),
  ).toBeVisible();

  await expect
    .poll(() =>
      page.evaluate(() => {
        const headings = Array.from(document.querySelectorAll('h2'));
        const dIdx = headings.findIndex((h) =>
          /Dezember 2026/i.test(h.textContent || ''),
        );
        const sIdx = headings.findIndex((h) =>
          /September 2026/i.test(h.textContent || ''),
        );
        return dIdx >= 0 && sIdx > dIdx;
      }),
    )
    .toBe(true);

  // Open Dec 19, 2026 BVM 7 match scorecard and reload exact deep-link URL
  await page.locator('a[href="#/match/2026-27-bvm-7-m3802"]').first().click();
  await expect(page).toHaveURL(/#\/match\/2026-27-bvm-7-m3802$/);
  await expect(page.getByText('Spielbericht · 8 Disziplinen')).toBeVisible();
  await expect(page.getByText('Tbd. Osterfeld 2').first()).toBeVisible();

  const deepLink = page.url();
  await page.goto(deepLink);
  await page.reload();
  await expect(page.getByText('Spielbericht · 8 Disziplinen')).toBeVisible();
  await expect(
    page.getByText('Kadlag Dipraj').locator('visible=true').first(),
  ).toBeVisible();
});

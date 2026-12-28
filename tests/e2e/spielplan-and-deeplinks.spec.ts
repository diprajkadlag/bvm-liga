import { expect, test } from './fixtures';

test('filters every team, venue, status, enforces latest-first order, and reloads match deep link', async ({
  page,
}) => {
  await page.goto('#/spielplan');
  await expect(page.getByRole('heading', { name: 'Spielplan' })).toBeVisible();

  const teamDropdown = page.getByRole('button', { name: 'Mannschaft filtern' });
  const selectTeamFromDropdown = async (pattern: RegExp) => {
    await teamDropdown.click();
    await page.getByRole('option', { name: pattern }).click();
  };

  for (const num of [1, 2, 3, 4, 5, 6, 7]) {
    await selectTeamFromDropdown(new RegExp(`1\\. BV Mülheim ${num}\\b`));
  }
  await selectTeamFromDropdown(/Alle Mannschaften/);

  const venueGroup = page.getByRole('group', { name: 'Spielort filtern' });
  const statusGroup = page.getByRole('group', { name: 'Status filtern' });

  // Helper to verify heading order once auto-animate transitions settle
  const expectHeadingOrder = async (expectedPatterns: RegExp[]) => {
    await expect
      .poll(() =>
        page.evaluate((sources) => {
          const headings = Array.from(document.querySelectorAll('h2')).map(
            (h) => h.textContent || '',
          );
          const indices = sources.map((src) =>
            headings.findIndex((text) => new RegExp(src, 'i').test(text)),
          );
          if (indices.some((i) => i < 0)) return false;
          for (let i = 1; i < indices.length; i++) {
            if (indices[i]! <= indices[i - 1]!) return false;
          }
          return true;
        }, expectedPatterns.map((r) => r.source)),
      )
      .toBe(true);
  };

  // Heim & Auswärts (status=all): pure chronological ascending order
  await statusGroup.getByRole('button', { name: 'Alle', exact: true }).click();
  await venueGroup.getByRole('button', { name: 'Heim', exact: true }).click();
  await expectHeadingOrder([
    /September 2026/,
    /November 2026/,
    /Dezember 2026/,
    /Januar 2027/,
    /Februar 2027/,
    /März 2027/,
  ]);

  await venueGroup
    .getByRole('button', { name: 'Auswärts', exact: true })
    .click();
  await expectHeadingOrder([
    /September 2026/,
    /November 2026/,
    /Dezember 2026/,
    /Januar 2027/,
    /Februar 2027/,
    /März 2027/,
  ]);

  // Select BVM 7 for upcoming & completed verification
  await venueGroup.getByRole('button', { name: 'Alle', exact: true }).click();
  await selectTeamFromDropdown(/1\. BV Mülheim 7\b/);

  // Anstehend: Januar -> Februar -> März (ascending)
  await statusGroup
    .getByRole('button', { name: 'Anstehend', exact: true })
    .click();
  await expectHeadingOrder([/Januar 2027/, /Februar 2027/, /März 2027/]);

  // Beendet: Dezember 2026 before September 2026 (descending / latest-first)
  await statusGroup
    .getByRole('button', { name: 'Beendet', exact: true })
    .click();
  await expectHeadingOrder([/Dezember 2026/, /September 2026/]);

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

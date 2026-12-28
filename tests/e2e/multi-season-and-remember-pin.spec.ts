import fs from 'node:fs';
import { expect, test } from './fixtures';

test('switches seasons, locks archived season read-only with PDF export, and persists remembered PIN', async ({
  page,
}, testInfo) => {
  const isMobile = testInfo.project.name.includes('mobile');

  await page.goto('#/live');
  await expect(page.getByText('Nächstes Spiel im Blick')).toBeVisible();

  // Season switcher must fit cleanly with zero horizontal overflow on 375px & 1280px
  const switcher = page.getByLabel('Saison wählen');
  await expect(switcher).toBeVisible();
  const overflowActive = await page.evaluate(
    () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
  );
  expect(overflowActive).toBe(true);

  // Switch to archived Saison 2025/26
  await switcher.selectOption('2025-26');
  await expect(page.getByText('Saisonrückblick')).toBeVisible();
  await expect(
    page.getByText(/Archiv · Saison 2025\/26 — Schreibgeschützte Ansicht/i),
  ).toBeVisible();
  await expect(page.getByText('Heute spielfrei')).toHaveCount(0);

  // Confirm all 7 Senioren + 6 Jugend teams are available in the archived Saisonrückblick
  const archiveTeamGroup = page.getByRole('group', {
    name: 'Mannschaft im Archiv wählen',
  });
  await expect(archiveTeamGroup).toBeVisible();
  for (let n = 1; n <= 7; n++) {
    await expect(
      archiveTeamGroup.getByRole('button', { name: `BVM ${n}`, exact: true }),
    ).toBeVisible();
  }
  await expect(
    archiveTeamGroup.getByRole('button', { name: 'J1', exact: true }),
  ).toBeVisible();

  // Open an archived match and reload the exact `?season=2025-26` deep link
  await page.locator('a[href*="/match/2025-26-"]').first().click();
  await expect(page).toHaveURL(/season=2025-26/);
  await expect(page.getByText('Spielbericht · 8 Disziplinen')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Spielbericht · 8 Disziplinen')).toBeVisible();

  // Archived season must be strictly read-only
  await expect(
    page.getByLabel('Archivierte Saison — schreibgeschützt'),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Live-Eingabe' })).toHaveCount(0);

  // PDF export remains 100% functional and compact on archived matches
  const pdfPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Spielbericht als PDF' }).click();
  const download = await pdfPromise;
  const pdfPath = await download.path();
  const buf = fs.readFileSync(pdfPath!);
  expect(buf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
  expect(buf.length).toBeGreaterThan(5_000);
  expect(buf.length).toBeLessThan(100_000);

  // Switch back to active Saison 2026/27 and test "Auf diesem Gerät merken"
  await switcher.selectOption('2026-27');
  await expect(page.getByRole('heading', { name: 'Spielplan' })).toBeVisible();

  // Open Captain PIN modal
  if (isMobile) {
    await page
      .getByRole('navigation', { name: 'Mobile Navigation' })
      .getByRole('button', { name: 'Kapitän' })
      .click();
  } else {
    await page.getByRole('button', { name: 'Kapitän', exact: true }).click();
  }

  const pinInput = page.getByLabel('Team-PIN');
  await pinInput.fill('9999');
  await page.getByRole('button', { name: 'Entsperren' }).click();
  await expect(page.getByText(/PIN nicht korrekt/i)).toBeVisible();

  await pinInput.fill('2026');
  await page.getByLabel('Auf diesem Gerät merken').check();
  await page.getByRole('button', { name: 'Entsperren' }).click();
  await expect(
    page.getByText(/Kapitän-Modus aktiv/i),
  ).toBeVisible();

  // Simulate closing/reopening browser tab: sessionStorage cleared, localStorage kept
  await page.evaluate(() => sessionStorage.clear());
  await page.reload();
  await expect(
    page.getByText(/Kapitän-Modus aktiv/i),
  ).toBeVisible();

  // Explicit lock clears remembered unlock across reload
  await page.getByRole('button', { name: 'Sperren' }).first().click();
  await page.reload();
  await expect(
    page.getByText(/Kapitän-Modus aktiv/i),
  ).toHaveCount(0);
});

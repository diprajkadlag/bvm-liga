import fs from 'node:fs';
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

test('verifies Tabelle, Bilanzen, Meldeliste, Wochenende, Hallen, .ics exports, archive switch, and Meldeliste quick-pick', async ({
  page,
}, testInfo) => {
  const isMobile = testInfo.project.name.includes('mobile');
  const nav = page.getByRole('navigation', {
    name: isMobile ? 'Mobile Navigation' : 'Hauptnavigation',
  });

  // 1. Spielplan: Weekend View, Hall Directory, and Schedule .ics export
  await page.goto('#/spielplan');
  await expect(page.getByRole('heading', { name: 'Spielplan' })).toBeVisible();
  await assertNoHorizontalOverflow(page);

  await page.getByRole('tab', { name: 'Wochenende' }).click();
  await expect(
    page.getByRole('heading', { name: /\d{2}\.\d{2}\.\s–\s\d{2}\.\d{2}\.\d{4}/ }).first(),
  ).toBeVisible();
  await assertNoHorizontalOverflow(page);

  await page.getByRole('tab', { name: 'Hallen' }).click();
  await expect(page.getByText('Heimhalle').first()).toBeVisible();
  await assertNoHorizontalOverflow(page);

  const hallSearch = page.getByLabel('Halle oder Ort suchen');
  await hallSearch.fill('Osterfeld');
  await expect(page.getByText('TH Friesenhügel')).toBeVisible();
  await hallSearch.fill('');
  await expect(
    page.getByRole('link', { name: /Route \(Google Maps\)/i }).first(),
  ).toHaveAttribute('href', /^https:\/\/www\.google\.com\/maps\/search\//);
  await page.getByRole('button', { name: 'Adresse kopieren' }).first().click();
  await expect(page.getByText('Kopiert').first()).toBeVisible();

  // Schedule .ics export
  const schedIcsPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Spielplan als .ics exportieren' }).click();
  const schedIcsDownload = await schedIcsPromise;
  const schedIcsContent = fs.readFileSync((await schedIcsDownload.path())!, 'utf8');
  expect(schedIcsContent).toContain('BEGIN:VCALENDAR');
  expect(schedIcsContent).toContain('TZID=Europe/Berlin');
  expect(schedIcsContent).toContain('\r\n');
  expect(schedIcsContent).toContain('END:VCALENDAR');

  // 2. MatchDetail: clickable venue hall info + single-match .ics export
  await page.getByRole('tab', { name: 'Liste' }).click();
  await page.locator('a[href*="/match/2026-27-bvm-7-"]').first().click();
  await expect(page.getByText('Spielbericht · 8 Disziplinen')).toBeVisible();

  const singleIcsPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'In Kalender speichern (.ics)' }).click();
  const singleIcsDownload = await singleIcsPromise;
  const singleIcsContent = fs.readFileSync((await singleIcsDownload.path())!, 'utf8');
  // Unfold RFC 5545 75-octet continuation lines before checking URL substring
  const unfoldedIcs = singleIcsContent.replace(/\r\n[ \t]/g, '');
  expect(unfoldedIcs).toContain('BEGIN:VEVENT');
  expect(unfoldedIcs).toContain('season=2026-27');

  // Click venue button to reveal hall info & Google Maps route
  const venueBtn = page.locator('section button[aria-expanded]').first();
  await venueBtn.click();
  await expect(venueBtn).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('link', { name: 'Route' })).toBeVisible();
  await assertNoHorizontalOverflow(page);

  // 3. Teams: Tabelle, Bilanzen, Meldeliste, Spielplan + Team .ics export
  await nav.getByRole('link', { name: 'Teams' }).click();
  await expect(page.getByRole('heading', { name: 'Mannschaften' })).toBeVisible();

  await page.getByRole('tab', { name: 'Tabelle' }).click();
  await page.getByRole('button', { name: 'Mannschaft filtern' }).click();
  const teamListbox = page.getByRole('listbox', { name: 'Mannschaft auswählen' });
  await expect(teamListbox.getByRole('option', { name: /1\. BV Mülheim M5/ })).toBeAttached();
  await teamListbox.getByRole('option', { name: /1\. BV Mülheim 7\b/ }).click();
  await expect(page.getByText('Tabelle · Kreisliga Nord 1')).toBeVisible();
  await expect(page.getByText('1. BV Mülheim 7').locator('visible=true').first()).toBeVisible();
  await expect(page.getByText('Aufstieg')).toBeVisible();
  await expect(page.getByText('Abstieg')).toBeVisible();
  await assertNoHorizontalOverflow(page);

  await page.getByRole('tab', { name: 'Bilanzen' }).click();
  await expect(page.getByRole('button', { name: 'Gesamt' })).toBeVisible();
  await page.getByRole('button', { name: 'Einzel' }).click();
  await page.getByRole('button', { name: 'Doppel' }).click();
  await page.getByRole('button', { name: 'Mixed' }).click();
  await assertNoHorizontalOverflow(page);

  await page.getByRole('tab', { name: 'Meldeliste' }).click();
  await expect(page.getByRole('heading', { name: 'Herren' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Damen' })).toBeVisible();
  await assertNoHorizontalOverflow(page);

  await page.getByRole('tab', { name: 'Spielplan' }).click();
  const teamIcsPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Team .ics exportieren' }).click();
  const teamIcsDownload = await teamIcsPromise;
  const teamIcsContent = fs.readFileSync((await teamIcsDownload.path())!, 'utf8');
  expect(teamIcsContent).toContain('BEGIN:VCALENDAR');
  await assertNoHorizontalOverflow(page);

  // 4. Switch to archived Saison 2025/26 and verify all tabs update accurately
  const switcher = page.getByLabel('Saison wählen');
  await switcher.selectOption('2025-26');
  await page.getByRole('tab', { name: 'Tabelle' }).click();
  await page.getByRole('button', { name: 'Mannschaft filtern' }).click();
  await page
    .getByRole('listbox', { name: 'Mannschaft auswählen' })
    .getByRole('option', { name: /1\. BV Mülheim 7\b/ })
    .click();
  await expect(page.getByText('Tabelle · Kreisklasse Nord 1')).toBeVisible();
  await assertNoHorizontalOverflow(page);

  await nav.getByRole('link', { name: 'Spielplan' }).click();
  await page.getByRole('tab', { name: 'Wochenende' }).click();
  await assertNoHorizontalOverflow(page);
  await page.getByRole('tab', { name: 'Hallen' }).click();
  await assertNoHorizontalOverflow(page);

  // 5. Captain Mode Meldeliste quick-pick persists across reload on active season
  await switcher.selectOption('2026-27');
  await page.goto('#/match/2026-27-bvm-7-m3819');
  await expect(page.getByText('Spielbericht · 8 Disziplinen')).toBeVisible();

  await page.getByRole('button', { name: 'Live-Eingabe' }).click();
  await page.getByLabel('Team-PIN').fill('2026');
  await page.getByRole('button', { name: 'Entsperren' }).click();
  await expect(page.getByText(/Kapitän-Modus aktiv/i)).toBeVisible();

  await page.getByText('1. HD').locator('visible=true').first().click();
  const drawer = page.getByRole('dialog', { name: /1\. Herrendoppel/i });
  await drawer.getByRole('button', { name: 'Aufstellung' }).click();
  await expect(drawer.getByText(/Meldeliste BVM 7/i)).toBeVisible();

  // Clear both slots so #1 is guaranteed unselected before quick-picking
  const slot1 = drawer.getByLabel('Heim Spieler 1');
  const slot2 = drawer.getByLabel('Heim Spieler 2');
  await slot1.fill('');
  await slot2.fill('');
  const quickPickBtn = drawer.locator('button', { hasText: '#1' }).first();
  const pickedText = (await quickPickBtn.innerText()).replace(/^#\d+\s*/, '').trim();
  await quickPickBtn.click();
  await expect(slot1).toHaveValue(pickedText);

  await drawer.getByRole('button', { name: 'Fertig' }).click();
  await page.reload();
  await expect(page.getByText(pickedText).locator('visible=true').first()).toBeVisible();
});

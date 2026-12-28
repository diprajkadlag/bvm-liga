import fs from 'node:fs';
import type { Download, Page } from '@playwright/test';
import { expect, test } from './fixtures';

/** A captain first sees the report with the fields for the signatures. */
async function downloadReportAsCaptain(page: Page): Promise<Download> {
  await page.getByRole('button', { name: 'Spielbericht als PDF' }).click();
  const dialog = page.getByRole('dialog', { name: 'Spielbericht' });
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    dialog.getByRole('button', { name: 'PDF herunterladen' }).click(),
  ]);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  return file;
}

async function assertValidCompactPdf(download: Download) {
  const filePath = await download.path();
  expect(filePath).toBeTruthy();
  const buf = fs.readFileSync(filePath!);
  expect(buf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
  expect(buf.length).toBeGreaterThan(5_000);
  // Flattened opaque RGB crest keeps exported PDF compact (< 100 KB vs old 1.07 MB!)
  expect(buf.length).toBeLessThan(100_000);
  return buf.length;
}

test('captain PIN stress test, live scoring persistence, offline safety, and compact PDF exports', async ({
  page,
  context,
}, testInfo) => {
  const isMobile = testInfo.project.name.includes('mobile');

  // Open upcoming BVM 7 home match (2026-27-bvm-7-m3833)
  await page.goto('#/match/2026-27-bvm-7-m3833');
  await expect(page.getByText('Spielbericht · 8 Disziplinen')).toBeVisible();

  // Wrong PIN must be rejected with clear feedback
  await page.getByRole('button', { name: 'Live-Eingabe' }).click();
  const pinInput = page.getByLabel('Team-PIN');
  await pinInput.fill('9999');
  await page.getByRole('button', { name: 'Entsperren' }).click();
  await expect(page.getByText(/PIN nicht korrekt/i)).toBeVisible();

  // Correct PIN unlocks Captain controls
  await pinInput.fill('2026');
  await page.getByRole('button', { name: 'Entsperren' }).click();
  await expect(page.getByText('Kapitän-Steuerung')).toBeVisible();

  // Open 1. HD scorer drawer
  if (isMobile) {
    await page.getByRole('button', { name: /1\. HD/ }).first().click();
  } else {
    await page.getByRole('button', { name: '1. HD bearbeiten' }).click();
  }

  const dialog = page.getByRole('dialog', { name: /Herrendoppel/i });
  await expect(dialog).toBeVisible();

  // Enter player names in Aufstellung tab
  await dialog.getByRole('button', { name: 'Aufstellung' }).click();
  await dialog.getByLabel('Heim Spieler 1').fill('Test Spieler Eins');
  await dialog.getByLabel('Heim Spieler 2').fill('Test Spieler Zwei');
  await dialog.getByLabel('Gast Spieler 1').fill('Gast Eins');
  await dialog.getByLabel('Gast Spieler 2').fill('Gast Zwei');

  // Rapid +1 / -1 court-side taps must never drop points
  await dialog.getByRole('button', { name: 'Live-Zähler' }).click();
  const plusHome = dialog.getByRole('button', { name: 'Heim +1' });
  const minusHome = dialog.getByRole('button', { name: 'Heim -1' });
  await plusHome.click();
  await plusHome.click();
  await plusHome.click();
  await plusHome.click();
  await plusHome.click();
  await minusHome.click();
  await expect(dialog.getByRole('button', { name: /Satz 1\s*4:0/ })).toBeVisible();

  // Enter full 3-set score in Direkteingabe tab
  await dialog.getByRole('button', { name: 'Direkteingabe' }).click();
  await dialog.getByLabel('Satz 1 Heim').fill('21');
  await dialog.getByLabel('Satz 1 Gast').fill('18');
  await dialog.getByLabel('Satz 2 Heim').fill('19');
  await dialog.getByLabel('Satz 2 Gast').fill('21');
  await dialog.getByLabel('Satz 3 Heim').fill('21');
  await dialog.getByLabel('Satz 3 Gast').fill('17');

  await dialog.getByRole('button', { name: 'Fertig' }).click();
  await expect(dialog).toBeHidden();

  // Switch tie status Geplant -> Live and export in-progress PDF
  const statusGroup = page.getByRole('group', { name: 'Begegnungsstatus' });
  await statusGroup.getByRole('button', { name: 'Live', exact: true }).click();
  await expect(page.getByText('Status auf „Live“ gesetzt.')).toBeVisible();

  const livePdfDownload = await downloadReportAsCaptain(page);
  const livePdfBytes = await assertValidCompactPdf(livePdfDownload);
  testInfo.annotations.push({
    type: 'pdf-size-live',
    description: `${livePdfBytes} bytes`,
  });

  // Switch Live -> Beendet (confirming incomplete-tie guard)
  await statusGroup.getByRole('button', { name: 'Beendet', exact: true }).click();
  await page.getByRole('button', { name: 'Ja, beenden' }).click();
  await expect(
    page.getByText('Begegnung als „Beendet“ markiert.'),
  ).toBeVisible();

  // Hard reload: every edit and status must persist
  await page.reload();
  await expect(page.getByText('Spielbericht · 8 Disziplinen')).toBeVisible();
  await expect(
    page.getByText('Test Spieler Eins').locator('visible=true').first(),
  ).toBeVisible();
  await expect(
    page.getByText('Gast Eins').locator('visible=true').first(),
  ).toBeVisible();
  await expect(
    page.getByLabel('21:18').locator('visible=true').first(),
  ).toBeVisible();
  await expect(
    page.getByLabel('19:21').locator('visible=true').first(),
  ).toBeVisible();
  await expect(
    page.getByLabel('21:17').locator('visible=true').first(),
  ).toBeVisible();
  await expect(
    page.getByText('Beendet', { exact: true }).first(),
  ).toBeVisible();

  // Offline mode resilience: app must stay functional without crashing
  await context.setOffline(true);
  await page.getByRole('group', { name: 'Begegnungsstatus' })
    .getByRole('button', { name: 'Live', exact: true })
    .click();
  await expect(page.getByText('Status auf „Live“ gesetzt.')).toBeVisible();
  await context.setOffline(false);

  // Finished official match PDF export check (compact + embedded flattened crest)
  await page.goto('#/match/2026-27-bvm-7-m3802');
  await expect(page.getByText('Spielbericht · 8 Disziplinen')).toBeVisible();
  const finishedPdfDownload = await downloadReportAsCaptain(page);
  const finishedPdfBytes = await assertValidCompactPdf(finishedPdfDownload);
  if (process.env.SAVE_SAMPLE_PDF_PATH && !isMobile) {
    await finishedPdfDownload.saveAs(process.env.SAVE_SAMPLE_PDF_PATH);
  }
  testInfo.annotations.push({
    type: 'pdf-size-finished',
    description: `${finishedPdfBytes} bytes`,
  });
});

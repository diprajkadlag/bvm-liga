import fs from 'node:fs';
import zlib from 'node:zlib';
import type { Download, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { expectNoHorizontalScroll, openMatchAsCaptain } from './helpers';

/** Home match of BVM 7 with a retirement, result 5:3 */
const FINISHED = '2026-27-bvm-7-m3819';
const FILE_NAME =
  'Spielbericht_2026-09-12_1-BV-Mülheim-7_Homberger-TV-2.pdf';

interface PdfPage {
  texts: string[];
  /** Curved lines exist only in signatures */
  curves: number;
}

/** The drawing commands inside a signed PDF are packed with zlib. */
async function readPdf(download: Download): Promise<PdfPage> {
  const file = fs.readFileSync(await download.path());
  expect(file.subarray(0, 5).toString('latin1')).toBe('%PDF-');
  const raw = file.toString('latin1');
  const drawing = [...raw.matchAll(/stream\r?\n([\s\S]*?)endstream/g)]
    .map(([, data]) => {
      try {
        return zlib
          .inflateSync(Buffer.from(data!, 'latin1'))
          .toString('latin1');
      } catch {
        return data!; // A form that can still be filled in is not packed
      }
    })
    .join('\n');
  return {
    texts: [...drawing.matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)].map(([, text]) =>
      text!.replace(/\\(.)/g, '$1'),
    ),
    curves: (drawing.match(/ c$/gm) ?? []).length,
  };
}

async function download(page: Page, button: string): Promise<Download> {
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: button }).click(),
  ]);
  return file;
}

/** Signs with one long wave. On an upright phone the pad lies on its side. */
async function sign(page: Page, side: 'Heim' | 'Gast'): Promise<void> {
  await page
    .getByRole('button', { name: `Unterschreiben (${side})` })
    .click();
  const pad = page.getByTestId('signature-pad');
  const box = (await pad.boundingBox())!;
  const turned = box.height > box.width;
  const screenPoint = (along: number, across: number): [number, number] =>
    turned
      ? [box.x + (1 - across) * box.width, box.y + along * box.height]
      : [box.x + along * box.width, box.y + across * box.height];

  await page.mouse.move(...screenPoint(0.2, 0.5));
  await page.mouse.down();
  for (let i = 1; i <= 24; i++) {
    await page.mouse.move(
      ...screenPoint(0.2 + i * 0.02, 0.5 + 0.25 * Math.sin(i)),
    );
  }
  await page.mouse.up();
  await page.getByRole('button', { name: 'Fertig' }).click();
  await expect(pad).toBeHidden();
}

test('a visitor downloads the official form with one click', async ({
  page,
}) => {
  await page.goto(`#/match/${FINISHED}`);
  const file = await download(page, 'Spielbericht als PDF');
  expect(file.suggestedFilename()).toBe(FILE_NAME);

  const { texts, curves } = await readPdf(file);
  expect(texts).toContain('Badminton-Spielbericht');
  expect(texts).toContain('Mannschaftsführer Gastmannschaft');
  expect(texts).toContain('1. BV Mülheim 7');
  expect(texts).toContain('Kreisliga Nord 1');
  expect(curves).toBe(0);
});

test('both captains sign on the phone and the PDF has both signatures', async ({
  page,
}) => {
  await openMatchAsCaptain(page, FINISHED);
  await page.getByRole('button', { name: 'Zum Spielbericht' }).click();
  const dialog = page.getByRole('dialog', { name: 'Spielbericht' });
  await expect(dialog.getByText('Sieger: 1. BV Mülheim 7')).toBeVisible();
  await expectNoHorizontalScroll(page);
  await dialog.getByLabel(/Ersatzspieler/).fill('Max Muster (Heim)');

  await sign(page, 'Heim');
  await sign(page, 'Gast');
  await expect(dialog.getByRole('img', { name: /^Unterschrift/ })).toHaveCount(2);
  await expect(dialog.getByLabel(/Ersatzspieler/)).toBeDisabled();

  const file = await download(page, 'PDF herunterladen');
  expect(file.suggestedFilename()).toBe(FILE_NAME);
  const { texts, curves } = await readPdf(file);
  expect(texts).toContain('Max Muster (Heim)');
  expect(texts.join(' ')).toMatch(/Festgeschrieben .* Fingerabdruck [0-9a-f]{12}/);
  expect(curves).toBeGreaterThan(20);

  // The signatures stay on this phone, also for a visitor without the PIN
  await page.reload();
  await page.getByRole('button', { name: 'Spielbericht als PDF' }).click();
  await expect(dialog.getByRole('img', { name: /^Unterschrift/ })).toHaveCount(2);
});

test('the signature screen fills the phone and Escape closes only it', async ({
  page,
}) => {
  await openMatchAsCaptain(page, FINISHED);
  await page.getByRole('button', { name: 'Spielbericht als PDF' }).click();
  await page.getByRole('button', { name: 'Unterschreiben (Heim)' }).click();

  const pad = page.getByTestId('signature-pad');
  const screen = page.viewportSize()!;
  const box = (await pad.boundingBox())!;
  expect(box.width * box.height).toBeGreaterThan(
    0.7 * screen.width * screen.height,
  );
  await expect(page.getByRole('button', { name: 'Fertig' })).toBeDisabled();

  await page.keyboard.press('Escape');
  await expect(pad).toBeHidden();
  await expect(page.getByRole('dialog', { name: 'Spielbericht' })).toBeVisible();
});

test('a Mini team gets the form with six matches', async ({ page }) => {
  await page.goto('#/match/2026-27-bvm-m5-m8335');
  const { texts } = await readPdf(await download(page, 'Spielbericht als PDF'));
  expect(texts).toContain('für Minimannschaften');
  expect(texts).toContain('E4');
  expect(texts).not.toContain('HE3');
});

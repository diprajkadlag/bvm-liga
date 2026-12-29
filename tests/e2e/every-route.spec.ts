import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { expectNoHorizontalScroll, openMatchAsCaptain, openScorer } from './helpers';

// Each address with a text that is only there when the data is loaded. The fixture also fails a
// test when the browser console has an error or a file is missing.
const ADDRESSES: Record<string, [address: string, text: string][]> = {
  Teams: [
    ['#/', '1. BV Mülheim 7'],
    ['#/teams?tab=tabelle&team=bvm-7', 'Tabelle · Kreisliga Nord 1'],
    ['#/teams?tab=bilanzen&team=bvm-7', 'Heiko R.'],
    ['#/teams?tab=meldeliste&team=bvm-7', 'Nur aktive Spieler'],
    ['#/teams?tab=planer&team=bvm-7', 'Wer ist dabei?'],
    ['#/teams?tab=spielplan&team=bvm-7', 'Tbd. Osterfeld 2'],
    ['#/teams?tab=meldeliste&team=bvm-m2', 'Mädchen'],
    ['#/gibt-es-nicht', '1. BV Mülheim 7'],
  ],
  Live: [
    ['#/live', 'Nächstes Spiel im Blick'],
    ['#/live?date=2026-12-19', '10 Begegnungen an diesem Spieltag'],
    ['#/live?date=2027-01-16', '6 Begegnungen an diesem Spieltag'],
  ],
  Spielplan: [
    ['#/spielplan?view=karten', 'September 2026'],
    ['#/spielplan?view=liste', 'September 2026'],
    ['#/spielplan?view=kalender', 'Januar 2027'],
    ['#/spielplan?view=wochenende', '11.09. – 13.09.2026'],
    ['#/spielplan?view=hallen', 'TH Friesenhügel'],
  ],
  Match: [
    // The comments load last, and one of them has a very long link
    ['#/match/2026-27-bvm-7-m3802', 'Ergebnis bestätigt.'],
    ['#/match/2026-27-bvm-7-m3833', 'Spielbericht · 8 Disziplinen'],
    ['#/match/2026-27-bvm-m1-m7511', 'Spielbericht · 6 Disziplinen'],
    ['#/match/2026-27-bvm-s1-m7086', 'Spielbericht · 8 Disziplinen'],
    ['#/match/gibt-es-nicht', 'Begegnung nicht gefunden'],
  ],
  Information: [
    ['#/feedback', 'Dokumentation'],
    ['#/impressum', 'Impressum'],
    ['#/datenschutz', 'Datenschutzerklärung'],
  ],
  Archive: [
    ['#/teams?season=2025-26', '1. BV Mülheim 7'],
    ['#/live?season=2025-26', 'Saisonrückblick'],
    ['#/spielplan?season=2025-26', 'September 2025'],
  ],
};

for (const theme of ['light', 'dark']) {
  for (const [area, addresses] of Object.entries(ADDRESSES)) {
    test(`${area}, ${theme}: no sideways scroll and no error`, async ({ page, isMobile }) => {
      await page.addInitScript(
        (value) => localStorage.setItem('bvm_liga_theme', value),
        theme,
      );
      for (const [address, text] of addresses) {
        await page.goto(address);
        await expect(
          page.getByRole('main').getByText(text).filter({ visible: true }).first(),
          address,
        ).toBeVisible();
        for (const width of isMobile ? [280, 320, 375] : [1280]) {
          await page.setViewportSize({ width, height: 800 });
          await expectNoHorizontalScroll(page);
        }
      }
      await expect(page.locator('html.dark')).toHaveCount(theme === 'dark' ? 1 : 0);
    });
  }
}

/** Each device shows its own font. These two are the widest common ones (Windows, Linux). */
const WIDE_FONT = ':root { --font-sans: Verdana, "DejaVu Sans", sans-serif !important; }';

test('wide font: no sideways scroll', async ({ page, isMobile }) => {
  await page.goto('#/teams');
  await page.addStyleTag({ content: WIDE_FONT });
  for (const [address, text] of Object.values(ADDRESSES).flat()) {
    await page.goto(address);
    await expect(
      page.getByRole('main').getByText(text).filter({ visible: true }).first(),
      address,
    ).toBeVisible();
    for (const width of isMobile ? [280, 320, 360] : [768, 1024]) {
      await page.setViewportSize({ width, height: 800 });
      await expectNoHorizontalScroll(page);
    }
  }
});

test('captain mode in a small window: no sideways scroll', async ({ page, isMobile }) => {
  test.skip(isMobile, 'A phone has another header');
  await openMatchAsCaptain(page, '2026-27-bvm-7-m3833');
  const captain = page.getByRole('banner').getByText('Kapitän', { exact: false }).first();
  for (const width of [768, 949, 950, 960, 1023, 1024, 1100]) {
    await page.setViewportSize({ width, height: 860 });
    await expectNoHorizontalScroll(page);
    await expect(captain, `Button of the captain at ${width} px`).toBeVisible();
  }
  await page.addStyleTag({ content: WIDE_FONT });
  for (const width of [768, 800, 949, 950, 1024, 1100]) {
    await page.setViewportSize({ width, height: 860 });
    await expectNoHorizontalScroll(page);
  }
});

test('dialogs of the captain: no sideways scroll on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await openMatchAsCaptain(page, '2026-27-bvm-7-m3833');
  await expectNoHorizontalScroll(page);

  const scorer = await openScorer(page, '1. HD');
  for (const tab of ['Live-Zähler', 'Direkteingabe', 'Aufstellung']) {
    await scorer.getByRole('button', { name: tab }).click();
    await expectNoHorizontalScroll(page);
  }
  await scorer.getByRole('button', { name: 'Fertig' }).click();

  await page.getByRole('button', { name: /Aufstellung \(alle 8 Spiele\)/ }).click();
  const wizard = page.getByRole('dialog', { name: /Aufstellung \(alle 8 Spiele\)/ });
  await expect(wizard).toBeVisible();
  await expectNoHorizontalScroll(page);
  await wizard.getByRole('button', { name: 'Aufstellungs-Assistent schließen' }).click();

  await page.getByRole('button', { name: /Gegner-Link/ }).click();
  const guestLink = page.getByRole('dialog', { name: /Gegner-Link/ });
  await expect(guestLink).toBeVisible();
  await expectNoHorizontalScroll(page);
  await guestLink.getByRole('button', { name: 'Dialog schließen' }).click();

  await page.getByRole('button', { name: 'Spielbericht als PDF' }).click();
  await expect(page.getByRole('dialog', { name: 'Spielbericht' })).toBeVisible();
  await expectNoHorizontalScroll(page);
  await page.getByRole('button', { name: 'Unterschreiben (Heim)' }).click();
  await expect(page.getByTestId('signature-pad')).toBeVisible();
  await expectNoHorizontalScroll(page);
});

/** Visible texts below a size, e.g. `11 px "Heim"`. One or two characters may be a bit smaller. */
function findSmallTexts(page: Page, minPx: number): Promise<string[]> {
  return page.evaluate((min) => {
    const found = new Set<string>();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent?.trim();
      const el = node.parentElement;
      if (!text || !el?.checkVisibility() || el.closest('.sr-only')) continue;
      const size = parseFloat(getComputedStyle(el).fontSize);
      if (size < (text.length <= 2 ? 10.5 : min)) found.add(`${size} px "${text}"`);
    }
    return [...found];
  }, minPx);
}

test('phone: the text is large enough to read', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'The sizes for phones');
  await page.setViewportSize({ width: 393, height: 851 });
  for (const [address, text] of Object.values(ADDRESSES).flat()) {
    await page.goto(address);
    await expect(
      page.getByRole('main').getByText(text).filter({ visible: true }).first(),
      address,
    ).toBeVisible();
    expect(await findSmallTexts(page, 11.5), address).toEqual([]);
  }
  const menu = page.getByRole('navigation', { name: 'Mobile Navigation' });
  for (const label of ['Teams', 'Live', 'Spielplan', 'Feedback']) {
    const size = await menu
      .getByText(label)
      .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(size, label).toBeGreaterThanOrEqual(12);
  }
});

test('print keeps its own text sizes', async ({ page }) => {
  await page.goto('#/spielplan?view=liste');
  const sizeOf = (variable: string) =>
    page.evaluate((v) => getComputedStyle(document.documentElement).getPropertyValue(v), variable);
  await page.emulateMedia({ media: 'print' });
  expect(parseFloat(await sizeOf('--text-xs')) * 16).toBe(12);
  expect(parseFloat(await sizeOf('--text-2xs')) * 16).toBe(11);
});

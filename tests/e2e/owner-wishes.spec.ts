import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { shownText } from './helpers';

const LONG_COMMENT = /Bitte den Eingang am Parkplatz nehmen: \S+friesenhuegel/;

/** Pairs of texts in the page that cover each other, e.g. `"Heim" + "TSV"`. */
function findOverlappingTexts(page: Page): Promise<string[]> {
  return page.getByRole('main').evaluate((main) => {
    const texts: { text: string; el: Element; box: DOMRect }[] = [];
    const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent?.trim();
      const el = node.parentElement;
      if (!text || !el?.checkVisibility()) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const box of range.getClientRects()) texts.push({ text, el, box });
    }
    return texts.flatMap((a, i) =>
      texts
        .slice(i + 1)
        .filter((b) => {
          if (a.el === b.el || a.el.contains(b.el) || b.el.contains(a.el)) return false;
          const across =
            Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left);
          const down =
            Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top);
          return across > 2 && down > 4;
        })
        .map((b) => `"${a.text}" + "${b.text}"`),
    );
  });
}

test('the list of teams shows the league and the place, not the next match', async ({
  page,
}) => {
  await page.goto('#/teams');
  const main = page.getByRole('main');
  const team7 = main.getByRole('button', { name: /BV Mülheim 7/ }).first();
  await expect(team7).toContainText('Kreisliga');
  await expect(main.getByRole('button', { name: /BV Mülheim/ })).toHaveCount(15);
  // The next match of team 7 is against Tbd. Osterfeld 2, or "bei" for an away match
  await expect(team7).not.toContainText(/Osterfeld|\bbei\b|\bvs\b/);
});

test('the roster names the players who help out from other teams', async ({ page }) => {
  await page.goto('#/teams?team=bvm-5&tab=meldeliste');
  const main = page.getByRole('main');
  await expect(
    main.getByRole('heading', { name: 'Spieler aus anderen Mannschaften' }),
  ).toBeVisible();
  for (const name of ['Sascha V.', 'Aaron P.', 'Kitti Y.', 'Ann-Sophie M.', 'Preethi S.']) {
    await expect(shownText(main, name)).toBeVisible();
  }
});

for (const width of [320, 360, 390, 430]) {
  test(`match page, ${width} px wide: no text covers another text`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const id of ['2026-27-bvm-7-m3833', '2026-27-bvm-7-m3802']) {
      await page.goto(`#/match/${id}`);
      await expect(page.getByText('Spielbericht · 8 Disziplinen')).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await expect.poll(() => findOverlappingTexts(page), { message: id }).toEqual([]);
    }
  });
}

test('each comment of turnier.de is readable completely', async ({ page }) => {
  for (const address of [
    '#/match/2026-27-bvm-7-m3802',
    '#/spielplan?view=karten&cat=senioren&team=bvm-7',
  ]) {
    await page.goto(address);
    const main = page.getByRole('main');
    const comment = shownText(main, LONG_COMMENT);
    // The match page shows the comments. A card opens them with one tap.
    const opener = main
      .getByRole('button', { name: '2 Kommentare auf turnier.de' })
      .filter({ visible: true })
      .first();
    await expect(comment.or(opener).first()).toBeVisible();
    if (!(await comment.isVisible())) await opener.click();
    await expect(comment, address).toBeVisible();
    // Nothing is cut: no "…" and no part outside of the box
    const isCut = await comment.evaluate((el) => {
      for (let p: Element | null = el; p && p.tagName !== 'MAIN'; p = p.parentElement) {
        const { overflowX, overflowY } = getComputedStyle(p);
        if (overflowX !== 'visible' && p.scrollWidth > p.clientWidth + 1) return true;
        if (overflowY === 'hidden' && p.scrollHeight > p.clientHeight + 1) return true;
      }
      return false;
    });
    expect(isCut, address).toBe(false);
  }
});

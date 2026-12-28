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

test('renders full BVM Liga documentation with 8 annotated screenshots, lightbox, TOC scrollspy & mobile drawer', async ({
  page,
}, testInfo) => {
  const isMobile = testInfo.project.name.includes('mobile');

  await page.goto('#/feedback?section=dokumentation');
  const docSection = page.locator('#dokumentation');
  await expect(
    docSection.getByRole('heading', { name: 'Dokumentation' }),
  ).toBeVisible();
  await expect(
    docSection.getByRole('button', { name: /Als PDF speichern/i }),
  ).toBeVisible();

  // Verify 8 top-level quick-jump chips in "Ablauf auf einen Blick"
  const quickChips = docSection.getByRole('navigation', {
    name: 'Ablauf auf einen Blick',
  });
  await expect(quickChips.getByRole('button')).toHaveCount(8);

  // Scroll each doc screenshot into view (lazy loaded) and confirm ALL 8 load cleanly under /bvm-liga/
  const docImgs = docSection.locator('img[src*="docs/"]');
  await expect(docImgs).toHaveCount(8);
  for (let i = 0; i < 8; i++) {
    await docImgs.nth(i).scrollIntoViewIfNeeded();
  }
  await expect
    .poll(() =>
      page.evaluate(() => {
        const imgs = Array.from(
          document.querySelectorAll('#dokumentation img[src*="docs/"]'),
        ) as HTMLImageElement[];
        return (
          imgs.length === 8 &&
          imgs.every((img) => img.complete && img.naturalWidth > 0)
        );
      }),
    )
    .toBe(true);

  await assertNoHorizontalOverflow(page);

  // Lightbox open & close via Escape
  const firstZoom = docSection
    .getByRole('button', { name: /Bild vergrößern:/i })
    .first();
  await firstZoom.scrollIntoViewIfNeeded();
  await firstZoom.click();
  const lightbox = page.getByRole('dialog');
  await expect(lightbox).toBeVisible();
  await expect(lightbox.locator('img')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(lightbox).toHaveCount(0);

  if (isMobile) {
    // Scroll to #dokumentation section header so floating Inhalt button appears
    await docSection.getByRole('heading', { name: 'Dokumentation' }).scrollIntoViewIfNeeded();
    const tocBtn = page.getByRole('button', {
      name: 'Inhaltsverzeichnis öffnen',
    });
    await expect(tocBtn).toBeVisible();
    await tocBtn.click();

    const drawer = page.getByRole('dialog', { name: 'Inhaltsverzeichnis' });
    await expect(drawer).toBeVisible();
    await expect(drawer.locator('ul button')).toHaveCount(13);
    await assertNoHorizontalOverflow(page);

    // Jump to section 8.2 via mobile bottom-sheet drawer
    await drawer.getByRole('button', { name: /Live-Spiele & Ergebnisse/i }).click();
    await expect(drawer).toHaveCount(0);
    await expect(
      docSection.getByRole('heading', {
        name: 'Live-Spiele & Ergebnisse eintragen',
      }),
    ).toBeVisible();
  } else {
    // Desktop sticky scrollspy sidebar lists all 13 items
    const toc = docSection.getByRole('navigation', {
      name: 'Inhaltsverzeichnis',
    });
    await expect(toc).toBeVisible();
    await expect(toc.getByRole('button')).toHaveCount(13);
    await toc.getByRole('button', { name: /Live-Spiele & Ergebnisse/i }).click();
    await expect(
      docSection.getByRole('heading', {
        name: 'Live-Spiele & Ergebnisse eintragen',
      }),
    ).toBeVisible();
  }

  // Dark Mode overflow check
  await page.getByRole('button', { name: 'Dunkles Design aktivieren' }).click();
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.classList.contains('dark')),
    )
    .toBe(true);
  await assertNoHorizontalOverflow(page);
  await page.getByRole('button', { name: 'Helles Design aktivieren' }).click();
});

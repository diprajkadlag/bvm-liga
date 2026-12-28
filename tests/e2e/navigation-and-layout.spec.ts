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

test('loads logo, favicon, robots noindex, routes, reload safety, themes, and keyboard focus', async ({
  page,
}, testInfo) => {
  const isMobile = testInfo.project.name.includes('mobile');
  const nav = page.getByRole('navigation', {
    name: isMobile ? 'Mobile Navigation' : 'Hauptnavigation',
  });

  // Default root route `/` lands directly on Teams (Mannschaften)
  await page.goto('#/');
  await expect(page.getByRole('heading', { name: 'Mannschaften' })).toBeVisible();

  // Verify exact navigation tab order: Teams -> Live -> Spielplan -> Feedback & More
  const navLabels = await nav
    .getByRole('link')
    .evaluateAll((els) =>
      els.map((el) => el.getAttribute('aria-label') || el.textContent?.trim() || ''),
    );
  expect(navLabels).toEqual(['Teams', 'Live', 'Spielplan', 'Feedback & More']);

  await page.goto('#/live');
  await expect(page.getByText('Nächstes Spiel im Blick')).toBeVisible();

  // Verify robots noindex meta tag and local club-logo favicon
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    'content',
    'noindex, nofollow',
  );
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute(
    'href',
    './club-logo.png',
  );
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute(
    'href',
    './icons/apple-touch-icon-180.png?v=2',
  );

  // Verify prototype notice and official club logo loaded cleanly under /bvm-liga/
  await expect(page.getByText('Inoffizielle Testversion · Prototyp').first()).toBeVisible();
  const logoStates = await page.evaluate(() =>
    Array.from(document.querySelectorAll('img'))
      .filter((img) => (img.getAttribute('src') || '').includes('club-logo.png'))
      .map((img) => ({
        complete: img.complete,
        naturalWidth: img.naturalWidth,
        naturalHeight: img.naturalHeight,
      })),
  );
  expect(logoStates.length).toBeGreaterThanOrEqual(2);
  for (const state of logoStates) {
    expect(state.complete).toBe(true);
    expect(state.naturalWidth).toBe(512);
    expect(state.naturalHeight).toBe(512);
  }
  await assertNoHorizontalOverflow(page);

  // Default theme must be Light Mode
  expect(
    await page.evaluate(() => document.documentElement.classList.contains('dark')),
  ).toBe(false);

  // Toggle Dark Mode -> persists across reload -> toggle back to Light Mode
  await page.getByRole('button', { name: 'Dunkles Design aktivieren' }).click();
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.classList.contains('dark')),
    )
    .toBe(true);
  await page.reload();
  await expect(page.getByText('Nächstes Spiel im Blick')).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.classList.contains('dark')),
  ).toBe(true);
  await assertNoHorizontalOverflow(page);

  await page.getByRole('button', { name: 'Helles Design aktivieren' }).click();
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.classList.contains('dark')),
    )
    .toBe(false);

  // Navigate every route and reload directly (no 404 under /bvm-liga/)
  await nav.getByRole('link', { name: 'Spielplan' }).click();
  await expect(page.getByRole('heading', { name: 'Spielplan' })).toBeVisible();
  await assertNoHorizontalOverflow(page);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Spielplan' })).toBeVisible();

  await nav.getByRole('link', { name: 'Teams' }).click();
  await expect(page.getByRole('heading', { name: 'Mannschaften' })).toBeVisible();
  // Confirm compact expandable flat banners & Alle / Senioren / Jugend filter
  const catGroup = page.getByRole('group', { name: 'Kategorie wählen' });
  await expect(catGroup.getByRole('button', { name: /Alle/ })).toBeVisible();
  await expect(catGroup.getByRole('button', { name: /Senioren/ })).toBeVisible();
  await expect(catGroup.getByRole('button', { name: /Jugend/ })).toBeVisible();
  await expect(page.getByText('1. BV Mülheim 7')).toBeVisible();
  await expect(page.getByText('1. BV Mülheim J1')).toBeVisible();
  // Confirm redundant home venue line is hidden on collapsed Teams banners
  await expect(page.getByText('Westenergie Sporthalle')).toHaveCount(0);
  await expect(page.getByText('Sporthalle Ludwig-Wolker-Str. 35')).toHaveCount(0);
  // Click banner to expand inline metrics & quick links
  const bvm7Banner = page.getByRole('button', { name: /1\. BV Mülheim 7/ });
  await expect(bvm7Banner).toHaveAttribute('aria-expanded', 'false');
  await bvm7Banner.click();
  await expect(bvm7Banner).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByText('S-U-N').first()).toBeVisible();
  await assertNoHorizontalOverflow(page);
  // Switch category filter to Jugend -> Senioren hidden, Jugend shown
  await catGroup.getByRole('button', { name: /Jugend/ }).click();
  await expect(page.getByText('1. BV Mülheim 7')).toHaveCount(0);
  await expect(page.getByText('1. BV Mülheim J1')).toBeVisible();
  await assertNoHorizontalOverflow(page);
  await catGroup.getByRole('button', { name: /Alle/ }).click();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Mannschaften' })).toBeVisible();

  await nav.getByRole('link', { name: 'Feedback & More' }).click();
  await expect(
    page.getByRole('heading', { name: 'Feedback & More' }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Dokumentation' }),
  ).toBeVisible();
  await expect(page.getByText(/Alle · Senioren · Jugend/).first()).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Kapitän-Modus entsperren' }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', {
      name: 'Aufstellungs-Planer & BLV-NRW Regelcheck',
    }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', {
      name: 'Spielbericht als PDF, .ics & Teilen',
    }),
  ).toBeVisible();
  await assertNoHorizontalOverflow(page);

  const footerEl = page.locator('footer');
  await expect(footerEl.getByText(/Stand dbv\.turnier\.de:/)).toBeVisible();
  await expect(
    footerEl.getByText(/Abgleich: Sa 22:30, So 20:30 & Mo 07:00 Uhr/),
  ).toBeVisible();

  const footer = page.getByRole('navigation', { name: 'Rechtliche Hinweise' });
  await footer.getByRole('link', { name: 'Impressum' }).click();
  await expect(page.getByRole('heading', { name: 'Impressum' })).toBeVisible();
  await assertNoHorizontalOverflow(page);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Impressum' })).toBeVisible();

  await footer.getByRole('link', { name: 'Datenschutz' }).click();
  await expect(
    page.getByRole('heading', { name: 'Datenschutzerklärung' }),
  ).toBeVisible();
  await assertNoHorizontalOverflow(page);
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Datenschutzerklärung' }),
  ).toBeVisible();

  // Keyboard tab check lands cleanly on an interactive element
  await page.keyboard.press('Tab');
  const activeTag = await page.evaluate(() => document.activeElement?.tagName);
  expect(['A', 'BUTTON', 'INPUT']).toContain(activeTag);

  // On 375px mobile, verify bottom nav doesn't obscure the page root or overflow width
  if (isMobile) {
    const navBox = await nav.boundingBox();
    expect(navBox).not.toBeNull();
    expect(navBox!.y + navBox!.height).toBeLessThanOrEqual(813);
  }
});

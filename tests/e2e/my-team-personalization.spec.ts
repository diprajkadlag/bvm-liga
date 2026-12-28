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

test('Meine Mannschaft wählen persists and auto-selects & highlights the team across Teams, Spielplan, and Live', async ({
  page,
}, testInfo) => {
  const isMobile = testInfo.project.name.includes('mobile');
  const nav = page.getByRole('navigation', {
    name: isMobile ? 'Mobile Navigation' : 'Hauptnavigation',
  });

  // 1. Open Teams landing page and pick 1. BV Mülheim 7 via "Meine Mannschaft wählen"
  await page.goto('#/teams');
  await expect(page.getByRole('heading', { name: 'Mannschaften' })).toBeVisible();
  await assertNoHorizontalOverflow(page);

  await page.getByRole('button', { name: 'Meine Mannschaft wählen' }).click();
  const listbox = page.getByRole('listbox', {
    name: 'Meine Mannschaft auswählen',
  });
  await expect(listbox).toBeVisible();
  await assertNoHorizontalOverflow(page);
  await listbox.getByRole('option', { name: /1\. BV Mülheim 7\b/ }).click();

  const bvm7Banner = page
    .locator('article')
    .filter({ hasText: '1. BV Mülheim 7' })
    .first();
  await expect(bvm7Banner.getByText('Mein Team')).toBeVisible();

  // Persist across full page reload
  await page.reload();
  await expect(
    page.getByRole('button', { name: 'Meine Mannschaft wählen' }),
  ).toContainText('1. BV Mülheim 7');
  await expect(
    page
      .locator('article')
      .filter({ hasText: '1. BV Mülheim 7' })
      .first()
      .getByText('Mein Team'),
  ).toBeVisible();
  await assertNoHorizontalOverflow(page);

  // 2. Navigate to Spielplan -> Senioren + 1. BV Mülheim 7 auto-selected & highlighted
  await nav.getByRole('link', { name: 'Spielplan' }).click();
  await expect(page.getByRole('heading', { name: 'Spielplan' })).toBeVisible();
  await expect(
    page
      .getByRole('group', { name: 'Kategorie wählen' })
      .getByRole('button', { name: /Senioren/ }),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(
    page.getByRole('button', { name: 'Mannschaft filtern' }),
  ).toContainText('1. BV Mülheim 7');
  await expect(page.getByText('Mein Team').first()).toBeVisible();
  await assertNoHorizontalOverflow(page);

  // 3. Navigate to Live -> BVM 7 auto-selected in MatchFreeHero & shows its fixture
  await nav.getByRole('link', { name: 'Live' }).click();
  await expect(
    page.getByRole('heading', { name: 'Nächstes Spiel im Blick' }),
  ).toBeVisible();
  await expect(
    page.getByText('1. BV Mülheim 7').locator('visible=true').first(),
  ).toBeVisible();
  await assertNoHorizontalOverflow(page);

  // 4. Reset selection on Teams -> Spielplan reverts to Alle
  await nav.getByRole('link', { name: 'Teams' }).click();
  await page
    .getByRole('button', { name: 'Meine Mannschaft zurücksetzen' })
    .click();
  await expect(
    page.getByRole('button', { name: 'Meine Mannschaft wählen' }),
  ).toContainText('Meine Mannschaft wählen');

  await nav.getByRole('link', { name: 'Spielplan' }).click();
  await expect(
    page
      .getByRole('group', { name: 'Kategorie wählen' })
      .getByRole('button', { name: /Alle/ }),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(
    page.getByRole('button', { name: 'Mannschaft filtern' }),
  ).toContainText('Mannschaften');
});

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

test('renders Spielplan Karten (default), left standings sidebar, club crests, comments, and Kalender view', async ({
  page,
}, testInfo) => {
  const isMobile = testInfo.project.name.includes('mobile');

  // 1. Open Spielplan -> Karten must be the default tab
  await page.goto('#/spielplan');
  await expect(page.getByRole('tab', { name: 'Karten' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByRole('tab', { name: 'Liste' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Kalender' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Wochenende' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Hallen' })).toBeVisible();
  await assertNoHorizontalOverflow(page);

  // 2. Check left sidebar (desktop visible, mobile collapsible)
  const sidebar = page.getByRole('complementary', {
    name: 'Ligatabelle und Mannschaftsübersicht',
  });
  if (isMobile) {
    const toggle = sidebar.getByRole('button', {
      name: /Tabelle \/ Staffeln anzeigen/i,
    });
    await expect(toggle).toBeVisible();
    await toggle.click();
    await expect(
      sidebar.getByRole('heading', { name: 'Mannschaften & Staffeln' }),
    ).toBeVisible();
    await assertNoHorizontalOverflow(page);
    await toggle.click();
  } else {
    await expect(
      sidebar.getByRole('heading', { name: 'Mannschaften & Staffeln' }),
    ).toBeVisible();
  }

  // Filter to M7 -> sidebar switches to Kreisliga Nord 1 table, cards show details & m3819 comment note
  const teamGroup = page.getByRole('group', { name: 'Mannschaft filtern' });
  await teamGroup.getByRole('button', { name: 'M7', exact: true }).click();
  if (!isMobile) {
    await expect(
      sidebar.getByRole('heading', { name: 'Kreisliga Nord 1' }),
    ).toBeVisible();
    await expect(sidebar.getByText('Aufstieg')).toBeVisible();
  }
  await expect(
    page.locator('a[href="#/match/2026-27-bvm-7-m3819"]').first(),
  ).toContainText('Arno Hohmann');
  await expect(
    page.locator('a[href="#/match/2026-27-bvm-7-m3802"]').first(),
  ).toContainText('Sätze:');
  await expect(
    page.locator('a[href="#/match/2026-27-bvm-7-m3802"]').first(),
  ).toContainText('Bälle:');
  await assertNoHorizontalOverflow(page);

  // 3. Switch to Kalender month view and test month navigation & day selection
  await page.getByRole('tab', { name: 'Kalender' }).click();
  await expect(page.getByRole('tab', { name: 'Kalender' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByRole('heading', { name: 'Januar 2027' })).toBeVisible();
  await assertNoHorizontalOverflow(page);

  // Go back to Dezember 2026 and check matchday cards render below
  await page.getByRole('button', { name: 'Vorheriger Monat' }).click();
  await expect(
    page.getByRole('heading', { name: 'Dezember 2026' }),
  ).toBeVisible();
  await expect(page.getByText(/Spiele am /i)).toBeVisible();
  await assertNoHorizontalOverflow(page);

  // Jump forward via "Nächster Spieltag" button
  await page.getByRole('button', { name: 'Nächster Spieltag' }).click();
  await expect(page.getByRole('heading', { name: 'Januar 2027' })).toBeVisible();
  await page.locator('a[href="#/match/2026-27-bvm-7-m3800"]').first().click();
  await expect(page.getByText('Spielbericht · 8 Disziplinen')).toBeVisible();
  await assertNoHorizontalOverflow(page);
});

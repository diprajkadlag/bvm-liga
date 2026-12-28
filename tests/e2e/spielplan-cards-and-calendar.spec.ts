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

  // Filter to Senioren -> BVM 7 -> sidebar switches to Kreisliga Nord 1 table, cards show details & m3819 comment note
  const catGroup = page.getByRole('group', { name: 'Kategorie wählen' });
  await expect(catGroup.getByRole('button', { name: /Alle/ })).toBeVisible();
  await catGroup.getByRole('button', { name: /Senioren/ }).click();

  const teamGroup = page.getByRole('group', { name: 'Mannschaft filtern' });
  await teamGroup.getByRole('button', { name: 'BVM 7', exact: true }).click();
  if (!isMobile) {
    await expect(
      sidebar.getByRole('heading', { name: 'Kreisliga Nord 1' }),
    ).toBeVisible();
    await expect(sidebar.getByText('Aufstieg')).toBeVisible();
  }
  await expect(
    page.locator('a[href="#/match/2026-27-bvm-7-m3819"]').first(),
  ).toBeVisible();
  const m3819Card = page
    .locator('article')
    .filter({ has: page.locator('a[href="#/match/2026-27-bvm-7-m3819"]') });
  await expect(m3819Card).toContainText('Arno Hohmann');

  // Verify local opponent club logos load cleanly inside circular white badges
  await expect
    .poll(() =>
      page.evaluate(() => {
        const imgs = Array.from(document.querySelectorAll('img')).filter((img) =>
          (img.getAttribute('src') || '').includes('logos/'),
        );
        return (
          imgs.length > 0 &&
          imgs.every((img) => img.complete && img.naturalWidth > 0)
        );
      }),
    )
    .toBe(true);

  // Test inline Details accordion on m3802 card
  const m3802Card = page
    .locator('article')
    .filter({ has: page.locator('a[href="#/match/2026-27-bvm-7-m3802"]') });
  await expect(m3802Card).toContainText('Sätze:');
  await expect(m3802Card).toContainText('Bälle:');
  await m3802Card.getByRole('button', { name: 'Details' }).click();
  await expect(m3802Card).toContainText('1. HD');
  await expect(m3802Card).toContainText('Kadlag Dipraj');
  await m3802Card.getByRole('button', { name: 'Weniger' }).click();

  // Test Teamfarben / Vereinsrot toggle
  const colorGroup = page.getByRole('group', { name: 'Farbschema wählen' });
  await colorGroup.getByRole('button', { name: 'Vereinsrot' }).click();
  await expect(
    colorGroup.getByRole('button', { name: 'Vereinsrot' }),
  ).toHaveAttribute('aria-pressed', 'true');
  await colorGroup.getByRole('button', { name: 'Teamfarben' }).click();
  await assertNoHorizontalOverflow(page);

  // 3. Switch to Kalender month view and test month navigation, week strip collapse & day selection
  await page.getByRole('tab', { name: 'Kalender' }).click();
  await expect(page.getByRole('tab', { name: 'Kalender' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByRole('heading', { name: 'Januar 2027' })).toBeVisible();
  await assertNoHorizontalOverflow(page);

  await page.getByRole('button', { name: /Nur Woche zeigen/i }).click();
  await expect(
    page.getByRole('button', { name: /Ganzen Monat zeigen/i }),
  ).toBeVisible();
  await assertNoHorizontalOverflow(page);
  await page.getByRole('button', { name: /Ganzen Monat zeigen/i }).click();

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

  // Verify Jugend filter & 6-match Mini scorecard on Spielplan
  await page.goto('#/spielplan?cat=jugend');
  await expect(
    page.getByRole('group', { name: 'Mannschaft filtern' }).getByRole('button', { name: 'J1', exact: true }),
  ).toBeVisible();
  await page.getByRole('group', { name: 'Mannschaft filtern' }).getByRole('button', { name: 'M2', exact: true }).click();
  await page.locator('a[href*="/match/2026-27-bvm-m2-"]').first().click();
  await expect(page.getByText('Spielbericht · 6 Disziplinen')).toBeVisible();
  await assertNoHorizontalOverflow(page);
});

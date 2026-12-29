import { expect, test } from './fixtures';
import { expectNoHorizontalScroll } from './helpers';

test('renders Spielplan Karten (default), left standings sidebar, club crests, comments, and Kalender view', async ({
  page,
  isMobile,
}) => {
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
  // Verify every Spielplan tab renders an inline Lucide SVG icon
  for (const label of ['Karten', 'Liste', 'Kalender', 'Wochenende', 'Hallen']) {
    await expect(
      page.getByRole('tab', { name: label }).locator('svg'),
    ).toBeAttached();
  }
  await expectNoHorizontalScroll(page);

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
    await expectNoHorizontalScroll(page);
    await toggle.click();
  } else {
    await expect(
      sidebar.getByRole('heading', { name: 'Mannschaften & Staffeln' }),
    ).toBeVisible();
  }

  // Filter to Senioren -> dropdown lists Senioren only (no J1/M2) -> select BVM 7 -> sidebar switches to Kreisliga Nord 1 table
  const catGroup = page.getByRole('group', { name: 'Kategorie wählen' });
  await expect(catGroup.getByRole('button', { name: /Alle/ })).toBeVisible();
  await catGroup.getByRole('button', { name: /Senioren/ }).click();

  const teamDropdown = page.getByRole('button', { name: 'Mannschaft filtern' });
  await teamDropdown.click();
  const listbox = page.getByRole('listbox', { name: 'Mannschaft auswählen' });
  await expect(listbox.getByRole('option', { name: /Alle Senioren/ })).toBeVisible();
  await expect(listbox.getByRole('option', { name: /1\. BV Mülheim J1/ })).toHaveCount(0);
  await expect(listbox.getByRole('option', { name: /1\. BV Mülheim M2/ })).toHaveCount(0);
  await expectNoHorizontalScroll(page);
  await listbox.getByRole('option', { name: /1\. BV Mülheim 7\b/ }).click();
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
  // The closed card stays calm: the remark waits behind "Details"
  await expect(m3819Card).toContainText('Ludwig-Wolker-Str. 35, Mülheim an der Ruhr');
  await expect(m3819Card).toContainText('1. Spieltag');
  await expect(m3819Card.getByText('Heim', { exact: true })).toBeVisible();
  await expect(m3819Card).not.toContainText(/Sätze|Bälle|Aufgabe|Kommentar/);
  await m3819Card.getByRole('button', { name: 'Details' }).click();
  await expect(m3819Card).toContainText('3. HE: Aufgabe durch Gast');
  await m3819Card.getByRole('button', { name: 'Weniger' }).click();

  // Verify local opponent club logos load cleanly inside circular white badges
  // (off-screen crests use loading="lazy", so assert visible crests load & zero broken images)
  await expect
    .poll(() =>
      page.evaluate(() => {
        const imgs = Array.from(document.querySelectorAll('img')).filter((img) =>
          (img.getAttribute('src') || '').includes('logos/'),
        );
        const visible = imgs.filter((img) => {
          const rect = img.getBoundingClientRect();
          return rect.width > 0 && rect.top < window.innerHeight && rect.bottom > 0;
        });
        const anyBroken = imgs.some((img) => img.complete && img.naturalWidth === 0);
        return (
          visible.length > 0 &&
          visible.every((img) => img.complete && img.naturalWidth > 0) &&
          !anyBroken
        );
      }),
    )
    .toBe(true);

  // Test inline Details accordion on m3802 card
  const m3802Card = page
    .locator('article')
    .filter({ has: page.locator('a[href="#/match/2026-27-bvm-7-m3802"]') });
  await expect(m3802Card).toContainText('Kapellenstr. 84, Oberhausen-Osterfeld');
  await expect(m3802Card.getByText('Auswärts', { exact: true })).toBeVisible();
  await m3802Card.getByRole('button', { name: 'Details' }).click();
  await expect(m3802Card).toContainText('Sätze:');
  await expect(m3802Card).toContainText('Bälle:');
  await expect(m3802Card).toContainText('1. HD');
  await expect(m3802Card).toContainText('Kadlag D.');
  await m3802Card.getByRole('button', { name: 'Weniger' }).click();

  // Test Teamfarben / Vereinsrot toggle
  const colorGroup = page.getByRole('group', { name: 'Farbschema wählen' });
  await colorGroup.getByRole('button', { name: 'Vereinsrot' }).click();
  await expect(
    colorGroup.getByRole('button', { name: 'Vereinsrot' }),
  ).toHaveAttribute('aria-pressed', 'true');
  await colorGroup.getByRole('button', { name: 'Teamfarben' }).click();
  await expectNoHorizontalScroll(page);

  // Verify visual state attributes distinguish completed vs. upcoming ties in Karten
  await expect(
    page.locator('article[data-tie-state="completed"]').first(),
  ).toBeVisible();
  await expect(
    page.locator('article[data-tie-state="upcoming"]').first(),
  ).toBeVisible();

  // Switch to Liste view and verify completed vs. upcoming state attributes
  await page.getByRole('tab', { name: 'Liste' }).click();
  await expect(
    page.locator('a[data-tie-state="completed"]').first(),
  ).toBeVisible();
  await expect(
    page.locator('a[data-tie-state="upcoming"]').first(),
  ).toBeVisible();
  await expectNoHorizontalScroll(page);

  // Switch to Wochenende view and verify completed vs. upcoming state attributes
  await page.getByRole('tab', { name: 'Wochenende' }).click();
  await expect(
    page.locator('a[data-tie-state="completed"]').first(),
  ).toBeVisible();
  await expect(
    page.locator('a[data-tie-state="upcoming"]').first(),
  ).toBeVisible();
  await expectNoHorizontalScroll(page);

  // 3. Switch to Kalender month view and test month navigation, week strip collapse & day selection
  await page.getByRole('tab', { name: 'Kalender' }).click();
  await expect(page.getByRole('tab', { name: 'Kalender' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByRole('heading', { name: 'Januar 2027' })).toBeVisible();
  await expectNoHorizontalScroll(page);

  await page.getByRole('button', { name: /Nur Woche zeigen/i }).click();
  await expect(
    page.getByRole('button', { name: /Ganzen Monat zeigen/i }),
  ).toBeVisible();
  await expectNoHorizontalScroll(page);
  await page.getByRole('button', { name: /Ganzen Monat zeigen/i }).click();

  // Go back to Dezember 2026 and check matchday cards render below
  await page.getByRole('button', { name: 'Vorheriger Monat' }).click();
  await expect(
    page.getByRole('heading', { name: 'Dezember 2026' }),
  ).toBeVisible();
  await expect(page.getByText(/Spiele am /i)).toBeVisible();
  await expectNoHorizontalScroll(page);

  // Jump forward via "Nächster Spieltag" button and confirm upcoming cards below Kalender are tagged upcoming
  await page.getByRole('button', { name: 'Nächster Spieltag' }).click();
  await expect(page.getByRole('heading', { name: 'Januar 2027' })).toBeVisible();
  await expect(
    page.locator('article[data-tie-state="upcoming"]').first(),
  ).toBeVisible();
  await page.locator('a[href="#/match/2026-27-bvm-7-m3800"]').first().click();
  await expect(page.getByText('Spielbericht · 8 Disziplinen')).toBeVisible();
  await expectNoHorizontalScroll(page);

  // Verify Jugend filter scopes dropdown to Jugend only (no BVM 7) & 6-match Mini scorecard
  await page.goto('#/spielplan?cat=jugend');
  const youthDropdown = page.getByRole('button', { name: 'Mannschaft filtern' });
  await youthDropdown.click();
  const youthListbox = page.getByRole('listbox', { name: 'Mannschaft auswählen' });
  await expect(youthListbox.getByRole('option', { name: /Alle Jugend/ })).toBeVisible();
  await expect(youthListbox.getByRole('option', { name: /1\. BV Mülheim J1/ })).toBeVisible();
  await expect(youthListbox.getByRole('option', { name: /1\. BV Mülheim 7\b/ })).toHaveCount(0);
  await youthListbox.getByRole('option', { name: /1\. BV Mülheim M2/ }).click();
  await page.locator('a[href*="/match/2026-27-bvm-m2-"]').first().click();
  await expect(page.getByText('Spielbericht · 6 Disziplinen')).toBeVisible();
  await expectNoHorizontalScroll(page);

  // Verify every Teams tab renders an inline Lucide SVG icon without horizontal overflow
  await page.goto('#/teams');
  for (const label of [
    'Übersicht',
    'Tabelle',
    'Bilanzen',
    'Meldeliste',
    'Aufstellungs-Planer',
    'Spielplan',
  ]) {
    await expect(
      page.getByRole('tab', { name: label }).locator('svg'),
    ).toBeAttached();
  }
  // Verify Teams -> Spielplan also renders distinct completed vs. upcoming rows
  await page.goto('#/teams?tab=spielplan&team=bvm-7');
  await expect(
    page.locator('a[data-tie-state="completed"]').first(),
  ).toBeVisible();
  await expect(
    page.locator('a[data-tie-state="upcoming"]').first(),
  ).toBeVisible();
  await expectNoHorizontalScroll(page);
});

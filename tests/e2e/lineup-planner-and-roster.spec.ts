import { expect, test } from './fixtures';

async function assertNoHorizontalOverflow(page: import('@playwright/test').Page) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth + 1);
}

test.describe('DBV VRL Meldeliste & Aufstellungs-Planer', () => {
  test('renders upgraded Meldeliste columns, toggles inactive players in 2025-26, and plans/auto-sorts/applies a BLV-NRW lineup', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          writeText: async (text: string) => {
            (window as unknown as { __copiedLineup?: string }).__copiedLineup = text;
          },
        },
        configurable: true,
      });
    });

    // 1. Open Teams -> Meldeliste for 1. BV Mülheim 7 (active 2026-27)
    // Sensitive DSGVO fields (Spieler-ID, Geburtsjahr) must be hidden while logged out
    await page.goto('#/teams?tab=meldeliste&team=bvm-7');
    await expect(page.getByRole('heading', { name: 'Herren' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Damen' })).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Rang' }).first()).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Spieler-ID' })).toHaveCount(0);
    await expect(page.getByRole('columnheader', { name: 'Geburtsjahr' })).toHaveCount(0);
    await expect(page.getByRole('columnheader', { name: 'Aktiv' }).first()).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Bemerkungen' }).first()).toBeVisible();

    // Unlock Captain Mode -> Spieler-ID and Geburtsjahr become visible
    const isMobile = test.info().project.name.includes('mobile');
    if (isMobile) {
      await page
        .getByRole('navigation', { name: 'Mobile Navigation' })
        .getByRole('button', { name: 'Kapitän' })
        .click();
    } else {
      await page.getByRole('button', { name: 'Kapitän', exact: true }).click();
    }
    await page.getByLabel('Team-PIN').fill('2026');
    await page.getByRole('button', { name: 'Entsperren' }).click();
    await expect(page.getByRole('columnheader', { name: 'Spieler-ID' }).first()).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Geburtsjahr' }).first()).toBeVisible();
    // Lock again so later steps test logged-out planner unlock flow cleanly
    await page.getByRole('button', { name: 'Sperren' }).first().click();

    const menSection = page.locator('section', {
      has: page.getByRole('heading', { name: 'Herren' }),
    });
    await expect(menSection.getByText('7-53', { exact: true })).toBeVisible();
    await expect(menSection.getByText('Peter McNeice')).toBeVisible();
    await expect(menSection.getByText('7-60', { exact: true })).toBeVisible();
    await expect(menSection.getByText('nachgemeldet')).toBeVisible();
    await assertNoHorizontalOverflow(page);

    // 2. Verify inactive toggle on 2026-27 BVM 6 reveals 6-26 Sagana Jeyarajan, and 2025-26 BVM 7 loads Rückrunde VRL
    await page.goto('#/teams?tab=meldeliste&team=bvm-6&season=2026-27');
    await expect(page.getByText('6-26', { exact: true })).toHaveCount(0);
    await page.getByRole('switch', { name: /Nur aktive Spieler/i }).click();
    await expect(page.getByText('6-26', { exact: true })).toBeVisible();
    await expect(page.getByText('Inaktiv').first()).toBeVisible();
    await assertNoHorizontalOverflow(page);

    await page.goto('#/teams?tab=meldeliste&team=bvm-7&season=2025-26');
    await expect(page.getByText('7-55', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Peter McNeice')).toBeVisible();
    await assertNoHorizontalOverflow(page);

    // 3. Open Aufstellungs-Planer for 2026-27 BVM 7
    await page.goto('#/teams?tab=planer&team=bvm-7&season=2026-27');
    await expect(page.getByRole('heading', { name: 'Wer ist dabei?' })).toBeVisible();
    await assertNoHorizontalOverflow(page);

    // Check in Kadlag Dipraj (7-60) in addition to default 4 men (7-53..7-56)
    await page.getByRole('button', { name: /7-60\s*Kadlag Dipraj/i }).click();

    // Intentionally set invalid HD order: 1. HD = Peter (53) + Deepraj (60) = 113 vs 2. HD = Henrik (55) + Niklas (56) = 111
    const hd1_0 = page.getByLabel('1. HD Spieler 1');
    const hd1_1 = page.getByLabel('1. HD Spieler 2');
    const hd2_0 = page.getByLabel('2. HD Spieler 1');
    const hd2_1 = page.getByLabel('2. HD Spieler 2');

    await hd1_0.selectOption({ label: '7-53 · #1 Peter McNeice (0/2)' });
    await hd1_1.selectOption({ label: '7-60 · #8 Kadlag Dipraj (0/2)' });
    await hd2_0.selectOption({ label: '7-55 · #3 Henrik Köhler (0/2)' });
    await hd2_1.selectOption({ label: '7-56 · #4 Niklas Windhuis (0/2)' });

    await expect(page.getByTestId('hd-sum-comparison')).toContainText('Summe 113');
    await expect(page.getByTestId('hd-sum-comparison')).toContainText('Summe 111');
    await expect(page.getByTestId('lineup-compliance-banner')).toContainText(
      /Aufstellungsfehler/,
    );

    // Also set reversed HE order: 1. HE = Deepraj (60), 2. HE = Peter (53)
    await page.getByLabel('1. HE Spieler/in').selectOption({
      label: '7-60 · #8 Kadlag Dipraj (1/2)',
    });
    await page.getByLabel('2. HE Spieler/in').selectOption({
      label: '7-53 · #1 Peter McNeice (1/2)',
    });

    // Click Auto-Sortieren (HD & HE)
    await page.getByRole('button', { name: /Auto-Sortieren \(HD & HE\)/i }).click();

    await expect(page.getByTestId('lineup-compliance-banner')).toContainText(
      'Aufstellung regelkonform (BLV-NRW)',
    );
    await expect(page.getByTestId('hd-sum-comparison')).toContainText(
      'HD-Reihenfolge korrekt: 111 < 113',
    );

    // Copy for WhatsApp
    await page.getByRole('button', { name: /Für WhatsApp kopieren/i }).click();
    const copied = await page.evaluate(
      () => (window as unknown as { __copiedLineup?: string }).__copiedLineup,
    );
    expect(copied).toContain('*Aufstellung 1. BV Mülheim 7*');
    expect(copied).toContain('[Summe 111]');
    expect(copied).toContain('regelkonform (BLV-NRW)');

    // Unlock Captain Mode via button and transfer lineup into upcoming tie
    await page.getByRole('button', { name: /In Spielbericht übernehmen/i }).click();
    await page.getByLabel(/Team-PIN/i).fill('2026');
    await page.getByRole('button', { name: /Entsperren/i }).click();

    const targetSelect = page.locator('#planner-target-tie');
    const selectedTieId = await targetSelect.inputValue();
    expect(selectedTieId).toBeTruthy();

    await page.getByRole('button', { name: /In Spielbericht übernehmen/i }).click();
    await expect(page.getByRole('status')).toContainText(
      'Aufstellung in Spielbericht übernommen',
    );

    // Navigate to that tie and hard-reload to confirm persistence
    await page.goto(`#/match/${selectedTieId}?season=2026-27`);
    await page.reload();
    await expect(
      page.getByText('Henrik Köhler').locator('visible=true').first(),
    ).toBeVisible();
    await expect(
      page.getByText('Niklas Windhuis').locator('visible=true').first(),
    ).toBeVisible();
    await assertNoHorizontalOverflow(page);

    expect(consoleErrors).toEqual([]);
  });
});

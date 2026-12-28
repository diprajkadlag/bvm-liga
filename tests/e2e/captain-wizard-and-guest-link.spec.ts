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

test('senior-friendly 8-match lineup wizard, opponent lineup-only share link, revoke lock, and live-link isolation', async ({
  page,
}) => {
  // 1. Open active BVM 7 home match and unlock Captain Mode
  await page.goto('#/match/2026-27-bvm-7-m3833');
  await expect(page.getByText('Spielbericht · 8 Disziplinen')).toBeVisible();

  await page.getByRole('button', { name: 'Live-Eingabe' }).click();
  await page.getByLabel('Team-PIN').fill('2026');
  await page.getByRole('button', { name: 'Entsperren' }).click();
  await expect(page.getByText('Kapitän-Steuerung')).toBeVisible();
  await assertNoHorizontalOverflow(page);

  // 2. Use senior-friendly 8-Match Lineup Wizard
  await page.getByRole('button', { name: /Aufstellung \(alle 8 Spiele\)/i }).click();
  const wizard = page.getByRole('dialog', { name: /Aufstellung \(alle 8 Spiele\)/i });
  await expect(wizard).toBeVisible();

  // Nominate 2 players for 1. HD with big tap buttons (excluding discipline step pills 1. HD / 2. HD)
  const firstPlayerBtn = wizard.getByRole('button', { name: /^1\.\s+(?!HD\b|HE\b)/ }).first();
  const secondPlayerBtn = wizard.getByRole('button', { name: /^2\.\s+(?!HD\b|HE\b)/ }).first();
  const firstName = (await firstPlayerBtn.innerText())
    .replace(/^1\.\s*/, '')
    .replace(/\s*\d+-\d+\s*(\d+×)?$/, '')
    .replace(/\s*\d+×$/, '')
    .trim();
  const secondName = (await secondPlayerBtn.innerText())
    .replace(/^2\.\s*/, '')
    .replace(/\s*\d+-\d+\s*(\d+×)?$/, '')
    .replace(/\s*\d+×$/, '')
    .trim();
  await firstPlayerBtn.click();
  await secondPlayerBtn.click();

  // Advance to 2. HD and nominate a player
  await wizard.getByRole('button', { name: 'Weiter' }).click();
  await expect(wizard.getByRole('heading', { name: '2. Herrendoppel' })).toBeVisible();
  await assertNoHorizontalOverflow(page);

  await wizard.getByRole('button', { name: 'Aufstellung speichern' }).click();
  await expect(wizard).toBeHidden();

  await page.reload();
  await expect(page.getByText(firstName).locator('visible=true').first()).toBeVisible();
  await expect(page.getByText(secondName).locator('visible=true').first()).toBeVisible();

  // 3. Open Opponent Lineup-Only Share Modal and inspect the generated URL
  await page.getByRole('button', { name: /Gegner-Link \(nur Aufstellung\)/i }).click();
  const shareDialog = page.getByRole('dialog', { name: /Gegner-Link für Aufstellung/i });
  await expect(shareDialog).toBeVisible();
  await expect(shareDialog.getByText(/keine Ergebnisse/i)).toBeVisible();
  await expect(
    shareDialog.getByRole('link', { name: /Per WhatsApp senden/i }),
  ).toHaveAttribute('href', /^https:\/\/wa\.me\/\?text=/);
  await assertNoHorizontalOverflow(page);

  const guestUrl = await shareDialog.locator('#guest-lineup-url-box').inputValue();
  expect(guestUrl).toContain('guestLineup=');
  const guestHash = guestUrl.slice(guestUrl.indexOf('#/'));

  await shareDialog.getByRole('button', { name: 'Dialog schließen' }).click();

  // Lock Captain Mode, then open the match via Opponent Lineup-Only link
  await page.getByRole('button', { name: 'Sperren' }).first().click();
  await page.goto(guestHash);

  // Opponent MUST see lineup panel, MUST NOT see Captain / score editing controls
  await expect(page.getByText(/Gegner-Aufstellung/i)).toBeVisible();
  await expect(page.getByText(/Nur Aufstellung · Spielstände trägt der Gastgeber ein/i)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Live-Eingabe' })).toHaveCount(0);
  await expect(page.getByText('Kapitän-Steuerung')).toHaveCount(0);
  await assertNoHorizontalOverflow(page);

  await page.getByLabel('Ihr Name (optional, z. B. Mannschaftsführer)').fill('Gegner Boss');
  await page.getByLabel('1. HD Gegner Spieler 1').fill('Otto Gegner');
  await page.getByLabel('1. HD Gegner Spieler 2').fill('Karl Gegner');
  // Reuse chip pops up in 1. HE for 1-tap selection
  await page.getByRole('button', { name: '+ Otto Gegner' }).nth(3).click();

  await page.getByRole('button', { name: 'Aufstellung absenden' }).click();
  await expect(page.getByText(/Vielen Dank! Ihre Aufstellung/i)).toBeVisible();

  await page.reload();
  await expect(page.getByText('Otto Gegner').locator('visible=true').first()).toBeVisible();

  // Clicking 1. HD row in guest view must NOT open the score entry drawer
  await page.getByText('1. HD').locator('visible=true').first().click();
  await expect(page.getByRole('dialog', { name: /1\. Herrendoppel/i })).toHaveCount(0);

  // 4. Captain clears the submitted guest lineup and confirms it never resurrects after reload
  await page.goto('#/match/2026-27-bvm-7-m3833');
  await page.getByRole('button', { name: 'Live-Eingabe' }).click();
  await page.getByLabel('Team-PIN').fill('2026');
  await page.getByRole('button', { name: 'Entsperren' }).click();

  await page.getByRole('button', { name: /Gegner-Link \(nur Aufstellung\)/i }).click();
  const clearShareDialog = page.getByRole('dialog', { name: /Gegner-Link für Aufstellung/i });
  await clearShareDialog.getByRole('button', { name: /Gegner-Aufstellung leeren/i }).click();
  await expect(page.getByText(/Gegner-Aufstellung geleert/i)).toBeVisible();
  await clearShareDialog.getByRole('button', { name: 'Dialog schließen' }).click();

  await page.reload();
  await expect(page.getByText('Otto Gegner')).toHaveCount(0);
  await expect(page.getByText('Karl Gegner')).toHaveCount(0);

  // 5. Captain revokes the opponent link -> old guest link becomes inactive
  await page.getByRole('button', { name: /Gegner-Link \(nur Aufstellung\)/i }).click();
  await page.getByRole('button', { name: /Gegner-Link sperren/i }).click();
  await expect(page.getByText(/Gegner-Link gesperrt/i)).toBeVisible();

  await page.getByRole('button', { name: 'Sperren' }).first().click();
  await page.goto(guestHash);
  await expect(page.getByText('Dieser Gegner-Link ist nicht mehr aktiv')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Aufstellung absenden' })).toHaveCount(0);
});

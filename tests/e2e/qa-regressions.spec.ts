import { expect, test } from './fixtures';

test('QA regressions: youth sub isolation, invalid score block, season reset, guest reload persistence, and dialog focus trap', async ({
  page,
}, testInfo) => {
  const isMobile = testInfo.project.name.includes('mobile');

  // 1. Dialog focus trap & Escape on CaptainPinModal (MED-03)
  await page.goto('#/teams');
  if (isMobile) {
    await page
      .getByRole('navigation', { name: 'Mobile Navigation' })
      .getByRole('button', { name: 'Kapitän' })
      .click();
  } else {
    await page.getByRole('button', { name: 'Kapitän', exact: true }).click();
  }
  const pinDialog = page.getByRole('dialog');
  await expect(pinDialog).toBeVisible();
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Tab');
    const inside = await page.evaluate(() => {
      const dlg = document.querySelector('[role="dialog"]');
      return Boolean(dlg && dlg.contains(document.activeElement));
    });
    expect(inside).toBe(true);
  }
  await page.getByLabel('Team-PIN').fill('2026');
  await page.getByRole('button', { name: 'Entsperren' }).click();
  await expect(page.getByText(/Kapitän-Modus aktiv/i)).toBeVisible();

  // 2. Youth Mini team (bvm-m1) CourtScorerDrawer must NOT offer adult Senioren (BVM 5–7) substitutes (HIGH-02)
  await page.goto('#/match/2026-27-bvm-m1-m7517');
  await expect(page.getByText('Spielbericht · 6 Disziplinen')).toBeVisible();
  const editBtn = isMobile
    ? page.getByRole('button', { name: /1\. D/i }).first()
    : page.getByRole('button', { name: /bearbeiten/i }).first();
  await editBtn.click();
  const scorer = page.getByRole('dialog');
  await expect(scorer).toBeVisible();
  await scorer.getByRole('button', { name: /Aufstellung/i }).click();
  const subsToggle = scorer.getByRole('button', { name: /Ersatz/i });
  if ((await subsToggle.count()) > 0) {
    await subsToggle.first().click();
    await expect(scorer).not.toContainText('BVM 5');
    await expect(scorer).not.toContainText('BVM 6');
    await expect(scorer).not.toContainText('BVM 7');
  }

  // 3. Entering invalid 30:20 in Direkteingabe must NOT persist to localStorage (HIGH-03)
  await scorer.getByRole('button', { name: /Direkteingabe/i }).click();
  await scorer.getByLabel('Satz 1 Heim').fill('30');
  await scorer.getByLabel('Satz 1 Gast').fill('20');
  await expect(scorer.getByText(/30 Punkte|unzulässig|Vorsprung/i).first()).toBeVisible();
  await scorer.getByRole('button', { name: 'Schließen' }).click();

  const stored = await page.evaluate(() => {
    const raw = localStorage.getItem('bvm_liga_overrides_2026-27');
    return raw ?? '';
  });
  expect(stored).not.toContain('"home":30,"away":20');

  // 4. Archived `?season=2025-26` -> active URL without `?season=` resets season cleanly (HIGH-04)
  await page.goto('#/spielplan?season=2025-26');
  await expect(
    page.getByText(/Archiv · Saison 2025\/26/i),
  ).toBeVisible();
  await page.goto('#/match/2026-27-bvm-7-m3802');
  await expect(page.getByText('Begegnung nicht gefunden')).toHaveCount(0);
  await expect(page.getByText('Spielbericht · 8 Disziplinen')).toBeVisible();

  // 5. Opponent guest lineup form hydrates & persists across reload (MED-01)
  await page.goto('#/match/2026-27-bvm-7-m3800');
  await page.getByRole('button', { name: /Gegner-Link/i }).click();
  const shareDialog = page.getByRole('dialog');
  await expect(shareDialog).toBeVisible();
  const guestUrl = await shareDialog.locator('input[readonly]').inputValue();
  const hashIdx = guestUrl.indexOf('#/');
  const guestHash = guestUrl.slice(hashIdx);
  await shareDialog.getByRole('button', { name: 'Dialog schließen' }).click();

  await page.goto(guestHash);
  await expect(page.getByText(/Gegner-Aufstellung/i)).toBeVisible();
  await page.getByLabel('1. HD Gegner Spieler 1').fill('Guest Persisted');
  await page.getByRole('button', { name: /Aufstellung absenden/i }).click();
  await expect(page.getByText(/Vielen Dank! Ihre Aufstellung/i)).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('1. HD Gegner Spieler 1')).toHaveValue(
    'Guest Persisted',
  );
});

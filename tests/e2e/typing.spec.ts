import { expect, test } from './fixtures';
import { createGuestLink, openMatchAsCaptain, openScorer, shownText } from './helpers';

// `fill()` sets a whole text at once. Only real key presses show that a field keeps the focus.

test('scorer: a full name and a two-digit score can be typed', async ({ page }) => {
  await openMatchAsCaptain(page, '2026-27-bvm-7-m3833');
  const scorer = await openScorer(page, '1. HD');

  await scorer.getByRole('button', { name: 'Aufstellung' }).click();
  await scorer.getByLabel('Heim Spieler 1').click();
  await page.keyboard.type('Lukas Weber');
  await page.keyboard.press('Tab');
  await page.keyboard.type('Jörg Müller-Lüdenscheidt');
  await scorer.getByLabel('Gast Spieler 1').click();
  await page.keyboard.type('Max Mustermann');
  await expect(scorer.getByLabel('Heim Spieler 1')).toHaveValue('Lukas Weber');
  await expect(scorer.getByLabel('Heim Spieler 2')).toHaveValue('Jörg Müller-Lüdenscheidt');
  await expect(scorer.getByLabel('Gast Spieler 1')).toHaveValue('Max Mustermann');

  await scorer.getByRole('button', { name: 'Direkteingabe' }).click();
  for (const [field, points] of [
    ['Satz 1 Heim', '21'],
    ['Satz 1 Gast', '18'],
    ['Satz 2 Heim', '30'],
    ['Satz 2 Gast', '29'],
  ] as const) {
    await scorer.getByLabel(field).click();
    await page.keyboard.press('End');
    await page.keyboard.type(points);
  }
  await expect(scorer.getByText('Auto-Save aktiv')).toBeVisible();
  await scorer.getByRole('button', { name: 'Fertig' }).click();

  await page.reload();
  await expect(shownText(page, 'Lukas Weber / Jörg Müller-Lüdenscheidt')).toBeVisible();
  await expect(shownText(page, 'Max Mustermann')).toBeVisible();
  await expect(page.getByLabel('21:18').filter({ visible: true })).toBeVisible();
  await expect(page.getByLabel('30:29').filter({ visible: true })).toBeVisible();
});

test('lineup wizard: names can be typed, also when the opponent sends names meanwhile', async ({
  page,
  context,
}) => {
  await openMatchAsCaptain(page, '2026-27-bvm-7-m3833');
  const opponent = await context.newPage();
  await opponent.goto(await createGuestLink(page));
  await opponent.getByLabel('2. HD Gegner Spieler 1').fill('Otto Gegner');

  await page.getByRole('button', { name: /Aufstellung \(alle 8 Spiele\)/ }).click();
  const wizard = page.getByRole('dialog', { name: /Aufstellung \(alle 8 Spiele\)/ });
  await wizard.getByLabel('Anderen BVM-Spielernamen eingeben').click();
  await page.keyboard.type('Lukas ');
  // The names of the opponent change the page behind the wizard
  await opponent.getByRole('button', { name: 'Aufstellung absenden' }).click();
  await expect(page.getByText('✓ Gesendet')).toBeVisible();
  await page.keyboard.type('Weber');
  await page.keyboard.press('Enter');
  await expect(wizard.getByText('Lukas Weber', { exact: true })).toBeVisible();

  await wizard.getByLabel('Gegner Spieler 1').click();
  await page.keyboard.type('Max Mustermann');
  await page.keyboard.press('Tab');
  await page.keyboard.type('Erika Musterfrau');
  await expect(wizard.getByLabel('Gegner Spieler 1')).toHaveValue('Max Mustermann');
  await expect(wizard.getByLabel('Gegner Spieler 2')).toHaveValue('Erika Musterfrau');

  await wizard.getByRole('button', { name: 'Aufstellung speichern' }).click();
  await expect(wizard).toBeHidden();
  await page.reload();
  await expect(shownText(page, 'Lukas Weber')).toBeVisible();
  await expect(shownText(page, 'Max Mustermann / Erika Musterfrau')).toBeVisible();
  await expect(shownText(page, 'Otto Gegner')).toBeVisible();
});

test('scorer: a correction of set 1 keeps set 3', async ({ page }) => {
  await openMatchAsCaptain(page, '2026-27-bvm-7-m3833');
  const scorer = await openScorer(page, '1. HE');
  await scorer.getByRole('button', { name: 'Direkteingabe' }).click();
  await scorer.getByLabel('Satz 1 Heim').fill('21');
  await scorer.getByLabel('Satz 1 Gast').fill('18');
  await scorer.getByLabel('Satz 2 Heim').fill('19');
  await scorer.getByLabel('Satz 2 Gast').fill('21');
  await scorer.getByLabel('Satz 3 Heim').fill('21');
  await scorer.getByLabel('Satz 3 Gast').fill('17');

  // 21:18 was wrong, set 1 ended 22:20. While somebody types, set 1 has no winner for a moment
  await scorer.getByLabel('Satz 1 Heim').click();
  await page.keyboard.press('End');
  await page.keyboard.press('Backspace');
  await page.keyboard.type('2');
  await scorer.getByLabel('Satz 1 Gast').click();
  await page.keyboard.press('End');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Backspace');
  await page.keyboard.type('20');

  await expect(scorer.getByLabel('Satz 3 Heim')).toHaveValue('21');
  await expect(scorer.getByLabel('Satz 3 Gast')).toHaveValue('17');
  await scorer.getByRole('button', { name: 'Fertig' }).click();
  await page.reload();
  for (const set of ['22:20', '19:21', '21:17']) {
    await expect(page.getByLabel(set).filter({ visible: true })).toBeVisible();
  }
});

import { expect, test } from './fixtures';
import {
  expectNoHorizontalScroll,
  openMatchAsCaptain,
  openScorer,
  shownText,
} from './helpers';

test('the captain chooses players of both teams from their lists', async ({ page }) => {
  await openMatchAsCaptain(page, '2026-27-bvm-7-m3833');
  await page.getByRole('button', { name: /Aufstellung \(alle 8 Spiele\)/ }).click();
  const wizard = page.getByRole('dialog', { name: /Aufstellung \(alle 8 Spiele\)/ });
  const opponentTitle = wizard.getByRole('heading', { name: 'Gegner · Tbd. Osterfeld 2' });
  await expect(opponentTitle).not.toBeInViewport();
  await wizard.getByRole('button', { name: 'Zum Gegner' }).click();
  await expect(opponentTitle).toBeInViewport();

  await wizard.getByRole('button', { name: '2-11 Maximilian von Hohenberg-Lüdenscheidt' }).click();
  await wizard.getByRole('button', { name: 'M1-1 Levin Hartwig' }).click();
  await expect(wizard.getByLabel('Gegner Spieler 2')).toHaveValue('Levin Hartwig');
  await expectNoHorizontalScroll(page);
  await wizard.getByRole('button', { name: 'Aufstellung speichern' }).click();
  await expect(wizard).toBeHidden();

  const scorer = await openScorer(page, 'GD');
  await scorer.getByRole('button', { name: 'Aufstellung' }).click();
  await expect(scorer.getByText('Meldeliste Tbd. Osterfeld 2')).toBeVisible();
  await scorer.getByRole('button', { name: '2-9 Thomas Braun' }).click();
  await scorer.getByRole('button', { name: '3-6 Tanja Ebert' }).click();
  await expect(scorer.getByLabel('Gast Spieler 2')).toHaveValue('Tanja Ebert');
  await expectNoHorizontalScroll(page);
  await scorer.getByRole('button', { name: 'Fertig' }).click();

  await page.reload();
  await expect(
    shownText(page, 'Maximilian von Hohenberg-Lüdenscheidt / Levin Hartwig'),
  ).toBeVisible();
  await expect(shownText(page, 'Thomas Braun / Tanja Ebert')).toBeVisible();
});

test('own players from another team are in the list for the lineup', async ({ page }) => {
  await openMatchAsCaptain(page, '2026-27-bvm-3-m216');
  await page.getByRole('button', { name: /Aufstellung \(alle 8 Spiele\)/ }).click();
  const wizard = page.getByRole('dialog', { name: /Aufstellung \(alle 8 Spiele\)/ });
  await expect(wizard.getByText('Spieler aus anderen Mannschaften')).toBeVisible();
  await wizard.getByRole('button', { name: /^Timo R\. 4-18/ }).click();
  await wizard.getByRole('button', { name: 'Aufstellung speichern' }).click();
  await expect(wizard).toBeHidden();
  await page.reload();
  await expect(shownText(page, 'Timo R.')).toBeVisible();
});

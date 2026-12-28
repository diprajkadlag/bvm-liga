import { expect, type Locator, type Page } from '@playwright/test';

/**
 * The page must not scroll sideways, and no visible part may stick out of the screen. The second
 * check also covers dialogs and bars: they do not change the width of the page. A dialog or list
 * that scrolls down must not scroll sideways either.
 */
export async function expectNoHorizontalScroll(page: Page): Promise<void> {
  // A drawer can still slide in, so give it time to stop
  await expect(async () => {
    const { pageWidth, screenWidth, tooWide } = await page.evaluate(() => {
      const root = document.documentElement;
      const isInsideOwnScrollArea = (el: Element): boolean => {
        for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
          if (getComputedStyle(p).overflowX !== 'visible') return true;
        }
        return false;
      };
      return {
        pageWidth: root.scrollWidth,
        screenWidth: root.clientWidth,
        tooWide: Array.from(document.body.querySelectorAll('*'))
          .filter((el) => {
            const box = el.getBoundingClientRect();
            if (box.width === 0 || box.height === 0) return false;
            const scrollsDown = el.classList.contains('overflow-y-auto');
            if (scrollsDown && el.scrollWidth > el.clientWidth + 1) return true;
            if (box.left >= -1 && box.right <= root.clientWidth + 1) return false;
            return !isInsideOwnScrollArea(el);
          })
          .slice(0, 5)
          .map((el) => el.outerHTML.slice(0, 160)),
      };
    });
    const where = `${page.url().split('#')[1]} on a ${screenWidth} px wide screen`;
    expect(tooWide, `Parts outside: ${where}`).toEqual([]);
    expect(pageWidth, `Page width: ${where}`).toBeLessThanOrEqual(screenWidth);
  }).toPass({ timeout: 4_000 });
}

/** Some texts are in the page twice: once for phones and once for wide screens. */
export function shownText(scope: Page | Locator, text: string | RegExp): Locator {
  return scope.getByText(text).filter({ visible: true }).first();
}

async function enterPin(page: Page): Promise<void> {
  await page.getByLabel('Team-PIN').fill('2026');
  await page.getByRole('button', { name: 'Entsperren' }).click();
}

/** Opens a match and unlocks the entry of results. */
export async function openMatchAsCaptain(page: Page, tieId: string): Promise<void> {
  await page.goto(`#/match/${tieId}`);
  await page.getByRole('button', { name: 'Live-Eingabe' }).click();
  await enterPin(page);
  await expect(page.getByText('Kapitän-Steuerung')).toBeVisible();
}

/** Unlocks the captain mode with the button in the navigation. */
export async function unlockCaptainInNavigation(page: Page): Promise<void> {
  await page
    .getByRole('button', { name: 'Kapitän', exact: true })
    .filter({ visible: true })
    .click();
  await enterPin(page);
  await expect(page.getByText(/Kapitän-Modus aktiv/)).toBeVisible();
}

/** Creates the link with which the opponent enters names. Returns the part from "#/" on. */
export async function createGuestLink(page: Page): Promise<string> {
  await page.getByRole('button', { name: /Gegner-Link/ }).click();
  const dialog = page.getByRole('dialog', { name: /Gegner-Link/ });
  const url = await dialog.locator('input[readonly]').inputValue();
  await dialog.getByRole('button', { name: 'Dialog schließen' }).click();
  return url.slice(url.indexOf('#/'));
}

/** Opens the entry of one game, e.g. "1. HD". Phones show cards, wide screens a table. */
export async function openScorer(page: Page, game: string): Promise<Locator> {
  await page
    .getByRole('main')
    .getByText(game, { exact: true })
    .filter({ visible: true })
    .first()
    .click();
  // The PIN dialog can still be on its way out
  const scorer = page.getByRole('dialog').filter({ hasText: 'Direkteingabe' });
  await expect(scorer).toBeVisible();
  return scorer;
}

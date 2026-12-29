import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import type { Page } from '@playwright/test';
import { expect, test as base } from './fixtures';
import { openMatchAsCaptain } from './helpers';

const DIST = process.env.E2E_DIST_DIR ?? 'dist';
const FROZEN_DATA = path.join(import.meta.dirname, 'data');

const CONTENT_TYPES: Record<string, string> = {
  '.css': 'text/css',
  '.html': 'text/html; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
  '.webp': 'image/webp',
};

/** Home match of BVM 7 that is still to come */
const NEXT_MATCH = '2026-27-bvm-7-m3833';
const OLD_OPPONENT = 'Tbd. Osterfeld 2';
const NEW_OPPONENT = 'Tbd. Osterfeld 9';

const PAGES: [address: string, text: string][] = [
  ['#/teams', '1. BV Mülheim 7'],
  ['#/live', 'Nächstes Spiel im Blick'],
  ['#/spielplan?view=karten', 'September 2026'],
  ['#/match/2026-27-bvm-7-m3819', 'Spielbericht · 8 Disziplinen'],
  ['#/impressum', 'Impressum'],
  ['#/datenschutz', 'Datenschutzerklärung'],
];

/**
 * A web server for one test. The server of the other tests cannot be slow, change its data or
 * release a new version.
 */
async function startSite() {
  const builtFiles = readdirSync(path.join(DIST, 'assets'));
  /** The next release: all built files have new names, like after a change in the code. */
  const toNewVersion = (text: string) =>
    builtFiles
      .reduce((all, name) => all.replaceAll(name, `new-${name}`), text)
      .replace("BUILD_ID = '", "BUILD_ID = 'new-");

  const site = {
    baseURL: '',
    requests: [] as string[],
    /** Each answer waits for this promise. */
    gate: Promise.resolve(),
    isNewVersion: false,
    movedTo: '',
    newOpponent: '',
  };

  const read = (name: string): string | Buffer | null => {
    if (site.isNewVersion && name.startsWith('assets/') && !name.includes('new-')) {
      return null; // The release deleted the old files
    }
    const frozenFile = path.join(FROZEN_DATA, name.replace('data/', ''));
    const file =
      name.startsWith('data/') && existsSync(frozenFile)
        ? frozenFile
        : path.join(DIST, name.replace('assets/new-', 'assets/'));
    if (!existsSync(file)) return null;
    const content = readFileSync(file);
    if (name === 'data/2026-27/ties.json' && site.newOpponent) {
      const ties = JSON.parse(content.toString()) as { id: string }[];
      const change = { opponentName: site.newOpponent, awayTeamName: site.newOpponent };
      return JSON.stringify(
        ties.map((tie) => (tie.id === NEXT_MATCH ? { ...tie, ...change } : tie)),
      );
    }
    return site.isNewVersion && /\.(?:html|js)$/.test(name)
      ? toNewVersion(content.toString())
      : content;
  };

  const server = createServer((request, response) => {
    const { pathname } = new URL(request.url!, 'http://localhost');
    const name = pathname.replace(/^\/[^/]*\//, '') || 'index.html';
    site.requests.push(name);
    void site.gate.then(() => {
      if (site.movedTo && !pathname.startsWith(site.movedTo)) {
        response.writeHead(301, { Location: site.movedTo }).end();
        return;
      }
      const content = read(name);
      response
        .writeHead(content === null ? 404 : 200, {
          'Content-Type': CONTENT_TYPES[path.extname(name)] ?? 'text/plain',
          'Cache-Control': 'max-age=600',
        })
        .end(content);
    });
  });
  await new Promise<void>((resolve) => {
    server.listen(0, 'localhost', resolve);
  });
  site.baseURL = `http://localhost:${(server.address() as AddressInfo).port}/bvm-liga/`;

  return Object.assign(site, {
    /** From now on nobody gets an answer until the test calls the returned function. */
    stopAnswers() {
      let answer = () => {};
      site.gate = new Promise((resolve) => {
        answer = resolve;
      });
      return answer;
    },
    close() {
      server.close();
      server.closeAllConnections();
    },
  });
}

const test = base.extend<{ site: Awaited<ReturnType<typeof startSite>> }>({
  // eslint-disable-next-line no-empty-pattern -- Playwright asks for the braces
  site: async ({}, provide) => {
    const site = await startSite();
    await provide(site);
    site.close();
  },
  baseURL: ({ site }, provide) => provide(site.baseURL),
});

// The web server above has the frozen data, too
test.use({ serviceWorkers: 'allow', frozenData: false });

/** Waits until the app is stored on the device. */
async function openFirstTime(page: Page, address: string): Promise<void> {
  await page.goto(address);
  await expect
    .poll(
      () => page.evaluate(() => navigator.serviceWorker.controller?.state),
      { message: 'The service worker is active', timeout: 15_000 },
    )
    .toBe('activated');
}

/** The person was in another app and comes back. */
async function comeBack(page: Page, minutesLater = 0): Promise<void> {
  await page.evaluate((ms) => {
    globalThis.Date = new Proxy(Date, {
      get: (target, key) =>
        key === 'now' ? () => target.now() + ms : Reflect.get(target, key),
    });
    document.dispatchEvent(new Event('visibilitychange'));
  }, minutesLater * 60_000);
}

async function expectText(page: Page, text: string, address?: string): Promise<void> {
  await expect(
    page.getByRole('main').getByText(text).filter({ visible: true }).first(),
    address,
  ).toBeVisible();
}

async function expectAllPages(page: Page): Promise<void> {
  for (const [address, text] of PAGES) {
    await page.goto(address);
    await page.reload();
    await expectText(page, text, address);
  }
}

/** Loads also the pictures further down and lists all that the browser can show. */
async function getPictures(page: Page): Promise<string[]> {
  return page.evaluate(async () => {
    for (const picture of document.images) {
      picture.loading = 'eager';
      await picture.decode().catch(() => undefined);
    }
    const shown = Array.from(document.images).filter((p) => p.naturalWidth > 0);
    return [...new Set(shown.map((p) => p.src))].sort();
  });
}

test('after the first visit each page opens without internet', async ({
  page,
  context,
  site,
}) => {
  await openFirstTime(page, '#/teams');
  await context.setOffline(true);
  site.requests.length = 0;
  await expectAllPages(page);

  await page.goto('#/spielplan?view=karten');
  await expectText(page, 'September 2026');
  const offlinePictures = await getPictures(page);

  // Captains need the report in halls without reception
  await page.goto('#/match/2026-27-bvm-7-m3819');
  const [report] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Spielbericht als PDF' }).click(),
  ]);
  expect(report.suggestedFilename()).toMatch(/^Spielbericht_2026-09-12_.*\.pdf$/);

  // The app often asks for data in another way than the worker stored it
  const answers = await page.evaluate(() =>
    Promise.all(
      (['default', 'no-cache', 'no-store', 'reload'] as const).map((cache) =>
        fetch('data/2026-27/ties.json?t=1', { cache }).then((r) => r.status),
      ),
    ),
  );
  expect(answers).toEqual([200, 200, 200, 200]);
  expect(site.requests, 'Nothing came from the web server').toEqual([]);

  // Captains also choose the players of both teams there
  await openMatchAsCaptain(page, NEXT_MATCH);
  await page.getByRole('button', { name: /Aufstellung \(alle 8 Spiele\)/ }).click();
  const wizard = page.getByRole('dialog', { name: /Aufstellung \(alle 8 Spiele\)/ });
  await expect(wizard.getByRole('button', { name: '2-8 Stefan Becker' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(wizard).toBeHidden();

  await context.setOffline(false);
  await page.goto('#/spielplan?view=karten');
  await page.reload();
  await expectText(page, 'September 2026');
  const onlinePictures = await getPictures(page);
  expect(onlinePictures.filter((src) => src.includes('/logos/')).length).toBeGreaterThan(10);
  expect(offlinePictures, 'The same club logos as with internet').toEqual(onlinePictures);
});

test('new results come by themselves when the phone is online again', async ({
  page,
  context,
  site,
}) => {
  await openFirstTime(page, '#/spielplan?view=liste');
  await context.setOffline(true);
  await page.reload();
  await expectText(page, OLD_OPPONENT);
  site.newOpponent = NEW_OPPONENT;

  await page.locator('a[data-tie-state]').nth(12).evaluate((row) => {
    row.setAttribute('data-test-mark', '');
    row.scrollIntoView({ block: 'center', behavior: 'instant' });
  });
  const row = page.locator('[data-test-mark]');
  const place = await row.boundingBox();
  await context.setOffline(false);
  await expectText(page, NEW_OPPONENT);
  expect(await row.boundingBox(), 'The line stays where the person reads it').toEqual(place);
});

test('a slow network does not keep the person waiting', async ({ page, site }) => {
  await openFirstTime(page, '#/spielplan?view=liste');
  site.newOpponent = NEW_OPPONENT;
  const answer = site.stopAnswers();

  // 4 seconds for the page. The data files after it must not wait again.
  await page.reload({ waitUntil: 'commit' });
  await expectText(page, OLD_OPPONENT);

  answer();
  // For 10 seconds after a slow start the app still prefers its stored files
  await expect(async () => {
    await comeBack(page);
    const main = page.getByRole('main');
    await expect(
      main.getByText(NEW_OPPONENT).filter({ visible: true }).first(),
    ).toBeVisible({ timeout: 1_500 });
  }).toPass({ timeout: 15_000 });
});

test('new data does not touch an open dialog', async ({ page, site }) => {
  await openMatchAsCaptain(page, NEXT_MATCH);
  await page.getByRole('button', { name: /Aufstellung \(alle 8 Spiele\)/ }).click();
  const dialog = page.getByRole('dialog', { name: /Aufstellung \(alle 8 Spiele\)/ });
  await expect(dialog).toContainText(`Gegner · ${OLD_OPPONENT}`);
  const name = dialog.getByLabel('Anderen BVM-Spielernamen eingeben');
  await name.fill('Anna Muster');

  site.newOpponent = NEW_OPPONENT;
  await comeBack(page, 11);
  await expect(dialog).toContainText(`Gegner · ${NEW_OPPONENT}`);
  await expect(name).toHaveValue('Anna Muster');
  await expect(name).toBeFocused();
});

test('a new version of the app replaces the old one', async ({ page, context, site }) => {
  await openFirstTime(page, '#/teams');
  await page.evaluate(async () => {
    for (const name of ['bvm-liga-shell-v24', 'bvm-liga-data-v7', 'another-app']) {
      await caches.open(name);
    }
  });

  site.isNewVersion = true;
  await comeBack(page);
  const message = page.getByRole('status').filter({ hasText: 'Neue Version verfügbar' });
  await expect(message).toBeVisible({ timeout: 15_000 });

  // The web server no longer has the files of this page
  await page.goto('#/impressum');
  await expectText(page, 'Impressum');
  const newScript = page.locator('script[src*="assets/new-"]');
  await expect(newScript).toHaveCount(0);
  const stores = await page.evaluate(() => caches.keys());
  expect(stores).toContain('another-app');
  expect(stores.filter((name) => /-(?:shell|data)-v\d+$/.test(name))).toEqual([
    'bvm-liga-/bvm-liga/-data-v8',
  ]);

  await message.getByRole('button', { name: 'Jetzt laden' }).click();
  await expect(newScript).toHaveCount(1);
  await expectText(page, 'Impressum');
  await expect(message).toHaveCount(0);

  await context.setOffline(true);
  await expectAllPages(page);
  await expect(newScript).toHaveCount(1);
});

test('an installed app follows when the website moves', async ({ page, site }) => {
  await openFirstTime(page, '#/teams');
  site.movedTo = '/new-address/';
  await page.goto('about:blank');
  await page.goto('#/teams');
  await expect(page).toHaveURL(/\/new-address\/#\/teams$/);
  await expectText(page, '1. BV Mülheim 7');
});

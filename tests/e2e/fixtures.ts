import { existsSync } from 'node:fs';
import path from 'node:path';
import { expect, test as base, type BrowserContext } from '@playwright/test';

const DATA_DIR = path.join(import.meta.dirname, 'data');
const FROZEN_FILE = /\/data\/((?:2026-27\/\w+|seasons|club-config)\.json)/;

interface WorldOptions {
  /** Date and time when a test starts. The time runs on from there. `null`: the real time. */
  now: string | null;
  /** `false`: use the data files of the build instead of the frozen copy. */
  frozenData: boolean;
}

/**
 * Moves only `Date`. The clock of Playwright (`page.clock`) also replaces the time of the
 * animations, and after a reload each dialog then appears seconds too late. A test that has to
 * jump in time can still use `page.clock`: it wins over this function.
 */
function moveDate(offsetMs: number): void {
  const RealDate = Date;
  globalThis.Date = new Proxy(RealDate, {
    construct: (target, args, newTarget) =>
      Reflect.construct(
        target,
        args.length > 0 ? args : [target.now() + offsetMs],
        newTarget,
      ),
    apply: (target) => new target(target.now() + offsetMs).toString(),
    get: (target, key) =>
      key === 'now' ? () => target.now() + offsetMs : Reflect.get(target, key),
  });
}

/** Routes the whole context, because `page.route` does not see requests of a service worker. */
async function serveFrozenData(context: BrowserContext): Promise<void> {
  // A routed answer also reaches a page without internet, so the route has to know about it
  let offline = false;
  const setOffline = context.setOffline.bind(context);
  context.setOffline = async (value) => {
    offline = value;
    await setOffline(value);
  };

  await context.route(FROZEN_FILE, (route) => {
    if (offline) return route.abort('internetdisconnected');
    const file = path.join(DATA_DIR, FROZEN_FILE.exec(route.request().url())![1]!);
    // Without a copy the test fails with "404", and does not use the real data unnoticed
    return existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
}

/**
 * Each test sees the league as of 2026-12-28, 12:00 in Berlin. So a new day or new results never
 * break a test. Last names in the frozen copy are short ("Peter M.").
 *
 * Service workers are off (see `playwright.config.ts`). A test that needs one:
 * `test.use({ serviceWorkers: 'allow' })`.
 */
export const test = base.extend<WorldOptions & { _zeroErrorGuard: void }>({
  now: ['2026-12-28T12:00:00+01:00', { option: true }],
  frozenData: [true, { option: true }],

  context: async ({ context, now, frozenData }, provide) => {
    if (now) {
      await context.addInitScript(moveDate, Date.parse(now) - Date.now());
    }
    if (frozenData) await serveFrozenData(context);
    await provide(context);
  },

  page: async ({ page }, provide) => {
    // A dialog takes its entry out of the history when it closes. A reload in the same moment
    // stops with an error, and no visitor is that fast.
    const reload = page.reload.bind(page);
    page.reload = async (options) => {
      await page
        .waitForFunction(() => !window.history.state?.openDialogs, null, { timeout: 1_000 })
        .catch(() => {}); // the dialog is still open, and the test wants it so
      return reload(options);
    };
    await provide(page);
  },

  _zeroErrorGuard: [
    async ({ context, baseURL }, provide) => {
      const appOrigin = new URL(baseURL!).origin;
      const pageErrors: string[] = [];
      const consoleErrors: string[] = [];
      const missingFiles: string[] = [];
      const foreignRequests: string[] = [];

      // No test may reach the live database or another website
      await context.route(
        (url) => url.protocol.startsWith('http') && url.origin !== appOrigin,
        (route) => {
          foreignRequests.push(route.request().url());
          return route.abort();
        },
      );

      context.on('weberror', (webError) => {
        pageErrors.push(webError.error().message);
      });
      context.on('console', (msg) => {
        // Requests that a test blocks on purpose, or that fail because it is offline
        const isBlockedRequest = /ERR_(?:FAILED|INTERNET_DISCONNECTED)/.test(
          msg.text(),
        );
        if (msg.type() === 'error' && !isBlockedRequest) {
          consoleErrors.push(msg.text());
        }
      });
      context.on('response', (response) => {
        const url = new URL(response.url());
        // The test server answers with the start page when it does not have a file
        const isStartPage =
          /\.(?!html$)\w+$/.test(url.pathname) &&
          Boolean(response.headers()['content-type']?.startsWith('text/html'));
        if (url.origin === appOrigin && (response.status() >= 400 || isStartPage)) {
          missingFiles.push(url.pathname);
        }
      });

      await provide();

      expect(pageErrors, 'Uncaught errors in the page').toEqual([]);
      expect(consoleErrors, 'Errors in the browser console').toEqual([]);
      expect(missingFiles, 'Missing files (data files: see tests/e2e/data)').toEqual([]);
      expect(foreignRequests, 'Requests to other servers').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

import { expect, test as base } from '@playwright/test';

export const test = base.extend<{ _zeroErrorGuard: void }>({
  _zeroErrorGuard: [
    async ({ page }, use) => {
      const consoleErrors: string[] = [];
      const pageErrors: string[] = [];
      const networkFailures: string[] = [];

      // Never allow E2E runs to touch production Firestore
      await page.route('https://firestore.googleapis.com/**', (route) =>
        route.abort(),
      );
      await page.route('https://*.googleapis.com/**', (route) => {
        const url = route.request().url();
        if (url.includes('firestore') || url.includes('firebase')) {
          return route.abort();
        }
        return route.continue();
      });

      page.on('console', (msg) => {
        if (msg.type() === 'error') {
          const loc = msg.location()?.url || '';
          const text = msg.text();
          // Ignore intentional aborts to external Firestore or offline simulation errors
          if (
            loc.includes('googleapis.com') ||
            text.includes('ERR_FAILED') ||
            text.includes('ERR_INTERNET_DISCONNECTED')
          ) {
            return;
          }
          consoleErrors.push(text);
        }
      });

      page.on('pageerror', (err) => {
        pageErrors.push(err.message);
      });

      page.on('response', (resp) => {
        if (
          resp.url().startsWith('http://localhost:4173') &&
          resp.status() >= 400
        ) {
          networkFailures.push(`${resp.status()} ${resp.url()}`);
        }
      });

      await use();

      expect(pageErrors, `Uncaught page errors: ${pageErrors.join('; ')}`).toEqual([]);
      expect(
        consoleErrors,
        `Console errors: ${consoleErrors.join('; ')}`,
      ).toEqual([]);
      expect(
        networkFailures,
        `Same-origin HTTP >=400 failures: ${networkFailures.join('; ')}`,
      ).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

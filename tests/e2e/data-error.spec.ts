import { expect, test } from './fixtures';

const TIES = '**/data/2026-27/ties.json';

for (const { name, address, content } of [
  { name: 'Teams', address: '#/teams', content: 'Mannschaften' },
  { name: 'Live', address: '#/live', content: 'Nächstes Spiel im Blick' },
  { name: 'Spielplan', address: '#/spielplan', content: 'Spielplan' },
  { name: 'Match', address: '#/match/2026-27-bvm-7-m3802', content: 'Tbd. Osterfeld 2' },
]) {
  test(`${name}: a failed download shows a message, and the button loads the data again`, async ({
    page,
  }) => {
    let requests = 0;
    await page.route(TIES, (route) => {
      requests += 1;
      return route.abort();
    });
    await page.goto(address);

    const loaded = page.getByRole('main').getByText(content, { exact: true });
    const message = page.getByRole('alert');
    const retry = message.getByRole('button', { name: 'Erneut versuchen' });
    await expect(message).toContainText('Spieldaten konnten nicht geladen werden');
    await expect(loaded).toHaveCount(0);

    // Still no answer: the message has to come back
    const before = requests;
    await retry.click();
    await expect.poll(() => requests, 'The button asks for the data').toBeGreaterThan(before);
    await expect(retry).toBeVisible();

    await page.unroute(TIES);
    await retry.click();
    await expect(loaded.first()).toBeVisible();
    await expect(message).toHaveCount(0);
  });
}

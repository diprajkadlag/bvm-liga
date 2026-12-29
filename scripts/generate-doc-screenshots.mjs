import fs from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const REPO_DIR = process.cwd();
const OUT_DIR = path.join(REPO_DIR, 'public', 'docs');
const PORT = 4181;
const BASE_URL = `http://localhost:${PORT}/bvm-liga/`;
const VIEWPORT = { width: 390, height: 780 };
const MAX_WIDTH = 640;
const WEBP_QUALITY = 0.88;

function killTree(pid) {
  if (!pid) return;
  if (process.platform === 'win32') {
    try {
      spawn('taskkill', ['/F', '/T', '/PID', String(pid)], {
        stdio: 'ignore',
      });
    } catch {
      // ignore cleanup failures
    }
  } else {
    try {
      process.kill(-pid, 'SIGTERM');
    } catch {
      try {
        process.kill(pid, 'SIGTERM');
      } catch {
        // ignore
      }
    }
  }
}

async function waitForServer(url, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // server starting
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Preview server did not respond at ${url}`);
}

async function waitReady(page) {
  await page.evaluate(async () => {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }
    // The browser loads a crest only when it is near the screen, so do not wait for the others
    const imgs = Array.from(document.querySelectorAll('img')).filter((img) => {
      const box = img.getBoundingClientRect();
      return box.height > 0 && box.bottom > 0 && box.top < window.innerHeight;
    });
    await Promise.all(
      imgs.map((img) => {
        if (img.complete) return Promise.resolve();
        return new Promise((resolve) => {
          img.addEventListener('load', resolve, { once: true });
          img.addEventListener('error', resolve, { once: true });
        });
      }),
    );
  });
  await page.waitForTimeout(250);
}

async function convertPngToWebp(converterPage, pngBuffer, maxWidth, quality) {
  const base64 = pngBuffer.toString('base64');
  const dataUrl = await converterPage.evaluate(
    async ({ b64, targetMaxW, q }) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
      });
      const scale = Math.min(1, targetMaxW / img.naturalWidth);
      const w = Math.round(img.naturalWidth * scale);
      const h = Math.round(img.naturalHeight * scale);
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      return canvas.toDataURL('image/webp', q);
    },
    { b64: base64, targetMaxW: maxWidth, q: quality },
  );
  const commaIdx = dataUrl.indexOf(',');
  return Buffer.from(dataUrl.slice(commaIdx + 1), 'base64');
}

async function resolveBox(locator) {
  const count = await locator.count();
  if (count === 0) return null;
  const box = await locator.first().boundingBox();
  return box;
}

async function resolveUnionBox(locators) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const loc of locators) {
    const b = await resolveBox(loc);
    if (!b) continue;
    minX = Math.min(minX, b.x);
    minY = Math.min(minY, b.y);
    maxX = Math.max(maxX, b.x + b.width);
    maxY = Math.max(maxY, b.y + b.height);
  }
  if (!Number.isFinite(minX)) return null;
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

function clampRect(box, pad, clipTop, clipBottom) {
  const vw = VIEWPORT.width;
  const vh = VIEWPORT.height;
  const minTop = clipTop ?? 4;
  const maxBottom = clipBottom ?? vh - 4;
  const x = Math.max(4, Math.round(box.x - pad));
  const y = Math.max(minTop, Math.round(box.y - pad));
  const right = Math.min(vw - 4, Math.round(box.x + box.width + pad));
  const bottom = Math.min(maxBottom, Math.round(box.y + box.height + pad));
  return {
    x,
    y,
    width: Math.max(12, right - x),
    height: Math.max(12, bottom - y),
  };
}

async function captureAnnotatedShot(
  page,
  converterPage,
  { name, annotations, clip, pad = 4 },
) {
  await waitReady(page);
  const clipTop = clip ? clip.y + 4 : 4;
  // A mark must not lie over the menu at the bottom of the phone
  const menu = await resolveBox(
    page.getByRole('navigation', { name: 'Mobile Navigation' }),
  );
  const clipBottom = clip
    ? clip.y + clip.height - 4
    : (menu?.y ?? VIEWPORT.height) - 4;

  const rects = [];
  for (const anno of annotations) {
    const raw = anno.boxes
      ? await resolveUnionBox(anno.boxes)
      : await resolveBox(anno.locator);
    if (!raw) {
      throw new Error(`[${name}] Missing locator for annotation #${anno.num}`);
    }
    const r = clampRect(raw, anno.pad ?? pad, clipTop, clipBottom);
    rects.push({
      num: anno.num,
      pos: anno.pos ?? 'top-left',
      offsetX: anno.offsetX ?? 0,
      offsetY: anno.offsetY ?? 0,
      ...r,
    });
  }

  await page.evaluate(({ items, maxBottom }) => {
    const existing = document.getElementById('bvm-doc-anno-overlay');
    if (existing) existing.remove();
    const overlay = document.createElement('div');
    overlay.id = 'bvm-doc-anno-overlay';
    overlay.style.cssText =
      'position:fixed;inset:0;z-index:99999;pointer-events:none;font-family:Inter,system-ui,sans-serif;';

    for (const item of items) {
      const box = document.createElement('div');
      box.style.cssText = [
        'position:fixed',
        `left:${item.x}px`,
        `top:${item.y}px`,
        `width:${item.width}px`,
        `height:${item.height}px`,
        'border:2.5px solid #dc2626',
        'border-radius:10px',
        'box-shadow:0 0 0 2px rgba(255,255,255,0.9)',
        'box-sizing:border-box',
      ].join(';');
      overlay.appendChild(box);

      const badgeSize = 24;
      let bx = item.x - 10;
      let by = item.y - 10;
      if (item.pos === 'top-right') {
        bx = item.x + item.width - 14;
        by = item.y - 10;
      } else if (item.pos === 'bottom-left') {
        bx = item.x - 10;
        by = item.y + item.height - 14;
      } else if (item.pos === 'bottom-right') {
        bx = item.x + item.width - 14;
        by = item.y + item.height - 14;
      } else if (item.pos === 'left-center') {
        bx = item.x - 12;
        by = item.y + item.height / 2 - badgeSize / 2;
      } else if (item.pos === 'right-center') {
        bx = item.x + item.width - 12;
        by = item.y + item.height / 2 - badgeSize / 2;
      }
      bx = Math.max(4, Math.min(window.innerWidth - badgeSize - 4, bx + item.offsetX));
      by = Math.max(4, Math.min(maxBottom - badgeSize, by + item.offsetY));

      const badge = document.createElement('div');
      badge.textContent = String(item.num);
      badge.style.cssText = [
        'position:fixed',
        `left:${Math.round(bx)}px`,
        `top:${Math.round(by)}px`,
        `width:${badgeSize}px`,
        `height:${badgeSize}px`,
        'border-radius:9999px',
        'background:#930404',
        'color:#ffffff',
        'font-size:13px',
        'font-weight:900',
        'line-height:1',
        'display:flex',
        'align-items:center',
        'justify-content:center',
        'border:2px solid #ffffff',
        'box-shadow:0 2px 6px rgba(15,23,42,0.35)',
        'box-sizing:border-box',
      ].join(';');
      overlay.appendChild(badge);
    }
    document.body.appendChild(overlay);
  }, { items: rects, maxBottom: clipBottom });

  const pngBuf = await page.screenshot({ type: 'png', clip });
  await page.evaluate(() => {
    const existing = document.getElementById('bvm-doc-anno-overlay');
    if (existing) existing.remove();
  });

  const webpBuf = await convertPngToWebp(
    converterPage,
    pngBuf,
    MAX_WIDTH,
    WEBP_QUALITY,
  );
  const outPath = path.join(OUT_DIR, `${name}.webp`);
  await fs.writeFile(outPath, webpBuf);
  const kb = (webpBuf.length / 1024).toFixed(1);
  console.log(`Generated public/docs/${name}.webp (${kb} KB)`);
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });

  const server = spawn(
    'npx',
    ['vite', 'preview', '--base=/bvm-liga/', '--port', String(PORT), '--strictPort'],
    {
      cwd: REPO_DIR,
      shell: true,
      stdio: 'ignore',
    },
  );

  let browser;
  try {
    await waitForServer(BASE_URL);
    browser = await chromium.launch();
    const converterPage = await browser.newPage();
    await converterPage.setContent('<html><body></body></html>');

    const context = await browser.newContext({
      viewport: VIEWPORT,
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    });
    const page = await context.newPage();

    await page.addInitScript(() => {
      try {
        localStorage.setItem('bvm_liga_theme', 'light');
        localStorage.setItem('bvm_liga_pwa_dismissed', '1');
      } catch {
        // ignore storage errors
      }
    });

    // 1. Teams home (expand BVM 3 so next match & inline metrics show!)
    await page.goto(`${BASE_URL}#/teams`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Mannschaften' }).waitFor();
    await page.getByRole('button', { name: /1\. BV Mülheim 3/ }).click();
    await page.waitForTimeout(200);
    await page.evaluate(() => window.scrollTo(0, 0));
    await captureAnnotatedShot(page, converterPage, {
      name: '01-teams-home',
      annotations: [
        {
          num: 1,
          locator: page.getByRole('button', { name: 'Meine Mannschaft wählen' }),
          pos: 'top-right',
          offsetY: 2,
        },
        {
          num: 2,
          locator: page.getByRole('group', { name: 'Kategorie wählen' }),
          pos: 'top-left',
          offsetY: 4,
        },
        {
          num: 3,
          locator: page.getByRole('tablist').first(),
          pos: 'top-right',
          offsetX: -8,
          offsetY: 2,
        },
        {
          num: 4,
          locator: page.getByRole('button', { name: /1\. BV Mülheim 3/ }).locator('..'),
          pos: 'top-right',
          offsetX: -6,
          offsetY: 4,
        },
      ],
    });

    // 2. Team details -> Tabelle for BVM 7 (scroll so dropdown, tabs & BVM 7 row all fit!)
    await page.goto(`${BASE_URL}#/teams?tab=tabelle&team=bvm-7`, {
      waitUntil: 'domcontentloaded',
    });
    await page.getByRole('heading', { name: /Kreisliga Nord 1/i }).waitFor();
    await page.evaluate(() => {
      const tabs = document.querySelector('[role="tablist"]');
      if (tabs) tabs.scrollIntoView({ behavior: 'instant', block: 'start' });
      window.scrollBy(0, -108);
    });
    await waitReady(page);
    await captureAnnotatedShot(page, converterPage, {
      name: '02-team-details',
      annotations: [
        {
          num: 1,
          locator: page.getByRole('tablist').first(),
          pos: 'top-right',
          offsetX: -8,
          offsetY: 2,
        },
        {
          num: 2,
          locator: page.getByRole('button', { name: 'Mannschaft filtern' }),
          pos: 'top-right',
          offsetY: 2,
        },
        {
          num: 3,
          locator: page
            .locator('div.md\\:hidden table tbody tr')
            .filter({ hasText: '1. BV Mülheim 7' }),
          pos: 'top-right',
          offsetX: -8,
          offsetY: -2,
        },
      ],
    });

    // 3. Spielplan Karten (filtered to Senioren -> BVM 7, scrolled to show full first card!)
    await page.goto(`${BASE_URL}#/spielplan?cat=senioren`, {
      waitUntil: 'domcontentloaded',
    });
    await page.getByRole('button', { name: 'Mannschaft filtern' }).click();
    await page
      .getByRole('listbox', { name: 'Mannschaft auswählen' })
      .getByRole('option', { name: /1\. BV Mülheim 7\b/ })
      .click();
    await page.locator('article[data-tie-state="completed"]').first().waitFor();
    await page.evaluate(() => {
      const dd = document.querySelector('button[aria-label="Mannschaft filtern"]');
      if (dd) dd.scrollIntoView({ behavior: 'instant', block: 'start' });
      window.scrollBy(0, -108);
    });
    await waitReady(page);
    await captureAnnotatedShot(page, converterPage, {
      name: '03-spielplan-karten',
      annotations: [
        {
          num: 1,
          locator: page.getByRole('button', { name: 'Mannschaft filtern' }),
          pos: 'top-right',
          offsetY: 2,
        },
        {
          num: 2,
          locator: page.getByRole('tablist').first(),
          pos: 'top-right',
          offsetX: -8,
          offsetY: 2,
        },
        {
          num: 3,
          locator: page.getByRole('group', { name: 'Spielort filtern' }),
          pos: 'top-left',
          offsetY: 2,
        },
        {
          num: 4,
          locator: page.locator('article[data-tie-state="completed"]').first(),
          pos: 'top-right',
          offsetX: -8,
          offsetY: 4,
        },
      ],
    });

    // 4. Spielplan Kalender (jump to Januar 2027 showing upcoming cards below)
    await page.getByRole('tab', { name: 'Kalender' }).click();
    await page.waitForTimeout(350);
    await page.getByRole('heading', { name: 'Januar 2027' }).waitFor();
    await page.evaluate(() => {
      const h = Array.from(document.querySelectorAll('h2,h3')).find((el) =>
        el.textContent?.includes('Januar 2027'),
      );
      if (h) h.scrollIntoView({ behavior: 'instant', block: 'start' });
      window.scrollBy(0, -84);
    });
    await waitReady(page);
    await captureAnnotatedShot(page, converterPage, {
      name: '04-spielplan-kalender',
      annotations: [
        {
          num: 1,
          locator: page.getByRole('button', { name: /Nur Woche zeigen/i }),
          pos: 'top-right',
          offsetX: -6,
        },
        {
          num: 2,
          locator: page.getByRole('button', { name: 'Nächster Spieltag' }),
          pos: 'top-left',
          offsetY: 2,
        },
        {
          num: 3,
          locator: page.locator('article[data-tie-state="upcoming"]').first(),
          pos: 'top-right',
          offsetX: -8,
          offsetY: 4,
        },
      ],
    });

    // 5. Match detail & PDF / .ics / Share
    await page.goto(`${BASE_URL}#/match/2026-27-bvm-7-m3802`, {
      waitUntil: 'domcontentloaded',
    });
    await page.getByText('Spielbericht · 8 Disziplinen').waitFor();
    await page.evaluate(() => window.scrollTo(0, 0));
    await captureAnnotatedShot(page, converterPage, {
      name: '05-match-detail',
      annotations: [
        {
          num: 1,
          locator: page.getByRole('button', { name: /Teilen/i }).first(),
          pos: 'top-left',
          offsetY: 2,
        },
        {
          num: 2,
          locator: page.getByRole('button', { name: /In Kalender speichern/i }),
          pos: 'top-right',
          offsetX: -6,
          offsetY: 2,
        },
        {
          num: 3,
          locator: page.getByRole('button', { name: 'Spielbericht als PDF' }),
          pos: 'bottom-right',
          offsetX: -6,
        },
        {
          num: 4,
          locator: page.locator('main section').filter({ hasText: 'Sätze' }).first(),
          pos: 'bottom-left',
          offsetY: -10,
        },
      ],
    });

    // 6. Live Tab with horizontal date strip
    await page.goto(`${BASE_URL}#/live`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Heute spielfrei' }).waitFor();
    await page.evaluate(() => window.scrollTo(0, 0));
    await captureAnnotatedShot(page, converterPage, {
      name: '06-live-tab',
      annotations: [
        {
          num: 1,
          locator: page.getByRole('tablist', { name: 'Spieltage nach Datum' }),
          pos: 'top-right',
          offsetX: -8,
          offsetY: 2,
        },
        {
          num: 2,
          locator: page.getByRole('button', { name: 'Alle', exact: true }).locator('..'),
          pos: 'bottom-right',
          offsetX: -6,
          offsetY: 2,
        },
        {
          num: 3,
          locator: page.getByRole('article').first(),
          pos: 'top-right',
          offsetX: -4,
        },
      ],
    });

    // 7. Aufstellungs-Planer (BVM 7)
    await page.goto(`${BASE_URL}#/teams?tab=planer&team=bvm-7&season=2026-27`, {
      waitUntil: 'domcontentloaded',
    });
    await page.getByRole('heading', { name: 'Wer ist dabei?' }).waitFor();
    await page.getByLabel('1. HD Spieler 1').selectOption({ index: 1 });
    await page.getByLabel('1. HD Spieler 2').selectOption({ index: 2 });
    await page.getByLabel('2. HD Spieler 1').selectOption({ index: 3 });
    await page.getByLabel('2. HD Spieler 2').selectOption({ index: 4 });
    const hdComp = page.getByTestId('hd-sum-comparison');
    await hdComp.scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy(0, -100));
    await captureAnnotatedShot(page, converterPage, {
      name: '07-lineup-planner',
      annotations: [
        {
          num: 1,
          locator: hdComp,
          pos: 'top-right',
          offsetX: -6,
          offsetY: 2,
        },
        {
          num: 2,
          locator: page.getByRole('button', { name: /Auto-Sortieren \(HD & HE\)/i }),
          pos: 'top-left',
          offsetY: 2,
        },
        {
          num: 3,
          locator: page.getByLabel('1. HD Spieler 1').locator('..'),
          pos: 'top-right',
          offsetX: -6,
        },
      ],
    });

    // 8. Captain Mode Live Scoring (PIN 2026 on upcoming match m3800)
    await page.goto(`${BASE_URL}#/match/2026-27-bvm-7-m3800`, {
      waitUntil: 'domcontentloaded',
    });
    await page.getByText('Spielbericht · 8 Disziplinen').waitFor();
    await page
      .getByRole('navigation', { name: 'Mobile Navigation' })
      .getByRole('button', { name: 'Kapitän' })
      .click();
    await page.getByLabel('Team-PIN').fill('2026');
    await page.getByRole('button', { name: 'Entsperren' }).click();
    await page.getByRole('group', { name: 'Begegnungsstatus' }).waitFor();
    await page.getByRole('group', { name: 'Begegnungsstatus' }).scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy(0, -90));
    await captureAnnotatedShot(page, converterPage, {
      name: '08-captain-scoring',
      annotations: [
        {
          num: 1,
          locator: page.getByRole('group', { name: 'Begegnungsstatus' }),
          pos: 'top-right',
          offsetX: -6,
          offsetY: 2,
        },
        {
          num: 2,
          locator: page.getByRole('button', { name: /Aufstellung \(alle 8 Spiele\)/i }),
          pos: 'top-right',
          offsetX: -6,
          offsetY: 2,
        },
        {
          num: 3,
          locator: page.getByRole('button', { name: /Gegner-Link \(nur Aufstellung\)/i }),
          pos: 'top-right',
          offsetX: -6,
          offsetY: 2,
        },
        {
          num: 4,
          locator: page.getByRole('button', { name: /Live-Link teilen/i }),
          pos: 'bottom-right',
          offsetX: -6,
          offsetY: 2,
        },
      ],
    });

    console.log('All 8 documentation screenshots captured successfully.');
  } finally {
    if (browser) await browser.close();
    killTree(server.pid);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

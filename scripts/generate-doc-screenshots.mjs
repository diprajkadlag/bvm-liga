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
const DATA_DIR = path.join(REPO_DIR, 'public', 'data');

// The pictures are public, so every person in them has an invented name
const MEN = [
  'Max', 'Ben', 'Tim', 'Jonas', 'Paul', 'Felix', 'Lukas', 'Noah', 'Emil', 'Jan', 'Nils', 'Tom',
  'Leon', 'Finn', 'Luis', 'Anton', 'Karl', 'Theo', 'Moritz', 'David', 'Erik', 'Ole', 'Jakob', 'Henry',
];
const WOMEN = [
  'Anna', 'Lea', 'Mia', 'Emma', 'Lena', 'Clara', 'Ida', 'Nora', 'Paula', 'Frieda', 'Marie', 'Sofia',
  'Ella', 'Lina', 'Luisa', 'Greta', 'Hanna', 'Julia', 'Laura', 'Sara', 'Pia', 'Romy', 'Tilda', 'Vera',
];
const LAST = ['Beispiel', 'Muster', 'Probe', 'Test', 'Demo', 'Vorlage', 'Entwurf', 'Modell'];
/** Notes of the player lists that name nobody */
const HARMLESS_REMARKS = ['', 'nachgemeldet', 'Änderung durch STB'];
/** These come first, so that the players in the pictures get the short names */
const SHOWN_TEAMS = ['bvm-7', 'bvm-3', 'Homberger TV 2', 'SSV WBG Bochum 2', 'Tbd. Osterfeld 2'];

/**
 * Reads the data of the app and gives every person an invented name. Returns the
 * changed files and the real names, which must not stand on any picture.
 */
async function buildInventedData() {
  const invented = new Map();
  const used = { m: 0, f: 0 };
  const invent = (real, gender) => {
    const key = (real ?? '').trim();
    if (!key) return real;
    if (!invented.has(key)) {
      const side = gender === 'f' ? 'f' : 'm';
      const i = used[side]++;
      const names = side === 'f' ? WOMEN : MEN;
      const first = names[i % names.length];
      const round = Math.floor(i / names.length);
      let last = LAST[(i + round) % LAST.length];
      // Only a long list needs a double name
      const long = Math.floor(round / LAST.length);
      if (long > 0) last = `${LAST[(long - 1) % LAST.length]}-${last}`;
      invented.set(key, `${first} ${last}`);
    }
    return invented.get(key);
  };
  const rank = (key) => {
    const i = SHOWN_TEAMS.indexOf(key);
    return i === -1 ? SHOWN_TEAMS.length : i;
  };
  const renamePerson = (person, gender) => {
    const real = person.name ?? `${person.firstName} ${person.lastName}`;
    const name = invent(real, gender);
    const [first, ...rest] = name.split(' ');
    if ('name' in person) person.name = name;
    if ('firstName' in person) person.firstName = first;
    if ('lastName' in person) person.lastName = rest.join(' ');
    if (!HARMLESS_REMARKS.includes(person.bemerkungen ?? '')) person.bemerkungen = '';
  };
  // By rank, so that the best players of a team get different first names
  const byRank = (people = []) =>
    [...people].sort((a, b) => parseFloat(a.vrlRank ?? 0) - parseFloat(b.vrlRank ?? 0));
  const renameList = (list) => {
    for (const person of byRank(list?.men)) renamePerson(person, 'm');
    for (const person of byRank(list?.women)) renamePerson(person, 'f');
  };

  const files = new Map();
  // The newest season first: its ranks decide who gets which name
  const seasons = (await fs.readdir(DATA_DIR, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .sort((a, b) => b.name.localeCompare(a.name));
  for (const season of seasons) {
    // An old season does not have every file
    const read = async (file, empty) => {
      try {
        return JSON.parse(await fs.readFile(path.join(DATA_DIR, season.name, file), 'utf8'));
      } catch (error) {
        if (error.code === 'ENOENT') return empty;
        throw error;
      }
    };
    const keep = (file, data) =>
      files.set(`data/${season.name}/${file}`, JSON.stringify(data));

    const rosters = await read('rosters.json', []);
    const opponents = await read('opponents.json', {});
    // The lists of the teams in the pictures first, in the order of `SHOWN_TEAMS`
    const lists = [
      ...rosters.map((roster) => [roster.teamId, roster]),
      ...Object.entries(opponents),
    ].sort(([a], [b]) => rank(a) - rank(b));
    for (const [, list] of lists) {
      renameList(list);
      renameList(list.fromOtherTeams);
    }
    keep('rosters.json', rosters);
    keep('opponents.json', opponents);

    const teams = await read('teams.json', []);
    for (const team of teams) {
      for (const person of team.roster ?? []) renamePerson(person, person.gender);
    }
    keep('teams.json', teams);

    const ties = await read('ties.json', []);
    for (const tie of ties) {
      for (const game of tie.disciplines) {
        game.homePlayers = game.homePlayers.map((name) => invent(name));
        game.awayPlayers = game.awayPlayers.map((name) => invent(name));
        delete game.note; // notes can name players
      }
    }
    keep('ties.json', ties);
    keep('comments.json', {}); // comments are signed with names
  }
  return { files, realNames: [...invented.keys()] };
}

async function assertNoRealName(page, name, realNames) {
  const text = await page.evaluate(() =>
    [
      document.body.innerText,
      ...Array.from(document.querySelectorAll('input, textarea'), (el) => el.value),
    ].join('\n'),
  );
  const found = realNames.filter((real) => real.includes(' ') && text.includes(real));
  if (found.length > 0) {
    throw new Error(`[${name}] ${found.length} real name(s) on the page`);
  }
}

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

/** Puts `locator` directly below the bars that stay at the top of the screen. */
async function scrollBelowBars(page, locator) {
  await locator.evaluate((element) => {
    element.scrollIntoView({ behavior: 'instant', block: 'start' });
    const bars = Array.from(document.querySelectorAll('body *')).filter((el) => {
      const { position, top } = getComputedStyle(el);
      const box = el.getBoundingClientRect();
      return (position === 'sticky' || position === 'fixed') && top !== 'auto' && box.top < 120 && box.height > 0 && box.height < 160;
    });
    const bottom = Math.max(0, ...bars.map((el) => el.getBoundingClientRect().bottom));
    window.scrollBy(0, element.getBoundingClientRect().top - bottom - 8);
  });
}

/** Draws a wave on the signature pad, as a finger would do. */
async function drawWave(page, pad) {
  await page.waitForTimeout(400);
  const box = await pad.boundingBox();
  // On an upright phone the pad lies on its side: along the line is down the screen
  const point = (t) => ({
    x: box.x + box.width * (0.38 - 0.16 * Math.sin(t * Math.PI * 5) * (1 - t / 2)),
    y: box.y + box.height * (0.22 + 0.56 * t),
  });
  const start = point(0);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  for (let i = 1; i <= 60; i++) {
    const { x, y } = point(i / 60);
    await page.mouse.move(x, y);
  }
  await page.mouse.up();
}

/** The four numbers of the steps in section 5 of the help page. */
function signatureMarks(report) {
  const cardOf = (name) =>
    report
      .getByRole('button', { name })
      .locator('xpath=ancestor::div[contains(@class, "rounded-xl")][1]');
  return [
    {
      num: 1,
      boxes: [
        report.getByText(/^Sieger:/).locator('xpath=ancestor::div[contains(@class, "gap-4")][1]'),
        report.locator('fieldset').first(),
      ],
      pos: 'top-right',
      offsetX: -6,
    },
    { num: 2, locator: cardOf('Neu unterschreiben (Heim)'), pos: 'top-left', pad: 3 },
    { num: 3, locator: cardOf('Unterschreiben (Gast)'), pos: 'top-right', pad: 3 },
    {
      num: 4,
      boxes: [
        report.getByRole('button', { name: 'PDF herunterladen' }),
        report.getByRole('button', { name: 'PDF teilen' }),
      ],
      pos: 'top-right',
      offsetX: -6,
    },
  ];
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

function clampRect(box, pad, clipTop, clipBottom, size) {
  const vw = size.width;
  const vh = size.height;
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

let realNames = [];

async function captureAnnotatedShot(
  page,
  converterPage,
  { name, annotations, clip, pad = 4 },
) {
  await waitReady(page);
  await assertNoRealName(page, name, realNames);
  const clipTop = clip ? clip.y + 4 : 4;
  // A mark must not lie over the menu at the bottom of the phone. A window covers it.
  const menu =
    (await page.getByRole('dialog').count()) > 0
      ? null
      : await resolveBox(page.getByRole('navigation', { name: 'Mobile Navigation' }));
  const clipBottom = clip
    ? clip.y + clip.height - 4
    : (menu?.y ?? page.viewportSize().height) - 4;

  const rects = [];
  for (const anno of annotations) {
    const raw = anno.boxes
      ? await resolveUnionBox(anno.boxes)
      : await resolveBox(anno.locator);
    if (!raw) {
      throw new Error(`[${name}] Missing locator for annotation #${anno.num}`);
    }
    const r = clampRect(raw, anno.pad ?? pad, clipTop, clipBottom, page.viewportSize());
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
  const invented = await buildInventedData();
  realNames = invented.realNames;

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
      // Otherwise the service worker answers, and the names cannot be replaced
      serviceWorkers: 'block',
    });
    await context.route(/\/data\/.+\.json/, async (route) => {
      const { pathname } = new URL(route.request().url());
      const body = invented.files.get(pathname.slice(pathname.indexOf('data/')));
      if (body === undefined) await route.continue();
      else await route.fulfill({ contentType: 'application/json', body });
    });
    const page = await context.newPage();

    await page.addInitScript(() => {
      try {
        localStorage.setItem('bvm_liga_theme', 'light');
        localStorage.setItem('bvm_liga_pwa_dismissed', '1');
      } catch {
        // ignore storage errors
      }
      // A phone can share a PDF, so the picture shows that button too
      navigator.canShare = () => true;
    });

    // 1. Teams home, with the banner of BVM 3 opened
    await page.goto(`${BASE_URL}#/teams`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Mannschaften' }).waitFor();
    await page.getByRole('button', { name: /1\. BV Mülheim 3/ }).click();
    await page.waitForTimeout(200);
    // A bit taller, so that the menu does not cut the next and the last match
    await page.setViewportSize({ width: VIEWPORT.width, height: 842 });
    await scrollBelowBars(page, page.getByRole('group', { name: 'Kategorie wählen' }));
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

    // 2. Table of BVM 7: team selection, tabs and the row of BVM 7
    await page.setViewportSize(VIEWPORT);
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

    // 3. Spielplan as cards, only BVM 7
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

    // 4. Calendar of the month with the next match, and its card below
    await page.getByRole('tab', { name: 'Kalender' }).click();
    await page.waitForTimeout(350);
    await page.getByRole('heading', { name: 'Januar 2027' }).waitFor();
    await page.setViewportSize({ width: VIEWPORT.width, height: 960 });
    await scrollBelowBars(
      page,
      page.getByRole('heading', { name: 'Januar 2027' }).locator('..'),
    );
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
    await page.setViewportSize(VIEWPORT);
    await page.goto(`${BASE_URL}#/match/2026-27-bvm-7-m3802`, {
      waitUntil: 'domcontentloaded',
    });
    await page.getByText('Spielbericht · 8 Disziplinen').waitFor();
    await scrollBelowBars(page, page.getByRole('button', { name: /Teilen/i }).first());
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

    // 8. Captain controls of an upcoming match (demo PIN 2026)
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
    await scrollBelowBars(
      page,
      page.locator('section').filter({
        has: page.getByRole('group', { name: 'Begegnungsstatus' }),
      }),
    );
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

    // 9. The captain chooses the players of both teams (taller, so that both lists fit)
    await page.setViewportSize({ width: VIEWPORT.width, height: 1440 });
    await page.goto(`${BASE_URL}#/match/2026-27-bvm-3-m216`, {
      waitUntil: 'domcontentloaded',
    });
    await page.getByRole('button', { name: /Aufstellung \(alle 8 Spiele\)/i }).click();
    const wizard = page.getByRole('dialog');
    await wizard.getByRole('button', { name: 'DD', exact: true }).click();
    const ownList = wizard
      .getByText('Meldeliste BVM 3', { exact: true })
      .locator('xpath=ancestor::div[contains(@class, "space-y-3")][1]');
    const opponents = wizard
      .getByRole('heading', { name: /^Gegner ·/ })
      .locator('xpath=ancestor::div[contains(@class, "space-y-3")][1]');
    for (const list of [ownList, opponents]) {
      const players = list.locator('button[aria-pressed]');
      await players.nth(0).click();
      await players.nth(1).click();
    }
    // Back to the top of the window: the own list stands above the other team
    await ownList.evaluate((element) => {
      let parent = element.parentElement;
      while (parent && parent.scrollTop === 0) parent = parent.parentElement;
      if (parent) parent.scrollTop = 0;
    });
    await captureAnnotatedShot(page, converterPage, {
      name: '09-spieler-waehlen',
      pad: 8,
      annotations: [
        { num: 2, locator: ownList, pos: 'top-right', offsetX: -6 },
        { num: 2, locator: opponents, pos: 'top-right', offsetX: -6 },
      ],
    });

    // 10. Both captains sign the match report
    await page.setViewportSize({ width: VIEWPORT.width, height: 1030 });
    await page.goto(`${BASE_URL}#/match/2026-27-bvm-7-m3802`, {
      waitUntil: 'domcontentloaded',
    });
    await page.getByRole('button', { name: 'Spielbericht als PDF' }).click();
    const report = page.getByRole('dialog');
    await report.getByRole('button', { name: 'Unterschreiben' }).first().click();
    const pad = page.getByTestId('signature-pad');
    await pad.waitFor();
    await drawWave(page, pad);
    await page.getByRole('button', { name: 'Fertig' }).click();
    await report.getByRole('button', { name: 'Neu' }).waitFor();
    await captureAnnotatedShot(page, converterPage, {
      name: '10-unterschrift',
      annotations: signatureMarks(report),
    });

    console.log('All 10 documentation screenshots captured successfully.');
  } finally {
    if (browser) await browser.close();
    killTree(server.pid);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

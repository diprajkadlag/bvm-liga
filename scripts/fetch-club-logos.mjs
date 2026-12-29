#!/usr/bin/env node
/**
 * Fetches official public club crests/logos directly from each NRW opponent
 * club's own website into `public/logos/<slug>.<ext>` for prototype testing.
 * Strictly validates image magic bytes, skips banners/tiny pixels, and writes
 * a contact-sheet summary so every downloaded logo can be visually inspected.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { load } from 'cheerio';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '../public/logos');
const REPORT_PATH = path.resolve(OUT_DIR, '_manifest.json');
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export const CLUB_SOURCES = [
  // 2026-27 (24 clubs)
  { slug: '1-bc-herten', name: '1. BC Herten', urls: ['https://www.bc-herten.de/'] },
  { slug: '1-essener-bc', name: '1. Essener BC', urls: ['https://erster-ebc.de/'] },
  { slug: 'bc-89-bottrop', name: 'BC 89 Bottrop', urls: ['https://bc89bottrop.de/'] },
  { slug: 'bc-herringen', name: 'BC Herringen', urls: ['https://www.bcherringen.de/'] },
  { slug: 'bc-phoenix-hoevelhof', name: 'BC Phönix Hövelhof', urls: ['https://badminton-hoevelhof.de/'] },
  { slug: 'bc-rw-borbeck', name: 'BC RW Borbeck', urls: ['https://www.rot-weiss-borbeck.de/'] },
  { slug: 'bottroper-bg', name: 'Bottroper BG', urls: ['https://www.bottroperbg.de/home.html', 'https://www.bottroperbg.de/'] },
  { slug: 'djk-adler-oberhausen', name: 'DJK Adler Oberhausen', urls: ['https://www.adler-oberhausen.de/badminton/', 'https://www.adler-oberhausen.de/'] },
  { slug: 'dsc-kaiserberg', name: 'DSC Kaiserberg', urls: ['https://dsc-kaiserberg.de/'] },
  { slug: 'eintracht-emmerich', name: 'Eintracht Emmerich', urls: ['https://www.eintracht-emmerich.de/badminton/', 'https://www.eintracht-emmerich.de/'] },
  { slug: 'gladbecker-fc', name: 'Gladbecker FC', urls: ['https://www.gladbecker-fc.de/', 'https://www.gfc-badminton.de/'] },
  { slug: 'homberger-tv', name: 'Homberger TV', urls: ['https://hombergertv.de/sportarten/badminton/', 'https://hombergertv.de/'] },
  { slug: 'mtv-rheinwacht-dinslaken', name: 'MTV Rheinwacht Dinslaken', urls: ['https://www.mtv-rheinwacht-dinslaken.de/'] },
  { slug: 'osc-bg-essen-werden', name: 'OSC BG Essen-Werden', urls: ['https://osc-blau-gelb.de/'] },
  { slug: 'psv-gelsenkirchen-buer', name: 'PSV Gelsenkirchen-Buer', urls: ['https://badminton-gelsenkirchen.de/'] },
  { slug: 'sc-union-08-luedinghausen', name: 'SC Union 08 Lüdinghausen', urls: ['https://www.union08.de/'] },
  { slug: 'spvgg-sterkrade-nord', name: 'Spvgg Sterkrade-Nord', urls: ['https://www.nordler-badminton.de/'] },
  { slug: 'ssv-wbg-bochum', name: 'SSV WBG Bochum', urls: ['https://ssv-wbg.de/'] },
  { slug: 'sv-rees', name: 'SV Rees', urls: ['https://bs-svrees.de/', 'https://www.sv-rees.de/'] },
  { slug: 'tbd-osterfeld', name: 'Tbd. Osterfeld', urls: ['https://turnerbund-osterfeld.de/portfolio-item/badminton/', 'https://turnerbund-osterfeld.de/badminton/', 'https://turnerbund-osterfeld.de/'] },
  { slug: 'tsv-heimaterde-mh', name: 'TSV Heimaterde MH', urls: ['https://www.tsv-heimaterde.de/'] },
  { slug: 'tus-friedrichsdorf', name: 'TuS Friedrichsdorf', urls: ['https://www.tus-friedrichsdorf.de/badminton/', 'https://www.tus-friedrichsdorf.de/'] },
  { slug: 'vfb-gw-muelheim', name: 'VfB GW Mülheim', urls: ['https://www.gw-mh.de/'] },
  { slug: 'vfl-gladbeck-1921', name: 'VfL Gladbeck 1921', urls: ['https://vflgladbeck.de/'] },
  // 2025-26-only (11 clubs)
  { slug: '1-bc-beuel', name: '1. BC Beuel', urls: ['https://www.bcbeuel.de/'] },
  { slug: '1-bc-wipperfeld', name: '1. BC Wipperfeld', urls: ['https://bc-wipperfeld.de/'] },
  { slug: '1-cfb-koeln', name: '1. CfB Köln', urls: ['https://www.cfb-koeln.de/', 'https://cfb-koeln.de/'] },
  { slug: 'bc-hohenlimburg', name: 'BC Hohenlimburg', urls: ['https://www.bc-hohenlimburg.de/', 'http://www.bc-hohenlimburg.de/'] },
  { slug: 'bv-rw-wesel', name: 'BV RW Wesel', urls: ['https://www.bv-wesel-rotweiss.de/'] },
  { slug: 'djk-bv-essen-werden', name: 'DJK BV Essen-Werden', urls: ['https://badminton-werden.de/'] },
  { slug: 'osc-rheinhausen', name: 'OSC Rheinhausen', urls: ['https://www.osc-rheinhausen.de/', 'https://www.osc-rheinhausen-badminton.de/'] },
  { slug: 'sc-muenster-08', name: 'SC Münster 08', urls: ['https://scmuenster08.de/'] },
  { slug: 'tv-datteln', name: 'TV Datteln', urls: ['https://tvd-badminton.de/', 'https://www.tv-datteln-09.de/'] },
  { slug: 'tv-refrath', name: 'TV Refrath', urls: ['https://tv-refrath.de/', 'https://tvr-badminton.de/'] },
  { slug: 'tv-stoppenberg', name: 'TV Stoppenberg', urls: ['https://www.tv-stoppenberg.de/'] },
  // Opponents of the Bundesliga teams, the youth teams and new clubs (logos found on 2026-12-29)
  { slug: '1-bc-recklinghausen', name: '1. BC Recklinghausen', urls: ['https://www.bc-recklinghausen.de/'] },
  { slug: '1-bc-sbr-bischmisheim', name: '1. BC Sbr.-Bischmisheim', urls: ['https://bc-bischmisheim.de/', 'https://www.badminton.de/bundesliga/1-bundesliga/'] },
  { slug: 'badminton-club-kleve', name: 'Badminton Club Kleve', urls: ['https://www.bc-kleve.de/'] },
  { slug: 'bc-preussenpark', name: 'BC PreussenPark', urls: ['https://www.bcpp09.de/'] },
  { slug: 'bc-westfalia-herne', name: 'BC Westfalia Herne', urls: ['https://bcw-herne.de/'] },
  { slug: 'blau-weiss-wittorf-nms', name: 'Blau-Weiss Wittorf-NMS', urls: ['https://www.blau-weiss-wittorf.de/bwwn/'] },
  { slug: 'bvh-dorsten', name: 'BVH Dorsten', urls: ['https://bvhervest-dorsten.de/'] },
  { slug: 'sg-duisburg-sued', name: 'SG Duisburg-Süd', urls: ['https://www.sg-duisburg-sued.de/badminton/'] },
  { slug: 'sg-neukirchen-vluyn', name: 'SG Neukirchen-Vluyn', urls: ['https://www.sg-nv.de/'] },
  { slug: 'stc-blau-weiss-solingen', name: 'STC Blau-Weiss Solingen', urls: ['https://www.stcbw.de/'] },
  { slug: 'sv-berliner-brauereien', name: 'SV Berliner Brauereien', urls: ['https://www.svbb-badminton.net/'] },
  { slug: 'sv-fun-ball-dortelweil', name: 'SV Fun-Ball Dortelweil', urls: ['https://www.vsz-fun-ball.de/'] },
  { slug: 'sv-straelen', name: 'SV Straelen', urls: ['https://sv19straelen.de/'] },
  { slug: 'tsv-trittau', name: 'TSV Trittau', urls: ['https://www.tsv-trittau.de/badminton/'] },
  { slug: 'tsv-viktoria-muelheim', name: 'TSV Viktoria Mülheim', urls: ['https://www.tsv-viktoria.de/'] },
];

async function fetchWithTimeout(url, timeoutMs = 12_000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'User-Agent': UA,
        Accept: 'text/html,application/xhtml+xml,image/*,*/*;q=0.8',
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

function detectImageType(buf, contentType = '') {
  if (buf.length < 64) return null;
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    return { ext: 'png', mime: 'image/png' };
  }
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }
  if (buf.subarray(0, 4).toString('ascii') === 'GIF8') {
    return { ext: 'gif', mime: 'image/gif' };
  }
  const head = buf.subarray(0, 512).toString('utf8').trimStart();
  if (
    (head.startsWith('<svg') ||
      (head.startsWith('<?xml') && head.includes('<svg')) ||
      contentType.includes('svg')) &&
    buf.toString('utf8').includes('<svg') &&
    !buf.toString('utf8').includes('<script')
  ) {
    return { ext: 'svg', mime: 'image/svg+xml' };
  }
  return null;
}

function scoreCandidate(url, meta) {
  const lower = url.toLowerCase();
  if (
    !url ||
    lower.startsWith('data:') ||
    /pixel|analytics|gravatar|badge|sponsor|partner|paypal|facebook|instagram|youtube|whatsapp|twitter|cookie|banner|hero|slider|header-bg|wp-emoji|arrow|search|menu|flag|de\.png|en\.png/i.test(
      lower + ' ' + meta.alt + ' ' + meta.cls,
    )
  ) {
    return -100;
  }

  let score = meta.baseScore;
  if (/logo|wappen|crest|emblem|signet|vereinslogo/i.test(lower)) score += 35;
  if (/logo|wappen|crest|emblem|brand/i.test(meta.alt + ' ' + meta.cls)) score += 25;
  if (lower.endsWith('.svg')) score += 18;
  else if (lower.endsWith('.png') || lower.endsWith('.webp')) score += 12;
  else if (lower.endsWith('.ico')) score -= 12;

  if (meta.width && meta.height) {
    const ratio = meta.width / Math.max(1, meta.height);
    if (ratio > 3.2 || ratio < 0.35) score -= 40;
    else if (ratio >= 0.7 && ratio <= 1.45) score += 15;
    if (meta.width < 32 || meta.height < 32) score -= 35;
  }
  return score;
}

function extractCandidates(html, pageUrl) {
  const $ = load(html);
  const byUrl = new Map();

  const push = (raw, meta) => {
    if (!raw || raw.trim().startsWith('data:')) return;
    let abs;
    try {
      abs = new URL(raw.trim(), pageUrl).toString();
    } catch {
      return;
    }
    const sc = scoreCandidate(abs, meta);
    if (sc <= 0) return;
    const prev = byUrl.get(abs);
    if (!prev || sc > prev.score) {
      byUrl.set(abs, { url: abs, score: sc, source: meta.source });
    }
  };

  $('header img, .header img, #header img, .site-logo img, .custom-logo, a.brand img, nav img').each((_, el) => {
    const $el = $(el);
    const src = $el.attr('src') || $el.attr('data-src') || $el.attr('data-lazy-src') || '';
    push(src, {
      baseScore: 55,
      alt: $el.attr('alt') || '',
      cls: $el.attr('class') || '',
      width: Number($el.attr('width')) || 0,
      height: Number($el.attr('height')) || 0,
      source: 'header-img',
    });
  });

  $('img').each((_, el) => {
    const $el = $(el);
    const src = $el.attr('src') || $el.attr('data-src') || $el.attr('data-lazy-src') || '';
    const alt = $el.attr('alt') || '';
    const cls = $el.attr('class') || '';
    if (!/logo|wappen|crest|emblem/i.test(src + ' ' + alt + ' ' + cls)) return;
    push(src, {
      baseScore: 45,
      alt,
      cls,
      width: Number($el.attr('width')) || 0,
      height: Number($el.attr('height')) || 0,
      source: 'logo-img',
    });
  });

  $('link[rel="apple-touch-icon"], link[rel="apple-touch-icon-precomposed"]').each((_, el) => {
    const href = $(el).attr('href') || '';
    const sz = Number(($(el).attr('sizes') || '').split('x')[0]) || 120;
    push(href, {
      baseScore: sz >= 120 ? 50 : 35,
      alt: 'apple-touch-icon',
      cls: '',
      width: sz,
      height: sz,
      source: 'apple-touch-icon',
    });
  });

  $('link[rel*="icon"]').each((_, el) => {
    const href = $(el).attr('href') || '';
    const sz = Number(($(el).attr('sizes') || '').split('x')[0]) || 0;
    if (sz > 0 && sz < 48) return;
    push(href, {
      baseScore: sz >= 96 ? 42 : 28,
      alt: 'favicon',
      cls: '',
      width: sz,
      height: sz,
      source: 'icon',
    });
  });

  $('meta[property="og:image"], meta[name="twitter:image"]').each((_, el) => {
    const content = $(el).attr('content') || '';
    push(content, {
      baseScore: 18,
      alt: 'og:image',
      cls: '',
      width: 0,
      height: 0,
      source: 'og-image',
    });
  });

  return Array.from(byUrl.values()).sort((a, b) => b.score - a.score);
}

async function tryDownloadCandidates(candidates) {
  for (const cand of candidates.slice(0, 8)) {
    try {
      const res = await fetchWithTimeout(cand.url, 10_000);
      if (!res.ok) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 500 || buf.length > 2_500_000) continue;
      const detected = detectImageType(buf, res.headers.get('content-type') || '');
      if (!detected) continue;
      return { buf, ...detected, url: cand.url, source: cand.source, score: cand.score };
    } catch {
      // try next candidate
    }
  }
  return null;
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const results = [];
  const needBrowser = [];

  for (const club of CLUB_SOURCES) {
    let found = null;
    for (const url of club.urls) {
      try {
        const res = await fetchWithTimeout(url, 12_000);
        if (!res.ok) continue;
        const html = await res.text();
        const candidates = extractCandidates(html, res.url || url);
        if (candidates.length === 0) continue;
        const dl = await tryDownloadCandidates(candidates);
        if (dl) {
          found = { ...dl, pageUrl: res.url || url };
          break;
        }
      } catch {
        // try next url
      }
    }

    if (found) {
      const filename = `${club.slug}.${found.ext}`;
      fs.writeFileSync(path.join(OUT_DIR, filename), found.buf);
      results.push({
        slug: club.slug,
        name: club.name,
        file: filename,
        bytes: found.buf.length,
        source: found.source,
        sourceUrl: found.url,
        pageUrl: found.pageUrl,
      });
      console.log(`OK   ${club.slug.padEnd(28)} -> ${filename.padEnd(32)} (${Math.round(found.buf.length / 1024)} KB, ${found.source})`);
    } else {
      needBrowser.push(club);
      console.log(`MISS ${club.slug.padEnd(28)} -> will retry via Playwright`);
    }
  }

  // Fallback: retry misses with headless Chromium for JS-rendered sites
  if (needBrowser.length > 0) {
    try {
      const { chromium } = await import('@playwright/test');
      const browser = await chromium.launch();
      const page = await browser.newPage({ userAgent: UA });
      for (const club of needBrowser) {
        let found = null;
        for (const url of club.urls) {
          try {
            await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 15_000 });
            await page.waitForTimeout(1500);
            const html = await page.content();
            const candidates = extractCandidates(html, page.url());
            const dl = await tryDownloadCandidates(candidates);
            if (dl) {
              found = { ...dl, pageUrl: page.url() };
              break;
            }
          } catch {
            // next url
          }
        }
        if (found) {
          const filename = `${club.slug}.${found.ext}`;
          fs.writeFileSync(path.join(OUT_DIR, filename), found.buf);
          results.push({
            slug: club.slug,
            name: club.name,
            file: filename,
            bytes: found.buf.length,
            source: `pw:${found.source}`,
            sourceUrl: found.url,
            pageUrl: found.pageUrl,
          });
          console.log(`OK*  ${club.slug.padEnd(28)} -> ${filename.padEnd(32)} (${Math.round(found.buf.length / 1024)} KB, pw:${found.source})`);
        } else {
          results.push({
            slug: club.slug,
            name: club.name,
            file: null,
            bytes: 0,
            source: 'svg-fallback',
            sourceUrl: club.urls[0],
            pageUrl: club.urls[0],
          });
          console.log(`FAIL ${club.slug.padEnd(28)} -> keeping SVG fallback`);
        }
      }
      await browser.close();
    } catch (err) {
      console.warn('Playwright retry unavailable:', err instanceof Error ? err.message : String(err));
    }
  }

  fs.writeFileSync(REPORT_PATH, JSON.stringify(results, null, 2) + '\n', 'utf8');
  const okCount = results.filter((r) => r.file).length;
  console.log(`\nSummary: ${okCount}/${CLUB_SOURCES.length} logos downloaded into public/logos/`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

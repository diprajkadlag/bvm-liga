#!/usr/bin/env node
/**
 * CLI helper to generate a salted SHA-256 hash for seasonal Captain PIN rotation.
 *
 * Usage:
 *   npm run hash-pin -- 2026
 *   npm run hash-pin -- 4815 --salt bvm-liga-2027-28
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const configPath = path.resolve(__dirname, '../public/data/club-config.json');

const args = process.argv.slice(2);
const pin = args.find((arg) => !arg.startsWith('--'));
const saltFlagIndex = args.indexOf('--salt');

let salt = 'bvm-liga-2026-27';
if (saltFlagIndex !== -1 && args[saltFlagIndex + 1]) {
  salt = args[saltFlagIndex + 1];
} else if (fs.existsSync(configPath)) {
  try {
    const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    if (config?.pinAuth?.salt) {
      salt = config.pinAuth.salt;
    }
  } catch {
    // Use fallback salt if config cannot be parsed yet
  }
}

if (!pin || pin.trim().length < 4) {
  console.error('Fehler: Bitte eine PIN mit mindestens 4 Zeichen angeben.');
  console.error('Beispiel: npm run hash-pin -- 4815');
  process.exit(1);
}

const hash = crypto
  .createHash('sha256')
  .update(`${salt}:${pin.trim()}`, 'utf8')
  .digest('hex');

console.log(`Salt: ${salt}`);
console.log(`Hash: ${hash}`);
console.log('\nIn public/data/club-config.json unter "pinAuth.defaultPinHash" eintragen.');

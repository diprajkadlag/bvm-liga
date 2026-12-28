#!/usr/bin/env node
/**
 * Sets a new PIN for the captain mode.
 *
 *   npm run hash-pin
 *
 * The script asks for the PIN in the terminal and stores it nowhere. Only the
 * public hash goes into `public/data/club-config.json` and `firestore.rules`.
 * Do not add the PIN to the command: the terminal keeps old commands.
 */
import { randomBytes, randomInt } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import {
  CAPTAIN_TOKEN_ROUNDS,
  deriveCaptainToken,
  hashCaptainToken,
  normalizeCaptainCode,
} from '../src/services/auth/captainCode.ts';

const MIN_LENGTH = 10;
const MIN_LENGTH_DIGITS = 12;
/** Without i, l, o, 0 and 1: they look alike on a phone. */
const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';

export function suggestCode() {
  const letters = Array.from({ length: 12 }, () => LETTERS[randomInt(LETTERS.length)]);
  return letters.join('').replace(/(.{4})(?=.)/g, '$1-');
}

/** Everybody can read the hash and try PINs at home. So a short PIN is not safe. */
export function findWeakness(code) {
  const plain = normalizeCaptainCode(code);
  if (plain.length < MIN_LENGTH) {
    return `Die PIN braucht mindestens ${MIN_LENGTH} Zeichen. Leerzeichen und Bindestriche zählen nicht.`;
  }
  if (/^\d+$/.test(plain) && plain.length < MIN_LENGTH_DIGITS) {
    return `Eine PIN nur aus Ziffern braucht mindestens ${MIN_LENGTH_DIGITS} Ziffern.`;
  }
  if (new Set(plain).size < 5) {
    return 'Die PIN hat zu wenige verschiedene Zeichen.';
  }
  return null;
}

/** Returns the new content of both files. */
export async function applyCaptainCode({ code, configText, rulesText }) {
  const salt = randomBytes(16).toString('hex');
  const token = await deriveCaptainToken(code, salt, CAPTAIN_TOKEN_ROUNDS);
  const hash = hashCaptainToken(token);

  const line = /return \['[a-f0-9]{64}'(?:, '[a-f0-9]{64}')*\];/g;
  if (rulesText.match(line)?.length !== 1) {
    throw new Error('Die Zeile mit dem Hash fehlt in firestore.rules (captainTokenHashes).');
  }
  const config = JSON.parse(configText);
  // The PINs of single teams belong to the old salt.
  config.pinAuth = {
    algorithm: 'sha256',
    salt,
    iterations: CAPTAIN_TOKEN_ROUNDS,
    defaultPinHash: hash,
    digitsOnly: /^\d+$/.test(normalizeCaptainCode(code)),
  };
  return {
    configText: `${JSON.stringify(config, null, 2)}\n`,
    rulesText: rulesText.replace(line, `return ['${hash}'];`),
  };
}

async function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const configPath = path.join(root, 'public/data/club-config.json');
  const rulesPath = path.join(root, 'firestore.rules');

  let hidden = false;
  const screen = new Writable({
    write(chunk, encoding, done) {
      if (!hidden) process.stdout.write(chunk, encoding);
      done();
    },
  });
  const terminal = createInterface({
    input: process.stdin,
    output: screen,
    terminal: Boolean(process.stdin.isTTY),
  });
  const askHidden = async (question) => {
    const answer = terminal.question(question);
    hidden = true;
    const text = await answer;
    hidden = false;
    process.stdout.write('\n');
    return text;
  };

  try {
    const suggestion = suggestCode();
    console.log('Neue PIN für den Kapitän-Modus\n');
    console.log(`Vorschlag: ${suggestion}`);
    console.log('Großbuchstaben, Leerzeichen und Bindestriche sind beim Eintippen egal.\n');
    const typed = await askHidden('Eigene PIN eintippen, oder Enter für den Vorschlag: ');
    const code = typed.trim() || suggestion;

    const weakness = findWeakness(code);
    if (weakness) throw new Error(weakness);
    if (typed.trim()) {
      const again = await askHidden('PIN noch einmal eintippen: ');
      if (normalizeCaptainCode(again) !== normalizeCaptainCode(code)) {
        throw new Error('Die beiden PINs sind verschieden. Es wurde nichts geändert.');
      }
    }

    const next = await applyCaptainCode({
      code,
      configText: fs.readFileSync(configPath, 'utf8'),
      rulesText: fs.readFileSync(rulesPath, 'utf8'),
    });
    fs.writeFileSync(configPath, next.configText);
    fs.writeFileSync(rulesPath, next.rulesText);

    console.log('\nFertig. Diese zwei Dateien haben jetzt den neuen Hash:');
    console.log('  public/data/club-config.json');
    console.log('  firestore.rules\n');
    console.log('So geht es weiter:');
    console.log('  1. Notieren Sie die PIN. Aus den Dateien kann sie niemand zurückrechnen.');
    console.log('  2. Kopieren Sie den Inhalt von firestore.rules in die Firebase Console');
    console.log('     (Firestore Database, Reiter „Regeln“) und klicken Sie auf „Veröffentlichen“.');
    console.log('  3. Übertragen Sie beide Dateien mit git push auf GitHub.');
    console.log('  4. Geben Sie die PIN den Mannschaftsführern. Jedes Handy fragt einmal danach.');
  } catch (error) {
    console.error(`\nFehler: ${error.message}`);
    process.exitCode = 1;
  } finally {
    terminal.close();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}

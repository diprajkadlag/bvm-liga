import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { stripVTControlCharacters } from 'node:util';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  findWeakness,
  suggestCode,
  // @ts-expect-error ESM Node script without .d.ts declaration
} from '../../scripts/hash-pin.mjs';
import { ClubConfigSchema } from '../domain/schemas';
import { normalizeCaptainCode } from '../services/auth/captainCode';
import { verifyCaptainPinWithToken } from '../services/auth/pinAuth';

const CONFIG = 'public/data/club-config.json';
const RULES = 'firestore.rules';
/** The script and all files that it reads. Each test works in a copy of them. */
const FILES = [
  CONFIG,
  RULES,
  'package.json',
  'scripts/hash-pin.mjs',
  'src/services/auth/captainCode.ts',
  'src/utils/sha256.ts',
];
/** Node sees a pipe here. With this start it types on the screen as in a real terminal. */
const AS_TERMINAL =
  'data:text/javascript,process.stdin.isTTY=true;process.stdin.setRawMode=()=>process.stdin';

const QUESTION = /(?:für den Vorschlag|noch einmal eintippen): /g;

let folder: string;
let script: ChildProcess | undefined;
const read = (relPath: string) =>
  fs.readFileSync(path.join(folder, relPath), 'utf8');
const readConfig = () => ClubConfigSchema.parse(JSON.parse(read(CONFIG)));
const hashesIn = (text: string) => text.match(/\b[a-f0-9]{64}\b/g) ?? [];

/** Runs the script and answers its questions one after the other, as a person does. */
function runScript(...answers: string[]) {
  return new Promise<{ exitCode: number | null; screen: string }>((resolve) => {
    const child = spawn(
      process.execPath,
      ['--import', AS_TERMINAL, 'scripts/hash-pin.mjs'],
      { cwd: folder },
    );
    script = child;
    let screen = '';
    let given = 0;
    const show = (chunk: Buffer) => {
      screen += stripVTControlCharacters(chunk.toString('utf8'));
      const asked = screen.match(QUESTION)?.length ?? 0;
      if (asked > given && given < answers.length) {
        child.stdin.write(`${answers[given++]}\r`);
      }
    };
    child.stdout.on('data', show);
    child.stderr.on('data', show);
    child.on('close', (exitCode) => resolve({ exitCode, screen }));
  });
}

/** All places on the disk and on the screen where one of the spellings stands. */
function findCode(code: string, screen = ''): string[] {
  const texts = fs
    .readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .filter((name) => fs.statSync(path.join(folder, name)).isFile())
    .map((name): [string, string] => [name, read(name)]);
  return [...texts, ['screen', screen] as const]
    .filter(([, text]) =>
      normalizeCaptainCode(text).includes(normalizeCaptainCode(code)),
    )
    .map(([place]) => place);
}

beforeEach(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'bvm-hash-pin-'));
  for (const file of FILES) {
    fs.mkdirSync(path.join(folder, path.dirname(file)), { recursive: true });
    fs.copyFileSync(path.resolve(process.cwd(), file), path.join(folder, file));
  }
});

afterEach(() => {
  script?.kill(); // Only after a failed test: the script still waits for an answer
  fs.rmSync(folder, { recursive: true, force: true, maxRetries: 10 });
});

describe('npm run hash-pin', () => {
  it('writes one new hash into both files, and the PIN nowhere', async () => {
    const config = readConfig();
    config.pinAuth.teamPinHashes = { 'bvm-7': 'a'.repeat(64) };
    fs.writeFileSync(path.join(folder, CONFIG), JSON.stringify(config));
    const rules = read(RULES);

    const pin = 'Feder-Ball 47 Halle';
    const { exitCode, screen } = await runScript(pin, 'federball47halle');
    expect(screen).toContain('Fertig.');
    expect(exitCode).toBe(0);

    const next = readConfig();
    const { defaultPinHash, salt } = next.pinAuth;
    expect(defaultPinHash).not.toBe(config.pinAuth.defaultPinHash);
    expect(salt).toMatch(/^[a-f0-9]{32}$/);
    expect(next).toEqual({
      ...config,
      pinAuth: {
        algorithm: 'sha256',
        salt,
        iterations: 600_000,
        defaultPinHash,
        digitsOnly: false,
      },
    });
    // Only the hash changes in the rules
    expect(hashesIn(read(RULES))).toEqual([defaultPinHash]);
    expect(read(RULES)).toBe(
      rules.replace(hashesIn(rules)[0]!, defaultPinHash),
    );

    expect(await verifyCaptainPinWithToken(pin, next)).not.toBeNull();
    expect(await verifyCaptainPinWithToken('2026', next)).toBeNull();
    expect(findCode(pin, screen)).toEqual([]);
  });

  it('takes its own suggestion after Enter and shows it only on the screen', async () => {
    const { exitCode, screen } = await runScript('');
    expect(exitCode).toBe(0);
    const suggestion = /Vorschlag: (\S+)/.exec(screen)![1]!;
    expect(
      await verifyCaptainPinWithToken(suggestion, readConfig()),
    ).not.toBeNull();
    expect(findCode(suggestion, screen)).toEqual(['screen']);
  });

  it('gives a new salt and a new hash also for the same PIN', async () => {
    await runScript('482915067384', '482915067384');
    const first = readConfig().pinAuth;
    await runScript('482915067384', '482915067384');
    const second = readConfig().pinAuth;
    expect(second.salt).not.toBe(first.salt);
    expect(second.defaultPinHash).not.toBe(first.defaultPinHash);
    // The phone shows the number keys for this PIN
    expect(second.digitsOnly).toBe(true);
  });

  it.each([
    ['a weak PIN', ['2026'], 'mindestens 10 Zeichen'],
    ['two different PINs', ['federball47halle', 'federball47hallo'], 'verschieden'],
  ])('changes no file after %s', async (_, answers, message) => {
    const before = [read(CONFIG), read(RULES)];
    const { exitCode, screen } = await runScript(...answers);
    expect(screen).toContain('Fehler:');
    expect(screen).toContain(message);
    expect(exitCode).toBe(1);
    expect([read(CONFIG), read(RULES)]).toEqual(before);
  });

  it('changes no file when the line for the hash is missing in the rules', async () => {
    const rules = read(RULES).replace(hashesIn(read(RULES))[0]!, 'x');
    fs.writeFileSync(path.join(folder, RULES), rules);
    const config = read(CONFIG);
    const { exitCode, screen } = await runScript('');
    expect(screen).toContain('captainTokenHashes');
    expect(exitCode).toBe(1);
    expect([read(CONFIG), read(RULES)]).toEqual([config, rules]);
  });
});

describe('the strength of a PIN', () => {
  it.each([
    ['2026', 'mindestens 10 Zeichen'],
    ['a-b c-d e-f g-h i', 'mindestens 10 Zeichen'], // 9 letters
    ['12345678901', 'mindestens 12 Ziffern'],
    ['1234 5678 901', 'mindestens 12 Ziffern'],
    ['aaaa-bbbb-cccc', 'zu wenige verschiedene Zeichen'],
    ['202620262026', 'zu wenige verschiedene Zeichen'],
  ])('refuses "%s"', (pin, reason) => {
    expect(findWeakness(pin)).toContain(reason);
  });

  it('accepts long PINs and each suggestion of the script', () => {
    expect(findWeakness('482915067384')).toBeNull();
    expect(findWeakness('Feder-Ball 47 Halle')).toBeNull();
    const suggestions = Array.from({ length: 200 }, () => suggestCode() as string);
    expect(new Set(suggestions).size).toBe(200);
    for (const pin of suggestions) {
      // No i, l, o, 0 and 1: they look alike on a phone
      expect(pin).toMatch(/^[a-hjkmnp-z2-9]{4}(-[a-hjkmnp-z2-9]{4}){2}$/);
      expect(findWeakness(pin), pin).toBeNull();
    }
  });
});

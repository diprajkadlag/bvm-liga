#!/usr/bin/env node
/**
 * Checks `firestore.rules` against the local Firestore emulator.
 *
 * The script talks to 127.0.0.1 only. It never opens the live database.
 *
 *   1. Start the emulator (Java 11 or newer):
 *      java -jar cloud-firestore-emulator-v1.19.8.jar --host 127.0.0.1 --port 8787
 *   2. node scripts/test-firestore-rules.mjs [--port 8787] [--rules firestore.rules]
 */
import { createHash, pbkdf2Sync, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const at = args.indexOf(`--${name}`);
  return at === -1 ? fallback : args[at + 1];
};
const port = Number(option('port', '8787'));
const rulesFile = option('rules', 'firestore.rules');
const project = 'demo-bvm';
const host = `http://127.0.0.1:${port}`;
const documents = `projects/${project}/databases/(default)/documents`;

const sha256 = (text) => createHash('sha256').update(text, 'utf8').digest('hex');

/** The rules of the repository, but with the hash of a token that only this test knows. */
const TEST_TOKEN = pbkdf2Sync('nur-fuer-den-test', 'test', 1000, 32, 'sha256').toString('hex');
const sourceRules = readFileSync(rulesFile, 'utf8');
const publicHashes = [...new Set(sourceRules.match(/\b[a-f0-9]{64}\b/g) ?? [])];
const testedRules = publicHashes.reduce(
  (text, hash, index) => (index === 0 ? text.replaceAll(hash, sha256(TEST_TOKEN)) : text),
  sourceRules,
);

const toValue = (value) => {
  if (value === null) return { nullValue: null };
  if (value instanceof Date) return { timestampValue: value.toISOString() };
  if (typeof value === 'string') return { stringValue: value };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') {
    return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  }
  if (Array.isArray(value)) return { arrayValue: { values: value.map(toValue) } };
  return { mapValue: { fields: toFields(value) } };
};
const toFields = (object) =>
  Object.fromEntries(Object.entries(object).map(([key, value]) => [key, toValue(value)]));

const set = (path, data) => ({ update: { name: `${documents}/${path}`, fields: toFields(data) } });
const merge = (path, data) => ({
  ...set(path, data),
  updateMask: { fieldPaths: Object.keys(data) },
});
const remove = (path) => ({ delete: `${documents}/${path}` });
/** The app writes the server time with each match. */
const setWithServerTime = (path, data) => ({
  ...set(path, data),
  updateTransforms: [{ fieldPath: 'savedAt', setToServerValue: 'REQUEST_TIME' }],
});

async function commit(writes, asOwner = false) {
  const response = await fetch(`${host}/v1/${documents}:commit`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(asOwner ? { authorization: 'Bearer owner' } : {}),
    },
    body: JSON.stringify({ writes }),
  });
  if (response.status === 200) return 'allowed';
  if (response.status === 403) return 'denied';
  return `error ${response.status}: ${(await response.text()).slice(0, 300)}`;
}

async function read(path) {
  const response = await fetch(`${host}/v1/${documents}/${path}`);
  if (response.status === 200 || response.status === 404) return 'allowed';
  if (response.status === 403) return 'denied';
  return `error ${response.status}: ${(await response.text()).slice(0, 300)}`;
}

const seed = async (path, data) => {
  const result = await commit([set(path, data)], true);
  if (result !== 'allowed') throw new Error(`Cannot prepare ${path}: ${result}`);
};

const loadRules = async (content) => {
  const response = await fetch(`${host}/emulator/v1/projects/${project}:securityRules`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ rules: { files: [{ name: 'firestore.rules', content }] } }),
  });
  const text = await response.text();
  if (!response.ok || /"severity":\s*"ERROR"/.test(text)) {
    throw new Error(`The rules do not load: ${text}`);
  }
  return text;
};
const clearDatabase = () =>
  fetch(`${host}/emulator/v1/projects/${project}/databases/(default)/documents`, {
    method: 'DELETE',
  });

const NOW = '2026-12-28T12:00:00.000Z';
const nonce = () => randomBytes(12).toString('hex');
const TIE = '2026-27-bvm-7-m3800';
const tiePath = `seasons/2026-27/ties/${TIE}`;
const guestPath = `seasons/2026-27/guestLineups/${TIE}`;
const tokenKey = `2026-27__${TIE}`;
const GUEST_TOKEN = 'gast1234TOKEN';

const tie = (more = {}) => ({
  id: TIE,
  season: '2026/27',
  teamId: 'bvm-7',
  category: 'senioren',
  matchday: 1,
  scheduledAt: '2027-01-09T17:00:00+01:00',
  isHome: false,
  homeTeamName: 'TBD Osterfeld 2',
  awayTeamName: '1. BV Mülheim 7',
  opponentName: 'TBD Osterfeld 2',
  venueId: 'v1',
  status: 'live',
  revision: 1,
  updatedAt: NOW,
  lockedByCaptain: true,
  guestLineupEnabled: false,
  disciplines: { '1HD': { code: '1HD', homePlayers: ['A', 'B'], awayPlayers: ['C', 'D'] } },
  changedAt: { status: NOW, '1HD.homePlayers': NOW },
  ...more,
});

/** All 7 games with names and the most sets that are possible */
const BUNDESLIGA_GAMES = ['1HD', '2HD', 'DD', '1HE', '2HE', 'DE', 'GD'];
const BUNDESLIGA = {
  disciplines: Object.fromEntries(
    BUNDESLIGA_GAMES.map((code) => [
      code,
      {
        code,
        format: 'bl-7-11',
        homePlayers: ['A', 'B'],
        awayPlayers: ['C', 'D'],
        sets: Array.from({ length: 5 }, () => ({ home: 15, away: 14 })),
        outcome: 'pending',
        note: 'Text',
        court: 1,
      },
    ]),
  ),
  changedAt: Object.fromEntries(
    BUNDESLIGA_GAMES.flatMap((code) =>
      ['homePlayers', 'awayPlayers', 'result', 'court', 'note'].map((part) => [`${code}.${part}`, NOW]),
    ),
  ),
};

/** A write of a captain: the proof and the document in one step. */
const asCaptain = (
  path,
  data,
  {
    token = TEST_TOKEN,
    target = path,
    proof = nonce(),
    mode = path.includes('/ties/') ? setWithServerTime : set,
  } = {},
) => [
  set(`private_auth/${proof}`, { pinToken: token, targetPath: target, ts: NOW }),
  mode(path, { ...data, authNonce: proof }),
];
/** A write of the opponent with the link that the captain sent. */
const asGuest = (data = {}, { token = GUEST_TOKEN, key = tokenKey, proof = nonce(), path = guestPath } = {}) => [
  set(`private_guest_proofs/${proof}`, { guestToken: token, tokenKey: key, ts: NOW }),
  set(path, {
    tieId: TIE,
    season: '2026/27',
    lineup: { '1HD': ['Gast Eins', 'Gast Zwei'] },
    updatedAt: NOW,
    guestNonce: proof,
    ...data,
  }),
];
const feedback = (id, more = {}) =>
  set(`feedback/${id}`, {
    id,
    authorName: 'Max',
    category: 'bug',
    message: 'Ein Hinweis',
    status: 'open',
    createdAt: NOW,
    ...more,
  });
const openGuestLink = () =>
  seed(`private_guest_tokens/${tokenKey}`, { token: GUEST_TOKEN, active: true, authNonce: 'x', updatedAt: NOW });

const cases = [
  // Reading
  ['Everybody reads the results', 'allowed', () => read('seasons/2026-27/ties?pageSize=5')],
  ['Everybody reads the results of the archive', 'allowed', () => read('seasons/2025-26/ties?pageSize=5')],
  ['Everybody reads the line-up of a guest', 'allowed', () => read(guestPath)],
  ['Everybody reads the feedback', 'allowed', () => read('feedback?pageSize=5')],
  ['Nobody reads the proofs of captains', 'denied', () => read('private_auth?pageSize=5')],
  ['Nobody reads one proof', 'denied', () => read('private_auth/abcdefghijklmnop')],
  ['Nobody reads the proofs of guests', 'denied', () => read('private_guest_proofs?pageSize=5')],
  ['Nobody reads the guest links', 'denied', () => read(`private_guest_tokens/${tokenKey}`)],
  ['Nobody reads the settings', 'denied', () => read('config/access')],
  ['Nobody reads the old collection', 'denied', () => read('ties?pageSize=5')],
  ['Nobody reads an unknown collection', 'denied', () => read('other/x')],

  // Writing as a captain
  ['A captain saves a whole match', 'allowed', () => commit(asCaptain(tiePath, tie()))],
  ['A captain changes a stored match', 'allowed', async () => {
    await seed(tiePath, tie());
    return commit(asCaptain(tiePath, tie({ revision: 2, disciplines: { DD: { code: 'DD' } } })));
  }],
  ['A captain saves the line-up of a Bundesliga match with 7 games', 'allowed', () =>
    commit(asCaptain(tiePath, tie(BUNDESLIGA)))],
  ['A captain replaces an old document with extra fields', 'allowed', async () => {
    await seed(tiePath, tie({ pinToken: 'old', guestLineupToken: 'old' }));
    return commit(asCaptain(tiePath, tie({ revision: 3 })));
  }],
  ['Without a proof nothing is saved', 'denied', () => commit([setWithServerTime(tiePath, tie())])],
  ['A name of a proof without the proof is not enough', 'denied', () =>
    commit([setWithServerTime(tiePath, tie({ authNonce: nonce() }))])],
  ['The public hash from club-config.json does not open the database', 'denied', () =>
    commit(asCaptain(tiePath, tie(), { token: sha256(TEST_TOKEN) }))],
  ['A wrong token does not open the database', 'denied', () => commit(asCaptain(tiePath, tie(), { token: 'a'.repeat(64) }))],
  ['An empty token does not open the database', 'denied', () => commit(asCaptain(tiePath, tie(), { token: '' }))],
  ['A token in capital letters is another token', 'denied', () => commit(asCaptain(tiePath, tie(), { token: TEST_TOKEN.toUpperCase() }))],
  ['A used proof does not work again', 'denied', async () => {
    const used = nonce();
    await seed(`private_auth/${used}`, { pinToken: TEST_TOKEN, targetPath: tiePath, ts: NOW });
    return commit([setWithServerTime(tiePath, tie({ authNonce: used }))]);
  }],
  ['A proof for one match does not open another match', 'denied', () =>
    commit(asCaptain(tiePath, tie(), { target: 'seasons/2026-27/ties/other' }))],
  ['The archive stays closed', 'denied', () => commit(asCaptain(`seasons/2025-26/ties/${TIE}`, tie()))],
  ['The id must fit the name of the document', 'denied', () => commit(asCaptain(tiePath, tie({ id: 'other' })))],
  ['An unknown field is refused', 'denied', () => commit(asCaptain(tiePath, tie({ extra: 1 })))],
  ['The token never stands in a public document', 'denied', () => commit(asCaptain(tiePath, tie({ pinToken: TEST_TOKEN })))],
  ['A guest link never stands in a public document', 'denied', () => commit(asCaptain(tiePath, tie({ guestLineupToken: 'abcdefgh' })))],
  ['An unknown status is refused', 'denied', () => commit(asCaptain(tiePath, tie({ status: 'hacked' })))],
  ['A name with more than 120 letters is refused', 'denied', () => commit(asCaptain(tiePath, tie({ homeTeamName: 'x'.repeat(121) })))],
  ['Nobody deletes a match', 'denied', async () => {
    await seed(tiePath, tie());
    return commit([remove(tiePath)]);
  }],

  // The time of each entry (`changedAt`) and the time of the server (`savedAt`)
  ['A captain resets a match', 'allowed', async () => {
    await seed(tiePath, tie({ revision: 4 }));
    return commit(asCaptain(tiePath, tie({ revision: 5, status: 'scheduled', disciplines: {}, changedAt: { reset: NOW } })));
  }],
  ['A captain saves a match and opens the guest link in one step', 'allowed', () =>
    commit([
      ...asCaptain(tiePath, tie({ guestLineupEnabled: true, changedAt: { guestLink: NOW } })),
      ...asCaptain(`private_guest_tokens/${tokenKey}`, { token: GUEST_TOKEN, active: true, updatedAt: NOW }),
    ])],
  ['The time of a phone does not count as the time of the server', 'denied', () =>
    commit(asCaptain(tiePath, tie({ savedAt: new Date(NOW) }), { mode: set }))],
  ['A match without the time of the server is refused', 'denied', () => commit(asCaptain(tiePath, tie(), { mode: set }))],
  ['A change without the time of the server is refused', 'denied', async () => {
    await commit(asCaptain(tiePath, tie()));
    return commit(asCaptain(tiePath, tie({ revision: 2 }), { mode: merge }));
  }],
  ['A match without the times of the entries is refused', 'denied', () => {
    const { changedAt: _times, ...old } = tie();
    return commit(asCaptain(tiePath, old));
  }],
  ['The times of the entries must be a list of names and times', 'denied', () => commit(asCaptain(tiePath, tie({ changedAt: NOW })))],
  ['More than 80 times are refused', 'denied', () =>
    commit(asCaptain(tiePath, tie({ changedAt: Object.fromEntries(Array.from({ length: 81 }, (_, i) => [`x${i}`, NOW])) })))],

  // The link for the opponent
  ['A captain opens a guest link', 'allowed', () =>
    commit(asCaptain(`private_guest_tokens/${tokenKey}`, { token: GUEST_TOKEN, active: true, updatedAt: NOW }))],
  ['A captain closes a guest link', 'allowed', async () => {
    await openGuestLink();
    return commit(asCaptain(`private_guest_tokens/${tokenKey}`, { token: null, active: false, updatedAt: NOW }));
  }],
  ['Nobody else opens a guest link', 'denied', () =>
    commit([set(`private_guest_tokens/${tokenKey}`, { token: GUEST_TOKEN, active: true, updatedAt: NOW })])],
  ['A guest with the link sends the line-up', 'allowed', async () => {
    await openGuestLink();
    return commit(asGuest());
  }],
  ['A guest sends the line-up a second time', 'allowed', async () => {
    await openGuestLink();
    await commit(asGuest());
    return commit(asGuest({ submittedBy: 'Gast', updatedAt: '2026-12-28T12:01:00.000Z' }));
  }],
  ['A guest whose clock is one hour fast sends the line-up', 'allowed', async () => {
    await openGuestLink();
    return commit(asGuest({ updatedAt: new Date(Date.now() + 3_600_000).toISOString() }));
  }],
  ['A line-up with a time far in the future is refused', 'denied', async () => {
    await openGuestLink();
    return commit(asGuest({ updatedAt: new Date(Date.now() + 3 * 86_400_000).toISOString() }));
  }],
  ['A line-up of the year 9999 is refused', 'denied', async () => {
    await openGuestLink();
    return commit(asGuest({ updatedAt: '9999-12-31T00:00:00.000Z' }));
  }],
  ['A line-up of the year 10000 is refused', 'denied', async () => {
    await openGuestLink();
    return commit(asGuest({ updatedAt: '+010000-01-01T00:00:00.000Z' }));
  }],
  ['A guest without a link is refused', 'denied', () => commit(asGuest())],
  ['A guest with a wrong link is refused', 'denied', async () => {
    await openGuestLink();
    return commit(asGuest({}, { token: 'falsch12345' }));
  }],
  ['A closed link is refused', 'denied', async () => {
    await seed(`private_guest_tokens/${tokenKey}`, { token: GUEST_TOKEN, active: false, authNonce: 'x', updatedAt: NOW });
    return commit(asGuest());
  }],
  ['A link of one match does not open another match', 'denied', async () => {
    await openGuestLink();
    return commit(asGuest({ tieId: 'other' }, { path: 'seasons/2026-27/guestLineups/other' }));
  }],
  ['After the end of the match the link is closed', 'denied', async () => {
    await openGuestLink();
    await seed(tiePath, tie({ status: 'completed' }));
    return commit(asGuest());
  }],
  ['A guest cannot write a result', 'denied', async () => {
    await openGuestLink();
    const [proof] = asGuest();
    return commit([proof, setWithServerTime(tiePath, tie({ guestNonce: 'x' }))]);
  }],
  ['A guest link never stands in the public line-up', 'denied', async () => {
    await openGuestLink();
    return commit(asGuest({ guestToken: GUEST_TOKEN }));
  }],
  ['A stranger cannot fill the database with proofs of guests', 'denied', () =>
    commit([set(`private_guest_proofs/${nonce()}`, { guestToken: 'irgendwas', tokenKey, ts: NOW })])],
  ['A captain empties the line-up of a guest', 'allowed', async () => {
    await openGuestLink();
    await commit(asGuest());
    return commit(asCaptain(guestPath, { tieId: TIE, season: '2026/27', lineup: {}, updatedAt: NOW }));
  }],

  // Feedback
  ['Everybody writes feedback', 'allowed', () => commit([feedback('fb-1')])],
  ['Feedback with an area', 'allowed', () => commit([feedback('fb-2', { area: 'Live' })])],
  ['Feedback without a text is refused', 'denied', () => commit([feedback('fb-3', { message: '' })])],
  ['Feedback with more than 1200 letters is refused', 'denied', () => commit([feedback('fb-4', { message: 'x'.repeat(1201) })])],
  ['Feedback is always new and open', 'denied', () => commit([feedback('fb-5', { status: 'done' })])],
  ['A captain changes the status of feedback', 'allowed', async () => {
    await seed('feedback/fb-6', { id: 'fb-6', authorName: 'Max', category: 'bug', message: 'Text', status: 'open', createdAt: NOW });
    return commit(asCaptain('feedback/fb-6', { status: 'done', updatedAt: NOW }, { mode: merge }));
  }],
  ['A captain cannot change the text of feedback', 'denied', async () => {
    await seed('feedback/fb-7', { id: 'fb-7', authorName: 'Max', category: 'bug', message: 'Text', status: 'open', createdAt: NOW });
    return commit(asCaptain('feedback/fb-7', { message: 'anders', updatedAt: NOW }, { mode: merge }));
  }],
  ['A visitor cannot change the status of feedback', 'denied', async () => {
    await seed('feedback/fb-8', { id: 'fb-8', authorName: 'Max', category: 'bug', message: 'Text', status: 'open', createdAt: NOW });
    return commit([merge('feedback/fb-8', { status: 'done', updatedAt: NOW })]);
  }],
  ['Nobody writes the settings', 'denied', () => commit([set('config/access', { pinHash: 'x' })])],
];

await loadRules(testedRules);
let failed = 0;
for (const [name, expected, run] of cases) {
  await clearDatabase();
  const actual = await run();
  if (actual !== expected) {
    failed += 1;
    console.log(`FAIL  ${name}\n      expected: ${expected}, result: ${actual}`);
  } else if (args.includes('--verbose')) {
    console.log(`ok    ${name} (${actual})`);
  }
}
await clearDatabase();
await loadRules(sourceRules);
console.log(`${cases.length - failed} of ${cases.length} checks passed (${rulesFile})`);
process.exitCode = failed === 0 ? 0 : 1;

import type { ClubConfig } from '../../types/domain';

const SESSION_KEY = 'bvm_liga_captain_session_v1';
const DEVICE_TOKEN_KEY = 'bvm_liga_captain_device_v1';

/**
 * Minimal pure-TS SHA-256 fallback used only when `crypto.subtle` is unavailable
 * (e.g., plain HTTP LAN testing on a smartphone inside a sports hall).
 */
function sha256Fallback(message: string): string {
  const bytes = new TextEncoder().encode(message);
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
    0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
    0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
    0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
    0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
    0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
    0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
    0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
    0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);

  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);

  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const W = new Uint32Array(64);
  const rotr = (n: number, b: number) => (n >>> b) | (n << (32 - b));

  for (let i = 0; i < paddedLen; i += 64) {
    for (let t = 0; t < 16; t++) {
      W[t] = view.getUint32(i + t * 4, false);
    }
    for (let t = 16; t < 64; t++) {
      const w15 = W[t - 15]!;
      const w2 = W[t - 2]!;
      const s0 = rotr(w15, 7) ^ rotr(w15, 18) ^ (w15 >>> 3);
      const s1 = rotr(w2, 17) ^ rotr(w2, 19) ^ (w2 >>> 10);
      W[t] = (W[t - 16]! + s0 + W[t - 7]! + s1) >>> 0;
    }

    let a = H[0]!;
    let b = H[1]!;
    let c = H[2]!;
    let d = H[3]!;
    let e = H[4]!;
    let f = H[5]!;
    let g = H[6]!;
    let h = H[7]!;

    for (let t = 0; t < 64; t++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[t]! + W[t]!) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    H[0] = (H[0]! + a) >>> 0;
    H[1] = (H[1]! + b) >>> 0;
    H[2] = (H[2]! + c) >>> 0;
    H[3] = (H[3]! + d) >>> 0;
    H[4] = (H[4]! + e) >>> 0;
    H[5] = (H[5]! + f) >>> 0;
    H[6] = (H[6]! + g) >>> 0;
    H[7] = (H[7]! + h) >>> 0;
  }

  return Array.from(H)
    .map((word) => word.toString(16).padStart(8, '0'))
    .join('');
}

export async function hashPin(pin: string, salt: string): Promise<string> {
  const input = `${salt}:${pin.trim()}`;
  if (
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.subtle !== 'undefined'
  ) {
    const buffer = await globalThis.crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(input),
    );
    return Array.from(new Uint8Array(buffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return sha256Fallback(input);
}

/**
 * Constant-time hex comparison to avoid trivial timing leaks.
 */
function safeEqualHex(a: string, b: string): boolean {
  const na = a.toLowerCase();
  const nb = b.toLowerCase();
  if (na.length !== nb.length) return false;
  let diff = 0;
  for (let i = 0; i < na.length; i++) {
    diff |= na.charCodeAt(i) ^ nb.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Verifies the entered PIN via SHA-256 hash comparison (never plaintext) and
 * returns the matched hex hash token for Firestore write-rule validation.
 */
export async function verifyCaptainPinWithToken(
  pin: string,
  config: ClubConfig,
  teamId?: string,
): Promise<string | null> {
  const trimmed = pin.trim();
  if (!trimmed) return null;
  const computed = await hashPin(trimmed, config.pinAuth.salt);
  const teamHash = teamId ? config.pinAuth.teamPinHashes?.[teamId] : undefined;
  if (teamHash && safeEqualHex(computed, teamHash)) {
    return computed;
  }
  if (safeEqualHex(computed, config.pinAuth.defaultPinHash)) {
    return computed;
  }
  return null;
}

export async function verifyCaptainPin(
  pin: string,
  config: ClubConfig,
  teamId?: string,
): Promise<boolean> {
  return (await verifyCaptainPinWithToken(pin, config, teamId)) !== null;
}

function readStoredTokenFrom(storage: Storage): string | null {
  try {
    const raw = storage.getItem(SESSION_KEY) ?? storage.getItem(DEVICE_TOKEN_KEY);
    if (!raw) return null;
    if (raw === 'unlocked') return null;
    if (/^[a-f0-9]{64}$/i.test(raw)) return raw;
    return null;
  } catch {
    return null;
  }
}

export function getStoredCaptainPinToken(): string | null {
  try {
    const fromSession =
      typeof sessionStorage !== 'undefined'
        ? readStoredTokenFrom(sessionStorage)
        : null;
    if (fromSession) return fromSession;
    return typeof localStorage !== 'undefined'
      ? readStoredTokenFrom(localStorage)
      : null;
  } catch {
    return null;
  }
}

export function hasStoredCaptainPinToken(): boolean {
  return Boolean(getStoredCaptainPinToken());
}

export function isCaptainSessionUnlocked(): boolean {
  try {
    const sessVal =
      typeof sessionStorage !== 'undefined'
        ? sessionStorage.getItem(SESSION_KEY)
        : null;
    if (sessVal === 'unlocked' || (sessVal && /^[a-f0-9]{64}$/i.test(sessVal))) {
      return true;
    }
    const devVal =
      typeof localStorage !== 'undefined'
        ? localStorage.getItem(DEVICE_TOKEN_KEY)
        : null;
    return devVal === 'unlocked' || Boolean(devVal && /^[a-f0-9]{64}$/i.test(devVal));
  } catch {
    return false;
  }
}

export function setCaptainSessionUnlocked(
  unlocked: boolean,
  options?: { rememberDevice?: boolean; pinToken?: string },
): void {
  try {
    if (unlocked) {
      const value =
        options?.pinToken && /^[a-f0-9]{64}$/i.test(options.pinToken)
          ? options.pinToken
          : 'unlocked';
      sessionStorage.setItem(SESSION_KEY, value);
      if (options?.rememberDevice) {
        localStorage.setItem(DEVICE_TOKEN_KEY, value);
      } else {
        localStorage.removeItem(DEVICE_TOKEN_KEY);
      }
    } else {
      sessionStorage.removeItem(SESSION_KEY);
      localStorage.removeItem(DEVICE_TOKEN_KEY);
    }
  } catch {
    // Ignore storage errors in restricted browsing contexts
  }
}

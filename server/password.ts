/**
 * Password hashing with PBKDF2-SHA256 (WebCrypto: Workers and Node 22).
 * Iterations are stored per account, so they can be raised later without
 * breaking existing logins (accounts are re-hashed on their next login).
 *
 * 20 000 iterations keeps a login inside the Workers Free CPU budget (10 ms).
 * On a paid plan raise PASSWORD_ITERATIONS (Workers caps PBKDF2 at 100 000).
 */
export const PASSWORD_ITERATIONS = 20_000;

const enc = new TextEncoder();

export function toHex(bytes: ArrayBuffer | Uint8Array): string {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let out = '';
  for (const x of b) out += x.toString(16).padStart(2, '0');
  return out;
}

export function randomHex(bytes: number): string {
  const b = new Uint8Array(bytes);
  crypto.getRandomValues(b);
  return toHex(b);
}

export async function hashPassword(password: string, saltHex: string, iterations: number): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const salt = hexToBytes(saltHex);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
  return toHex(bits);
}

export async function newPasswordHash(password: string): Promise<{ hash: string; salt: string; iterations: number }> {
  const salt = randomHex(16);
  return { hash: await hashPassword(password, salt, PASSWORD_ITERATIONS), salt, iterations: PASSWORD_ITERATIONS };
}

export async function sha256Hex(text: string): Promise<string> {
  return toHex(await crypto.subtle.digest('SHA-256', enc.encode(text)));
}

/** Compares two strings without leaking where they differ (hashes both first). */
export async function safeEqual(a: string, b: string): Promise<boolean> {
  const [ha, hb] = await Promise.all([sha256Hex(a), sha256Hex(b)]);
  let diff = 0;
  for (let i = 0; i < ha.length; i++) diff |= ha.charCodeAt(i) ^ hb.charCodeAt(i);
  return diff === 0 && a.length === b.length;
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(new ArrayBuffer(hex.length / 2));
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

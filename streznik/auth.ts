/** Gesla (PBKDF2-SHA256) in podpisan sejni piškotek, samo z Web Crypto, da tečeta v Cloudflare Workers in v Node. */
const enc = new TextEncoder();
const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b)));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const b64url = (b: ArrayBuffer | Uint8Array) => b64(b).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64url = (s: string) => unb64(s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (s.length % 4)) % 4));

/** 40.000 ponovitev porabi okoli 7 ms procesorja, kar je pod mejo brezplačnega Workerja (10 ms); poskuse omejuje zaklep računa. */
export const ITERATIONS = 40_000;

async function derive(pw: string, salt: Uint8Array, iterations: number) {
  const key = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256));
}

function same(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}

export async function hashPassword(pw: string, iterations = ITERATIONS) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${iterations}$${b64(salt)}$${b64(await derive(pw, salt, iterations))}`;
}

export async function verifyPassword(pw: string, stored: string) {
  const [alg, it, s, h] = stored.split("$");
  const n = Number(it);
  if (alg !== "pbkdf2" || !s || !h || !(n > 0 && n <= 100_000)) return false;
  return same(await derive(pw, unb64(s), n), unb64(h));
}

export type Session = { email: string; role: "admin" | "editor"; exp: number };

async function hmac(secret: string, data: string) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
}

export async function signSession(s: Session, secret: string) {
  const payload = b64url(enc.encode(JSON.stringify(s)));
  return `${payload}.${b64url(await hmac(secret, payload))}`;
}

export async function readSession(token: string | undefined, secret: string, now = Date.now()): Promise<Session | null> {
  if (!token) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  try {
    if (!same(unb64url(sig), await hmac(secret, payload))) return null;
    const s = JSON.parse(new TextDecoder().decode(unb64url(payload))) as Session;
    return s.exp > now ? s : null;
  } catch {
    return null;
  }
}

export function cookie(header: string | null, name: string) {
  for (const part of (header ?? "").split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return undefined;
}

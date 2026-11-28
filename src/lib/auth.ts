import "server-only";
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { sql } from "./db";

const COOKIE = "adn_admin";
const MAX_AGE = 60 * 60 * 12; // 12 ur

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) {
    if (process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET mora imeti vsaj 32 znakov");
    return "razvojni-kljuc-ki-ni-za-produkcijo-0000";
  }
  return s;
}

export function hashPassword(pw: string) {
  const salt = randomBytes(16);
  const hash = scryptSync(pw, salt, 64);
  return `scrypt$${salt.toString("base64")}$${hash.toString("base64")}`;
}

export function verifyPassword(pw: string, stored: string) {
  const [alg, s, h] = stored.split("$");
  if (alg !== "scrypt" || !s || !h) return false;
  const expected = Buffer.from(h, "base64");
  const got = scryptSync(pw, Buffer.from(s, "base64"), expected.length);
  return timingSafeEqual(expected, got);
}

const sign = (payload: string) => createHmac("sha256", secret()).update(payload).digest("base64url");

export type Session = { email: string; role: "admin" | "editor" };

export async function createSession(s: Session) {
  const payload = Buffer.from(JSON.stringify({ ...s, exp: Date.now() + MAX_AGE * 1000 })).toString("base64url");
  (await cookies()).set(COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: MAX_AGE,
  });
}

export async function destroySession() {
  (await cookies()).delete(COOKIE);
}

export async function getSession(): Promise<Session | null> {
  const v = (await cookies()).get(COOKIE)?.value;
  if (!v) return null;
  const [payload, sig] = v.split(".");
  if (!payload || !sig) return null;
  const a = Buffer.from(sig);
  const b = Buffer.from(sign(payload));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  const data = JSON.parse(Buffer.from(payload, "base64url").toString());
  if (data.exp < Date.now()) return null;
  return { email: data.email, role: data.role };
}

export async function requireAdmin(role: "admin" | "editor" = "editor"): Promise<Session> {
  const s = await getSession();
  if (!s) redirect("/admin/prijava");
  if (role === "admin" && s.role !== "admin") redirect("/admin?napaka=pravice");
  return s;
}

export async function login(email: string, password: string): Promise<Session | null> {
  const [u] = await sql`select email, password_hash, role from admin_users where lower(email) = lower(${email})`;
  if (!u || !verifyPassword(password, u.password_hash)) return null;
  return { email: u.email, role: u.role };
}

export async function audit(actor: string, entity: string, entityId: string | number, action: string, before: unknown, after: unknown) {
  await sql`insert into audit_log (actor, entity, entity_id, action, before, after)
    values (${actor}, ${entity}, ${String(entityId)}, ${action},
      ${before ? sql.json(before as never) : null}, ${after ? sql.json(after as never) : null})`;
}

import 'server-only';
import { createHmac, timingSafeEqual } from 'crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import bcrypt from 'bcryptjs';
import { q1 } from './db';

const COOKIE = 'mbn_session';
const MAX_AGE = 60 * 60 * 12; // 12 hours

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s && process.env.NODE_ENV === 'production') throw new Error('SESSION_SECRET is not set');
  return s || 'local-dev-secret';
}

function sign(payload: string) {
  return createHmac('sha256', secret()).update(payload).digest('base64url');
}

export function makeToken(userId: number) {
  const payload = `${userId}.${Math.floor(Date.now() / 1000) + MAX_AGE}`;
  return `${payload}.${sign(payload)}`;
}

export function readToken(token: string | undefined): number | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const payload = `${parts[0]}.${parts[1]}`;
  const a = Buffer.from(sign(payload));
  const b = Buffer.from(parts[2]);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  if (Number(parts[1]) < Date.now() / 1000) return null;
  return Number(parts[0]) || null;
}

export async function checkLogin(email: string, password: string) {
  const u = await q1<{ id: number; pw_hash: string }>(`SELECT id, pw_hash FROM news.users WHERE email = $1`, [email.trim().toLowerCase()]);
  if (!u) {
    await bcrypt.compare(password, '$2a$11$0000000000000000000000000000000000000000000000000000.');
    return null;
  }
  return (await bcrypt.compare(password, u.pw_hash)) ? u.id : null;
}

export async function setSession(userId: number) {
  (await cookies()).set(COOKIE, makeToken(userId), {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: MAX_AGE,
  });
}

export async function clearSession() {
  (await cookies()).delete(COOKIE);
}

export async function currentUser() {
  const id = readToken((await cookies()).get(COOKIE)?.value);
  if (!id) return null;
  return q1<{ id: number; email: string; name: string }>(`SELECT id, email, name FROM news.users WHERE id = $1`, [id]);
}

export async function requireUser() {
  const u = await currentUser();
  if (!u) redirect('/admin/login');
  return u;
}

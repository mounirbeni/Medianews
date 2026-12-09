'use server';

import { q } from '@/lib/db';

export async function subscribe(_: { ok: boolean; msg: string }, form: FormData) {
  if (form.get('website')) return { ok: true, msg: 'Thanks — you are subscribed.' };
  const email = String(form.get('email') || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 200) {
    return { ok: false, msg: 'Please enter a valid email address.' };
  }
  try {
    await q(`INSERT INTO news.subscribers (email) VALUES ($1) ON CONFLICT (email) DO NOTHING`, [email]);
    return { ok: true, msg: 'Thanks — you are subscribed.' };
  } catch {
    return { ok: false, msg: 'Something went wrong. Please try again.' };
  }
}

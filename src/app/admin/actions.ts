'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { checkLogin, clearSession, requireUser, setSession } from '@/lib/auth';
import { deleteArticle, saveImage, upsertArticle, type ArticleInput } from '@/lib/editor';

const attempts = new Map<string, { n: number; t: number }>();

export async function login(_: { error: string }, form: FormData) {
  const ip = (await headers()).get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  const rec = attempts.get(ip);
  if (rec && rec.n >= 8 && Date.now() - rec.t < 15 * 60_000) return { error: 'Too many attempts. Try again in 15 minutes.' };
  const id = await checkLogin(String(form.get('email') || ''), String(form.get('password') || ''));
  if (!id) {
    attempts.set(ip, { n: (rec && Date.now() - rec.t < 15 * 60_000 ? rec.n : 0) + 1, t: Date.now() });
    return { error: 'Incorrect email or password.' };
  }
  attempts.delete(ip);
  await setSession(id);
  redirect('/admin');
}

export async function logout() {
  await clearSession();
  redirect('/admin/login');
}

export async function save(_: { error: string }, form: FormData) {
  await requireUser();
  const s = (k: string) => String(form.get(k) ?? '');
  const id = Number(s('id')) || undefined;
  const input: ArticleInput = {
    id,
    title: s('title'),
    excerpt: s('excerpt'),
    body_md: s('body_md'),
    category_slug: s('category'),
    cover_alt: s('cover_alt'),
    author: s('author'),
    source_name: s('source_name'),
    source_url: s('source_url'),
    tags: s('tags'),
    status: s('status') === 'published' ? 'published' : 'draft',
    featured: form.get('featured') === 'on',
    slug: s('slug') || undefined,
  };
  let saved: { id: number; slug: string };
  try {
    let coverId: number | null | undefined;
    const file = form.get('cover');
    if (file instanceof File && file.size > 0) coverId = await saveImage(new Uint8Array(await file.arrayBuffer()), file.type);
    if (form.get('remove_cover') === 'on') coverId = null;
    saved = await upsertArticle(input, coverId);
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Could not save.' };
  }
  redirect(`/admin/edit/${saved.id}?saved=1`);
}

export async function remove(form: FormData) {
  await requireUser();
  const id = Number(form.get('id'));
  if (id) await deleteArticle(id);
  redirect('/admin?deleted=1');
}

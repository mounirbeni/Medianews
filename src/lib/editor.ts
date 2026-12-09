import 'server-only';
import { q, q1 } from './db';
import { renderMarkdown, readingMinutes } from './markdown';
import { slugify } from './format';

export const MAX_IMAGE = 4 * 1024 * 1024;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif'];

export interface ArticleInput {
  id?: number;
  title: string;
  excerpt: string;
  body_md: string;
  category_slug: string;
  cover_alt?: string;
  author?: string;
  source_name?: string;
  source_url?: string;
  tags?: string[] | string;
  status: 'draft' | 'published';
  featured?: boolean;
  published_at?: string | null;
  slug?: string;
}

export async function saveImage(bytes: Uint8Array, mime: string) {
  if (!IMAGE_TYPES.includes(mime)) throw new Error('Unsupported image type. Use JPG, PNG, WebP, AVIF or GIF.');
  if (bytes.byteLength > MAX_IMAGE) throw new Error('Image is larger than 4 MB.');
  const r = await q1<{ id: number }>(`INSERT INTO news.media (mime, data, size) VALUES ($1, $2, $3) RETURNING id`, [mime, Buffer.from(bytes), bytes.byteLength]);
  return r!.id;
}

async function uniqueSlug(base: string, id?: number) {
  let slug = base;
  for (let i = 2; ; i++) {
    const hit = await q1(`SELECT 1 FROM news.articles WHERE slug = $1 AND id <> $2`, [slug, id ?? 0]);
    if (!hit) return slug;
    slug = `${base}-${i}`;
  }
}

export function validate(input: ArticleInput) {
  const errors: string[] = [];
  if (input.title.trim().length < 8) errors.push('Title must be at least 8 characters.');
  if (input.excerpt.trim().length < 20) errors.push('Summary must be at least 20 characters.');
  if (input.status === 'published' && input.body_md.trim().length < 80) errors.push('Body is too short to publish.');
  if (input.source_url && !/^https?:\/\/\S+$/.test(input.source_url)) errors.push('Source URL must start with http(s)://');
  return errors;
}

export async function upsertArticle(input: ArticleInput, coverId?: number | null) {
  const errors = validate(input);
  if (errors.length) throw new Error(errors.join(' '));
  const cat = await q1<{ id: number }>(`SELECT id FROM news.categories WHERE slug = $1`, [input.category_slug]);
  const tags = (Array.isArray(input.tags) ? input.tags : String(input.tags || '').split(','))
    .map((t) => t.trim().toLowerCase().replace(/^#/, ''))
    .filter(Boolean)
    .slice(0, 10);
  const existing = input.id ? await q1<{ slug: string; published_at: string | null; cover_id: number | null }>(
    `SELECT slug, published_at, cover_id FROM news.articles WHERE id = $1`, [input.id]) : null;
  if (input.id && !existing) throw new Error('Article not found.');
  const slug = await uniqueSlug(slugify(input.slug || existing?.slug || input.title), input.id);
  const publishedAt = input.status === 'published'
    ? (input.published_at || existing?.published_at || new Date().toISOString())
    : (existing?.published_at ?? null);
  const params = [
    slug, input.title.trim(), input.excerpt.trim(), input.body_md, renderMarkdown(input.body_md), cat?.id ?? null,
    coverId !== undefined ? coverId : existing?.cover_id ?? null, (input.cover_alt || '').trim(),
    (input.author || 'MBN News Desk').trim(), (input.source_name || '').trim(), (input.source_url || '').trim(),
    tags, input.status, !!input.featured, readingMinutes(input.body_md), publishedAt,
  ];
  if (input.id) {
    const r = await q1<{ id: number; slug: string }>(
      `UPDATE news.articles SET slug=$1, title=$2, excerpt=$3, body_md=$4, body_html=$5, category_id=$6, cover_id=$7, cover_alt=$8,
       author=$9, source_name=$10, source_url=$11, tags=$12, status=$13, featured=$14, reading_min=$15, published_at=$16, updated_at=now()
       WHERE id=$17 RETURNING id, slug`, [...params, input.id]);
    return r!;
  }
  const r = await q1<{ id: number; slug: string }>(
    `INSERT INTO news.articles (slug, title, excerpt, body_md, body_html, category_id, cover_id, cover_alt, author, source_name, source_url,
     tags, status, featured, reading_min, published_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) RETURNING id, slug`, params);
  return r!;
}

export async function deleteArticle(id: number) {
  await q(`DELETE FROM news.articles WHERE id = $1`, [id]);
}

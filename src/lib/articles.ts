import 'server-only';
import { q, q1 } from './db';

export interface Article {
  id: number;
  slug: string;
  title: string;
  excerpt: string;
  body_html: string;
  body_md: string;
  category_id: number | null;
  category_slug: string | null;
  category_name: string | null;
  cover_id: number | null;
  cover_alt: string;
  author: string;
  source_name: string;
  source_url: string;
  tags: string[];
  status: 'draft' | 'published';
  featured: boolean;
  reading_min: number;
  views: number;
  published_at: string | null;
  updated_at: string;
}

export interface Category { id: number; slug: string; name: string; description: string; sort: number }

const BASE = `SELECT a.*, c.slug AS category_slug, c.name AS category_name
  FROM news.articles a LEFT JOIN news.categories c ON c.id = a.category_id`;
const PUB = `a.status = 'published' AND a.published_at <= now()`;

export const listCategories = () => q<Category>(`SELECT * FROM news.categories ORDER BY sort, id`);
export const getCategory = (slug: string) => q1<Category>(`SELECT * FROM news.categories WHERE slug = $1`, [slug]);

export function latest(limit = 12, offset = 0, excludeIds: number[] = []) {
  return q<Article>(
    `${BASE} WHERE ${PUB} AND NOT (a.id = ANY($3::int[])) ORDER BY a.published_at DESC LIMIT $1 OFFSET $2`,
    [limit, offset, excludeIds],
  );
}

export function featured(limit = 1) {
  return q<Article>(`${BASE} WHERE ${PUB} ORDER BY a.featured DESC, a.published_at DESC LIMIT $1`, [limit]);
}

export function byCategory(categoryId: number, limit = 12, offset = 0) {
  return q<Article>(`${BASE} WHERE ${PUB} AND a.category_id = $1 ORDER BY a.published_at DESC LIMIT $2 OFFSET $3`, [categoryId, limit, offset]);
}

export async function countByCategory(categoryId: number) {
  const r = await q1<{ n: string }>(`SELECT count(*)::text n FROM news.articles a WHERE ${PUB} AND a.category_id = $1`, [categoryId]);
  return Number(r?.n || 0);
}

export function popular(limit = 5) {
  return q<Article>(`${BASE} WHERE ${PUB} ORDER BY a.views DESC, a.published_at DESC LIMIT $1`, [limit]);
}

export function getPublished(slug: string) {
  return q1<Article>(`${BASE} WHERE ${PUB} AND a.slug = $1`, [slug]);
}

export function related(a: Article, limit = 3) {
  return q<Article>(
    `${BASE} WHERE ${PUB} AND a.id <> $1 ORDER BY (a.category_id IS NOT DISTINCT FROM $2) DESC, a.published_at DESC LIMIT $3`,
    [a.id, a.category_id, limit],
  );
}

export function search(term: string, limit = 30) {
  const like = `%${term.replace(/[%_\\]/g, (m) => '\\' + m)}%`;
  return q<Article>(
    `${BASE} WHERE ${PUB} AND (a.title ILIKE $1 OR a.excerpt ILIKE $1 OR a.body_md ILIKE $1 OR $2 = ANY(a.tags))
     ORDER BY (a.title ILIKE $1) DESC, a.published_at DESC LIMIT $3`,
    [like, term.toLowerCase(), limit],
  );
}

export function byTag(tag: string, limit = 30) {
  return q<Article>(`${BASE} WHERE ${PUB} AND $1 = ANY(a.tags) ORDER BY a.published_at DESC LIMIT $2`, [tag.toLowerCase(), limit]);
}

export async function bumpViews(id: number) {
  await q(`UPDATE news.articles SET views = views + 1 WHERE id = $1`, [id]);
}

export function allPublishedForSitemap() {
  return q<{ slug: string; updated_at: string }>(`SELECT a.slug, a.updated_at FROM news.articles a WHERE ${PUB} ORDER BY a.published_at DESC LIMIT 5000`);
}

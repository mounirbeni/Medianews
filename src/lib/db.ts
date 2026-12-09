import 'server-only';
import bcrypt from 'bcryptjs';
import { CATEGORIES } from './categories';

type Row = Record<string, any>;
interface Driver {
  query(text: string, params?: unknown[]): Promise<{ rows: Row[] }>;
}

const g = globalThis as unknown as { __mbnDriver?: Promise<Driver>; __mbnReady?: Promise<void> };

async function makeDriver(): Promise<Driver> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { Pool } = await import('pg');
    const pool = new Pool({
      connectionString: url,
      max: Number(process.env.PG_POOL_MAX || 3),
      ssl: /localhost|127\.0\.0\.1/.test(url) ? undefined : { rejectUnauthorized: false },
      idleTimeoutMillis: 10_000,
    });
    return { query: (text, params) => pool.query(text, params as any[]) };
  }
  // Local development fallback: embedded Postgres (PGlite) stored on disk.
  const { PGlite } = await import('@electric-sql/pglite');
  const pg = new PGlite(process.env.LOCAL_DB_DIR || './.localdb');
  return { query: (text, params) => pg.query(text, params as any[]) as Promise<{ rows: Row[] }> };
}

const SCHEMA = [
  `CREATE SCHEMA IF NOT EXISTS news`,
  `CREATE TABLE IF NOT EXISTS news.categories (
     id SERIAL PRIMARY KEY, slug TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
     description TEXT NOT NULL DEFAULT '', sort INT NOT NULL DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS news.media (
     id SERIAL PRIMARY KEY, mime TEXT NOT NULL, data BYTEA NOT NULL, size INT NOT NULL,
     created_at TIMESTAMPTZ NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS news.users (
     id SERIAL PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL DEFAULT 'Editor',
     pw_hash TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS news.articles (
     id SERIAL PRIMARY KEY, slug TEXT UNIQUE NOT NULL, title TEXT NOT NULL,
     excerpt TEXT NOT NULL DEFAULT '', body_md TEXT NOT NULL DEFAULT '', body_html TEXT NOT NULL DEFAULT '',
     category_id INT REFERENCES news.categories(id) ON DELETE SET NULL,
     cover_id INT REFERENCES news.media(id) ON DELETE SET NULL, cover_alt TEXT NOT NULL DEFAULT '',
     author TEXT NOT NULL DEFAULT 'MBN News Desk', source_name TEXT NOT NULL DEFAULT '', source_url TEXT NOT NULL DEFAULT '',
     tags TEXT[] NOT NULL DEFAULT '{}', status TEXT NOT NULL DEFAULT 'draft', featured BOOLEAN NOT NULL DEFAULT false,
     reading_min INT NOT NULL DEFAULT 1, views INT NOT NULL DEFAULT 0,
     published_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now())`,
  `CREATE INDEX IF NOT EXISTS articles_pub_idx ON news.articles (status, published_at DESC)`,
  `CREATE TABLE IF NOT EXISTS news.subscribers (
     id SERIAL PRIMARY KEY, email TEXT UNIQUE NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now())`,
];

export { CATEGORIES };

async function init(d: Driver) {
  for (const s of SCHEMA) await d.query(s);
  for (const [i, c] of CATEGORIES.entries()) {
    await d.query(
      `INSERT INTO news.categories (slug, name, description, sort) VALUES ($1,$2,$3,$4)
       ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description, sort = EXCLUDED.sort`,
      [c.slug, c.name, c.description, i],
    );
  }
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const pw = process.env.ADMIN_PASSWORD;
  if (email && pw) {
    const { rows } = await d.query(`SELECT 1 FROM news.users WHERE email = $1`, [email]);
    if (!rows.length) {
      await d.query(`INSERT INTO news.users (email, name, pw_hash) VALUES ($1, 'Admin', $2)`, [email, await bcrypt.hash(pw, 11)]);
    }
  }
}

async function driver(): Promise<Driver> {
  if (!g.__mbnDriver) g.__mbnDriver = makeDriver();
  const d = await g.__mbnDriver;
  if (!g.__mbnReady) g.__mbnReady = init(d).catch((e) => { g.__mbnReady = undefined; throw e; });
  await g.__mbnReady;
  return d;
}

export async function q<T = Row>(text: string, params: unknown[] = []): Promise<T[]> {
  const d = await driver();
  const { rows } = await d.query(text, params);
  return rows as T[];
}

export async function q1<T = Row>(text: string, params: unknown[] = []): Promise<T | null> {
  const rows = await q<T>(text, params);
  return rows[0] ?? null;
}

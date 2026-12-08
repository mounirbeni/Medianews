'use strict';
// Async PostgreSQL access layer.
// - Production: real PostgreSQL (e.g. Neon) via DATABASE_URL using `pg`.
// - Development/tests: embedded PostgreSQL (PGlite) stored in a local folder or in memory.
// SQL is written with "?" placeholders; they are converted to $1, $2… here.
const fs = require('fs');
const path = require('path');
const { AsyncLocalStorage } = require('async_hooks');

let driver = null;
const txStore = new AsyncLocalStorage();
const sqlCache = new Map();

const isPgUrl = (u) => /^postgres(ql)?:\/\//i.test(String(u || ''));

async function open(target) {
  if (driver) return driver;
  if (isPgUrl(target)) {
    const pg = require('pg');
    pg.types.setTypeParser(20, (v) => (v === null ? null : Number(v)));
    pg.types.setTypeParser(1700, (v) => (v === null ? null : Number(v)));
    const url = new URL(target);
    const local = ['localhost', '127.0.0.1'].includes(url.hostname);
    url.searchParams.delete('sslmode'); url.searchParams.delete('channel_binding');
    const pool = new pg.Pool({
      connectionString: url.toString(),
      ssl: local ? false : { rejectUnauthorized: true },
      max: Number(process.env.PG_POOL_MAX) || 5,
      idleTimeoutMillis: 10000,
    });
    pool.on('error', (e) => console.error('pg pool error', e.message));
    driver = {
      kind: 'pg',
      query: (sql, params) => (txStore.getStore() || pool).query(sql, params),
      exec: (sql) => (txStore.getStore() || pool).query(sql),
      async tx(fn) {
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          const r = await txStore.run(client, fn);
          await client.query('COMMIT');
          return r;
        } catch (e) {
          await client.query('ROLLBACK').catch(() => {});
          throw e;
        } finally { client.release(); }
      },
      close: () => pool.end(),
    };
  } else {
    const { PGlite } = require('@electric-sql/pglite');
    let dataDir;
    if (target && target !== ':memory:') { fs.mkdirSync(path.dirname(target), { recursive: true }); dataDir = target; }
    const db = await PGlite.create(dataDir, { parsers: { 20: Number, 1700: Number } });
    const norm = (r) => ({ rows: r.rows, rowCount: r.affectedRows ?? r.rows.length });
    driver = {
      kind: 'pglite',
      query: async (sql, params) => norm(await (txStore.getStore() || db).query(sql, params)),
      exec: (sql) => (txStore.getStore() || db).exec(sql),
      tx: (fn) => db.transaction((t) => txStore.run(t, fn)),
      close: () => db.close(),
    };
  }
  return driver;
}

async function close() {
  if (driver) { const d = driver; driver = null; await d.close(); }
}

// Convert "?" placeholders (outside quotes) and a few SQLite-style idioms
function translate(sql) {
  let out = sqlCache.get(sql);
  if (out) return out;
  let n = 0; let s = ''; let quote = false;
  for (const ch of sql) {
    if (ch === "'") quote = !quote;
    s += ch === '?' && !quote ? `$${++n}` : ch;
  }
  if (/^\s*INSERT\s+OR\s+IGNORE\s+INTO/i.test(s)) s = `${s.replace(/INSERT\s+OR\s+IGNORE\s+INTO/i, 'INSERT INTO')} ON CONFLICT DO NOTHING`;
  s = s.replace(/(?<!I)\bLIKE\b/g, 'ILIKE').replace(/\bDESC\b(?!\s+NULLS)/g, 'DESC NULLS LAST');
  sqlCache.set(sql, s);
  return s;
}

const norm = (params) => params.map((v) => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v));

function d() {
  if (!driver) throw new Error('Database not opened');
  return driver;
}

const q = {
  async all(sql, ...p) { return (await d().query(translate(sql), norm(p))).rows; },
  async get(sql, ...p) { return (await d().query(translate(sql), norm(p))).rows[0]; },
  async val(sql, ...p) {
    const r = (await d().query(translate(sql), norm(p))).rows[0];
    return r ? Object.values(r)[0] : undefined;
  },
  async run(sql, ...p) {
    let s = translate(sql);
    if (/^\s*INSERT\b/i.test(s) && !/\bRETURNING\b/i.test(s)) s += ' RETURNING *';
    const r = await d().query(s, norm(p));
    return { changes: r.rowCount, lastInsertRowid: r.rows?.[0]?.id, rows: r.rows };
  },
  exec: (sql) => d().exec(sql),
  tx: (fn) => (txStore.getStore() ? fn() : d().tx(fn)),
  // Build "IN (?,?,?)" placeholders
  in: (arr) => arr.map(() => '?').join(',') || 'NULL',
};

module.exports = { open, close, q, isPgUrl, raw: () => driver };

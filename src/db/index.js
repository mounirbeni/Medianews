'use strict';
const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

let db = null;
const cache = new Map();
let txDepth = 0;

function open(file) {
  if (db) return db;
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  return db;
}

function close() {
  if (db) { db.close(); db = null; cache.clear(); }
}

function norm(params) {
  return params.map((v) => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v));
}

function stmt(sql) {
  if (!db) throw new Error('Database not opened');
  let s = cache.get(sql);
  if (!s) { s = db.prepare(sql); cache.set(sql, s); }
  return s;
}

const q = {
  all: (sql, ...p) => stmt(sql).all(...norm(p)),
  get: (sql, ...p) => stmt(sql).get(...norm(p)),
  run: (sql, ...p) => stmt(sql).run(...norm(p)),
  val: (sql, ...p) => { const r = stmt(sql).get(...norm(p)); return r ? Object.values(r)[0] : undefined; },
  exec: (sql) => db.exec(sql),
  tx(fn) {
    if (txDepth > 0) return fn();
    db.exec('BEGIN IMMEDIATE');
    txDepth++;
    try { const r = fn(); txDepth--; db.exec('COMMIT'); return r; }
    catch (e) { txDepth--; db.exec('ROLLBACK'); throw e; }
  },
  // Build "IN (?,?,?)" placeholders
  in: (arr) => arr.map(() => '?').join(',') || 'NULL',
};

module.exports = { open, close, q, raw: () => db };

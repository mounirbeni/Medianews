'use strict';
const fs = require('fs');
const path = require('path');
const { q } = require('./index');

function migrate({ log = false } = {}) {
  q.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))`);
  const dir = path.join(__dirname, 'migrations');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  const applied = new Set(q.all('SELECT version FROM schema_migrations').map((r) => r.version));
  for (const f of files) {
    if (applied.has(f)) continue;
    const sql = fs.readFileSync(path.join(dir, f), 'utf8');
    q.tx(() => {
      q.exec(sql);
      q.run('INSERT INTO schema_migrations(version) VALUES (?)', f);
    });
    if (log) console.log(`✔ migration applied: ${f}`);
  }
}

module.exports = { migrate };

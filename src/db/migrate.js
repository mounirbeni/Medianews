'use strict';
const fs = require('fs');
const path = require('path');
const { q } = require('./index');

// Apply pending migrations once, guarded by an advisory lock (safe with parallel cold starts)
async function migrate({ log = false } = {}) {
  await q.tx(async () => {
    await q.exec('SELECT pg_advisory_xact_lock(7262001)');
    await q.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT (to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')))`);
    const dir = path.join(__dirname, 'migrations');
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
    const applied = new Set((await q.all('SELECT version FROM schema_migrations')).map((r) => r.version));
    for (const f of files) {
      if (applied.has(f)) continue;
      await q.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
      await q.run('INSERT INTO schema_migrations(version) VALUES (?)', f);
      if (log) console.log(`✔ migration applied: ${f}`);
    }
  });
}

module.exports = { migrate };

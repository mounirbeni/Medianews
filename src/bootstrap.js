'use strict';
const config = require('./config');
const db = require('./db');
const { migrate } = require('./db/migrate');
const { seedBase } = require('./db/seed-base');

// Open the database, apply migrations and base structure (idempotent, safe with parallel starts)
async function bootstrap({ target = config.databaseUrl || config.dbPath, log = false } = {}) {
  await db.open(target);
  await migrate({ log });
  const seeded = await db.q.tx(async () => {
    await db.q.exec('SELECT pg_advisory_xact_lock(7262002)');
    return seedBase();
  });
  if (seeded && log) console.log('✔ base structure created (sections, regions, pages, homepage)');
  return db;
}
module.exports = { bootstrap };

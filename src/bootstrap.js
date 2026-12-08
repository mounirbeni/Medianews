'use strict';
const config = require('./config');
const db = require('./db');
const { migrate } = require('./db/migrate');
const { seedBase } = require('./db/seed-base');

// Open the database, apply migrations and base structure
function bootstrap({ dbPath = config.dbPath, log = false } = {}) {
  db.open(dbPath);
  migrate({ log });
  if (seedBase() && log) console.log('✔ base structure created (sections, regions, pages, homepage)');
  return db;
}
module.exports = { bootstrap };

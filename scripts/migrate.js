'use strict';
const { bootstrap } = require('../src/bootstrap');
const db = require('../src/db');

(async () => {
  await bootstrap({ log: true });
  console.log('✔ database is up to date');
  await db.close();
})().catch((e) => { console.error(e); process.exit(1); });

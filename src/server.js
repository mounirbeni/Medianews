'use strict';
const config = require('./config');
const { bootstrap } = require('./bootstrap');
const { createApp } = require('./app');
const scheduler = require('./services/scheduler');
const db = require('./db');

(async () => {
  await bootstrap({ log: true });
  const app = createApp();
  const server = app.listen(config.port, async () => {
    console.log(`MBNNEWS running on ${config.siteUrl} (port ${config.port}, env ${config.env})`);
    if (!await db.q.val('SELECT COUNT(*) FROM users')) console.log('⚠ No staff account yet. Create one with: npm run create-admin');
  });
  scheduler.start();
  const shutdown = () => { scheduler.stop(); server.close(async () => { await db.close(); process.exit(0); }); };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
})().catch((e) => { console.error(e); process.exit(1); });

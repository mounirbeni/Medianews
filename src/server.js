'use strict';
const config = require('./config');
const { bootstrap } = require('./bootstrap');
bootstrap({ log: true });
const { createApp } = require('./app');
const scheduler = require('./services/scheduler');
const { q } = require('./db');

const app = createApp();
const server = app.listen(config.port, () => {
  console.log(`MBNNEWS running on ${config.siteUrl} (port ${config.port}, env ${config.env})`);
  if (!q.val('SELECT COUNT(*) FROM users')) console.log('⚠ No staff account yet. Create one with: npm run create-admin');
});
scheduler.start();

const shutdown = () => { scheduler.stop(); server.close(() => { require('./db').close(); process.exit(0); }); };
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

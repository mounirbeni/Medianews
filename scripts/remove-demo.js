'use strict';
// Removes ALL demo data (rows flagged is_demo = 1 and their uploaded files). Run before launch.
const { bootstrap } = require('../src/bootstrap');
const db = require('../src/db');
const { q } = db;
const { deleteMediaFiles } = require('../src/lib/media');
const { DEMO_PREFIX } = require('./demo-data');

(async () => {
  await bootstrap();
  const counts = {};
  let media = [];
  await q.tx(async () => {
  counts.articles = (await q.run('DELETE FROM articles WHERE is_demo = 1')).changes;
  counts.dossiers = (await q.run('DELETE FROM dossiers WHERE is_demo = 1')).changes;
  media = await q.all('SELECT * FROM media WHERE is_demo = 1');
  counts.media = (await q.run('DELETE FROM media WHERE is_demo = 1')).changes;
  counts.authors = (await q.run('DELETE FROM authors WHERE is_demo = 1')).changes;
  counts.users = (await q.run('DELETE FROM users WHERE is_demo = 1')).changes;
  counts.tags = (await q.run('DELETE FROM tags WHERE is_demo = 1')).changes;
  counts.submissions = (await q.run('DELETE FROM submissions WHERE is_demo = 1')).changes;
  counts.subscribers = (await q.run('DELETE FROM subscribers WHERE is_demo = 1')).changes;
  counts.breaking = (await q.run('DELETE FROM breaking_news WHERE text LIKE ?', `${DEMO_PREFIX}%`)).changes;
  });
  for (const m of media) await deleteMediaFiles(m);
  console.log('✔ تمت إزالة البيانات التجريبية:', counts);
  await db.close();
})().catch((e) => { console.error(e); process.exit(1); });

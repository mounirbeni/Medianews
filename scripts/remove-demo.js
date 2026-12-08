'use strict';
// Removes ALL demo data (rows flagged is_demo = 1 and their uploaded files). Run before launch.
const { bootstrap } = require('../src/bootstrap');
const { q } = require('../src/db');
const { deleteMediaFiles } = require('../src/lib/media');
const { DEMO_PREFIX } = require('./demo-data');

bootstrap();
const counts = {};
q.tx(() => {
  const ids = q.all('SELECT id FROM articles WHERE is_demo = 1').map((r) => r.id);
  for (const id of ids) q.run('DELETE FROM articles_fts WHERE rowid = ?', id);
  counts.articles = q.run('DELETE FROM articles WHERE is_demo = 1').changes;
  counts.dossiers = q.run('DELETE FROM dossiers WHERE is_demo = 1').changes;
  const media = q.all('SELECT * FROM media WHERE is_demo = 1');
  counts.media = q.run('DELETE FROM media WHERE is_demo = 1').changes;
  media.forEach(deleteMediaFiles);
  counts.authors = q.run('DELETE FROM authors WHERE is_demo = 1').changes;
  counts.users = q.run('DELETE FROM users WHERE is_demo = 1').changes;
  counts.tags = q.run('DELETE FROM tags WHERE is_demo = 1').changes;
  counts.submissions = q.run('DELETE FROM submissions WHERE is_demo = 1').changes;
  counts.subscribers = q.run('DELETE FROM subscribers WHERE is_demo = 1').changes;
  counts.breaking = q.run('DELETE FROM breaking_news WHERE text LIKE ?', `${DEMO_PREFIX}%`).changes;
});
console.log('✔ تمت إزالة البيانات التجريبية:', counts);

'use strict';
// Adds the demo content (idempotent: running it again adds nothing new). Demo items are visible only
// to staff in the demo view (/admin/demo), never to readers, feeds or sitemaps.
// Remove with: npm run demo:remove
const { bootstrap } = require('../src/bootstrap');
const db = require('../src/db');
const demo = require('../src/services/demo');

(async () => {
  await bootstrap();
  const user = await db.q.get("SELECT id, email, name, role FROM users WHERE role = 'admin' AND active = 1 ORDER BY id LIMIT 1");
  if (!user) throw new Error('لا يوجد حساب مدير؛ أنشئه أولًا: npm run create-admin');
  let r;
  do { r = await demo.seed(user, { budgetMs: 60000 }); } while (!r.done);
  console.log(`✔ المحتوى التجريبي جاهز: ${r.articles} مادة، ${r.images} صورة، ${r.dossiers} ملف. افتحه من لوحة التحرير ← وضع العرض التجريبي.`);
  await db.close();
})().catch((e) => { console.error(e); process.exit(1); });

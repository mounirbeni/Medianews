'use strict';
// Removes the demo content only (rows flagged is_demo = 1). Real articles are never touched.
const { bootstrap } = require('../src/bootstrap');
const db = require('../src/db');
const demo = require('../src/services/demo');

(async () => {
  await bootstrap();
  console.log('✔ أزيل المحتوى التجريبي:', await demo.clean());
  await db.close();
})().catch((e) => { console.error(e); process.exit(1); });

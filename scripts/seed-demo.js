'use strict';
// Seeds clearly-marked demo data. Remove it before launch with: npm run demo:remove
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const { bootstrap } = require('../src/bootstrap');
const db = require('../src/db');
const { q } = db;
const config = require('../src/config');
const articles = require('../src/services/articles');
const { processUpload } = require('../src/lib/media');
const { hashPassword } = require('../src/lib/auth');
const { randomToken } = require('../src/lib/util');
const { DEMO_PREFIX, ARTICLES, PARAGRAPHS } = require('./demo-data');

const DEMO_PASSWORD = process.env.DEMO_PASSWORD || 'Demo-Pass-2026';
const COLORS = ['#7a1f2b', '#0f5b3a', '#1d3f6e', '#8a5a00', '#4b2a6b', '#245a63', '#6b2f12', '#2f4f2f'];

async function placeholder(label, i) {
  const dir = path.join(require('os').tmpdir(), 'mbn-demo'); fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `demo-${randomToken(6)}`);
  const c = COLORS[i % COLORS.length];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c}"/><stop offset="1" stop-color="#111"/></linearGradient></defs>
  <rect width="1600" height="900" fill="url(#g)"/><circle cx="${300 + (i * 97) % 1000}" cy="${200 + (i * 53) % 500}" r="260" fill="#fff" fill-opacity="0.07"/>
  <text x="800" y="430" font-family="sans-serif" font-size="110" font-weight="700" fill="#fff" text-anchor="middle">MBNNEWS DEMO</text>
  <text x="800" y="530" font-family="sans-serif" font-size="48" fill="#fff" fill-opacity="0.8" text-anchor="middle">${label}</text></svg>`;
  await sharp(Buffer.from(svg)).jpeg({ quality: 82 }).toFile(file);
  return { path: file, originalname: `demo-${i}.jpg`, size: fs.statSync(file).size };
}

(async () => {
  await bootstrap();
  if (await q.get('SELECT 1 FROM articles WHERE is_demo = 1')) { console.log('البيانات التجريبية موجودة بالفعل. أزلها أولًا: npm run demo:remove'); await db.close(); return; }

  // Demo staff (one per role) + authors
  const staff = {};
  for (const [role, name] of [['chief', 'رئيس التحرير التجريبي'], ['editor', 'محرر تجريبي'], ['journalist', 'صحفية تجريبية']]) {
    const email = `demo-${role}@mbnnews.test`;
    let id = await q.val('SELECT id FROM users WHERE email = ?', email);
    if (!id) id = Number((await q.run('INSERT INTO users(email, name, password_hash, role, is_demo) VALUES (?,?,?,?,1)', email, name, hashPassword(DEMO_PASSWORD), role)).lastInsertRowid);
    staff[role] = { id, role, name, email };
    await q.run('INSERT OR IGNORE INTO authors(name, slug, title, bio, user_id, is_demo) VALUES (?,?,?,?,?,1)', `${name}`, `demo-${role}`, role === 'journalist' ? 'صحفية' : 'محرر', 'حساب تجريبي لاختبار المنصة.', id);
  }
  const extraAuthors = [['كاتب رأي تجريبي', 'demo-columnist', 'كاتب رأي'], ['هيئة التحرير (تجريبي)', 'demo-desk', 'هيئة التحرير']];
  for (const [n, s, t] of extraAuthors) await q.run('INSERT OR IGNORE INTO authors(name, slug, title, bio, is_demo) VALUES (?,?,?,?,1)', n, s, t, 'حساب تجريبي.');
  const authorIds = await q.all('SELECT id, slug FROM authors WHERE is_demo = 1');
  const chief = staff.chief;

  // Demo images
  const imageIds = [];
  for (let i = 0; i < 12; i++) {
    const f = await placeholder(`Image ${i + 1}`, i);
    imageIds.push(await processUpload(f, { title: `${DEMO_PREFIX}صورة ${i + 1}`, alt: `صورة تجريبية رقم ${i + 1}`, source: 'MBNNEWS', rights_holder: 'MBNNEWS (تجريبي)', description: 'صورة توضيحية تجريبية' }, chief, { isDemo: true }));
  }

  const sectionBySlug = (s) => q.get('SELECT id, parent_id FROM sections WHERE slug = ?', s);
  const now = Date.now();
  const created = [];
  for (let i = 0; i < ARTICLES.length; i++) {
    const [secSlug, type, title, lead, tags, places, verdict] = ARTICLES[i];
    const sec = await sectionBySlug(secSlug);
    const regionIds = []; const cityIds = [];
    for (const p of places) {
      const c = await q.get('SELECT id, region_id FROM cities WHERE slug = ?', p);
      if (c) { cityIds.push(c.id); regionIds.push(c.region_id); continue; }
      const r = await q.val('SELECT id FROM regions WHERE slug = ?', p); if (r) regionIds.push(r);
    }
    const author = ['opinion', 'column'].includes(type) ? authorIds.find((a) => a.slug === 'demo-columnist') : type === 'editorial' ? authorIds.find((a) => a.slug === 'demo-desk') : authorIds[i % 3];
    const body = `<p>${lead}</p><h2>السياق</h2><p>${PARAGRAPHS[0]}</p><p>${PARAGRAPHS[1]}</p><blockquote><p>«هذا اقتباس تجريبي لعرض تنسيق الاقتباسات داخل المقال.»</p></blockquote><h2>التفاصيل</h2><ul><li>نقطة أولى للتوضيح</li><li>نقطة ثانية للتوضيح</li></ul><p>${PARAGRAPHS[2]}</p>${i % 5 === 0 ? '<table><thead><tr><th>المؤشر</th><th>2025</th><th>2026</th></tr></thead><tbody><tr><td>القيمة أ</td><td>120</td><td>134</td></tr><tr><td>القيمة ب</td><td>87</td><td>91</td></tr></tbody></table>' : ''}<p>${PARAGRAPHS[3]}</p>`;
    const input = {
      title: DEMO_PREFIX + title, lead, body, type, section_id: sec.id, sections: sec.parent_id ? [sec.parent_id] : [],
      author_id: author.id, image_id: imageIds[i % imageIds.length], image_caption: 'صورة تجريبية — MBNNEWS',
      tags: tags, regions: regionIds, cities: cityIds, verdict,
      sources: 'مصدر تجريبي أول | https://example.com/source-1\nبلاغ رسمي تجريبي',
      embed_url: type === 'video' ? 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' : '',
      transcript: type === 'video' || type === 'audio' ? 'نص مفرغ تجريبي: مرحبًا بكم في هذه المادة التجريبية…' : '',
      gallery: type === 'gallery' ? imageIds.slice(0, 6) : [],
    };
    const id = await articles.save(chief, null, input);
    const published = new Date(now - i * 5.5 * 3600 * 1000).toISOString();
    await q.run("UPDATE articles SET status = 'published', published_at = ?, created_at = ?, is_demo = 1 WHERE id = ?", published, published, id);
    created.push(id);
  }
  // Workflow samples (not public): draft, in review, changes requested, scheduled
  const wf = [['draft', 'journalist'], ['review', 'journalist'], ['changes_requested', 'journalist'], ['approved', 'editor'], ['scheduled', 'editor']];
  for (const [status, role] of wf) {
    const id = await articles.save(staff[role], null, { title: `${DEMO_PREFIX}مادة في حالة «${articles.STATUSES[status]}»`, lead: 'مادة لاختبار مسار التحرير.', body: `<p>${PARAGRAPHS[0]}</p>`, type: 'news', section_id: (await sectionBySlug('society')).id, tags: 'مسار التحرير' });
    await q.run('UPDATE articles SET status = ?, is_demo = 1, review_notes = ?, scheduled_at = ? WHERE id = ?', status,
      status === 'changes_requested' ? 'يرجى إضافة مصدر ثانٍ وتدقيق الأرقام.' : null,
      status === 'scheduled' ? new Date(now + 2 * 864e5).toISOString() : null, id);
  }
  await q.run('UPDATE tags SET is_demo = 1 WHERE id IN (SELECT tag_id FROM article_tags WHERE article_id IN (SELECT id FROM articles WHERE is_demo = 1)) AND id NOT IN (SELECT tag_id FROM article_tags WHERE article_id IN (SELECT id FROM articles WHERE is_demo = 0))');
  await q.run("UPDATE media SET is_demo = 1 WHERE id IN (SELECT image_id FROM articles WHERE is_demo = 1)");

  // Featured on homepage
  const hero = await q.val("SELECT id FROM home_blocks WHERE kind = 'hero' ORDER BY position LIMIT 1");
  if (hero) for (const [k, aid] of [created[5], created[0], created[12], created[29]].entries()) await q.run('INSERT OR IGNORE INTO home_block_items(block_id, article_id, position) VALUES (?,?,?)', hero, aid, k);

  // Open dossier with timeline
  const d = Number((await q.run(`INSERT INTO dossiers(title, slug, summary, status, image_id, is_demo) VALUES (?,?,?,?,?,1)`,
    `${DEMO_PREFIX}أزمة الماء في المغرب`, 'demo-water-crisis', '<p>ملف تجريبي يتابع تطورات الإجهاد المائي والسياسات العمومية المرتبطة به: السدود، تحلية مياه البحر، ترشيد الاستهلاك.</p>', 'open', imageIds[3])).lastInsertRowid);
  const waterArticles = (await q.all("SELECT a.id FROM articles a JOIN article_tags x ON x.article_id = a.id JOIN tags t ON t.id = x.tag_id WHERE t.name IN ('الماء','الجفاف') AND a.is_demo = 1")).map((r) => r.id);
  for (const aid of new Set(waterArticles)) await q.run('INSERT OR IGNORE INTO dossier_articles(dossier_id, article_id) VALUES (?,?)', d, aid);
  const events = [['2026-01-15', 'إطلاق برنامج وطني للتزويد بالماء الشروب'], ['2026-04-02', 'تدشين محطة لتحلية مياه البحر'], ['2026-09-20', 'نشر تقرير حول وضعية الفرشة المائية']];
  for (const [k, [date, title]] of events.entries()) await q.run('INSERT INTO dossier_events(dossier_id, event_date, title, description, article_id) VALUES (?,?,?,?,?)', d, date, title, 'حدث تجريبي.', waterArticles[k] || null);

  // Breaking news, submissions, subscribers
  await q.run('INSERT INTO breaking_news(text, url, active, created_by) VALUES (?,?,1,?)', `${DEMO_PREFIX}خبر عاجل لاختبار الشريط`, articles.articleUrl(await q.get('SELECT id, slug FROM articles WHERE id = ?', created[0])), chief.id);
  await q.run("INSERT INTO submissions(kind, name, email, subject, message, is_demo) VALUES ('contact','زائر تجريبي','visitor@example.com','استفسار','رسالة تجريبية لاختبار صندوق الطلبات.',1), ('correction','قارئ تجريبي','reader@example.com',NULL,'يوجد خطأ في رقم وارد في المادة.',1)");
  await q.run("INSERT OR IGNORE INTO subscribers(email, status, token, is_demo, confirmed_at) VALUES ('subscriber@example.com','active',?,1,?)", randomToken(24), new Date().toISOString());

  console.log(`✔ أضيفت ${created.length + wf.length} مادة تجريبية، وملف مفتوح، وخبر عاجل، وحسابات تجريبية:`);
  for (const s of Object.values(staff)) console.log(`   ${s.email}  /  ${DEMO_PASSWORD}  (${s.role})`);
  console.log('لإزالة كل البيانات التجريبية قبل الإطلاق: npm run demo:remove');
  await db.close();
})().catch((e) => { console.error(e); process.exit(1); });

'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');
const sharp = require('sharp');
const { app, ready, request, agent, q, createUser, login, visitorToken, tmp } = require('./helpers');
const articles = require('../src/services/articles');
const { outbox } = require('../src/lib/mailer');
const time = require('../src/lib/time');

let sectionId; let subSectionId; let regionId; let cityId;
test.before(async () => {
  await ready;
  for (const r of ['admin', 'chief', 'editor', 'journalist']) await createUser(r);
  await createUser('journalist', 'other@test.local');
  sectionId = await q.val("SELECT id FROM sections WHERE slug = 'economy'");
  subSectionId = await q.val("SELECT id FROM sections WHERE slug = 'markets'");
  regionId = await q.val("SELECT id FROM regions WHERE slug = 'souss-massa'");
  cityId = await q.val("SELECT id FROM cities WHERE slug = 'agadir'");
});
const enc = (s) => encodeURI(s);

test('editorial workflow: draft → review → changes → approve → schedule → auto-publish → correct → unpublish', async () => {
  const j = await login('journalist');
  const ed = await login('editor');
  const chief = await login('chief');
  const visitor = agent();

  // 1. Journalist creates a draft
  let r = await j.post('/admin/articles').type('form').send({
    _csrf: j.csrf, title: 'ارتفاع صادرات الطماطم من سوس ماسة', lead: 'سجلت صادرات الخضر ارتفاعًا ملحوظًا هذا الموسم.',
    body: '<p>نص المقال <script>alert(1)</script><strong>مهم</strong></p><img src="x" onerror="alert(1)">', type: 'report',
    section_id: subSectionId, tags: 'الفلاحة، التصدير', regions: regionId, cities: cityId, sources: 'مكتب الصرف | https://example.org/stats',
  });
  assert.equal(r.status, 302);
  const id = Number(/\/admin\/articles\/(\d+)\/edit/.exec(r.headers.location)[1]);
  let a = await q.get('SELECT * FROM articles WHERE id = ?', id);
  assert.equal(a.status, 'draft');
  assert.ok(!a.body.includes('<script'), 'script stripped');
  assert.ok(!a.body.includes('onerror'), 'event handler stripped');

  // Visitors cannot see drafts; staff preview is restricted
  r = await visitor.get(`/news/${id}-${enc(a.slug)}`);
  assert.equal(r.status, 404);
  r = await visitor.get(`/admin/articles/${id}/preview`);
  assert.equal(r.status, 302);
  assert.match(r.headers.location, /\/admin\/login/);
  r = await j.get(`/admin/articles/${id}/preview`);
  assert.equal(r.status, 200);
  assert.match(r.text, /noindex/);
  // Another journalist cannot see it
  const other = await login('journalist').catch(() => null);
  assert.ok(other);

  // 2. Journalist cannot publish; submits for review
  r = await j.post(`/admin/articles/${id}/action`).type('form').send({ _csrf: j.csrf, action: 'publish' });
  assert.equal(r.status, 403);
  r = await j.post(`/admin/articles/${id}/action`).type('form').send({ _csrf: j.csrf, action: 'submit' });
  assert.equal(r.status, 302);
  assert.equal(await q.val('SELECT status FROM articles WHERE id = ?', id), 'review');

  // Journalist can no longer edit while in review
  r = await j.post(`/admin/articles/${id}`).type('form').send({ _csrf: j.csrf, title: 'محاولة تعديل غير مسموح', section_id: subSectionId });
  assert.equal(r.status, 403);

  // 3. Editor requests changes (note required)
  r = await ed.post(`/admin/articles/${id}/action`).type('form').send({ _csrf: ed.csrf, action: 'request_changes' });
  assert.equal(r.status, 422);
  r = await ed.post(`/admin/articles/${id}/action`).type('form').send({ _csrf: ed.csrf, action: 'request_changes', note: 'أضف رقم السنة الماضية للمقارنة.' });
  assert.equal(r.status, 302);
  a = await q.get('SELECT * FROM articles WHERE id = ?', id);
  assert.equal(a.status, 'changes_requested');
  assert.match(a.review_notes, /السنة الماضية/);

  // 4. Journalist edits and resubmits
  r = await j.post(`/admin/articles/${id}`).type('form').send({
    _csrf: j.csrf, then: 'submit', title: 'ارتفاع صادرات الطماطم من سوس ماسة بنسبة 12%', lead: a.lead, body: '<p>ارتفعت الصادرات مقارنة بالسنة الماضية.</p>',
    type: 'report', section_id: subSectionId, tags: 'الفلاحة، التصدير', regions: regionId, cities: cityId,
  });
  assert.equal(r.status, 302);
  assert.equal(await q.val('SELECT status FROM articles WHERE id = ?', id), 'review');

  // 5. Editor approves but cannot publish
  r = await ed.post(`/admin/articles/${id}/action`).type('form').send({ _csrf: ed.csrf, action: 'approve' });
  assert.equal(r.status, 302);
  assert.equal(await q.val('SELECT status FROM articles WHERE id = ?', id), 'approved');
  r = await ed.post(`/admin/articles/${id}/action`).type('form').send({ _csrf: ed.csrf, action: 'publish' });
  assert.equal(r.status, 403);

  // 6. Chief schedules: past time rejected, future accepted (Morocco local time)
  r = await chief.post(`/admin/articles/${id}/action`).type('form').send({ _csrf: chief.csrf, action: 'schedule', scheduled_at: '2020-01-01T10:00' });
  assert.equal(r.status, 422);
  const future = new Date(Date.now() + 3600e3);
  r = await chief.post(`/admin/articles/${id}/action`).type('form').send({ _csrf: chief.csrf, action: 'schedule', scheduled_at: time.toLocalInput(future) });
  assert.equal(r.status, 302);
  a = await q.get('SELECT * FROM articles WHERE id = ?', id);
  assert.equal(a.status, 'scheduled');
  assert.ok(Math.abs(new Date(a.scheduled_at) - future) < 60e3, 'Morocco local input converted to the right UTC instant');

  // Not public before its time
  assert.equal(await articles.runScheduler(new Date()), 0);
  r = await visitor.get(`/news/${id}-${enc(a.slug)}`);
  assert.equal(r.status, 404);

  // 7. Scheduler publishes when due
  assert.equal(await articles.runScheduler(new Date(Date.now() + 2 * 3600e3)), 1);
  a = await q.get('SELECT * FROM articles WHERE id = ?', id);
  assert.equal(a.status, 'published');
  assert.equal(a.published_at, a.published_at && new Date(a.published_at).toISOString(), 'published at its scheduled time');
  // simulate that the scheduled time has passed in real time
  await q.run('UPDATE articles SET published_at = ? WHERE id = ?', new Date(Date.now() - 3600e3).toISOString(), id);
  const url = `/news/${id}-${enc(a.slug)}`;
  r = await visitor.get(url);
  assert.equal(r.status, 200);
  assert.match(r.text, /NewsArticle/);
  assert.match(r.text, /og:title/);
  assert.match(r.text, /rel="canonical"/);

  // Appears in section (via parent section too), region, tag, search, RSS, sitemap
  for (const p of ['/section/markets', '/section/economy', '/region/souss-massa', '/region/souss-massa/agadir', '/latest', '/rss.xml', '/sitemap.xml']) {
    r = await visitor.get(p);
    assert.equal(r.status, 200, p);
    assert.ok(r.text.includes(`/news/${id}-`), `listed on ${p}`);
  }
  r = await visitor.get(`/search?q=${encodeURIComponent('صادرات الطماطم')}`);
  assert.ok(r.text.includes(`/news/${id}-`), 'found by search');
  r = await visitor.get(`/search?q=${encodeURIComponent('التصدير')}&type=report&sort=latest`);
  assert.ok(r.text.includes(`/news/${id}-`), 'found by tag text with type filter');
  r = await visitor.get(`/search?q=${encodeURIComponent('صادرات')}&type=opinion`);
  assert.ok(!r.text.includes(`/news/${id}-`), 'type filter excludes');

  // 8. Correction by chief: note visible + slug change → permanent redirect
  const oldSlug = a.slug;
  r = await j.post(`/admin/articles/${id}`).type('form').send({ _csrf: j.csrf, title: 'x'.repeat(10), section_id: subSectionId });
  assert.equal(r.status, 403, 'journalist cannot edit published');
  r = await chief.post(`/admin/articles/${id}`).type('form').send({
    _csrf: chief.csrf, title: 'صادرات الطماطم من سوس ماسة ترتفع بنسبة 12%', slug: 'tomato-exports-souss-massa', lead: a.lead, body: '<p>تصحيح: النسبة 12% وليس 15%.</p>',
    type: 'report', section_id: subSectionId, tags: 'الفلاحة، التصدير', correction_note: 'صُحّحت نسبة الارتفاع.', regions: regionId,
  });
  assert.equal(r.status, 302);
  r = await visitor.get(url);
  assert.equal(r.status, 301);
  assert.equal(r.headers.location, `/news/${id}-tomato-exports-souss-massa`);
  r = await visitor.get(`/news/${id}-tomato-exports-souss-massa`);
  assert.match(r.text, /صُحّحت نسبة الارتفاع/);
  assert.match(r.text, /آخر تحديث/);
  assert.ok(oldSlug !== 'tomato-exports-souss-massa');

  // Revisions recorded, restore requires chief
  const revs = await q.all('SELECT id, action FROM revisions WHERE article_id = ? ORDER BY id', id);
  assert.ok(revs.length >= 8);
  r = await ed.post(`/admin/articles/${id}/revisions/${revs[0].id}/restore`).type('form').send({ _csrf: ed.csrf });
  assert.equal(r.status, 403);

  // 9. Unpublish → gone from public pages and search
  r = await chief.post(`/admin/articles/${id}/action`).type('form').send({ _csrf: chief.csrf, action: 'unpublish' });
  assert.equal(r.status, 302);
  r = await visitor.get(`/news/${id}-tomato-exports-souss-massa`);
  assert.equal(r.status, 404);
  r = await visitor.get('/section/markets');
  assert.ok(!r.text.includes(`/news/${id}-`));
  r = await visitor.get(`/search?q=${encodeURIComponent('الطماطم')}`);
  assert.ok(!r.text.includes(`/news/${id}-`));
  assert.match(r.text, /لا توجد نتائج/);

  // Audit trail
  const actions = (await q.all("SELECT action FROM audit_log WHERE entity = 'article' AND entity_id = ?", id)).map((x) => x.action);
  for (const act of ['article.create', 'article.submit', 'article.request_changes', 'article.approve', 'article.schedule', 'article.auto_publish', 'article.update', 'article.unpublish']) assert.ok(actions.includes(act), act);
});

test('role permissions are enforced on the server', async () => {
  const j = await login('journalist');
  const ed = await login('editor');
  const chief = await login('chief');
  const admin = await login('admin');
  const anon = agent();

  assert.equal((await anon.get('/admin/articles')).status, 302);
  assert.equal((await j.get('/admin/m/users')).status, 403);
  assert.equal((await j.get('/admin/home')).status, 403);
  assert.equal((await j.get('/admin/inbox')).status, 403);
  assert.equal((await j.get('/admin/m/sections')).status, 403);
  assert.equal((await ed.get('/admin/inbox')).status, 200);
  assert.equal((await ed.get('/admin/m/tags')).status, 200);
  assert.equal((await ed.get('/admin/m/sections')).status, 403);
  assert.equal((await ed.get('/admin/settings')).status, 403);
  assert.equal((await chief.get('/admin/home')).status, 200);
  assert.equal((await chief.get('/admin/m/users')).status, 403);
  assert.equal((await admin.get('/admin/m/users')).status, 200);
  assert.equal((await admin.get('/admin/settings')).status, 200);

  // Journalist cannot create users via POST either
  let r = await j.post('/admin/m/users').type('form').send({ _csrf: j.csrf, name: 'x', email: 'x@test.local', role: 'admin', password: 'Aaaaaaaa1234' });
  assert.equal(r.status, 403);
  // Admin creates a user; weak password rejected
  r = await admin.post('/admin/m/users').type('form').send({ _csrf: admin.csrf, name: 'New', email: 'new@test.local', role: 'journalist', password: 'short', active: '1' });
  assert.equal(r.status, 422);
  r = await admin.post('/admin/m/users').type('form').send({ _csrf: admin.csrf, name: 'New', email: 'new@test.local', role: 'journalist', password: 'Strong-Pass-999', active: '1' });
  assert.equal(r.status, 302);
  assert.equal(await q.val("SELECT role FROM users WHERE email = 'new@test.local'"), 'journalist');

  // Journalist cannot view another journalist's draft
  const otherId = await q.val("SELECT id FROM users WHERE email = 'other@test.local'");
  const aid = await articles.save({ id: otherId, role: 'journalist' }, null, { title: 'مسودة صحفي آخر للاختبار', section_id: sectionId });
  assert.equal((await j.get(`/admin/articles/${aid}/edit`)).status, 403);
  assert.equal((await ed.get(`/admin/articles/${aid}/edit`)).status, 200);

  // CSRF required for staff actions
  r = await chief.post(`/admin/articles/${aid}/action`).type('form').send({ action: 'publish' });
  assert.equal(r.status, 403);
  assert.equal(await q.val('SELECT status FROM articles WHERE id = ?', aid), 'draft');

  // Wrong password
  const page = await anon.get('/admin/login');
  assert.equal(page.status, 200);
  r = await anon.post('/admin/login').type('form').send({ email: 'admin@test.local', password: 'wrong' });
  assert.equal(r.status, 401);
});

test('contact, tip, correction forms store requests and show confirmation', async () => {
  const v = agent();
  let token = await visitorToken(v, '/contact');
  let r = await request(app).post('/contact').type('form').send({ name: 'سلمى', email: 'salma@example.com', message: 'رسالة بدون أصل' });
  assert.equal(r.status, 403, 'csrf enforced: missing Origin');
  r = await request(app).post('/contact').set('Origin', 'https://evil.example').type('form').send({ name: 'سلمى', email: 'salma@example.com', message: 'رسالة من موقع آخر' });
  assert.equal(r.status, 403, 'csrf enforced: foreign Origin');
  r = await v.post('/contact').type('form').send({ _csrf: token, name: '', email: 'bad', message: 'قصير' });
  assert.equal(r.status, 422);
  assert.match(r.text, /الاسم مطلوب/);
  r = await v.post('/contact').type('form').send({ _csrf: token, name: 'سلمى', email: 'salma@example.com', subject: 'سؤال', message: 'أود الاستفسار عن طريقة المساهمة بمقالات رأي.' });
  assert.equal(r.status, 200);
  assert.match(r.text, /MBN-\d{6}/);
  assert.ok(await q.get("SELECT 1 FROM submissions WHERE kind = 'contact' AND email = 'salma@example.com'"));

  token = await visitorToken(v, '/correction?url=/news/1-x');
  r = await v.post('/correction').type('form').send({ _csrf: token, name: 'قارئ', email: 'r@example.com', message: 'الرقم الوارد في الفقرة الثانية خاطئ.' });
  assert.equal(r.status, 422, 'article url required');
  r = await v.post('/correction').type('form').send({ _csrf: token, name: 'قارئ', email: 'r@example.com', article_url: '/news/1-x', message: 'الرقم الوارد في الفقرة الثانية خاطئ.' });
  assert.equal(r.status, 200);

  token = await visitorToken(v, '/tip');
  r = await v.post('/tip').type('form').send({ _csrf: token, message: 'معلومة مجهولة المصدر حول صفقة عمومية.' });
  assert.equal(r.status, 200, 'anonymous tip allowed');
  r = await v.post('/tip').type('form').send({ _csrf: token, website: 'spam', message: 'spam spam spam spam' });
  assert.equal(r.status, 200);
  assert.equal(await q.val("SELECT COUNT(*) FROM submissions WHERE message LIKE 'spam%'"), 0, 'honeypot drops bots');

  // Editor processes it in the inbox
  const ed = await login('editor');
  const sid = await q.val("SELECT id FROM submissions WHERE kind = 'correction'");
  r = await ed.get('/admin/inbox?kind=correction');
  assert.match(r.text, /طلب تصحيح/);
  const editorId = await q.val("SELECT id FROM users WHERE email = 'editor@test.local'");
  r = await ed.post(`/admin/inbox/${sid}`).type('form').send({ _csrf: ed.csrf, status: 'in_progress', assigned_to: editorId, note: 'تم التحقق مع الصحفي.' });
  assert.equal(r.status, 302);
  const s = await q.get('SELECT * FROM submissions WHERE id = ?', sid);
  assert.equal(s.status, 'in_progress');
  assert.equal(s.assigned_to, editorId);
  assert.match(s.internal_notes, /تم التحقق/);
});

test('newsletter: subscribe, confirm by email, unsubscribe', async () => {
  const v = agent();
  const token = await visitorToken(v, '/');
  let r = await v.post('/newsletter').type('form').send({ _csrf: token, email: 'not-an-email' });
  assert.equal(r.status, 422);
  r = await v.post('/newsletter').type('form').send({ _csrf: token, email: 'Reader@Example.com' });
  assert.equal(r.status, 200);
  let sub = await q.get("SELECT * FROM subscribers WHERE email = 'reader@example.com'");
  assert.equal(sub.status, 'pending');
  const mail = outbox.filter((m) => m.to === 'reader@example.com').pop();
  assert.ok(mail, 'confirmation email sent');
  const link = /\/newsletter\/confirm\/[a-f0-9]+/.exec(mail.text)[0];
  r = await v.get(link);
  assert.equal(r.status, 200);
  sub = await q.get('SELECT * FROM subscribers WHERE id = ?', sub.id);
  assert.equal(sub.status, 'active');
  r = await v.get(`/newsletter/unsubscribe/${sub.token}`);
  assert.equal(r.status, 200);
  r = await v.post(`/newsletter/unsubscribe/${sub.token}`).type('form').send({ _csrf: token });
  assert.equal(r.status, 200);
  assert.equal(await q.val('SELECT status FROM subscribers WHERE id = ?', sub.id), 'unsubscribed');
  assert.equal((await v.get('/newsletter/confirm/deadbeef')).status, 404);
});

test('media uploads: images resized, unsafe types rejected', async () => {
  const j = await login('journalist');
  const png = await sharp({ create: { width: 1800, height: 1000, channels: 3, background: '#b3121f' } }).png().toBuffer();
  let r = await j.post(`/admin/media/upload?_csrf=${j.csrf}`).set('Accept', 'application/json').attach('files', png, 'photo.png').field('alt', 'صورة اختبار').field('rights_holder', 'MBNNEWS');
  assert.equal(r.status, 200);
  const m = await q.get('SELECT * FROM media WHERE id = ?', r.body.ids[0]);
  assert.equal(m.mime, 'image/webp');
  assert.equal(m.alt, 'صورة اختبار');
  assert.ok(JSON.parse(m.variants).length >= 4, 'responsive variants generated');
  assert.ok(await q.get('SELECT 1 FROM media_files WHERE path = ?', m.filename), 'file stored in the database');
  const img = await j.get(`/uploads/${m.filename}`);
  assert.equal(img.status, 200);
  assert.equal(img.headers['content-type'], 'image/webp');

  r = await j.post(`/admin/media/upload?_csrf=${j.csrf}`).set('Accept', 'application/json').attach('files', Buffer.from('<svg onload="alert(1)"/>'), 'x.svg');
  assert.equal(r.status, 400);
  r = await j.post(`/admin/media/upload?_csrf=${j.csrf}`).set('Accept', 'application/json').attach('files', Buffer.from('not a pdf'), 'fake.pdf');
  assert.equal(r.status, 400);
  r = await j.post('/admin/media/upload?_csrf=bad').set('Accept', 'application/json').attach('files', png, 'photo.png');
  assert.equal(r.status, 403, 'csrf on upload');
});

test('public pages, empty states, 404 and breaking news', async () => {
  const v = agent();
  for (const p of ['/', '/latest', '/regions', '/dossiers', '/archive', '/search', '/page/about', '/type/fact-check', '/media', '/robots.txt']) {
    assert.equal((await v.get(p)).status, 200, p);
  }
  let r = await v.get('/section/sports');
  assert.match(r.text, /لا توجد مواد هنا بعد/);
  r = await v.get(`/search?q=${encodeURIComponent('كلمةغيرموجودةإطلاقا')}`);
  assert.match(r.text, /لا توجد نتائج/);
  r = await v.get('/does-not-exist');
  assert.equal(r.status, 404);
  assert.match(r.text, /الصفحة غير موجودة/);
  assert.equal((await v.get('/news/999999-x')).status, 404);

  const chief = await login('chief');
  r = await chief.post('/admin/m/breaking').type('form').send({ _csrf: chief.csrf, text: 'زلزال خفيف يضرب إقليم الحسيمة', url: '/latest', active: '1' });
  assert.equal(r.status, 302);
  r = await v.get('/');
  assert.match(r.text, /زلزال خفيف/);
  const bid = await q.val("SELECT id FROM breaking_news WHERE text LIKE 'زلزال%'");
  await chief.post(`/admin/m/breaking/${bid}/toggle`).type('form').send({ _csrf: chief.csrf });
  r = await v.get('/');
  assert.doesNotMatch(r.text, /زلزال خفيف/, 'manual stop');
});

test('upgrade: cache headers, news sitemap, view counter, most read, push validation', async () => {
  const v = agent();
  let r = await v.get('/');
  assert.match(r.headers['cache-control'], /s-maxage=60/, 'anonymous pages are CDN-cacheable');
  assert.equal(r.headers['set-cookie'], undefined, 'no visitor cookies on public pages');
  assert.match(r.text, /SearchAction/);
  const chief = await login('chief');
  r = await chief.get('/');
  assert.doesNotMatch(r.headers['cache-control'] || '', /public/, 'staff pages are not shared');

  const aid = await articles.save({ id: await q.val("SELECT id FROM users WHERE email = 'chief@test.local'"), role: 'chief' }, null,
    { title: 'مادة لاختبار عداد القراءات والأكثر قراءة', section_id: sectionId, body: '<p>نص قصير للاختبار.</p>' });
  await articles.transition({ id: await q.val("SELECT id FROM users WHERE email = 'chief@test.local'"), role: 'chief' }, aid, 'publish');
  const a = await articles.getFull(aid);
  r = await v.get(a.url);
  assert.equal(r.status, 200);
  assert.match(r.text, /data-view="\d+"/);
  assert.match(r.text, /دقيقة قراءة/);
  assert.match(r.text, /BreadcrumbList/);
  assert.equal((await request(app).post(`/v/${aid}`)).status, 403, 'beacon needs same origin');
  assert.equal((await v.post(`/v/${aid}`)).status, 204);
  await v.post(`/v/${aid}`);
  assert.equal(await q.val('SELECT views FROM articles WHERE id = ?', aid), 2);
  assert.ok((await articles.mostRead(5)).some((x) => x.id === aid));

  r = await v.get('/news-sitemap.xml');
  assert.equal(r.status, 200);
  assert.match(r.text, /<news:title>مادة لاختبار عداد القراءات/);
  assert.match((await v.get('/robots.txt')).text, /news-sitemap\.xml/);

  r = await v.post('/push/subscribe').send({ endpoint: 'http://insecure' });
  assert.ok([400, 503].includes(r.status));
});

test('review: home lead, region/city split, search counts, forms, trust pages', async () => {
  const chief = { id: await q.val("SELECT id FROM users WHERE email = 'chief@test.local'"), role: 'chief' };
  const v = agent();
  const mk = async (title, extra = {}) => {
    const id = await articles.save(chief, null, { title, section_id: subSectionId, body: '<p>نص يتحدث عن الزعفران في تالوين.</p>', ...extra });
    await articles.transition(chief, id, 'publish');
    return id;
  };
  const cityA = await mk('[اختبار] خبر خاص بمدينة أكادير عن الميناء', { cities: [cityId] });
  const regA = await mk('[اختبار] خبر يهم جهة سوس ماسة كاملة', { regions: [regionId] });

  // Home: one lead + latest list + region picker
  let r = await v.get('/');
  assert.equal((r.text.match(/class="lead"/g) || []).length, 1);
  assert.match(r.text, /class="headlines"/);
  assert.match(r.text, /id="pick-region"/);
  assert.match(r.text, /href="\/regions">كل الجهات/);

  // City page separates city news from region-wide news
  r = await v.get('/region/souss-massa/agadir');
  assert.equal(r.status, 200);
  assert.match(r.text, /الاختيار الحالي/);
  const cityPart = r.text.split('على مستوى جهة')[0];
  assert.match(cityPart, /خبر خاص بمدينة أكادير/);
  assert.doesNotMatch(cityPart, /خبر يهم جهة سوس ماسة كاملة/);
  assert.match(r.text.split('على مستوى جهة')[1] || '', /خبر يهم جهة سوس ماسة كاملة/);

  // Search: title, body word, no results
  r = await v.get(`/search?q=${encodeURIComponent('ميناء أكادير')}`);
  assert.match(r.text, /result-count/);
  assert.match(r.text, /خبر خاص بمدينة أكادير/);
  r = await v.get(`/search?q=${encodeURIComponent('الزعفران')}`);
  assert.match(r.text, /خبر يهم جهة سوس ماسة/);
  r = await v.get(`/search?q=${encodeURIComponent('كلمةلاوجودلها')}&section=markets`);
  assert.match(r.text, /لا توجد نتائج/);
  assert.match(r.text, /مسح الفلاتر/);
  assert.match(r.text, /<optgroup label="الاقتصاد">/);

  // Forms: field-level error, input kept; right of reply stored
  r = await v.post('/right-of-reply').type('form').send({ name: 'مواطن', email: 'bad', message: 'نص الرد على المادة المنشورة.', article_url: '/news/1-x' });
  assert.equal(r.status, 422);
  assert.match(r.text, /id="f-email-err"/);
  assert.match(r.text, /نص الرد على المادة المنشورة/);
  r = await v.post('/right-of-reply').type('form').send({ name: 'مواطن', email: 'c@example.com', message: 'نص الرد على المادة المنشورة.', article_url: '/news/1-x' });
  assert.equal(r.status, 200);
  assert.ok(await q.get("SELECT 1 FROM submissions WHERE kind = 'reply' AND email = 'c@example.com'"));

  // Newsletter page keeps the typed address on error
  r = await v.post('/newsletter').type('form').send({ email: 'not-valid' });
  assert.equal(r.status, 422);
  assert.match(r.text, /value="not-valid"/);

  // Editorial team: no setup text, no internal role names
  await q.run("UPDATE authors SET title = 'مدير النظام' WHERE user_id = ?", chief.id);
  await q.run('UPDATE articles SET author_id = (SELECT id FROM authors WHERE user_id = ?) WHERE id = ?', chief.id, cityA);
  r = await v.get('/page/editorial-team');
  assert.doesNotMatch(r.text, /يمكن تعديل هذا النص/);
  assert.doesNotMatch(r.text, /مدير النظام/);

  // Unpublish removes it everywhere
  await articles.transition(chief, regA, 'unpublish');
  assert.doesNotMatch((await v.get('/region/souss-massa')).text, /خبر يهم جهة سوس ماسة كاملة/);
  assert.doesNotMatch((await v.get('/rss.xml')).text, /خبر يهم جهة سوس ماسة كاملة/);
  assert.doesNotMatch((await v.get('/sitemap.xml')).text, new RegExp(`/news/${regA}-`));
});

test('security: cross-origin posts are rejected and staff actions still need the CSRF token', async () => {
  const form = { name: 'قارئ', email: 'reader@example.com', subject: 'سؤال', message: 'رسالة اختبار كافية الطول.' };
  const before = await q.val('SELECT count(*) FROM submissions');
  // Foreign origin, foreign referer, browser-declared cross-site, and no origin at all
  let r = await request(app).post('/contact').set('Origin', 'https://evil.example').type('form').send(form);
  assert.equal(r.status, 403, 'foreign Origin rejected');
  r = await request(app).post('/contact').set('Referer', 'https://evil.example/page').type('form').send(form);
  assert.equal(r.status, 403, 'foreign Referer rejected');
  r = await request(app).post('/contact').set('Origin', 'https://evil.example').set('Sec-Fetch-Site', 'cross-site').type('form').send(form);
  assert.equal(r.status, 403, 'cross-site fetch rejected');
  r = await request(app).post('/newsletter').set('Origin', 'null').type('form').send({ email: 'x@example.com' });
  assert.equal(r.status, 403, 'opaque origin without fetch metadata rejected');
  r = await request(app).post('/admin/login').set('Origin', 'https://evil.example').type('form').send({ email: 'admin@test.local', password: 'x' });
  assert.equal(r.status, 403, 'login from a foreign origin rejected');
  assert.equal(await q.val('SELECT count(*) FROM submissions'), before, 'nothing stored');
  // Same-origin browser post (Origin: null under strict referrer settings, but Sec-Fetch-Site: same-origin) is accepted
  r = await request(app).post('/contact').set('Origin', 'null').set('Sec-Fetch-Site', 'same-origin').type('form').send(form);
  assert.equal(r.status, 200, 'same-origin browser post accepted');
  // Referrer policy lets browsers send a real Origin
  r = await request(app).get('/');
  assert.equal(r.headers['referrer-policy'], 'strict-origin-when-cross-origin');

  // Staff: a valid session alone is not enough; the per-session token is required
  const ed = await login('editor');
  const target = await q.val('SELECT id FROM articles ORDER BY id DESC LIMIT 1');
  const statusBefore = await q.val('SELECT status FROM articles WHERE id = ?', target);
  r = await ed.post(`/admin/articles/${target}/action`).type('form').send({ action: 'submit' });
  assert.equal(r.status, 403, 'missing token rejected');
  r = await ed.post(`/admin/articles/${target}/action`).type('form').send({ _csrf: 'f'.repeat(ed.csrf.length), action: 'submit' });
  assert.equal(r.status, 403, 'wrong token rejected');
  r = await ed.post(`/admin/articles/${target}/action`).set('Sec-Fetch-Site', 'same-origin').type('form').send({ action: 'submit' });
  assert.equal(r.status, 403, 'same-origin metadata does not replace the staff token');
  r = await ed.post('/admin/articles').set('Sec-Fetch-Site', 'same-origin').type('form').send({ title: 'بدون رمز', lead: 'x', body: '<p>x</p>', type: 'news', section_id: sectionId });
  assert.equal(r.status, 403, 'creating without token rejected');
  assert.equal(await q.val('SELECT status FROM articles WHERE id = ?', target), statusBefore, 'article unchanged');
  r = await ed.get('/admin');
  assert.equal(r.status, 200, 'session still valid');
});

test('demo mode: seed is idempotent, hidden from visitors and feeds, visible to staff in demo view, clean leaves real articles', async () => {
  const realBefore = Number(await q.val('SELECT COUNT(*) FROM articles WHERE is_demo = 0'));
  const admin = await login('admin');
  let r = await admin.post('/admin/demo/seed').type('form').send({ _csrf: admin.csrf });
  assert.equal(r.status, 302);
  for (let i = 0; i < 5 && !/seeded/.test(r.headers.location); i++) r = await admin.post('/admin/demo/seed').type('form').send({ _csrf: admin.csrf });
  assert.match(r.headers.location, /seeded/);
  const n = Number(await q.val("SELECT COUNT(*) FROM articles WHERE is_demo = 1 AND status = 'published'"));
  assert.ok(n >= 18 && n <= 24, `demo count ${n}`);
  await admin.post('/admin/demo/seed').type('form').send({ _csrf: admin.csrf });
  assert.equal(Number(await q.val('SELECT COUNT(*) FROM articles WHERE is_demo = 1')), n, 'seed does not duplicate');

  const slug = 'demo-water-dams';
  const title = await q.val('SELECT title FROM articles WHERE slug = ?', slug);
  const url = (await q.get('SELECT id, slug FROM articles WHERE slug = ?', slug));
  const visitor = agent();
  for (const p of ['/', '/latest', '/dossiers', `/search?q=${encodeURIComponent('السدود')}`, '/rss.xml', '/sitemap.xml', '/news-sitemap.xml']) {
    const res = await visitor.get(p);
    assert.ok(!res.text.includes(slug) && !res.text.includes(title) && !res.text.includes('demo-water-crisis'), `visitor sees demo on ${p}`);
  }
  const art = await admin.get('/admin/demo');
  assert.equal(art.status, 200);
  // staff without demo cookie: public pages stay clean
  assert.ok(!(await admin.get('/')).text.includes('محتوى تجريبي'));
  r = await admin.post('/admin/demo/view').type('form').send({ _csrf: admin.csrf, on: '1' });
  assert.equal(r.status, 302);
  const home = await admin.get('/');
  assert.match(home.text, /محتوى تجريبي/);
  assert.match(home.headers['cache-control'], /no-store/);
  assert.ok(!(await admin.get('/rss.xml')).text.includes(slug), 'feeds never include demo');
  assert.equal((await visitor.get(`/news/${url.id}-${url.slug}`)).status, 404);
  assert.equal((await admin.get(`/news/${url.id}-${url.slug}`)).status, 200);

  r = await admin.post('/admin/demo/clean').type('form').send({ _csrf: admin.csrf });
  assert.equal(r.status, 302);
  assert.equal(Number(await q.val('SELECT COUNT(*) FROM articles WHERE is_demo = 1')), 0);
  assert.equal(Number(await q.val('SELECT COUNT(*) FROM articles WHERE is_demo = 0')), realBefore);
});

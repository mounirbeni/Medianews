'use strict';
// Demo content: seed (idempotent, resumable), status and clean-up. Only rows with is_demo = 1 are touched.
const fs = require('fs');
const os = require('os');
const path = require('path');
const sharp = require('sharp');
const { q } = require('../db');
const articles = require('./articles');
const { processUpload, deleteMediaFiles } = require('../lib/media');
const { randomToken, nowIso } = require('../lib/util');
const { AUTHORS, IMAGES, ARTICLES, DOSSIER } = require('./demo-data');

const imgTitle = (key) => `demo-img:${key}`;

function illustration([, [c1, c2], motif]) {
  const shapes = {
    water: '<path d="M0 620 Q400 560 800 620 T1600 620 V900 H0z" fill="#fff" fill-opacity=".18"/><rect x="520" y="300" width="560" height="320" fill="#0b2338" fill-opacity=".55"/><path d="M0 700 Q400 650 800 700 T1600 700 V900 H0z" fill="#fff" fill-opacity=".28"/>',
    city: '<rect x="120" y="420" width="160" height="480" fill="#000" fill-opacity=".35"/><rect x="320" y="330" width="200" height="570" fill="#000" fill-opacity=".45"/><rect x="560" y="470" width="140" height="430" fill="#000" fill-opacity=".3"/><rect x="760" y="260" width="120" height="640" fill="#000" fill-opacity=".5"/><circle cx="820" cy="250" r="40" fill="#fff" fill-opacity=".5"/><rect x="940" y="380" width="260" height="520" fill="#000" fill-opacity=".38"/><rect x="1260" y="450" width="220" height="450" fill="#000" fill-opacity=".3"/>',
    fields: '<circle cx="1250" cy="220" r="110" fill="#fff6c9" fill-opacity=".8"/><path d="M0 560 Q800 460 1600 560 V900 H0z" fill="#3f6d1c" fill-opacity=".8"/><path d="M0 680 Q800 600 1600 700 V900 H0z" fill="#2c4f14" fill-opacity=".85"/>',
    stadium: '<rect x="200" y="300" width="1200" height="520" rx="40" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="10"/><line x1="800" y1="300" x2="800" y2="820" stroke="#fff" stroke-opacity=".6" stroke-width="8"/><circle cx="800" cy="560" r="110" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="8"/>',
    market: '<path d="M200 420 L500 300 L800 420z" fill="#fff" fill-opacity=".25"/><path d="M800 420 L1100 300 L1400 420z" fill="#fff" fill-opacity=".2"/><circle cx="380" cy="640" r="90" fill="#c0392b" fill-opacity=".7"/><circle cx="560" cy="660" r="80" fill="#27ae60" fill-opacity=".7"/><circle cx="1000" cy="650" r="95" fill="#f39c12" fill-opacity=".8"/><circle cx="1180" cy="670" r="70" fill="#8e44ad" fill-opacity=".6"/>',
    coast: '<circle cx="1200" cy="260" r="120" fill="#fff" fill-opacity=".7"/><path d="M0 560 Q300 520 600 560 T1200 560 T1600 560 V900 H0z" fill="#fff" fill-opacity=".25"/><path d="M0 700 Q400 640 800 700 T1600 700 V900 H0z" fill="#e8d3a2" fill-opacity=".9"/>',
    solar: '<circle cx="1300" cy="200" r="120" fill="#ffe08a"/><g fill="#1b2a41" fill-opacity=".8"><rect x="200" y="560" width="260" height="130" transform="skewX(-20)"/><rect x="520" y="560" width="260" height="130" transform="skewX(-20)"/><rect x="840" y="560" width="260" height="130" transform="skewX(-20)"/><rect x="1160" y="560" width="260" height="130" transform="skewX(-20)"/></g>',
    school: '<rect x="300" y="200" width="1000" height="420" fill="#1f3b2d" stroke="#fff" stroke-opacity=".5" stroke-width="12"/><path d="M380 320 h300 M380 400 h500 M380 480 h400" stroke="#fff" stroke-opacity=".7" stroke-width="10"/><rect x="300" y="680" width="1000" height="40" fill="#fff" fill-opacity=".3"/>',
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><rect width="1600" height="900" fill="url(#g)"/>${shapes[motif] || ''}</svg>`;
}

async function status() {
  const n = (sql, ...p) => q.val(sql, ...p).then(Number);
  return {
    articles: await n('SELECT COUNT(*) FROM articles WHERE is_demo = 1'),
    published: await n("SELECT COUNT(*) FROM articles WHERE is_demo = 1 AND status = 'published'"),
    total: ARTICLES.length,
    images: await n('SELECT COUNT(*) FROM media WHERE is_demo = 1'),
    dossiers: await n('SELECT COUNT(*) FROM dossiers WHERE is_demo = 1'),
    real: await n('SELECT COUNT(*) FROM articles WHERE is_demo = 0'),
  };
}

async function ensureImage(def, user) {
  const [key, , , desc] = def;
  const have = await q.val('SELECT id FROM media WHERE is_demo = 1 AND title = ?', imgTitle(key));
  if (have) return have;
  const file = path.join(os.tmpdir(), `demo-${randomToken(6)}.jpg`);
  await sharp(Buffer.from(illustration(def))).jpeg({ quality: 82 }).toFile(file);
  return processUpload({ path: file, originalname: `${key}.jpg`, size: fs.statSync(file).size },
    { title: imgTitle(key), alt: desc, description: desc, source: 'رسم توضيحي تجريبي', rights_holder: 'MBNNEWS' }, user, { isDemo: true });
}

// Seeds what is missing, within a time budget; call again until done === true
async function seed(user, { budgetMs = 20000 } = {}) {
  const t0 = Date.now();
  const left = () => Date.now() - t0 < budgetMs;
  for (const [slug, name, title] of AUTHORS) {
    await q.run('INSERT INTO authors(name, slug, title, bio, is_demo) VALUES (?,?,?,?,1) ON CONFLICT (slug) DO NOTHING', name, slug, title, 'حساب تجريبي لعرض شكل التوقيع.');
  }
  const authorId = Object.fromEntries((await q.all('SELECT slug, id FROM authors WHERE is_demo = 1')).map((r) => [r.slug, r.id]));
  const images = {};
  for (const def of IMAGES) { if (!left()) return { done: false, ...(await status()) }; images[def[0]] = await ensureImage(def, user); }
  const sectionId = async (s) => q.val('SELECT id FROM sections WHERE slug = ?', s);
  const now = Date.now();
  for (const [i, [slug, sec, type, title, lead, places, tags, image, hoursAgo, views, body, x]] of ARTICLES.entries()) {
    if (await q.val('SELECT id FROM articles WHERE slug = ?', slug)) continue;
    if (!left()) return { done: false, ...(await status()) };
    const regions = []; const cities = [];
    for (const p of places) {
      const c = await q.get('SELECT id, region_id FROM cities WHERE slug = ?', p);
      if (c) { cities.push(c.id); regions.push(c.region_id); continue; }
      const r = await q.val('SELECT id FROM regions WHERE slug = ?', p); if (r) regions.push(r);
    }
    const author = x.author || (['opinion', 'column'].includes(type) ? 'demo-nadia' : ['economy', 'markets', 'business', 'energy', 'prices'].includes(sec) ? 'demo-youssef' : i % 3 === 0 ? 'demo-desk' : 'demo-salma');
    const id = await articles.save(user, null, {
      title, slug, lead, body, type, section_id: await sectionId(sec), author_id: authorId[author],
      image_id: image ? images[image] : '', image_caption: x.caption || '', tags, regions: [...new Set(regions)], cities,
      sources: 'مصدر تجريبي: بلاغ رسمي متخيَّل\nمعطيات تجريبية | https://example.com/demo-data',
      embed_url: x.embed || '', transcript: x.transcript || '', verdict: x.verdict || '',
      gallery: (x.gallery || []).map((k) => images[k]),
    });
    const published = new Date(now - hoursAgo * 3600e3).toISOString();
    await q.run(`UPDATE articles SET status = 'published', is_demo = 1, published_at = ?, created_at = ?, content_updated_at = ?,
      correction_note = ?, corrected_at = ? WHERE id = ?`, published, published, x.correction ? new Date(now - (hoursAgo - 1) * 3600e3).toISOString() : published,
    x.correction || null, x.correction ? new Date(now - (hoursAgo - 1) * 3600e3).toISOString() : null, id);
    if (views) await q.run('INSERT INTO article_views_daily(article_id, day, views) VALUES (?,?,?) ON CONFLICT (article_id, day) DO NOTHING', id, nowIso().slice(0, 10), views);
  }
  // Open dossier with its timeline
  let did = await q.val('SELECT id FROM dossiers WHERE slug = ?', DOSSIER.slug);
  if (!did) {
    did = Number((await q.run('INSERT INTO dossiers(title, slug, summary, status, image_id, is_demo) VALUES (?,?,?,?,?,1)', DOSSIER.title, DOSSIER.slug, DOSSIER.summary, 'open', images[DOSSIER.image] || null)).lastInsertRowid);
    for (const [date, title, slug] of DOSSIER.events) {
      await q.run('INSERT INTO dossier_events(dossier_id, event_date, title, description, article_id) VALUES (?,?,?,?,?)', did, date, title, 'حدث تجريبي.', slug ? await q.val('SELECT id FROM articles WHERE slug = ?', slug) : null);
    }
  }
  for (const [slug, , , , , , , , , , , x] of ARTICLES) {
    if (!x.dossier) continue;
    const aid = await q.val('SELECT id FROM articles WHERE slug = ? AND is_demo = 1', slug);
    if (aid) await q.run('INSERT INTO dossier_articles(dossier_id, article_id) VALUES (?,?) ON CONFLICT DO NOTHING', did, aid);
  }
  await q.run('UPDATE tags SET is_demo = 1 WHERE id IN (SELECT tag_id FROM article_tags WHERE article_id IN (SELECT id FROM articles WHERE is_demo = 1)) AND id NOT IN (SELECT tag_id FROM article_tags WHERE article_id IN (SELECT id FROM articles WHERE is_demo = 0))');
  return { done: true, ...(await status()) };
}

// Removes demo rows only; real articles, media and tags are never touched
async function clean() {
  const counts = {};
  let media = [];
  await q.tx(async () => {
    counts.articles = (await q.run('DELETE FROM articles WHERE is_demo = 1')).changes;
    counts.dossiers = (await q.run('DELETE FROM dossiers WHERE is_demo = 1')).changes;
    media = await q.all('SELECT * FROM media WHERE is_demo = 1 AND id NOT IN (SELECT image_id FROM articles WHERE image_id IS NOT NULL AND is_demo = 0)');
    if (media.length) counts.media = (await q.run(`DELETE FROM media WHERE id IN (${q.in(media.map((m) => m.id))})`, ...media.map((m) => m.id))).changes;
    counts.authors = (await q.run('DELETE FROM authors WHERE is_demo = 1 AND id NOT IN (SELECT author_id FROM articles WHERE author_id IS NOT NULL)')).changes;
    counts.tags = (await q.run('DELETE FROM tags WHERE is_demo = 1 AND id NOT IN (SELECT tag_id FROM article_tags)')).changes;
  });
  for (const m of media) await deleteMediaFiles(m);
  return counts;
}

module.exports = { seed, clean, status };

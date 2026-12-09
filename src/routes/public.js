'use strict';
const { pub, showDemo } = require('./../lib/ctx');
const express = require('express');
const { q } = require('../db');
const articles = require('../services/articles');
const site = require('../services/site');
const time = require('../lib/time');
const { toInt, paginate, HttpError, stripHtml, truncate } = require('../lib/util');
const { thumbUrl } = require('../lib/media');
const config = require('../config');
const { ROLES } = require('../lib/auth');
const push = require('../services/push');
const { memo } = require('../lib/cache');

const mostRead = () => articles.mostRead(5, 2);

const router = express.Router();
const PER_PAGE = 15;
const notFound = (msg = 'الصفحة غير موجودة.') => new HttpError(404, msg);

async function pageList(req, filters, opts = {}) {
  const page = toInt(req.query.page, 1);
  const perPage = opts.perPage || PER_PAGE;
  const total = (await articles.list(filters, { limit: 0 })).total;
  const pg = paginate(total, page, perPage);
  const items = (await articles.list(filters, { limit: perPage, offset: pg.offset })).items;
  return { items, pg };
}



// ---------- Home ----------
router.get('/', async (req, res) => {
  const s = res.locals.settings;
  const jsonld = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebSite', '@id': `${config.siteUrl}/#website`, url: `${config.siteUrl}/`, name: config.siteName, inLanguage: 'ar-MA',
        potentialAction: { '@type': 'SearchAction', target: { '@type': 'EntryPoint', urlTemplate: `${config.siteUrl}/search?q={search_term_string}` }, 'query-input': 'required name=search_term_string' } },
      { '@type': 'NewsMediaOrganization', '@id': `${config.siteUrl}/#org`, name: config.siteName, url: `${config.siteUrl}/`, logo: { '@type': 'ImageObject', url: `${config.siteUrl}/static/img/icons/icon-512.png` } },
    ],
  };
  res.locals.meta = { title: `${config.siteName} — ${s.site_tagline}`, description: s.site_description, canonical: '/', type: 'website', jsonld };
  const [blocks, popular] = await Promise.all([site.homepage(s.home_lead_mode), mostRead()]);
  // Fixed reading order: lead story, latest, region picker, then the explainers/briefs/dossiers, then the rest
  const take = (kind) => blocks.filter((b) => b.kind === kind);
  const lead = (take('hero')[0]?.items || [])[0] || null;
  const latest = take('latest')[0] || null;
  if (latest) latest.items = latest.items.filter((a) => !lead || a.id !== lead.id).slice(0, 8);
  const regionsBlock = take('regions')[0] || null;
  if (regionsBlock) {
    const withNews = await q.all(`SELECT DISTINCT r.id FROM regions r WHERE EXISTS (SELECT 1 FROM article_regions ar JOIN articles a ON a.id = ar.article_id AND ${pub()} WHERE ar.region_id = r.id)
      OR EXISTS (SELECT 1 FROM article_cities ac JOIN cities c ON c.id = ac.city_id JOIN articles a ON a.id = ac.article_id AND ${pub()} WHERE c.region_id = r.id)`);
    const ids = new Set(withNews.map((r) => r.id));
    regionsBlock.regions = (regionsBlock.regions || []).filter((r) => ids.has(r.id));
  }
  const minute = take('minute');
  const featured = ['explain', 'dossiers'].flatMap(take);
  const rest = blocks.filter((b) => !['hero', 'latest', 'regions', 'minute', 'explain', 'dossiers'].includes(b.kind));
  // No article twice on the page: earlier blocks win (lead → latest → minute → the rest)
  const seen = new Set(lead ? [lead.id] : []);
  for (const b of [latest, ...minute, ...featured, ...rest]) {
    if (!b || !b.items) continue;
    b.items = b.items.filter((a) => !seen.has(a.id));
    b.items.forEach((a) => seen.add(a.id));
  }
  res.render('home', { lead, latest, regionsBlock, minute, featured, rest, popular: popular.length >= 3 ? popular : [] });
});

// ---------- Latest ----------
router.get('/latest', async (req, res) => {
  const sections = await q.all('SELECT id, name, slug, parent_id FROM sections WHERE active = 1 ORDER BY position, id');
  const f = {};
  const sec = sections.find((x) => x.slug === req.query.section);
  if (sec) f.sectionId = sec.id;
  if (/^\d{4}-\d{2}-\d{2}$/.test(req.query.date || '')) {
    const [y, m, d] = req.query.date.split('-').map(Number);
    [f.from, f.to] = time.localRange(y, m, d);
  }
  const { items, pg } = await pageList(req, f);
  res.locals.meta = { title: 'آخر الأخبار', description: 'آخر الأخبار المنشورة على MBNNEWS بترتيب النشر.', canonical: '/latest' };
  const filtered = Boolean(sec || f.from);
  res.render('list', { heading: 'آخر الأخبار', intro: null, items, pg, filters: { sections, section: sec ? sec.slug : '', date: f.from ? req.query.date : '' }, rss: '/rss.xml',
    emptyText: filtered ? 'لا توجد مواد تطابق هذه الفلاتر. جرّب قسمًا أو تاريخًا آخر، أو امسح الفلاتر.' : 'لم تُنشر أي مادة بعد.' });
});

// ---------- Section ----------
router.get('/section/:slug', async (req, res, next) => {
  const sec = await q.get('SELECT * FROM sections WHERE slug = ? AND active = 1', req.params.slug);
  if (!sec) return next(notFound('القسم غير موجود.'));
  const parent = sec.parent_id ? await q.get('SELECT * FROM sections WHERE id = ?', sec.parent_id) : null;
  const children = await q.all('SELECT * FROM sections WHERE parent_id = ? AND active = 1 ORDER BY position, id', parent ? parent.id : sec.id);
  const { items, pg } = await pageList(req, { sectionId: sec.id });
  res.locals.meta = { title: sec.name, description: sec.description || `أخبار ${sec.name} على MBNNEWS`, canonical: `/section/${sec.slug}${pg.page > 1 ? `?page=${pg.page}` : ''}` };
  res.render('list', { heading: sec.name, intro: sec.description, items, pg, section: sec, parent, children, rss: `/section/${sec.slug}/rss.xml`,
    crumbs: parent ? [{ name: parent.name, url: `/section/${parent.slug}` }] : [] });
});

// ---------- Regions ----------
async function regionsWithCities() {
  const regions = await q.all('SELECT * FROM regions ORDER BY position, id');
  const cities = await q.all('SELECT * FROM cities ORDER BY position, name');
  for (const r of regions) r.cities = cities.filter((c) => c.region_id === r.id);
  return regions;
}
router.get('/regions', async (req, res) => {
  if (req.query.region) return res.redirect(`/region/${encodeURIComponent(req.query.region)}${req.query.city ? `/${encodeURIComponent(req.query.city)}` : ''}`);
  res.locals.meta = { title: 'الجهات', description: 'أخبار جهات المغرب الاثنتي عشرة ومدنها.', canonical: '/regions' };
  const regions = await regionsWithCities();
  for (const r of regions) r.latest = await articles.latest(3, { regionId: r.id });
  res.render('regions', { regions });
});
router.get('/region/:slug{/:city}', async (req, res, next) => {
  const region = await q.get('SELECT * FROM regions WHERE slug = ?', req.params.slug);
  if (!region) return next(notFound('الجهة غير موجودة.'));
  let city = null;
  if (req.params.city) {
    city = await q.get('SELECT * FROM cities WHERE slug = ? AND region_id = ?', req.params.city, region.id);
    if (!city) return next(notFound('المدينة غير موجودة.'));
  }
  const { items, pg } = await pageList(req, city ? { cityId: city.id } : { regionId: region.id });
  // On a city page, region-wide stories (not tied to any single city) are listed separately
  const regionWide = city ? await articles.latest(6, { regionWide: region.id }) : [];
  const heading = city ? `أخبار ${city.name}` : `جهة ${region.name}`;
  res.locals.meta = { title: city ? `${city.name} — ${region.name}` : heading, description: `آخر أخبار ${city ? `${city.name} (${region.name})` : heading}`, canonical: `/region/${region.slug}${city ? `/${city.slug}` : ''}${pg.page > 1 ? `?page=${pg.page}` : ''}` };
  res.render('list', { heading, items, pg, regionPicker: { regions: await regionsWithCities(), region, city }, regionWide,
    emptyText: city ? `لم تُنشر بعد أخبار خاصة بمدينة ${city.name}.` : `لم تُنشر بعد أخبار عن جهة ${region.name}.`,
    crumbs: city ? [{ name: 'الجهات', url: '/regions' }, { name: region.name, url: `/region/${region.slug}` }] : [{ name: 'الجهات', url: '/regions' }] });
});

// ---------- Article ----------
async function renderArticle(req, res, a, { preview = false } = {}) {
  const isOpinion = articles.OPINION_TYPES.includes(a.type);
  const desc = a.seo_description || a.lead || truncate(stripHtml(a.body), 200);
  const img = a.image ? `${config.siteUrl}${thumbUrl(a.image, 1200)}` : null;
  const jsonld = {
    '@context': 'https://schema.org',
    '@type': isOpinion ? 'OpinionNewsArticle' : a.type === 'video' ? 'NewsArticle' : 'NewsArticle',
    headline: a.title.slice(0, 110),
    description: desc,
    mainEntityOfPage: `${config.siteUrl}${a.url}`,
    datePublished: a.published_at,
    dateModified: a.content_updated_at || a.published_at,
    inLanguage: 'ar-MA',
    articleSection: a.section_name || undefined,
    keywords: a.tags.map((t) => t.name).join(', ') || undefined,
    image: img ? [img] : undefined,
    author: a.author ? [{ '@type': 'Person', name: a.author.name, url: `${config.siteUrl}/author/${a.author.slug}` }] : [{ '@type': 'Organization', name: config.siteName }],
    publisher: { '@type': 'NewsMediaOrganization', name: config.siteName, url: config.siteUrl, logo: { '@type': 'ImageObject', url: `${config.siteUrl}/static/img/logo.png` } },
  };
  const crumbs = [{ name: 'الرئيسية', url: '/' }];
  if (a.parentSection) crumbs.push({ name: a.parentSection.name, url: `/section/${a.parentSection.slug}` });
  if (a.section_name) crumbs.push({ name: a.section_name, url: `/section/${a.section_slug}` });
  crumbs.push({ name: a.title, url: a.url });
  const breadcrumb = { '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: `${config.siteUrl}${c.url}` })) };
  a.readMin = articles.readingMinutes(a.body);
  res.locals.meta = {
    title: a.seo_title || a.title, description: desc, canonical: a.url, type: 'article', image: img,
    published: a.published_at, modified: a.content_updated_at, section: a.section_name, tags: a.tags.map((t) => t.name),
    jsonld: [jsonld, breadcrumb], noindex: preview,
  };
  if (preview) res.set('X-Robots-Tag', 'noindex, nofollow').set('Cache-Control', 'private, no-store');
  const live = a.status === 'published';
  const [related, popular] = live ? await Promise.all([articles.related(a), mostRead()]) : [[], []];
  res.render('article', { a, related, popular: popular.filter((p) => p.id !== a.id).slice(0, 5), preview, isOpinion });
}
router.get('/news/:idslug', async (req, res, next) => {
  const m = /^(\d+)(?:-(.*))?$/.exec(req.params.idslug);
  if (!m) return next();
  const a = await articles.getFull(Number(m[1]));
  if (!a || a.status !== 'published' || (a.is_demo && !showDemo())) return next(notFound('المادة غير موجودة أو لم تعد متاحة.'));
  if ((m[2] || '') !== a.slug) return res.redirect(301, a.url);
  await renderArticle(req, res, a);
});

// ---------- Content types ----------
router.get('/type/:slug', async (req, res, next) => {
  const type = articles.typeBySlug(req.params.slug);
  if (!type) return next(notFound());
  const types = type === 'opinion' ? articles.OPINION_TYPES : [type];
  const { items, pg } = await pageList(req, { types });
  const def = articles.TYPES[type];
  res.locals.meta = { title: def.plural, description: `${def.plural} — MBNNEWS`, canonical: `/type/${def.slug}` };
  res.render('list', { heading: def.plural, items, pg, showType: true });
});

// ---------- Media archive ----------
router.get('/media', async (req, res) => {
  const kinds = { video: 'فيديو', gallery: 'صور', audio: 'صوت' };
  const kind = kinds[req.query.kind] ? req.query.kind : null;
  const { items, pg } = await pageList(req, { types: kind ? [kind] : articles.MEDIA_TYPES }, { perPage: 18 });
  res.locals.meta = { title: 'ميديا', description: 'أرشيف الفيديو والصور والمواد الصوتية.', canonical: `/media${kind ? `?kind=${kind}` : ''}` };
  res.render('list', { heading: 'ميديا', items, pg, mediaTabs: { kinds, kind }, grid: true });
});

// ---------- Author / Tag ----------
router.get('/author/:slug', async (req, res, next) => {
  const au = await q.get('SELECT au.*, m.filename AS photo_file, m.variants AS photo_variants, m.alt AS photo_alt FROM authors au LEFT JOIN media m ON m.id = au.photo_id WHERE au.slug = ?', req.params.slug);
  if (!au) return next(notFound('الكاتب غير موجود.'));
  if (Object.values(ROLES).some((r) => r.label === au.title)) au.title = null;
  const { items, pg } = await pageList(req, { authorId: au.id });
  res.locals.meta = { title: au.name, description: au.bio ? truncate(au.bio, 180) : `مقالات ${au.name} على MBNNEWS`, canonical: `/author/${au.slug}`, type: 'profile' };
  res.render('list', { heading: au.name, items, pg, author: au, showType: true });
});
router.get('/tag/:slug', async (req, res, next) => {
  const tag = await q.get('SELECT * FROM tags WHERE slug = ?', req.params.slug);
  if (!tag) return next(notFound('الوسم غير موجود.'));
  const { items, pg } = await pageList(req, { tagId: tag.id });
  res.locals.meta = { title: `#${tag.name}`, description: tag.description || `كل ما نشرته MBNNEWS حول ${tag.name}`, canonical: `/tag/${tag.slug}` };
  res.render('list', { heading: `وسم: ${tag.name}`, intro: tag.description, items, pg, showType: true });
});

// ---------- Search ----------
router.get('/search', async (req, res) => {
  const text = String(req.query.q || '').trim().slice(0, 200);
  const sections = await q.all('SELECT id, name, slug, parent_id FROM sections WHERE active = 1 ORDER BY position, id');
  const regions = await q.all('SELECT id, name, slug FROM regions ORDER BY position, id');
  const f = { sort: req.query.sort === 'latest' ? 'latest' : 'relevance' };
  const sec = sections.find((s) => s.slug === req.query.section); if (sec) f.sectionId = sec.id;
  const reg = regions.find((r) => r.slug === req.query.region); if (reg) f.regionId = reg.id;
  if (articles.TYPES[req.query.type]) f.types = [req.query.type];
  const periods = { day: 1, week: 7, month: 30, year: 365 };
  if (periods[req.query.period]) f.from = new Date(Date.now() - periods[req.query.period] * 864e5).toISOString();
  let items = []; let pg = paginate(0, 1, PER_PAGE);
  if (text) {
    const total = (await articles.search(text, f, { limit: 0 })).total;
    pg = paginate(total, toInt(req.query.page, 1), PER_PAGE);
    items = (await articles.search(text, f, { limit: PER_PAGE, offset: pg.offset })).items;
  }
  res.locals.meta = { title: text ? `نتائج البحث: ${text}` : 'البحث', canonical: '/search', noindex: true };
  res.render('search', { text, items, pg, sections, regions, sel: { section: req.query.section || '', region: req.query.region || '', type: req.query.type || '', period: req.query.period || '', sort: f.sort } });
});

// ---------- Archive by date ----------
router.get('/archive{/:y}{/:m}{/:d}', async (req, res, next) => {
  for (const k of ['y', 'm', 'd']) if (req.params[k] !== undefined && !/^\d{1,4}$/.test(req.params[k])) return next(notFound());
  const y = toInt(req.params.y); const m = toInt(req.params.m); const d = toInt(req.params.d);
  if ((m && (m < 1 || m > 12)) || (d && (d < 1 || d > 31))) return next(notFound());
  res.locals.meta = { title: 'الأرشيف', description: 'أرشيف أخبار MBNNEWS حسب السنة والشهر واليوم.', canonical: req.path };
  const dates = (await q.all(`SELECT a.published_at FROM articles a WHERE ${pub()} ORDER BY a.published_at DESC`)).map((r) => time.localParts(r.published_at));
  const years = [...new Set(dates.map((p) => +p.year))];
  if (!y) return res.render('archive', { years, y, m, d, months: [], days: [], items: null, pg: null });
  const months = [...new Set(dates.filter((p) => +p.year === y).map((p) => +p.month))].sort((a, b) => a - b);
  const days = m ? [...new Set(dates.filter((p) => +p.year === y && +p.month === m).map((p) => +p.day))].sort((a, b) => a - b) : [];
  const [from, to] = time.localRange(y, m, d);
  const { items, pg } = await pageList(req, { from, to }, { perPage: 30 });
  res.render('archive', { years, y, m, d, months, days, items, pg });
});

// ---------- Dossiers ----------
router.get('/dossiers', async (req, res) => {
  const dossiers = await q.all(`SELECT d.*, m.filename AS img_file, m.variants AS img_variants, m.alt AS img_alt FROM dossiers d
    LEFT JOIN media m ON m.id = d.image_id WHERE d.published = 1${showDemo() ? '' : ' AND d.is_demo = 0'} ORDER BY d.status = 'open' DESC, d.position, d.updated_at DESC`);
  res.locals.meta = { title: 'الملفات المفتوحة', description: 'متابعة القضايا الكبرى بتسلسلها الزمني ووثائقها.', canonical: '/dossiers' };
  res.render('dossiers', { dossiers });
});
router.get('/dossier/:slug', async (req, res, next) => {
  const d = await q.get('SELECT d.*, m.filename AS img_file, m.variants AS img_variants, m.alt AS img_alt, m.width, m.height FROM dossiers d LEFT JOIN media m ON m.id = d.image_id WHERE d.slug = ? AND d.published = 1' + (showDemo() ? '' : ' AND d.is_demo = 0'), req.params.slug);
  if (!d) return next(notFound('الملف غير موجود.'));
  const events = await q.all(`SELECT e.*, a.title AS article_title, a.slug AS article_slug, a.status AS article_status, md.filename AS doc_file, md.title AS doc_title
    FROM dossier_events e LEFT JOIN articles a ON a.id = e.article_id LEFT JOIN media md ON md.id = e.document_id
    WHERE e.dossier_id = ? ORDER BY e.event_date DESC, e.id DESC`, d.id);
  const items = (await q.all(`${articles.CARD_SELECT} JOIN dossier_articles da ON da.article_id = a.id WHERE da.dossier_id = ? AND ${pub()} ORDER BY a.published_at DESC LIMIT 50`, d.id)).map(articles.card);
  const lastUpdate = [d.updated_at, ...items.map((i) => i.published_at)].sort().pop();
  res.locals.meta = { title: d.title, description: truncate(stripHtml(d.summary), 200), canonical: `/dossier/${d.slug}`, image: d.img_file ? `${config.siteUrl}${thumbUrl({ filename: d.img_file, variants: d.img_variants }, 1200)}` : null };
  res.render('dossier', { d, events, items, lastUpdate });
});

// ---------- Readership beacon (sent once per visit by the browser) ----------
router.post('/v/:id', async (req, res) => {
  const id = toInt(req.params.id);
  if (id) await articles.countView(id);
  res.set('Cache-Control', 'no-store').status(204).end();
});

// ---------- Web Push subscriptions (breaking news alerts) ----------
router.post('/push/subscribe', async (req, res) => {
  if (!push.enabled()) return res.status(503).json({ error: 'disabled' });
  if (!push.validSub(req.body)) return res.status(400).json({ error: 'invalid subscription' });
  await push.subscribe(req.body);
  res.set('Cache-Control', 'no-store').status(201).json({ ok: true });
});
router.post('/push/unsubscribe', async (req, res) => {
  await push.unsubscribe(req.body?.endpoint);
  res.set('Cache-Control', 'no-store').json({ ok: true });
});

// ---------- Offline fallback (served by the service worker when there is no connection) ----------
// ---------- App pages (phone navigation) ----------
router.get('/sections', async (req, res) => {
  res.locals.meta = { title: 'الأقسام', description: 'كل أقسام MBNNEWS وجهات المغرب ومدنها.', canonical: '/sections' };
  res.render('sections', { tree: await site.sectionsTree(), regions: await regionsWithCities(), TYPES: articles.TYPES });
});
router.get('/more', (req, res) => {
  res.locals.meta = { title: 'المزيد', description: 'صفحات الجريدة والتواصل والإعدادات.', canonical: '/more' };
  res.render('more');
});
router.get('/saved', (req, res) => {
  res.locals.meta = { title: 'المحفوظات', noindex: true };
  res.render('saved');
});
router.get('/offline', (req, res) => {
  res.locals.meta = { title: 'لا يوجد اتصال', noindex: true };
  res.render('offline');
});

// ---------- Static pages ----------
router.get('/page/:slug', async (req, res, next) => {
  const p = await q.get('SELECT * FROM pages WHERE slug = ?', req.params.slug);
  if (!p) return next(notFound());
  res.locals.meta = { title: p.title, description: truncate(stripHtml(p.body), 180), canonical: `/page/${p.slug}` };
  // Editorial team: only bylines with published work; internal role names are never shown
  const roleLabels = new Set(Object.values(ROLES).map((r) => r.label));
  const authors = p.slug === 'editorial-team'
    ? (await q.all(`SELECT au.* FROM authors au WHERE EXISTS (SELECT 1 FROM articles a WHERE a.author_id = au.id AND ${pub()}) ORDER BY au.name`))
      .map((au) => ({ ...au, title: roleLabels.has(au.title) ? null : au.title }))
    : null;
  res.render('page', { p, authors });
});

module.exports = router;
module.exports.renderArticle = renderArticle;

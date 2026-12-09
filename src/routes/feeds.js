'use strict';
const { pubStrict } = require('../lib/ctx');
const express = require('express');
const { q } = require('../db');
const config = require('../config');
const articles = require('../services/articles');
const { escapeHtml: x } = require('../lib/util');
const { thumbUrl } = require('../lib/media');

const router = express.Router();
const abs = (p) => `${config.siteUrl}${p}`;

function rss(res, title, link, items) {
  const body = items.map((a) => `  <item>
    <title>${x(a.title)}</title>
    <link>${x(abs(a.url))}</link>
    <guid isPermaLink="true">${x(abs(a.url))}</guid>
    <pubDate>${new Date(a.published_at).toUTCString()}</pubDate>
    ${a.section_name ? `<category>${x(a.section_name)}</category>` : ''}
    ${a.author_name ? `<dc:creator>${x(a.author_name)}</dc:creator>` : ''}
    <description>${x(a.lead || '')}</description>
    ${a.image ? `<enclosure url="${x(abs(thumbUrl(a.image, 1024)))}" type="image/webp" length="0"/>` : ''}
  </item>`).join('\n');
  res.type('application/rss+xml; charset=utf-8').set('Cache-Control', 'public, max-age=300').send(`<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
  <title>${x(title)}</title>
  <link>${x(abs(link))}</link>
  <atom:link href="${x(abs(link === '/' ? '/rss.xml' : `${link}/rss.xml`))}" rel="self" type="application/rss+xml"/>
  <description>${x(`${title} — MBNNEWS`)}</description>
  <language>ar-ma</language>
  <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
${body}
</channel>
</rss>`);
}

router.get('/rss.xml', async (req, res) => rss(res, 'MBNNEWS — آخر الأخبار', '/', await articles.latest(50)));
router.get('/section/:slug/rss.xml', async (req, res, next) => {
  const s = await q.get('SELECT * FROM sections WHERE slug = ? AND active = 1', req.params.slug);
  if (!s) return next();
  rss(res, `MBNNEWS — ${s.name}`, `/section/${s.slug}`, await articles.latest(50, { sectionId: s.id }));
});

router.get('/robots.txt', async (req, res) => {
  if (config.isPreview) return res.type('text/plain').send('User-agent: *\nDisallow: /\n');
  res.type('text/plain').send(`User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /search\nDisallow: /newsletter/\n\nSitemap: ${abs('/sitemap.xml')}\nSitemap: ${abs('/news-sitemap.xml')}\n`);
});

router.get('/sitemap.xml', async (req, res) => {
  const urls = [];
  const add = (loc, lastmod, freq = 'daily', prio) => urls.push(`<url><loc>${x(abs(loc))}</loc>${lastmod ? `<lastmod>${new Date(lastmod).toISOString()}</lastmod>` : ''}<changefreq>${freq}</changefreq>${prio ? `<priority>${prio}</priority>` : ''}</url>`);
  add('/', new Date(), 'hourly', '1.0');
  add('/latest', new Date(), 'hourly', '0.9');
  for (const s of await q.all('SELECT slug FROM sections WHERE active = 1')) add(`/section/${encodeURIComponent(s.slug)}`, null, 'hourly', '0.8');
  for (const r of await q.all('SELECT slug FROM regions')) add(`/region/${encodeURIComponent(r.slug)}`, null, 'daily', '0.6');
  for (const t of Object.values(articles.TYPES)) add(`/type/${t.slug}`, null, 'daily', '0.5');
  for (const a of await q.all(`SELECT a.id, a.slug, a.published_at, a.content_updated_at FROM articles a WHERE ${pubStrict()} ORDER BY a.published_at DESC LIMIT 45000`)) {
    add(`/news/${a.id}-${encodeURIComponent(a.slug)}`, a.content_updated_at || a.published_at, 'weekly', '0.7');
  }
  for (const au of await q.all(`SELECT slug FROM authors au WHERE EXISTS (SELECT 1 FROM articles a WHERE a.author_id = au.id AND ${pubStrict()})`)) add(`/author/${encodeURIComponent(au.slug)}`, null, 'weekly', '0.4');
  for (const t of await q.all(`SELECT DISTINCT t.slug FROM tags t JOIN article_tags at ON at.tag_id = t.id JOIN articles a ON a.id = at.article_id AND ${pubStrict()}`)) add(`/tag/${encodeURIComponent(t.slug)}`, null, 'weekly', '0.4');
  for (const d of await q.all('SELECT slug, updated_at FROM dossiers WHERE published = 1 AND is_demo = 0')) add(`/dossier/${encodeURIComponent(d.slug)}`, d.updated_at, 'daily', '0.6');
  for (const p of await q.all('SELECT slug, updated_at FROM pages')) add(`/page/${encodeURIComponent(p.slug)}`, p.updated_at, 'monthly', '0.3');
  res.type('application/xml; charset=utf-8').set('Cache-Control', 'public, max-age=600')
    .send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>`);
});

// Google News sitemap: articles published in the last 48 hours
router.get('/news-sitemap.xml', async (req, res) => {
  const since = new Date(Date.now() - 2 * 864e5).toISOString();
  const rows = await q.all(`SELECT a.id, a.slug, a.title, a.published_at FROM articles a WHERE ${pubStrict()} AND a.published_at >= ? ORDER BY a.published_at DESC LIMIT 1000`, since);
  const urls = rows.map((a) => `<url><loc>${x(abs(`/news/${a.id}-${encodeURIComponent(a.slug)}`))}</loc><news:news><news:publication><news:name>${x(config.siteName)}</news:name><news:language>ar</news:language></news:publication><news:publication_date>${new Date(a.published_at).toISOString()}</news:publication_date><news:title>${x(a.title)}</news:title></news:news></url>`);
  res.type('application/xml; charset=utf-8').set('Cache-Control', 'public, max-age=300')
    .send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">\n${urls.join('\n')}\n</urlset>`);
});

module.exports = router;

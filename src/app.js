'use strict';
const fs = require('fs');
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const config = require('./config');
const { q } = require('./db');
const auth = require('./lib/auth');
const time = require('./lib/time');
const media = require('./lib/media');
const util = require('./lib/util');
const site = require('./services/site');
const articles = require('./services/articles');
const { EMBED_HOSTS } = require('./lib/sanitize');
const scheduler = require('./services/scheduler');
const cache = require('./lib/cache');
const ctx = require('./lib/ctx');
const cdn = require('./lib/cdn');
const push = require('./services/push');

function imgTag(m, { sizes = '(max-width: 768px) 100vw, 640px', eager = false, cls = '', alt } = {}) {
  if (!m) return '';
  const a = util.escapeHtml(alt ?? m.alt ?? m.img_alt ?? '');
  const ss = media.srcset(m);
  return `<img src="${media.thumbUrl(m, 1024)}"${ss ? ` srcset="${ss}" sizes="${sizes}"` : ''} alt="${a}"${m.width ? ` width="${m.width}" height="${m.height}"` : ''} ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async"${cls ? ` class="${cls}"` : ''}>`;
}

function createApp({ serverless = false } = {}) {
  const app = express();
  app.set('views', path.join(__dirname, 'views'));
  app.set('view engine', 'ejs');
  app.set('trust proxy', config.trustProxy ? 1 : false);
  app.disable('x-powered-by');

  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'https:'],
        mediaSrc: ["'self'"],
        fontSrc: ["'self'"],
        frameSrc: EMBED_HOSTS.map((h) => `https://${h}`),
        formAction: ["'self'"],
        upgradeInsecureRequests: config.isProd ? [] : null,
      },
    },
    crossOriginEmbedderPolicy: false,
    // no-referrer makes browsers send "Origin: null" on form posts, which fails the same-origin check
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  }));

  // Preview deployments must never be indexed
  if (config.isPreview) app.use((req, res, next) => { res.set('X-Robots-Tag', 'noindex, nofollow'); next(); });

  const ASSET_V = require('crypto').createHash('md5').update(['css/site.css', 'js/site.js', 'js/theme.js', 'img/icons/icon-192.png'].map((f) => fs.readFileSync(path.join(config.root, 'public', f))).join('')).digest('hex').slice(0, 8);
  app.locals.av = ASSET_V;
  const staticOpts = { maxAge: config.isProd ? '7d' : 0 };
  app.use('/static', express.static(path.join(config.root, 'public'), staticOpts));
  app.use('/fonts/kufi', express.static(path.join(config.root, 'node_modules/@fontsource/noto-kufi-arabic'), { maxAge: '30d' }));
  app.use('/fonts/naskh', express.static(path.join(config.root, 'node_modules/@fontsource/noto-naskh-arabic'), { maxAge: '30d' }));
  // Progressive Web App: manifest + service worker at the root scope
  app.get('/manifest.webmanifest', (req, res) => res.type('application/manifest+json').set('Cache-Control', 'public, max-age=86400').sendFile(path.join(config.root, 'public/manifest.webmanifest')));
  app.get('/sw.js', (req, res) => res.type('application/javascript').set({ 'Cache-Control': 'no-cache', 'Service-Worker-Allowed': '/' }).sendFile(path.join(config.root, 'public/js/sw.js')));
  app.get('/favicon.ico', (req, res) => res.set('Cache-Control', 'public, max-age=604800').sendFile(path.join(config.root, 'public/img/brand/favicon.ico')));
  app.get('/apple-touch-icon.png', (req, res) => res.set('Cache-Control', 'public, max-age=604800').sendFile(path.join(config.root, 'public/img/icons/apple-touch-icon.png')));

  // Uploaded files are stored in the database (media_files) and cached by browsers/CDN
  app.get('/uploads/{*key}', async (req, res, next) => {
    const key = [].concat(req.params.key || []).join('/');
    if (!/^[\w\-/.]+$/.test(key) || key.includes('..')) return next();
    const f = await media.getFile(key);
    if (!f) return next();
    const data = Buffer.from(f.data);
    res.set({
      'Content-Type': f.mime, 'Cache-Control': 'public, max-age=31536000, immutable', 'Accept-Ranges': 'bytes',
      'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; media-src 'self'",
    });
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.get('range') || '');
    if (m && (m[1] || m[2])) {
      let start = m[1] ? Number(m[1]) : data.length - Number(m[2]);
      let end = m[1] && m[2] ? Number(m[2]) : data.length - 1;
      start = Math.max(0, start); end = Math.min(end, data.length - 1);
      if (start > end) return res.status(416).set('Content-Range', `bytes */${data.length}`).end();
      return res.status(206).set('Content-Range', `bytes ${start}-${end}/${data.length}`).send(data.subarray(start, end + 1));
    }
    res.send(data);
  });

  // Scheduled publishing: Vercel Cron endpoint (protected by CRON_SECRET) + lazy check on incoming requests
  app.get('/cron/publish', async (req, res) => {
    if (config.cronSecret ? req.get('authorization') !== `Bearer ${config.cronSecret}` : config.isProd) return res.status(401).json({ error: 'unauthorized' });
    res.set('Cache-Control', 'no-store').json({ published: await scheduler.tick() });
  });
  if (serverless) app.use(scheduler.lazy);

  app.use(express.urlencoded({ extended: true, limit: '2mb' }));
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());
  app.use(auth.loadUser);
  app.use(auth.csrfToken);
  app.use(auth.verifyCsrf);

  // Demo content: hidden from readers; staff see it in the newsroom and, when they switch it on, in the demo view.
  // Feeds and sitemaps never include it.
  app.use((req, res, next) => {
    const inAdmin = req.path.startsWith('/admin');
    const feed = /(\.xml|robots\.txt|\.webmanifest)$/.test(req.path);
    const demoView = Boolean(req.user) && !inAdmin && !feed && req.cookies?.mbn_demo === '1';
    res.locals.demoView = demoView;
    if (demoView) res.set('Cache-Control', 'private, no-store');
    ctx.run({ showDemo: Boolean(req.user) && (inAdmin || demoView) }, next);
  });

  // Any staff write may change menus, settings or breaking news: drop the in-process cache
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD' && req.path.startsWith('/admin')) {
      cache.clear();
      res.on('finish', cache.clear);
      return cdn.purgeAfterWrite(req, res, next);
    }
    next();
  });

  // Anonymous public pages are identical for every visitor: let the CDN cache them briefly
  app.use((req, res, next) => {
    if ((req.method === 'GET' || req.method === 'HEAD') && !req.user && !req.query.ok && !/^\/(admin|newsletter|cron|offline)(\/|$)/.test(req.path)) {
      res.set('Cache-Control', 'public, max-age=0, s-maxage=60, stale-while-revalidate=600');
      cdn.tag();
    }
    next();
  });

  // Shared view locals
  app.use(async (req, res, next) => {
    const L = res.locals;
    L.config = config;
    L.siteUrl = config.siteUrl;
    L.t = time;
    L.u = util;
    L.img = imgTag;
    L.thumbUrl = media.thumbUrl;
    L.mediaUrl = media.mediaUrl;
    L.TYPES = articles.TYPES;
    L.STATUSES = articles.STATUSES;
    L.VERDICTS = articles.VERDICTS;
    L.can = (perm) => auth.can(req.user, perm);
    L.ROLES = auth.ROLES;
    L.path = req.path;
    L.query = req.query;
    L.meta = {};
    L.qs = (extra = {}) => {
      const p = new URLSearchParams();
      for (const [k, v] of Object.entries({ ...req.query, ...extra })) if (v !== undefined && v !== '' && v !== null && typeof v !== 'object') p.set(k, v);
      const s = p.toString();
      return s ? `?${s}` : '?';
    };
    L.pushKey = push.enabled() ? config.vapid.publicKey : '';
    L.flash = null;
    if (req.query.ok) L.flash = { type: 'ok', text: String(req.query.ok).slice(0, 200) };
    if (!req.path.startsWith('/admin') || /^\/admin\/articles\/\d+\/preview$/.test(req.path)) {
      [L.settings, L.nav, L.headerLinks, L.footerLinks, L.footerPages, L.breaking, L.hasContent] = await Promise.all([
        site.settings(), site.sectionsTree({ menuOnly: true }), site.menu('header'), site.menu('footer'),
        site.footerPages(), site.activeBreaking(), site.hasContent(),
      ]);
      L.today = time.longDate(new Date());
      const freq = (L.settings.newsletter_frequency || '').trim();
      L.newsletterNote = freq ? `أبرز أخبار المغرب والعالم في بريدك، ${freq}.` : 'أبرز أخبار المغرب والعالم في بريدك، يرسلها فريق التحرير عند صدور ما يستحق المتابعة.';
    }
    next();
  });

  app.use(require('./routes/feeds'));
  app.use('/admin', require('./routes/admin'));
  app.use(require('./routes/forms'));
  app.use(require('./routes/public'));

  // Stored permanent redirects (e.g. slug changes, legacy URLs)
  app.use(async (req, res, next) => {
    if (req.method !== 'GET') return next();
    let p; try { p = decodeURIComponent(req.path); } catch { p = req.path; }
    const r = await q.get('SELECT to_path FROM redirects WHERE from_path = ? OR from_path = ?', p, req.path);
    if (r) return res.redirect(301, r.to_path.replace(/[^\x20-\x7E]/g, encodeURIComponent));
    next();
  });

  app.use((req, res) => {
    res.status(404).render(req.path.startsWith('/admin') && req.user ? 'admin/error' : 'error', { status: 404, message: 'الصفحة التي تبحث عنها غير موجودة أو نُقلت.' });
  });

  // eslint-disable-next-line no-unused-vars
  app.use(async (err, req, res, next) => {
    let status = err.status || err.statusCode || 500;
    let message = err.message;
    if (err.code === 'LIMIT_FILE_SIZE') { status = 413; message = `حجم الملف يتجاوز الحد المسموح (${config.maxUploadMb} ميغابايت).`; }
    if (status >= 500) { console.error(err); message = 'حدث خطأ في الخادم. نعمل على إصلاحه، حاول لاحقًا.'; }
    if (req.accepts(['html', 'json']) === 'json' || req.xhr) return res.status(status).set('Cache-Control', 'private, no-store').json({ error: message });
    res.status(status);
    if (status !== 404) res.set('Cache-Control', 'private, no-store');
    if (res.locals.pushKey === undefined) res.locals.pushKey = '';
    const view = req.path.startsWith('/admin') && req.user ? 'admin/error' : 'error';
    try {
      if (!res.locals.settings && view === 'error') {
        res.locals.settings = await site.settings(); res.locals.nav = await site.sectionsTree({ menuOnly: true }); res.locals.headerLinks = []; res.locals.footerLinks = []; res.locals.footerPages = []; res.locals.breaking = []; res.locals.today = ''; res.locals.hasContent = false; res.locals.newsletterNote = '';
      }
      res.render(view, { status, message });
    } catch (e) {
      console.error(e);
      res.type('text').send(message);
    }
  });

  return app;
}

module.exports = { createApp };

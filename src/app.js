'use strict';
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

function imgTag(m, { sizes = '(max-width: 768px) 100vw, 640px', eager = false, cls = '', alt } = {}) {
  if (!m) return '';
  const a = util.escapeHtml(alt ?? m.alt ?? m.img_alt ?? '');
  const ss = media.srcset(m);
  return `<img src="${media.thumbUrl(m, 1024)}"${ss ? ` srcset="${ss}" sizes="${sizes}"` : ''} alt="${a}"${m.width ? ` width="${m.width}" height="${m.height}"` : ''} ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async"${cls ? ` class="${cls}"` : ''}>`;
}

function createApp() {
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
  }));

  const staticOpts = { maxAge: config.isProd ? '7d' : 0 };
  app.use('/static', express.static(path.join(config.root, 'public'), staticOpts));
  app.use('/fonts/kufi', express.static(path.join(config.root, 'node_modules/@fontsource/noto-kufi-arabic'), { maxAge: '30d' }));
  app.use('/fonts/naskh', express.static(path.join(config.root, 'node_modules/@fontsource/noto-naskh-arabic'), { maxAge: '30d' }));
  app.use('/uploads', express.static(config.uploadDir, { maxAge: '30d', index: false, dotfiles: 'deny',
    setHeaders: (res) => { res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; media-src 'self'"); } }));

  app.use(express.urlencoded({ extended: true, limit: '2mb' }));
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());
  app.use(auth.loadUser);
  app.use(auth.csrfToken);
  app.use(auth.verifyCsrf);

  // Shared view locals
  app.use((req, res, next) => {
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
    L.flash = null;
    if (req.query.ok) L.flash = { type: 'ok', text: String(req.query.ok).slice(0, 200) };
    if (!req.path.startsWith('/admin') || /^\/admin\/articles\/\d+\/preview$/.test(req.path)) {
      L.settings = site.settings();
      L.nav = site.sectionsTree({ menuOnly: true });
      L.headerLinks = site.menu('header');
      L.footerLinks = site.menu('footer');
      L.footerPages = site.footerPages();
      L.breaking = site.activeBreaking();
      L.hasDemo = !!q.get('SELECT 1 FROM articles WHERE is_demo = 1 LIMIT 1');
      L.today = time.longDate(new Date());
    }
    next();
  });

  app.use(require('./routes/feeds'));
  app.use('/admin', require('./routes/admin'));
  app.use(require('./routes/forms'));
  app.use(require('./routes/public'));

  // Stored permanent redirects (e.g. slug changes, legacy URLs)
  app.use((req, res, next) => {
    if (req.method !== 'GET') return next();
    let p; try { p = decodeURIComponent(req.path); } catch { p = req.path; }
    const r = q.get('SELECT to_path FROM redirects WHERE from_path = ? OR from_path = ?', p, req.path);
    if (r) return res.redirect(301, r.to_path.replace(/[^\x20-\x7E]/g, encodeURIComponent));
    next();
  });

  app.use((req, res) => {
    res.status(404).render(req.path.startsWith('/admin') && req.user ? 'admin/error' : 'error', { status: 404, message: 'الصفحة التي تبحث عنها غير موجودة أو نُقلت.' });
  });

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    let status = err.status || err.statusCode || 500;
    let message = err.message;
    if (err.code === 'LIMIT_FILE_SIZE') { status = 413; message = `حجم الملف يتجاوز الحد المسموح (${config.maxUploadMb} ميغابايت).`; }
    if (status >= 500) { console.error(err); message = 'حدث خطأ في الخادم. نعمل على إصلاحه، حاول لاحقًا.'; }
    if (req.accepts(['html', 'json']) === 'json' || req.xhr) return res.status(status).json({ error: message });
    res.status(status);
    const view = req.path.startsWith('/admin') && req.user ? 'admin/error' : 'error';
    try {
      if (!res.locals.settings && view === 'error') {
        res.locals.settings = site.settings(); res.locals.nav = site.sectionsTree({ menuOnly: true }); res.locals.headerLinks = []; res.locals.footerLinks = []; res.locals.footerPages = []; res.locals.breaking = []; res.locals.today = '';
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

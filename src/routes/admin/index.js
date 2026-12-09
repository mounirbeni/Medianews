'use strict';
const express = require('express');
const rateLimit = require('express-rate-limit');
const { q } = require('../../db');
const config = require('../../config');
const auth = require('../../lib/auth');
const { PgStore } = require('../../lib/rate-store');
const { audit } = require('../../lib/audit');
const { clean, nowIso } = require('../../lib/util');
const articles = require('../../services/articles');

const router = express.Router();
router.use(async (req, res, next) => { res.set('X-Robots-Tag', 'noindex, nofollow').set('Cache-Control', 'private, no-store'); res.locals.meta = { noindex: true }; next(); });

const loginLimiter = rateLimit({
  windowMs: config.rate.loginWindowMin * 60 * 1000, limit: config.rate.loginMax, standardHeaders: 'draft-7', legacyHeaders: false,
  skipSuccessfulRequests: true, store: new PgStore('login'),
  handler: async (req, res) => res.status(429).render('admin/login', { error: 'محاولات دخول كثيرة. حاول مجددًا بعد بضع دقائق.', email: '', next: '' }),
});

const safeNext = (n) => (typeof n === 'string' && /^\/admin(\/|$)/.test(n) && !n.startsWith('//') ? n : '/admin');

router.get('/login', async (req, res) => {
  if (req.user) return res.redirect('/admin');
  res.render('admin/login', { error: null, email: '', next: safeNext(req.query.next) });
});

router.post('/login', loginLimiter, async (req, res) => {
  const email = clean(req.body.email, 254).toLowerCase();
  const u = await q.get('SELECT * FROM users WHERE email = ?', email);
  const ok = u && auth.verifyPassword(String(req.body.password || ''), u.password_hash);
  if (!ok || !u.active) {
    await audit(u || null, 'auth.login_failed', 'user', u?.id, { email, ip: req.ip });
    return res.status(401).render('admin/login', { error: 'البريد أو كلمة المرور غير صحيحة، أو الحساب معطّل.', email, next: safeNext(req.body.next) });
  }
  await auth.createSession(res, u.id);
  await q.run('UPDATE users SET last_login_at = ? WHERE id = ?', nowIso(), u.id);
  await audit(u, 'auth.login', 'user', u.id, { ip: req.ip });
  res.redirect(safeNext(req.body.next));
});

router.post('/logout', async (req, res) => {
  if (req.user) await audit(req.user, 'auth.logout', 'user', req.user.id);
  await auth.destroySession(req, res);
  res.redirect('/admin/login');
});

router.use(auth.requireStaff);

router.get('/', async (req, res) => {
  const u = req.user;
  const counts = Object.fromEntries((await q.all('SELECT status, COUNT(*) AS n FROM articles GROUP BY status')).map((r) => [r.status, r.n]));
  const mine = (await articles.list({ status: 'any', createdBy: u.id }, { limit: 8, order: 'a.updated_at DESC' })).items;
  const queue = auth.can(u, 'article.review') ? (await articles.list({ status: 'review' }, { limit: 10, order: 'a.updated_at ASC' })).items : [];
  const approved = auth.can(u, 'article.publish') ? (await articles.list({ status: 'approved' }, { limit: 10, order: 'a.updated_at ASC' })).items : [];
  const scheduled = (await articles.list({ status: 'scheduled' }, { limit: 10, order: 'a.scheduled_at ASC' })).items;
  const changes = (await articles.list({ status: 'changes_requested', createdBy: auth.can(u, 'article.review') ? undefined : u.id }, { limit: 10, order: 'a.updated_at DESC' })).items;
  const inbox = auth.can(u, 'submissions.manage') ? await q.val("SELECT COUNT(*) FROM submissions WHERE status = 'new'") : 0;
  const breaking = await q.val('SELECT COUNT(*) FROM breaking_news WHERE active = 1 AND (ends_at IS NULL OR ends_at > ?)', nowIso());
  const demo = await q.val('SELECT COUNT(*) FROM articles WHERE is_demo = 1');
  res.render('admin/dashboard', { counts, mine, queue, approved, scheduled, changes, inbox, breaking, demo });
});

router.use('/articles', require('./articles'));
router.use('/media', require('./media'));
router.use('/demo', require('./demo'));
router.use('/m', require('./crud'));
router.use(require('./misc'));

module.exports = router;

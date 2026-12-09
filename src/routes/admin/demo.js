'use strict';
// Demo mode: seed / clean demo content and toggle the staff-only demo view (cookie mbn_demo).
const express = require('express');
const config = require('../../config');
const { requirePerm } = require('../../lib/auth');
const { audit } = require('../../lib/audit');
const cache = require('../../lib/cache');
const demo = require('../../services/demo');

const router = express.Router();
const COOKIE = 'mbn_demo';

router.get('/', requirePerm('settings.manage'), async (req, res) => {
  res.render('admin/demo', { st: await demo.status(), on: req.cookies?.[COOKIE] === '1', msg: req.query.msg || '' });
});

router.post('/seed', requirePerm('settings.manage'), async (req, res) => {
  const r = await demo.seed(req.user, { budgetMs: process.env.VERCEL ? 7000 : 60000 });
  cache.clear();
  await audit(req.user, 'demo.seed', 'demo', null, `${r.articles} articles`);
  res.redirect(`/admin/demo?msg=${r.done ? 'seeded' : 'partial'}`);
});

router.post('/view', requirePerm('settings.manage'), (req, res) => {
  if (req.body.on === '1') {
    res.cookie(COOKIE, '1', { httpOnly: true, sameSite: 'lax', secure: config.isProd, path: '/', maxAge: 8 * 3600e3 });
    return res.redirect('/');
  }
  res.clearCookie(COOKIE, { path: '/' });
  res.redirect('/admin/demo?msg=off');
});

router.post('/clean', requirePerm('settings.manage'), async (req, res) => {
  const r = await demo.clean();
  cache.clear();
  res.clearCookie(COOKIE, { path: '/' });
  await audit(req.user, 'demo.clean', 'demo', null, JSON.stringify(r));
  res.redirect('/admin/demo?msg=cleaned');
});

module.exports = router;

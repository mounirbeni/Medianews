'use strict';
const express = require('express');
const { q } = require('../../db');
const articles = require('../../services/articles');
const { can, atLeast } = require('../../lib/auth');
const { HttpError, toInt, clean, paginate } = require('../../lib/util');
const time = require('../../lib/time');
const { renderArticle } = require('../public');

const router = express.Router();

function formData(a) {
  return {
    sections: q.all('SELECT id, name, parent_id FROM sections ORDER BY COALESCE(parent_id, id), parent_id IS NOT NULL, position'),
    authors: q.all('SELECT id, name FROM authors ORDER BY name'),
    regions: q.all('SELECT id, name FROM regions ORDER BY position, id'),
    cities: q.all('SELECT c.id, c.name, c.region_id FROM cities c ORDER BY c.name'),
    dossiers: q.all('SELECT id, title FROM dossiers ORDER BY updated_at DESC'),
    mediaById: (id) => (id ? q.get('SELECT * FROM media WHERE id = ?', id) : null),
    revisions: a?.id ? q.all('SELECT r.id, r.action, r.status, r.note, r.created_at, u.name AS user_name FROM revisions r LEFT JOIN users u ON u.id = r.user_id WHERE r.article_id = ? ORDER BY r.id DESC LIMIT 15', a.id) : [],
  };
}

function toForm(a) {
  return {
    ...a,
    tags: a.tags.map((t) => t.name).join('، '),
    sections: a.sections.map((s) => s.id),
    regions: a.regions.map((r) => r.id),
    cities: a.cities.map((c) => c.id),
    gallery: a.gallery.map((m) => m.id),
    dossiers: a.dossiers.map((d) => d.id),
    sources: articles.sourcesToText(a.sources),
  };
}

function loadFull(req) {
  const a = articles.getFull(toInt(req.params.id));
  if (!a) throw new HttpError(404, 'المادة غير موجودة.');
  if (!articles.canView(req.user, a)) throw new HttpError(403, 'لا يمكنك الاطلاع على هذه المادة.');
  return a;
}

// List with search / filters / sort
router.get('/', (req, res) => {
  const f = { status: articles.STATUSES[req.query.status] ? req.query.status : 'any' };
  if (!atLeast(req.user, 'editor') || req.query.mine) f.createdBy = req.user.id;
  if (req.query.q) f.title = clean(req.query.q, 100);
  if (articles.TYPES[req.query.type]) f.types = [req.query.type];
  if (toInt(req.query.section)) f.sectionId = toInt(req.query.section);
  if (toInt(req.query.author)) f.authorId = toInt(req.query.author);
  const sorts = { updated: 'a.updated_at DESC', published: 'a.published_at DESC NULLS LAST', created: 'a.created_at DESC', title: 'a.title ASC', scheduled: 'a.scheduled_at ASC NULLS LAST' };
  const sort = sorts[req.query.sort] ? req.query.sort : 'updated';
  const total = articles.list(f, { limit: 0 }).total;
  const pg = paginate(total, toInt(req.query.page, 1), 30);
  const items = articles.list(f, { limit: 30, offset: pg.offset, order: sorts[sort] }).items;
  res.render('admin/articles', { items, pg, sort, sections: q.all('SELECT id, name FROM sections ORDER BY position'), authors: q.all('SELECT id, name FROM authors ORDER BY name') });
});

router.get('/new', (req, res) => {
  res.render('admin/article-form', { a: { status: 'draft', type: req.query.type || 'news', tags: '', sections: [], regions: [], cities: [], gallery: [], dossiers: [], sources: '' }, errors: [], actions: [], canEdit: true, ...formData(null) });
});

router.post('/', (req, res) => {
  try {
    const id = articles.save(req.user, null, req.body);
    if (req.body.then === 'submit') articles.transition(req.user, id, 'submit');
    res.redirect(`/admin/articles/${id}/edit?ok=${encodeURIComponent(req.body.then === 'submit' ? 'تم الحفظ والإرسال للمراجعة.' : 'تم حفظ المسودة.')}`);
  } catch (e) {
    if (e.status !== 422) throw e;
    res.status(422).render('admin/article-form', { a: { ...req.body, status: 'draft', sections: [].concat(req.body.sections || []).map(Number), regions: [].concat(req.body.regions || []).map(Number), cities: [].concat(req.body.cities || []).map(Number), gallery: [].concat(req.body.gallery || []).map(Number), dossiers: [].concat(req.body.dossiers || []).map(Number) }, errors: e.errors || [e.message], actions: [], canEdit: true, ...formData(null) });
  }
});

router.get('/:id/edit', (req, res) => {
  const a = loadFull(req);
  res.render('admin/article-form', { a: toForm(a), errors: [], actions: articles.allowedActions(req.user, a), canEdit: articles.canEdit(req.user, a), ...formData(a) });
});

router.post('/:id', (req, res) => {
  const id = toInt(req.params.id);
  try {
    articles.save(req.user, id, req.body);
    if (req.body.then === 'submit') articles.transition(req.user, id, 'submit');
    res.redirect(`/admin/articles/${id}/edit?ok=${encodeURIComponent(req.body.then === 'submit' ? 'تم الحفظ والإرسال للمراجعة.' : 'تم الحفظ.')}`);
  } catch (e) {
    if (e.status !== 422) throw e;
    const a = loadFull(req);
    res.status(422).render('admin/article-form', { a: { ...toForm(a), ...req.body, sections: [].concat(req.body.sections || []).map(Number), regions: [].concat(req.body.regions || []).map(Number), cities: [].concat(req.body.cities || []).map(Number), gallery: [].concat(req.body.gallery || []).map(Number), dossiers: [].concat(req.body.dossiers || []).map(Number) }, errors: e.errors || [e.message], actions: articles.allowedActions(req.user, a), canEdit: true, ...formData(a) });
  }
});

router.post('/:id/action', (req, res) => {
  const id = toInt(req.params.id);
  const to = articles.transition(req.user, id, String(req.body.action || ''), { note: req.body.note, scheduledAt: req.body.scheduled_at });
  res.redirect(`/admin/articles/${id}/edit?ok=${encodeURIComponent(`تم. الحالة الآن: ${articles.STATUSES[to]}`)}`);
});

router.post('/:id/delete', (req, res) => {
  articles.remove(req.user, toInt(req.params.id));
  res.redirect(`/admin/articles?ok=${encodeURIComponent('تم حذف المادة.')}`);
});

// Restricted preview for staff (drafts, scheduled, etc.)
router.get('/:id/preview', (req, res) => {
  const a = loadFull(req);
  renderArticle(req, res, a, { preview: true });
});

router.get('/:id/revisions', (req, res) => {
  const a = loadFull(req);
  const revisions = q.all('SELECT r.*, u.name AS user_name FROM revisions r LEFT JOIN users u ON u.id = r.user_id WHERE r.article_id = ? ORDER BY r.id DESC', a.id);
  const audit = q.all("SELECT l.*, u.name AS user_name FROM audit_log l LEFT JOIN users u ON u.id = l.user_id WHERE l.entity = 'article' AND l.entity_id = ? ORDER BY l.id DESC", a.id);
  const view = toInt(req.query.view);
  const shown = view ? revisions.find((r) => r.id === view) : null;
  res.render('admin/revisions', { a, revisions, audit, shown: shown ? { ...shown, data: JSON.parse(shown.snapshot) } : null, canRestore: can(req.user, 'article.restore') });
});

router.post('/:id/revisions/:rid/restore', (req, res) => {
  const rev = q.get('SELECT * FROM revisions WHERE id = ? AND article_id = ?', toInt(req.params.rid), toInt(req.params.id));
  if (!rev) throw new HttpError(404, 'النسخة غير موجودة.');
  articles.restoreRevision(req.user, rev.id);
  res.redirect(`/admin/articles/${rev.article_id}/edit?ok=${encodeURIComponent(`تمت استعادة النسخة #${rev.id}.`)}`);
});

// JSON: article lookup for pickers (home blocks, dossiers)
router.get('/lookup.json', (req, res) => {
  const items = articles.list({ status: 'published', title: clean(req.query.q, 100) || undefined }, { limit: 20 }).items;
  res.json(items.map((a) => ({ id: a.id, title: a.title, date: time.dateTime(a.published_at) })));
});

module.exports = router;

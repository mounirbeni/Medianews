'use strict';
const express = require('express');
const { q } = require('../../db');
const articles = require('../../services/articles');
const { can, atLeast } = require('../../lib/auth');
const { HttpError, toInt, clean, paginate } = require('../../lib/util');
const time = require('../../lib/time');
const { renderArticle } = require('../public');

const router = express.Router();

// Preload media referenced by the form (views look them up synchronously)
async function mediaLookup(ids) {
  const list = [...new Set(ids.map(Number).filter(Boolean))];
  const rows = list.length ? await q.all(`SELECT * FROM media WHERE id IN (${q.in(list)})`, ...list) : [];
  const map = new Map(rows.map((m) => [m.id, m]));
  return (id) => map.get(Number(id)) || null;
}

async function formData(a, form) {
  return {
    sections: await q.all('SELECT id, name, parent_id FROM sections ORDER BY COALESCE(parent_id, id), parent_id IS NOT NULL, position'),
    authors: await q.all('SELECT id, name FROM authors ORDER BY name'),
    regions: await q.all('SELECT id, name FROM regions ORDER BY position, id'),
    cities: await q.all('SELECT c.id, c.name, c.region_id FROM cities c ORDER BY c.name'),
    dossiers: await q.all('SELECT id, title FROM dossiers ORDER BY updated_at DESC'),
    mediaById: await mediaLookup([form.image_id, form.media_id, form.subtitle_id, ...[].concat(form.gallery || [])]),
    revisions: a?.id ? await q.all('SELECT r.id, r.action, r.status, r.note, r.created_at, u.name AS user_name FROM revisions r LEFT JOIN users u ON u.id = r.user_id WHERE r.article_id = ? ORDER BY r.id DESC LIMIT 15', a.id) : [],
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

async function loadFull(req) {
  const a = await articles.getFull(toInt(req.params.id));
  if (!a) throw new HttpError(404, 'المادة غير موجودة.');
  if (!articles.canView(req.user, a)) throw new HttpError(403, 'لا يمكنك الاطلاع على هذه المادة.');
  return a;
}

// List with search / filters / sort
router.get('/', async (req, res) => {
  const f = { status: articles.STATUSES[req.query.status] ? req.query.status : 'any' };
  if (!atLeast(req.user, 'editor') || req.query.mine) f.createdBy = req.user.id;
  if (req.query.q) f.title = clean(req.query.q, 100);
  if (articles.TYPES[req.query.type]) f.types = [req.query.type];
  if (toInt(req.query.section)) f.sectionId = toInt(req.query.section);
  if (toInt(req.query.author)) f.authorId = toInt(req.query.author);
  const sorts = { updated: 'a.updated_at DESC', published: 'a.published_at DESC NULLS LAST', created: 'a.created_at DESC', title: 'a.title ASC', scheduled: 'a.scheduled_at ASC NULLS LAST' };
  const sort = sorts[req.query.sort] ? req.query.sort : 'updated';
  const total = (await articles.list(f, { limit: 0 })).total;
  const pg = paginate(total, toInt(req.query.page, 1), 30);
  const items = (await articles.list(f, { limit: 30, offset: pg.offset, order: sorts[sort] })).items;
  res.render('admin/articles', { items, pg, sort, sections: await q.all('SELECT id, name FROM sections ORDER BY position'), authors: await q.all('SELECT id, name FROM authors ORDER BY name') });
});

router.get('/new', async (req, res) => {
  const form = { status: 'draft', type: req.query.type || 'news', tags: '', sections: [], regions: [], cities: [], gallery: [], dossiers: [], sources: '' };
  res.render('admin/article-form', { a: form, errors: [], actions: [], canEdit: true, ...await formData(null, form) });
});

router.post('/', async (req, res) => {
  try {
    const id = await articles.save(req.user, null, req.body);
    if (req.body.then === 'submit') await articles.transition(req.user, id, 'submit');
    res.redirect(`/admin/articles/${id}/edit?ok=${encodeURIComponent(req.body.then === 'submit' ? 'تم الحفظ والإرسال للمراجعة.' : 'تم حفظ المسودة.')}`);
  } catch (e) {
    if (e.status !== 422) throw e;
    const form = { ...req.body, status: 'draft', sections: [].concat(req.body.sections || []).map(Number), regions: [].concat(req.body.regions || []).map(Number), cities: [].concat(req.body.cities || []).map(Number), gallery: [].concat(req.body.gallery || []).map(Number), dossiers: [].concat(req.body.dossiers || []).map(Number) };
    res.status(422).render('admin/article-form', { a: form, errors: e.errors || [e.message], actions: [], canEdit: true, ...await formData(null, form) });
  }
});

router.get('/:id/edit', async (req, res) => {
  const a = await loadFull(req);
  const form = toForm(a);
  res.render('admin/article-form', { a: form, errors: [], actions: articles.allowedActions(req.user, a), canEdit: articles.canEdit(req.user, a), ...await formData(a, form) });
});

router.post('/:id', async (req, res) => {
  const id = toInt(req.params.id);
  try {
    await articles.save(req.user, id, req.body);
    if (req.body.then === 'submit') await articles.transition(req.user, id, 'submit');
    res.redirect(`/admin/articles/${id}/edit?ok=${encodeURIComponent(req.body.then === 'submit' ? 'تم الحفظ والإرسال للمراجعة.' : 'تم الحفظ.')}`);
  } catch (e) {
    if (e.status !== 422) throw e;
    const a = await loadFull(req);
    const form = { ...toForm(a), ...req.body, sections: [].concat(req.body.sections || []).map(Number), regions: [].concat(req.body.regions || []).map(Number), cities: [].concat(req.body.cities || []).map(Number), gallery: [].concat(req.body.gallery || []).map(Number), dossiers: [].concat(req.body.dossiers || []).map(Number) };
    res.status(422).render('admin/article-form', { a: form, errors: e.errors || [e.message], actions: articles.allowedActions(req.user, a), canEdit: true, ...await formData(a, form) });
  }
});

router.post('/:id/action', async (req, res) => {
  const id = toInt(req.params.id);
  const to = await articles.transition(req.user, id, String(req.body.action || ''), { note: req.body.note, scheduledAt: req.body.scheduled_at });
  res.redirect(`/admin/articles/${id}/edit?ok=${encodeURIComponent(`تم. الحالة الآن: ${articles.STATUSES[to]}`)}`);
});

router.post('/:id/delete', async (req, res) => {
  await articles.remove(req.user, toInt(req.params.id));
  res.redirect(`/admin/articles?ok=${encodeURIComponent('تم حذف المادة.')}`);
});

// Restricted preview for staff (drafts, scheduled, etc.)
router.get('/:id/preview', async (req, res) => {
  const a = await loadFull(req);
  await renderArticle(req, res, a, { preview: true });
});

router.get('/:id/revisions', async (req, res) => {
  const a = await loadFull(req);
  const revisions = await q.all('SELECT r.*, u.name AS user_name FROM revisions r LEFT JOIN users u ON u.id = r.user_id WHERE r.article_id = ? ORDER BY r.id DESC', a.id);
  const audit = await q.all("SELECT l.*, u.name AS user_name FROM audit_log l LEFT JOIN users u ON u.id = l.user_id WHERE l.entity = 'article' AND l.entity_id = ? ORDER BY l.id DESC", a.id);
  const view = toInt(req.query.view);
  const shown = view ? revisions.find((r) => r.id === view) : null;
  res.render('admin/revisions', { a, revisions, audit, shown: shown ? { ...shown, data: JSON.parse(shown.snapshot) } : null, canRestore: can(req.user, 'article.restore') });
});

router.post('/:id/revisions/:rid/restore', async (req, res) => {
  const rev = await q.get('SELECT * FROM revisions WHERE id = ? AND article_id = ?', toInt(req.params.rid), toInt(req.params.id));
  if (!rev) throw new HttpError(404, 'النسخة غير موجودة.');
  await articles.restoreRevision(req.user, rev.id);
  res.redirect(`/admin/articles/${rev.article_id}/edit?ok=${encodeURIComponent(`تمت استعادة النسخة #${rev.id}.`)}`);
});

// JSON: article lookup for pickers (home blocks, dossiers)
router.get('/lookup.json', async (req, res) => {
  const items = (await articles.list({ status: 'published', title: clean(req.query.q, 100) || undefined }, { limit: 20 })).items;
  res.json(items.map((a) => ({ id: a.id, title: a.title, date: time.dateTime(a.published_at) })));
});

module.exports = router;

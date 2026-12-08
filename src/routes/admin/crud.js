'use strict';
const express = require('express');
const { q } = require('../../db');
const { can } = require('../../lib/auth');
const { HttpError, slugify, clean, toInt, paginate } = require('../../lib/util');
const { sanitizeRich } = require('../../lib/sanitize');
const time = require('../../lib/time');
const { audit } = require('../../lib/audit');
const { ENTITIES } = require('./entities');

const router = express.Router();

function entity(req) {
  const def = ENTITIES[req.params.entity];
  if (!def) throw new HttpError(404, 'غير موجود.');
  if (!can(req.user, def.perm)) throw new HttpError(403, 'ليست لديك صلاحية الوصول إلى هذا القسم.');
  return { ...def, key: req.params.entity };
}

function parse(def, body, existing, user) {
  const d = {};
  const errors = [];
  for (const f of def.fields) {
    if (f.virtual) continue;
    let v = body[f.name];
    switch (f.type) {
      case 'checkbox': v = v ? 1 : 0; break;
      case 'number': v = toInt(v, 0); break;
      case 'html': v = sanitizeRich(v); break;
      case 'datetime': v = v ? time.fromLocalInput(v) : null; if (body[f.name] && !v) errors.push(`${f.label}: تاريخ غير صالح.`); break;
      case 'media': v = toInt(v) || null; break;
      case 'select': v = clean(v, 100); if (f.int) v = toInt(v) || null; else v = v || null;
        if (v != null && !f.options().some(([k]) => String(k) === String(v))) { errors.push(`${f.label}: قيمة غير صالحة.`); v = null; }
        break;
      case 'slug': v = slugify(clean(v, 120) || clean(body[f.from], 120) || ''); break;
      default: v = clean(v, f.max || 1000) || null;
    }
    if (f.required && (v === null || v === '')) errors.push(`${f.label} مطلوب.`);
    d[f.name] = v;
  }
  for (const f of def.fields.filter((x) => x.unique)) {
    if (d[f.name] && q.get(`SELECT 1 FROM ${def.table} WHERE ${f.name} = ? AND id != ?`, d[f.name], existing?.id || 0)) {
      if (f.type === 'slug') { let i = 2; const base = d[f.name]; while (q.get(`SELECT 1 FROM ${def.table} WHERE ${f.name} = ? AND id != ?`, `${base}-${i}`, existing?.id || 0)) i++; d[f.name] = `${base}-${i}`; }
      else errors.push(`${f.label}: القيمة مستعملة من قبل.`);
    }
  }
  if (def.validate) errors.push(...def.validate(d, existing, body, user));
  return { d, errors };
}

const formValues = (def, row) => {
  const v = { ...(row || {}) };
  for (const f of def.fields) {
    if (!row && f.default !== undefined) v[f.name] = f.default;
    if (f.type === 'datetime' && v[f.name]) v[f.name] = time.toLocalInput(v[f.name]);
  }
  return v;
};

function renderForm(res, def, row, values, errors = []) {
  const extra = def.extra === 'dossier-events' && row ? {
    events: q.all(`SELECT e.*, a.title AS article_title, m.title AS doc_title FROM dossier_events e LEFT JOIN articles a ON a.id = e.article_id
      LEFT JOIN media m ON m.id = e.document_id WHERE e.dossier_id = ? ORDER BY e.event_date DESC, e.id DESC`, row.id),
    linked: q.all('SELECT a.id, a.title, a.status FROM dossier_articles x JOIN articles a ON a.id = x.article_id WHERE x.dossier_id = ? ORDER BY a.published_at DESC', row.id),
  } : null;
  res.status(errors.length ? 422 : 200).render('admin/crud-form', { def, row, values, errors, extra, mediaById: (id) => (id ? q.get('SELECT * FROM media WHERE id = ?', id) : null) });
}

router.get('/:entity', (req, res) => {
  const def = entity(req);
  const where = []; const params = [];
  const text = clean(req.query.q, 100);
  if (text && def.search) { where.push(`(${def.search.map((c) => `${c} LIKE ?`).join(' OR ')})`); params.push(...def.search.map(() => `%${text}%`)); }
  if (def.filter && req.query[def.filter.key]) { where.push(`${def.filter.col} = ?`); params.push(req.query[def.filter.key]); }
  const w = where.length ? ` WHERE ${where.join(' AND ')}` : '';
  const sortKey = def.sorts[req.query.sort] ? req.query.sort : Object.keys(def.sorts)[0];
  const total = q.val(`SELECT COUNT(*) FROM (${def.listSql}${w})`, ...params);
  const pg = paginate(total, toInt(req.query.page, 1), 50);
  const rows = q.all(`${def.listSql}${w} ORDER BY ${def.sorts[sortKey]} LIMIT 50 OFFSET ?`, ...params, pg.offset);
  res.render('admin/crud-list', { def, rows, pg, text, sortKey, filterOptions: def.filter ? def.filter.options() : null });
});

router.get('/:entity/new', (req, res) => {
  const def = entity(req);
  renderForm(res, def, null, formValues(def, null));
});

router.post('/:entity', (req, res) => {
  const def = entity(req);
  const { d, errors } = parse(def, req.body, null, req.user);
  if (errors.length) return renderForm(res, def, null, { ...req.body, ...d }, errors);
  if (def.stamp) d[def.stamp] = req.user.id;
  const cols = Object.keys(d);
  const id = Number(q.run(`INSERT INTO ${def.table}(${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`, ...cols.map((c) => d[c])).lastInsertRowid);
  if (def.afterSave) def.afterSave(id, d, null);
  audit(req.user, `${def.key}.create`, def.key, id, { name: d.name || d.title || d.label || d.text || d.email });
  res.redirect(`/admin/m/${def.key}/${id}/edit?ok=${encodeURIComponent('تم الحفظ.')}`);
});

router.post('/:entity/reorder', (req, res) => {
  const def = entity(req);
  if (!def.orderable) throw new HttpError(400, 'غير قابل لإعادة الترتيب.');
  const pos = req.body.position || {};
  q.tx(() => { for (const [id, p] of Object.entries(pos)) q.run(`UPDATE ${def.table} SET position = ? WHERE id = ?`, toInt(p, 0), toInt(id)); });
  audit(req.user, `${def.key}.reorder`, def.key, null);
  res.redirect(`/admin/m/${def.key}?ok=${encodeURIComponent('تم حفظ الترتيب.')}`);
});

const load = (def, id) => { const r = q.get(`SELECT * FROM ${def.table} WHERE id = ?`, id); if (!r) throw new HttpError(404, 'العنصر غير موجود.'); return r; };

router.get('/:entity/:id/edit', (req, res) => {
  const def = entity(req);
  const row = load(def, toInt(req.params.id));
  if (def.publicUrl && def.key === 'cities') row.region_slug = q.val('SELECT slug FROM regions WHERE id = ?', row.region_id);
  renderForm(res, def, row, formValues(def, row));
});

router.post('/:entity/:id', (req, res) => {
  const def = entity(req);
  const row = load(def, toInt(req.params.id));
  const { d, errors } = parse(def, req.body, row, req.user);
  if (errors.length) return renderForm(res, def, row, { ...row, ...req.body, ...d }, errors);
  if (def.touch) d[def.touch] = new Date().toISOString();
  const cols = Object.keys(d);
  q.run(`UPDATE ${def.table} SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`, ...cols.map((c) => d[c]), row.id);
  if (def.afterSave) def.afterSave(row.id, d, row);
  audit(req.user, `${def.key}.update`, def.key, row.id, { name: d.name || d.title || d.label || d.text || d.email });
  res.redirect(`/admin/m/${def.key}/${row.id}/edit?ok=${encodeURIComponent('تم الحفظ.')}`);
});

router.post('/:entity/:id/toggle', (req, res) => {
  const def = entity(req);
  if (!def.toggle) throw new HttpError(400, 'غير مدعوم.');
  const row = load(def, toInt(req.params.id));
  if (def.key === 'users' && row.id === req.user.id) throw new HttpError(400, 'لا يمكنك تعطيل حسابك.');
  q.run(`UPDATE ${def.table} SET ${def.toggle} = ? WHERE id = ?`, row[def.toggle] ? 0 : 1, row.id);
  if (def.key === 'users' && row[def.toggle]) q.run('DELETE FROM sessions WHERE user_id = ?', row.id);
  audit(req.user, `${def.key}.${row[def.toggle] ? 'disable' : 'enable'}`, def.key, row.id);
  res.redirect(req.get('referer')?.includes('/admin/') ? req.get('referer') : `/admin/m/${def.key}`);
});

router.post('/:entity/:id/delete', (req, res) => {
  const def = entity(req);
  const row = load(def, toInt(req.params.id));
  const blocked = def.beforeDelete?.(row, req.user);
  if (blocked) throw new HttpError(400, blocked);
  if (def.key === 'users' && q.get('SELECT 1 FROM articles WHERE created_by = ? LIMIT 1', row.id)) {
    throw new HttpError(400, 'لهذا المستخدم مواد مرتبطة. عطّل الحساب بدل حذفه.');
  }
  q.run(`DELETE FROM ${def.table} WHERE id = ?`, row.id);
  audit(req.user, `${def.key}.delete`, def.key, row.id, { name: row.name || row.title || row.label || row.text || row.email });
  res.redirect(`/admin/m/${def.key}?ok=${encodeURIComponent('تم الحذف.')}`);
});

// Dossier timeline events & linked articles
router.post('/dossiers/:id/events', (req, res) => {
  const def = entity({ ...req, params: { entity: 'dossiers' }, user: req.user });
  const row = load(def, toInt(req.params.id));
  const date = /^\d{4}-\d{2}-\d{2}$/.test(req.body.event_date || '') ? req.body.event_date : null;
  const title = clean(req.body.title, 300);
  if (!date || !title) throw new HttpError(422, 'التاريخ والعنوان مطلوبان للحدث.');
  const url = clean(req.body.url, 500);
  if (url && !/^(https?:\/\/|\/)/.test(url)) throw new HttpError(422, 'رابط غير صالح.');
  const articleId = toInt(req.body.article_id); const docId = toInt(req.body.document_id);
  q.run('INSERT INTO dossier_events(dossier_id, event_date, title, description, article_id, url, document_id) VALUES (?,?,?,?,?,?,?)',
    row.id, date, title, clean(req.body.description, 3000) || null,
    articleId && q.get('SELECT 1 FROM articles WHERE id = ?', articleId) ? articleId : null, url || null,
    docId && q.get('SELECT 1 FROM media WHERE id = ?', docId) ? docId : null);
  q.run('UPDATE dossiers SET updated_at = ? WHERE id = ?', new Date().toISOString(), row.id);
  audit(req.user, 'dossiers.event_add', 'dossiers', row.id, { title });
  res.redirect(`/admin/m/dossiers/${row.id}/edit?ok=${encodeURIComponent('أضيف الحدث.')}#events`);
});
router.post('/dossiers/:id/events/:eid/delete', (req, res) => {
  const def = entity({ ...req, params: { entity: 'dossiers' }, user: req.user });
  const row = load(def, toInt(req.params.id));
  q.run('DELETE FROM dossier_events WHERE id = ? AND dossier_id = ?', toInt(req.params.eid), row.id);
  audit(req.user, 'dossiers.event_delete', 'dossiers', row.id);
  res.redirect(`/admin/m/dossiers/${row.id}/edit#events`);
});
router.post('/dossiers/:id/articles', (req, res) => {
  const def = entity({ ...req, params: { entity: 'dossiers' }, user: req.user });
  const row = load(def, toInt(req.params.id));
  const aid = toInt(req.body.article_id);
  if (req.body.remove) q.run('DELETE FROM dossier_articles WHERE dossier_id = ? AND article_id = ?', row.id, aid);
  else if (aid && q.get('SELECT 1 FROM articles WHERE id = ?', aid)) q.run('INSERT OR IGNORE INTO dossier_articles(dossier_id, article_id) VALUES (?,?)', row.id, aid);
  else throw new HttpError(422, 'رقم المادة غير صحيح.');
  q.run('UPDATE dossiers SET updated_at = ? WHERE id = ?', new Date().toISOString(), row.id);
  res.redirect(`/admin/m/dossiers/${row.id}/edit#linked`);
});

module.exports = router;

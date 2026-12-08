'use strict';
const express = require('express');
const { q } = require('../../db');
const { upload, processUpload, deleteMediaFiles, thumbUrl, mediaUrl, srcset } = require('../../lib/media');
const { can, requirePerm, verifyCsrfAfterUpload } = require('../../lib/auth');
const { HttpError, toInt, clean, paginate } = require('../../lib/util');
const { audit } = require('../../lib/audit');

const router = express.Router();
const KINDS = { image: 'صور', video: 'فيديو', audio: 'صوت', document: 'وثائق', subtitle: 'ترجمات' };

function query(req, limit) {
  const where = []; const params = [];
  if (KINDS[req.query.kind]) { where.push('m.kind = ?'); params.push(req.query.kind); }
  const text = clean(req.query.q, 100);
  if (text) { where.push('(m.title LIKE ? OR m.description LIKE ? OR m.alt LIKE ? OR m.original_name LIKE ? OR m.rights_holder LIKE ?)'); params.push(...Array(5).fill(`%${text}%`)); }
  if (req.query.mine) { where.push('m.uploaded_by = ?'); params.push(req.user.id); }
  const w = where.length ? ` WHERE ${where.join(' AND ')}` : '';
  const sorts = { new: 'm.id DESC', old: 'm.id ASC', title: 'm.title ASC', size: 'm.size DESC' };
  const sort = sorts[req.query.sort] ? req.query.sort : 'new';
  const total = q.val(`SELECT COUNT(*) FROM media m${w}`, ...params);
  const pg = paginate(total, toInt(req.query.page, 1), limit);
  const rows = q.all(`SELECT m.*, u.name AS uploader FROM media m LEFT JOIN users u ON u.id = m.uploaded_by${w} ORDER BY ${sorts[sort]} LIMIT ? OFFSET ?`, ...params, limit, pg.offset);
  return { rows, pg, sort, text };
}

router.get('/', (req, res) => {
  const { rows, pg, sort, text } = query(req, 40);
  res.render('admin/media', { rows, pg, sort, text, KINDS });
});

// JSON for the media picker in editors
router.get('/picker.json', (req, res) => {
  const { rows, pg } = query(req, 24);
  res.json({ page: pg.page, pages: pg.pages, items: rows.map((m) => ({ id: m.id, kind: m.kind, title: m.title, alt: m.alt, url: mediaUrl(m), thumb: m.kind === 'image' ? thumbUrl(m, 320) : null, srcset: srcset(m), width: m.width, height: m.height, source: m.source, rights: m.rights_holder, caption: m.description })) });
});

router.post('/upload', requirePerm('media.upload'), upload.array('files', 20), verifyCsrfAfterUpload, async (req, res) => {
  if (!req.files?.length) throw new HttpError(400, 'اختر ملفًا واحدًا على الأقل.');
  const meta = { title: clean(req.body.title, 200), description: clean(req.body.description, 1000), alt: clean(req.body.alt, 300), source: clean(req.body.source, 200), rights_holder: clean(req.body.rights_holder, 200) };
  const ids = [];
  const errors = [];
  for (const f of req.files) {
    try { ids.push(await processUpload(f, req.files.length > 1 ? { ...meta, title: '' } : meta, req.user)); }
    catch (e) { errors.push(`${f.originalname}: ${e.message}`); }
  }
  for (const id of ids) audit(req.user, 'media.upload', 'media', id);
  if (req.xhr || req.accepts(['html', 'json']) === 'json') {
    return res.status(ids.length ? 200 : 400).json({ ids, errors, items: ids.map((id) => { const m = q.get('SELECT * FROM media WHERE id = ?', id); return { id, kind: m.kind, title: m.title, url: mediaUrl(m), thumb: m.kind === 'image' ? thumbUrl(m, 320) : null, srcset: srcset(m), alt: m.alt, width: m.width, height: m.height }; }) });
  }
  if (!ids.length) throw new HttpError(400, errors.join(' — '));
  res.redirect(ids.length === 1 ? `/admin/media/${ids[0]}?ok=${encodeURIComponent('تم الرفع. أكمل بيانات الملف.')}` : `/admin/media?ok=${encodeURIComponent(`تم رفع ${ids.length} ملفات.${errors.length ? ` أخطاء: ${errors.join(' — ')}` : ''}`)}`);
});

function load(id) { const m = q.get('SELECT m.*, u.name AS uploader FROM media m LEFT JOIN users u ON u.id = m.uploaded_by WHERE m.id = ?', id); if (!m) throw new HttpError(404, 'الملف غير موجود.'); return m; }

router.get('/:id', (req, res) => {
  const m = load(toInt(req.params.id));
  const usage = q.all(`SELECT DISTINCT a.id, a.title, a.status FROM articles a LEFT JOIN article_gallery g ON g.article_id = a.id
    WHERE a.image_id = ? OR a.media_id = ? OR a.subtitle_id = ? OR g.media_id = ? OR a.body LIKE ? LIMIT 50`, m.id, m.id, m.id, m.id, `%${m.filename}%`);
  res.render('admin/media-edit', { m, usage, KINDS });
});

router.post('/:id', (req, res) => {
  const m = load(toInt(req.params.id));
  if (m.uploaded_by !== req.user.id && !can(req.user, 'media.manage')) throw new HttpError(403, 'يمكنك تعديل ملفاتك فقط.');
  q.run('UPDATE media SET title = ?, description = ?, alt = ?, source = ?, rights_holder = ? WHERE id = ?',
    clean(req.body.title, 200) || m.original_name, clean(req.body.description, 1000) || null, clean(req.body.alt, 300) || null,
    clean(req.body.source, 200) || null, clean(req.body.rights_holder, 200) || null, m.id);
  audit(req.user, 'media.update', 'media', m.id);
  res.redirect(`/admin/media/${m.id}?ok=${encodeURIComponent('تم الحفظ.')}`);
});

router.post('/:id/delete', requirePerm('media.manage'), (req, res) => {
  const m = load(toInt(req.params.id));
  q.run('DELETE FROM media WHERE id = ?', m.id);
  deleteMediaFiles(m);
  audit(req.user, 'media.delete', 'media', m.id, { file: m.filename });
  res.redirect(`/admin/media?ok=${encodeURIComponent('تم حذف الملف.')}`);
});

module.exports = router;

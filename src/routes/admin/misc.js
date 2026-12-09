'use strict';
const express = require('express');
const { q } = require('../../db');
const config = require('../../config');
const { requirePerm } = require('../../lib/auth');
const { HttpError, toInt, clean, paginate, nowIso } = require('../../lib/util');
const { audit } = require('../../lib/audit');
const { sendMail } = require('../../lib/mailer');
const site = require('../../services/site');
const articles = require('../../services/articles');

const router = express.Router();

// ---------- Homepage layout ----------
const BLOCK_KINDS = {
  hero: 'الخبر الرئيسي والمواد البارزة', latest: 'آخر الأخبار', minute: 'المغرب فدقيقة', explain: 'شنو كيعني ليك؟',
  regions: 'اختار جهتك', dossiers: 'الملفات المفتوحة', section: 'أحدث مواد قسم', type: 'نوع محتوى', media: 'ميديا',
};

router.get('/home', requirePerm('home.manage'), async (req, res) => {
  const blocks = await q.all('SELECT b.*, s.name AS section_name FROM home_blocks b LEFT JOIN sections s ON s.id = b.section_id ORDER BY b.position, b.id');
  for (const b of blocks) b.items = await q.all('SELECT a.id, a.title, a.status FROM home_block_items i JOIN articles a ON a.id = i.article_id WHERE i.block_id = ? ORDER BY i.position', b.id);
  res.render('admin/home', { blocks, BLOCK_KINDS, sections: await q.all('SELECT id, name FROM sections ORDER BY position'), recent: await articles.latest(60) });
});

function blockData(body) {
  const kind = BLOCK_KINDS[body.kind] ? body.kind : null;
  if (!kind) throw new HttpError(422, 'نوع المساحة غير صالح.');
  const title = clean(body.title, 100) || BLOCK_KINDS[kind];
  const sectionId = toInt(body.section_id) || null;
  if (kind === 'section' && !sectionId) throw new HttpError(422, 'اختر القسم لهذه المساحة.');
  const ct = String(body.content_type || '').split(',').filter((t) => articles.TYPES[t]).join(',') || null;
  return [kind, title, sectionId, ct, Math.min(Math.max(toInt(body.item_limit, 6), 1), 30)];
}

router.post('/home/blocks', requirePerm('home.manage'), async (req, res) => {
  const d = blockData(req.body);
  const pos = (await q.val('SELECT MAX(position) FROM home_blocks') || 0) + 1;
  const id = (await q.run('INSERT INTO home_blocks(kind, title, section_id, content_type, item_limit, position) VALUES (?,?,?,?,?,?)', ...d, pos)).lastInsertRowid;
  await audit(req.user, 'home.block_add', 'home_block', Number(id));
  res.redirect('/admin/home?ok=' + encodeURIComponent('أضيفت المساحة.'));
});

router.post('/home/blocks/:id', requirePerm('home.manage'), async (req, res) => {
  const id = toInt(req.params.id);
  if (!await q.get('SELECT 1 FROM home_blocks WHERE id = ?', id)) throw new HttpError(404, 'المساحة غير موجودة.');
  const op = req.body.op;
  if (op === 'delete') await q.run('DELETE FROM home_blocks WHERE id = ?', id);
  else if (op === 'up' || op === 'down') {
    const list = (await q.all('SELECT id FROM home_blocks ORDER BY position, id')).map((r) => r.id);
    const i = list.indexOf(id); const j = op === 'up' ? i - 1 : i + 1;
    if (j >= 0 && j < list.length) [list[i], list[j]] = [list[j], list[i]];
    await q.tx(async () => { for (const [k, bid] of list.entries()) await q.run('UPDATE home_blocks SET position = ? WHERE id = ?', k, bid); });
  } else if (op === 'add_item') {
    const aid = toInt(req.body.article_id);
    if (!aid || !await q.get("SELECT 1 FROM articles WHERE id = ? AND status = 'published'", aid)) throw new HttpError(422, 'اختر مادة منشورة.');
    const pos = (await q.val('SELECT MAX(position) FROM home_block_items WHERE block_id = ?', id) ?? -1) + 1;
    await q.run('INSERT OR IGNORE INTO home_block_items(block_id, article_id, position) VALUES (?,?,?)', id, aid, pos);
  } else if (op === 'remove_item') {
    await q.run('DELETE FROM home_block_items WHERE block_id = ? AND article_id = ?', id, toInt(req.body.article_id));
  } else if (op === 'item_up' || op === 'item_down') {
    const list = (await q.all('SELECT article_id FROM home_block_items WHERE block_id = ? ORDER BY position', id)).map((r) => r.article_id);
    const i = list.indexOf(toInt(req.body.article_id)); const j = op === 'item_up' ? i - 1 : i + 1;
    if (i >= 0 && j >= 0 && j < list.length) [list[i], list[j]] = [list[j], list[i]];
    await q.tx(async () => { for (const [k, aid] of list.entries()) await q.run('UPDATE home_block_items SET position = ? WHERE block_id = ? AND article_id = ?', k, id, aid); });
  } else {
    const [kind, title, sectionId, ct, limit] = blockData(req.body);
    await q.run('UPDATE home_blocks SET kind = ?, title = ?, section_id = ?, content_type = ?, item_limit = ?, active = ? WHERE id = ?', kind, title, sectionId, ct, limit, req.body.active ? 1 : 0, id);
  }
  await audit(req.user, `home.${op || 'update'}`, 'home_block', id);
  res.redirect(`/admin/home?ok=${encodeURIComponent('تم التحديث.')}#block-${id}`);
});

// ---------- Submissions inbox ----------
const SUB_KINDS = { contact: 'اتصال', tip: 'بلاغ / معلومة', correction: 'طلب تصحيح', reply: 'حق الرد', ads: 'إعلانات وشراكات' };
const SUB_STATUS = { new: 'جديد', in_progress: 'قيد المعالجة', resolved: 'تمت المعالجة', closed: 'مغلق' };

router.get('/inbox', requirePerm('submissions.manage'), async (req, res) => {
  const where = []; const params = [];
  if (SUB_KINDS[req.query.kind]) { where.push('s.kind = ?'); params.push(req.query.kind); }
  if (SUB_STATUS[req.query.status]) { where.push('s.status = ?'); params.push(req.query.status); }
  if (req.query.assigned === 'me') { where.push('s.assigned_to = ?'); params.push(req.user.id); }
  const text = clean(req.query.q, 100);
  if (text) { where.push('(s.name LIKE ? OR s.email LIKE ? OR s.subject LIKE ? OR s.message LIKE ?)'); params.push(...Array(4).fill(`%${text}%`)); }
  const w = where.length ? ` WHERE ${where.join(' AND ')}` : '';
  const sorts = { new: 's.id DESC', old: 's.id ASC', updated: 's.updated_at DESC' };
  const sort = sorts[req.query.sort] ? req.query.sort : 'new';
  const pg = paginate(await q.val(`SELECT COUNT(*) FROM submissions s${w}`, ...params), toInt(req.query.page, 1), 40);
  const rows = await q.all(`SELECT s.*, u.name AS assignee FROM submissions s LEFT JOIN users u ON u.id = s.assigned_to${w} ORDER BY ${sorts[sort]} LIMIT 40 OFFSET ?`, ...params, pg.offset);
  res.render('admin/inbox', { rows, pg, sort, text, SUB_KINDS, SUB_STATUS });
});

router.get('/inbox/:id', requirePerm('submissions.manage'), async (req, res) => {
  const s = await q.get('SELECT s.*, u.name AS assignee FROM submissions s LEFT JOIN users u ON u.id = s.assigned_to WHERE s.id = ?', toInt(req.params.id));
  if (!s) throw new HttpError(404, 'الطلب غير موجود.');
  const staff = await q.all('SELECT id, name, role FROM users WHERE active = 1 ORDER BY name');
  const history = await q.all("SELECT l.*, u.name AS user_name FROM audit_log l LEFT JOIN users u ON u.id = l.user_id WHERE l.entity = 'submission' AND l.entity_id = ? ORDER BY l.id DESC", s.id);
  res.render('admin/inbox-view', { s, staff, history, SUB_KINDS, SUB_STATUS });
});

router.post('/inbox/:id', requirePerm('submissions.manage'), async (req, res) => {
  const s = await q.get('SELECT * FROM submissions WHERE id = ?', toInt(req.params.id));
  if (!s) throw new HttpError(404, 'الطلب غير موجود.');
  const status = SUB_STATUS[req.body.status] ? req.body.status : s.status;
  const assigned = toInt(req.body.assigned_to) && await q.get('SELECT 1 FROM users WHERE id = ?', toInt(req.body.assigned_to)) ? toInt(req.body.assigned_to) : null;
  const add = clean(req.body.note, 3000);
  const notes = add ? `${s.internal_notes ? `${s.internal_notes}\n\n` : ''}[${new Date().toISOString().slice(0, 16).replace('T', ' ')} — ${req.user.name}]\n${add}` : s.internal_notes;
  await q.run('UPDATE submissions SET status = ?, assigned_to = ?, internal_notes = ?, updated_at = ? WHERE id = ?', status, assigned, notes, nowIso(), s.id);
  await audit(req.user, 'submission.update', 'submission', s.id, { status, assigned_to: assigned, note: add ? 'added' : undefined });
  res.redirect(`/admin/inbox/${s.id}?ok=${encodeURIComponent('تم التحديث.')}`);
});

// ---------- Settings ----------
const SETTING_FIELDS = [
  ['site_tagline', 'الشعار النصي'], ['site_description', 'وصف الموقع (لمحركات البحث)'], ['contact_email', 'بريد التواصل العام'],
  ['contact_phone', 'هاتف التواصل'], ['address', 'العنوان'], ['social_facebook', 'رابط فيسبوك'], ['social_x', 'رابط X'],
  ['social_youtube', 'رابط يوتيوب'], ['social_instagram', 'رابط إنستغرام'], ['footer_note', 'نص التذييل'],
  ['newsletter_enabled', 'تفعيل نموذج النشرة (1/0)'], ['cookie_banner', 'إظهار إشعار ملفات الارتباط (1/0)'],
  ['newsletter_frequency', 'وتيرة إرسال النشرة كما تظهر للقراء (مثال: كل صباح). اتركه فارغًا إن كان الإرسال غير منتظم'],
  ['home_lead_mode', 'الخبر الرئيسي عند عدم اختياره يدويًا: auto = أحدث مادة بصورة، latest = البدء مباشرة بآخر الأخبار'],
];
router.get('/settings', requirePerm('settings.manage'), async (req, res) => {
  res.render('admin/settings', { s: await site.settings(), fields: SETTING_FIELDS, mail: { transport: config.mail.transport, host: config.mail.host, from: config.mail.from } });
});
router.post('/settings', requirePerm('settings.manage'), async (req, res) => {
  await q.tx(async () => { for (const [k] of SETTING_FIELDS) await site.setSetting(k, clean(req.body[k], 1000)); });
  await audit(req.user, 'settings.update', 'settings', null);
  res.redirect('/admin/settings?ok=' + encodeURIComponent('تم حفظ الإعدادات.'));
});
router.post('/settings/test-mail', requirePerm('settings.manage'), async (req, res) => {
  await sendMail({ to: req.user.email, subject: 'رسالة اختبار — MBNNEWS', text: 'إعدادات البريد تعمل بشكل صحيح.' });
  res.redirect('/admin/settings?ok=' + encodeURIComponent(`أُرسلت رسالة اختبار إلى ${req.user.email} (الناقل: ${config.mail.transport}).`));
});

// ---------- Newsletter subscribers ----------
router.get('/subscribers', requirePerm('subscribers.manage'), async (req, res) => {
  const where = []; const params = [];
  if (['pending', 'active', 'unsubscribed'].includes(req.query.status)) { where.push('status = ?'); params.push(req.query.status); }
  const text = clean(req.query.q, 100); if (text) { where.push('email LIKE ?'); params.push(`%${text}%`); }
  const w = where.length ? ` WHERE ${where.join(' AND ')}` : '';
  const pg = paginate(await q.val(`SELECT COUNT(*) FROM subscribers${w}`, ...params), toInt(req.query.page, 1), 50);
  const rows = await q.all(`SELECT * FROM subscribers${w} ORDER BY id DESC LIMIT 50 OFFSET ?`, ...params, pg.offset);
  const counts = Object.fromEntries((await q.all('SELECT status, COUNT(*) AS n FROM subscribers GROUP BY status')).map((r) => [r.status, r.n]));
  res.render('admin/subscribers', { rows, pg, text, counts });
});
router.post('/subscribers/send', requirePerm('subscribers.manage'), async (req, res) => {
  const subject = clean(req.body.subject, 200); const body = clean(req.body.body, 20000);
  if (!subject || !body) throw new HttpError(422, 'الموضوع والنص مطلوبان.');
  const subs = await q.all("SELECT email, token FROM subscribers WHERE status = 'active'");
  for (const s of subs) {
    await sendMail({ to: s.email, subject, text: `${body}\n\n—\nلإلغاء الاشتراك: ${config.siteUrl}/newsletter/unsubscribe/${s.token}` });
  }
  await audit(req.user, 'newsletter.send', 'newsletter', null, { subject, count: subs.length });
  res.redirect(`/admin/subscribers?ok=${encodeURIComponent(`أُرسلت النشرة إلى ${subs.length} مشترك.`)}`);
});
router.post('/subscribers/:id/delete', requirePerm('subscribers.manage'), async (req, res) => {
  await q.run('DELETE FROM subscribers WHERE id = ?', toInt(req.params.id));
  await audit(req.user, 'subscriber.delete', 'subscriber', toInt(req.params.id));
  res.redirect('/admin/subscribers');
});

// ---------- Audit log ----------
router.get('/audit', requirePerm('audit.view'), async (req, res) => {
  const where = []; const params = [];
  const text = clean(req.query.q, 100);
  if (text) { where.push('(l.action LIKE ? OR l.details LIKE ? OR u.name LIKE ?)'); params.push(`%${text}%`, `%${text}%`, `%${text}%`); }
  if (req.query.entity) { where.push('l.entity = ?'); params.push(clean(req.query.entity, 40)); }
  const w = where.length ? ` WHERE ${where.join(' AND ')}` : '';
  const pg = paginate(await q.val(`SELECT COUNT(*) FROM audit_log l LEFT JOIN users u ON u.id = l.user_id${w}`, ...params), toInt(req.query.page, 1), 100);
  const rows = await q.all(`SELECT l.*, u.name AS user_name FROM audit_log l LEFT JOIN users u ON u.id = l.user_id${w} ORDER BY l.id DESC LIMIT 100 OFFSET ?`, ...params, pg.offset);
  res.render('admin/audit', { rows, pg, text, entities: (await q.all('SELECT DISTINCT entity FROM audit_log ORDER BY entity')).map((r) => r.entity) });
});

// ---------- Account (own password) ----------
const auth = require('../../lib/auth');
router.get('/account', async (req, res) => res.render('admin/account', { error: null }));
router.post('/account', async (req, res) => {
  const u = await q.get('SELECT * FROM users WHERE id = ?', req.user.id);
  if (!auth.verifyPassword(String(req.body.current || ''), u.password_hash)) return res.status(422).render('admin/account', { error: 'كلمة المرور الحالية غير صحيحة.' });
  const err = auth.validatePassword(req.body.password);
  if (err) return res.status(422).render('admin/account', { error: err });
  if (req.body.password !== req.body.confirm) return res.status(422).render('admin/account', { error: 'كلمتا المرور غير متطابقتين.' });
  await q.run('UPDATE users SET password_hash = ? WHERE id = ?', auth.hashPassword(req.body.password), u.id);
  await q.run('DELETE FROM sessions WHERE user_id = ?', u.id);
  await audit(req.user, 'user.password_change', 'user', u.id);
  await auth.createSession(res, u.id);
  res.redirect('/admin/account?ok=' + encodeURIComponent('تم تغيير كلمة المرور.'));
});

module.exports = router;

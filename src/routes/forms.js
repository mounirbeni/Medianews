'use strict';
const express = require('express');
const rateLimit = require('express-rate-limit');
const { q } = require('../db');
const config = require('../config');
const { clean, isEmail, randomToken, nowIso, isSafeUrl } = require('../lib/util');
const { sendMail } = require('../lib/mailer');
const { PgStore } = require('../lib/rate-store');

const router = express.Router();

const FORMS = {
  contact: { path: '/contact', title: 'اتصل بنا', intro: 'لأي استفسار أو ملاحظة، راسل هيئة التحرير عبر النموذج التالي.', fields: ['name', 'email', 'phone', 'subject', 'message'] },
  tip: { path: '/tip', title: 'أرسل بلاغًا أو معلومة', intro: 'هل لديك معلومة أو وثيقة تستحق التحقيق؟ نتعامل مع كل بلاغ بسرية. يمكنك ترك الاسم والبريد فارغين إن أردت.', fields: ['name', 'email', 'phone', 'subject', 'message', 'article_url'], anonymous: true },
  correction: { path: '/correction', title: 'طلب تصحيح أو الإبلاغ عن خطأ', intro: 'نلتزم بتصحيح أخطائنا بشفافية وفق سياسة التصحيح. حدّد المادة والخطأ المقصود.', fields: ['name', 'email', 'article_url', 'message'], requireUrl: true },
  reply: { path: '/right-of-reply', title: 'طلب حق الرد', intro: 'إذا كنت معنيًا بمادة منشورة وترغب في ممارسة حق الرد، أرسل طلبك مع رابط المادة ونص الرد.', fields: ['name', 'email', 'phone', 'article_url', 'message'], requireUrl: true },
  ads: { path: '/advertise', title: 'الإعلانات والشراكات', intro: 'للاستفسار عن الإعلان أو الشراكات أو المحتوى الممول، راسل قسمنا التجاري.', fields: ['name', 'email', 'phone', 'subject', 'message'] },
};

const formLimiter = rateLimit({
  windowMs: config.rate.formWindowMin * 60 * 1000, limit: config.rate.formMax, standardHeaders: 'draft-7', legacyHeaders: false, store: new PgStore('form'),
  handler: async (req, res) => res.status(429).render('message', { title: 'محاولات كثيرة', text: 'لقد أرسلت عددًا كبيرًا من الطلبات. حاول مجددًا بعد قليل.', back: req.path }),
});

for (const [kind, form] of Object.entries(FORMS)) {
  router.get(form.path, async (req, res) => {
    res.locals.meta = { title: form.title, canonical: form.path };
    const values = { article_url: isSafeUrl(req.query.url) ? clean(req.query.url, 500) : '' };
    res.render('form', { form, kind, values, errors: {} });
  });

  router.post(form.path, formLimiter, async (req, res) => {
    res.locals.meta = { title: form.title, canonical: form.path, noindex: true };
    const b = req.body;
    // Honeypot: bots fill the hidden "website" field
    if (b.website) return res.render('message', { title: 'تم الاستلام', text: 'شكرًا، توصلنا برسالتك.', back: '/' });
    const v = {
      name: clean(b.name, 120), email: clean(b.email, 254).toLowerCase(), phone: clean(b.phone, 40),
      subject: clean(b.subject, 200), message: clean(b.message, 10000), article_url: clean(b.article_url, 500),
    };
    // Errors are keyed by field so each message is shown next to its input
    const errors = {};
    if (!form.anonymous && v.name.length < 2) errors.name = 'الاسم مطلوب (حرفان على الأقل).';
    if (!form.anonymous && !isEmail(v.email)) errors.email = 'أدخل بريدًا إلكترونيًا صحيحًا، مثل name@example.com.';
    if (form.anonymous && v.email && !isEmail(v.email)) errors.email = 'البريد الإلكتروني غير صحيح.';
    if (v.phone && !/^[+\d\s().-]{6,40}$/.test(v.phone)) errors.phone = 'رقم الهاتف غير صحيح.';
    if (v.message.length < 10) errors.message = 'النص قصير جدًا (10 أحرف على الأقل).';
    if (form.requireUrl && !v.article_url) errors.article_url = 'أدخل رابط المادة المعنية.';
    else if (v.article_url && !isSafeUrl(v.article_url)) errors.article_url = 'رابط المادة غير صالح.';
    if (Object.keys(errors).length) return res.status(422).render('form', { form, kind, values: v, errors });
    const r = await q.run('INSERT INTO submissions(kind, name, email, phone, subject, message, article_url, ip) VALUES (?,?,?,?,?,?,?,?)',
      kind, v.name || null, v.email || null, v.phone || null, v.subject || null, v.message, v.article_url || null, req.ip);
    const ref = `MBN-${String(r.lastInsertRowid).padStart(6, '0')}`;
    if (config.mail.notify) await sendMail({ to: config.mail.notify, subject: `[${form.title}] طلب جديد ${ref}`, text: `${v.name} <${v.email}>\n${v.subject}\n\n${v.message}\n${v.article_url}` });
    if (v.email) await sendMail({ to: v.email, subject: `توصلنا بطلبك (${ref}) — MBNNEWS`, text: `مرحبًا ${v.name || ''},\n\nتوصلت هيئة تحرير MBNNEWS بطلبك «${form.title}» تحت رقم ${ref}. سنعود إليك في أقرب وقت.\n\nMBNNEWS` });
    res.render('message', { title: 'تم استلام طلبك', text: `شكرًا لك. توصلنا بطلبك «${form.title}» تحت الرقم المرجعي ${ref}، وسيتولاه فريق التحرير في أقرب وقت.`, back: '/', ok: true });
  });
}

// ---------- Newsletter ----------
const newsletterPage = (res, status, values = {}, error = null) => {
  res.locals.meta = { title: 'النشرة البريدية', description: 'اشترك في النشرة البريدية لـ MBNNEWS.', canonical: '/newsletter' };
  return res.status(status).render('newsletter', { values, error });
};
router.get('/newsletter', async (req, res) => newsletterPage(res, 200));

router.post('/newsletter', formLimiter, async (req, res) => {
  const email = clean(req.body.email, 254).toLowerCase();
  if (req.body.website) return res.render('message', { title: 'النشرة البريدية', text: 'تحقق من بريدك.', back: '/' });
  if (!isEmail(email)) return newsletterPage(res, 422, { email: clean(req.body.email, 254) }, 'أدخل بريدًا إلكترونيًا صحيحًا، مثل name@example.com.');
  res.locals.meta = { title: 'النشرة البريدية', noindex: true };
  let sub = await q.get('SELECT * FROM subscribers WHERE email = ?', email);
  if (sub && sub.status === 'active') {
    return res.render('message', { title: 'أنت مشترك بالفعل', text: 'هذا البريد مشترك بالفعل في نشرة MBNNEWS.', back: '/' });
  }
  const token = randomToken(24);
  if (sub) await q.run("UPDATE subscribers SET status = 'pending', token = ?, unsubscribed_at = NULL WHERE id = ?", token, sub.id);
  else await q.run('INSERT INTO subscribers(email, token) VALUES (?,?)', email, token);
  const link = `${config.siteUrl}/newsletter/confirm/${token}`;
  await sendMail({ to: email, subject: 'أكّد اشتراكك في نشرة MBNNEWS', text: `مرحبًا،\n\nلتأكيد اشتراكك في النشرة البريدية لـ MBNNEWS، افتح الرابط التالي:\n${link}\n\nإذا لم تطلب ذلك، تجاهل هذه الرسالة.`, html: `<p dir="rtl">لتأكيد اشتراكك في نشرة MBNNEWS: <a href="${link}">أكّد الاشتراك</a></p>` });
  res.render('message', { title: 'تحقق من بريدك', text: `أرسلنا رسالة تأكيد إلى ${email}. افتح الرابط الوارد فيها لتفعيل اشتراكك.`, back: '/', ok: true });
});

router.get('/newsletter/confirm/:token', async (req, res) => {
  res.locals.meta = { title: 'تأكيد الاشتراك', noindex: true };
  const sub = await q.get('SELECT * FROM subscribers WHERE token = ?', req.params.token);
  if (!sub || sub.status === 'unsubscribed') return res.status(404).render('message', { title: 'رابط غير صالح', text: 'رابط التأكيد غير صالح أو منتهي الصلاحية.', back: '/', error: true });
  if (sub.status !== 'active') await q.run("UPDATE subscribers SET status = 'active', confirmed_at = ? WHERE id = ?", nowIso(), sub.id);
  res.render('message', { title: 'تم تأكيد اشتراكك', text: 'مرحبًا بك في نشرة MBNNEWS. يمكنك إلغاء الاشتراك في أي وقت عبر الرابط الموجود أسفل كل رسالة.', back: '/' });
});

router.get('/newsletter/unsubscribe/:token', async (req, res) => {
  res.locals.meta = { title: 'إلغاء الاشتراك', noindex: true };
  const sub = await q.get('SELECT * FROM subscribers WHERE token = ?', req.params.token);
  if (!sub) return res.status(404).render('message', { title: 'رابط غير صالح', text: 'رابط إلغاء الاشتراك غير صالح.', back: '/', error: true });
  res.render('unsubscribe', { sub });
});
router.post('/newsletter/unsubscribe/:token', async (req, res) => {
  res.locals.meta = { title: 'إلغاء الاشتراك', noindex: true };
  const sub = await q.get('SELECT * FROM subscribers WHERE token = ?', req.params.token);
  if (!sub) return res.status(404).render('message', { title: 'رابط غير صالح', text: 'رابط إلغاء الاشتراك غير صالح.', back: '/', error: true });
  await q.run("UPDATE subscribers SET status = 'unsubscribed', unsubscribed_at = ? WHERE id = ?", nowIso(), sub.id);
  res.render('message', { title: 'تم إلغاء اشتراكك', text: 'لن تصلك رسائل النشرة بعد الآن. يمكنك الاشتراك مجددًا متى شئت.', back: '/' });
});

module.exports = router;
module.exports.FORMS = FORMS;

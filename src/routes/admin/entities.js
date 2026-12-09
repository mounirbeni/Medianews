'use strict';
// Declarative definitions for simple admin-managed entities (generic CRUD)
const { q } = require('../../db');
const { ROLES, hashPassword, validatePassword } = require('../../lib/auth');
const { isSafeUrl, isEmail } = require('../../lib/util');
const { sanitizeRich } = require('../../lib/sanitize');

const yesNo = (v) => (v ? 'نعم' : 'لا');
const topSections = async () => (await q.all('SELECT id, name FROM sections WHERE parent_id IS NULL ORDER BY position, id')).map((s) => [s.id, s.name]);

const ENTITIES = {
  sections: {
    title: 'الأقسام', single: 'قسم', table: 'sections', perm: 'taxonomy.manage', orderable: true,
    listSql: 'SELECT s.*, p.name AS parent_name FROM sections s LEFT JOIN sections p ON p.id = s.parent_id',
    search: ['s.name', 's.slug'], sorts: { position: 'COALESCE(p.position, s.position), s.parent_id IS NOT NULL, s.position, s.id', name: 's.name' },
    columns: [{ key: 'name', label: 'الاسم', link: true }, { key: 'parent_name', label: 'القسم الأب' }, { key: 'slug', label: 'الرابط' },
      { key: 'in_menu', label: 'في القائمة', fmt: yesNo }, { key: 'active', label: 'مفعّل', fmt: yesNo }],
    publicUrl: (r) => `/section/${r.slug}`,
    fields: [
      { name: 'name', label: 'الاسم', type: 'text', required: true, max: 80 },
      { name: 'slug', label: 'المعرّف في الرابط', type: 'slug', from: 'name', unique: true },
      { name: 'parent_id', label: 'القسم الأب (للأقسام الفرعية)', type: 'select', int: true, options: async () => [['', '— قسم رئيسي —'], ...await topSections()] },
      { name: 'description', label: 'الوصف', type: 'textarea', max: 500 },
      { name: 'position', label: 'الترتيب', type: 'number' },
      { name: 'in_menu', label: 'يظهر في القائمة الرئيسية', type: 'checkbox', default: 1 },
      { name: 'on_home', label: 'يظهر في الرئيسية', type: 'checkbox', default: 1 },
      { name: 'active', label: 'مفعّل', type: 'checkbox', default: 1 },
    ],
    validate: (d, ex) => (ex && d.parent_id === ex.id ? ['لا يمكن أن يكون القسم أبًا لنفسه.'] : []),
  },
  tags: {
    title: 'الوسوم', single: 'وسم', table: 'tags', perm: 'tags.manage',
    listSql: 'SELECT t.*, (SELECT COUNT(*) FROM article_tags x WHERE x.tag_id = t.id) AS uses FROM tags t',
    search: ['t.name', 't.slug'], sorts: { name: 't.name', uses: 'uses DESC' },
    columns: [{ key: 'name', label: 'الاسم', link: true }, { key: 'slug', label: 'الرابط' }, { key: 'uses', label: 'عدد المواد' }],
    publicUrl: (r) => `/tag/${r.slug}`,
    fields: [
      { name: 'name', label: 'الاسم', type: 'text', required: true, max: 60, unique: true },
      { name: 'slug', label: 'المعرّف في الرابط', type: 'slug', from: 'name', unique: true },
      { name: 'description', label: 'الوصف', type: 'textarea', max: 500 },
    ],
  },
  regions: {
    title: 'الجهات', single: 'جهة', table: 'regions', perm: 'taxonomy.manage', orderable: true,
    listSql: 'SELECT r.*, (SELECT COUNT(*) FROM cities c WHERE c.region_id = r.id) AS cities_count FROM regions r',
    search: ['r.name'], sorts: { position: 'r.position, r.id', name: 'r.name' },
    columns: [{ key: 'name', label: 'الجهة', link: true }, { key: 'slug', label: 'الرابط' }, { key: 'cities_count', label: 'المدن' }],
    publicUrl: (r) => `/region/${r.slug}`,
    fields: [
      { name: 'name', label: 'الاسم', type: 'text', required: true, max: 80 },
      { name: 'slug', label: 'المعرّف في الرابط', type: 'slug', from: 'name', unique: true },
      { name: 'position', label: 'الترتيب', type: 'number' },
    ],
  },
  cities: {
    title: 'المدن', single: 'مدينة', table: 'cities', perm: 'taxonomy.manage', orderable: true,
    listSql: 'SELECT c.*, r.name AS region_name, r.slug AS region_slug FROM cities c JOIN regions r ON r.id = c.region_id',
    search: ['c.name', 'r.name'], sorts: { region: 'r.position, c.position, c.name', name: 'c.name' },
    filter: { key: 'region_id', label: 'الجهة', col: 'c.region_id', options: async () => (await q.all('SELECT id, name FROM regions ORDER BY position')).map((r) => [r.id, r.name]) },
    columns: [{ key: 'name', label: 'المدينة', link: true }, { key: 'region_name', label: 'الجهة' }, { key: 'slug', label: 'الرابط' }],
    publicUrl: (r) => `/region/${r.region_slug}/${r.slug}`,
    fields: [
      { name: 'name', label: 'الاسم', type: 'text', required: true, max: 80 },
      { name: 'slug', label: 'المعرّف في الرابط', type: 'slug', from: 'name', unique: true },
      { name: 'region_id', label: 'الجهة', type: 'select', int: true, required: true, options: async () => (await q.all('SELECT id, name FROM regions ORDER BY position')).map((r) => [r.id, r.name]) },
      { name: 'position', label: 'الترتيب', type: 'number' },
    ],
  },
  authors: {
    title: 'الكتّاب', single: 'كاتب', table: 'authors', perm: 'taxonomy.manage',
    listSql: "SELECT au.*, u.email AS user_email, (SELECT COUNT(*) FROM articles a WHERE a.author_id = au.id AND a.status = 'published') AS published FROM authors au LEFT JOIN users u ON u.id = au.user_id",
    search: ['au.name', 'au.title'], sorts: { name: 'au.name', published: 'published DESC' },
    columns: [{ key: 'name', label: 'الاسم', link: true }, { key: 'title', label: 'الصفة' }, { key: 'user_email', label: 'حساب مرتبط' }, { key: 'published', label: 'مواد منشورة' }],
    publicUrl: (r) => `/author/${r.slug}`,
    fields: [
      { name: 'name', label: 'الاسم', type: 'text', required: true, max: 120 },
      { name: 'slug', label: 'المعرّف في الرابط', type: 'slug', from: 'name', unique: true },
      { name: 'title', label: 'الصفة (صحفي، كاتب رأي…)', type: 'text', max: 120 },
      { name: 'bio', label: 'النبذة', type: 'textarea', max: 2000 },
      { name: 'email', label: 'البريد العام (اختياري)', type: 'text', max: 254 },
      { name: 'photo_id', label: 'الصورة', type: 'media', kind: 'image' },
      { name: 'user_id', label: 'حساب الطاقم المرتبط', type: 'select', int: true, options: async () => [['', '— لا شيء —'], ...(await q.all('SELECT id, name, email FROM users ORDER BY name')).map((u) => [u.id, `${u.name} (${u.email})`])] },
    ],
    validate: (d) => (d.email && !isEmail(d.email) ? ['البريد غير صحيح.'] : []),
  },
  pages: {
    title: 'الصفحات الثابتة', single: 'صفحة', table: 'pages', perm: 'pages.manage', orderable: true, touch: 'updated_at',
    listSql: 'SELECT p.* FROM pages p', search: ['p.title', 'p.slug'], sorts: { position: 'p.position, p.id', title: 'p.title' },
    columns: [{ key: 'title', label: 'العنوان', link: true }, { key: 'slug', label: 'الرابط' }, { key: 'in_footer', label: 'في التذييل', fmt: yesNo }],
    publicUrl: (r) => `/page/${r.slug}`,
    fields: [
      { name: 'title', label: 'العنوان', type: 'text', required: true, max: 150 },
      { name: 'slug', label: 'المعرّف في الرابط', type: 'slug', from: 'title', unique: true },
      { name: 'body', label: 'النص', type: 'html' },
      { name: 'in_footer', label: 'يظهر في تذييل الموقع', type: 'checkbox', default: 1 },
      { name: 'position', label: 'الترتيب', type: 'number' },
    ],
  },
  menus: {
    title: 'القوائم', single: 'رابط قائمة', table: 'menu_items', perm: 'menus.manage', orderable: true,
    listSql: 'SELECT m.* FROM menu_items m', search: ['m.label', 'm.url'], sorts: { position: 'm.menu, m.position, m.id' },
    filter: { key: 'menu', label: 'القائمة', col: 'm.menu', options: () => [['header', 'الترويسة'], ['footer', 'التذييل']] },
    columns: [{ key: 'label', label: 'النص', link: true }, { key: 'url', label: 'الرابط' }, { key: 'menu', label: 'القائمة', fmt: (v) => (v === 'header' ? 'الترويسة' : 'التذييل') }],
    fields: [
      { name: 'label', label: 'نص الرابط', type: 'text', required: true, max: 60 },
      { name: 'url', label: 'الرابط (مثال: /type/investigations أو https://…)', type: 'text', required: true, max: 500 },
      { name: 'menu', label: 'القائمة', type: 'select', required: true, options: () => [['header', 'روابط إضافية في الترويسة'], ['footer', 'روابط التذييل']] },
      { name: 'position', label: 'الترتيب', type: 'number' },
    ],
    validate: (d) => (isSafeUrl(d.url) ? [] : ['الرابط يجب أن يبدأ بـ / أو http(s)://']),
  },
  breaking: {
    title: 'الأخبار العاجلة', single: 'خبر عاجل', table: 'breaking_news', perm: 'breaking.manage', stamp: 'created_by',
    listSql: 'SELECT b.* FROM breaking_news b', search: ['b.text'], sorts: { created: 'b.created_at DESC' },
    columns: [{ key: 'text', label: 'النص', link: true }, { key: 'active', label: 'مفعّل', fmt: yesNo }, { key: 'starts_at', label: 'البدء', time: true }, { key: 'ends_at', label: 'الانتهاء', time: true }],
    toggle: 'active',
    fields: [
      { name: 'text', label: 'نص الخبر العاجل', type: 'text', required: true, max: 300 },
      { name: 'url', label: 'الرابط (اختياري)', type: 'text', max: 500 },
      { name: 'starts_at', label: 'وقت البدء (توقيت المغرب، اتركه فارغًا للبدء فورًا)', type: 'datetime' },
      { name: 'ends_at', label: 'وقت الانتهاء (اختياري)', type: 'datetime' },
      { name: 'active', label: 'مفعّل (ألغِ التفعيل لإيقافه يدويًا)', type: 'checkbox', default: 1 },
      { name: 'send_push', label: 'إرسال تنبيه فوري إلى هواتف المشتركين عند الحفظ', type: 'checkbox', virtual: true },
    ],
    afterSave: async (id, d, existing, body) => {
      if (!body?.send_push || !d.active || (d.starts_at && d.starts_at > new Date().toISOString())) return;
      await require('../../services/push').broadcast({ title: 'عاجل | MBNNEWS', body: d.text, url: d.url || '/', tag: `breaking-${id}` });
    },
    validate: (d) => {
      const e = [];
      if (!isSafeUrl(d.url)) e.push('الرابط غير صالح.');
      if (d.starts_at && d.ends_at && d.ends_at <= d.starts_at) e.push('وقت الانتهاء يجب أن يكون بعد وقت البدء.');
      return e;
    },
  },
  dossiers: {
    title: 'الملفات المفتوحة', single: 'ملف', table: 'dossiers', perm: 'dossiers.manage', orderable: true, touch: 'updated_at', extra: 'dossier-events',
    listSql: 'SELECT d.*, (SELECT COUNT(*) FROM dossier_events e WHERE e.dossier_id = d.id) AS events FROM dossiers d',
    search: ['d.title'], sorts: { position: 'd.position, d.updated_at DESC', updated: 'd.updated_at DESC' },
    columns: [{ key: 'title', label: 'العنوان', link: true }, { key: 'status', label: 'الحالة', fmt: (v) => (v === 'open' ? 'مفتوح' : 'مغلق') }, { key: 'events', label: 'أحداث' }, { key: 'published', label: 'منشور', fmt: yesNo }, { key: 'updated_at', label: 'آخر تحديث', time: true }],
    publicUrl: (r) => `/dossier/${r.slug}`,
    fields: [
      { name: 'title', label: 'العنوان', type: 'text', required: true, max: 200 },
      { name: 'slug', label: 'المعرّف في الرابط', type: 'slug', from: 'title', unique: true },
      { name: 'summary', label: 'ملخص القضية', type: 'html' },
      { name: 'status', label: 'الحالة', type: 'select', options: () => [['open', 'مفتوح'], ['closed', 'مغلق']] },
      { name: 'image_id', label: 'صورة الغلاف', type: 'media', kind: 'image' },
      { name: 'published', label: 'منشور للزوار', type: 'checkbox', default: 1 },
      { name: 'on_home', label: 'يظهر في الرئيسية', type: 'checkbox', default: 1 },
      { name: 'position', label: 'الترتيب', type: 'number' },
    ],
  },
  redirects: {
    title: 'إعادة التوجيه الدائمة', single: 'تحويل', table: 'redirects', perm: 'settings.manage',
    listSql: 'SELECT r.* FROM redirects r', search: ['r.from_path', 'r.to_path'], sorts: { created: 'r.created_at DESC' },
    columns: [{ key: 'from_path', label: 'من', link: true }, { key: 'to_path', label: 'إلى' }, { key: 'created_at', label: 'أضيف', time: true }],
    fields: [
      { name: 'from_path', label: 'المسار القديم (يبدأ بـ /)', type: 'text', required: true, max: 500, unique: true },
      { name: 'to_path', label: 'المسار الجديد', type: 'text', required: true, max: 500 },
    ],
    validate: (d) => (/^\//.test(d.from_path) && isSafeUrl(d.to_path) ? [] : ['المسارات يجب أن تبدأ بـ /']),
  },
  users: {
    title: 'المستخدمون', single: 'مستخدم', table: 'users', perm: 'users.manage', noDelete: false,
    listSql: 'SELECT u.* FROM users u', search: ['u.name', 'u.email'], sorts: { name: 'u.name', created: 'u.created_at DESC', role: 'u.role, u.name', login: 'u.last_login_at DESC' },
    filter: { key: 'role', label: 'الدور', col: 'u.role', options: () => Object.entries(ROLES).map(([k, v]) => [k, v.label]) },
    columns: [{ key: 'name', label: 'الاسم', link: true }, { key: 'email', label: 'البريد' }, { key: 'role', label: 'الدور', fmt: (v) => ROLES[v]?.label }, { key: 'active', label: 'نشط', fmt: yesNo }, { key: 'last_login_at', label: 'آخر دخول', time: true }],
    toggle: 'active',
    fields: [
      { name: 'name', label: 'الاسم', type: 'text', required: true, max: 120 },
      { name: 'email', label: 'البريد الإلكتروني', type: 'text', required: true, max: 254, unique: true },
      { name: 'role', label: 'الدور', type: 'select', required: true, options: () => Object.entries(ROLES).map(([k, v]) => [k, v.label]) },
      { name: 'password', label: 'كلمة المرور (اتركها فارغة لعدم التغيير)', type: 'password', virtual: true },
      { name: 'active', label: 'الحساب نشط', type: 'checkbox', default: 1 },
    ],
    validate: (d, ex, raw, user) => {
      const e = [];
      d.email = String(d.email || '').toLowerCase();
      if (!isEmail(d.email)) e.push('البريد غير صحيح.');
      if (!ex && !raw.password) e.push('كلمة المرور مطلوبة لحساب جديد.');
      if (raw.password) { const pe = validatePassword(raw.password); if (pe) e.push(pe); else d.password_hash = hashPassword(raw.password); }
      if (ex && ex.id === user.id && (d.role !== 'admin' || !d.active)) e.push('لا يمكنك إلغاء صلاحية المدير أو تعطيل حسابك الخاص.');
      return e;
    },
    beforeDelete: (row, user) => (row.id === user.id ? 'لا يمكنك حذف حسابك.' : null),
    afterSave: async (id, d, ex) => { if (ex && (!d.active || d.password_hash)) await q.run('DELETE FROM sessions WHERE user_id = ?', id); },
  },
};

module.exports = { ENTITIES, sanitizeRich };

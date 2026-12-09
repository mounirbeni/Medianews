'use strict';
const { pub, showDemo } = require('../lib/ctx');
const { q } = require('../db');
const { slugify, clean, toIds, toInt, nowIso, HttpError, isSafeUrl, stripHtml } = require('../lib/util');
const { sanitizeRich, toEmbedUrl } = require('../lib/sanitize');
const { indexText, ftsQuery } = require('../lib/arabic');
const { can, atLeast } = require('../lib/auth');
const { audit } = require('../lib/audit');
const time = require('../lib/time');

const TYPES = {
  news: { label: 'خبر', plural: 'الأخبار', slug: 'news' },
  brief: { label: 'موجز', plural: 'المغرب فدقيقة', slug: 'briefs' },
  report: { label: 'تقرير', plural: 'تقارير', slug: 'reports' },
  investigation: { label: 'تحقيق', plural: 'تحقيقات', slug: 'investigations' },
  interview: { label: 'حوار', plural: 'حوارات', slug: 'interviews' },
  explainer: { label: 'شرح', plural: 'شنو كيعني ليك؟ — شروحات', slug: 'explainers' },
  factcheck: { label: 'تحقّق من المعلومات', plural: 'تحقّق من المعلومات', slug: 'fact-check' },
  analysis: { label: 'تحليل', plural: 'تحليلات', slug: 'analysis' },
  opinion: { label: 'رأي', plural: 'مقالات رأي', slug: 'opinion' },
  column: { label: 'عمود', plural: 'أعمدة', slug: 'columns' },
  editorial: { label: 'افتتاحية', plural: 'افتتاحيات', slug: 'editorials' },
  video: { label: 'فيديو', plural: 'فيديوهات', slug: 'videos' },
  gallery: { label: 'معرض صور', plural: 'معارض الصور', slug: 'galleries' },
  audio: { label: 'صوت', plural: 'مواد صوتية', slug: 'audio' },
};
const OPINION_TYPES = ['opinion', 'column', 'editorial'];
const MEDIA_TYPES = ['video', 'gallery', 'audio'];
const VERDICTS = { true: 'صحيح', mostly_true: 'صحيح في معظمه', misleading: 'مضلِّل', false: 'زائف', unproven: 'غير مثبت' };
const STATUSES = {
  draft: 'مسودة', review: 'قيد المراجعة', changes_requested: 'بحاجة إلى تعديلات', approved: 'معتمدة',
  scheduled: 'مجدولة', published: 'منشورة', archived: 'مؤرشفة',
};
const typeBySlug = (slug) => Object.keys(TYPES).find((k) => TYPES[k].slug === slug);

const articleUrl = (a) => `/news/${a.id}-${encodeURIComponent(a.slug)}`;

const CARD_SELECT = `SELECT a.id, a.title, a.slug, a.lead, a.type, a.status, a.published_at, a.content_updated_at, a.verdict, a.is_demo,
  a.section_id, a.author_id, a.scheduled_at, a.updated_at, a.created_at, a.created_by,
  s.name AS section_name, s.slug AS section_slug, au.name AS author_name, au.slug AS author_slug,
  m.filename AS img_file, m.variants AS img_variants, m.alt AS img_alt, m.width AS img_w, m.height AS img_h
  FROM articles a
  LEFT JOIN sections s ON s.id = a.section_id
  LEFT JOIN authors au ON au.id = a.author_id
  LEFT JOIN media m ON m.id = a.image_id`;

function card(r) {
  if (!r) return r;
  return {
    ...r,
    url: articleUrl(r),
    typeLabel: TYPES[r.type]?.label || r.type,
    image: r.img_file ? { filename: r.img_file, variants: r.img_variants, alt: r.img_alt, width: r.img_w, height: r.img_h } : null,
  };
}

async function sectionTreeIds(sectionId) {
  return [sectionId, ...(await q.all('SELECT id FROM sections WHERE parent_id = ?', sectionId)).map((r) => r.id)];
}

// Generic filtered listing of articles (published by default)
async function list(f = {}, { limit = 20, offset = 0, order } = {}) {
  const where = [];
  const params = [];
  let from = CARD_SELECT;
  let rankSel = '';
  if (f.match) {
    from = CARD_SELECT.replace('FROM articles a', 'FROM articles_search fts JOIN articles a ON a.id = fts.article_id');
    rankSel = ", ts_rank(fts.doc, to_tsquery('simple', ?), 1) AS rank";
    where.push("fts.doc @@ to_tsquery('simple', ?)"); params.push(f.match);
  }
  if (f.status !== 'any') { where.push('a.status = ?'); params.push(f.status || 'published'); }
  if (!showDemo()) where.push('a.is_demo = 0');
  if (f.sectionId) {
    const ids = await sectionTreeIds(f.sectionId);
    where.push(`(a.section_id IN (${q.in(ids)}) OR a.id IN (SELECT article_id FROM article_sections WHERE section_id IN (${q.in(ids)})))`);
    params.push(...ids, ...ids);
  }
  if (f.tagId) { where.push('a.id IN (SELECT article_id FROM article_tags WHERE tag_id = ?)'); params.push(f.tagId); }
  if (f.regionId) { where.push('(a.id IN (SELECT article_id FROM article_regions WHERE region_id = ?) OR a.id IN (SELECT ac.article_id FROM article_cities ac JOIN cities c ON c.id = ac.city_id WHERE c.region_id = ?))'); params.push(f.regionId, f.regionId); }
  if (f.regionWide) { where.push('a.id IN (SELECT article_id FROM article_regions WHERE region_id = ?) AND a.id NOT IN (SELECT ac.article_id FROM article_cities ac JOIN cities c ON c.id = ac.city_id WHERE c.region_id = ?)'); params.push(f.regionWide, f.regionWide); }
  if (f.cityId) { where.push('a.id IN (SELECT article_id FROM article_cities WHERE city_id = ?)'); params.push(f.cityId); }
  if (f.authorId) { where.push('a.author_id = ?'); params.push(f.authorId); }
  if (f.types?.length) { where.push(`a.type IN (${q.in(f.types)})`); params.push(...f.types); }
  if (f.from) { where.push('a.published_at >= ?'); params.push(f.from); }
  if (f.to) { where.push('a.published_at < ?'); params.push(f.to); }
  if (f.exclude?.length) { where.push(`a.id NOT IN (${q.in(f.exclude)})`); params.push(...f.exclude); }
  if (f.createdBy) { where.push('a.created_by = ?'); params.push(f.createdBy); }
  if (f.title) { where.push('a.title LIKE ?'); params.push(`%${f.title}%`); }
  const w = where.length ? ` WHERE ${where.join(' AND ')}` : '';
  const total = await q.val(`SELECT COUNT(*) FROM (${from.replace(/^SELECT[\s\S]*?FROM /, 'SELECT a.id FROM ')}${w}) AS t`, ...params);
  const ord = order || (f.match && f.sort !== 'latest' ? 'rank DESC, a.published_at DESC' : 'a.published_at DESC, a.id DESC');
  const items = (await q.all(`${from.replace(' FROM ', `${rankSel} FROM `)}${w} ORDER BY ${ord} LIMIT ? OFFSET ?`, ...(f.match ? [f.match] : []), ...params, limit, offset)).map(card);
  return { items, total };
}

const latest = async (n = 10, f = {}) => (await list(f, { limit: n })).items;

// Readership: one hit per page view (sent by the browser), aggregated per day
async function countView(id) {
  const r = await q.run("UPDATE articles SET views = views + 1 WHERE id = ? AND status = 'published'", id);
  if (!r.changes) return false;
  await q.run(`INSERT INTO article_views_daily(article_id, day, views) VALUES (?,?,1)
    ON CONFLICT (article_id, day) DO UPDATE SET views = article_views_daily.views + 1`, id, nowIso().slice(0, 10));
  return true;
}
async function mostRead(n = 5, days = 2) {
  const since = new Date(Date.now() - days * 864e5).toISOString().slice(0, 10);
  return (await q.all(`${CARD_SELECT} JOIN (SELECT article_id, SUM(views) AS v FROM article_views_daily WHERE day >= ? GROUP BY article_id) mv ON mv.article_id = a.id
    WHERE ${pub()} ORDER BY mv.v DESC, a.published_at DESC LIMIT ?`, since, n)).map(card);
}
const readingMinutes = (html) => Math.max(1, Math.round(stripHtml(html || '').split(/\s+/).filter(Boolean).length / 200));

async function search(text, f = {}, opts = {}) {
  const match = ftsQuery(text);
  if (!match) return { items: [], total: 0 };
  return list({ ...f, match, sort: f.sort }, opts);
}

function parseSources(text) {
  return String(text || '').split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 30).map((l) => {
    const [title, url] = l.split('|').map((x) => x.trim());
    return { title: clean(title, 300), url: url && isSafeUrl(url) ? clean(url, 1000) : '' };
  });
}
const sourcesToText = (json) => (json ? JSON.parse(json).map((s) => (s.url ? `${s.title} | ${s.url}` : s.title)).join('\n') : '');

async function getFull(id) {
  const a = await q.get(`SELECT a.*, s.name AS section_name, s.slug AS section_slug, s.parent_id AS section_parent_id
    FROM articles a LEFT JOIN sections s ON s.id = a.section_id WHERE a.id = ?`, id);
  if (!a) return null;
  a.url = articleUrl(a);
  a.typeLabel = TYPES[a.type]?.label || a.type;
  a.author = a.author_id ? await q.get(`SELECT au.*, m.filename AS photo_file, m.variants AS photo_variants FROM authors au LEFT JOIN media m ON m.id = au.photo_id WHERE au.id = ?`, a.author_id) : null;
  a.image = a.image_id ? await q.get('SELECT * FROM media WHERE id = ?', a.image_id) : null;
  a.media = a.media_id ? await q.get('SELECT * FROM media WHERE id = ?', a.media_id) : null;
  a.subtitle = a.subtitle_id ? await q.get('SELECT * FROM media WHERE id = ?', a.subtitle_id) : null;
  a.embed = toEmbedUrl(a.embed_url);
  a.gallery = await q.all('SELECT m.* FROM article_gallery g JOIN media m ON m.id = g.media_id WHERE g.article_id = ? ORDER BY g.position', id);
  a.tags = await q.all('SELECT t.* FROM article_tags at JOIN tags t ON t.id = at.tag_id WHERE at.article_id = ? ORDER BY t.name', id);
  a.sections = await q.all('SELECT s.* FROM article_sections x JOIN sections s ON s.id = x.section_id WHERE x.article_id = ?', id);
  a.regions = await q.all('SELECT r.* FROM article_regions x JOIN regions r ON r.id = x.region_id WHERE x.article_id = ?', id);
  a.cities = await q.all('SELECT c.* FROM article_cities x JOIN cities c ON c.id = x.city_id WHERE x.article_id = ?', id);
  a.dossiers = await q.all('SELECT d.* FROM dossier_articles x JOIN dossiers d ON d.id = x.dossier_id WHERE x.article_id = ?', id);
  a.sourceList = a.sources ? JSON.parse(a.sources) : [];
  if (a.section_parent_id) a.parentSection = await q.get('SELECT * FROM sections WHERE id = ?', a.section_parent_id);
  return a;
}

async function related(a, n = 4) {
  const tagIds = a.tags.map((t) => t.id);
  const rows = await q.all(`${CARD_SELECT} WHERE ${pub()} AND a.id != ?
    ORDER BY (SELECT COUNT(*) FROM article_tags at WHERE at.article_id = a.id AND at.tag_id IN (${q.in(tagIds)})) DESC,
      (a.section_id = ?) DESC, a.published_at DESC LIMIT ?`, a.id, ...tagIds, a.section_id, n);
  return rows.map(card);
}

async function reindex(id) {
  await q.run('DELETE FROM articles_search WHERE article_id = ?', id);
  const a = await q.get('SELECT id, title, lead, body FROM articles WHERE id = ?', id);
  if (!a) return;
  const tags = (await q.all('SELECT t.name FROM article_tags at JOIN tags t ON t.id = at.tag_id WHERE at.article_id = ?', id)).map((t) => t.name).join(' ');
  // Weighted document: title (A) > tags (B) > lead (C) > body (D)
  await q.run(`INSERT INTO articles_search(article_id, doc) VALUES (?, setweight(to_tsvector('simple', ?), 'A') || setweight(to_tsvector('simple', ?), 'B')
    || setweight(to_tsvector('simple', ?), 'C') || setweight(to_tsvector('simple', ?), 'D')) RETURNING article_id`,
  id, indexText(a.title), indexText(tags), indexText(a.lead), indexText(stripHtml(a.body)));
}

// ---------- permissions ----------
function canEdit(user, a) {
  if (!user) return false;
  if (atLeast(user, 'chief')) return true;
  if (atLeast(user, 'editor')) return !['published', 'archived', 'scheduled'].includes(a.status);
  return a.created_by === user.id && ['draft', 'changes_requested'].includes(a.status);
}
function canView(user, a) {
  if (!user) return false;
  return atLeast(user, 'editor') || a.created_by === user.id;
}

// ---------- revisions ----------
const SNAP_FIELDS = ['title', 'slug', 'lead', 'body', 'type', 'section_id', 'author_id', 'image_id', 'image_caption', 'media_id', 'embed_url',
  'subtitle_id', 'transcript', 'sources', 'verdict', 'seo_title', 'seo_description', 'correction_note'];

async function snapshot(id) {
  const a = await q.get('SELECT * FROM articles WHERE id = ?', id);
  const s = {};
  for (const f of SNAP_FIELDS) s[f] = a[f];
  s.sections = (await q.all('SELECT section_id FROM article_sections WHERE article_id = ?', id)).map((r) => r.section_id);
  s.tags = (await q.all('SELECT tag_id FROM article_tags WHERE article_id = ?', id)).map((r) => r.tag_id);
  s.regions = (await q.all('SELECT region_id FROM article_regions WHERE article_id = ?', id)).map((r) => r.region_id);
  s.cities = (await q.all('SELECT city_id FROM article_cities WHERE article_id = ?', id)).map((r) => r.city_id);
  s.gallery = (await q.all('SELECT media_id FROM article_gallery WHERE article_id = ? ORDER BY position', id)).map((r) => r.media_id);
  return s;
}
async function addRevision(user, id, action, note) {
  const st = await q.val('SELECT status FROM articles WHERE id = ?', id);
  await q.run('INSERT INTO revisions(article_id, user_id, action, status, note, snapshot) VALUES (?,?,?,?,?,?)', id, user?.id ?? null, action, st, note || null, JSON.stringify(await snapshot(id)));
}

async function setRelations(id, rel) {
  const pairs = [['article_sections', 'section_id', rel.sections], ['article_tags', 'tag_id', rel.tags], ['article_regions', 'region_id', rel.regions], ['article_cities', 'city_id', rel.cities]];
  for (const [table, col, ids] of pairs) {
    if (!ids) continue;
    await q.run(`DELETE FROM ${table} WHERE article_id = ?`, id);
    for (const v of new Set(ids)) await q.run(`INSERT OR IGNORE INTO ${table}(article_id, ${col}) VALUES (?,?)`, id, v);
  }
  if (rel.gallery) {
    await q.run('DELETE FROM article_gallery WHERE article_id = ?', id);
    let i = 0;
    for (const m of new Set(rel.gallery)) await q.run('INSERT OR IGNORE INTO article_gallery(article_id, media_id, position) VALUES (?,?,?)', id, m, i++);
  }
  if (rel.dossiers) {
    await q.run('DELETE FROM dossier_articles WHERE article_id = ?', id);
    for (const d of new Set(rel.dossiers)) await q.run('INSERT OR IGNORE INTO dossier_articles(dossier_id, article_id) VALUES (?,?)', d, id);
  }
}

async function tagIdsFromNames(text) {
  const names = [...new Set(String(text || '').split(/[,،\n]/).map((t) => clean(t, 60)).filter(Boolean))].slice(0, 20);
  const ids = [];
  for (const name of names) {
    const ex = await q.get('SELECT id FROM tags WHERE name = ?', name);
    if (ex) { ids.push(ex.id); continue; }
    let slug = slugify(name); let i = 1;
    while (await q.get('SELECT 1 FROM tags WHERE slug = ?', slug)) slug = `${slugify(name)}-${++i}`;
    ids.push(Number((await q.run('INSERT INTO tags(name, slug) VALUES (?,?)', name, slug)).lastInsertRowid));
  }
  return ids;
}

const existingIds = async (table, ids) => (ids.length ? (await q.all(`SELECT id FROM ${table} WHERE id IN (${q.in(ids)})`, ...ids)).map((r) => r.id) : []);
const mediaOk = async (id, kinds) => (id && await q.get(`SELECT id FROM media WHERE id = ? AND kind IN (${q.in(kinds)})`, id, ...kinds) ? id : null);

async function validateInput(input) {
  const errors = [];
  const title = clean(input.title, 300);
  if (title.length < 5) errors.push('العنوان مطلوب (5 أحرف على الأقل).');
  const type = TYPES[input.type] ? input.type : 'news';
  const embedUrl = clean(input.embed_url, 500);
  if (embedUrl && !toEmbedUrl(embedUrl)) errors.push('رابط الفيديو المضمّن غير مدعوم (YouTube أو Vimeo أو Dailymotion).');
  const sectionId = toInt(input.section_id);
  if (!sectionId || !await q.get('SELECT 1 FROM sections WHERE id = ?', sectionId)) errors.push('اختر القسم الرئيسي.');
  const data = {
    title,
    slug: slugify(clean(input.slug, 120) || title),
    lead: clean(input.lead, 800),
    body: sanitizeRich(input.body),
    type,
    section_id: sectionId,
    author_id: (await existingIds('authors', toIds(input.author_id)))[0] || null,
    image_id: await mediaOk(toInt(input.image_id), ['image']),
    image_caption: clean(input.image_caption, 500) || null,
    media_id: await mediaOk(toInt(input.media_id), ['video', 'audio']),
    embed_url: embedUrl || null,
    subtitle_id: await mediaOk(toInt(input.subtitle_id), ['subtitle']),
    transcript: clean(input.transcript, 100000) || null,
    sources: JSON.stringify(parseSources(input.sources)),
    verdict: type === 'factcheck' && VERDICTS[input.verdict] ? input.verdict : null,
    seo_title: clean(input.seo_title, 200) || null,
    seo_description: clean(input.seo_description, 300) || null,
  };
  const rel = {
    sections: (await existingIds('sections', toIds(input.sections))).filter((s) => s !== sectionId),
    regions: await existingIds('regions', toIds(input.regions)),
    cities: await existingIds('cities', toIds(input.cities)),
    gallery: await existingIds('media', toIds(input.gallery)),
    dossiers: await existingIds('dossiers', toIds(input.dossiers)),
    tagsText: input.tags,
  };
  return { data, rel, errors };
}

// Create or update an article. Returns article id.
async function save(user, id, input) {
  const existing = id ? await q.get('SELECT * FROM articles WHERE id = ?', id) : null;
  if (id && !existing) throw new HttpError(404, 'المادة غير موجودة.');
  if (!existing && !can(user, 'article.create')) throw new HttpError(403, 'ليست لديك صلاحية إنشاء مواد.');
  if (existing && !canEdit(user, existing)) throw new HttpError(403, 'لا يمكنك تعديل هذه المادة في حالتها الحالية.');
  const { data, rel, errors } = await validateInput(input);
  if (errors.length) { const e = new HttpError(422, errors.join(' ')); e.errors = errors; throw e; }

  return q.tx(async () => {
    const now = nowIso();
    let articleId = id;
    if (existing) {
      const extra = {};
      if (existing.status === 'published') {
        const note = clean(input.correction_note, 1000) || null;
        extra.correction_note = note;
        if (note && note !== existing.correction_note) { extra.corrected_at = now; extra.content_updated_at = now; }
        if (input.mark_updated) extra.content_updated_at = now;
        if (data.slug !== existing.slug) {
          await q.run('INSERT INTO redirects(from_path, to_path) VALUES (?,?) ON CONFLICT (from_path) DO UPDATE SET to_path = excluded.to_path', `/news/${existing.id}-${existing.slug}`, `/news/${existing.id}-${data.slug}`);
        }
      }
      const fields = { ...data, ...extra, updated_by: user.id, updated_at: now };
      const cols = Object.keys(fields);
      await q.run(`UPDATE articles SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`, ...cols.map((c) => fields[c]), id);
    } else {
      const fields = { ...data, status: 'draft', created_by: user.id, updated_by: user.id };
      if (!fields.author_id) fields.author_id = await q.val('SELECT id FROM authors WHERE user_id = ?', user.id) || null;
      const cols = Object.keys(fields);
      articleId = Number((await q.run(`INSERT INTO articles(${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, ...cols.map((c) => fields[c]))).lastInsertRowid);
    }
    await setRelations(articleId, { ...rel, tags: await tagIdsFromNames(rel.tagsText) });
    await reindex(articleId);
    await addRevision(user, articleId, existing ? 'edit' : 'create');
    await audit(user, existing ? 'article.update' : 'article.create', 'article', articleId, { title: data.title });
    return articleId;
  });
}

// ---------- workflow ----------
const ACTIONS = {
  submit: { label: 'إرسال للمراجعة', from: ['draft', 'changes_requested'], to: 'review' },
  request_changes: { label: 'إعادة مع ملاحظات', from: ['review', 'approved', 'scheduled'], to: 'changes_requested', perm: 'article.review' },
  approve: { label: 'اعتماد', from: ['review'], to: 'approved', perm: 'article.review' },
  publish: { label: 'نشر الآن', from: ['draft', 'review', 'changes_requested', 'approved', 'scheduled', 'archived'], to: 'published', perm: 'article.publish' },
  schedule: { label: 'جدولة النشر', from: ['draft', 'review', 'approved', 'changes_requested', 'scheduled'], to: 'scheduled', perm: 'article.publish' },
  unschedule: { label: 'إلغاء الجدولة', from: ['scheduled'], to: 'approved', perm: 'article.publish' },
  unpublish: { label: 'إلغاء النشر', from: ['published'], to: 'approved', perm: 'article.publish' },
  archive: { label: 'أرشفة', from: ['draft', 'review', 'changes_requested', 'approved', 'published'], to: 'archived', perm: 'article.publish' },
  unarchive: { label: 'استرجاع من الأرشيف', from: ['archived'], to: 'draft', perm: 'article.publish' },
};

function allowedActions(user, a) {
  return Object.entries(ACTIONS).filter(([name, def]) => {
    if (!def.from.includes(a.status)) return false;
    if (def.perm) return can(user, def.perm);
    return canEdit(user, a); // submit
  }).map(([name, def]) => ({ name, ...def }));
}

async function transition(user, id, action, opts = {}) {
  const a = await q.get('SELECT * FROM articles WHERE id = ?', id);
  if (!a) throw new HttpError(404, 'المادة غير موجودة.');
  const def = ACTIONS[action];
  if (!def) throw new HttpError(400, 'إجراء غير معروف.');
  if (!allowedActions(user, a).some((x) => x.name === action)) {
    if (!def.from.includes(a.status)) throw new HttpError(409, `لا يمكن تنفيذ «${def.label}» على مادة حالتها «${STATUSES[a.status]}».`);
    throw new HttpError(403, 'ليست لديك صلاحية لتنفيذ هذا الإجراء.');
  }
  const note = clean(opts.note, 2000);
  const now = nowIso();
  const set = { status: def.to, updated_at: now, updated_by: user.id };
  if (action === 'request_changes') {
    if (!note) throw new HttpError(422, 'أضف ملاحظات توضّح التعديلات المطلوبة.');
    set.review_notes = note; set.scheduled_at = null;
  }
  if (action === 'approve' || action === 'submit') set.review_notes = note || a.review_notes;
  if (action === 'publish') { set.published_at = a.published_at || now; set.scheduled_at = null; }
  if (action === 'schedule') {
    const at = opts.scheduledAt ? time.fromLocalInput(opts.scheduledAt) : null;
    if (!at) throw new HttpError(422, 'حدّد تاريخ ووقت النشر (بتوقيت المغرب).');
    if (at <= now) throw new HttpError(422, 'وقت الجدولة يجب أن يكون في المستقبل.');
    set.scheduled_at = at;
  }
  if (action === 'unschedule') set.scheduled_at = null;
  return q.tx(async () => {
    const cols = Object.keys(set);
    await q.run(`UPDATE articles SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`, ...cols.map((c) => set[c]), id);
    await addRevision(user, id, action, note);
    await audit(user, `article.${action}`, 'article', id, { from: a.status, to: def.to, note: note || undefined, scheduled_at: set.scheduled_at || undefined });
    return def.to;
  });
}

// Publish scheduled items whose time has come (server stores UTC; input is Morocco local time)
async function runScheduler(now = new Date()) {
  const due = await q.all("SELECT id, scheduled_at FROM articles WHERE status = 'scheduled' AND scheduled_at <= ?", now.toISOString());
  for (const r of due) {
    await q.tx(async () => {
      await q.run("UPDATE articles SET status = 'published', published_at = COALESCE(published_at, ?), scheduled_at = NULL, updated_at = ? WHERE id = ? AND status = 'scheduled'", r.scheduled_at, nowIso(), r.id);
      await addRevision(null, r.id, 'auto_publish');
      await audit(null, 'article.auto_publish', 'article', r.id, { scheduled_at: r.scheduled_at });
    });
  }
  return due.length;
}

async function restoreRevision(user, revId) {
  if (!can(user, 'article.restore')) throw new HttpError(403, 'استعادة النسخ متاحة لرئيس التحرير ومدير النظام.');
  const rev = await q.get('SELECT * FROM revisions WHERE id = ?', revId);
  if (!rev) throw new HttpError(404, 'النسخة غير موجودة.');
  const s = JSON.parse(rev.snapshot);
  return q.tx(async () => {
    const cols = SNAP_FIELDS.filter((f) => f in s);
    await q.run(`UPDATE articles SET ${cols.map((c) => `${c} = ?`).join(', ')}, updated_at = ?, updated_by = ? WHERE id = ?`, ...cols.map((c) => s[c]), nowIso(), user.id, rev.article_id);
    await setRelations(rev.article_id, { sections: await existingIds('sections', s.sections), tags: await existingIds('tags', s.tags), regions: await existingIds('regions', s.regions), cities: await existingIds('cities', s.cities), gallery: await existingIds('media', s.gallery) });
    await reindex(rev.article_id);
    await addRevision(user, rev.article_id, 'restore', `استعادة النسخة #${rev.id}`);
    await audit(user, 'article.restore', 'article', rev.article_id, { revision: rev.id });
    return rev.article_id;
  });
}

async function remove(user, id) {
  if (!can(user, 'article.delete')) throw new HttpError(403, 'ليست لديك صلاحية الحذف.');
  const a = await q.get('SELECT id, title FROM articles WHERE id = ?', id);
  if (!a) throw new HttpError(404, 'المادة غير موجودة.');
  await q.tx(async () => {
    await q.run('DELETE FROM articles WHERE id = ?', id);
    await audit(user, 'article.delete', 'article', id, { title: a.title });
  });
}

module.exports = {
  TYPES, OPINION_TYPES, MEDIA_TYPES, VERDICTS, STATUSES, ACTIONS, typeBySlug, articleUrl, card, CARD_SELECT,
  list, latest, countView, mostRead, readingMinutes, search, getFull, related, reindex, save, transition, allowedActions, runScheduler, restoreRevision, remove,
  canEdit, canView, sourcesToText, sectionTreeIds,
};

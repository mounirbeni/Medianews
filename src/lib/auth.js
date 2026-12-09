'use strict';
const crypto = require('crypto');
const { q } = require('../db');
const config = require('../config');
const { randomToken, sha256, HttpError } = require('./util');

const ROLES = {
  admin: { label: 'مدير النظام', rank: 4 },
  chief: { label: 'رئيس التحرير', rank: 3 },
  editor: { label: 'محرر', rank: 2 },
  journalist: { label: 'صحفي', rank: 1 },
};
const rank = (u) => (u && ROLES[u.role] ? ROLES[u.role].rank : 0);
const atLeast = (u, role) => rank(u) >= ROLES[role].rank;

function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(String(pw), salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}
function verifyPassword(pw, stored) {
  const [alg, saltHex, hashHex] = String(stored || '').split('$');
  if (alg !== 'scrypt' || !saltHex || !hashHex) return false;
  const hash = crypto.scryptSync(String(pw), Buffer.from(saltHex, 'hex'), 64, { N: 16384, r: 8, p: 1 });
  const expected = Buffer.from(hashHex, 'hex');
  return expected.length === hash.length && crypto.timingSafeEqual(hash, expected);
}
function validatePassword(pw) {
  if (typeof pw !== 'string' || pw.length < 10) return 'كلمة المرور يجب أن تتكون من 10 أحرف على الأقل.';
  if (!/[A-Za-z؀-ۿ]/.test(pw) || !/\d/.test(pw)) return 'كلمة المرور يجب أن تحتوي على حروف وأرقام.';
  return null;
}

const COOKIE = 'mbn_sid';

async function createSession(res, userId) {
  const token = randomToken(32);
  const csrf = randomToken(16);
  const expires = new Date(Date.now() + config.sessionDays * 864e5);
  await q.run('INSERT INTO sessions(token_hash, user_id, csrf, expires_at) VALUES (?,?,?,?)', sha256(token), userId, csrf, expires.toISOString());
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: config.isProd, expires, path: '/' });
  await q.run('DELETE FROM sessions WHERE expires_at < ?', new Date().toISOString());
  return csrf;
}

async function destroySession(req, res) {
  const token = req.cookies?.[COOKIE];
  if (token) await q.run('DELETE FROM sessions WHERE token_hash = ?', sha256(token));
  res.clearCookie(COOKIE, { path: '/' });
}

// Loads req.user (staff) from session cookie
async function loadUser(req, res, next) {
  req.user = null;
  const token = req.cookies?.[COOKIE];
  if (token) {
    const row = await q.get(`SELECT s.csrf, s.expires_at, u.id, u.email, u.name, u.role, u.active
      FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?`, sha256(token));
    if (row && row.active && row.expires_at > new Date().toISOString()) {
      req.user = { id: row.id, email: row.email, name: row.name, role: row.role };
      req.sessionCsrf = row.csrf;
    }
  }
  res.locals.user = req.user;
  next();
}

// CSRF: staff use their per-session token; anonymous visitors are protected by a
// same-origin check (Origin/Referer), so public pages carry no per-visitor state and stay cacheable.
function csrfToken(req, res, next) {
  const t = req.sessionCsrf || '';
  req.csrfToken = t;
  res.locals.csrfToken = t;
  next();
}

function sameOrigin(req) {
  if (req.get('sec-fetch-site') === 'same-origin') return true;
  const src = req.get('origin') || req.get('referer');
  if (!src || src === 'null') return false;
  let host;
  try { host = new URL(src).host; } catch { return false; }
  const allowed = new Set([req.get('host'), req.get('x-forwarded-host')].filter(Boolean));
  try { allowed.add(new URL(config.siteUrl).host); } catch { /* ignore */ }
  return allowed.has(host);
}

function checkCsrf(req) {
  // Staff actions in the newsroom need the session token; elsewhere a same-origin request is enough
  if (!req.user || !req.originalUrl.startsWith('/admin')) return sameOrigin(req);
  const sent = req.body?._csrf || req.get('x-csrf-token') || req.query?._csrf;
  const a = Buffer.from(String(sent || '')); const b = Buffer.from(String(req.csrfToken || ''));
  return a.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);
}

function verifyCsrf(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if ((req.get('content-type') || '').startsWith('multipart/form-data')) return next(); // verified after multer
  if (!checkCsrf(req)) return next(new HttpError(403, 'انتهت صلاحية النموذج أو رمز الحماية غير صالح. أعد تحميل الصفحة وحاول مجددًا.'));
  next();
}
function verifyCsrfAfterUpload(req, res, next) {
  if (!checkCsrf(req)) return next(new HttpError(403, 'رمز الحماية غير صالح.'));
  next();
}

function requireStaff(req, res, next) {
  if (!req.user) {
    if (req.accepts(['html', 'json']) === 'json') return res.status(401).json({ error: 'unauthorized' });
    return res.redirect(`/admin/login?next=${encodeURIComponent(req.originalUrl)}`);
  }
  next();
}

const PERMS = {
  'article.create': 'journalist',
  'media.upload': 'journalist',
  'article.review': 'editor', // request changes / approve
  'article.edit_any': 'editor',
  'tags.manage': 'editor',
  'submissions.manage': 'editor',
  'article.publish': 'chief', // publish, schedule, unpublish, archive, edit published
  'article.restore': 'chief',
  'article.delete': 'chief',
  'media.manage': 'editor',
  'taxonomy.manage': 'chief', // sections, regions, cities, authors
  'home.manage': 'chief',
  'breaking.manage': 'chief',
  'dossiers.manage': 'editor',
  'pages.manage': 'chief',
  'subscribers.manage': 'chief',
  'audit.view': 'chief',
  'menus.manage': 'admin',
  'users.manage': 'admin',
  'settings.manage': 'admin',
};
const can = (user, perm) => !!user && PERMS[perm] && atLeast(user, PERMS[perm]);
const requirePerm = (perm) => (req, res, next) => (can(req.user, perm) ? next() : next(new HttpError(403, 'ليست لديك صلاحية لتنفيذ هذا الإجراء.')));

module.exports = { ROLES, rank, atLeast, can, requirePerm, PERMS, hashPassword, verifyPassword, validatePassword, createSession, destroySession, loadUser, csrfToken, verifyCsrf, verifyCsrfAfterUpload, requireStaff, COOKIE };

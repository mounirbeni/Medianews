'use strict';
const crypto = require('crypto');
const config = require('../config');

const nowIso = () => new Date().toISOString();
const randomToken = (n = 32) => crypto.randomBytes(n).toString('hex');
const sha256 = (s) => crypto.createHmac('sha256', config.sessionSecret).update(String(s)).digest('hex');

function slugify(input, max = 80) {
  const s = String(input || '')
    .normalize('NFKC')
    .replace(/[ً-ٰٟـ]/g, '') // tashkeel & tatweel
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, max)
    .replace(/-+$/g, '');
  return s || 'item';
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function stripHtml(html) {
  return String(html || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();
}

function truncate(s, n) {
  s = String(s || '');
  return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s;
}

const toInt = (v, def = null) => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : def; };
const toIds = (v) => [].concat(v ?? []).flatMap((x) => String(x).split(',')).map((x) => toInt(x)).filter((x) => x > 0);
const isEmail = (s) => typeof s === 'string' && s.length <= 254 && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(s);
const isSafeUrl = (s) => !s || /^(https?:\/\/|\/(?!\/))/i.test(String(s));
const clean = (s, max = 1000) => String(s ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max);

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function paginate(total, page, perPage) {
  const pages = Math.max(1, Math.ceil(total / perPage));
  const current = Math.min(Math.max(1, page || 1), pages);
  return { total, pages, page: current, perPage, offset: (current - 1) * perPage };
}

module.exports = { nowIso, randomToken, sha256, slugify, escapeHtml, stripHtml, truncate, toInt, toIds, isEmail, isSafeUrl, clean, HttpError, paginate };

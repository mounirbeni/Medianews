'use strict';
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const multer = require('multer');
const config = require('../config');
const { q } = require('../db');
const { randomToken, HttpError } = require('./util');

const WIDTHS = [320, 640, 1024, 1600];
const TYPES = {
  '.jpg': ['image', 'image/jpeg'], '.jpeg': ['image', 'image/jpeg'], '.png': ['image', 'image/png'],
  '.webp': ['image', 'image/webp'], '.gif': ['image', 'image/gif'],
  '.mp4': ['video', 'video/mp4'], '.webm': ['video', 'video/webm'],
  '.mp3': ['audio', 'audio/mpeg'], '.m4a': ['audio', 'audio/mp4'], '.ogg': ['audio', 'audio/ogg'], '.wav': ['audio', 'audio/wav'],
  '.pdf': ['document', 'application/pdf'],
  '.vtt': ['subtitle', 'text/vtt'],
};
const MAGIC = {
  'application/pdf': (b) => b.slice(0, 5).toString() === '%PDF-',
  'text/vtt': (b) => b.slice(0, 10).toString('utf8').replace(/^﻿/, '').startsWith('WEBVTT'),
  'video/mp4': (b) => b.slice(4, 8).toString() === 'ftyp',
  'audio/mp4': (b) => b.slice(4, 8).toString() === 'ftyp',
  'video/webm': (b) => b.readUInt32BE(0) === 0x1a45dfa3,
  'audio/mpeg': (b) => b.slice(0, 3).toString() === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0),
  'audio/ogg': (b) => b.slice(0, 4).toString() === 'OggS',
  'audio/wav': (b) => b.slice(0, 4).toString() === 'RIFF',
};

const os = require('os');
const tmpDir = () => path.join(os.tmpdir(), 'mbn-upload');

// Persist a processed file in the database (table media_files); served by /uploads/<key>
async function storeFile(localPath, key, contentType) {
  const data = fs.readFileSync(localPath);
  await q.run('INSERT INTO media_files(path, mime, size, data) VALUES (?,?,?,?) ON CONFLICT (path) DO UPDATE SET mime = excluded.mime, size = excluded.size, data = excluded.data RETURNING path', key, contentType, data.length, data);
  return key;
}
const getFile = (key) => q.get('SELECT mime, size, data FROM media_files WHERE path = ?', key);

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => { fs.mkdirSync(tmpDir(), { recursive: true }); cb(null, tmpDir()); },
    filename: (req, file, cb) => cb(null, randomToken(12)),
  }),
  limits: { fileSize: config.maxUploadMb * 1024 * 1024, files: 20 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!TYPES[ext]) return cb(new HttpError(400, `نوع الملف غير مسموح (${ext || 'بدون امتداد'}). الأنواع المسموحة: ${Object.keys(TYPES).join(' ')}`));
    cb(null, true);
  },
});

function readHead(file, n = 16) {
  const fd = fs.openSync(file, 'r');
  try { const b = Buffer.alloc(n); fs.readSync(fd, b, 0, n, 0); return b; } finally { fs.closeSync(fd); }
}

async function processUpload(file, meta, user, { isDemo = false } = {}) {
  const ext = path.extname(file.originalname).toLowerCase();
  const [kind, mime] = TYPES[ext];
  const sub = new Date().toISOString().slice(0, 7).replace('-', '/');
  const work = path.join(tmpDir(), `w-${randomToken(6)}`);
  fs.mkdirSync(work, { recursive: true });
  const base = randomToken(10);
  let filename, width = null, height = null, variants = null, finalMime = mime, size = file.size;
  try {
    if (kind === 'image') {
      if (file.size > config.maxImageMb * 1024 * 1024) throw new HttpError(400, `حجم الصورة يتجاوز ${config.maxImageMb} ميغابايت.`);
      let info;
      try { info = await sharp(file.path).metadata(); } catch { throw new HttpError(400, 'الملف ليس صورة صالحة.'); }
      if (!['jpeg', 'png', 'webp', 'gif'].includes(info.format)) throw new HttpError(400, 'صيغة الصورة غير مدعومة.');
      // Normalized original (EXIF stripped, auto-rotated, max 2400px)
      const out = await sharp(file.path, { animated: false }).rotate().resize({ width: 2400, withoutEnlargement: true }).webp({ quality: 85 }).toFile(path.join(work, 'main.webp'));
      width = out.width; height = out.height; finalMime = 'image/webp'; size = out.size;
      variants = [];
      for (const w of WIDTHS) {
        if (w >= width) continue;
        await sharp(file.path).rotate().resize({ width: w }).webp({ quality: 80 }).toFile(path.join(work, `${w}.webp`));
        variants.push({ w, file: await storeFile(path.join(work, `${w}.webp`), `${sub}/${base}-${w}.webp`, 'image/webp') });
      }
      filename = await storeFile(path.join(work, 'main.webp'), `${sub}/${base}.webp`, 'image/webp');
      variants.push({ w: width, file: filename });
    } else {
      const check = MAGIC[mime];
      if (check && !check(readHead(file.path))) throw new HttpError(400, 'محتوى الملف لا يطابق امتداده.');
      filename = await storeFile(file.path, `${sub}/${base}${ext}`, mime);
    }
  } finally {
    fs.rmSync(file.path, { force: true });
    fs.rmSync(work, { recursive: true, force: true });
  }
  const r = await q.run(`INSERT INTO media(kind, filename, original_name, mime, size, width, height, variants, title, description, alt, source, rights_holder, uploaded_by, is_demo)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, kind, filename, file.originalname.slice(0, 200), finalMime, size, width, height,
  variants ? JSON.stringify(variants) : null, meta.title || file.originalname.slice(0, 200), meta.description || null, meta.alt || null,
  meta.source || null, meta.rights_holder || null, user?.id ?? null, isDemo ? 1 : 0);
  return Number(r.lastInsertRowid);
}

async function deleteMediaFiles(m) {
  const files = new Set([m.filename]);
  if (m.variants) for (const v of JSON.parse(m.variants)) files.add(v.file);
  const list = [...files];
  await q.run(`DELETE FROM media_files WHERE path IN (${q.in(list)})`, ...list);
}

const fileUrl = (f) => `/uploads/${f}`;
const mediaUrl = (m) => (m ? fileUrl(m.filename) : '');
function srcset(m) {
  if (!m?.variants) return '';
  const v = typeof m.variants === 'string' ? JSON.parse(m.variants) : m.variants;
  return v.map((x) => `${fileUrl(x.file)} ${x.w}w`).join(', ');
}
function thumbUrl(m, want = 640) {
  if (!m) return '';
  if (!m.variants) return mediaUrl(m);
  const v = typeof m.variants === 'string' ? JSON.parse(m.variants) : m.variants;
  const pick = v.find((x) => x.w >= want) || v[v.length - 1];
  return fileUrl(pick.file);
}

module.exports = { upload, processUpload, deleteMediaFiles, getFile, mediaUrl, srcset, thumbUrl, TYPES };

'use strict';
const path = require('path');
require('dotenv').config({ quiet: true });

const root = path.resolve(__dirname, '..');
const env = process.env.NODE_ENV || 'development';
const resolve = (p, def) => path.resolve(root, p || def);
// Vercel preview deployments use their own database and URL, never production data
const isPreview = process.env.VERCEL_ENV === 'preview';

const config = {
  root,
  env,
  isProd: env === 'production',
  isTest: env === 'test',
  isPreview,
  port: Number(process.env.PORT) || 3000,
  siteUrl: ((isPreview && process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : process.env.SITE_URL) || 'http://localhost:3000').replace(/\/+$/, ''),
  siteName: 'MBNNEWS',
  timezone: 'Africa/Casablanca',
  // PostgreSQL connection string (production, e.g. Neon). Without it, an embedded PostgreSQL (PGlite) is stored in DATABASE_PATH.
  databaseUrl: (isPreview ? process.env.PREVIEW_DATABASE_URL : process.env.DATABASE_URL) || '',
  dbPath: resolve(process.env.DATABASE_PATH, './data/pgdata'),
  cronSecret: (isPreview && process.env.PREVIEW_CRON_SECRET) || process.env.CRON_SECRET || '',
  uploadDir: resolve(process.env.UPLOAD_DIR, './uploads'),
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB) || 50,
  maxImageMb: Number(process.env.MAX_IMAGE_MB) || 10,
  sessionSecret: process.env.SESSION_SECRET || 'dev-insecure-secret',
  sessionDays: Number(process.env.SESSION_DAYS) || 7,
  trustProxy: process.env.TRUST_PROXY === '1',
  mail: {
    transport: process.env.MAIL_TRANSPORT || 'log',
    from: process.env.MAIL_FROM || 'MBNNEWS <no-reply@localhost>',
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === '1',
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
    notify: process.env.NOTIFY_EMAIL || '',
  },
  rate: {
    loginMax: Number(process.env.RATE_LOGIN_MAX) || 10,
    loginWindowMin: Number(process.env.RATE_LOGIN_WINDOW_MIN) || 15,
    formMax: Number(process.env.RATE_FORM_MAX) || 10,
    formWindowMin: Number(process.env.RATE_FORM_WINDOW_MIN) || 60,
  },
  vapid: {
    publicKey: process.env.VAPID_PUBLIC_KEY || '',
    privateKey: process.env.VAPID_PRIVATE_KEY || '',
    subject: process.env.VAPID_SUBJECT || 'mailto:contact@mbnnews.ma',
  },
  schedulerIntervalSec: Number(process.env.SCHEDULER_INTERVAL_SEC) || 30,
};

if (config.isProd && (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32)) {
  throw new Error('SESSION_SECRET must be set (>= 32 chars) in production');
}

module.exports = config;

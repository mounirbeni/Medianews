'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mbnnews-test-'));
process.env.NODE_ENV = 'test';
delete process.env.DATABASE_URL;
process.env.UPLOAD_DIR = path.join(tmp, 'uploads');
process.env.MAIL_TRANSPORT = 'log';
process.env.RATE_LOGIN_MAX = '1000';
process.env.RATE_FORM_MAX = '1000';
process.env.SITE_URL = 'http://test.local';

const request = require('supertest');
const { bootstrap } = require('../src/bootstrap');
// In-memory embedded PostgreSQL for tests
const ready = bootstrap({ target: ':memory:' });
const { createApp } = require('../src/app');
const { q } = require('../src/db');
const { hashPassword } = require('../src/lib/auth');

const app = createApp();
// Browsers send Origin on form posts; anonymous CSRF protection checks it
const agent = () => request.agent(app).set('Origin', 'http://test.local');
const PASSWORD = 'Test-Pass-12345';

async function createUser(role, email = `${role}@test.local`) {
  const id = Number((await q.run('INSERT INTO users(email, name, password_hash, role) VALUES (?,?,?,?)', email, `${role} user`, hashPassword(PASSWORD), role)).lastInsertRowid);
  await q.run('INSERT INTO authors(name, slug, user_id) VALUES (?,?,?)', `${role} user`, `author-${role}-${id}`, id);
  return id;
}

const tokenFrom = (html) => (/data-csrf="([a-f0-9]+)"/.exec(html) || /name="_csrf" value="([a-f0-9]+)"/.exec(html) || [])[1];

async function login(role) {
  const ag = agent();
  const page = await ag.get('/admin/login');
  const res = await ag.post('/admin/login').type('form').send({ _csrf: tokenFrom(page.text), email: `${role}@test.local`, password: PASSWORD, next: '/admin' });
  if (res.status !== 302) throw new Error(`login failed for ${role}: ${res.status}`);
  const dash = await ag.get('/admin');
  ag.csrf = tokenFrom(dash.text);
  return ag;
}

async function visitorToken(agent, url = '/contact') {
  const r = await agent.get(url);
  return tokenFrom(r.text);
}

module.exports = { app, ready, request, agent, q, createUser, login, visitorToken, tokenFrom, tmp };

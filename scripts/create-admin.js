'use strict';
// Usage: npm run create-admin -- --email you@example.com --name "الاسم" [--password ...] [--role admin]
// Without --password you will be prompted (input hidden is not supported by readline; use a private terminal).
const readline = require('readline');
const { bootstrap } = require('../src/bootstrap');
const db = require('../src/db');
const { q } = db;
const { hashPassword, validatePassword, ROLES } = require('../src/lib/auth');
const { isEmail, slugify } = require('../src/lib/util');

const args = {};
process.argv.slice(2).forEach((a, i, arr) => { if (a.startsWith('--')) args[a.slice(2)] = arr[i + 1]; });

async function ask(rl, question) { return new Promise((r) => rl.question(question, r)); }

(async () => {
  await bootstrap();
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const email = (args.email || process.env.ADMIN_EMAIL || await ask(rl, 'البريد الإلكتروني: ')).trim().toLowerCase();
  const name = (args.name || process.env.ADMIN_NAME || await ask(rl, 'الاسم: ')).trim();
  const password = args.password || process.env.ADMIN_PASSWORD || await ask(rl, 'كلمة المرور (10 أحرف على الأقل، حروف وأرقام): ');
  const role = args.role && ROLES[args.role] ? args.role : 'admin';
  rl.close();
  if (!isEmail(email)) { console.error('✖ بريد غير صحيح'); process.exit(1); }
  if (!name) { console.error('✖ الاسم مطلوب'); process.exit(1); }
  const err = validatePassword(password);
  if (err) { console.error(`✖ ${err}`); process.exit(1); }
  const ex = await q.get('SELECT id FROM users WHERE email = ?', email);
  let id;
  if (ex) {
    await q.run('UPDATE users SET name = ?, password_hash = ?, role = ?, active = 1 WHERE id = ?', name, hashPassword(password), role, ex.id);
    id = ex.id; console.log(`✔ تم تحديث الحساب ${email} (${ROLES[role].label})`);
  } else {
    id = Number((await q.run('INSERT INTO users(email, name, password_hash, role) VALUES (?,?,?,?)', email, name, hashPassword(password), role)).lastInsertRowid);
    console.log(`✔ تم إنشاء الحساب ${email} (${ROLES[role].label})`);
  }
  if (!await q.get('SELECT 1 FROM authors WHERE user_id = ?', id)) {
    let slug = slugify(name); let i = 1; while (await q.get('SELECT 1 FROM authors WHERE slug = ?', slug)) slug = `${slugify(name)}-${++i}`;
    await q.run('INSERT INTO authors(name, slug, user_id, title) VALUES (?,?,?,?)', name, slug, id, ROLES[role].label);
  }
  console.log('سجّل الدخول عبر /admin/login');
  await db.close();
})().catch((e) => { console.error(e); process.exit(1); });

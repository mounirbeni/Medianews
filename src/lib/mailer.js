'use strict';
const nodemailer = require('nodemailer');
const config = require('../config');

let transporter;
const outbox = []; // last messages (used by tests and the "log" transport)

function getTransport() {
  if (transporter) return transporter;
  if (config.mail.transport === 'smtp') {
    transporter = nodemailer.createTransport({
      host: config.mail.host, port: config.mail.port, secure: config.mail.secure,
      auth: config.mail.user ? { user: config.mail.user, pass: config.mail.pass } : undefined,
    });
  } else {
    transporter = nodemailer.createTransport({ jsonTransport: true });
  }
  return transporter;
}

async function sendMail({ to, subject, text, html }) {
  const msg = { from: config.mail.from, to, subject, text, html };
  outbox.push(msg);
  if (outbox.length > 50) outbox.shift();
  try {
    const info = await getTransport().sendMail(msg);
    if (config.mail.transport !== 'smtp' && !config.isTest) console.log(`[mail:log] to=${to} subject="${subject}"\n${text}\n`);
    return info;
  } catch (e) {
    console.error('[mail] send failed:', e.message);
    return null;
  }
}

module.exports = { sendMail, outbox };

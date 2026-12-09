'use strict';
// Vercel serverless entry: one Express app handles every route
const { bootstrap } = require('../src/bootstrap');
const { createApp } = require('../src/app');

let ready = null;
let app = null;
module.exports = async (req, res) => {
  if (!ready) ready = bootstrap().catch((e) => { ready = null; throw e; });
  await ready;
  if (!app) app = createApp({ serverless: true });
  // Vercel's runtime helpers (res.redirect defaults to 307, which makes browsers re-POST)
  // shadow Express's own methods; drop them so Express's 302 redirects apply
  for (const k of ['redirect', 'status', 'send', 'json']) if (Object.prototype.hasOwnProperty.call(res, k)) delete res[k];
  return app(req, res);
};

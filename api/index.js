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
  return app(req, res);
};

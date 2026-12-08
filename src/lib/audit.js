'use strict';
const { q } = require('../db');
async function audit(user, action, entity, entityId, details) {
  await q.run('INSERT INTO audit_log(user_id, action, entity, entity_id, details) VALUES (?,?,?,?,?)',
    user?.id ?? null, action, entity, entityId ?? null, details == null ? null : typeof details === 'string' ? details : JSON.stringify(details));
}
module.exports = { audit };

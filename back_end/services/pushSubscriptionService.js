// ARTIVA/back_end/services/pushSubscriptionService.js
const db = require('../config/db');

async function saveSubscription(adminId, subscription) {
  const { endpoint, keys } = subscription;
  const { p256dh, auth } = keys;

  const result = await db.query(
    `INSERT INTO push_subscriptions (admin_id, endpoint, p256dh, auth)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (endpoint)
     DO UPDATE SET admin_id = EXCLUDED.admin_id, p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth
     RETURNING *`,
    [adminId, endpoint, p256dh, auth]
  );
  return result.rows[0];
}

async function getSubscriptions(adminId) {
  const result = await db.query(
    `SELECT id, admin_id, endpoint, p256dh, auth
     FROM push_subscriptions
     WHERE admin_id = $1`,
    [adminId]
  );
  return result.rows.map((row) => ({
    id: row.id,
    endpoint: row.endpoint,
    keys: { p256dh: row.p256dh, auth: row.auth }
  }));
}

async function deleteByEndpoint(endpoint) {
  await db.query('DELETE FROM push_subscriptions WHERE endpoint = $1', [endpoint]);
}

async function deleteById(id) {
  await db.query('DELETE FROM push_subscriptions WHERE id = $1', [id]);
}

module.exports = {
  saveSubscription,
  getSubscriptions,
  deleteByEndpoint,
  deleteById
};

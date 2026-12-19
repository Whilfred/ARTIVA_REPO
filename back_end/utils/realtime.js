// ARTIVA/back_end/utils/realtime.js
const webPush = require('web-push');
const pushSubscriptionService = require('../services/pushSubscriptionService');

let ioInstance = null;
const adminSockets = new Map(); // adminId (number) -> Set(socketId)

function initRealtime(io) {
  ioInstance = io;

  webPush.setVapidDetails(
    process.env.VAPID_SUBJECT || 'mailto:admin@artiva.com',
    process.env.VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY
  );

  io.on('connection', (socket) => {
    socket.on('admin_connect', (adminId) => {
      const id = Number(adminId);
      if (!id) return;

      socket.join(`admin_${id}`);
      if (!adminSockets.has(id)) adminSockets.set(id, new Set());
      adminSockets.get(id).add(socket.id);
      console.log(`🔌 Admin ${id} connecté via socket ${socket.id}`);
    });

    socket.on('disconnect', () => {
      for (const [adminId, sockets] of adminSockets.entries()) {
        sockets.delete(socket.id);
        if (sockets.size === 0) adminSockets.delete(adminId);
      }
    });
  });
}

function isAdminOnline(adminId) {
  const id = Number(adminId);
  const sockets = adminSockets.get(id);
  return sockets && sockets.size > 0;
}

async function notifyAdmin(adminId, payload) {
  const id = Number(adminId);
  if (!id) return { via: 'none', reason: 'adminId invalide' };

  // 1. Socket.IO si en ligne (temps réel dans l'interface)
  let viaSocket = false;
  if (ioInstance && isAdminOnline(id)) {
    ioInstance.to(`admin_${id}`).emit('new_message', payload);
    viaSocket = true;
  }

  // 2. Web Push TOUJOURS (notification système même si onglet ouvert)
  const subscriptions = await pushSubscriptionService.getSubscriptions(id);
  if (!subscriptions || subscriptions.length === 0) {
    return {
      via: viaSocket ? 'socket' : 'none',
      reason: 'aucun abonnement push'
    };
  }

  const pushPayload = JSON.stringify(payload);
  const results = await Promise.allSettled(
    subscriptions.map((sub) =>
      webPush.sendNotification(
        { endpoint: sub.endpoint, keys: sub.keys },
        pushPayload
      )
    )
  );

  // Log + nettoyage des abonnements expirés (404 / 410)
  for (let i = 0; i < results.length; i++) {
    if (results[i].status === 'rejected') {
      const statusCode = results[i].reason?.statusCode;
      console.error(
        `❌ WebPush échec sub ${subscriptions[i].id} (status ${statusCode}):`,
        results[i].reason?.body || results[i].reason?.message
      );
      if (statusCode === 404 || statusCode === 410) {
        await pushSubscriptionService.deleteById(subscriptions[i].id);
      }
    } else {
      console.log(`✅ WebPush envoyé à sub ${subscriptions[i].id}`);
    }
  }

  return {
    via: viaSocket ? 'both' : 'webpush',
    socket: viaSocket,
    webpush: subscriptions.length
  };
}

async function notifyAllAdmins(payload) {
  const db = require('../config/db');
  try {
    const result = await db.query('SELECT id FROM admin');
    const adminIds = result.rows.map((r) => r.id);
    if (adminIds.length === 0) return { via: 'none' };

    const results = [];
    for (const id of adminIds) {
      const r = await notifyAdmin(id, payload);
      results.push({ adminId: id, ...r });
    }
    return { via: 'all', results };
  } catch (err) {
    console.error('Erreur notifyAllAdmins:', err);
    return { via: 'none', error: err.message };
  }
}

module.exports = { initRealtime, notifyAdmin, notifyAllAdmins, isAdminOnline };

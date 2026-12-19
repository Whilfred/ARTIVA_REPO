// ARTIVA/back_end/utils/realtime.js
const webPush = require('web-push');

let ioInstance = null;
const adminSockets = new Map(); // adminId -> Set(socketId)

// Initialise Socket.IO et configure VAPID
function initRealtime(io) {
  ioInstance = io;

  // Configurer VAPID
  webPush.setVapidDetails(
    process.env.VAPID_SUBJECT || 'mailto:admin@artiva.com',
    process.env.VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY
  );

  io.on('connection', (socket) => {
    socket.on('admin_connect', (adminId) => {
      socket.join(`admin_${adminId}`);
      if (!adminSockets.has(adminId)) adminSockets.set(adminId, new Set());
      adminSockets.get(adminId).add(socket.id);
    });

    socket.on('disconnect', () => {
      for (const [adminId, sockets] of adminSockets.entries()) {
        sockets.delete(socket.id);
        if (sockets.size === 0) adminSockets.delete(adminId);
      }
    });
  });
}

// Vérifie si un admin est en ligne (via Socket.IO)
function isAdminOnline(adminId) {
  const sockets = adminSockets.get(adminId);
  return sockets && sockets.size > 0;
}

// Envoie une notification à un admin (Socket.IO si en ligne, sinon Web Push)
async function notifyAdmin(adminId, payload, PushSubscription) {
  // 1. Socket.IO si en ligne
  if (ioInstance && isAdminOnline(adminId)) {
    ioInstance.to(`admin_${adminId}`).emit('new_message', payload);
    return { via: 'socket' };
  }

  // 2. Sinon Web Push
  if (!PushSubscription) return { via: 'none' };

  const subscriptions = await PushSubscription.find({ adminId });
  if (!subscriptions || subscriptions.length === 0) return { via: 'none' };

  const pushPayload = JSON.stringify(payload);
  const results = await Promise.allSettled(
    subscriptions.map((sub) =>
      webPush.sendNotification(
        { endpoint: sub.endpoint, keys: sub.keys },
        pushPayload
      )
    )
  );

  // Nettoyer les abonnements expirés (404 / 410)
  for (let i = 0; i < results.length; i++) {
    if (results[i].status === 'rejected') {
      const statusCode = results[i].reason?.statusCode;
      if (statusCode === 404 || statusCode === 410) {
        await PushSubscription.deleteOne({ _id: subscriptions[i]._id });
      }
    }
  }

  return { via: 'webpush', count: subscriptions.length };
}

module.exports = { initRealtime, notifyAdmin, isAdminOnline };

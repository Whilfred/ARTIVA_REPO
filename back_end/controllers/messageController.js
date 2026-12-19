// ARTIVA/back_end/controllers/messageController.js
const db = require('../config/db');
const { notifyUser } = require('../services/notificationService');
const { notifyAllAdmins } = require('../utils/realtime'); // ← AJOUT

// =============================================================================
// POST /api/messages — Envoyer un message (client ou admin)
// =============================================================================
exports.sendMessage = async (req, res) => {
  try {
    const { content, user_id } = req.body;
    const isAdmin = req.user.role === 'admin' || req.user.role === 'super_admin';

    if (!content || !content.trim()) {
      return res.status(400).json({ message: 'Le message ne peut pas être vide.' });
    }

    let targetUserId;
    let senderType;

    if (isAdmin) {
      if (!user_id) {
        return res.status(400).json({ message: 'user_id requis pour un admin.' });
      }
      targetUserId = user_id;
      senderType = 'admin';
    } else {
      targetUserId = req.user.id;
      senderType = 'client';
    }

    const userCheck = await db.query('SELECT id FROM users WHERE id = $1', [targetUserId]);
    if (userCheck.rows.length === 0) {
      return res.status(404).json({ message: 'Utilisateur introuvable.' });
    }

    const result = await db.query(
      `INSERT INTO messages (user_id, sender_type, content)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [targetUserId, senderType, content.trim()]
    );

    // 📲 Notification PUSH pour le CLIENT (si c'est l'admin qui répond)
    if (senderType === 'admin') {
      try {
        await notifyUser(targetUserId, {
          title: '💬 Nouveau message du service client',
          body: content.trim().length > 50 ? content.trim().substring(0, 50) + '...' : content.trim(),
          data: { screen: 'messages' },
          type: 'chat_message',
        });
        console.log(`📲 Push message client envoyée à user ${targetUserId}`);
      } catch (pushErr) {
        console.error('❌ Erreur push client message:', pushErr.message);
      }
    }

    // 🔔 Notification ADMIN (si c'est un client qui écrit)
    if (senderType === 'client') {
      try {
        const userResult = await db.query('SELECT name FROM users WHERE id = $1', [targetUserId]);
        const userName = userResult.rows[0]?.name || 'Utilisateur';

        await notifyAllAdmins({
          title: `💬 Nouveau message de ${userName}`,
          body: content.trim().length > 50 ? content.trim().substring(0, 50) + '...' : content.trim(),
          userId: targetUserId,
          url: `/messages?user=${targetUserId}`,
        });
        console.log(`🔔 Notification admin envoyée pour le message de user ${targetUserId}`);
      } catch (pushErr) {
        console.error('❌ Erreur notification admin:', pushErr.message);
      }
    }

    return res.status(201).json({ message: result.rows[0] });
  } catch (error) {
    console.error('Erreur sendMessage:', error);
    return res.status(500).json({ message: 'Erreur serveur.' });
  }
};

// =============================================================================
// GET /api/messages/conversations — Liste des conversations (admin uniquement)
// =============================================================================
exports.getConversations = async (req, res) => {
  try {
    const result = await db.query(`
      SELECT 
        u.id AS user_id,
        u.name,
        u.email,
        u.picture,
        (
          SELECT content FROM messages 
          WHERE user_id = u.id 
          ORDER BY created_at DESC 
          LIMIT 1
        ) AS last_message,
        (
          SELECT created_at FROM messages 
          WHERE user_id = u.id 
          ORDER BY created_at DESC 
          LIMIT 1
        ) AS last_message_at,
        (
          SELECT COUNT(*)::int FROM messages 
          WHERE user_id = u.id AND sender_type = 'client' AND is_read = FALSE
        ) AS unread_count
      FROM users u
      WHERE EXISTS (SELECT 1 FROM messages WHERE user_id = u.id)
      ORDER BY last_message_at DESC NULLS LAST
    `);

    return res.status(200).json({ conversations: result.rows });
  } catch (error) {
    console.error('Erreur getConversations:', error);
    return res.status(500).json({ message: 'Erreur serveur.' });
  }
};

// =============================================================================
// GET /api/messages/:userId — Messages d'un user
// =============================================================================
exports.getMessages = async (req, res) => {
  try {
    const { userId } = req.params;
    const isAdmin = req.user.role === 'admin' || req.user.role === 'super_admin';

    if (!isAdmin && parseInt(userId, 10) !== req.user.id) {
      return res.status(403).json({ message: 'Accès refusé.' });
    }

    const result = await db.query(
      `SELECT id, user_id, sender_type, content, is_read, created_at
       FROM messages
       WHERE user_id = $1
       ORDER BY created_at ASC`,
      [userId]
    );

    return res.status(200).json({ messages: result.rows });
  } catch (error) {
    console.error('Erreur getMessages:', error);
    return res.status(500).json({ message: 'Erreur serveur.' });
  }
};

// =============================================================================
// PATCH /api/messages/:id/read — Marquer un message comme lu
// =============================================================================
exports.markAsRead = async (req, res) => {
  try {
    const { id } = req.params;
    const isAdmin = req.user.role === 'admin' || req.user.role === 'super_admin';

    const msgResult = await db.query('SELECT user_id, sender_type FROM messages WHERE id = $1', [id]);
    if (msgResult.rows.length === 0) {
      return res.status(404).json({ message: 'Message introuvable.' });
    }

    const msg = msgResult.rows[0];

    if (isAdmin) {
      if (msg.sender_type !== 'client') {
        return res.status(400).json({ message: 'Un admin ne peut marquer que les messages client comme lus.' });
      }
    } else {
      if (msg.user_id !== req.user.id || msg.sender_type !== 'admin') {
        return res.status(403).json({ message: 'Accès refusé.' });
      }
    }

    await db.query('UPDATE messages SET is_read = TRUE WHERE id = $1', [id]);

    return res.status(200).json({ message: 'Message marqué comme lu.' });
  } catch (error) {
    console.error('Erreur markAsRead:', error);
    return res.status(500).json({ message: 'Erreur serveur.' });
  }
};

// =============================================================================
// GET /api/messages/unread/count — Compteur de messages non lus
// =============================================================================
exports.getUnreadCount = async (req, res) => {
  try {
    const isAdmin = req.user.role === 'admin' || req.user.role === 'super_admin';

    let query;
    let params;

    if (isAdmin) {
      query = `SELECT COUNT(*)::int AS count FROM messages 
               WHERE sender_type = 'client' AND is_read = FALSE`;
      params = [];
    } else {
      query = `SELECT COUNT(*)::int AS count FROM messages 
               WHERE user_id = $1 AND sender_type = 'admin' AND is_read = FALSE`;
      params = [req.user.id];
    }

    const result = await db.query(query, params);
    return res.status(200).json({ unreadCount: result.rows[0].count });
  } catch (error) {
    console.error('Erreur getUnreadCount:', error);
    return res.status(500).json({ message: 'Erreur serveur.' });
  }
};

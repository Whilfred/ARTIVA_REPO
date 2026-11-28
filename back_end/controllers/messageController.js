// ARTIVA/back_end/controllers/messageController.js
const db = require('../config/db');

// =============================================================================
// POST /api/messages — Envoyer un message (client ou admin)
// =============================================================================
// - Un client envoie un message : sender_type = 'client', user_id = req.user.id
// - Un admin envoie un message : sender_type = 'admin', user_id = req.body.user_id
exports.sendMessage = async (req, res) => {
  try {
    const { content, user_id } = req.body;
    const isAdmin = req.user.role === 'admin' || req.user.role === 'super_admin';

    if (!content || !content.trim()) {
      return res.status(400).json({ message: 'Le message ne peut pas être vide.' });
    }

    // Déterminer l'user destinataire
    let targetUserId;
    let senderType;

    if (isAdmin) {
      // L'admin doit préciser à quel user il écrit
      if (!user_id) {
        return res.status(400).json({ message: 'user_id requis pour un admin.' });
      }
      targetUserId = user_id;
      senderType = 'admin';
    } else {
      // Le client écrit pour lui-même
      targetUserId = req.user.id;
      senderType = 'client';
    }

    // Vérifier que l'user existe
    const userCheck = await db.query('SELECT id FROM users WHERE id = $1', [targetUserId]);
    if (userCheck.rows.length === 0) {
      return res.status(404).json({ message: 'Utilisateur introuvable.' });
    }

    // Insérer le message
    const result = await db.query(
      `INSERT INTO messages (user_id, sender_type, content)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [targetUserId, senderType, content.trim()]
    );

    return res.status(201).json({ message: result.rows[0] });
  } catch (error) {
    console.error('Erreur sendMessage:', error);
    return res.status(500).json({ message: 'Erreur serveur.' });
  }
};

// =============================================================================
// GET /api/messages/conversations — Liste des conversations (admin uniquement)
// =============================================================================
// Renvoie la liste des users qui ont au moins un message, avec :
// - le dernier message
// - le nombre de messages non lus (côté client ou admin)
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
// - Client : peut voir uniquement SES messages (userId = req.user.id)
// - Admin  : peut voir les messages de n'importe quel user
exports.getMessages = async (req, res) => {
  try {
    const { userId } = req.params;
    const isAdmin = req.user.role === 'admin' || req.user.role === 'super_admin';

    // Sécurité : un client ne peut voir que ses propres messages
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

    // Récupérer le message pour vérifier les droits
    const msgResult = await db.query('SELECT user_id, sender_type FROM messages WHERE id = $1', [id]);
    if (msgResult.rows.length === 0) {
      return res.status(404).json({ message: 'Message introuvable.' });
    }

    const msg = msgResult.rows[0];

    // Un client ne peut marquer comme lu que les messages admin de SA conversation
    // Un admin ne peut marquer comme lu que les messages client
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
// - Client : combien de messages admin il n'a pas lus
// - Admin  : combien de messages client il n'a pas lus (toutes conversations)
exports.getUnreadCount = async (req, res) => {
  try {
    const isAdmin = req.user.role === 'admin' || req.user.role === 'super_admin';

    let query;
    let params;

    if (isAdmin) {
      // L'admin voit tous les messages client non lus
      query = `SELECT COUNT(*)::int AS count FROM messages 
               WHERE sender_type = 'client' AND is_read = FALSE`;
      params = [];
    } else {
      // Le client voit ses messages admin non lus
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

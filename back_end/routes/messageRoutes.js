// ARTIVA/back_end/routes/messageRoutes.js
const express = require('express');
const router = express.Router();
const messageController = require('../controllers/messageController');
const authMiddleware = require('../middlewares/authMiddleware');
const adminMiddleware = require('../middlewares/adminMiddleware');

// =============================================================================
// ROUTES MESSAGERIE
// =============================================================================

// POST /api/messages — Envoyer un message (client ou admin)
router.post('/', authMiddleware, messageController.sendMessage);

// GET /api/messages/conversations — Liste des conversations (admin uniquement)
router.get('/conversations', authMiddleware, adminMiddleware, messageController.getConversations);

// GET /api/messages/unread/count — Compteur de messages non lus (client ou admin)
router.get('/unread/count', authMiddleware, messageController.getUnreadCount);

// GET /api/messages/:userId — Messages d'un user (client = soi-même, admin = n'importe qui)
router.get('/:userId', authMiddleware, messageController.getMessages);

// PATCH /api/messages/:id/read — Marquer un message comme lu
router.patch('/:id/read', authMiddleware, messageController.markAsRead);

module.exports = router;

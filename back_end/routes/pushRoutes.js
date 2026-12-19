// ARTIVA/back_end/routes/pushRoutes.js
const express = require('express');
const router = express.Router();
const pushSubscriptionService = require('../services/pushSubscriptionService');

// GET /api/push/vapid-public-key
router.get('/vapid-public-key', (req, res) => {
  if (!process.env.VAPID_PUBLIC_KEY) {
    return res.status(500).json({ error: 'VAPID non configuré' });
  }
  res.json({ publicKey: process.env.VAPID_PUBLIC_KEY });
});

// POST /api/push/subscribe
router.post('/subscribe', async (req, res) => {
  try {
    const { adminId, subscription } = req.body;
    if (!adminId || !subscription?.endpoint || !subscription?.keys) {
      return res.status(400).json({ error: 'adminId et subscription requis' });
    }
    await pushSubscriptionService.saveSubscription(adminId, subscription);
    res.status(201).json({ success: true });
  } catch (err) {
    console.error('Subscribe error:', err);
    res.status(500).json({ error: 'Failed to save subscription' });
  }
});

// POST /api/push/unsubscribe
router.post('/unsubscribe', async (req, res) => {
  try {
    const { endpoint } = req.body;
    if (endpoint) {
      await pushSubscriptionService.deleteByEndpoint(endpoint);
    }
    res.json({ success: true });
  } catch (err) {
    console.error('Unsubscribe error:', err);
    res.status(500).json({ error: 'Failed to unsubscribe' });
  }
});

module.exports = router;

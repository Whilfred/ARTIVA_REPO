// ARTIVA/back_end/server.js
const http = require('http');
const { Server } = require('socket.io');
const app = require('./app');
const db = require('./config/db');
const { initRealtime } = require('./utils/realtime');
const { startCampaignScheduler } = require('./utils/campaignScheduler');
const { startReviewScheduler } = require('./utils/reviewScheduler');
const { startCartScheduler } = require('./utils/cartScheduler');
const { startWishlistReminderScheduler } = require('./utils/wishlistReminderScheduler');
const { startClickReminderScheduler } = require('./utils/clickReminderScheduler');
const { startActivityBatchScheduler } = require('./utils/activityBatchScheduler');
const { startMarketingScheduler } = require('./utils/marketingScheduler');

const PORT = process.env.PORT || 3001;

// Créer le serveur HTTP + Socket.IO
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: process.env.ADMIN_URL || 'http://localhost:3000',
    credentials: true
  }
});

// Initialiser Socket.IO + VAPID
initRealtime(io);

// Exposer io via app pour les routes
app.set('io', io);

async function startServer() {
  try {
    const dbConnected = await db.testConnection();
    if (!dbConnected) {
      console.error('Impossible de démarrer le serveur car la connexion à la base de données a échoué.');
      process.exit(1);
    }

    // ⚠️ server.listen au lieu de app.listen
    server.listen(PORT, '0.0.0.0', () => {
      console.log(`Serveur Artiva backend démarré sur le port ${PORT}`);
      startCampaignScheduler();
      startReviewScheduler();
      startCartScheduler();
      startWishlistReminderScheduler();
      startClickReminderScheduler();
      startActivityBatchScheduler();
      startMarketingScheduler();
    });

  } catch (error) {
    console.error('Erreur lors du démarrage du serveur:', error);
    process.exit(1);
  }
}

startServer();

// ARTIVA/back_end/app.js
const express = require('express');
const cors = require('cors');
require('dotenv').config();

// Importer les routes
const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const orderRoutes = require('./routes/orderRoutes');
const productRoutes = require('./routes/productRoutes');
const categoryRoutes = require('./routes/categoryRoutes');
const productTagRoutes = require('./routes/productTagRoutes');
const wishlistRoutes = require('./routes/wishlistRoutes');
const cartRoutes = require('./routes/cartRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const promoRoutes = require('./routes/promoRoutes');
const loyaltyRoutes = require('./routes/loyaltyRoutes');
const livraisonRoutes = require('./routes/livraisonRoutes');
const avisRouter = require('./routes/avis');
const campaignRoutes = require('./routes/campaignRoutes');
const adminRoutes = require('./routes/adminRoutes');
const trackingRoutes = require('./routes/trackingRoutes');
const bannerRoutes = require('./routes/bannerRoutes');
const messageRoutes = require('./routes/messageRoutes');
const pushRoutes = require('./routes/pushRoutes');
const app = express();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use('/api/tracking', trackingRoutes);
app.use('/api/banners', bannerRoutes);

app.get('/', (req, res) => {
  res.json({ message: 'Bienvenue sur l\'API Artiva !' });
});

app.all('/api/health', (req, res) => {
  res.status(200).json({ status: 'ok' });
});

// Monter les routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/products', productRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/product-tags', productTagRoutes);
app.use('/api/wishlist', wishlistRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/push', pushRoutes);
app.use('/api/promo', promoRoutes);
app.use('/api/fidelite', loyaltyRoutes);
app.use('/api/livraison', livraisonRoutes);
app.use('/api/campaigns', campaignRoutes);
app.use('/api/admin', adminRoutes);

app.use('/api', loyaltyRoutes);
app.use('/api', avisRouter);

app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Quelque chose s\'est mal passé !' });
});

module.exports = app;

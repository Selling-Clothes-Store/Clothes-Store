require('dotenv').config();

const cors = require('cors');
const express = require('express');
const mongoose = require('mongoose');
const path = require('path');
const connectToDatabase = require('./config/db');
const authRoutes = require('./routes/authRoutes');
const categoryRoutes = require('./routes/categoryRoutes');
const customerRoutes = require('./routes/customerRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const inventoryRoutes = require('./routes/inventoryRoutes');
const productRoutes = require('./routes/productRoutes');
const paymentController = require('./controllers/paymentController');
const reportRoutes = require('./routes/reportRoutes');
const salesRoutes = require('./routes/salesRoutes');
const storefrontRoutes = require('./routes/storefrontRoutes');
const { errorHandler, notFound } = require('./middleware/errorHandler');
const requireObjectBody = require('./middleware/requireObjectBody');

const app = express();
const port = Number(process.env.PORT) || 5000;

app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(requireObjectBody);

app.get('/api/health', (request, response) => {
  response.json({
    status: 'ok',
    database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected'
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/sales', salesRoutes);
app.use('/api/storefront', storefrontRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/reports', reportRoutes);
app.use(express.static(path.resolve(__dirname, '..', 'frontend')));
app.use(notFound);
app.use(errorHandler);

async function startServer() {
  try {
    if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
      throw new Error('JWT_SECRET must be set to a random value of at least 32 characters in backend/.env.');
    }
    await connectToDatabase();
    paymentController.expirePendingPayments().catch((error) => {
      console.error(`Unable to expire pending payments: ${error.message}`);
    });
    const paymentExpiryTimer = setInterval(() => {
      paymentController.expirePendingPayments().catch((error) => {
        console.error(`Unable to expire pending payments: ${error.message}`);
      });
    }, 30000);
    paymentExpiryTimer.unref();
    app.listen(port, () => {
      console.log(`Fashion Store API is running at http://localhost:${port}`);
    });
  } catch (error) {
    console.error(`Unable to start the API: ${error.message}`);
    process.exitCode = 1;
  }
}

startServer();

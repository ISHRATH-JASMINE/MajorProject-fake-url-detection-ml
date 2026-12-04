require('dotenv').config();

const cors = require('cors');
const express = require('express');

const adminRoutes = require('./routes/adminRoutes');
const authRoutes = require('./routes/authRoutes');
const benchmarkRoutes = require('./routes/benchmarkRoutes');
const healthRoutes = require('./routes/healthRoutes');
const scanRoutes = require('./routes/scanRoutes');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');
const { authLimiter, scanLimiter } = require('./middleware/rateLimiters');

const app = express();
const configuredOrigins = process.env.CORS_ORIGINS
  ?? 'http://localhost:5000,http://localhost:5173';
const allowedOrigins = new Set(
  configuredOrigins.split(',').map((origin) => origin.trim()).filter(Boolean)
);

app.use(cors({
  origin(origin, callback) {
    callback(null, !origin || allowedOrigins.has(origin));
  },
  credentials: true,
}));
app.use(express.json({ limit: '1mb' }));

app.use('/api/health', healthRoutes);
app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/benchmark', benchmarkRoutes);
app.use('/api/scans', scanLimiter, scanRoutes);
app.use('/api/admin', adminRoutes);
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;

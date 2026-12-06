try {
  require('dotenv').config();
} catch (e) {
  // Gracefully fallback to system process.env
}
const express = require('express');
const cors = require('cors');
const http = require('http');
const path = require('path');

const problemRoutes = require('./routes/problemRoutes');
const executionRoutes = require('./routes/executionRoutes');
const voiceRoutes = require('./routes/voiceRoutes');
const authRoutes = require('./routes/authRoutes');
const aiRoutes = require('./routes/aiRoutes');
const friendRoutes = require('./routes/friendRoutes');
const sessionRoutes = require('./routes/sessionRoutes');
const chatRoutes = require('./routes/chatRoutes');
const leaderboardRoutes = require('./routes/leaderboardRoutes');
const adminRoutes = require('./routes/adminRoutes');
const { initSocketServer } = require('./sockets/socketServer');
const { initYjsServer } = require('./sockets/yjsServer');
const { initLiveVoiceServer } = require('./sockets/liveVoiceCallServer');
const { createRateLimiter } = require('./middleware/rateLimiter');
const dbPool = require('./db/pool');
const redisClient = require('./cache/redisClient');
const { runMigrations } = require('./db/migrate');

const app = express();
app.set('trust proxy', 1);
const server = http.createServer(app);
const PORT = process.env.PORT || 5000;

// Enable CORS and JSON body parsing
app.use(cors({
  origin: '*',
  allowedHeaders: ['Content-Type', 'Authorization', 'Bypass-Tunnel-Reminder', 'ngrok-skip-browser-warning', 'x-requested-with']
}));
app.use(express.json({ limit: '10mb' }));

// Serve static voice recording uploads
app.use('/uploads/voice', express.static(path.join(__dirname, 'uploads', 'voice')));

// Rate limiters (Redis-backed with in-memory TTL fallback)
const aiRateLimiter = createRateLimiter({ windowSec: 60, maxRequests: 60, keyPrefix: 'rl:aura' });
const execRateLimiter = createRateLimiter({ windowSec: 60, maxRequests: 45, keyPrefix: 'rl:exec' });

// Mount API routes
app.use('/api', problemRoutes);
app.use('/api/run', execRateLimiter);
app.use('/api/submit', execRateLimiter);
app.use('/api', executionRoutes);
app.use('/api', voiceRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/aura', aiRateLimiter, aiRoutes);
app.use('/api/friends', friendRoutes);
app.use('/api/sessions', sessionRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/leaderboard', leaderboardRoutes);
app.use('/api/admin', adminRoutes);

// Initialize Real-Time WebSocket Engines on stateful Node servers (skipped on Vercel serverless)
let io = null;
let yjsWss = null;
let liveVoiceWss = null;
if (!process.env.VERCEL) {
  io = initSocketServer(server);
  yjsWss = initYjsServer(server);
  liveVoiceWss = initLiveVoiceServer(server);
}

// Serve compiled React production frontend build (dist folder) for seamless Localhost & Tunnel deployment
const fs = require('fs');
const distPath = path.join(__dirname, '..', 'dist');

if (fs.existsSync(distPath)) {
  console.log('📦 Serving production frontend build from:', distPath);
  app.use(express.static(distPath));
  
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/socket.io') || req.path.startsWith('/uploads')) {
      return next();
    }
    const indexPath = path.join(distPath, 'index.html');
    if (fs.existsSync(indexPath)) {
      return res.sendFile(indexPath);
    }
    next();
  });
} else {
  app.get('/', (req, res) => {
    res.send('🚀 AURA Backend Compiler & Sandbox Execution Server is running! Run "npm run build" to serve the frontend.');
  });
}

app.get('/api/health', async (req, res) => {
  const pgOk = await dbPool.checkConnection();
  const redisOk = redisClient.isRedisConnected();
  res.json({
    status: 'ok',
    service: 'AURA Execution, AI & Real-Time Backend',
    socketEngine: 'Socket.io Active',
    postgres: pgOk ? 'connected' : 'in-memory-fallback',
    redis: redisOk ? 'connected' : 'in-memory-fallback',
    timestamp: new Date().toISOString()
  });
});

// Global 404 handler
app.use((req, res) => {
  res.status(404).json({ success: false, error: 'Endpoint not found.' });
});

// Global Error Handler
app.use((err, req, res, next) => {
  console.error('[Server Error]', err);
  res.status(500).json({ success: false, error: err.message || 'Internal Server Error' });
});

// Start Express + Socket.io server
if (require.main === module) {
  runMigrations().catch(() => {});
  server.listen(PORT, () => {
    console.log('\n====================================================');
    console.log(`🚀 AURA Execution & Real-Time Backend running on port ${PORT}`);
    console.log(`🔗 Problem API:   http://localhost:${PORT}/api/problems`);
    console.log(`🔗 Run API:       http://localhost:${PORT}/api/run`);
    console.log(`🔗 Submit API:    http://localhost:${PORT}/api/submit`);
    console.log(`⚡ WebSocket URL: ws://localhost:${PORT}`);
    console.log('====================================================\n');
  });
}

module.exports = { app, server, io, yjsWss, liveVoiceWss };


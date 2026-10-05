require('dotenv').config();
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
const { initSocketServer } = require('./sockets/socketServer');

const app = express();
const server = http.createServer(app);
const PORT = process.env.PORT || 5000;

// Enable CORS and JSON body parsing
app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Serve static voice recording uploads
app.use('/uploads/voice', express.static(path.join(__dirname, 'uploads', 'voice')));

// Mount API routes
app.use('/api', problemRoutes);
app.use('/api', executionRoutes);
app.use('/api', voiceRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/aura', aiRoutes);
app.use('/api/friends', friendRoutes);
app.use('/api/sessions', sessionRoutes);
app.use('/api/chat', chatRoutes);

// Initialize Socket.io Real-Time Engine
const io = initSocketServer(server);

// Health check and root route
app.get('/', (req, res) => {
  res.send('🚀 AURA Backend Compiler & Sandbox Execution Server (with Socket.io Real-Time Engine) is running!');
});

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'AURA Execution & Real-Time Backend',
    socketEngine: 'Socket.io Active',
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

module.exports = { app, server, io };


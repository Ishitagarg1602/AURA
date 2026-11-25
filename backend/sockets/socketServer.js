const { Server } = require('socket.io');
const { registerFriendSessionHandlers } = require('./friendSessionHandler');
const { registerWebRTCSignaling } = require('./webrtcSignaling');
const { registerWhiteboardHandlers } = require('./whiteboardHandler');
const { registerHighlighterHandlers } = require('./highlighterHandler');

let io = null;

/**
 * Initialize Socket.io Server attached to Node.js HTTP Server
 * @param {import('http').Server} httpServer
 * @returns {import('socket.io').Server}
 */
function initSocketServer(httpServer) {
  io = new Server(httpServer, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST']
    },
    maxHttpBufferSize: 1e7 // 10MB limit to handle voice message blobs
  });

  // Socket Authentication Middleware
  io.use((socket, next) => {
    const authData = socket.handshake.auth || {};
    const queryData = socket.handshake.query || {};

    const userId = authData.userId || queryData.userId;
    const username = authData.username || queryData.username;
    const token = authData.token || queryData.token;

    if (userId) {
      socket.userId = userId;
      socket.username = username || `User_${userId.substring(0, 6)}`;
      socket.authToken = token || null;
      console.log(`[Socket.io Auth] Authenticated user on handshake: ${socket.username} (${userId})`);
    }

    next();
  });

  io.on('connection', (socket) => {
    console.log(`[Socket.io] New client connection established: ${socket.id}`);

    // If authenticated via handshake, auto-join user room
    if (socket.userId) {
      socket.join(`user:${socket.userId}`);
    }

    // Register module handlers
    registerFriendSessionHandlers(io, socket);
    registerWebRTCSignaling(io, socket);
    registerWhiteboardHandlers(io, socket);
    registerHighlighterHandlers(io, socket);

    socket.on('disconnect', (reason) => {
      console.log(`[Socket.io] Client disconnected: ${socket.id} (Reason: ${reason})`);
    });
  });

  console.log('⚡ Socket.io Real-Time Server initialized successfully.');
  return io;
}

/**
 * Access initialized Socket.io instance
 * @returns {import('socket.io').Server|null}
 */
function getSocketIO() {
  return io;
}

module.exports = {
  initSocketServer,
  getSocketIO
};

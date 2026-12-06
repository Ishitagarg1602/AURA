const audioStorage = require('../utils/audioStorage');
const chatStorage = require('../utils/chatStorage');
const userStore = require('../models/UserStore');

// Active user presence map: userId -> { socketId, userId, username, connectedAt }
const connectedUsers = new Map();

// Active collaboration sessions map: sessionId -> { sessionId, participants: [userId1, userId2], startedAt }
const activeSessions = new Map();

// Pending session requests: requestId -> { requestId, requesterId, requesterName, targetId, problemContext, timestamp }
const pendingRequests = new Map();

/**
 * Register Friend Collaboration Session Handlers for a connected socket
 * @param {import('socket.io').Server} io
 * @param {import('socket.io').Socket} socket
 */
function registerFriendSessionHandlers(io, socket) {

  /**
   * Register User Connection & Presence
   */
  socket.on('user:connect', (data = {}) => {
    const userId = data.userId || socket.id;
    const username = data.username || `User_${userId.substring(0, 6)}`;
    const email = data.email || '';
    const avatar = data.avatar || '';

    // Sync Google/Vercel authenticated user into Hugging Face userStore so friend search by email or name works
    if (userId && userId !== 'guest_user') {
      try {
        if (!userStore.findById(userId) && (!email || !userStore.findByEmail(email))) {
          const safeEmail = email ? email.toLowerCase() : `${userId}@aura.live`;
          userStore.users.set(userId, {
            userId,
            email: safeEmail,
            username: email ? email.split('@')[0] : username.toLowerCase().replace(/\s+/g, '_'),
            fullName: username,
            avatar: avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(username)}`,
            role: 'Developer',
            isAdmin: false,
            createdAt: new Date().toISOString()
          });
          if (typeof userStore._saveToDisk === 'function') userStore._saveToDisk();
        }
      } catch {}
    }

    // Store user presence
    connectedUsers.set(userId, {
      socketId: socket.id,
      userId,
      username,
      fullName: username,
      email,
      avatar,
      connectedAt: new Date().toISOString()
    });

    // Tag socket with user identity
    socket.userId = userId;
    socket.username = username;

    // Join personal notification room
    socket.join(`user:${userId}`);

    console.log(`[Socket] User connected & registered: ${username} (${userId})`);

    // Broadcast updated online status list to all clients
    broadcastOnlineUsers(io);
  });

  /**
   * Query Online Friends/Users
   */
  socket.on('user:get_online', (callback) => {
    const onlineList = Array.from(connectedUsers.values()).map(u => ({
      userId: u.userId,
      username: u.username,
      fullName: u.fullName || u.username,
      email: u.email || '',
      avatar: u.avatar || ''
    }));
    if (typeof callback === 'function') {
      callback({ success: true, onlineUsers: onlineList });
    } else {
      socket.emit('user:online_list', { onlineUsers: onlineList });
    }
  });

  /**
   * Send Collaboration Session Request (User A -> User B)
   */
  socket.on('session:request', (data = {}, callback) => {
    const requesterId = data.requesterId || socket.userId;
    const { requesterName, targetId, problemContext } = data;

    if (!targetId || !requesterId) {
      const errRes = { success: false, error: 'requesterId and targetId are required.' };
      if (typeof callback === 'function') callback(errRes);
      return;
    }

    const targetUser = connectedUsers.get(targetId);

    const requesterUser = userStore.findById(requesterId);
    const requestId = `req_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const requestPayload = {
      requestId,
      requesterId,
      requesterName: requesterName || (requesterUser && requesterUser.fullName) || socket.username || requesterId,
      requesterAvatar: (requesterUser && requesterUser.avatar) || `https://api.dicebear.com/7.x/lorelei/svg?seed=${encodeURIComponent(requesterName || requesterId)}&backgroundColor=b6e3f4,c0aede`,
      targetId,
      problemContext: problemContext || { title: 'Coding Problem', slug: 'two-sum' },
      timestamp: new Date().toISOString()
    };

    pendingRequests.set(requestId, requestPayload);

    // If target friend is online, notify them in real time
    if (targetUser && targetUser.socketId) {
      io.to(`user:${targetId}`).emit('session:incoming_request', requestPayload);
      console.log(`[Session] Request sent from ${requesterId} to ${targetId} (Req ID: ${requestId})`);
    } else {
      console.log(`[Session] Target user ${targetId} is currently offline.`);
    }

    if (typeof callback === 'function') {
      callback({
        success: true,
        requestId,
        targetOnline: !!(targetUser && targetUser.socketId),
        message: targetUser ? 'Request sent to friend.' : 'Friend is offline.'
      });
    }
  });

  /**
   * Accept / Decline Collaboration Session Request (User B -> User A)
   */
  socket.on('session:response', (data = {}, callback) => {
    const { requestId, accepted } = data;
    const requestPayload = pendingRequests.get(requestId);

    if (!requestPayload) {
      const errRes = { success: false, error: 'Session request not found or expired.' };
      if (typeof callback === 'function') callback(errRes);
      return;
    }

    const { requesterId, targetId, requesterName } = requestPayload;
    pendingRequests.delete(requestId);

    if (accepted) {
      const sessionId = `sess_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const sessionData = {
        sessionId,
        requestId,
        requesterId,
        receiverId: targetId,
        participants: [requesterId, targetId],
        startedAt: new Date().toISOString()
      };

      activeSessions.set(sessionId, sessionData);

      // Add requester and receiver sockets to session socket room
      const requesterSocket = getSocketByUserId(io, requesterId);
      const receiverSocket = getSocketByUserId(io, targetId);

      if (requesterSocket) requesterSocket.join(`session:${sessionId}`);
      if (receiverSocket) receiverSocket.join(`session:${sessionId}`);

      // Emit session started event to both participants
      io.to(`user:${requesterId}`).emit('session:started', sessionData);
      io.to(`user:${targetId}`).emit('session:started', sessionData);
      io.to(`session:${sessionId}`).emit('session:status_update', { status: 'ACTIVE', sessionId });

      console.log(`[Session] Collaboration session STARTED: ${sessionId} between ${requesterId} and ${targetId}`);

      if (typeof callback === 'function') {
        callback({ success: true, sessionId, status: 'ACCEPTED' });
      }
    } else {
      // Notify requester that target friend declined
      io.to(`user:${requesterId}`).emit('session:declined', {
        requestId,
        targetId,
        message: 'Friend declined the collaboration session request.'
      });

      console.log(`[Session] Collaboration session DECLINED by ${targetId}`);

      if (typeof callback === 'function') {
        callback({ success: true, status: 'DECLINED' });
      }
    }
  });
  /**
   * Explicitly Join Session & User Socket Rooms (Crucial for Tunnel Users)
   */
  socket.on('session:join', (data = {}, callback) => {
    const { sessionId, userId } = data;
    const uid = userId || socket.userId;
    if (sessionId) {
      socket.join(`session:${sessionId}`);
      console.log(`[Socket Room] Socket ${socket.id} (${uid}) joined session:${sessionId}`);
    }
    if (uid) {
      socket.join(`user:${uid}`);
    }
    if (typeof callback === 'function') callback({ success: true, sessionId, userId: uid });
  });

  /**
   * Send Real-Time Voice Message in Session
   */
  socket.on('voice:send', (data = {}, callback) => {
    try {
      const { sessionId, senderId, senderName, receiverId, audioData, durationSec, mimeType } = data;

      if (!sessionId || !senderId || !audioData) {
        const errRes = { success: false, error: 'sessionId, senderId, and audioData are required.' };
        if (typeof callback === 'function') callback(errRes);
        return;
      }

      // Save audio recording using audioStorage utility
      const messageRecord = audioStorage.saveVoiceMessage({
        sessionId,
        senderId,
        senderName: senderName || socket.username || 'Friend',
        receiverId: receiverId || '',
        audioData,
        durationSec: durationSec || 0,
        mimeType: mimeType || 'audio/webm'
      });

      // Broadcast voice message notification to room
      io.to(`session:${sessionId}`).emit('voice:received', messageRecord);
      
      // Also send directly to target user room if specified
      if (receiverId) {
        io.to(`user:${receiverId}`).emit('voice:received', messageRecord);
      }

      console.log(`[Voice] Voice message saved & broadcast: ${messageRecord.messageId} in session ${sessionId}`);

      if (typeof callback === 'function') {
        callback({ success: true, message: messageRecord });
      }
    } catch (err) {
      console.error('[Voice] Error handling voice:send event:', err.message);
      if (typeof callback === 'function') {
        callback({ success: false, error: err.message });
      }
    }
  });

  /**
   * Real-Time Text Chat Messaging Event
   */
  socket.on('chat:send', (data = {}, callback) => {
    try {
      const { sessionId, senderId, senderName, receiverId, text } = data;
      if (!sessionId || !text) {
        if (typeof callback === 'function') callback({ success: false, error: 'sessionId and text are required.' });
        return;
      }

      const chatPayload = chatStorage.saveChatMessage({
        sessionId,
        senderId: senderId || socket.userId,
        senderName: senderName || socket.username || 'Friend',
        text
      });

      io.to(`session:${sessionId}`).emit('chat:received', chatPayload);
      if (receiverId) {
        io.to(`user:${receiverId}`).emit('chat:received', chatPayload);
      }
      console.log(`[Chat] Real-time message saved & broadcast from ${chatPayload.senderName} in session ${sessionId}`);

      if (typeof callback === 'function') {
        callback({ success: true, message: chatPayload });
      }
    } catch (err) {
      console.error('[Chat] Error in chat:send:', err);
      if (typeof callback === 'function') callback({ success: false, error: err.message });
    }
  });

  /**
   * Real-Time Chat Typing Indicator Event
   */
  socket.on('chat:typing', (data = {}) => {
    const { sessionId, isTyping } = data;
    if (sessionId) {
      socket.to(`session:${sessionId}`).emit('chat:typing_status', {
        sessionId,
        userId: socket.userId || data.senderId,
        username: socket.username || data.senderName || 'Friend',
        isTyping: !!isTyping
      });
    }
  });

  /**
   * Chat Mark Read Notification Event
   */
  socket.on('chat:mark_read', (data = {}, callback) => {
    const { sessionId } = data;
    if (typeof callback === 'function') callback({ success: true, sessionId });
  });

  /**
   * Cancel Pending Session Request
   */
  socket.on('session:cancel_request', (data = {}, callback) => {
    const { requestId, targetId } = data;
    if (requestId && pendingRequests.has(requestId)) {
      pendingRequests.delete(requestId);
      if (targetId) {
        io.to(`user:${targetId}`).emit('session:request_cancelled', { requestId });
      }
    }
    if (typeof callback === 'function') callback({ success: true, requestId });
  });

  /**
   * End Active Collaboration Session
   */
  socket.on('session:end', (data = {}, callback) => {
    const { sessionId, userId } = data;
    const session = activeSessions.get(sessionId);

    if (session) {
      activeSessions.delete(sessionId);
      io.to(`session:${sessionId}`).emit('session:ended', {
        sessionId,
        endedBy: userId || socket.userId || 'User',
        timestamp: new Date().toISOString()
      });
      console.log(`[Session] Collaboration session ENDED: ${sessionId}`);
    }

    if (typeof callback === 'function') {
      callback({ success: true, sessionId });
    }
  });

  /**
   * Real-Time Code Sync Event (User A -> User B)
   */
  socket.on('code:sync', (data = {}, callback) => {
    const { sessionId, senderId, code, language } = data;
    if (sessionId && code !== undefined) {
      socket.to(`session:${sessionId}`).emit('code:sync_received', {
        sessionId,
        senderId: senderId || socket.userId,
        senderName: socket.username || 'Friend',
        code,
        language,
        timestamp: new Date().toISOString()
      });
    }
    if (typeof callback === 'function') callback({ success: true });
  });

  /**
   * Real-Time Cursor & Active Line Sync Event
   */
  socket.on('cursor:sync', (data = {}) => {
    const { sessionId, senderId, lineNumber, column } = data;
    if (sessionId) {
      socket.to(`session:${sessionId}`).emit('cursor:sync_received', {
        sessionId,
        senderId: senderId || socket.userId,
        senderName: socket.username || 'Friend',
        lineNumber,
        column,
        timestamp: new Date().toISOString()
      });
    }
  });

  /**
   * Real-Time Collaborative Scratchpad / Dry-Run Canvas Sync
   */
  socket.on('scratchpad:draw', (data = {}) => {
    const { sessionId, senderId, actionType, drawingData, variablesData } = data;
    if (sessionId) {
      socket.to(`session:${sessionId}`).emit('scratchpad:draw_received', {
        sessionId,
        senderId: senderId || socket.userId,
        senderName: socket.username || 'Friend',
        actionType,
        drawingData,
        variablesData,
        timestamp: new Date().toISOString()
      });
    }
  });

  /**
   * Joint Socratic AI Hint Broadcast Event
   */
  socket.on('session:ai_hint', (data = {}) => {
    const { sessionId, senderId, hintText } = data;
    if (sessionId && hintText) {
      io.to(`session:${sessionId}`).emit('session:ai_hint_received', {
        sessionId,
        senderId: senderId || socket.userId,
        senderName: socket.username || 'Friend',
        hintText,
        timestamp: new Date().toISOString()
      });
    }
  });

  /**
   * Handle Socket Disconnect
   */
  socket.on('disconnect', () => {
    if (socket.userId) {
      connectedUsers.delete(socket.userId);
      console.log(`[Socket] User disconnected: ${socket.username || socket.userId}`);
      broadcastOnlineUsers(io);
    }
  });
}

/**
 * Helper to broadcast online user list
 */
function broadcastOnlineUsers(io) {
  const onlineList = Array.from(connectedUsers.values()).map(u => ({
    userId: u.userId,
    username: u.username,
    fullName: u.fullName || u.username,
    email: u.email || '',
    avatar: u.avatar || ''
  }));
  io.emit('user:online_list', { onlineUsers: onlineList });
}

/**
 * Helper to retrieve socket instance by userId
 */
function getSocketByUserId(io, userId) {
  const user = connectedUsers.get(userId);
  if (user && user.socketId) {
    return io.sockets.sockets.get(user.socketId);
  }
  return null;
}

module.exports = {
  registerFriendSessionHandlers,
  connectedUsers,
  activeSessions,
  pendingRequests
};

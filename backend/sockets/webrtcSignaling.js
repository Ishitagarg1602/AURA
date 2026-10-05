/**
 * Register WebRTC Peer-to-Peer Screen Sharing & Live Audio Signaling Handlers
 * @param {import('socket.io').Server} io
 * @param {import('socket.io').Socket} socket
 */
function registerWebRTCSignaling(io, socket) {

  /**
   * 1. Initiate Live Call Request (Caller -> Receiver)
   */
  socket.on('webrtc:call_request', (data = {}, callback) => {
    const { sessionId, targetUserId, callerName, callerAvatar } = data;
    const callerId = socket.userId || data.callerId;

    const payload = {
      sessionId,
      callerId,
      callerName: callerName || socket.username || 'Friend',
      callerAvatar: callerAvatar || `https://api.dicebear.com/7.x/lorelei/svg?seed=${encodeURIComponent(callerId)}&backgroundColor=b6e3f4,c0aede`,
      timestamp: new Date().toISOString()
    };

    if (targetUserId) {
      io.to(`user:${targetUserId}`).emit('webrtc:call_incoming', payload);
    } else if (sessionId) {
      socket.to(`session:${sessionId}`).emit('webrtc:call_incoming', payload);
    }

    console.log(`[WebRTC Call] Live call request sent from ${callerId} to ${targetUserId || 'session ' + sessionId}`);

    if (typeof callback === 'function') {
      callback({ success: true, payload });
    }
  });

  /**
   * 2. Respond to Live Call Request (Receiver -> Caller)
   */
  socket.on('webrtc:call_response', (data = {}, callback) => {
    const { sessionId, targetUserId, accepted, responderName } = data;
    const responderId = socket.userId || data.responderId;

    const payload = {
      sessionId,
      responderId,
      responderName: responderName || socket.username || 'Friend',
      accepted: !!accepted,
      timestamp: new Date().toISOString()
    };

    if (targetUserId) {
      io.to(`user:${targetUserId}`).emit('webrtc:call_response_received', payload);
    } else if (sessionId) {
      socket.to(`session:${sessionId}`).emit('webrtc:call_response_received', payload);
    }

    console.log(`[WebRTC Call] Call response (Accepted: ${accepted}) from ${responderId} to ${targetUserId || 'session'}`);

    if (typeof callback === 'function') {
      callback({ success: true });
    }
  });

  /**
   * 3. Send WebRTC SDP Offer (Screen Sharer or Audio Caller -> Remote Peer)
   */
  socket.on('webrtc:offer', (data = {}, callback) => {
    const { sessionId, targetUserId, sdp } = data;
    const senderId = socket.userId || data.senderId;

    if (!sessionId || !sdp) {
      if (typeof callback === 'function') {
        callback({ success: false, error: 'sessionId and sdp payload are required.' });
      }
      return;
    }

    const payload = {
      sessionId,
      senderId,
      sdp,
      timestamp: new Date().toISOString()
    };

    if (targetUserId) {
      io.to(`user:${targetUserId}`).emit('webrtc:offer_received', payload);
    } else if (sessionId) {
      socket.to(`session:${sessionId}`).emit('webrtc:offer_received', payload);
    }

    console.log(`[WebRTC] Offer relayed from ${senderId} in session ${sessionId}`);

    if (typeof callback === 'function') {
      callback({ success: true });
    }
  });

  /**
   * 4. Send WebRTC SDP Answer (Remote Peer -> Screen Sharer or Audio Caller)
   */
  socket.on('webrtc:answer', (data = {}, callback) => {
    const { sessionId, targetUserId, sdp } = data;
    const senderId = socket.userId || data.senderId;

    if (!sessionId || !sdp) {
      if (typeof callback === 'function') {
        callback({ success: false, error: 'sessionId and sdp payload are required.' });
      }
      return;
    }

    const payload = {
      sessionId,
      senderId,
      sdp,
      timestamp: new Date().toISOString()
    };

    if (targetUserId) {
      io.to(`user:${targetUserId}`).emit('webrtc:answer_received', payload);
    } else if (sessionId) {
      socket.to(`session:${sessionId}`).emit('webrtc:answer_received', payload);
    }

    console.log(`[WebRTC] Answer relayed from ${senderId} in session ${sessionId}`);

    if (typeof callback === 'function') {
      callback({ success: true });
    }
  });

  /**
   * 5. Relay WebRTC ICE Candidates (Peer <-> Peer)
   */
  socket.on('webrtc:ice_candidate', (data = {}, callback) => {
    const { sessionId, targetUserId, candidate } = data;
    const senderId = socket.userId || data.senderId;

    if (!sessionId || !candidate) {
      if (typeof callback === 'function') {
        callback({ success: false, error: 'sessionId and candidate payload are required.' });
      }
      return;
    }

    const payload = {
      sessionId,
      senderId,
      candidate,
      timestamp: new Date().toISOString()
    };

    if (targetUserId) {
      io.to(`user:${targetUserId}`).emit('webrtc:ice_candidate_received', payload);
    } else if (sessionId) {
      socket.to(`session:${sessionId}`).emit('webrtc:ice_candidate_received', payload);
    }

    if (typeof callback === 'function') {
      callback({ success: true });
    }
  });

  /**
   * 6. Notify Screen Sharing Started
   */
  socket.on('webrtc:screenshare_started', (data = {}, callback) => {
    const { sessionId, targetUserId, senderName } = data;
    const senderId = socket.userId || data.senderId;

    const payload = {
      sessionId,
      senderId,
      senderName: senderName || socket.username || 'Friend',
      timestamp: new Date().toISOString()
    };

    if (targetUserId) {
      io.to(`user:${targetUserId}`).emit('webrtc:screenshare_started_received', payload);
    } else if (sessionId) {
      socket.to(`session:${sessionId}`).emit('webrtc:screenshare_started_received', payload);
    }

    console.log(`[WebRTC] Screen sharing started by ${senderId} in session ${sessionId}`);

    if (typeof callback === 'function') {
      callback({ success: true });
    }
  });

  /**
   * 7. Notify Screen Sharing or Live Call Stopped
   */
  socket.on('webrtc:stop_share', (data = {}, callback) => {
    const { sessionId, targetUserId, mode } = data;
    const senderId = socket.userId || data.senderId;

    const payload = {
      sessionId,
      senderId,
      mode: mode || 'all',
      timestamp: new Date().toISOString()
    };

    if (targetUserId) {
      io.to(`user:${targetUserId}`).emit('webrtc:screen_share_stopped', payload);
    } else if (sessionId) {
      socket.to(`session:${sessionId}`).emit('webrtc:screen_share_stopped', payload);
    }
    console.log(`[WebRTC] Media streaming stopped by ${senderId} in session ${sessionId}`);

    if (typeof callback === 'function') {
      callback({ success: true });
    }
  });

  /**
   * 8. Relay Screen Share Canvas Frame (Fail-Safe Broadcast Engine)
   */
  socket.on('screenshare:frame', (data = {}) => {
    const { sessionId, senderId, senderName, frameData } = data;
    if (sessionId && frameData) {
      socket.to(`session:${sessionId}`).emit('screenshare:frame_received', {
        sessionId,
        senderId: senderId || socket.userId,
        senderName: senderName || socket.username || 'Friend',
        frameData,
        timestamp: new Date().toISOString()
      });
    }
  });
}

module.exports = {
  registerWebRTCSignaling
};


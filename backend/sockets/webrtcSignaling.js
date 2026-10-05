/**
 * Register WebRTC Peer-to-Peer Screen Sharing Signaling Handlers
 * @param {import('socket.io').Server} io
 * @param {import('socket.io').Socket} socket
 */
function registerWebRTCSignaling(io, socket) {

  /**
   * Send WebRTC SDP Offer (Screen Sharer -> Remote Peer)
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
    } else {
      socket.to(`session:${sessionId}`).emit('webrtc:offer_received', payload);
    }

    console.log(`[WebRTC] Offer relayed from ${senderId} in session ${sessionId}`);

    if (typeof callback === 'function') {
      callback({ success: true });
    }
  });

  /**
   * Send WebRTC SDP Answer (Remote Peer -> Screen Sharer)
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
    } else {
      socket.to(`session:${sessionId}`).emit('webrtc:answer_received', payload);
    }

    console.log(`[WebRTC] Answer relayed from ${senderId} in session ${sessionId}`);

    if (typeof callback === 'function') {
      callback({ success: true });
    }
  });

  /**
   * Relay WebRTC ICE Candidates (Peer <-> Peer)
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
    } else {
      socket.to(`session:${sessionId}`).emit('webrtc:ice_candidate_received', payload);
    }

    if (typeof callback === 'function') {
      callback({ success: true });
    }
  });

  /**
   * Notify Screen Sharing Stopped
   */
  socket.on('webrtc:stop_share', (data = {}, callback) => {
    const { sessionId } = data;
    const senderId = socket.userId || data.senderId;

    const payload = {
      sessionId,
      senderId,
      timestamp: new Date().toISOString()
    };

    io.to(`session:${sessionId}`).emit('webrtc:screen_share_stopped', payload);
    console.log(`[WebRTC] Screen share stopped by ${senderId} in session ${sessionId}`);

    if (typeof callback === 'function') {
      callback({ success: true });
    }
  });
}

module.exports = {
  registerWebRTCSignaling
};

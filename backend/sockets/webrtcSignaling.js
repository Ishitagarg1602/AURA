/**
 * WebRTC Peer-to-Peer Screen Sharing & Live Audio Calling Signaling Server (Person 3)
 * Handles SDP Offer/Answer negotiation, ICE candidate exchange, busy guards, and disconnect cleanup.
 */

// Active call registry: sessionId -> { callerId, responderId, startedAt, streamType }
const activeCalls = new Map();

// Active screen share registry: sessionId -> { sharerId, sharerName, startedAt }
const activeScreenShares = new Map();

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
    const { sessionId, targetUserId, callerName, callerAvatar, callType = 'audio' } = data;
    const callerId = socket.userId || data.callerId || socket.id;

    if (!sessionId && !targetUserId) {
      if (typeof callback === 'function') {
        callback({ success: false, error: 'sessionId or targetUserId is required.' });
      }
      return;
    }

    // Check if session or target user is already in an active call
    if (sessionId && activeCalls.has(sessionId)) {
      const activeCall = activeCalls.get(sessionId);
      if (activeCall.callerId !== callerId && activeCall.responderId !== callerId) {
        socket.emit('webrtc:call_busy', {
          sessionId,
          message: 'Friend is currently busy on another call.'
        });
        if (typeof callback === 'function') callback({ success: false, busy: true });
        return;
      }
    }

    const payload = {
      sessionId,
      callerId,
      callerName: callerName || socket.username || 'Friend',
      callerAvatar: callerAvatar || `https://api.dicebear.com/7.x/lorelei/svg?seed=${encodeURIComponent(callerId)}&backgroundColor=b6e3f4,c0aede`,
      callType,
      timestamp: new Date().toISOString()
    };

    if (targetUserId) {
      io.to(`user:${targetUserId}`).emit('webrtc:call_incoming', payload);
    } else if (sessionId) {
      socket.to(`session:${sessionId}`).emit('webrtc:call_incoming', payload);
    }

    console.log(`[WebRTC Call] Live call request sent from ${callerId} (${payload.callerName}) to ${targetUserId || 'session ' + sessionId}`);

    if (typeof callback === 'function') {
      callback({ success: true, payload });
    }
  });

  /**
   * 2. Respond to Live Call Request (Receiver -> Caller)
   */
  socket.on('webrtc:call_response', (data = {}, callback) => {
    const { sessionId, targetUserId, accepted, responderName } = data;
    const responderId = socket.userId || data.responderId || socket.id;

    const payload = {
      sessionId,
      responderId,
      responderName: responderName || socket.username || 'Friend',
      accepted: !!accepted,
      timestamp: new Date().toISOString()
    };

    if (accepted && sessionId) {
      activeCalls.set(sessionId, {
        sessionId,
        callerId: targetUserId,
        responderId,
        startedAt: new Date().toISOString()
      });
    }

    if (targetUserId) {
      io.to(`user:${targetUserId}`).emit('webrtc:call_response_received', payload);
    } else if (sessionId) {
      socket.to(`session:${sessionId}`).emit('webrtc:call_response_received', payload);
    }

    console.log(`[WebRTC Call] Call response (Accepted: ${accepted}) from ${responderId} to ${targetUserId || 'session ' + sessionId}`);

    if (typeof callback === 'function') {
      callback({ success: true });
    }
  });

  /**
   * 3. Send WebRTC SDP Offer (Screen Sharer or Audio Caller -> Remote Peer)
   */
  socket.on('webrtc:offer', (data = {}, callback) => {
    const { sessionId, targetUserId, sdp, streamType = 'audio' } = data;
    const senderId = socket.userId || data.senderId || socket.id;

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
      streamType, // 'audio' | 'screen'
      timestamp: new Date().toISOString()
    };

    if (targetUserId) {
      io.to(`user:${targetUserId}`).emit('webrtc:offer_received', payload);
    } else if (sessionId) {
      socket.to(`session:${sessionId}`).emit('webrtc:offer_received', payload);
    }

    console.log(`[WebRTC] SDP Offer (${streamType}) relayed from ${senderId} in session ${sessionId}`);

    if (typeof callback === 'function') {
      callback({ success: true });
    }
  });

  /**
   * 4. Send WebRTC SDP Answer (Remote Peer -> Screen Sharer or Audio Caller)
   */
  socket.on('webrtc:answer', (data = {}, callback) => {
    const { sessionId, targetUserId, sdp, streamType = 'audio' } = data;
    const senderId = socket.userId || data.senderId || socket.id;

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
      streamType,
      timestamp: new Date().toISOString()
    };

    if (targetUserId) {
      io.to(`user:${targetUserId}`).emit('webrtc:answer_received', payload);
    } else if (sessionId) {
      socket.to(`session:${sessionId}`).emit('webrtc:answer_received', payload);
    }

    console.log(`[WebRTC] SDP Answer (${streamType}) relayed from ${senderId} in session ${sessionId}`);

    if (typeof callback === 'function') {
      callback({ success: true });
    }
  });

  /**
   * 5. Relay WebRTC ICE Candidates (Peer <-> Peer)
   */
  socket.on('webrtc:ice_candidate', (data = {}, callback) => {
    const { sessionId, targetUserId, candidate, streamType = 'audio' } = data;
    const senderId = socket.userId || data.senderId || socket.id;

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
      streamType,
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
    const senderId = socket.userId || data.senderId || socket.id;

    const payload = {
      sessionId,
      senderId,
      senderName: senderName || socket.username || 'Friend',
      timestamp: new Date().toISOString()
    };

    if (sessionId) {
      activeScreenShares.set(sessionId, {
        sessionId,
        sharerId: senderId,
        sharerName: payload.senderName,
        startedAt: payload.timestamp
      });
    }

    if (targetUserId) {
      io.to(`user:${targetUserId}`).emit('webrtc:screenshare_started_received', payload);
    } else if (sessionId) {
      socket.to(`session:${sessionId}`).emit('webrtc:screenshare_started_received', payload);
    }

    console.log(`[WebRTC] Screen sharing started by ${senderId} (${payload.senderName}) in session ${sessionId}`);

    if (typeof callback === 'function') {
      callback({ success: true });
    }
  });

  /**
   * 7. Stop Screen Sharing or End Live Voice Call
   */
  socket.on('webrtc:stop_share', (data = {}, callback) => {
    const { sessionId, targetUserId, mode = 'all' } = data;
    const senderId = socket.userId || data.senderId || socket.id;

    if (sessionId) {
      if (mode === 'call' || mode === 'all') {
        activeCalls.delete(sessionId);
      }
      if (mode === 'screen' || mode === 'all') {
        activeScreenShares.delete(sessionId);
      }
    }

    const payload = {
      sessionId,
      senderId,
      mode, // 'screen' | 'call' | 'all'
      timestamp: new Date().toISOString()
    };

    if (targetUserId) {
      io.to(`user:${targetUserId}`).emit('webrtc:screen_share_stopped', payload);
    } else if (sessionId) {
      socket.to(`session:${sessionId}`).emit('webrtc:screen_share_stopped', payload);
    }

    console.log(`[WebRTC] Media stopped (mode: ${mode}) by ${senderId} in session ${sessionId}`);

    if (typeof callback === 'function') {
      callback({ success: true });
    }
  });

  /**
   * 8. Explicit Call Hangup / End Call
   */
  socket.on('webrtc:call_hangup', (data = {}, callback) => {
    const { sessionId, targetUserId } = data;
    const senderId = socket.userId || data.senderId || socket.id;

    if (sessionId) {
      activeCalls.delete(sessionId);
    }

    const payload = {
      sessionId,
      senderId,
      mode: 'call',
      reason: data.reason || 'user_hangup',
      timestamp: new Date().toISOString()
    };

    if (targetUserId) {
      io.to(`user:${targetUserId}`).emit('webrtc:screen_share_stopped', payload);
    } else if (sessionId) {
      socket.to(`session:${sessionId}`).emit('webrtc:screen_share_stopped', payload);
    }

    console.log(`[WebRTC] Call hung up by ${senderId} in session ${sessionId}`);

    if (typeof callback === 'function') {
      callback({ success: true });
    }
  });

  /**
   * 9. Screen Share Canvas Frame Fallback (High-Speed Fail-Safe)
   */
  socket.on('screenshare:frame', (data = {}) => {
    const { sessionId, senderId, senderName, frameData } = data;
    if (sessionId && frameData) {
      socket.to(`session:${sessionId}`).emit('screenshare:frame_received', {
        sessionId,
        senderId: senderId || socket.userId || socket.id,
        senderName: senderName || socket.username || 'Friend',
        frameData,
        timestamp: new Date().toISOString()
      });
    }
  });

  /**
   * 9b. Live Voice Audio Relay Fallback (Cross-Network NAT Traversal Fail-Safe)
   */
  socket.on('webrtc:audio_pcm', (data = {}) => {
    const { sessionId, targetUserId, pcm16, sampleRate = 16000 } = data;
    if (!sessionId || !pcm16) return;
    const payload = {
      sessionId,
      senderId: socket.userId || data.senderId || socket.id,
      sampleRate,
      pcm16
    };
    if (sessionId) {
      socket.to(`session:${sessionId}`).emit('webrtc:audio_pcm_received', payload);
    } else if (targetUserId) {
      io.to(`user:${targetUserId}`).emit('webrtc:audio_pcm_received', payload);
    }
  });

  /**
   * 10. Query Active Media Session Status (Screen Share / Call)
   */
  socket.on('webrtc:get_media_status', (data = {}, callback) => {
    const { sessionId } = data;
    if (!sessionId) {
      if (typeof callback === 'function') callback({ success: false, error: 'sessionId is required.' });
      return;
    }

    const isCallActive = activeCalls.has(sessionId);
    const isScreenSharing = activeScreenShares.has(sessionId);

    const statusPayload = {
      success: true,
      sessionId,
      isCallActive,
      callInfo: isCallActive ? activeCalls.get(sessionId) : null,
      isScreenSharing,
      screenInfo: isScreenSharing ? activeScreenShares.get(sessionId) : null
    };

    if (typeof callback === 'function') {
      callback(statusPayload);
    } else {
      socket.emit('webrtc:media_status_response', statusPayload);
    }
  });

  /**
   * 11. Disconnect Cleanup: Auto-stop media if participant drops
   */
  socket.on('disconnect', () => {
    const uid = socket.userId;
    if (!uid) return;

    for (const [sessionId, call] of activeCalls.entries()) {
      if (call.callerId === uid || call.responderId === uid) {
        activeCalls.delete(sessionId);
        io.to(`session:${sessionId}`).emit('webrtc:screen_share_stopped', {
          sessionId,
          senderId: uid,
          mode: 'call',
          reason: 'peer_disconnected',
          timestamp: new Date().toISOString()
        });
        console.log(`[WebRTC Cleanup] Call terminated in ${sessionId} due to disconnect of ${uid}`);
      }
    }

    for (const [sessionId, share] of activeScreenShares.entries()) {
      if (share.sharerId === uid) {
        activeScreenShares.delete(sessionId);
        io.to(`session:${sessionId}`).emit('webrtc:screen_share_stopped', {
          sessionId,
          senderId: uid,
          mode: 'screen',
          reason: 'sharer_disconnected',
          timestamp: new Date().toISOString()
        });
        console.log(`[WebRTC Cleanup] Screen share terminated in ${sessionId} due to disconnect of ${uid}`);
      }
    }
  });
}

module.exports = {
  registerWebRTCSignaling,
  activeCalls,
  activeScreenShares
};

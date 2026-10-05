import { useState, useRef, useCallback, useEffect } from 'react';

// Standard public STUN configuration for WebRTC NAT traversal
const RTC_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' }
  ]
};

/**
 * Custom React Hook for WebRTC Peer-to-Peer Screen Sharing
 * @param {Object} options
 * @param {Object} options.socket - Active socket instance from useSocket
 * @param {string} options.sessionId - Current active collaboration session ID
 * @param {string} options.userId - User ID of current participant
 */
export function useWebRTC({ socket, sessionId, userId } = {}) {
  const [isSharing, setIsSharing] = useState(false);
  const [isReceiving, setIsReceiving] = useState(false);
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [error, setError] = useState(null);

  const peerConnectionRef = useRef(null);

  /**
   * Helper to initialize RTCPeerConnection
   */
  const createPeerConnection = useCallback((targetUserId) => {
    if (peerConnectionRef.current) {
      peerConnectionRef.current.close();
    }

    const pc = new RTCPeerConnection(RTC_CONFIG);
    peerConnectionRef.current = pc;

    // Handle ICE Candidates generated locally -> send over socket to remote peer
    pc.onicecandidate = (event) => {
      if (event.candidate && socket && sessionId) {
        socket.emit('webrtc:ice_candidate', {
          sessionId,
          targetUserId,
          senderId: userId,
          candidate: event.candidate
        });
      }
    };

    // Handle incoming remote media stream tracks
    pc.ontrack = (event) => {
      console.log('[WebRTC] Received remote stream track:', event.track.kind);
      if (event.streams && event.streams[0]) {
        setRemoteStream(event.streams[0]);
        setIsReceiving(true);
      }
    };

    pc.oniceconnectionstatechange = () => {
      console.log('[WebRTC] ICE Connection State:', pc.iceConnectionState);
      if (pc.iceConnectionState === 'disconnected' || pc.iceConnectionState === 'failed') {
        setIsReceiving(false);
        setRemoteStream(null);
      }
    };

    return pc;
  }, [socket, sessionId, userId]);

  /**
   * Start Screen Sharing using browser getDisplayMedia() API
   */
  const startScreenShare = useCallback(async (targetUserId) => {
    try {
      setError(null);
      if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
        throw new Error('Screen sharing is not supported in this browser.');
      }

      // Capture display media stream
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { cursor: 'always' },
        audio: false
      });

      setLocalStream(stream);
      setIsSharing(true);

      const pc = createPeerConnection(targetUserId);

      // Add display tracks to RTCPeerConnection
      stream.getTracks().forEach((track) => {
        pc.addTrack(track, stream);
        
        // Listen for track ending (e.g. user clicks native browser "Stop sharing" bar)
        track.onended = () => {
          stopScreenShare(targetUserId);
        };
      });

      // Create SDP Offer
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      // Send SDP Offer via Socket signaling
      if (socket && sessionId) {
        socket.emit('webrtc:offer', {
          sessionId,
          targetUserId,
          senderId: userId,
          sdp: offer
        });
      }

      console.log('[WebRTC] Started screen sharing and sent SDP offer');
    } catch (err) {
      console.error('[WebRTC] Error starting screen share:', err);
      setError(err.message || 'Failed to access display for screen sharing.');
      setIsSharing(false);
    }
  }, [createPeerConnection, socket, sessionId, userId]);

  /**
   * Stop Screen Sharing and release media tracks
   */
  const stopScreenShare = useCallback((targetUserId) => {
    if (localStream) {
      localStream.getTracks().forEach((track) => track.stop());
      setLocalStream(null);
    }

    if (peerConnectionRef.current) {
      peerConnectionRef.current.close();
      peerConnectionRef.current = null;
    }

    setIsSharing(false);

    if (socket && sessionId) {
      socket.emit('webrtc:stop_share', { sessionId, targetUserId, senderId: userId });
    }

    console.log('[WebRTC] Screen sharing stopped and peer connection closed');
  }, [localStream, socket, sessionId, userId]);

  /**
   * Listen for incoming WebRTC signaling socket events
   */
  useEffect(() => {
    if (!socket || !sessionId) return;

    // Handle SDP Offer from Remote Peer (Screen Sharer)
    const handleOfferReceived = async (data) => {
      try {
        console.log('[WebRTC] Handling SDP offer from:', data.senderId);
        const pc = createPeerConnection(data.senderId);
        await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));

        // Create SDP Answer
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);

        // Send SDP Answer back to Screen Sharer
        socket.emit('webrtc:answer', {
          sessionId,
          targetUserId: data.senderId,
          senderId: userId,
          sdp: answer
        });
      } catch (err) {
        console.error('[WebRTC] Error handling offer:', err);
      }
    };

    // Handle SDP Answer from Remote Peer
    const handleAnswerReceived = async (data) => {
      try {
        console.log('[WebRTC] Handling SDP answer from:', data.senderId);
        if (peerConnectionRef.current) {
          await peerConnectionRef.current.setRemoteDescription(new RTCSessionDescription(data.sdp));
        }
      } catch (err) {
        console.error('[WebRTC] Error handling answer:', err);
      }
    };

    // Handle ICE Candidate from Remote Peer
    const handleIceCandidateReceived = async (data) => {
      try {
        if (peerConnectionRef.current && data.candidate) {
          await peerConnectionRef.current.addIceCandidate(new RTCIceCandidate(data.candidate));
        }
      } catch (err) {
        console.error('[WebRTC] Error adding ICE candidate:', err);
      }
    };

    // Handle Screen Sharing Stopped by Remote Peer
    const handleScreenShareStopped = () => {
      console.log('[WebRTC] Remote peer stopped screen sharing');
      setIsReceiving(false);
      setRemoteStream(null);
    };

    socket.on('webrtc:offer_received', handleOfferReceived);
    socket.on('webrtc:answer_received', handleAnswerReceived);
    socket.on('webrtc:ice_candidate_received', handleIceCandidateReceived);
    socket.on('webrtc:screen_share_stopped', handleScreenShareStopped);

    return () => {
      socket.off('webrtc:offer_received', handleOfferReceived);
      socket.off('webrtc:answer_received', handleAnswerReceived);
      socket.off('webrtc:ice_candidate_received', handleIceCandidateReceived);
      socket.off('webrtc:screen_share_stopped', handleScreenShareStopped);
    };
  }, [socket, sessionId, userId, createPeerConnection]);

  return {
    isSharing,
    isReceiving,
    localStream,
    remoteStream,
    error,
    startScreenShare,
    stopScreenShare
  };
}

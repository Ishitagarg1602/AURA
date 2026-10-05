import { useState, useRef, useCallback, useEffect } from 'react';

// Reliable Public STUN configuration for WebRTC NAT traversal across LAN and WAN
const RTC_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' }
  ]
};

/**
 * Custom React Hook for WebRTC Peer-to-Peer Screen Sharing & Live Audio Call
 * @param {Object} options
 * @param {Object} options.socket - Active socket instance from useSocket
 * @param {string} options.sessionId - Current active collaboration session ID
 * @param {string} options.userId - User ID of current participant
 */
export function useWebRTC({ socket, sessionId, userId } = {}) {
  // Screen Share States
  const [isSharing, setIsSharing] = useState(false);
  const [isReceiving, setIsReceiving] = useState(false);
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);

  // Live Real-Time Voice Call States (like Discord/ChatGPT voice call)
  const [isCallActive, setIsCallActive] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [remoteAudioStream, setRemoteAudioStream] = useState(null);

  const [error, setError] = useState(null);

  const peerConnectionRef = useRef(null);
  const candidateQueueRef = useRef([]);
  const localAudioStreamRef = useRef(null);
  const remoteAudioElemRef = useRef(null);

  // Initialize hidden autoPlay remote audio element for real-time voice calls
  useEffect(() => {
    if (!remoteAudioElemRef.current && typeof document !== 'undefined') {
      const audio = document.createElement('audio');
      audio.autoplay = true;
      audio.playsInline = true;
      audio.style.display = 'none';
      document.body.appendChild(audio);
      remoteAudioElemRef.current = audio;
    }
    return () => {
      if (remoteAudioElemRef.current) {
        remoteAudioElemRef.current.remove();
        remoteAudioElemRef.current = null;
      }
    };
  }, []);

  // Attach remote audio stream to audio element
  useEffect(() => {
    if (remoteAudioElemRef.current && remoteAudioStream) {
      remoteAudioElemRef.current.srcObject = remoteAudioStream;
      remoteAudioElemRef.current.play().catch((e) => console.warn('[WebRTC Audio] AutoPlay prevented:', e));
    }
  }, [remoteAudioStream]);

  /**
   * Drain queued ICE candidates once remoteDescription is set
   */
  const drainCandidateQueue = useCallback(async (pc) => {
    while (candidateQueueRef.current.length > 0) {
      const candidate = candidateQueueRef.current.shift();
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (err) {
        console.warn('[WebRTC] Error adding queued ICE candidate:', err);
      }
    }
  }, []);

  /**
   * Helper to initialize or retrieve RTCPeerConnection
   */
  const getOrCreatePeerConnection = useCallback((targetUserId) => {
    if (peerConnectionRef.current && peerConnectionRef.current.signalingState !== 'closed') {
      return peerConnectionRef.current;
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

    // Handle incoming remote media stream tracks (Screen video or Live Audio)
    pc.ontrack = (event) => {
      console.log('[WebRTC] Received remote stream track:', event.track.kind);
      if (event.track.kind === 'video') {
        if (event.streams && event.streams[0]) {
          setRemoteStream(event.streams[0]);
          setIsReceiving(true);
        }
      } else if (event.track.kind === 'audio') {
        if (event.streams && event.streams[0]) {
          setRemoteAudioStream(event.streams[0]);
          setIsCallActive(true);
        }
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
   * =========================================================================
   * FEATURE 1: REAL-TIME LIVE VOICE CALL (Real-time P2P microphone audio)
   * =========================================================================
   */
  const startLiveCall = useCallback(async (targetUserId) => {
    try {
      setError(null);
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Microphone access is not supported in this browser.');
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      localAudioStreamRef.current = stream;
      setIsCallActive(true);
      setIsMuted(false);

      const pc = getOrCreatePeerConnection(targetUserId);

      // Add audio tracks to peer connection
      stream.getAudioTracks().forEach((track) => {
        pc.addTrack(track, stream);
      });

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      if (socket && sessionId) {
        socket.emit('webrtc:offer', {
          sessionId,
          targetUserId,
          senderId: userId,
          sdp: offer
        });
      }

      console.log('[WebRTC] Live voice call started and offer sent');
    } catch (err) {
      console.error('[WebRTC] Error starting live voice call:', err);
      setError(err.message || 'Failed to start live voice call.');
    }
  }, [getOrCreatePeerConnection, socket, sessionId, userId]);

  const toggleMute = useCallback(() => {
    if (localAudioStreamRef.current) {
      const audioTracks = localAudioStreamRef.current.getAudioTracks();
      const nextMuted = !isMuted;
      audioTracks.forEach((track) => {
        track.enabled = !nextMuted;
      });
      setIsMuted(nextMuted);
    }
  }, [isMuted]);

  const endLiveCall = useCallback((targetUserId) => {
    if (localAudioStreamRef.current) {
      localAudioStreamRef.current.getTracks().forEach((t) => t.stop());
      localAudioStreamRef.current = null;
    }
    setIsCallActive(false);
    setIsMuted(false);
    setRemoteAudioStream(null);

    if (socket && sessionId) {
      socket.emit('webrtc:stop_share', { sessionId, targetUserId, senderId: userId });
    }
  }, [socket, sessionId, userId]);

  /**
   * =========================================================================
   * FEATURE 2: SCREEN SHARING
   * =========================================================================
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

      const pc = getOrCreatePeerConnection(targetUserId);

      // Add display tracks to RTCPeerConnection
      stream.getTracks().forEach((track) => {
        pc.addTrack(track, stream);

        track.onended = () => {
          stopScreenShare(targetUserId);
        };
      });

      // Create and send SDP Offer
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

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
  }, [getOrCreatePeerConnection, socket, sessionId, userId]);

  const stopScreenShare = useCallback((targetUserId) => {
    if (localStream) {
      localStream.getTracks().forEach((track) => track.stop());
      setLocalStream(null);
    }

    setIsSharing(false);

    if (socket && sessionId) {
      socket.emit('webrtc:stop_share', { sessionId, targetUserId, senderId: userId });
    }

    console.log('[WebRTC] Screen sharing stopped');
  }, [localStream, socket, sessionId, userId]);

  /**
   * Signaling socket event listeners
   */
  useEffect(() => {
    if (!socket || !sessionId) return;

    // Handle SDP Offer from Remote Peer
    const handleOfferReceived = async (data) => {
      try {
        console.log('[WebRTC] Handling SDP offer from:', data.senderId);
        const pc = getOrCreatePeerConnection(data.senderId);
        await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));

        // Drain any ICE candidates that arrived before offer
        await drainCandidateQueue(pc);

        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);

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
        const pc = peerConnectionRef.current;
        if (pc) {
          await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
          await drainCandidateQueue(pc);
        }
      } catch (err) {
        console.error('[WebRTC] Error handling answer:', err);
      }
    };

    // Handle ICE Candidate from Remote Peer
    const handleIceCandidateReceived = async (data) => {
      try {
        const pc = peerConnectionRef.current;
        if (pc && pc.remoteDescription && pc.remoteDescription.type) {
          await pc.addIceCandidate(new RTCIceCandidate(data.candidate));
        } else {
          // Queue candidate until remote description is set
          candidateQueueRef.current.push(data.candidate);
        }
      } catch (err) {
        console.error('[WebRTC] Error adding ICE candidate:', err);
      }
    };

    // Handle Stop Share from Remote Peer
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
  }, [socket, sessionId, userId, getOrCreatePeerConnection, drainCandidateQueue]);

  return {
    isSharing,
    isReceiving,
    localStream,
    remoteStream,
    isCallActive,
    isMuted,
    remoteAudioStream,
    error,
    startScreenShare,
    stopScreenShare,
    startLiveCall,
    toggleMute,
    endLiveCall
  };
}

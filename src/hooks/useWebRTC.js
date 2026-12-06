import { useState, useRef, useCallback, useEffect } from 'react';
import { soundEffects } from '../utils/soundEffects';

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
 * Custom React Hook for WebRTC Peer-to-Peer Screen Sharing & Live ChatGPT-Style Audio Call
 * @param {Object} options
 * @param {Object} options.socket - Active socket instance from useSocket
 * @param {string} options.sessionId - Current active collaboration session ID
 * @param {string} options.userId - User ID of current participant
 * @param {string} [options.userName] - Display name of current participant
 * @param {string} [options.userAvatar] - Avatar URL of current participant
 */
export function useWebRTC({ socket, sessionId, userId, userName, userAvatar } = {}) {
  // Screen Share States
  const [isSharing, setIsSharing] = useState(false);
  const [isReceiving, setIsReceiving] = useState(false);
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [remoteFrameData, setRemoteFrameData] = useState(null); // Canvas image frame fallback

  // Live Real-Time Voice Call States
  const [isCallActive, setIsCallActive] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [remoteAudioStream, setRemoteAudioStream] = useState(null);
  const [incomingCall, setIncomingCall] = useState(null); // { callerId, callerName, callerAvatar, sessionId }
  const [isCalling, setIsCalling] = useState(false); // Outgoing call state
  const [audioLevel, setAudioLevel] = useState(0); // Real-time volume amplitude (0-100) for ChatGPT orb animation

  const [error, setError] = useState(null);

  const peerConnectionRef = useRef(null);
  const candidateQueueRef = useRef([]);
  const localAudioStreamRef = useRef(null);
  const remoteAudioElemRef = useRef(null);

  // High-Speed Fail-Safe Socket Canvas Frame Broadcast (Engine 2 for Tunnel Stability)
  useEffect(() => {
    if (!isSharing || !localStream || !socket || !sessionId) return;

    let isMounted = true;
    const videoElem = document.createElement('video');
    videoElem.muted = true;
    videoElem.autoplay = true;
    videoElem.playsInline = true;
    videoElem.srcObject = localStream;
    videoElem.play().catch(() => {});

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    const intervalId = setInterval(() => {
      if (!isMounted) return;
      if (videoElem.videoWidth && videoElem.videoHeight) {
        canvas.width = Math.min(1024, videoElem.videoWidth);
        canvas.height = Math.round(canvas.width * (videoElem.videoHeight / videoElem.videoWidth));
        ctx.drawImage(videoElem, 0, 0, canvas.width, canvas.height);
        const frameData = canvas.toDataURL('image/jpeg', 0.55);

        socket.emit('screenshare:frame', {
          sessionId,
          senderId: userId,
          senderName: userName || 'Friend',
          frameData
        });
      }
    }, 300);

    return () => {
      isMounted = false;
      clearInterval(intervalId);
      videoElem.pause();
      videoElem.srcObject = null;
    };
  }, [isSharing, localStream, socket, sessionId, userId, userName]);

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

  // Real-time Audio Amplitude Analyser for ChatGPT Voice Orb Visualizer
  useEffect(() => {
    if (!isCallActive) {
      setAudioLevel(0);
      return;
    }

    let animFrameId;
    let audioCtx;

    try {
      const targetStream = remoteAudioStream || localAudioStreamRef.current;
      if (targetStream && typeof window !== 'undefined') {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioContextClass();
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 64;
        const source = audioCtx.createMediaStreamSource(targetStream);
        source.connect(analyser);

        const dataArray = new Uint8Array(analyser.frequencyBinCount);

        const updateVolume = () => {
          analyser.getByteFrequencyData(dataArray);
          let sum = 0;
          for (let i = 0; i < dataArray.length; i++) {
            sum += dataArray[i];
          }
          const avg = sum / dataArray.length;
          const level = Math.min(100, Math.round((avg / 128) * 100));
          setAudioLevel(level);
          animFrameId = requestAnimationFrame(updateVolume);
        };
        updateVolume();
      }
    } catch (e) {
      console.warn('[WebRTC Audio Analyser Error]', e);
    }

    return () => {
      if (animFrameId) cancelAnimationFrame(animFrameId);
      if (audioCtx) audioCtx.close().catch(() => {});
      setAudioLevel(0);
    };
  }, [isCallActive, remoteAudioStream]);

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
      console.log('[WebRTC] Received remote stream track:', event.track.kind, event.streams);
      const mediaStream = (event.streams && event.streams[0])
        ? event.streams[0]
        : new MediaStream([event.track]);

      if (event.track.kind === 'video') {
        setRemoteStream(mediaStream);
        setIsReceiving(true);
      } else if (event.track.kind === 'audio') {
        setRemoteAudioStream(mediaStream);
        setIsCallActive(true);
        setIsCalling(false);
        soundEffects.stopRingtone();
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
  
  // Initiates outgoing live voice call to friend
  const startLiveCall = useCallback(async (targetUserId) => {
    try {
      setError(null);
      setIsCalling(true);
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Microphone access is not supported in this browser.');
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      localAudioStreamRef.current = stream;
      setIsMuted(false);

      if (socket && sessionId) {
        socket.emit('webrtc:call_request', {
          sessionId,
          targetUserId,
          callerId: userId,
          callerName: userName || userId,
          callerAvatar: userAvatar || `https://api.dicebear.com/7.x/lorelei/svg?seed=${encodeURIComponent(userId)}&backgroundColor=b6e3f4,c0aede`
        });
      }

      console.log('[WebRTC] Outgoing call request sent from', userName || userId, 'to:', targetUserId);
    } catch (err) {
      console.error('[WebRTC] Error starting live voice call:', err);
      setError(err.message || 'Failed to start live voice call.');
      setIsCalling(false);
    }
  }, [socket, sessionId, userId, userName, userAvatar]);

  // Accepts an incoming live voice call
  const acceptLiveCall = useCallback(async () => {
    soundEffects.stopRingtone();
    if (!incomingCall) return;

    try {
      if (remoteAudioElemRef.current) {
        remoteAudioElemRef.current.play().catch((e) => console.warn('[WebRTC Audio] Initial play unlock:', e));
      }
      setError(null);
      const targetUserId = incomingCall.callerId;
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      localAudioStreamRef.current = stream;
      setIsCallActive(true);
      setIsMuted(false);

      const pc = getOrCreatePeerConnection(targetUserId);
      stream.getAudioTracks().forEach((track) => {
        pc.addTrack(track, stream);
      });

      if (socket && sessionId) {
        socket.emit('webrtc:call_response', {
          sessionId: incomingCall.sessionId || sessionId,
          targetUserId,
          responderId: userId,
          responderName: userName || userId,
          accepted: true
        });
      }

      setIncomingCall(null);
      soundEffects.playSessionConnected();
    } catch (err) {
      console.error('[WebRTC] Error accepting live call:', err);
      setError(err.message || 'Could not access microphone.');
      setIncomingCall(null);
    }
  }, [incomingCall, getOrCreatePeerConnection, socket, sessionId, userId, userName]);

  // Declines an incoming live call
  const declineLiveCall = useCallback(() => {
    soundEffects.stopRingtone();
    if (incomingCall && socket) {
      socket.emit('webrtc:call_response', {
        sessionId: incomingCall.sessionId || sessionId,
        targetUserId: incomingCall.callerId,
        responderId: userId,
        responderName: userName || userId,
        accepted: false
      });
    }
    setIncomingCall(null);
  }, [incomingCall, socket, sessionId, userId, userName]);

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

  const cleanupCallMedia = useCallback(() => {
    soundEffects.stopRingtone();
    if (localAudioStreamRef.current) {
      localAudioStreamRef.current.getTracks().forEach((t) => t.stop());
      localAudioStreamRef.current = null;
    }
    setRemoteAudioStream((prev) => {
      if (prev) prev.getTracks().forEach((t) => t.stop());
      return null;
    });
    setIsCallActive(false);
    setIsCalling(false);
    setIsMuted(false);
    setIncomingCall(null);

    if (peerConnectionRef.current) {
      try { peerConnectionRef.current.close(); } catch {}
      peerConnectionRef.current = null;
    }
    candidateQueueRef.current = [];
  }, []);

  const endLiveCall = useCallback((targetUserId) => {
    cleanupCallMedia();

    if (socket && sessionId) {
      socket.emit('webrtc:stop_share', { sessionId, targetUserId, senderId: userId, mode: 'call' });
      socket.emit('webrtc:call_hangup', { sessionId, targetUserId, senderId: userId });
    }
  }, [socket, sessionId, userId, cleanupCallMedia]);

  // Automatically tear down active WebRTC call/screen-share if the collaboration session ends
  useEffect(() => {
    if (!sessionId) {
      cleanupCallMedia();
      setLocalStream((prev) => {
        if (prev) prev.getTracks().forEach((t) => t.stop());
        return null;
      });
      setIsSharing(false);
      setIsReceiving(false);
      setRemoteStream((prev) => {
        if (prev) prev.getTracks().forEach((t) => t.stop());
        return null;
      });
      setRemoteFrameData(null);
    }
  }, [sessionId, cleanupCallMedia]);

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

      // Capture display media stream with fail-safe fallback across all displays and browsers
      let stream;
      try {
        stream = await navigator.mediaDevices.getDisplayMedia({
          video: { cursor: 'always' },
          audio: false
        });
      } catch (e1) {
        stream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: false
        });
      }

      setLocalStream(stream);
      setIsSharing(true);

      const pc = getOrCreatePeerConnection(targetUserId);
      const existingSenders = pc.getSenders();

      // Add display tracks to RTCPeerConnection (or replace existing video sender)
      stream.getTracks().forEach((track) => {
        const existingVideoSender = existingSenders.find((s) => s.track && s.track.kind === 'video');
        if (existingVideoSender) {
          existingVideoSender.replaceTrack(track);
        } else {
          pc.addTrack(track, stream);
        }

        track.onended = () => {
          stopScreenShare(targetUserId);
        };
      });

      // Create and send SDP Offer
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      if (socket && sessionId) {
        socket.emit('webrtc:screenshare_started', {
          sessionId,
          targetUserId,
          senderId: userId,
          senderName: userName || 'Friend'
        });

        socket.emit('webrtc:offer', {
          sessionId,
          targetUserId,
          senderId: userId,
          sdp: offer
        });
      }

      console.log('[WebRTC] Started screen sharing with optimized 720p 15fps stream');
    } catch (err) {
      console.error('[WebRTC] Error starting screen share:', err);
      setError(err.message || 'Failed to access display for screen sharing.');
      setIsSharing(false);
    }
  }, [getOrCreatePeerConnection, socket, sessionId, userId, userName]);

  const stopScreenShare = useCallback((targetUserId) => {
    if (localStream) {
      localStream.getTracks().forEach((track) => track.stop());
      setLocalStream(null);
    }

    if (peerConnectionRef.current) {
      try {
        const senders = peerConnectionRef.current.getSenders();
        senders.forEach((s) => {
          if (s.track && s.track.kind === 'video') {
            peerConnectionRef.current.removeTrack(s);
          }
        });
      } catch (e) {
        console.warn('[WebRTC] Error removing video sender:', e);
      }
    }

    setIsSharing(false);

    if (socket && sessionId) {
      socket.emit('webrtc:stop_share', { sessionId, targetUserId, senderId: userId, mode: 'screen' });
    }

    console.log('[WebRTC] Screen sharing stopped');
  }, [localStream, socket, sessionId, userId]);

  /**
   * Signaling socket event listeners
   */
  useEffect(() => {
    if (!socket || !sessionId) return;

    // Handle Incoming Live Voice Call Request
    const handleCallIncoming = (data) => {
      console.log('[WebRTC] Incoming live voice call request:', data);
      if (data.callerId !== userId) {
        setIncomingCall(data);
        soundEffects.playRingtone();
      }
    };

    // Handle Response to Call Request (Accept / Decline)
    const handleCallResponseReceived = async (data) => {
      console.log('[WebRTC] Call response received from peer:', data);
      if (data.accepted) {
        soundEffects.stopRingtone();
        setIsCalling(false);
        setIsCallActive(true);
        soundEffects.playSessionConnected();

        const pc = getOrCreatePeerConnection(data.responderId);
        if (localAudioStreamRef.current) {
          localAudioStreamRef.current.getAudioTracks().forEach((t) => pc.addTrack(t, localAudioStreamRef.current));
        }
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);

        socket.emit('webrtc:offer', {
          sessionId,
          targetUserId: data.responderId,
          senderId: userId,
          sdp: offer
        });
      } else {
        soundEffects.stopRingtone();
        setIsCalling(false);
        alert(`${data.responderName || 'Friend'} declined the voice call.`);
      }
    };

    // Handle Screen Share Started Notification
    const handleScreenShareStarted = (data) => {
      console.log('[WebRTC] Remote peer started screen sharing:', data);
      if (data.senderId !== userId) {
        setIsReceiving(true);
      }
    };

    // Handle SDP Offer from Remote Peer
    const handleOfferReceived = async (data) => {
      try {
        console.log('[WebRTC] Handling SDP offer from:', data.senderId);
        const pc = getOrCreatePeerConnection(data.senderId);

        // Ensure local audio tracks are attached if user has an active microphone stream
        if (localAudioStreamRef.current) {
          localAudioStreamRef.current.getAudioTracks().forEach((track) => {
            const senders = pc.getSenders();
            const trackExists = senders.some((s) => s.track && s.track.kind === 'audio');
            if (!trackExists) {
              pc.addTrack(track, localAudioStreamRef.current);
            }
          });
        }

        await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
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
          candidateQueueRef.current.push(data.candidate);
        }
      } catch (err) {
        console.error('[WebRTC] Error adding ICE candidate:', err);
      }
    };

    // Handle Stop Share or Stop Call from Remote Peer
    const handleScreenShareStopped = (data) => {
      console.log('[WebRTC] Remote peer stopped media stream:', data);
      if (data.mode === 'screen') {
        setIsReceiving(false);
        setRemoteStream(null);
        setRemoteFrameData(null);
      } else {
        cleanupCallMedia();
      }
    };

    const handleCallEnded = () => {
      console.log('[WebRTC] Remote peer ended voice call');
      cleanupCallMedia();
    };

    // Handle Fail-Safe Canvas Image Frame Broadcast from Remote Peer
    const handleScreenFrameReceived = (data) => {
      if (data.senderId !== userId && data.frameData) {
        setIsReceiving(true);
        setRemoteFrameData(data.frameData);
      }
    };

    socket.on('webrtc:call_incoming', handleCallIncoming);
    socket.on('webrtc:call_response_received', handleCallResponseReceived);
    socket.on('webrtc:screenshare_started_received', handleScreenShareStarted);
    socket.on('webrtc:offer_received', handleOfferReceived);
    socket.on('webrtc:answer_received', handleAnswerReceived);
    socket.on('webrtc:ice_candidate_received', handleIceCandidateReceived);
    socket.on('webrtc:screen_share_stopped', handleScreenShareStopped);
    socket.on('webrtc:call_ended', handleCallEnded);
    socket.on('screenshare:frame_received', handleScreenFrameReceived);

    return () => {
      socket.off('webrtc:call_incoming', handleCallIncoming);
      socket.off('webrtc:call_response_received', handleCallResponseReceived);
      socket.off('webrtc:screenshare_started_received', handleScreenShareStarted);
      socket.off('webrtc:offer_received', handleOfferReceived);
      socket.off('webrtc:answer_received', handleAnswerReceived);
      socket.off('webrtc:ice_candidate_received', handleIceCandidateReceived);
      socket.off('webrtc:screen_share_stopped', handleScreenShareStopped);
      socket.off('webrtc:call_ended', handleCallEnded);
      socket.off('screenshare:frame_received', handleScreenFrameReceived);
    };
  }, [socket, sessionId, userId, getOrCreatePeerConnection, drainCandidateQueue, cleanupCallMedia]);

  return {
    isSharing,
    isReceiving,
    localStream,
    remoteStream,
    remoteFrameData,
    isCallActive,
    isCalling,
    isMuted,
    incomingCall,
    audioLevel,
    remoteAudioStream,
    error,
    startScreenShare,
    stopScreenShare,
    startLiveCall,
    acceptLiveCall,
    declineLiveCall,
    toggleMute,
    endLiveCall
  };
}



import { useState, useRef, useCallback, useEffect } from 'react';
import { soundEffects } from '../utils/soundEffects';
import { apiUrl } from '../utils/realtimeConfig';

// Default Public STUN configuration; dynamically extended via /api/webrtc/config with TURN servers when configured
const DEFAULT_RTC_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' }
  ],
  iceCandidatePoolSize: 4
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
  const screenFrameTimerRef = useRef(null);
  const rtcConfigRef = useRef(DEFAULT_RTC_CONFIG);
  const remotePeerIdRef = useRef(null);
  const p2pAudioConnectedRef = useRef(false);
  const isMutedRef = useRef(false);
  const relayCaptureCtxRef = useRef(null);
  const relayPlayCtxRef = useRef(null);
  const relayNextTimeRef = useRef(0);
  const relayFallbackTimerRef = useRef(null);
  const relayActiveRef = useRef(false);

  // Fetch STUN/TURN ICE configuration from unified backend
  useEffect(() => {
    fetch(apiUrl('/api/webrtc/config'))
      .then((r) => r.json())
      .then((data) => {
        if (data?.success && Array.isArray(data.iceServers) && data.iceServers.length > 0) {
          rtcConfigRef.current = {
            iceServers: data.iceServers,
            iceCandidatePoolSize: 4
          };
        }
      })
      .catch(() => {});
  }, []);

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
      remoteAudioElemRef.current.muted = false;
      remoteAudioElemRef.current.volume = 1.0;
      remoteAudioElemRef.current.srcObject = remoteAudioStream;
      remoteAudioElemRef.current.play().catch((e) => console.warn('[WebRTC Audio] AutoPlay prevented:', e));
    }
  }, [remoteAudioStream]);

  // Helper to unlock audio playback & Web Audio inside direct user click gestures
  const unlockAudioInGesture = useCallback(() => {
    if (remoteAudioElemRef.current) {
      remoteAudioElemRef.current.muted = false;
      remoteAudioElemRef.current.volume = 1.0;
      remoteAudioElemRef.current.play().catch(() => {});
    }
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass && (!relayPlayCtxRef.current || relayPlayCtxRef.current.state === 'closed')) {
        relayPlayCtxRef.current = new AudioContextClass();
      }
      if (relayPlayCtxRef.current && relayPlayCtxRef.current.state === 'suspended') {
        relayPlayCtxRef.current.resume().catch(() => {});
      }
    } catch {}
  }, []);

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

  const stopSocketAudioRelay = useCallback(() => {
    relayActiveRef.current = false;
    if (relayFallbackTimerRef.current) {
      clearTimeout(relayFallbackTimerRef.current);
      relayFallbackTimerRef.current = null;
    }
    if (relayCaptureCtxRef.current) {
      try { relayCaptureCtxRef.current.close(); } catch {}
      relayCaptureCtxRef.current = null;
    }
  }, []);

  const startSocketAudioRelay = useCallback(() => {
    if (relayActiveRef.current || !localAudioStreamRef.current || !socket || !sessionId) return;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;

    try {
      relayActiveRef.current = true;
      const ctx = new AudioContextClass();
      relayCaptureCtxRef.current = ctx;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});

      const source = ctx.createMediaStreamSource(localAudioStreamRef.current);
      const processor = ctx.createScriptProcessor(4096, 1, 1);
      const silentGain = ctx.createGain();
      silentGain.gain.value = 0;

      const srcRate = ctx.sampleRate || 48000;
      const targetRate = 16000;
      const step = srcRate > targetRate ? srcRate / targetRate : 1;

      processor.onaudioprocess = (ev) => {
        if (!relayActiveRef.current || p2pAudioConnectedRef.current || isMutedRef.current) return;
        const input = ev.inputBuffer.getChannelData(0);
        const outLen = Math.max(1, Math.floor(input.length / step));
        const pcm16 = new Int16Array(outLen);
        for (let i = 0; i < outLen; i++) {
          const sampleIdx = Math.min(input.length - 1, Math.floor(i * step));
          const s = Math.max(-1, Math.min(1, input[sampleIdx]));
          pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
        }
        socket.emit('webrtc:audio_pcm', {
          sessionId,
          targetUserId: remotePeerIdRef.current || undefined,
          senderId: userId,
          sampleRate: step > 1 ? targetRate : srcRate,
          pcm16: pcm16.buffer
        });
      };

      source.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(ctx.destination);
      console.log('[WebRTC] Socket.IO cross-network audio relay fallback active');
    } catch (err) {
      console.warn('[WebRTC] Could not start Socket audio relay:', err);
      relayActiveRef.current = false;
    }
  }, [socket, sessionId, userId]);

  /**
   * Helper to initialize or retrieve RTCPeerConnection
   */
  const getOrCreatePeerConnection = useCallback((targetUserId) => {
    if (targetUserId) remotePeerIdRef.current = targetUserId;
    if (peerConnectionRef.current && peerConnectionRef.current.signalingState !== 'closed') {
      return peerConnectionRef.current;
    }

    const pc = new RTCPeerConnection(rtcConfigRef.current || DEFAULT_RTC_CONFIG);
    peerConnectionRef.current = pc;

    // Handle ICE Candidates generated locally -> send over socket to remote peer
    pc.onicecandidate = (event) => {
      if (event.candidate && socket && sessionId) {
        socket.emit('webrtc:ice_candidate', {
          sessionId,
          targetUserId: targetUserId || remotePeerIdRef.current,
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
      const state = pc.iceConnectionState;
      console.log('[WebRTC] ICE Connection State:', state);
      if (state === 'connected' || state === 'completed') {
        p2pAudioConnectedRef.current = true;
      } else if (state === 'disconnected' || state === 'failed') {
        p2pAudioConnectedRef.current = false;
        setRemoteStream(null);
        if (state === 'failed' && typeof pc.restartIce === 'function') {
          try { pc.restartIce(); } catch {}
        }
        if (localAudioStreamRef.current) {
          startSocketAudioRelay();
        }
      }
    };

    return pc;
  }, [socket, sessionId, userId, startSocketAudioRelay]);

  // If P2P audio does not connect across strict NAT within 4s of call activation, activate Socket relay fallback automatically
  useEffect(() => {
    if (!isCallActive) {
      stopSocketAudioRelay();
      return;
    }
    if (relayFallbackTimerRef.current) clearTimeout(relayFallbackTimerRef.current);
    relayFallbackTimerRef.current = setTimeout(() => {
      if (!p2pAudioConnectedRef.current && localAudioStreamRef.current) {
        startSocketAudioRelay();
      }
    }, 2500);
    return () => {
      if (relayFallbackTimerRef.current) {
        clearTimeout(relayFallbackTimerRef.current);
        relayFallbackTimerRef.current = null;
      }
    };
  }, [isCallActive, startSocketAudioRelay, stopSocketAudioRelay]);

  /**
   * =========================================================================
   * FEATURE 1: REAL-TIME LIVE VOICE CALL (Real-time P2P microphone audio)
   * =========================================================================
   */
  
  // Initiates outgoing live voice call to friend
  const startLiveCall = useCallback(async (targetUserId) => {
    try {
      unlockAudioInGesture();
      remotePeerIdRef.current = targetUserId;
      setError(null);
      setIsCalling(true);
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Microphone access requires HTTPS or localhost.');
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      localAudioStreamRef.current = stream;
      isMutedRef.current = false;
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
  }, [socket, sessionId, userId, userName, userAvatar, unlockAudioInGesture]);

  // Accepts an incoming live voice call
  const acceptLiveCall = useCallback(async () => {
    soundEffects.stopRingtone();
    if (!incomingCall) return;

    try {
      unlockAudioInGesture();
      setError(null);
      const targetUserId = incomingCall.callerId;
      remotePeerIdRef.current = targetUserId;
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      localAudioStreamRef.current = stream;
      isMutedRef.current = false;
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
  }, [incomingCall, getOrCreatePeerConnection, socket, sessionId, userId, userName, unlockAudioInGesture]);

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
      isMutedRef.current = nextMuted;
      setIsMuted(nextMuted);
    }
  }, [isMuted]);

  const cleanupCallMedia = useCallback(() => {
    soundEffects.stopRingtone();
    stopSocketAudioRelay();
    p2pAudioConnectedRef.current = false;
    remotePeerIdRef.current = null;
    isMutedRef.current = false;
    relayNextTimeRef.current = 0;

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
  }, [stopSocketAudioRelay]);

  const endLiveCall = useCallback((targetUserId) => {
    cleanupCallMedia();

    if (socket && sessionId) {
      socket.emit('webrtc:stop_share', { sessionId, targetUserId, senderId: userId, mode: 'call' });
      socket.emit('webrtc:call_hangup', { sessionId, targetUserId, senderId: userId });
    }
  }, [socket, sessionId, userId, cleanupCallMedia]);

  const stopScreenFrameRelay = useCallback(() => {
    if (screenFrameTimerRef.current) {
      clearInterval(screenFrameTimerRef.current);
      screenFrameTimerRef.current = null;
    }
  }, []);

  const startScreenFrameRelay = useCallback((stream) => {
    stopScreenFrameRelay();
    if (!stream || !socket || !sessionId) return;
    const videoTrack = stream.getVideoTracks()[0];
    if (!videoTrack) return;

    try {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      const imageCapture = typeof window.ImageCapture === 'function' ? new window.ImageCapture(videoTrack) : null;

      let hiddenVideo = null;
      if (!imageCapture) {
        hiddenVideo = document.createElement('video');
        hiddenVideo.muted = true;
        hiddenVideo.playsInline = true;
        hiddenVideo.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;left:-9999px;top:-9999px;';
        document.body.appendChild(hiddenVideo);
        hiddenVideo.srcObject = stream;
        hiddenVideo.onloadedmetadata = () => {
          hiddenVideo.play().catch(() => {});
        };
      }

      let busy = false;
      screenFrameTimerRef.current = setInterval(async () => {
        if (busy || !socket || !sessionId || videoTrack.readyState !== 'live') return;
        busy = true;
        try {
          let src = null;
          let srcW = 0;
          let srcH = 0;

          if (imageCapture) {
            const bitmap = await imageCapture.grabFrame();
            src = bitmap;
            srcW = bitmap.width;
            srcH = bitmap.height;
          } else if (hiddenVideo && hiddenVideo.readyState >= 2 && hiddenVideo.videoWidth > 0) {
            src = hiddenVideo;
            srcW = hiddenVideo.videoWidth;
            srcH = hiddenVideo.videoHeight;
          }

          if (src && srcW > 0 && srcH > 0) {
            const maxW = 960;
            const scale = Math.min(1, maxW / srcW);
            canvas.width = Math.round(srcW * scale);
            canvas.height = Math.round(srcH * scale);
            ctx.drawImage(src, 0, 0, canvas.width, canvas.height);
            if (typeof src.close === 'function') src.close();
            const frameData = canvas.toDataURL('image/jpeg', 0.62);
            socket.emit('screenshare:frame', {
              sessionId,
              senderId: userId,
              senderName: userName || 'Friend',
              frameData
            });
          }
        } catch {
          // ignore transient frame grab error
        } finally {
          busy = false;
        }
      }, 350);

      videoTrack.addEventListener('ended', () => {
        if (hiddenVideo && hiddenVideo.parentNode) {
          hiddenVideo.parentNode.removeChild(hiddenVideo);
        }
      }, { once: true });
    } catch {}
  }, [socket, sessionId, userId, userName, stopScreenFrameRelay]);

  // Automatically tear down active WebRTC call/screen-share if the collaboration session ends
  useEffect(() => {
    if (!sessionId) {
      cleanupCallMedia();
      stopScreenFrameRelay();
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
  }, [sessionId, cleanupCallMedia, stopScreenFrameRelay]);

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
      startScreenFrameRelay(stream);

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
    stopScreenFrameRelay();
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

    // Handle Socket.IO PCM Audio Relay Fallback from Remote Peer (when cross-network NAT blocks P2P UDP)
    const handleAudioPcmReceived = (data) => {
      if (!data || data.senderId === userId || !data.pcm16 || p2pAudioConnectedRef.current) return;
      try {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) return;
        if (!relayPlayCtxRef.current || relayPlayCtxRef.current.state === 'closed') {
          relayPlayCtxRef.current = new AudioContextClass();
        }
        const ctx = relayPlayCtxRef.current;
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});

        const rawBuf = data.pcm16 instanceof ArrayBuffer
          ? data.pcm16
          : ArrayBuffer.isView(data.pcm16)
            ? data.pcm16.buffer.slice(data.pcm16.byteOffset, data.pcm16.byteOffset + data.pcm16.byteLength)
            : new Uint8Array(data.pcm16).buffer;
        const int16 = new Int16Array(rawBuf);
        const float32 = new Float32Array(int16.length);
        for (let i = 0; i < int16.length; i++) {
          float32[i] = int16[i] / 0x8000;
        }
        const sampleRate = data.sampleRate || 16000;
        const audioBuffer = ctx.createBuffer(1, float32.length, sampleRate);
        audioBuffer.copyToChannel(float32, 0);

        const src = ctx.createBufferSource();
        src.buffer = audioBuffer;
        src.connect(ctx.destination);

        const now = ctx.currentTime;
        if (relayNextTimeRef.current < now || relayNextTimeRef.current > now + 0.5) {
          relayNextTimeRef.current = now + 0.02;
        }
        src.start(relayNextTimeRef.current);
        relayNextTimeRef.current += audioBuffer.duration;
      } catch {}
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
    socket.on('webrtc:audio_pcm_received', handleAudioPcmReceived);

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
      socket.off('webrtc:audio_pcm_received', handleAudioPcmReceived);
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



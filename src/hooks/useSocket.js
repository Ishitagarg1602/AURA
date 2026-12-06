import { useEffect, useState, useRef, useCallback } from 'react';
import { io } from 'socket.io-client';
import { getRealtimeHttpBase } from '../utils/realtimeConfig';

const SOCKET_SERVER_URL = getRealtimeHttpBase();

/**
 * Custom React Hook for managing Real-Time Socket.io connections & events
 * @param {Object} options
 * @param {string} [options.userId]
 * @param {string} [options.username]
 * @param {boolean} [options.autoConnect=true]
 */
export function useSocket({ userId, username, email = '', avatar = '', autoConnect = true } = {}) {
  const [isConnected, setIsConnected] = useState(false);
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [activeSession, setActiveSession] = useState(null);
  const socketRef = useRef(null);
  const activeSessionRef = useRef(null);
  activeSessionRef.current = activeSession;

  // Initialize socket instance
  useEffect(() => {
    if (!autoConnect) return;

    const socket = io(SOCKET_SERVER_URL, {
      transports: ['websocket', 'polling'],
      extraHeaders: {
        'Bypass-Tunnel-Reminder': 'true',
        'ngrok-skip-browser-warning': 'true'
      },
      autoConnect: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      console.log('[useSocket] Connected to Socket.io server:', socket.id);
      setIsConnected(true);

      if (userId) {
        socket.emit('user:connect', { userId, username, email, avatar });
      }
      if (activeSessionRef.current?.sessionId) {
        socket.emit('session:join', { sessionId: activeSessionRef.current.sessionId, userId });
      }
    });

    socket.on('disconnect', (reason) => {
      console.log('[useSocket] Disconnected from server:', reason);
      setIsConnected(false);
    });

    socket.on('user:online_list', (data) => {
      if (data && Array.isArray(data.onlineUsers)) {
        setOnlineUsers(data.onlineUsers);
      }
    });

    socket.on('session:started', (sessionData) => {
      console.log('[useSocket] Collaboration session started:', sessionData);
      setActiveSession(sessionData);
      if (sessionData?.sessionId) {
        socket.emit('session:join', { sessionId: sessionData.sessionId, userId });
      }
    });

    socket.on('session:ended', () => {
      console.log('[useSocket] Collaboration session ended');
      setActiveSession(null);
    });

    return () => {
      socket.disconnect();
    };
  }, [userId, username, email, avatar, autoConnect]);

  /**
   * Explicitly register/authenticate user identity
   */
  const registerUser = useCallback((uId, uName) => {
    if (socketRef.current && socketRef.current.connected) {
      socketRef.current.emit('user:connect', { userId: uId, username: uName });
    }
  }, []);

  /**
   * Send Session Request to Friend
   */
  const sendSessionRequest = useCallback((targetId, problemContext, callback) => {
    if (!socketRef.current) return;
    socketRef.current.emit('session:request', {
      requesterId: userId,
      requesterName: username,
      targetId,
      problemContext
    }, callback);
  }, [userId, username]);

  /**
   * Respond to Session Request (Accept / Decline)
   */
  const respondToSessionRequest = useCallback((requestId, accepted, callback) => {
    if (!socketRef.current) return;
    socketRef.current.emit('session:response', { requestId, accepted }, callback);
  }, []);

  /**
   * Terminate Active Collaboration Session
   */
  const endSession = useCallback((sessionId, callback) => {
    if (!socketRef.current) return;
    socketRef.current.emit('session:end', { sessionId, userId }, callback);
    setActiveSession(null);
  }, [userId]);

  /**
   * Send Voice Message Notification
   */
  const sendVoiceMessageNotification = useCallback((messagePayload, callback) => {
    if (!socketRef.current) return;
    socketRef.current.emit('voice:send', messagePayload, callback);
  }, []);

  /**
   * Send Real-Time Code Sync Event
   */
  const sendCodeSync = useCallback((sessionId, code, language) => {
    if (!socketRef.current || !sessionId) return;
    socketRef.current.emit('code:sync', { sessionId, senderId: userId, code, language });
  }, [userId]);

  /**
   * Send Real-Time Cursor Position Sync
   */
  const sendCursorSync = useCallback((sessionId, lineNumber, column) => {
    if (!socketRef.current || !sessionId) return;
    socketRef.current.emit('cursor:sync', { sessionId, senderId: userId, lineNumber, column });
  }, [userId]);

  /**
   * Send Collaborative Dry-Run Canvas Draw Event
   */
  const sendScratchpadDraw = useCallback((sessionId, actionType, drawingData, variablesData) => {
    if (!socketRef.current || !sessionId) return;
    socketRef.current.emit('scratchpad:draw', { sessionId, senderId: userId, actionType, drawingData, variablesData });
  }, [userId]);

  /**
   * Send Joint Socratic AI Hint Broadcast
   */
  const sendJointAiHint = useCallback((sessionId, hintText) => {
    if (!socketRef.current || !sessionId) return;
    socketRef.current.emit('session:ai_hint', { sessionId, senderId: userId, hintText });
  }, [userId]);

  /**
   * Event Listeners Registration Helpers
   */
  const onIncomingRequest = useCallback((handler) => {
    if (!socketRef.current) return () => {};
    socketRef.current.on('session:incoming_request', handler);
    return () => socketRef.current?.off('session:incoming_request', handler);
  }, []);

  const onSessionStarted = useCallback((handler) => {
    if (!socketRef.current) return () => {};
    socketRef.current.on('session:started', handler);
    return () => socketRef.current?.off('session:started', handler);
  }, []);

  const onSessionDeclined = useCallback((handler) => {
    if (!socketRef.current) return () => {};
    socketRef.current.on('session:declined', handler);
    return () => socketRef.current?.off('session:declined', handler);
  }, []);

  const onSessionEnded = useCallback((handler) => {
    if (!socketRef.current) return () => {};
    socketRef.current.on('session:ended', handler);
    return () => socketRef.current?.off('session:ended', handler);
  }, []);

  const onVoiceReceived = useCallback((handler) => {
    if (!socketRef.current) return () => {};
    socketRef.current.on('voice:received', handler);
    return () => socketRef.current?.off('voice:received', handler);
  }, []);

  const onCodeSyncReceived = useCallback((handler) => {
    if (!socketRef.current) return () => {};
    socketRef.current.on('code:sync_received', handler);
    return () => socketRef.current?.off('code:sync_received', handler);
  }, []);

  const onCursorSyncReceived = useCallback((handler) => {
    if (!socketRef.current) return () => {};
    socketRef.current.on('cursor:sync_received', handler);
    return () => socketRef.current?.off('cursor:sync_received', handler);
  }, []);

  const onScratchpadReceived = useCallback((handler) => {
    if (!socketRef.current) return () => {};
    socketRef.current.on('scratchpad:draw_received', handler);
    return () => socketRef.current?.off('scratchpad:draw_received', handler);
  }, []);

  const onJointAiHintReceived = useCallback((handler) => {
    if (!socketRef.current) return () => {};
    socketRef.current.on('session:ai_hint_received', handler);
    return () => socketRef.current?.off('session:ai_hint_received', handler);
  }, []);

  /**
   * Send Real-Time Text Chat Message in Session
   */
  const sendChatMessage = useCallback((sessionId, text, callback) => {
    if (!socketRef.current || !sessionId) return;
    socketRef.current.emit('chat:send', {
      sessionId,
      senderId: userId,
      senderName: username,
      text
    }, callback);
  }, [userId, username]);

  const onChatReceived = useCallback((handler) => {
    if (!socketRef.current) return () => {};
    socketRef.current.on('chat:received', handler);
    return () => socketRef.current?.off('chat:received', handler);
  }, []);

  const sendScreenFrame = useCallback((sessionId, frameData) => {
    if (!socketRef.current || !sessionId || !frameData) return;
    socketRef.current.emit('screenshare:frame', {
      sessionId,
      senderId: userId,
      senderName: username,
      frameData
    });
  }, [userId, username]);

  const onScreenFrameReceived = useCallback((handler) => {
    if (!socketRef.current) return () => {};
    socketRef.current.on('screenshare:frame_received', handler);
    return () => socketRef.current?.off('screenshare:frame_received', handler);
  }, []);

  /**
   * Whiteboard Collaborative Socket Emitters
   */
  const sendWhiteboardStroke = useCallback((sessionId, strokeData, callback) => {
    if (!socketRef.current || !sessionId || !strokeData) return;
    socketRef.current.emit('whiteboard:draw_stroke', {
      sessionId,
      strokeData,
      senderId: userId,
      senderName: username
    }, callback);
  }, [userId, username]);

  const sendWhiteboardModify = useCallback((sessionId, objectId, changes, callback) => {
    if (!socketRef.current || !sessionId || !objectId || !changes) return;
    socketRef.current.emit('whiteboard:modify_object', {
      sessionId,
      objectId,
      changes,
      senderId: userId
    }, callback);
  }, [userId]);

  const sendWhiteboardDelete = useCallback((sessionId, objectId, callback) => {
    if (!socketRef.current || !sessionId || !objectId) return;
    socketRef.current.emit('whiteboard:delete_object', {
      sessionId,
      objectId,
      senderId: userId
    }, callback);
  }, [userId]);

  const sendWhiteboardClear = useCallback((sessionId, callback) => {
    if (!socketRef.current || !sessionId) return;
    socketRef.current.emit('whiteboard:clear', {
      sessionId,
      senderId: userId,
      senderName: username
    }, callback);
  }, [userId, username]);

  const sendWhiteboardUndoRedo = useCallback((sessionId, fullCanvasState, callback) => {
    if (!socketRef.current || !sessionId || !Array.isArray(fullCanvasState)) return;
    socketRef.current.emit('whiteboard:undo_redo', {
      sessionId,
      fullCanvasState,
      senderId: userId
    }, callback);
  }, [userId]);

  const fetchWhiteboardState = useCallback((sessionId, callback) => {
    if (!socketRef.current || !sessionId) return;
    socketRef.current.emit('whiteboard:get_state', { sessionId }, callback);
  }, []);

  /**
   * Whiteboard Event Listeners
   */
  const onWhiteboardStrokeReceived = useCallback((handler) => {
    if (!socketRef.current) return () => {};
    socketRef.current.on('whiteboard:stroke_received', handler);
    return () => socketRef.current?.off('whiteboard:stroke_received', handler);
  }, []);

  const onWhiteboardObjectModified = useCallback((handler) => {
    if (!socketRef.current) return () => {};
    socketRef.current.on('whiteboard:object_modified', handler);
    return () => socketRef.current?.off('whiteboard:object_modified', handler);
  }, []);

  const onWhiteboardObjectDeleted = useCallback((handler) => {
    if (!socketRef.current) return () => {};
    socketRef.current.on('whiteboard:object_deleted', handler);
    return () => socketRef.current?.off('whiteboard:object_deleted', handler);
  }, []);

  const onWhiteboardCleared = useCallback((handler) => {
    if (!socketRef.current) return () => {};
    socketRef.current.on('whiteboard:cleared', handler);
    return () => socketRef.current?.off('whiteboard:cleared', handler);
  }, []);

  const onWhiteboardStateUpdated = useCallback((handler) => {
    if (!socketRef.current) return () => {};
    socketRef.current.on('whiteboard:state_updated', handler);
    return () => socketRef.current?.off('whiteboard:state_updated', handler);
  }, []);

  const onWhiteboardStateLoaded = useCallback((handler) => {
    if (!socketRef.current) return () => {};
    socketRef.current.on('whiteboard:state_loaded', handler);
    return () => socketRef.current?.off('whiteboard:state_loaded', handler);
  }, []);

  /**
   * Highlighter Pen Socket Emitters
   */
  const sendAddAnnotation = useCallback((sessionId, problemSlug, annotation, callback) => {
    if (!socketRef.current || !sessionId || !annotation) return;
    socketRef.current.emit('highlighter:add_annotation', {
      sessionId,
      problemSlug: problemSlug || 'default',
      annotation,
      senderId: userId,
      senderName: username
    }, callback);
  }, [userId, username]);

  const sendRemoveAnnotation = useCallback((sessionId, problemSlug, annotationId, callback) => {
    if (!socketRef.current || !sessionId || !annotationId) return;
    socketRef.current.emit('highlighter:remove_annotation', {
      sessionId,
      problemSlug: problemSlug || 'default',
      annotationId,
      senderId: userId
    }, callback);
  }, [userId]);

  const fetchAnnotations = useCallback((sessionId, problemSlug, callback) => {
    if (!socketRef.current || !sessionId) return;
    socketRef.current.emit('highlighter:get_annotations', {
      sessionId,
      problemSlug: problemSlug || 'default'
    }, callback);
  }, []);

  /**
   * Highlighter Pen Event Listeners
   */
  const onAnnotationSynced = useCallback((handler) => {
    if (!socketRef.current) return () => {};
    socketRef.current.on('highlighter:sync_annotation', handler);
    return () => socketRef.current?.off('highlighter:sync_annotation', handler);
  }, []);

  const onAnnotationRemoved = useCallback((handler) => {
    if (!socketRef.current) return () => {};
    socketRef.current.on('highlighter:annotation_removed', handler);
    return () => socketRef.current?.off('highlighter:annotation_removed', handler);
  }, []);

  const onAnnotationsLoaded = useCallback((handler) => {
    if (!socketRef.current) return () => {};
    socketRef.current.on('highlighter:annotations_loaded', handler);
    return () => socketRef.current?.off('highlighter:annotations_loaded', handler);
  }, []);

  return {
    socket: socketRef.current,
    isConnected,
    onlineUsers,
    activeSession,
    registerUser,
    sendSessionRequest,
    respondToSessionRequest,
    endSession,
    sendVoiceMessageNotification,
    sendCodeSync,
    sendCursorSync,
    sendScratchpadDraw,
    sendJointAiHint,
    sendChatMessage,
    sendScreenFrame,
    sendWhiteboardStroke,
    sendWhiteboardModify,
    sendWhiteboardDelete,
    sendWhiteboardClear,
    sendWhiteboardUndoRedo,
    fetchWhiteboardState,
    sendAddAnnotation,
    sendRemoveAnnotation,
    fetchAnnotations,
    onIncomingRequest,
    onSessionStarted,
    onSessionDeclined,
    onSessionEnded,
    onVoiceReceived,
    onCodeSyncReceived,
    onCursorSyncReceived,
    onScratchpadReceived,
    onJointAiHintReceived,
    onChatReceived,
    onScreenFrameReceived,
    onWhiteboardStrokeReceived,
    onWhiteboardObjectModified,
    onWhiteboardObjectDeleted,
    onWhiteboardCleared,
    onWhiteboardStateUpdated,
    onWhiteboardStateLoaded,
    onAnnotationSynced,
    onAnnotationRemoved,
    onAnnotationsLoaded
  };
}



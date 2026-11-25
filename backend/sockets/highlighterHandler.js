/**
 * Highlighter Pen Real-Time Socket.io Handler (Person 3)
 * Relays problem text and code line highlights, notes, and color annotations in real time.
 */

// In-memory highlight session cache: `${sessionId}:${problemSlug}` -> Map(annotationId -> annotationData)
const sessionHighlighterState = new Map();

function getSessionKey(sessionId, problemSlug = 'default') {
  return `${sessionId}:${problemSlug}`;
}

/**
 * Register Highlighter handlers for a connected socket
 * @param {import('socket.io').Server} io
 * @param {import('socket.io').Socket} socket
 */
function registerHighlighterHandlers(io, socket) {

  /**
   * 1. Add / Sync Highlight Annotation
   */
  socket.on('highlighter:add_annotation', (data = {}, callback) => {
    const { sessionId, problemSlug = 'default', annotation } = data;
    const senderId = socket.userId || data.senderId || socket.id;
    const senderName = socket.username || data.senderName || 'Peer';

    if (!sessionId || !annotation) {
      if (typeof callback === 'function') {
        callback({ success: false, error: 'sessionId and annotation payload are required.' });
      }
      return;
    }

    const annotationId = annotation.id || `hl_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const enrichedAnnotation = {
      ...annotation,
      id: annotationId,
      senderId,
      senderName,
      problemSlug,
      color: annotation.color || 'yellow', // yellow | green | pink | blue
      createdAt: new Date().toISOString()
    };

    // Cache in session memory
    const key = getSessionKey(sessionId, problemSlug);
    if (!sessionHighlighterState.has(key)) {
      sessionHighlighterState.set(key, new Map());
    }
    sessionHighlighterState.get(key).set(annotationId, enrichedAnnotation);

    const eventPayload = {
      sessionId,
      problemSlug,
      annotationId,
      annotation: enrichedAnnotation,
      senderId,
      senderName
    };

    // Broadcast to other peers in the session room
    socket.to(`session:${sessionId}`).emit('highlighter:sync_annotation', eventPayload);

    console.log(`[Highlighter] Annotation ${annotationId} synced in session ${sessionId} for ${problemSlug} by ${senderName}`);

    if (typeof callback === 'function') {
      callback({ success: true, annotationId, annotation: enrichedAnnotation });
    }
  });

  /**
   * 2. Remove Highlight Annotation
   */
  socket.on('highlighter:remove_annotation', (data = {}, callback) => {
    const { sessionId, problemSlug = 'default', annotationId } = data;
    const senderId = socket.userId || data.senderId || socket.id;

    if (!sessionId || !annotationId) {
      if (typeof callback === 'function') {
        callback({ success: false, error: 'sessionId and annotationId are required.' });
      }
      return;
    }

    const key = getSessionKey(sessionId, problemSlug);
    const sessionMap = sessionHighlighterState.get(key);
    if (sessionMap) {
      sessionMap.delete(annotationId);
    }

    const eventPayload = {
      sessionId,
      problemSlug,
      annotationId,
      senderId,
      timestamp: new Date().toISOString()
    };

    socket.to(`session:${sessionId}`).emit('highlighter:annotation_removed', eventPayload);

    if (typeof callback === 'function') {
      callback({ success: true, annotationId });
    }
  });

  /**
   * 3. Fetch Active Annotations for a Problem in Session
   */
  socket.on('highlighter:get_annotations', (data = {}, callback) => {
    const { sessionId, problemSlug = 'default' } = data;

    if (!sessionId) {
      if (typeof callback === 'function') {
        callback({ success: false, error: 'sessionId is required.' });
      }
      return;
    }

    const key = getSessionKey(sessionId, problemSlug);
    const sessionMap = sessionHighlighterState.get(key);
    const annotations = sessionMap ? Array.from(sessionMap.values()) : [];

    if (typeof callback === 'function') {
      callback({ success: true, sessionId, problemSlug, annotations, count: annotations.length });
    } else {
      socket.emit('highlighter:annotations_loaded', { sessionId, problemSlug, annotations });
    }
  });
}

module.exports = {
  registerHighlighterHandlers,
  sessionHighlighterState
};

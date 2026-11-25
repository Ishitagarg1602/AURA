/**
 * Collaborative Whiteboard Real-Time Socket.io Handler (Person 3)
 * Handles stroke broadcasting, object modification, sticky notes, undo/redo, and canvas clearing.
 */

// In-memory whiteboard session cache: sessionId -> Map(objectId -> strokeData)
const sessionWhiteboardState = new Map();

/**
 * Register Whiteboard handlers for a connected socket
 * @param {import('socket.io').Server} io
 * @param {import('socket.io').Socket} socket
 */
function registerWhiteboardHandlers(io, socket) {

  /**
   * 1. Draw Stroke / Add Object (Pen path, shape, text, sticky note)
   */
  socket.on('whiteboard:draw_stroke', (data = {}, callback) => {
    const { sessionId, strokeData, object } = data;
    const payload = strokeData || object;
    const senderId = socket.userId || data.senderId || socket.id;
    const senderName = socket.username || data.senderName || 'Peer';

    if (!sessionId || !payload) {
      if (typeof callback === 'function') {
        callback({ success: false, error: 'sessionId and stroke/object data are required.' });
      }
      return;
    }

    const strokeId = payload.id || `stroke_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const enrichedObject = {
      ...payload,
      id: strokeId,
      senderId,
      senderName,
      timestamp: new Date().toISOString()
    };

    // Cache in session memory
    if (!sessionWhiteboardState.has(sessionId)) {
      sessionWhiteboardState.set(sessionId, new Map());
    }
    sessionWhiteboardState.get(sessionId).set(strokeId, enrichedObject);

    const eventPayload = {
      sessionId,
      strokeId,
      strokeData: enrichedObject,
      senderId,
      senderName
    };

    // Broadcast to other peers in the session room (excluding sender)
    socket.to(`session:${sessionId}`).emit('whiteboard:stroke_received', eventPayload);

    console.log(`[Whiteboard] Stroke/Object ${strokeId} broadcast in session ${sessionId} by ${senderName}`);

    if (typeof callback === 'function') {
      callback({ success: true, strokeId, object: enrichedObject });
    }
  });

  /**
   * 2. Modify Existing Object (Movable sticky notes, resized shapes)
   */
  socket.on('whiteboard:modify_object', (data = {}, callback) => {
    const { sessionId, objectId, changes } = data;
    const senderId = socket.userId || data.senderId || socket.id;

    if (!sessionId || !objectId || !changes) {
      if (typeof callback === 'function') {
        callback({ success: false, error: 'sessionId, objectId, and changes are required.' });
      }
      return;
    }

    const sessionMap = sessionWhiteboardState.get(sessionId);
    if (sessionMap && sessionMap.has(objectId)) {
      const existing = sessionMap.get(objectId);
      const updated = { ...existing, ...changes, updatedAt: new Date().toISOString() };
      sessionMap.set(objectId, updated);
    }

    const eventPayload = {
      sessionId,
      objectId,
      changes,
      senderId,
      timestamp: new Date().toISOString()
    };

    socket.to(`session:${sessionId}`).emit('whiteboard:object_modified', eventPayload);

    if (typeof callback === 'function') {
      callback({ success: true, objectId });
    }
  });

  /**
   * 3. Delete Object / Eraser Stroke
   */
  socket.on('whiteboard:delete_object', (data = {}, callback) => {
    const { sessionId, objectId } = data;
    const senderId = socket.userId || data.senderId || socket.id;

    if (!sessionId || !objectId) {
      if (typeof callback === 'function') {
        callback({ success: false, error: 'sessionId and objectId are required.' });
      }
      return;
    }

    const sessionMap = sessionWhiteboardState.get(sessionId);
    if (sessionMap) {
      sessionMap.delete(objectId);
    }

    const eventPayload = {
      sessionId,
      objectId,
      senderId,
      timestamp: new Date().toISOString()
    };

    socket.to(`session:${sessionId}`).emit('whiteboard:object_deleted', eventPayload);

    if (typeof callback === 'function') {
      callback({ success: true, objectId });
    }
  });

  /**
   * 4. Clear Canvas
   */
  socket.on('whiteboard:clear', (data = {}, callback) => {
    const { sessionId } = data;
    const senderId = socket.userId || data.senderId || socket.id;
    const senderName = socket.username || data.senderName || 'Peer';

    if (!sessionId) {
      if (typeof callback === 'function') {
        callback({ success: false, error: 'sessionId is required.' });
      }
      return;
    }

    // Reset memory for session
    if (sessionWhiteboardState.has(sessionId)) {
      sessionWhiteboardState.get(sessionId).clear();
    }

    const eventPayload = {
      sessionId,
      senderId,
      senderName,
      clearedAt: new Date().toISOString()
    };

    socket.to(`session:${sessionId}`).emit('whiteboard:cleared', eventPayload);
    console.log(`[Whiteboard] Canvas cleared in session ${sessionId} by ${senderName}`);

    if (typeof callback === 'function') {
      callback({ success: true, sessionId });
    }
  });

  /**
   * 5. Undo / Redo Canvas State Synchronization
   */
  socket.on('whiteboard:undo_redo', (data = {}, callback) => {
    const { sessionId, fullCanvasState } = data;
    const senderId = socket.userId || data.senderId || socket.id;

    if (!sessionId || !Array.isArray(fullCanvasState)) {
      if (typeof callback === 'function') {
        callback({ success: false, error: 'sessionId and fullCanvasState array are required.' });
      }
      return;
    }

    // Replace session map with new state
    const newMap = new Map();
    fullCanvasState.forEach(obj => {
      if (obj && obj.id) newMap.set(obj.id, obj);
    });
    sessionWhiteboardState.set(sessionId, newMap);

    const eventPayload = {
      sessionId,
      fullCanvasState,
      senderId,
      timestamp: new Date().toISOString()
    };

    socket.to(`session:${sessionId}`).emit('whiteboard:state_updated', eventPayload);

    if (typeof callback === 'function') {
      callback({ success: true, count: fullCanvasState.length });
    }
  });

  /**
   * 6. Fetch Current Whiteboard State (When peer enters or refreshes)
   */
  socket.on('whiteboard:get_state', (data = {}, callback) => {
    const { sessionId } = data;
    if (!sessionId) {
      if (typeof callback === 'function') callback({ success: false, error: 'sessionId is required.' });
      return;
    }

    const sessionMap = sessionWhiteboardState.get(sessionId);
    const objects = sessionMap ? Array.from(sessionMap.values()) : [];

    if (typeof callback === 'function') {
      callback({ success: true, sessionId, objects, count: objects.length });
    } else {
      socket.emit('whiteboard:state_loaded', { sessionId, objects });
    }
  });
}

module.exports = {
  registerWhiteboardHandlers,
  sessionWhiteboardState
};

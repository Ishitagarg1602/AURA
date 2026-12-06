/**
 * Yjs Multi-Cursor CRDT Collaboration WebSocket Server (Person 3)
 * Provides high-performance, conflict-free concurrent editing for Monaco Editor.
 * Operates on '/yjs' path alongside Socket.io on the same HTTP server.
 */

const WebSocket = require('ws');
const { URL } = require('url');

// In-memory document and awareness rooms: roomName -> { clients: Set<WebSocket>, updates: Array<Buffer>, awareness: Map<string, Buffer> }
const rooms = new Map();

/**
 * Get or create an active CRDT room
 * @param {string} roomName 
 */
function getOrCreateRoom(roomName) {
  if (!rooms.has(roomName)) {
    rooms.set(roomName, {
      clients: new Set(),
      updates: [],
      awareness: new Map()
    });
    console.log(`[Yjs CRDT] Created new collaborative room: "${roomName}"`);
  }
  return rooms.get(roomName);
}

/**
 * Initialize Yjs Multi-Cursor CRDT WebSocket Server attached to HTTP server
 * @param {import('http').Server} httpServer 
 * @returns {import('ws').Server}
 */
function initYjsServer(httpServer) {
  const wss = new WebSocket.Server({ noServer: true });

  // Handle HTTP Upgrade requests specifically on '/yjs' endpoint
  httpServer.on('upgrade', (request, socket, head) => {
    socket.on('error', () => {});
    try {
      const parsedUrl = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
      if (parsedUrl.pathname.startsWith('/yjs')) {
        wss.handleUpgrade(request, socket, head, (ws) => {
          wss.emit('connection', ws, request);
        });
      }
    } catch (err) {
      console.warn('[Yjs Upgrade Error]', err.message);
    }
  });

  wss.on('connection', (ws, request) => {
    let roomName = 'default-room';
    try {
      const parsedUrl = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
      // Extract room from path (e.g. /yjs/session_123 or /yjs/session/session_123) or query parameter ?room=...
      const pathParts = parsedUrl.pathname.split('/').filter(Boolean);
      if (pathParts.length >= 2) {
        roomName = pathParts.slice(1).join('_');
      } else if (parsedUrl.searchParams.has('room')) {
        roomName = parsedUrl.searchParams.get('room');
      }
    } catch (e) {
      // Fallback to default room
    }

    const room = getOrCreateRoom(roomName);
    room.clients.add(ws);
    ws.roomName = roomName;

    console.log(`[Yjs CRDT] Client connected to room "${roomName}". Total peers in room: ${room.clients.size}`);

    // Send all previously cached document updates to the new peer so Monaco catches up instantly
    if (room.updates.length > 0) {
      console.log(`[Yjs CRDT] Syncing ${room.updates.length} cached updates to new peer in room "${roomName}"`);
      room.updates.forEach((update) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(update);
        }
      });
    }

    // Send all active remote peer awareness states (remote cursor positions & colors)
    if (room.awareness.size > 0) {
      for (const [clientId, awarenessData] of room.awareness.entries()) {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(awarenessData);
        }
      }
    }

    // Handle incoming binary CRDT edits or awareness updates
    ws.on('message', (message, isBinary) => {
      try {
        const buffer = Buffer.isBuffer(message) ? message : Buffer.from(message);

        // Store update in room history (capped at 500 recent updates to prevent unbounded memory growth)
        room.updates.push(buffer);
        if (room.updates.length > 500) {
          room.updates.splice(0, 100);
        }

        // Broadcast binary update to all other connected peers in the room
        for (const peer of room.clients) {
          if (peer !== ws && peer.readyState === WebSocket.OPEN) {
            peer.send(buffer, { binary: isBinary });
          }
        }
      } catch (err) {
        console.error('[Yjs Message Relay Error]', err);
      }
    });

    ws.on('close', (code, reason) => {
      room.clients.delete(ws);
      console.log(`[Yjs CRDT] Client disconnected from room "${roomName}". Remaining peers: ${room.clients.size}`);

      // If room is empty, preserve latest document state but clean up awareness
      if (room.clients.size === 0) {
        room.awareness.clear();
      }
    });

    ws.on('error', (err) => {
      console.warn(`[Yjs Client Error in room "${roomName}"]`, err.message);
    });
  });

  console.log('⚡ Yjs Multi-Cursor CRDT WebSocket Server mounted on "/yjs"');
  return wss;
}

/**
 * Query active Yjs room statistics (For admin & monitoring)
 */
function getYjsRoomsStatus() {
  const result = [];
  for (const [roomName, room] of rooms.entries()) {
    result.push({
      roomName,
      activePeers: room.clients.size,
      updateCount: room.updates.length
    });
  }
  return result;
}

module.exports = {
  initYjsServer,
  getYjsRoomsStatus,
  rooms
};

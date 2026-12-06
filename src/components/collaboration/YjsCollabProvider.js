/**
 * Yjs Multi-Cursor CRDT WebSocket Provider for AURA
 * Communicates with backend/sockets/yjsServer.js on '/yjs' path.
 * Supports document updates (byte 0) and awareness updates (byte 1).
 */

import * as Y from 'yjs';
import * as awarenessProtocol from 'y-protocols/awareness';
import { getRealtimeWsBase } from '../../utils/realtimeConfig';

export class YjsCollabProvider {
  /**
   * @param {string} serverUrl e.g. 'ws://localhost:5000/yjs' or relative
   * @param {string} roomName Unique room name: `${sessionId}_${problemSlug}_${language}`
   * @param {Y.Doc} doc
   * @param {object} options
   */
  constructor(serverUrl, roomName, doc, options = {}) {
    this.serverUrl = serverUrl;
    this.roomName = roomName;
    this.doc = doc;
    this.awareness = options.awareness || new awarenessProtocol.Awareness(doc);
    this.user = options.user || { name: 'Anonymous', color: '#6366f1' };

    this.ws = null;
    this.status = 'disconnected'; // 'connecting' | 'connected' | 'disconnected'
    this.listeners = new Map();
    this.shouldConnect = true;
    this.reconnectTimeout = null;
    this.reconnectAttempts = 0;
    this.hasReceivedInitialUpdates = false;

    // Set local awareness user
    this.awareness.setLocalStateField('user', {
      name: this.user.name,
      color: this.user.color,
      userId: this.user.userId
    });

    // 1. Listen for local Y.Doc changes -> send to remote peers
    this._onDocUpdate = (update, origin) => {
      if (origin !== this && this.ws && this.ws.readyState === WebSocket.OPEN) {
        try {
          const payload = new Uint8Array(update.length + 1);
          payload[0] = 0; // Type 0 = Document update
          payload.set(update, 1);
          this.ws.send(payload);
        } catch (err) {
          console.error('[YjsCollabProvider] Error sending doc update:', err);
        }
      }
    };

    // 2. Listen for local Awareness changes (cursor/selection) -> send to remote peers
    this._onAwarenessUpdate = ({ added, updated, removed }, origin) => {
      if (origin !== this && this.ws && this.ws.readyState === WebSocket.OPEN) {
        try {
          const changedClients = added.concat(updated).concat(removed);
          const update = awarenessProtocol.encodeAwarenessUpdate(this.awareness, changedClients);
          const payload = new Uint8Array(update.length + 1);
          payload[0] = 1; // Type 1 = Awareness update
          payload.set(update, 1);
          this.ws.send(payload);
        } catch (err) {
          console.error('[YjsCollabProvider] Error sending awareness update:', err);
        }
      }
    };

    this.doc.on('update', this._onDocUpdate);
    this.awareness.on('update', this._onAwarenessUpdate);
  }

  on(event, handler) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event).add(handler);
    return () => this.off(event, handler);
  }

  off(event, handler) {
    const set = this.listeners.get(event);
    if (set) set.delete(handler);
  }

  emit(event, ...args) {
    const set = this.listeners.get(event);
    if (set) {
      set.forEach((fn) => {
        try { fn(...args); } catch (e) { console.error(e); }
      });
    }
  }

  setStatus(status) {
    if (this.status !== status) {
      this.status = status;
      this.emit('status', { status });
    }
  }

  connect() {
    this.shouldConnect = true;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    this.setStatus('connecting');

    // Build WebSocket URL
    let wsUrl = this.serverUrl;
    if (!wsUrl.startsWith('ws://') && !wsUrl.startsWith('wss://')) {
      const wsBase = getRealtimeWsBase();
      const isViteDev = window.location.port === '5173';
      if (isViteDev) {
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        wsUrl = `${protocol}//${window.location.hostname}:5000${wsUrl.startsWith('/') ? '' : '/'}${wsUrl}`;
      } else {
        wsUrl = `${wsBase}${wsUrl.startsWith('/') ? '' : '/'}${wsUrl}`;
      }
    }

    const delim = wsUrl.includes('?') ? '&' : '?';
    const finalUrl = `${wsUrl}${delim}room=${encodeURIComponent(this.roomName)}`;

    try {
      this.ws = new WebSocket(finalUrl);
      this.ws.binaryType = 'arraybuffer';

      this.ws.onopen = () => {
        this.reconnectAttempts = 0;
        this.setStatus('connected');
        console.log(`[YjsCollabProvider] Connected to room "${this.roomName}"`);

        // Send local awareness update immediately
        try {
          const update = awarenessProtocol.encodeAwarenessUpdate(this.awareness, [this.doc.clientID]);
          const payload = new Uint8Array(update.length + 1);
          payload[0] = 1;
          payload.set(update, 1);
          this.ws.send(payload);
        } catch (e) {}

        this.emit('connected');
      };

      this.ws.onmessage = (event) => {
        try {
          this.hasReceivedInitialUpdates = true;
          const data = new Uint8Array(event.data);
          if (data.length === 0) return;

          const msgType = data[0];
          const content = data.subarray(1);

          if (msgType === 0) {
            // Apply CRDT document update from remote peer
            Y.applyUpdate(this.doc, content, this);
          } else if (msgType === 1) {
            // Apply Awareness update from remote peer
            awarenessProtocol.applyAwarenessUpdate(this.awareness, content, this);
          } else {
            // Raw fallback
            Y.applyUpdate(this.doc, data, this);
          }
        } catch (err) {
          console.error('[YjsCollabProvider] Message parsing error:', err);
        }
      };

      this.ws.onclose = () => {
        this.setStatus('disconnected');
        this.ws = null;

        // Auto-reconnect if still active
        if (this.shouldConnect) {
          const delay = Math.min(3000, 1000 * Math.pow(1.5, this.reconnectAttempts++));
          this.reconnectTimeout = setTimeout(() => {
            if (this.shouldConnect) this.connect();
          }, delay);
        }
      };

      this.ws.onerror = (err) => {
        console.warn(`[YjsCollabProvider] WebSocket error in room "${this.roomName}":`, err.message || err);
      };
    } catch (err) {
      console.error('[YjsCollabProvider] Connection error:', err);
      this.setStatus('disconnected');
    }
  }

  disconnect() {
    this.shouldConnect = false;
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch (e) {}
      this.ws = null;
    }
    this.setStatus('disconnected');
  }

  destroy() {
    this.disconnect();
    this.doc.off('update', this._onDocUpdate);
    this.awareness.off('update', this._onAwarenessUpdate);
    this.awareness.destroy();
    this.listeners.clear();
  }
}

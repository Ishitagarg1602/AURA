const fs = require('fs');
const os = require('os');
const path = require('path');

const UPLOADS_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'aura_uploads')
  : path.join(__dirname, '..', 'uploads');
const CHAT_INDEX_PATH = path.join(UPLOADS_DIR, 'chat_history.json');

// In-memory chat storage: sessionId -> Array<ChatMessage>
const chatStore = new Map();

// Ensure uploads directory exists
try {
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
} catch {}

// Load existing chat history from disk
function loadIndexFromDisk() {
  try {
    if (fs.existsSync(CHAT_INDEX_PATH)) {
      const data = fs.readFileSync(CHAT_INDEX_PATH, 'utf8');
      const parsed = JSON.parse(data);
      if (typeof parsed === 'object') {
        Object.keys(parsed).forEach((sessId) => {
          chatStore.set(sessId, parsed[sessId] || []);
        });
        console.log(`[ChatStorage] Loaded chat history for ${chatStore.size} sessions.`);
      }
    }
  } catch (err) {
    console.error('[ChatStorage] Error loading chat index:', err.message);
  }
}

// Persist chat history to disk
function saveIndexToDisk() {
  try {
    const obj = {};
    chatStore.forEach((messages, sessId) => {
      obj[sessId] = messages;
    });
    fs.writeFileSync(CHAT_INDEX_PATH, JSON.stringify(obj, null, 2), 'utf8');
  } catch (err) {
    console.error('[ChatStorage] Error saving chat index:', err.message);
  }
}

// Initialize on load
loadIndexFromDisk();

/**
 * Save a new chat message to a session
 */
function saveChatMessage({ sessionId, senderId, senderName, text }) {
  if (!sessionId || !text) return null;

  const chatPayload = {
    messageId: `chat_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    sessionId,
    senderId,
    senderName: senderName || 'Friend',
    text: text.trim(),
    timestamp: new Date().toISOString()
  };

  const existing = chatStore.get(sessionId) || [];
  existing.push(chatPayload);
  chatStore.set(sessionId, existing);

  // Async persist
  setTimeout(() => saveIndexToDisk(), 100);

  return chatPayload;
}

/**
 * Retrieve all chat messages for a session
 */
function getSessionMessages(sessionId) {
  if (!sessionId) return [];
  return chatStore.get(sessionId) || [];
}

module.exports = {
  saveChatMessage,
  getSessionMessages
};

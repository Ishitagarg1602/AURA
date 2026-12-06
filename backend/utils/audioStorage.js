const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const userStore = require('../models/UserStore');

// Directory for storing uploaded voice recording files
const UPLOAD_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'aura_uploads', 'voice')
  : path.join(__dirname, '..', 'uploads', 'voice');

// In-memory index of voice message metadata (persisted to disk as index.json)
const METADATA_FILE = path.join(UPLOAD_DIR, 'voice_messages.json');

/**
 * Ensure storage directory exists
 */
function ensureStorageDirectory() {
  try {
    if (!fs.existsSync(UPLOAD_DIR)) {
      fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    }
  } catch {}
}

/**
 * Load voice message metadata index
 */
function loadMetadataIndex() {
  ensureStorageDirectory();
  if (!fs.existsSync(METADATA_FILE)) {
    return [];
  }
  try {
    const data = fs.readFileSync(METADATA_FILE, 'utf8');
    return JSON.parse(data);
  } catch (err) {
    console.error('[AudioStorage] Error reading metadata index:', err.message);
    return [];
  }
}

/**
 * Save voice message metadata index
 */
function saveMetadataIndex(records) {
  ensureStorageDirectory();
  try {
    fs.writeFileSync(METADATA_FILE, JSON.stringify(records, null, 2), 'utf8');
  } catch (err) {
    console.error('[AudioStorage] Error writing metadata index:', err.message);
  }
}

/**
 * Save voice message audio data (Buffer or base64 string)
 * @param {Object} payload
 * @param {string} payload.sessionId
 * @param {string} payload.senderId
 * @param {string} payload.receiverId
 * @param {Buffer|string} payload.audioData - Raw audio Buffer or Base64 string (data:audio/webm;base64,...)
 * @param {number} [payload.durationSec=0] - Audio length in seconds
 * @param {string} [payload.mimeType='audio/webm']
 * @returns {Object} Voice message record
 */
function saveVoiceMessage({ sessionId, senderId, senderName: inputSenderName, receiverId, audioData, durationSec = 0, mimeType = 'audio/webm' }) {
  ensureStorageDirectory();

  const messageId = `msg_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  
  // Determine file extension
  let ext = '.webm';
  if (mimeType.includes('mp3')) ext = '.mp3';
  else if (mimeType.includes('wav')) ext = '.wav';
  else if (mimeType.includes('ogg')) ext = '.ogg';
  else if (mimeType.includes('m4a')) ext = '.m4a';

  const filename = `${messageId}${ext}`;
  const filePath = path.join(UPLOAD_DIR, filename);

  // Decode buffer if base64 string provided
  let buffer;
  if (Buffer.isBuffer(audioData)) {
    buffer = audioData;
  } else if (typeof audioData === 'string') {
    // Strip data URL prefix if present (e.g. data:audio/webm;base64,...)
    const base64Content = audioData.includes('base64,')
      ? audioData.split('base64,')[1]
      : audioData;
    buffer = Buffer.from(base64Content, 'base64');
  } else {
    throw new Error('Invalid audioData format. Must be Buffer or Base64 string.');
  }

  // Write file to disk
  fs.writeFileSync(filePath, buffer);

  const audioUrl = `/api/voice/audio/${filename}`;
  const senderUser = userStore.findById(senderId);
  const senderName = inputSenderName || (senderUser ? senderUser.fullName : (senderId === 'usr_saanvi' ? 'Saanvi Gupta' : 'Friend'));

  const record = {
    messageId,
    sessionId: sessionId || 'default_session',
    senderId,
    senderName,
    receiverId,
    filename,
    audioUrl,
    mimeType,
    sizeBytes: buffer.length,
    durationSec: Number(durationSec) || 0,
    createdAt: new Date().toISOString()
  };

  const records = loadMetadataIndex();
  records.push(record);
  saveMetadataIndex(records);

  return record;
}

/**
 * Retrieve voice messages for a specific collaboration session
 * @param {string} sessionId
 * @returns {Array} List of voice message metadata objects
 */
function getVoiceMessagesBySession(sessionId) {
  const records = loadMetadataIndex();
  return records.filter(msg => msg.sessionId === sessionId);
}

/**
 * Retrieve a single voice message by messageId
 * @param {string} messageId
 * @returns {Object|null}
 */
function getVoiceMessageById(messageId) {
  const records = loadMetadataIndex();
  return records.find(msg => msg.messageId === messageId) || null;
}

/**
 * Get path to voice file on disk
 * @param {string} filename
 * @returns {string}
 */
function getAudioFilePath(filename) {
  return path.join(UPLOAD_DIR, filename);
}

module.exports = {
  saveVoiceMessage,
  getVoiceMessagesBySession,
  getVoiceMessageById,
  getAudioFilePath,
  UPLOAD_DIR
};

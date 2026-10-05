const express = require('express');
const path = require('path');
const fs = require('fs');
const router = express.Router();
const audioStorage = require('../utils/audioStorage');

/**
 * GET /api/voice/session/:sessionId
 * Fetch all voice messages recorded for a collaboration session
 */
router.get('/voice/session/:sessionId', (req, res) => {
  try {
    const { sessionId } = req.params;
    const messages = audioStorage.getVoiceMessagesBySession(sessionId);
    res.json({ success: true, count: messages.length, messages });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/voice/upload
 * REST endpoint to upload a voice recording
 */
router.post('/voice/upload', (req, res) => {
  try {
    const { sessionId, senderId, receiverId, audioData, durationSec, mimeType } = req.body;

    if (!sessionId || !senderId || !audioData) {
      return res.status(400).json({
        success: false,
        error: 'sessionId, senderId, and audioData (Base64) are required.'
      });
    }

    const messageRecord = audioStorage.saveVoiceMessage({
      sessionId,
      senderId,
      receiverId,
      audioData,
      durationSec,
      mimeType
    });

    res.status(201).json({ success: true, message: messageRecord });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/voice/audio/:filename
 * Stream / download voice recording audio file
 */
router.get('/voice/audio/:filename', (req, res) => {
  try {
    const { filename } = req.params;
    const filePath = audioStorage.getAudioFilePath(filename);

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ success: false, error: 'Voice file not found.' });
    }

    let contentType = 'audio/webm';
    if (filename.endsWith('.mp3')) contentType = 'audio/mpeg';
    else if (filename.endsWith('.wav')) contentType = 'audio/wav';
    else if (filename.endsWith('.ogg')) contentType = 'audio/ogg';

    res.setHeader('Content-Type', contentType);
    const stream = fs.createReadStream(filePath);
    stream.pipe(res);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;

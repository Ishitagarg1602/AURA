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
 * Stream / download voice recording audio file with full HTTP 206 Range seeking support
 */
router.get('/voice/audio/:filename', (req, res) => {
  try {
    const { filename } = req.params;
    // Sanitize filename to prevent directory traversal
    const safeFilename = path.basename(filename);
    const filePath = audioStorage.getAudioFilePath(safeFilename);

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ success: false, error: 'Voice file not found.' });
    }

    const stat = fs.statSync(filePath);
    const fileSize = stat.size;

    let contentType = 'audio/webm';
    if (safeFilename.endsWith('.mp3')) contentType = 'audio/mpeg';
    else if (safeFilename.endsWith('.wav')) contentType = 'audio/wav';
    else if (safeFilename.endsWith('.ogg')) contentType = 'audio/ogg';
    else if (safeFilename.endsWith('.m4a') || safeFilename.endsWith('.mp4')) contentType = 'audio/mp4';

    const range = req.headers.range;

    // HTTP 206 Range Request (Supported by Chrome, Safari, Edge for seeking and instant audio playback)
    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;

      if (start >= fileSize) {
        res.status(416).send(`Requested range not satisfiable: ${start} >= ${fileSize}`);
        return;
      }

      const chunksize = end - start + 1;
      const file = fs.createReadStream(filePath, { start, end });
      const head = {
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunksize,
        'Content-Type': contentType,
      };
      res.writeHead(206, head);
      file.pipe(res);
    } else {
      // Standard HTTP 200 stream
      const head = {
        'Content-Length': fileSize,
        'Accept-Ranges': 'bytes',
        'Content-Type': contentType,
      };
      res.writeHead(200, head);
      fs.createReadStream(filePath).pipe(res);
    }
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;

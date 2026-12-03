const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const router = express.Router();
const audioStorage = require('../utils/audioStorage');
const voiceDialogueService = require('../services/voiceDialogueService');
const aiService = require('../services/aiService');
const userStore = require('../models/UserStore');
const { extractFirstName } = require('../services/socraticGuardrails');
const { optionalAuthenticateToken } = require('../middleware/authMiddleware');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 }
});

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
 * POST /api/voice/stt
 * Whisper Speech-to-Text endpoint (supports multipart audio file or Base64 JSON)
 */
router.post('/voice/stt', upload.single('audio'), async (req, res) => {
  try {
    let buffer = req.file ? req.file.buffer : null;
    let filename = req.file ? req.file.originalname : 'audio.webm';
    let mimeType = req.file ? req.file.mimetype : (req.body?.mimeType || 'audio/webm');

    if (!buffer && req.body?.audioData) {
      const base64Clean = String(req.body.audioData).replace(/^data:[^,]+,/, '');
      buffer = Buffer.from(base64Clean, 'base64');
    }

    if (!buffer || buffer.length === 0) {
      return res.status(400).json({ success: false, error: 'Audio file or Base64 audioData is required.' });
    }

    const sttResult = await voiceDialogueService.transcribeAudio({
      buffer,
      filename,
      mimeType,
      language: req.body?.language || 'en'
    });

    return res.json(sttResult);
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/voice/tts
 * ElevenLabs / Edge-TTS Text-to-Speech synthesis endpoint
 */
router.post('/voice/tts', async (req, res) => {
  try {
    const { text, voice, format = 'json' } = req.body || {};
    if (!text || typeof text !== 'string') {
      return res.status(400).json({ success: false, error: 'text is required for TTS synthesis.' });
    }

    const tts = await voiceDialogueService.synthesizeSpeech({ text, voice });

    if (format === 'binary') {
      res.setHeader('Content-Type', tts.mimeType);
      return res.send(tts.audioBuffer);
    }

    return res.json({
      success: true,
      provider: tts.provider,
      mimeType: tts.mimeType,
      audioBase64: tts.audioBuffer.toString('base64')
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/voice/dialogue
 * End-to-end Voice Dialogue: Gemini Audio STT + Screen Vision + Socratic AI -> Edge-TTS
 */
router.post('/voice/dialogue', optionalAuthenticateToken, upload.single('audio'), async (req, res) => {
  try {
    const {
      problemSlug,
      language = 'JAVA',
      code = '',
      errorMessage = '',
      textQuery = '',
      audioData,
      mimeType = 'audio/webm',
      screenImageBase64 = null,
      mode = 'partner',
      userId,
      userName,
      history = []
    } = req.body || {};

    let resolvedName = userName && String(userName).trim()
      ? extractFirstName(userName)
      : '';
    if (!resolvedName && req.user?.fullName) {
      resolvedName = extractFirstName(req.user.fullName);
    }
    if (!resolvedName && (userId || req.user?.userId)) {
      const stored = userStore.findById(userId || req.user.userId);
      if (stored?.fullName) resolvedName = extractFirstName(stored.fullName);
    }
    if (!resolvedName) resolvedName = 'Developer';

    let audioBuffer = req.file ? req.file.buffer : null;
    if (!audioBuffer && audioData) {
      const base64Clean = String(audioData).replace(/^data:[^,]+,/, '');
      audioBuffer = Buffer.from(base64Clean, 'base64');
    }

    if (!textQuery && (!audioBuffer || audioBuffer.length === 0)) {
      return res.status(400).json({ success: false, error: 'Provide either audio or textQuery.' });
    }

    const result = await voiceDialogueService.runVoiceDialogue({
      audioBuffer,
      mimeType,
      textQuery,
      screenImageBase64,
      problemSlug,
      language,
      code,
      errorMessage,
      mode,
      userName: resolvedName,
      history
    });

    return res.json(result);
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/voice/audio/:filename
 * Stream / download voice recording audio file with full HTTP 206 Range seeking support
 */
router.get('/voice/audio/:filename', (req, res) => {
  try {
    const { filename } = req.params;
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

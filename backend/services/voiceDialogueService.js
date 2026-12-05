const { spawn } = require('child_process');
const path = require('path');
const crypto = require('crypto');
const aiService = require('./aiService');
const auraCognitiveEngine = require('./auraCognitiveEngine');

const { extractFirstName } = require('./socraticGuardrails');

const UNIFIED_VOICE = 'hi-IN-SwaraNeural';

function sanitizeForSpeech(text = '') {
  return String(text || '')
    .replace(/```[\s\S]*?```/g, 'code block omitted')
    .replace(/\$([A-Za-z0-9^()\\+\-*/\s]+)\$/g, (_, expr) => expr.replace(/O\(([^)]+)\)/gi, 'O of $1').replace(/\^2/g, ' squared'))
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[*_#>~|[\]{}]/g, ' ')
    .replace(/[—–]/g, ', ')
    .replace(/\s+/g, ' ')
    .slice(0, 900)
    .trim();
}

class VoiceDialogueService {
  constructor() {
    this.worker = null;
    this.pending = new Map();
    this.stdoutBuf = '';
    // Pre-warm Edge-TTS Python worker in background so first spoken reply has zero cold-start lag
    try { this._ensureWorker(); } catch {}
  }

  _ensureWorker() {
    if (this.worker && !this.worker.killed) return this.worker;

    const workerPath = path.join(__dirname, 'edge_tts_worker.py');
    const proc = spawn('python', [workerPath], { stdio: ['pipe', 'pipe', 'ignore'] });
    // Allow Node test processes to exit cleanly without hanging on the worker
    proc.unref();
    proc.stdout.unref();
    proc.stdin.unref();

    proc.stdout.on('data', (chunk) => {
      this.stdoutBuf += chunk.toString('utf8');
      const lines = this.stdoutBuf.split('\n');
      this.stdoutBuf = lines.pop() || '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          const msg = JSON.parse(trimmed);
          const cb = this.pending.get(msg.id);
          if (cb) {
            this.pending.delete(msg.id);
            cb(msg);
          }
        } catch {
          // ignore non-JSON lines
        }
      }
    });

    proc.on('exit', () => {
      this.worker = null;
      for (const [, cb] of this.pending) {
        cb({ ok: false, error: 'TTS worker exited' });
      }
      this.pending.clear();
    });

    this.worker = proc;
    return proc;
  }

  /**
   * Filters background noise (fan, AC hum, distant chatter, keyboard clicks) using ffmpeg bandpass + afftdn,
   * and gates out pure ambient noise / silence before calling Gemini STT.
   */
  filterBackgroundNoise(audioBuffer, mimeType = 'audio/webm') {
    return new Promise((resolve) => {
      if (!audioBuffer || audioBuffer.length === 0) {
        return resolve({ buffer: audioBuffer, mimeType, isSilence: true, noiseFiltered: false });
      }

      try {
        const ff = spawn('ffmpeg', [
          '-hide_banner',
          '-loglevel', 'error',
          '-i', 'pipe:0',
          '-af', 'highpass=f=85,lowpass=f=3800',
          '-ac', '1',
          '-ar', '16000',
          '-f', 'wav',
          'pipe:1'
        ], { stdio: ['pipe', 'pipe', 'pipe'] });

        const outChunks = [];
        let settled = false;
        const done = (result) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve(result);
        };

        const timer = setTimeout(() => {
          try { ff.kill(); } catch {}
          done({ buffer: audioBuffer, mimeType, isSilence: false, noiseFiltered: false });
        }, 2500);

        ff.stdout.on('data', (c) => outChunks.push(c));
        ff.on('error', () => done({ buffer: audioBuffer, mimeType, isSilence: false, noiseFiltered: false }));
        ff.on('close', (code) => {
          const wavBuf = Buffer.concat(outChunks);
          if (code !== 0 || wavBuf.length <= 44) {
            return done({ buffer: audioBuffer, mimeType, isSilence: false, noiseFiltered: false });
          }

          // Analyze 16-bit PCM samples after 44-byte WAV header for silence / background-only gating
          let sumSq = 0;
          let peak = 0;
          let samples = 0;
          for (let i = 44; i + 1 < wavBuf.length; i += 2) {
            const s = Math.abs(wavBuf.readInt16LE(i));
            if (s > peak) peak = s;
            sumSq += s * s;
            samples++;
          }
          const rms = samples > 0 ? Math.sqrt(sumSq / samples) : 0;
          const isSilence = rms < 110 && peak < 650;

          done({
            buffer: wavBuf,
            mimeType: 'audio/wav',
            isSilence,
            noiseFiltered: true,
            rms: Math.round(rms),
            peak
          });
        });

        ff.stdin.on('error', () => {});
        ff.stdin.write(audioBuffer);
        ff.stdin.end();
      } catch {
        resolve({ buffer: audioBuffer, mimeType, isSilence: false, noiseFiltered: false });
      }
    });
  }

  async transcribeAudio({ buffer, mimeType = 'audio/webm' }) {
    if (!buffer || buffer.length === 0) {
      throw new Error('Audio buffer is empty.');
    }

    const geminiKey = aiService.getGeminiKey();
    if (!geminiKey) {
      throw new Error('GEMINI_API_KEY is required for voice transcription.');
    }

    const cleanMime = mimeType.split(';')[0] || 'audio/webm';
    const filtered = await this.filterBackgroundNoise(buffer, cleanMime);
    if (filtered.isSilence) {
      return {
        success: true,
        provider: 'NoiseGate',
        model: 'ffmpeg-afftdn',
        noiseFiltered: filtered.noiseFiltered,
        transcript: '[SILENCE]'
      };
    }

    const res = await auraCognitiveEngine.callGemini({
      apiKey: geminiKey,
      generationConfig: { maxOutputTokens: 120, temperature: 0, thinkingConfig: { thinkingBudget: 0 } },
      systemPrompt:
        'You are a precise foreground speech transcriber. Focus ONLY on the primary speaker closest to the microphone and ignore all background noise, distant chatter, TV, fan, or keyboard sounds. ' +
        'Transcribe clear foreground speech verbatim (English, Hindi in Devanagari or Hinglish). Recognize wake phrases like "Hi AURA" / "Hey AURA" / "AURA" accurately. ' +
        'If there is no clear foreground human speech (only silence, static, or faint background noise), return ONLY the exact token: [SILENCE]',
      userPrompt: 'Transcribe the foreground speaker:',
      audioBuffer: filtered.buffer,
      audioMimeType: filtered.mimeType
    });

    return {
      success: true,
      provider: 'Gemini-Audio',
      model: res.modelUsed,
      noiseFiltered: filtered.noiseFiltered,
      transcript: (res.text || '').trim()
    };
  }

  /**
   * Synthesizes spoken audio using ONE unified bilingual voice (hi-IN-SwaraNeural)
   * via persistent Python Edge-TTS worker (or ElevenLabs if configured).
   */
  async synthesizeSpeech({ text, voice = UNIFIED_VOICE }) {
    if (!text || !text.trim()) {
      throw new Error('Text is required for TTS synthesis.');
    }

    const cleanText = sanitizeForSpeech(text);
    if (!cleanText) {
      return {
        success: true,
        provider: 'Local-WAV-Fallback',
        mimeType: 'audio/wav',
        audioBuffer: this._createFallbackWav(20)
      };
    }

    if (process.env.ELEVENLABS_API_KEY) {
      const voiceId = process.env.ELEVENLABS_VOICE_ID || '21m00Tcm4TlvDq8ikWAM';
      const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
        method: 'POST',
        headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: cleanText, model_id: 'eleven_turbo_v2_5' })
      });
      if (res.ok) {
        return {
          success: true,
          provider: 'ElevenLabs',
          mimeType: 'audio/mpeg',
          audioBuffer: Buffer.from(await res.arrayBuffer())
        };
      }
    }

    const edgeAudio = await this._synthesizeWithWorker(cleanText, voice || UNIFIED_VOICE, '+15%');
    if (edgeAudio) {
      return {
        success: true,
        provider: 'Edge-TTS',
        voice: voice || UNIFIED_VOICE,
        mimeType: 'audio/mpeg',
        audioBuffer: edgeAudio
      };
    }

    return {
      success: true,
      provider: 'Local-WAV-Fallback',
      mimeType: 'audio/wav',
      audioBuffer: this._createFallbackWav(cleanText.length)
    };
  }

  _synthesizeWithWorker(text, voice, rate) {
    return new Promise((resolve) => {
      try {
        const proc = this._ensureWorker();
        const id = crypto.randomBytes(6).toString('hex');
        const timer = setTimeout(() => {
          this.pending.delete(id);
          resolve(null);
        }, 12000);

        this.pending.set(id, (msg) => {
          clearTimeout(timer);
          if (msg.ok && msg.b64) {
            resolve(Buffer.from(msg.b64, 'base64'));
          } else {
            resolve(null);
          }
        });

        proc.stdin.write(JSON.stringify({ id, text, voice, rate }) + '\n');
      } catch {
        resolve(null);
      }
    });
  }

  async runVoiceDialogue({
    audioBuffer = null,
    mimeType = 'audio/webm',
    textQuery = '',
    screenImageBase64 = null,
    problemSlug,
    language = 'JAVA',
    code = '',
    errorMessage = '',
    mode = 'partner',
    userName = 'Developer',
    history = []
  }) {
    const firstName = extractFirstName(userName);
    let transcript = (textQuery || '').trim();
    let sttProvider = 'text-input';

    if (!transcript) {
      if (!audioBuffer || audioBuffer.length === 0) {
        throw new Error('Provide either audio or textQuery.');
      }
      const stt = await this.transcribeAudio({ buffer: audioBuffer, mimeType });
      transcript = stt.transcript;
      sttProvider = stt.provider;
    }

    const intervention = auraCognitiveEngine.evaluateIntervention({ mode, explicitRequest: true });

    const aiRes = await aiService.generateSocraticResponse({
      problemSlug,
      language,
      code,
      errorMessage,
      userQuery: transcript,
      history,
      mode,
      userName: firstName,
      screenImageBase64
    });

    const tts = await this.synthesizeSpeech({ text: aiRes.replyText });

    return {
      success: true,
      transcript,
      sttProvider,
      replyText: aiRes.replyText,
      aiProvider: aiRes.provider,
      modelUsed: aiRes.modelUsed,
      hasApiKey: aiRes.hasApiKey,
      intervention,
      ttsProvider: tts.provider,
      mimeType: tts.mimeType,
      audioBase64: tts.audioBuffer.toString('base64')
    };
  }

  _createFallbackWav(charCount) {
    const sampleRate = 16000;
    const numSamples = Math.floor(sampleRate * Math.min(2, Math.max(0.3, charCount * 0.01)));
    const dataSize = numSamples * 2;
    const buffer = Buffer.alloc(44 + dataSize);
    buffer.write('RIFF', 0);
    buffer.writeUInt32LE(36 + dataSize, 4);
    buffer.write('WAVE', 8);
    buffer.write('fmt ', 12);
    buffer.writeUInt32LE(16, 16);
    buffer.writeUInt16LE(1, 20);
    buffer.writeUInt16LE(1, 22);
    buffer.writeUInt32LE(sampleRate, 24);
    buffer.writeUInt32LE(sampleRate * 2, 28);
    buffer.writeUInt16LE(2, 32);
    buffer.writeUInt16LE(16, 34);
    buffer.write('data', 36);
    buffer.writeUInt32LE(dataSize, 40);
    return buffer;
  }
}

module.exports = new VoiceDialogueService();

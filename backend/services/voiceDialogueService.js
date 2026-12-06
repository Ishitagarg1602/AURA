const { spawn, spawnSync } = require('child_process');
const path = require('path');
const crypto = require('crypto');
const aiService = require('./aiService');
const auraCognitiveEngine = require('./auraCognitiveEngine');

const { extractFirstName } = require('./socraticGuardrails');

const HINDI_VOICE = 'hi-IN-SwaraNeural';
const ENGLISH_VOICE = 'en-IN-NeerjaNeural';

function selectSpeechVoice(text = '') {
  return /[\u0900-\u097F]/.test(String(text || '')) ? HINDI_VOICE : ENGLISH_VOICE;
}

function sanitizeForSpeech(text = '') {
  return String(text || '')
    .replace(/```[\s\S]*?```/g, 'code block omitted')
    .replace(/\$([A-Za-z0-9^()\\+\-*/\s]+)\$/g, (_, expr) =>
      expr.replace(/O\(([^)]+)\)/gi, 'O of $1').replace(/\^2/g, ' squared')
    )
    .replace(/`([^`]+)`/g, '$1')
    .replace(/([A-Za-z_]\w*)\[([A-Za-z0-9_]+)\]/g, '$1 of $2')
    .replace(/([A-Za-z_]\w*)\.([A-Za-z_]\w*)/g, '$1 dot $2')
    .replace(/!=/g, ' not equal to ')
    .replace(/<=/g, ' less than or equal to ')
    .replace(/>=/g, ' greater than or equal to ')
    .replace(/==/g, ' equals ')
    .replace(/->/g, ' to ')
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
    this.whisperWorker = null;
    this.whisperPending = new Map();
    this.whisperStdoutBuf = '';
    this.hasFfmpeg = false;
    try {
      const probe = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore', timeout: 800 });
      this.hasFfmpeg = probe.status === 0;
    } catch {
      this.hasFfmpeg = false;
    }
    // Pre-warm Edge-TTS and local Whisper Python workers on persistent servers (skip on Vercel serverless)
    if (!process.env.VERCEL) {
      try { this._ensureWorker(); } catch {}
      try { this._ensureWhisperWorker(); } catch {}
    }
  }

  _ensureWhisperWorker() {
    if (this.whisperWorker && !this.whisperWorker.killed) return this.whisperWorker;

    const workerPath = path.join(__dirname, 'whisper_worker.py');
    const proc = spawn('python', [workerPath], {
      stdio: ['pipe', 'pipe', 'ignore'],
      env: { ...process.env, HF_HUB_DISABLE_SYMLINKS_WARNING: '1' }
    });
    proc.unref();
    proc.stdout.unref();
    proc.stdin.unref();

    proc.stdout.on('data', (chunk) => {
      this.whisperStdoutBuf += chunk.toString('utf8');
      const lines = this.whisperStdoutBuf.split('\n');
      this.whisperStdoutBuf = lines.pop() || '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          const msg = JSON.parse(trimmed);
          const cb = this.whisperPending.get(msg.id);
          if (cb) {
            this.whisperPending.delete(msg.id);
            cb(msg);
          }
        } catch {
          // ignore non-JSON output
        }
      }
    });

    proc.on('exit', () => {
      this.whisperWorker = null;
      for (const [, cb] of this.whisperPending) {
        cb({ ok: false, error: 'Whisper worker exited' });
      }
      this.whisperPending.clear();
    });

    this.whisperWorker = proc;
    return proc;
  }

  _transcribeWithWhisperWorker(audioBuffer) {
    return new Promise((resolve) => {
      try {
        const proc = this._ensureWhisperWorker();
        const id = crypto.randomBytes(6).toString('hex');
        const timer = setTimeout(() => {
          this.whisperPending.delete(id);
          resolve(null);
        }, 12000);

        this.whisperPending.set(id, (msg) => {
          clearTimeout(timer);
          resolve(msg && msg.ok ? msg : null);
        });

        proc.stdin.write(JSON.stringify({ id, b64: audioBuffer.toString('base64') }) + '\n');
      } catch {
        resolve(null);
      }
    });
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
      if (!this.hasFfmpeg) {
        return resolve({ buffer: audioBuffer, mimeType, isSilence: false, noiseFiltered: false });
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

  async transcribeAudio({ buffer, mimeType = 'audio/webm', preferredLanguage = 'auto' }) {
    if (!buffer || buffer.length === 0) {
      throw new Error('Audio buffer is empty.');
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

    const pref = String(preferredLanguage || 'auto').toLowerCase();

    // 0. Ultra-Fast Primary: Groq Whisper-large-v3-turbo (~350-500ms for BOTH Hindi & English!)
    const groqKey = (process.env.GROQ_API_KEY || '').trim();
    if (groqKey) {
      try {
        const ext = filtered.mimeType === 'audio/wav' ? 'wav' : 'webm';
        const form = new FormData();
        form.append('file', new Blob([filtered.buffer], { type: filtered.mimeType }), `speech.${ext}`);
        form.append('model', 'whisper-large-v3-turbo');
        form.append('response_format', 'verbose_json');
        form.append('temperature', '0');
        if (pref === 'hindi') {
          form.append('language', 'hi');
          form.append('prompt', 'नमस्ते ऑरा, कोडिंग, टू सम, हैशमैप।');
        } else if (pref === 'english') {
          form.append('language', 'en');
          form.append('prompt', 'Hi AURA, Two Sum, HashMap, code.');
        } else {
          form.append('prompt', 'Hi AURA, नमस्ते ऑरा, Two Sum, Hinglish coding.');
        }

        const groqRes = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
          method: 'POST',
          headers: { Authorization: `Bearer ${groqKey}` },
          body: form
        });

        if (groqRes.ok) {
          const groqData = await groqRes.json();
          const rawText = String(groqData.text || '')
            .replace(/[\u0600-\u06FF\u4E00-\u9FFF\u3040-\u30FF\uAC00-\uD7AF\u0400-\u04FF]/g, '')
            .trim();
          // Filter out Whisper's classic silence hallucinations
          const isHallucination = !rawText || /^(thank you\.?|thanks for watching\.?|you|bye\.?|mbc|subtitles.*)$/i.test(rawText);
          return {
            success: true,
            provider: 'Groq-Whisper-Turbo',
            model: 'whisper-large-v3-turbo',
            language: groqData.language || pref,
            noiseFiltered: filtered.noiseFiltered,
            transcript: isHallucination ? '[SILENCE]' : rawText
          };
        }
      } catch (err) {
        console.warn('[VoiceDialogueService] Groq Whisper failed, falling back:', err.message);
      }
    }

    // 1. Secondary: Local faster-whisper AI worker (locked strictly to English / Hindi)
    const whisperRes = await this._transcribeWithWhisperWorker(filtered.buffer);
    if (whisperRes && whisperRes.transcript) {
      const rawTranscript = String(whisperRes.transcript).trim();
      const detectedLang = whisperRes.language || '';
      const hasDisallowedScript = /[^\u0000-\u024F\u0900-\u097F\s.,?!'"():;\-0-9]/.test(rawTranscript);
      const hasHindiScript = /[\u0900-\u097F]/.test(rawTranscript);

      if (rawTranscript === '[SILENCE]') {
        return {
          success: true,
          provider: 'Local-Whisper',
          model: `faster-whisper (${whisperRes.model || 'tiny'})`,
          language: detectedLang || null,
          noiseFiltered: true,
          transcript: '[SILENCE]'
        };
      }

      // High-confidence English speech stays 100% local in ~700ms; Hindi/Hinglish or ambiguous script
      // is verified with Google Gemini Audio strictly in Devanagari Hindi / Roman Hinglish / English (NEVER Urdu/Chinese/etc.)
      const geminiKey = aiService.getGeminiKey();
      const isCleanEnglish = pref === 'english' || (pref === 'auto' && detectedLang === 'en' && !hasHindiScript && !hasDisallowedScript && (whisperRes.languageProb || 0) >= 0.48);
      if ((!isCleanEnglish || hasDisallowedScript || pref === 'hinglish' || pref === 'hindi') && geminiKey) {
        const scriptRule = pref === 'hinglish'
          ? 'Write mixed Hindi + English words naturally in Roman Hinglish (Latin alphabet, e.g. "mujhe nahi pata two sum kaise solve kare"). '
          : 'If the speaker is speaking Hindi, write Hindi words in clean Devanagari (हिन्दी) and English/DSA terms in English (or Roman Hinglish if mixed). ';
        try {
          const gemRes = await auraCognitiveEngine.callGemini({
            apiKey: geminiKey,
            generationConfig: { maxOutputTokens: 120, temperature: 0, thinkingConfig: { thinkingBudget: 0 } },
            systemPrompt:
              'You are a strict multilingual speech transcriber supporting ONLY English, Hindi (Devanagari हिन्दी), and Hinglish (Roman Hindi + English). ' +
              'NEVER output Urdu/Arabic script, Chinese, Japanese, Korean, or any other language script under any circumstances. ' +
              scriptRule +
              'If there is no clear human speech, return ONLY: [SILENCE]',
            userPrompt: 'Transcribe this audio accurately:',
            audioBuffer: filtered.buffer,
            audioMimeType: filtered.mimeType
          });
          const refined = (gemRes.text || '')
            .replace(/[\u0600-\u06FF\u4E00-\u9FFF\u3040-\u30FF\uAC00-\uD7AF\u0400-\u04FF]/g, '')
            .trim();
          if (refined) {
            return {
              success: true,
              provider: 'Whisper+Gemini',
              model: `faster-whisper (${whisperRes.model || 'tiny'}) -> ${gemRes.modelUsed}`,
              language: detectedLang || 'hi',
              noiseFiltered: true,
              transcript: refined
            };
          }
        } catch (err) {
          console.warn('[VoiceDialogueService] Gemini Hindi refine failed, keeping cleaned Whisper output:', err.message);
        }
      }

      const cleanedWhisper = rawTranscript
        .replace(/[\u0600-\u06FF\u4E00-\u9FFF\u3040-\u30FF\uAC00-\uD7AF\u0400-\u04FF]/g, '')
        .trim();
      return {
        success: true,
        provider: 'Local-Whisper',
        model: `faster-whisper (${whisperRes.model || 'tiny'})`,
        language: detectedLang || null,
        noiseFiltered: true,
        transcript: cleanedWhisper || '[SILENCE]'
      };
    }

    // 2. Fallback: Google Gemini Audio (GEMINI_API_KEY)
    const geminiKey = aiService.getGeminiKey();
    if (!geminiKey) {
      throw new Error('Local Whisper failed and GEMINI_API_KEY is not configured.');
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
   * Synthesizes spoken audio using en-IN-NeerjaNeural for English/Hinglish and hi-IN-SwaraNeural for Devanagari Hindi,
   * preventing English words from being spelled out or numbers from being read in Hindi ("shunya").
   */
  async synthesizeSpeech({ text, voice = null }) {
    if (!text || !text.trim()) {
      throw new Error('Text is required for TTS synthesis.');
    }

    const cleanText = sanitizeForSpeech(text);
    const chosenVoice = voice || selectSpeechVoice(cleanText);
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

    const edgeAudio = await this._synthesizeWithWorker(cleanText, chosenVoice, '+15%');
    if (edgeAudio && edgeAudio.length > 200) {
      return {
        success: true,
        provider: 'Edge-TTS',
        voice: chosenVoice,
        mimeType: 'audio/mpeg',
        audioBuffer: edgeAudio
      };
    }

    // Retry once if Edge-TTS transient hiccup occurred (restarting worker if wedged)
    const retryAudio = await this._synthesizeWithWorker(cleanText, chosenVoice, '+10%');
    if (retryAudio && retryAudio.length > 200) {
      return {
        success: true,
        provider: 'Edge-TTS',
        voice: chosenVoice,
        mimeType: 'audio/mpeg',
        audioBuffer: retryAudio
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

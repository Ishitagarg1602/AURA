const WebSocket = require('ws');
const { URL } = require('url');
const aiService = require('../services/aiService');
const voiceDialogueService = require('../services/voiceDialogueService');
const iiaAstEngine = require('../services/iiaAstEngine');
const auraCognitiveEngine = require('../services/auraCognitiveEngine');
const problemStore = require('../models/ProblemStore');
const submissionStore = require('../models/SubmissionStore');
const userStore = require('../models/UserStore');
const { preprocessCompilerError } = require('../services/contextPreprocessor');
const {
  extractFirstName,
  buildSocraticSystemPrompt,
  enforceSocraticOutput,
  isSimpleGreeting,
  isScreenOrCodeCheckRequest
} = require('../services/socraticGuardrails');

function buildProgressSummary(userId = 'guest_user') {
  const graph = auraCognitiveEngine.getSkillGraph(userId);
  const subs = (submissionStore.submissions || []).filter(s => s.userId === userId).slice(0, 5);
  const allProblems = problemStore.getAllProblems();

  const masteryLine = Object.entries(graph.topics)
    .map(([topic, s]) => `${topic}: ${Math.round(s.mastery * 100)}%`)
    .join(', ');

  const weakTopics = graph.recommendedTopics.map(r => r.topic);
  const weakTopicsLine = graph.recommendedTopics
    .map(r => `${r.topic} (${Math.round(r.mastery * 100)}% mastery, ${r.retentionRisk} risk)`)
    .join('; ');

  const suggested = allProblems
    .filter(p => weakTopics.some(wt => (p.tags || []).some(t => t.toLowerCase().includes(wt.toLowerCase().split(' ')[0]))))
    .slice(0, 3);
  const fallbackSuggested = suggested.length > 0 ? suggested : allProblems.slice(0, 3);

  return {
    recentSubmissionsCount: subs.length,
    masteryLine,
    weakTopicsLine,
    suggestedProblemsLine: fallbackSuggested.map(p => `"${p.title}" (${p.difficulty}, slug: ${p.slug})`).join(' | ')
  };
}

function initLiveVoiceServer(httpServer) {
  const wss = new WebSocket.Server({ noServer: true });

  httpServer.on('upgrade', (request, socket, head) => {
    try {
      const parsedUrl = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
      if (parsedUrl.pathname.startsWith('/aura-live')) {
        wss.handleUpgrade(request, socket, head, (ws) => {
          wss.emit('connection', ws, request);
        });
      }
    } catch (err) {
      console.warn('[LiveVoice Upgrade Error]', err.message);
    }
  });

  wss.on('connection', (ws) => {
    ws.activeTurnId = 0;
    ws.callHistory = [];
    ws.lastUserId = null;

    const send = (obj) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(obj));
      }
    };

    send({ type: 'ready', message: 'Connected to AURA Live Voice Call' });

    ws.on('message', async (raw) => {
      let msg;
      try { msg = JSON.parse(raw.toString()); } catch { return; }

      if (msg.type === 'barge_in') {
        ws.activeTurnId += 1;
        send({ type: 'barge_in_ack', turnId: ws.activeTurnId });
        return;
      }

      if (msg.type === 'reset_call') {
        ws.activeTurnId += 1;
        ws.callHistory = [];
        ws.lastUserId = null;
        send({ type: 'call_reset' });
        return;
      }

      if (msg.type !== 'turn' && msg.type !== 'screen_snapshot') return;

      const turnId = ++ws.activeTurnId;
      const isCancelled = () => ws.readyState !== WebSocket.OPEN || ws.activeTurnId !== turnId;

      try {
        const geminiKey = aiService.getGeminiKey();
        const userId = msg.userId || 'guest_user';
        if (ws.lastUserId && ws.lastUserId !== userId) {
          ws.callHistory = [];
        }
        ws.lastUserId = userId;
        const storedUser = userId !== 'guest_user' ? userStore.findById(userId) : null;
        const userName = extractFirstName(msg.userName || storedUser?.fullName || 'Developer');
        const progressSummary = buildProgressSummary(userId);
        let userText = (msg.text || '').trim();
        let audioBuffer = null;

        if (msg.audioBase64) {
          const cleanB64 = String(msg.audioBase64).replace(/^data:[^,]+,/, '');
          audioBuffer = Buffer.from(cleanB64, 'base64');
        }

        if (!userText && (!audioBuffer || audioBuffer.length < 900)) {
          if (audioBuffer) send({ type: 'silence_ignored', turnId });
          return;
        }

        // If raw audio arrived without text, transcribe first with Gemini Audio (English/Hindi/Hinglish)
        if (audioBuffer && audioBuffer.length > 0 && !userText && geminiKey) {
          const stt = await voiceDialogueService.transcribeAudio({
            buffer: audioBuffer,
            mimeType: msg.mimeType || 'audio/webm'
          });
          if (isCancelled()) return;
          userText = (stt.transcript || '').trim();
          if (!userText || userText === '[SILENCE]' || userText.length < 2) {
            send({ type: 'silence_ignored', turnId });
            return;
          }
          send({ type: 'transcript', turnId, text: userText });
        }

        if (/^(stop|ruko|wait|hold on|be quiet|shut up|chup)\.?$/i.test(userText)) {
          ws.activeTurnId += 1;
          send({ type: 'barge_in_ack', turnId: ws.activeTurnId });
          return;
        }

        const checkingWork = !!msg.screenImageBase64 || isScreenOrCodeCheckRequest(userText);

        // On-demand screen capture: if user asked to look at their screen/code and screen access is available,
        // grab 1 single snapshot right now instead of watching continuously!
        if (checkingWork && !msg.screenImageBase64 && msg.screenAvailable && msg.type === 'turn') {
          send({ type: 'request_screen_snapshot', turnId, text: userText });
          return;
        }

        let iiaSummary = null;
        if (checkingWork && msg.code) {
          const iia = await iiaAstEngine.analyze({
            code: msg.code || '',
            language: msg.language || 'JAVA',
            statedPlan: userText
          });
          if (isCancelled()) return;
          send({ type: 'iia_update', turnId, iia });
          iiaSummary = {
            maxLoopDepth: iia.astMetrics.maxLoopDepth,
            dataStructures: iia.astMetrics.dataStructuresDetected,
            recursionDetected: iia.astMetrics.recursionDetected,
            aligned: iia.aligned,
            alignmentScore: iia.alignmentScore,
            mismatches: iia.mismatches
          };
        }

        ws.callHistory.push({ sender: 'user', text: userText });

        let sentenceBuffer = '';
        let seq = 0;
        let ttsChain = Promise.resolve();

        // Always use ONE unified bilingual voice (hi-IN-SwaraNeural) so AURA never switches voices!
        const enqueueSentenceTts = (sentenceText) => {
          const cleaned = sentenceText.trim();
          if (!cleaned || isCancelled()) return;
          const currentSeq = seq++;

          ttsChain = ttsChain.then(async () => {
            if (isCancelled()) return;
            const tts = await voiceDialogueService.synthesizeSpeech({ text: cleaned });
            if (isCancelled()) return;
            send({
              type: 'ai_sentence',
              turnId,
              seq: currentSeq,
              text: cleaned,
              mimeType: tts.mimeType,
              audioBase64: tts.audioBuffer.toString('base64'),
              ttsProvider: tts.provider
            });
          }).catch(() => {});
        };

        await aiService.streamSocraticResponse({
          problemSlug: msg.problemSlug || 'two-sum',
          language: msg.language || 'JAVA',
          code: checkingWork ? (msg.code || '') : '',
          errorMessage: checkingWork ? (msg.errorMessage || '') : '',
          userQuery: userText,
          history: ws.callHistory.slice(-8),
          userName,
          screenImageBase64: msg.screenImageBase64 || null,
          iiaSummary,
          progressSummary,
          isCheckingWork: checkingWork,
          generationConfig: { maxOutputTokens: 220, temperature: 0.6, thinkingConfig: { thinkingBudget: 0 } },
          onMeta: (meta) => { if (!isCancelled()) send({ type: 'ai_meta', turnId, ...meta }); },
          onToken: (delta) => {
            if (isCancelled()) return;
            send({ type: 'ai_text_delta', turnId, delta });
            sentenceBuffer += delta;
            const match = sentenceBuffer.match(/^([\s\S]{18,}?[.!?](?:\s|$)|[\s\S]{25,}?\n)/);
            if (match) {
              const sentence = match[1];
              sentenceBuffer = sentenceBuffer.slice(sentence.length);
              enqueueSentenceTts(sentence);
            }
          },
          onDone: async (finalPayload) => {
            if (isCancelled()) return;
            if (sentenceBuffer.trim()) {
              enqueueSentenceTts(sentenceBuffer);
              sentenceBuffer = '';
            }
            await ttsChain;
            if (isCancelled()) return;
            const fullText = (finalPayload && finalPayload.fullText) || '';
            if (fullText) {
              ws.callHistory.push({ sender: 'ai', text: fullText });
              ws.callHistory = ws.callHistory.slice(-16);
            }
            send({ type: 'ai_turn_done', turnId, fullText });
          }
        });
      } catch (err) {
        if (!isCancelled()) {
          send({ type: 'error', turnId, error: err.message || 'Live voice turn failed' });
        }
      }
    });
  });

  console.log('📞 AURA Full-Duplex Live Voice Call WebSocket mounted on "/aura-live"');
  return wss;
}

module.exports = { initLiveVoiceServer };

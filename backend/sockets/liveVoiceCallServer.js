const WebSocket = require('ws');
const { URL } = require('url');
const aiService = require('../services/aiService');
const voiceDialogueService = require('../services/voiceDialogueService');
const iiaAstEngine = require('../services/iiaAstEngine');
const auraCognitiveEngine = require('../services/auraCognitiveEngine');
const hintLadderService = require('../services/hintLadderService');
const problemStore = require('../models/ProblemStore');
const submissionStore = require('../models/SubmissionStore');
const userStore = require('../models/UserStore');
const { preprocessCompilerError } = require('../services/contextPreprocessor');
const {
  extractFirstName,
  buildSocraticSystemPrompt,
  enforceSocraticOutput,
  isSimpleGreeting,
  isScreenOrCodeCheckRequest,
  isHintSeekingQuery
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
    suggestedProblemsLine: fallbackSuggested.map(p => `Question ${p.questionNumber || '?'}: "${p.title}" (${p.difficulty}, slug: ${p.slug})`).join(' | ')
  };
}

function initLiveVoiceServer(httpServer) {
  const wss = new WebSocket.Server({ noServer: true });

  httpServer.on('upgrade', (request, socket, head) => {
    socket.on('error', () => {});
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
    ws.on('error', () => {});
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

        // Local Whisper AI STT -> Streaming Google Gemini -> Parallel Edge-TTS
        if (audioBuffer && audioBuffer.length > 0 && !userText) {
          const stt = await voiceDialogueService.transcribeAudio({
            buffer: audioBuffer,
            mimeType: msg.mimeType || 'audio/webm',
            preferredLanguage: msg.preferredLanguage || 'auto'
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

        // Penalize Independence Score ONLY when user explicitly asks for a hint on an unsolved problem
        const targetSlug = msg.problemSlug || 'two-sum';
        const alreadySolved = submissionStore.getSubmissionsByProblem(targetSlug, userId).some(s => s.verdict === 'ACCEPTED');
        if (!alreadySolved && isHintSeekingQuery(userText)) {
          try {
            const voicePenalty = await hintLadderService.recordAiHintPenalty({
              userId,
              problemSlug: targetSlug,
              source: 'voice',
              userQuery: userText
            });
            if (!isCancelled()) {
              send({ type: 'hint_penalty', turnId, ...voicePenalty });
            }
          } catch {}
        }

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
          preferredLanguage: msg.preferredLanguage || 'auto',
          generationConfig: { maxOutputTokens: 220, temperature: 0.6, thinkingConfig: { thinkingBudget: 0 } },
          onMeta: (meta) => { if (!isCancelled()) send({ type: 'ai_meta', turnId, ...meta }); },
          onToken: (delta) => {
            if (isCancelled()) return;
            send({ type: 'ai_text_delta', turnId, delta });
          },
          onDone: async (finalPayload) => {
            if (isCancelled()) return;
            const fullText = (finalPayload && finalPayload.fullText) || '';
            if (fullText) {
              ws.callHistory.push({ sender: 'ai', text: fullText });
              ws.callHistory = ws.callHistory.slice(-16);

              // Synthesize ONE single unified voice clip for the entire reply so voices never overlap
              const tts = await voiceDialogueService.synthesizeSpeech({ text: fullText });
              if (isCancelled()) return;
              const hasRealAudio = tts && tts.provider !== 'Local-WAV-Fallback' && tts.audioBuffer && tts.audioBuffer.length > 200;
              send({
                type: 'ai_sentence',
                turnId,
                seq: 0,
                text: fullText,
                mimeType: hasRealAudio ? tts.mimeType : null,
                audioBase64: hasRealAudio ? tts.audioBuffer.toString('base64') : null,
                ttsProvider: tts?.provider || 'Browser-Fallback'
              });
            }
            if (!isCancelled()) {
              send({ type: 'ai_turn_done', turnId, fullText });
            }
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

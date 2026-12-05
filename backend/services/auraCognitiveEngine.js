const { GoogleGenerativeAI } = require('@google/generative-ai');
const problemStore = require('../models/ProblemStore');

const GEMINI_MODELS = ['gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-flash-latest'];

class AuraCognitiveEngine {
  constructor() {
    this.skillGraphs = new Map();
    this.sessionContexts = new Map();
  }

  getModes() {
    return {
      partner: 'Conversational peer mentoring; asks clarifying questions and guides step-by-step.',
      socratic: 'Strict Socratic ladder; never gives code outright, escalates hints gradually.',
      debug: 'Focuses on pinpointing syntax, runtime, logical, or complexity bugs via guiding questions.',
      interview: 'Strict interviewer mode; minimal unprompted hints, checks edge cases & complexity.',
      focus: 'Quiet mode; speaks only on explicit request or high-severity mismatch.',
      group: 'Multiplayer facilitator tracking multiple participants and comparing trade-offs.',
      debate: 'Challenges the user to defend time/space complexity and trade-offs.',
      test: 'Assesses readiness on weak topics from the longitudinal skill graph.'
    };
  }

  /**
   * Intelligent Intervention Policy from AURA spec:
   * InterventionValue = (Severity * Confidence * LearningValue * Stuckness) - InterruptionCost
   */
  evaluateIntervention({
    severity = 0.5,
    confidence = 0.7,
    learningValue = 0.7,
    stuckness = 0.5,
    isUserTypingOrSpeaking = false,
    mode = 'partner',
    explicitRequest = false
  }) {
    if (explicitRequest) {
      return { decision: 'SPEAK', interventionValue: 1, reason: 'User explicitly addressed AURA.' };
    }
    if (mode === 'focus' && severity < 0.85) {
      return { decision: 'SILENT', interventionValue: 0, reason: 'Focus mode suppresses low/medium interruptions.' };
    }

    const interruptionCost = isUserTypingOrSpeaking ? 0.35 : 0.12;
    const rawValue = (severity * confidence * learningValue * stuckness) - interruptionCost;
    const interventionValue = Number(rawValue.toFixed(3));

    let decision = 'SILENT';
    if (interventionValue >= 0.35) decision = 'INTERVENE';
    else if (interventionValue >= 0.18) decision = 'HINT';
    else if (interventionValue >= 0.05) decision = 'ASK';

    return {
      decision,
      interventionValue,
      reason: decision === 'SILENT'
        ? 'Interruption cost outweighs pedagogical value right now.'
        : `Pedagogical value (${interventionValue}) justifies ${decision.toLowerCase()}.`
    };
  }

  /**
   * Updates unified CodingContext (Observe -> Interpret -> Update State).
   */
  updateCodingContext(userId = 'guest_user', patch = {}) {
    const prev = this.sessionContexts.get(userId) || {
      mode: 'partner',
      problem: {},
      code: {},
      execution: {},
      humanReasoning: { hypotheses: [] },
      updatedAt: new Date().toISOString()
    };

    const next = {
      ...prev,
      ...patch,
      problem: { ...prev.problem, ...(patch.problem || {}) },
      code: { ...prev.code, ...(patch.code || {}) },
      execution: { ...prev.execution, ...(patch.execution || {}) },
      humanReasoning: { ...prev.humanReasoning, ...(patch.humanReasoning || {}) },
      updatedAt: new Date().toISOString()
    };
    this.sessionContexts.set(userId, next);
    return next;
  }

  getSkillGraph(userId = 'guest_user') {
    if (!this.skillGraphs.has(userId)) {
      this.skillGraphs.set(userId, {
        userId,
        topics: {
          Arrays: { mastery: 0.72, attempts: 5, independentSolves: 4, retentionRisk: 'low', lastPracticed: new Date().toISOString() },
          HashMap: { mastery: 0.65, attempts: 3, independentSolves: 2, retentionRisk: 'medium', lastPracticed: new Date().toISOString() },
          Graphs: { mastery: 0.25, attempts: 1, independentSolves: 0, retentionRisk: 'high', lastPracticed: null },
          'Dynamic Programming': { mastery: 0.20, attempts: 0, independentSolves: 0, retentionRisk: 'high', lastPracticed: null }
        },
        misconceptions: []
      });
    }
    const graph = this.skillGraphs.get(userId);
    const recommendedTopics = Object.entries(graph.topics)
      .sort((a, b) => a[1].mastery - b[1].mastery)
      .slice(0, 2)
      .map(([topic, stats]) => ({ topic, ...stats }));

    return { ...graph, recommendedTopics };
  }

  recordOutcome(userId = 'guest_user', { topic = 'General', solved = false, independent = true, misconception = null }) {
    const graph = this.getSkillGraph(userId);
    const current = graph.topics[topic] || {
      mastery: 0.4,
      attempts: 0,
      independentSolves: 0,
      retentionRisk: 'medium',
      lastPracticed: null
    };

    current.attempts += 1;
    if (solved && independent) current.independentSolves += 1;
    const delta = solved ? (independent ? 0.12 : 0.05) : -0.04;
    current.mastery = Number(Math.max(0.05, Math.min(0.99, current.mastery + delta)).toFixed(2));
    current.retentionRisk = current.mastery >= 0.75 ? 'low' : current.mastery >= 0.45 ? 'medium' : 'high';
    current.lastPracticed = new Date().toISOString();
    graph.topics[topic] = current;

    if (misconception) {
      graph.misconceptions.unshift({ topic, misconception, timestamp: new Date().toISOString() });
      graph.misconceptions = graph.misconceptions.slice(0, 20);
    }
    this.skillGraphs.set(userId, graph);
    return this.getSkillGraph(userId);
  }

  /**
   * Runs Gemini multimodal reasoning over screen + code + voice/text.
   */
  async callGemini({ apiKey, systemPrompt, userPrompt, screenImageBase64 = null, audioBuffer = null, audioMimeType = 'audio/webm', generationConfig = null }) {
    const genAI = new GoogleGenerativeAI(apiKey);
    const parts = [{ text: `${systemPrompt}\n\n${userPrompt}` }];

    if (screenImageBase64) {
      const cleanImg = screenImageBase64.replace(/^data:image\/\w+;base64,/, '');
      const mimeMatch = screenImageBase64.match(/^data:(image\/\w+);base64,/);
      parts.push({
        inlineData: {
          mimeType: mimeMatch ? mimeMatch[1] : 'image/jpeg',
          data: cleanImg
        }
      });
    }

    if (audioBuffer && audioBuffer.length > 0) {
      parts.push({
        inlineData: {
          mimeType: audioMimeType || 'audio/webm',
          data: audioBuffer.toString('base64')
        }
      });
    }

    let lastErr = null;
    for (const modelName of GEMINI_MODELS) {
      try {
        const modelOpts = generationConfig ? { model: modelName, generationConfig } : { model: modelName };
        const model = genAI.getGenerativeModel(modelOpts);
        const result = await model.generateContent(parts);
        return { text: result.response.text(), modelUsed: `Gemini (${modelName})` };
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error('Gemini generation failed');
  }

  async *streamGemini({ apiKey, systemPrompt, userPrompt, screenImageBase64 = null, generationConfig = null }) {
    const genAI = new GoogleGenerativeAI(apiKey);
    const parts = [{ text: `${systemPrompt}\n\n${userPrompt}` }];

    if (screenImageBase64) {
      const cleanImg = screenImageBase64.replace(/^data:image\/\w+;base64,/, '');
      const mimeMatch = screenImageBase64.match(/^data:(image\/\w+);base64,/);
      parts.push({
        inlineData: {
          mimeType: mimeMatch ? mimeMatch[1] : 'image/jpeg',
          data: cleanImg
        }
      });
    }

    let lastErr = null;
    for (const modelName of GEMINI_MODELS) {
      try {
        const modelOpts = generationConfig ? { model: modelName, generationConfig } : { model: modelName };
        const model = genAI.getGenerativeModel(modelOpts);
        const streamResult = await model.generateContentStream(parts);
        for await (const chunk of streamResult.stream) {
          const text = chunk.text();
          if (text) yield { text, modelUsed: `Gemini (${modelName})` };
        }
        return;
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error('Gemini streaming failed');
  }
}

module.exports = new AuraCognitiveEngine();

const fs = require('fs');
const path = require('path');
const problemStore = require('../models/ProblemStore');
const { preprocessCompilerError } = require('./contextPreprocessor');
const { detectSolutionRequest, buildHintLadderRedirect, isSimpleGreeting, isScreenOrCodeCheckRequest, detectUserLanguage, buildSocraticSystemPrompt, enforceSocraticOutput, extractFirstName } = require('./socraticGuardrails');
const auraCognitiveEngine = require('./auraCognitiveEngine');

class AIService {
  constructor() {
    this.runtimeGeminiKey = process.env.GEMINI_API_KEY || '';
  }

  setApiKey(key) {
    if (typeof key === 'string' && key.trim()) {
      this.runtimeGeminiKey = key.trim();
      process.env.GEMINI_API_KEY = this.runtimeGeminiKey;
      this.persistApiKey(this.runtimeGeminiKey);
    }
  }

  getApiKey() {
    return this.runtimeGeminiKey || process.env.GEMINI_API_KEY || '';
  }

  getGeminiKey(overrideKey) {
    if (overrideKey && overrideKey.trim()) return overrideKey.trim();
    return this.getApiKey();
  }

  persistApiKey(key) {
    try {
      const envPath = path.join(__dirname, '..', '..', '.env');
      let content = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf8') : '';
      if (content.includes('GEMINI_API_KEY=')) {
        content = content.replace(/GEMINI_API_KEY=.*/g, `GEMINI_API_KEY=${key}`);
      } else {
        content += `\nGEMINI_API_KEY=${key}\n`;
      }
      fs.writeFileSync(envPath, content, 'utf8');
    } catch (err) {
      console.warn('[AI Service] Failed to persist GEMINI_API_KEY to .env:', err.message);
    }
  }

  _buildPromptContext({
    problem,
    problemSlug,
    language,
    code,
    errorMessage,
    userQuery,
    history,
    userName = 'Developer',
    screenImageBase64 = null,
    iiaSummary = null,
    progressSummary = null,
    isCheckingWork = false,
    preferredLanguage = 'auto'
  }) {
    const firstName = extractFirstName(userName);
    const cleanedErrorInfo = preprocessCompilerError(errorMessage, language, { userCode: code });
    const userRequestedDump = detectSolutionRequest(userQuery);
    const isGreeting = isSimpleGreeting(userQuery);
    const checking = isCheckingWork || !!screenImageBase64 || isScreenOrCodeCheckRequest(userQuery);
    const systemPrompt = buildSocraticSystemPrompt({
      problem,
      problemSlug,
      language,
      cleanedErrorInfo,
      userRequestedDump,
      userName: firstName,
      hasScreenImage: !!screenImageBase64,
      iiaSummary,
      isGreeting,
      progressSummary,
      isCheckingWork: checking
    });

    const recentHistory = (history || [])
      .slice(-6)
      .filter(m => m && m.text)
      .map(m => `${(m.sender === 'user' || m.role === 'user') ? firstName : 'AURA'}: ${m.text.slice(0, 450)}`)
      .join('\n');

    const parts = [];
    if (recentHistory) parts.push(`[Recent Conversation]:\n${recentHistory}`);
    if (checking && code && code.trim()) {
      const pruned = code.length > 2500 ? code.slice(0, 2500) + '\n// ...[truncated]' : code;
      parts.push(`[Editor Code (${language})]:\n\`\`\`${String(language || 'java').toLowerCase()}\n${pruned}\n\`\`\``);
    }
    if (checking && cleanedErrorInfo.hasError) {
      parts.push(`[Mapped Compiler/Runtime Error]:\n${cleanedErrorInfo.cleanedError}`);
    }
    const targetLang = detectUserLanguage(userQuery, preferredLanguage);
    let langDirective = `[STRICT LANGUAGE FOR THIS REPLY]: ${firstName} chose ENGLISH. Reply 100% in ENGLISH ONLY (no Hindi/Hinglish words).`;
    if (targetLang === 'hindi') {
      langDirective = `[STRICT LANGUAGE FOR THIS REPLY]: ${firstName} spoke HINDI. Reply in natural Hindi (Devanagari script हिन्दी + English DSA terms).`;
    } else if (targetLang === 'hinglish') {
      langDirective = `[STRICT LANGUAGE FOR THIS REPLY]: ${firstName} spoke/selected HINGLISH. Reply in natural friendly HINGLISH written in Roman script + English DSA terms (e.g., "Bilkul sahi socha! Ab HashMap mein complement check karo.").`;
    }
    parts.push(`[${firstName} Says]: ${userQuery || 'Hi AURA'}\n${langDirective}`);

    return {
      systemPrompt,
      userPrompt: parts.join('\n\n'),
      cleanedErrorInfo,
      userRequestedDump,
      targetLang
    };
  }

  async generateSocraticResponse({
    problemSlug,
    language = 'JAVA',
    code = '',
    errorMessage = '',
    userQuery = '',
    history = [],
    apiKey = null,
    mode = 'partner',
    userName = 'Developer',
    screenImageBase64 = null,
    iiaSummary = null,
    progressSummary = null,
    isCheckingWork = false,
    preferredLanguage = 'auto'
  }) {
    const firstName = extractFirstName(userName);
    const problem = problemStore.getProblemBySlug(problemSlug) || { title: problemSlug || 'Coding Challenge', difficulty: 'Medium' };
    const { systemPrompt, userPrompt, cleanedErrorInfo, userRequestedDump, targetLang } = this._buildPromptContext({
      problem, problemSlug, language, code, errorMessage, userQuery, history, userName: firstName, screenImageBase64, iiaSummary, progressSummary, isCheckingWork, preferredLanguage
    });

    if (userRequestedDump) {
      const redirectText = buildHintLadderRedirect({ userName: firstName, targetLang, userQuery });
      return {
        success: true,
        replyText: redirectText,
        guardrailTriggered: true,
        modelUsed: 'AURA-Socratic-Guardrail',
        provider: 'Guardrail',
        hasApiKey: !!this.getGeminiKey(apiKey),
        cleanedErrorInfo,
        mode,
        problemTitle: problem.title,
        timestamp: new Date().toISOString()
      };
    }

    auraCognitiveEngine.updateCodingContext(firstName, {
      mode,
      problem: { title: problem.title, slug: problemSlug },
      code: { language, currentText: code }
    });

    const geminiKey = this.getGeminiKey(apiKey);
    if (geminiKey) {
      try {
        const res = await auraCognitiveEngine.callGemini({
          apiKey: geminiKey,
          systemPrompt,
          userPrompt,
          screenImageBase64
        });
        const enforced = enforceSocraticOutput(res.text, { problemTitle: problem.title });
        return {
          success: true,
          replyText: enforced.text,
          guardrailTriggered: enforced.guardrailTriggered || userRequestedDump,
          modelUsed: res.modelUsed,
          provider: 'Gemini',
          hasApiKey: true,
          cleanedErrorInfo,
          mode,
          problemTitle: problem.title,
          timestamp: new Date().toISOString()
        };
      } catch (err) {
        console.warn('[AI Service] Gemini call failed:', err.message);
      }
    }

    const fallbackText = this.generateFallbackSocraticResponse({
      problem, language, errorMessage: cleanedErrorInfo.cleanedError || errorMessage,
      cleanedErrorInfo, userQuery, history, userRequestedDump, userName: firstName, hasScreenImage: !!screenImageBase64
    });

    return {
      success: true,
      replyText: fallbackText,
      modelUsed: 'AURA-Local-Fallback (Add GEMINI_API_KEY for live AI)',
      provider: 'Fallback',
      hasApiKey: !!geminiKey,
      cleanedErrorInfo,
      guardrailTriggered: userRequestedDump,
      mode,
      problemTitle: problem.title,
      timestamp: new Date().toISOString()
    };
  }

  async streamSocraticResponse({
    problemSlug,
    language = 'JAVA',
    code = '',
    errorMessage = '',
    userQuery = '',
    history = [],
    apiKey = null,
    mode = 'partner',
    userName = 'Developer',
    screenImageBase64 = null,
    iiaSummary = null,
    progressSummary = null,
    isCheckingWork = false,
    preferredLanguage = 'auto',
    generationConfig = null,
    onMeta = () => {},
    onToken = () => {},
    onDone = () => {}
  }) {
    const firstName = extractFirstName(userName);
    const problem = problemStore.getProblemBySlug(problemSlug) || { title: problemSlug || 'Coding Challenge', difficulty: 'Medium' };
    const { systemPrompt, userPrompt, cleanedErrorInfo, userRequestedDump, targetLang } = this._buildPromptContext({
      problem, problemSlug, language, code, errorMessage, userQuery, history, userName: firstName, screenImageBase64, iiaSummary, progressSummary, isCheckingWork, preferredLanguage
    });

    if (userRequestedDump) {
      const redirectText = buildHintLadderRedirect({ userName: firstName, targetLang, userQuery });
      onMeta({ provider: 'Guardrail', modelUsed: 'AURA-Socratic-Guardrail', cleanedErrorInfo, mode });
      onToken(redirectText);
      const finalPayload = {
        success: true,
        fullText: redirectText,
        provider: 'Guardrail',
        modelUsed: 'AURA-Socratic-Guardrail',
        cleanedErrorInfo,
        guardrailTriggered: true,
        userRequestedDump: true,
        mode,
        problemTitle: problem.title,
        timestamp: new Date().toISOString()
      };
      onDone(finalPayload);
      return finalPayload;
    }

    const geminiKey = this.getGeminiKey(apiKey);
    const groqKey = (process.env.GROQ_API_KEY || '').trim();

    // Ultra-fast Groq streaming path for text/voice turns without screen image (~300-600ms total!)
    if (groqKey && !screenImageBase64) {
      try {
        const groqRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${groqKey}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            model: 'openai/gpt-oss-20b',
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userPrompt }
            ],
            max_tokens: (generationConfig && generationConfig.maxOutputTokens) || 260,
            temperature: (generationConfig && typeof generationConfig.temperature === 'number') ? generationConfig.temperature : 0.6,
            reasoning_effort: 'low',
            stream: true
          })
        });

        if (groqRes.ok && groqRes.body) {
          let fullText = '';
          onMeta({ provider: 'Groq', modelUsed: 'Groq (openai/gpt-oss-20b)', cleanedErrorInfo, mode });

          const reader = groqRes.body.getReader();
          const decoder = new TextDecoder();
          let sseBuf = '';
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            sseBuf += decoder.decode(value, { stream: true });
            const lines = sseBuf.split('\n');
            sseBuf = lines.pop() || '';
            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed.startsWith('data:')) continue;
              const payload = trimmed.slice(5).trim();
              if (payload === '[DONE]') continue;
              try {
                const parsed = JSON.parse(payload);
                const delta = parsed.choices?.[0]?.delta?.content;
                if (delta) {
                  fullText += delta;
                  onToken(delta);
                }
              } catch {}
            }
          }

          if (fullText.trim()) {
            const enforced = enforceSocraticOutput(fullText, { problemTitle: problem.title });
            const finalPayload = {
              success: true,
              fullText: enforced.text,
              provider: 'Groq',
              modelUsed: 'Groq (openai/gpt-oss-20b)',
              hasApiKey: true,
              socraticEnforced: enforced.filtered,
              cleanedErrorInfo,
              userRequestedDump,
              mode,
              problemTitle: problem.title,
              timestamp: new Date().toISOString()
            };
            onDone(finalPayload);
            return finalPayload;
          }
        }
      } catch (err) {
        console.warn('[AI Service] Groq stream failed, falling back to Gemini:', err.message);
      }
    }

    if (geminiKey) {
      try {
        let fullText = '';
        let modelUsed = 'Gemini';
        let metaSent = false;

        for await (const chunk of auraCognitiveEngine.streamGemini({ apiKey: geminiKey, systemPrompt, userPrompt, screenImageBase64, generationConfig })) {
          if (!metaSent) {
            modelUsed = chunk.modelUsed;
            onMeta({ provider: 'Gemini', modelUsed, cleanedErrorInfo, mode });
            metaSent = true;
          }
          fullText += chunk.text;
          onToken(chunk.text);
        }

        const enforced = enforceSocraticOutput(fullText, { problemTitle: problem.title });
        const finalPayload = {
          success: true,
          fullText: enforced.text,
          provider: 'Gemini',
          modelUsed,
          cleanedErrorInfo,
          guardrailTriggered: enforced.guardrailTriggered || userRequestedDump,
          mode
        };
        onDone(finalPayload);
        return finalPayload;
      } catch (err) {
        console.warn('[AI Service] Gemini stream failed, using fallback:', err.message);
      }
    }

    const fallbackText = this.generateFallbackSocraticResponse({
      problem, language, errorMessage: cleanedErrorInfo.cleanedError || errorMessage,
      cleanedErrorInfo, userQuery, history, userRequestedDump, userName: firstName, hasScreenImage: !!screenImageBase64
    });

    onMeta({ provider: 'Fallback', modelUsed: 'AURA-Local-Fallback', cleanedErrorInfo, mode });
    const words = fallbackText.split(/(\s+)/);
    for (let i = 0; i < words.length; i += 4) {
      onToken(words.slice(i, i + 4).join(''));
      await new Promise(r => setTimeout(r, 10));
    }

    const finalPayload = {
      success: true,
      fullText: fallbackText,
      provider: 'Fallback',
      modelUsed: 'AURA-Local-Fallback',
      cleanedErrorInfo,
      guardrailTriggered: userRequestedDump,
      mode
    };
    onDone(finalPayload);
    return finalPayload;
  }

  generateFallbackSocraticResponse({ problem, language, errorMessage, cleanedErrorInfo, userQuery, userRequestedDump, userName = 'Developer', hasScreenImage = false }) {
    const firstName = extractFirstName(userName);
    const queryLower = (userQuery || '').toLowerCase();
    const errorLower = (errorMessage || '').toLowerCase();

    if (userRequestedDump) {
      return `Okay ${firstName}, rather than giving you the full code for **${problem.title}**, let's build it step by step: what data structure lets you look up complements in $O(1)$ average time?`;
    }
    if (cleanedErrorInfo && cleanedErrorInfo.hasError && cleanedErrorInfo.mappedErrors.length > 0) {
      const firstErr = cleanedErrorInfo.mappedErrors[0];
      return `${firstName}, your **${language}** compiler flagged Line ${firstErr.editorLine}: \`${firstErr.message}\`. What type or syntax should be on that line?`;
    }
    if (errorLower.includes('out of bounds')) {
      return `${firstName}, check your loop boundary—are you using \`<=\` instead of \`<\` on the array length?`;
    }
    if (hasScreenImage) {
      return `Okay ${firstName}, I can see your workspace for **${problem.title}** (\`${language}\`). Add your Google Gemini API key so I can inspect the live screen pixels and walk through your code with you!`;
    }
    if (queryLower.includes('complexity') || queryLower.includes('optimize')) {
      return `For **${problem.title}**, brute force is $O(N^2)$, while a HashMap brings it down to $O(N)$. What value should we store as the key?`;
    }
    return `Hi ${firstName}! I'm AURA, ready to think through **${problem.title}** with you in \`${language}\`. Tell me your plan in one sentence, and we'll test it against your code!`;
  }
}

module.exports = new AIService();

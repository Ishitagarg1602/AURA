const { GoogleGenerativeAI } = require('@google/generative-ai');
const problemStore = require('../models/ProblemStore');
const { preprocessCompilerError } = require('./contextPreprocessor');
const { detectSolutionRequest, buildSocraticSystemPrompt, enforceSocraticOutput } = require('./socraticGuardrails');
const fs = require('fs');
const path = require('path');

class AIService {
  constructor() {
    this.defaultGroqKey = process.env.GROQ_API_KEY || '';
    this.runtimeApiKey = process.env.GROQ_API_KEY || process.env.GEMINI_API_KEY || '';
  }

  setApiKey(key) {
    if (typeof key === 'string' && key.trim()) {
      this.runtimeApiKey = key.trim();
      if (this.runtimeApiKey.startsWith('gsk_')) {
        process.env.GROQ_API_KEY = this.runtimeApiKey;
      } else {
        process.env.GEMINI_API_KEY = this.runtimeApiKey;
      }
      this.persistApiKey(this.runtimeApiKey);
    }
  }

  getApiKey() {
    return this.runtimeApiKey || process.env.GROQ_API_KEY || process.env.GEMINI_API_KEY || '';
  }

  getGroqKey(overrideKey) {
    if (overrideKey && overrideKey.startsWith('gsk_')) return overrideKey.trim();
    if (this.runtimeApiKey && this.runtimeApiKey.startsWith('gsk_')) return this.runtimeApiKey;
    return process.env.GROQ_API_KEY || '';
  }

  getGeminiKey(overrideKey) {
    if (overrideKey && !overrideKey.startsWith('gsk_')) return overrideKey.trim();
    if (this.runtimeApiKey && !this.runtimeApiKey.startsWith('gsk_')) return this.runtimeApiKey;
    return process.env.GEMINI_API_KEY || '';
  }

  persistApiKey(key) {
    try {
      const envPath = path.join(__dirname, '..', '..', '.env');
      let content = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf8') : '';
      const varName = key.startsWith('gsk_') ? 'GROQ_API_KEY' : 'GEMINI_API_KEY';
      if (content.includes(`${varName}=`)) {
        content = content.replace(new RegExp(`${varName}=.*`, 'g'), `${varName}=${key}`);
      } else {
        content += `\n${varName}=${key}\n`;
      }
      fs.writeFileSync(envPath, content, 'utf8');
    } catch (err) {
      console.warn('[AI Service] Failed to persist API key to .env file:', err.message);
    }
  }

  _buildMessages({ problem, problemSlug, language, code, errorMessage, userQuery, history }) {
    const cleanedErrorInfo = preprocessCompilerError(errorMessage, language, { userCode: code });
    const userRequestedDump = detectSolutionRequest(userQuery);
    const systemPrompt = buildSocraticSystemPrompt({
      problem,
      problemSlug,
      language,
      cleanedErrorInfo,
      userRequestedDump
    });

    const messages = [{ role: 'system', content: systemPrompt }];
    const recentHistory = (history || []).slice(-6);
    recentHistory.forEach(msg => {
      if (msg && msg.text) {
        const isAi = msg.sender === 'ai' || msg.role === 'assistant' || msg.role === 'model';
        let textContent = msg.text;
        if (isAi && textContent.length > 500) {
          textContent = textContent.substring(0, 500) + '... [truncated]';
        }
        messages.push({
          role: (msg.sender === 'user' || msg.role === 'user') ? 'user' : 'assistant',
          content: textContent
        });
      }
    });

    let userTurnContent = userQuery || 'Can you guide me on my current approach?';
    const contextAdditions = [];
    if (code && code.trim()) {
      const prunedCode = code.length > 2500 ? code.substring(0, 2500) + '\n// ... [truncated]' : code;
      contextAdditions.push(`[My Current ${(language || 'JAVA').toUpperCase()} Code]:\n\`\`\`${(language || 'java').toLowerCase()}\n${prunedCode}\n\`\`\``);
    }
    if (cleanedErrorInfo.hasError) {
      contextAdditions.push(`[Preprocessed Error (Mapped to Editor Lines)]:\n\`\`\`\n${cleanedErrorInfo.cleanedError}\n\`\`\``);
    }
    if (contextAdditions.length > 0) {
      userTurnContent = `${contextAdditions.join('\n\n')}\n\n[Student Question]: ${userTurnContent}`;
    }

    messages.push({ role: 'user', content: userTurnContent });
    return { messages, cleanedErrorInfo, userRequestedDump };
  }

  async generateSocraticResponse({
    problemSlug,
    language = 'JAVA',
    code = '',
    errorMessage = '',
    userQuery = '',
    history = [],
    apiKey = null,
    provider = 'auto'
  }) {
    const problem = problemStore.getProblemBySlug(problemSlug) || { title: problemSlug || 'Coding Challenge', difficulty: 'Medium' };
    const { messages, cleanedErrorInfo, userRequestedDump } = this._buildMessages({
      problem,
      problemSlug,
      language,
      code,
      errorMessage,
      userQuery,
      history
    });

    const groqKey = this.getGroqKey(apiKey);
    const geminiKey = this.getGeminiKey(apiKey);

    if ((provider === 'auto' || provider === 'groq') && groqKey) {
      try {
        const res = await this._callGroqChat(groqKey, messages, problem.title);
        if (res && res.success) {
          return { ...res, cleanedErrorInfo, guardrailTriggered: res.guardrailTriggered || userRequestedDump };
        }
      } catch (err) {
        console.warn('[AI Service] Groq failed, checking Gemini fallback:', err.message);
      }
    }

    if ((provider === 'auto' || provider === 'gemini') && geminiKey) {
      try {
        const res = await this._callGeminiChat(geminiKey, messages, problem.title);
        if (res && res.success) {
          return { ...res, cleanedErrorInfo, guardrailTriggered: res.guardrailTriggered || userRequestedDump };
        }
      } catch (err) {
        console.warn('[AI Service] Gemini failed:', err.message);
      }
    }

    const fallbackText = this.generateFallbackSocraticResponse({
      problem,
      language,
      code,
      errorMessage: cleanedErrorInfo.cleanedError || errorMessage,
      cleanedErrorInfo,
      userQuery,
      history,
      userRequestedDump
    });

    return {
      success: true,
      replyText: fallbackText,
      modelUsed: 'AURA-Socratic-Fallback',
      provider: 'Fallback',
      hasApiKey: !!(groqKey || geminiKey),
      cleanedErrorInfo,
      guardrailTriggered: userRequestedDump,
      problemTitle: problem.title,
      timestamp: new Date().toISOString()
    };
  }

  /**
   * Streams Socratic AI response via callbacks: onMeta, onToken, onDone.
   */
  async streamSocraticResponse({
    problemSlug,
    language = 'JAVA',
    code = '',
    errorMessage = '',
    userQuery = '',
    history = [],
    apiKey = null,
    provider = 'auto',
    onMeta = () => {},
    onToken = () => {},
    onDone = () => {}
  }) {
    const problem = problemStore.getProblemBySlug(problemSlug) || { title: problemSlug || 'Coding Challenge', difficulty: 'Medium' };
    const { messages, cleanedErrorInfo, userRequestedDump } = this._buildMessages({
      problem,
      problemSlug,
      language,
      code,
      errorMessage,
      userQuery,
      history
    });

    const groqKey = this.getGroqKey(apiKey);
    const geminiKey = this.getGeminiKey(apiKey);

    if ((provider === 'auto' || provider === 'groq') && groqKey) {
      try {
        const result = await this._streamGroq(groqKey, messages, problem.title, cleanedErrorInfo, onMeta, onToken);
        if (result) {
          onDone({ ...result, cleanedErrorInfo, guardrailTriggered: result.guardrailTriggered || userRequestedDump });
          return result;
        }
      } catch (err) {
        console.warn('[AI Service] Groq stream failed, falling back:', err.message);
      }
    }

    if ((provider === 'auto' || provider === 'gemini') && geminiKey) {
      try {
        const result = await this._streamGemini(geminiKey, messages, problem.title, cleanedErrorInfo, onMeta, onToken);
        if (result) {
          onDone({ ...result, cleanedErrorInfo, guardrailTriggered: result.guardrailTriggered || userRequestedDump });
          return result;
        }
      } catch (err) {
        console.warn('[AI Service] Gemini stream failed, falling back:', err.message);
      }
    }

    // Fallback chunked stream so SSE always works reliably
    const fallbackText = this.generateFallbackSocraticResponse({
      problem,
      language,
      code,
      errorMessage: cleanedErrorInfo.cleanedError || errorMessage,
      cleanedErrorInfo,
      userQuery,
      history,
      userRequestedDump
    });

    onMeta({ provider: 'Fallback', modelUsed: 'AURA-Socratic-Fallback', cleanedErrorInfo });
    const words = fallbackText.split(/(\s+)/);
    for (let i = 0; i < words.length; i += 4) {
      const chunk = words.slice(i, i + 4).join('');
      onToken(chunk);
      await new Promise(r => setTimeout(r, 10));
    }

    const finalPayload = {
      success: true,
      fullText: fallbackText,
      provider: 'Fallback',
      modelUsed: 'AURA-Socratic-Fallback',
      cleanedErrorInfo,
      guardrailTriggered: userRequestedDump
    };
    onDone(finalPayload);
    return finalPayload;
  }

  async _callGroqChat(activeKey, messages, problemTitle) {
    const groqModels = ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'qwen/qwen3-32b'];
    let lastError = null;

    for (const modelName of groqModels) {
      try {
        const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${activeKey}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            model: modelName,
            messages,
            temperature: 0.6,
            max_tokens: 550
          })
        });

        const data = await res.json();
        if (res.ok && data.choices && data.choices[0] && data.choices[0].message) {
          const enforced = enforceSocraticOutput(data.choices[0].message.content, { problemTitle });
          return {
            success: true,
            replyText: enforced.text,
            guardrailTriggered: enforced.guardrailTriggered,
            modelUsed: `Groq (${modelName})`,
            hasApiKey: true,
            provider: 'Groq',
            problemTitle,
            timestamp: new Date().toISOString()
          };
        }
        lastError = new Error((data.error && data.error.message) || 'Groq API error');
      } catch (err) {
        lastError = err;
      }
    }
    throw lastError || new Error('All Groq models failed');
  }

  async _streamGroq(activeKey, messages, problemTitle, cleanedErrorInfo, onMeta, onToken) {
    const groqModels = ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'];
    for (const modelName of groqModels) {
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${activeKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: modelName,
          messages,
          temperature: 0.6,
          max_tokens: 550,
          stream: true
        })
      });

      if (!res.ok || !res.body) continue;

      onMeta({ provider: 'Groq', modelUsed: `Groq (${modelName})`, cleanedErrorInfo });

      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let fullText = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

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
          } catch {
            // ignore partial JSON frames
          }
        }
      }

      const enforced = enforceSocraticOutput(fullText, { problemTitle });
      return {
        success: true,
        fullText: enforced.text,
        guardrailTriggered: enforced.guardrailTriggered,
        provider: 'Groq',
        modelUsed: `Groq (${modelName})`
      };
    }
    return null;
  }

  async _callGeminiChat(geminiKey, messages, problemTitle) {
    const genAI = new GoogleGenerativeAI(geminiKey);
    const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });
    const prompt = messages.map(m => `[${m.role.toUpperCase()}]:\n${m.content}`).join('\n\n');
    const result = await model.generateContent(prompt);
    const rawText = result.response.text();
    const enforced = enforceSocraticOutput(rawText, { problemTitle });
    return {
      success: true,
      replyText: enforced.text,
      guardrailTriggered: enforced.guardrailTriggered,
      modelUsed: 'Gemini (gemini-2.0-flash)',
      hasApiKey: true,
      provider: 'Gemini',
      problemTitle,
      timestamp: new Date().toISOString()
    };
  }

  async _streamGemini(geminiKey, messages, problemTitle, cleanedErrorInfo, onMeta, onToken) {
    const genAI = new GoogleGenerativeAI(geminiKey);
    const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });
    const prompt = messages.map(m => `[${m.role.toUpperCase()}]:\n${m.content}`).join('\n\n');
    const streamResult = await model.generateContentStream(prompt);

    onMeta({ provider: 'Gemini', modelUsed: 'Gemini (gemini-2.0-flash)', cleanedErrorInfo });

    let fullText = '';
    for await (const chunk of streamResult.stream) {
      const chunkText = chunk.text();
      if (chunkText) {
        fullText += chunkText;
        onToken(chunkText);
      }
    }

    const enforced = enforceSocraticOutput(fullText, { problemTitle });
    return {
      success: true,
      fullText: enforced.text,
      guardrailTriggered: enforced.guardrailTriggered,
      provider: 'Gemini',
      modelUsed: 'Gemini (gemini-2.0-flash)'
    };
  }

  generateFallbackSocraticResponse({ problem, language, errorMessage, cleanedErrorInfo, userQuery, history, userRequestedDump }) {
    const queryLower = (userQuery || '').toLowerCase();
    const errorLower = (errorMessage || '').toLowerCase();
    const turnCount = (history || []).length;

    let response = `### 🤖 AURA Socratic Mentor (Turn ${Math.floor(turnCount / 2) + 1})\n\n`;

    if (userRequestedDump) {
      response += `🔒 **Socratic Guardrail Active:** Rather than giving away the full code for **${problem.title}**, let's build it together:\n- What data structure lets you check whether a required complement or state has already been seen in $O(1)$ average time?\n- Try writing just the loop header and tell me what invariant holds at each iteration!`;
      return response;
    }

    if (cleanedErrorInfo && cleanedErrorInfo.hasError && cleanedErrorInfo.mappedErrors.length > 0) {
      const firstErr = cleanedErrorInfo.mappedErrors[0];
      response += `I mapped your **${language}** compiler error to **Line ${firstErr.editorLine}**: \`${firstErr.message}\`.\n`;
      if (firstErr.codeSnippet) {
        response += `- Offending snippet: \`${firstErr.codeSnippet}\`\n`;
      }
      response += `- What syntax or type mismatch might be happening on line ${firstErr.editorLine}?`;
      return response;
    }

    if (errorLower.includes('arrayindexoutofboundsexception') || errorLower.includes('out of bounds')) {
      response += `You encountered an index out-of-bounds error in **${language}**.\n- Check your loop termination boundary: are you using \`i <= length\` instead of \`i < length\`?\n- Trace your loop with a 2-element input—which index causes the overflow?`;
    } else if (errorLower.includes('nullpointerexception') || errorLower.includes('segmentation fault')) {
      response += `A reference or pointer was dereferenced before initialization.\n- Which base case should return early before accessing \`.next\`, \`.left\`, or \`.right\`?`;
    } else if (queryLower.includes('complexity') || queryLower.includes('time') || queryLower.includes('optimize')) {
      response += `For **${problem.title}**:\n- **Brute Force:** $O(N^2)$ via nested loops.\n- **HashMap/HashSet:** $O(N)$ time with $O(N)$ space.\n- Which repeated work in your inner loop could a lookup table eliminate?`;
    } else {
      response += `Let's think through **${problem.title}** (\`${language}\`):\n1. **Invariant:** What property must stay true after every step of your loop or recursion?\n2. **Edge Cases:** What happens on an empty input, single element, or duplicates?\n\n> 💬 Share your current plan in 1–2 sentences and we'll validate it!`;
    }

    return response;
  }
}

module.exports = new AIService();

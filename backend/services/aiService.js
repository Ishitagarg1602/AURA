const { GoogleGenerativeAI } = require('@google/generative-ai');
const problemStore = require('../models/ProblemStore');
const fs = require('fs');
const path = require('path');

class AIService {
  constructor() {
    this.defaultGroqKey = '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';
    this.runtimeApiKey = process.env.GROQ_API_KEY || process.env.GEMINI_API_KEY || this.defaultGroqKey;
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
    return this.runtimeApiKey || process.env.GROQ_API_KEY || process.env.GEMINI_API_KEY || this.defaultGroqKey;
  }

  persistApiKey(key) {
    try {
      const envPath = path.join(__dirname, '..', '..', '.env');
      let content = '';
      if (fs.existsSync(envPath)) {
        content = fs.readFileSync(envPath, 'utf8');
      }
      if (key.startsWith('gsk_')) {
        if (content.includes('GROQ_API_KEY=')) {
          content = content.replace(/GROQ_API_KEY=.*/g, `GROQ_API_KEY=${key}`);
        } else {
          content += `\nGROQ_API_KEY=${key}\n`;
        }
      } else {
        if (content.includes('GEMINI_API_KEY=')) {
          content = content.replace(/GEMINI_API_KEY=.*/g, `GEMINI_API_KEY=${key}`);
        } else {
          content += `\nGEMINI_API_KEY=${key}\n`;
        }
      }
      fs.writeFileSync(envPath, content, 'utf8');
    } catch (err) {
      console.warn('[AI Service] Failed to persist API key to .env file:', err.message);
    }
  }

  /**
   * Generates Socratic pedagogical feedback with multi-turn conversation support.
   */
  async generateSocraticResponse({
    problemSlug,
    language = 'JAVA',
    code = '',
    errorMessage = '',
    userQuery = '',
    history = [],
    apiKey = null
  }) {
    const activeKey = (apiKey && apiKey.trim()) || this.getApiKey();
    const problem = problemStore.getProblemBySlug(problemSlug) || { title: problemSlug || 'Coding Challenge' };

    const systemInstruction = `You are AURA AI, an elite Socratic pair-programming tutor and DSA expert on the AURA coding platform.
Your objective is to guide students on coding problems using Socratic questioning, conceptual hints, and diagnostic analysis.
CRITICAL RULES:
1. DO NOT give away the complete code solution immediately unless the user explicitly asks for the full code solution.
2. Provide line-by-line observations, edge cases, space/time complexity hints ($O(N)$ formatting), and conceptual questions.
3. If error messages are provided, explain the root cause in accessible terms.
4. Keep answers clean, engaging, markdown-formatted with syntax highlighted code blocks (\`\`\`language ... \`\`\`).
5. Maintain conversation context naturally across turns.`;

    if (activeKey) {
      // Priority 1: Check if API key is a Groq Key (gsk_...)
      if (activeKey.startsWith('gsk_')) {
        try {
          const groqRes = await this.generateGroqResponse({
            activeKey,
            problem,
            problemSlug,
            language,
            code,
            errorMessage,
            userQuery,
            history,
            systemInstruction
          });
          if (groqRes && groqRes.success) {
            return groqRes;
          }
        } catch (groqErr) {
          console.error('[AI Service] Groq API call error:', groqErr.message);
        }
      }

      // Priority 2: Gemini API Key or Fallback to Gemini SDK
      try {
        const genAI = new GoogleGenerativeAI(activeKey);
        const modelNames = ['gemini-1.5-flash', 'gemini-2.0-flash', 'gemini-1.5-pro'];
        let lastError = null;

        for (const modelName of modelNames) {
          try {
            const model = genAI.getGenerativeModel({
              model: modelName,
              systemInstruction
            });

            const formattedHistory = (history || [])
              .filter(msg => msg && msg.text && (msg.sender === 'user' || msg.sender === 'ai' || msg.role))
              .map(msg => ({
                role: (msg.sender === 'user' || msg.role === 'user') ? 'user' : 'model',
                parts: [{ text: msg.text }]
              }));

            const chat = model.startChat({
              history: formattedHistory
            });

            let contextPrompt = `Problem: "${problem.title}" (${problemSlug})
Programming Language: ${language}
${code ? `Current User Code:\n\`\`\`${language.toLowerCase()}\n${code}\n\`\`\`\n` : ''}
${errorMessage ? `Observed Compiler/Runtime Error:\n\`\`\`\n${errorMessage}\n\`\`\`\n` : ''}
User Question: ${userQuery}`;

            const result = await chat.sendMessage(contextPrompt);
            const responseText = result.response.text();

            if (responseText && responseText.trim()) {
              return {
                success: true,
                replyText: responseText,
                modelUsed: `Gemini (${modelName})`,
                hasApiKey: true,
                provider: 'Gemini',
                problemTitle: problem.title,
                timestamp: new Date().toISOString()
              };
            }
          } catch (modelErr) {
            console.warn(`[AI Service] Attempt with model ${modelName} failed:`, modelErr.message);
            lastError = modelErr;
          }
        }

        if (lastError) {
          console.error('[AI Service] All Gemini model attempts failed:', lastError.message);
        }
      } catch (genErr) {
        console.error('[AI Service] Gemini API Initialization error:', genErr.message);
      }
    }

    // Fallback Socratic Engine if API key is missing or quota is exhausted
    const fallbackResponse = this.generateFallbackSocraticResponse({
      problem,
      language,
      code,
      errorMessage,
      userQuery,
      history
    });

    return {
      success: true,
      replyText: fallbackResponse,
      hasApiKey: !!activeKey,
      modelUsed: 'aura-socratic-engine',
      problemTitle: problem.title,
      timestamp: new Date().toISOString()
    };
  }

  async generateGroqResponse({ activeKey, problem, problemSlug, language, code, errorMessage, userQuery, history, systemInstruction }) {
    // Models with high speed and high TPM rate limits on Groq
    const groqModels = ['openai/gpt-oss-20b', 'qwen/qwen3.8-27b', 'openai/gpt-oss-120b'];
    let lastError = null;

    const messages = [{ role: 'system', content: systemInstruction }];

    // Keep only last 6 turns of history and truncate long past AI messages to prevent TPM rate limits
    const recentHistory = (history || []).slice(-6);
    recentHistory.forEach(msg => {
      if (msg && msg.text) {
        const isAi = msg.sender === 'ai' || msg.role === 'assistant' || msg.role === 'model';
        let textContent = msg.text;
        if (isAi && textContent.length > 500) {
          textContent = textContent.substring(0, 500) + '... [truncated for brevity]';
        }
        messages.push({
          role: (msg.sender === 'user' || msg.role === 'user') ? 'user' : 'assistant',
          content: textContent
        });
      }
    });

    // Truncate code if too long
    let prunedCode = code || '';
    if (prunedCode.length > 2000) {
      prunedCode = prunedCode.substring(0, 2000) + '\n// ... [code truncated]';
    }

    let contextPrompt = `Problem: "${problem.title}" (${problemSlug})
Programming Language: ${language}
${prunedCode ? `Current User Code:\n\`\`\`${language.toLowerCase()}\n${prunedCode}\n\`\`\`\n` : ''}
${errorMessage ? `Observed Compiler/Runtime Error:\n\`\`\`\n${errorMessage}\n\`\`\`\n` : ''}
User Question: ${userQuery}`;

    messages.push({ role: 'user', content: contextPrompt });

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
            temperature: 0.7,
            max_tokens: 1000
          })
        });

        const data = await res.json();
        if (res.ok && data.choices && data.choices[0] && data.choices[0].message) {
          return {
            success: true,
            replyText: data.choices[0].message.content,
            modelUsed: `Groq (${modelName})`,
            hasApiKey: true,
            provider: 'Groq',
            problemTitle: problem.title,
            timestamp: new Date().toISOString()
          };
        } else if (data.error) {
          console.warn(`[AI Service] Groq model ${modelName} returned error:`, data.error.message);
          lastError = new Error(data.error.message || 'Groq API error');
        }
      } catch (err) {
        console.warn(`[AI Service] Groq model ${modelName} failed:`, err.message);
        lastError = err;
      }
    }

    if (lastError) throw lastError;
  }

  generateFallbackSocraticResponse({ problem, language, code, errorMessage, userQuery, history }) {
    const queryLower = (userQuery || '').toLowerCase();
    const errorLower = (errorMessage || '').toLowerCase();
    const turnCount = (history || []).length;

    let response = '';

    if (!this.getApiKey()) {
      response += `> 💡 **Notice:** To unlock full unlimited high-speed AI (Groq Llama 3 / Gemini), click **"🔑 Set API Key"** in the top bar above!\n\n`;
    }

    if (errorLower.includes('arrayindexoutofboundsexception') || errorLower.includes('out of bounds')) {
      response += `### 🔍 Socratic Diagnostic: Array Index Out of Bounds

You encountered an index out of bounds error in **${language}**.
- Check your loop termination boundary: Are you using \`i <= length\` instead of \`i < length\`?
- If dereferencing \`array[i + 1]\`, guard against reaching the last index.

> 🛠️ **Next Step:** Trace your loop bound with a sample 2-element input!`;
    } else if (errorLower.includes('nullpointerexception') || errorLower.includes('npe') || errorLower.includes('cannot read property')) {
      response += `### 🔍 Socratic Diagnostic: Null Pointer Reference

A reference variable was accessed before initialization.
- Check null guards before accessing \`.next\`, \`.left\`, or \`.right\`.
- Ensure base cases return before accessing child pointers.`;
    } else if (queryLower.includes('complexity') || queryLower.includes('time') || queryLower.includes('optimize')) {
      response += `### ⏱️ Performance & Space-Time Analysis
For **${problem.title}**:
- **Brute Force:** $O(N^2)$ via nested iterations.
- **HashMap/HashSet Strategy:** $O(N)$ time with $O(N)$ space trade-off.
- **Two Pointers:** $O(N \\log N)$ if sorted.`;
    } else {
      response += `### 🤖 AURA Socratic Pair-Programmer (Turn ${Math.floor(turnCount / 2) + 1})

I inspected your query for **${problem.title}** (\`${language}\`).

**Key Guidance:**
1. **Goal Check:** What invariant or property must remain true after each step?
2. **Edge Cases:** Have you tested empty arrays, single elements, or duplicate values?
3. **Data Structure Choice:** Would a stack, queue, or hash table simplify lookups?

> 💬 Ask a specific question like *"How do I handle negative numbers?"* or *"How do I reduce space complexity?"*!`;
    }

    return response;
  }
}

module.exports = new AIService();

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
   * Generates Socratic pedagogical feedback with multi-turn conversation support via Groq API.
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

    const systemInstruction = `You are AURA AI, an elite Socratic pair-programming assistant and DSA expert on the AURA platform powered by Groq.

YOUR SOCRATIC GUIDANCE RULES:
1. Drop minute, progressive hints and guided questions at the start. DO NOT spoil the complete code solution immediately unless the user explicitly asks for the full code solution.
2. If the user greets you ("hi", "hello", etc.), respond warmly, briefly, and ask what approach they want to think through today.
3. If the user asks for a hint or which approach to use, explain the trade-offs (e.g., Brute Force vs HashMap) with small guidance questions.
4. If the user explicitly asks for the code solution ("give me the solution", "write the code", "show solution"), then provide the complete, clean, working code.
5. Format space/time complexities using LaTeX ($O(N)$, $O(1)$) and use Markdown formatting with syntax-highlighted code blocks (\`\`\`java, \`\`\`cpp, etc.).
6. Maintain multi-turn context smoothly across messages.`;

    if (activeKey) {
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
        return {
          success: false,
          replyText: `⚠️ **Groq API Error:** ${groqErr.message}. Please check your connection and try again.`,
          error: groqErr.message
        };
      }
    }

    return {
      success: false,
      replyText: '⚠️ Groq API key is missing. Please verify your backend process.',
      hasApiKey: false
    };
  }

  async generateGroqResponse({ activeKey, problem, problemSlug, language, code, errorMessage, userQuery, history, systemInstruction }) {
    // Standard fast chat models without hidden reasoning tokens
    const groqModels = ['qwen/qwen3.8-27b', 'allam-2-7b', 'openai/gpt-oss-20b'];
    let lastError = null;

    let systemPromptWithContext = systemInstruction;
    if (problem && problem.title) {
      systemPromptWithContext += `\n\nACTIVE WORKSPACE CONTEXT:
- Problem: "${problem.title}" (${problemSlug || 'dsa-challenge'})
- Language: ${language || 'JAVA'}`;
    }

    const messages = [{ role: 'system', content: systemPromptWithContext }];

    // Keep only last 6 turns of history and truncate long past AI messages to prevent TPM rate limits
    const recentHistory = (history || []).slice(-6);
    recentHistory.forEach(msg => {
      if (msg && msg.text) {
        const isAi = msg.sender === 'ai' || msg.role === 'assistant' || msg.role === 'model';
        let textContent = msg.text;
        if (isAi && textContent.length > 500) {
          textContent = textContent.substring(0, 500) + '... [truncated for token limit]';
        }
        messages.push({
          role: (msg.sender === 'user' || msg.role === 'user') ? 'user' : 'assistant',
          content: textContent
        });
      }
    });

    // Build user turn prompt: include code/error context naturally
    let userTurnContent = userQuery;
    const isFirstTurn = recentHistory.length === 0;

    if (isFirstTurn || userQuery.toLowerCase().includes('code') || userQuery.toLowerCase().includes('error') || userQuery.toLowerCase().includes('fix') || userQuery.toLowerCase().includes('look')) {
      let contextAdditions = [];
      if (code && code.trim()) {
        const prunedCode = code.length > 2000 ? code.substring(0, 2000) + '\n// ... [truncated]' : code;
        contextAdditions.push(`[My Current ${language} Code]:\n\`\`\`${language.toLowerCase()}\n${prunedCode}\n\`\`\``);
      }
      if (errorMessage && errorMessage.trim()) {
        contextAdditions.push(`[Observed Error]:\n\`\`\`\n${errorMessage}\n\`\`\``);
      }
      if (contextAdditions.length > 0) {
        userTurnContent = `${contextAdditions.join('\n\n')}\n\n[User Message]: ${userQuery}`;
      }
    }

    messages.push({ role: 'user', content: userTurnContent });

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
            max_tokens: 600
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

    let response = `### 🤖 AURA Socratic Pair-Programmer (Turn ${Math.floor(turnCount / 2) + 1})\n\n`;

    if (errorLower.includes('arrayindexoutofboundsexception') || errorLower.includes('out of bounds')) {
      response += `You encountered an index out of bounds error in **${language}**.
- Check your loop termination boundary: Are you using \`i <= length\` instead of \`i < length\`?
- If dereferencing \`array[i + 1]\`, guard against reaching the last index.

> 🛠️ **Next Step:** Trace your loop bound with a sample 2-element input!`;
    } else if (errorLower.includes('nullpointerexception') || errorLower.includes('npe') || errorLower.includes('cannot read property')) {
      response += `A reference variable was accessed before initialization.
- Check null guards before accessing \`.next\`, \`.left\`, or \`.right\`.
- Ensure base cases return before accessing child pointers.`;
    } else if (queryLower.includes('complexity') || queryLower.includes('time') || queryLower.includes('optimize')) {
      response += `For **${problem.title}**:
- **Brute Force:** $O(N^2)$ via nested iterations.
- **HashMap/HashSet Strategy:** $O(N)$ time with $O(N)$ space trade-off.
- **Two Pointers:** $O(N \\log N)$ if sorted.`;
    } else {
      response += `I inspected your query for **${problem.title}** (\`${language}\`).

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

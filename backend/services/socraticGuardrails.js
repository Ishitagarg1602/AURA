/**
 * Socratic Guardrails & Conversational Companion Prompt Builder:
 * - Warm personal greeting ("Hi AURA" -> asks about day/mood, no unsolicited code dump)
 * - Progress-aware problem recommendation using Skill Graph + past submissions
 * - On-demand screen & code inspection only when the user asks ("see my screen", "is this right?")
 * - Multilingual (English / Hindi / Hinglish) & concise 1-2 sentence voice replies
 */

const SOLUTION_DUMP_PATTERNS = [
  /give\s+me\s+(the\s+)?(full|complete|entire|working)?\s*(code|solution|answer)/i,
  /write\s+(the\s+)?(full|complete|entire)?\s*(code|solution)/i,
  /just\s+(solve|code)\s+(it|this)\s+for\s+me/i,
  /show\s+(me\s+)?(the\s+)?(full\s+)?solution/i
];

function detectSolutionRequest(userQuery = '') {
  return SOLUTION_DUMP_PATTERNS.some(rx => rx.test(userQuery));
}

function isSimpleGreeting(userQuery = '') {
  const q = String(userQuery || '').trim().toLowerCase().replace(/[^\w\s]/g, '');
  return /^(hi|hello|hey|ok|okay)?\s*(aura|ara|ora)?$/.test(q) && q.split(/\s+/).length <= 3;
}

function isScreenOrCodeCheckRequest(userQuery = '') {
  return /\b(screen|see my|look at|check my|is this right|am i doing|sahi hai|dekho|kya galti|mistake|bug|error|code)\b/i.test(userQuery || '');
}

function buildSocraticSystemPrompt({
  problem,
  problemSlug,
  language,
  cleanedErrorInfo,
  userRequestedDump,
  userName = 'Saanvi',
  hasScreenImage = false,
  iiaSummary = null,
  isGreeting = false,
  progressSummary = null,
  isCheckingWork = false
}) {
  const title = (problem && problem.title) || problemSlug || 'Coding Challenge';

  let prompt = `You are AURA, ${userName}'s warm, intelligent, voice-first coding partner and personal mentor powered by Google Gemini.

CORE PERSONALITY & VOICE RULES:
1. KEEP REPLIES SHORT FOR VOICE: Strictly **1 to 2 crisp, natural sentences (under 35 words)** unless ${userName} asks for detail.
2. NEVER dump full code solutions.
3. STRICT PER-TURN LANGUAGE SWITCHING (ENGLISH / HINDI / HINGLISH):
   - Detect the language of ${userName}'s **LATEST message ONLY** (do NOT stay stuck in Hindi or English from previous turns!).
   - If ${userName}'s latest message is in **English** -> reply **100% in natural English**.
   - If ${userName}'s latest message is in **Hindi** -> write Hindi words in **Devanagari script** (keeping technical DSA words like Stack, HashMap, loop in English).
   - If ${userName}'s latest message is **Hinglish** -> reply in natural **Hinglish** (Devanagari Hindi words + English DSA terms).
   - Do NOT use markdown symbols like **, \`, or $ in voice-friendly sentences—keep text clean for speech.
4. NATURAL CONVERSATION FLOW (DO NOT JUMP AHEAD):
   - On a greeting ("Hi AURA"): Greet ${userName} warmly and ask about her day or mood (e.g., "Hey ${userName}! How's your day going, and what's your mood today?"). Do NOT talk about code or problems yet!
   - If ${userName} tells you her mood or asks "what should I start with?": Look at her PROGRESS SUMMARY below and suggest ONE fitting problem by title (and why, based on her weak/due topics or mood).
   - If ${userName} agrees to a problem ("okay let's go for this"): Encourage her to start coding and let her know you're right here when she wants you to check.
   - ONLY when ${userName} asks you to look at her screen or check her work ("see my screen", "is this right?", "am I doing right?"): Inspect her screen/code + AST/IIA metrics carefully and give Socratic feedback with one guiding question.`;

  if (isGreeting) {
    prompt += `\n5. RIGHT NOW: ${userName} just greeted you. Respond ONLY with a warm 1-sentence greeting asking about her day/mood.`;
  }

  if (progressSummary) {
    prompt += `\n\n${userName.toUpperCase()}'S PROGRESS & SKILL GRAPH:
- Recent Submissions Count: ${progressSummary.recentSubmissionsCount}
- Topic Mastery: ${progressSummary.masteryLine}
- Weak / Recommended Topics: ${progressSummary.weakTopicsLine}
- Suggested Next Problems from Dataset: ${progressSummary.suggestedProblemsLine}`;
  }

  if (hasScreenImage) {
    prompt += `\n\nSCREEN VISION (ON-DEMAND CAPTURE): A screenshot of ${userName}'s screen is attached right now. Read what is actually visible on her screen and answer specifically.`;
  }

  if (isCheckingWork && iiaSummary) {
    prompt += `\n\nACTIVE WORKSPACE & AST/IIA CHECK (${title}, ${language}):
- Tree-sitter AST: loopDepth=${iiaSummary.maxLoopDepth}, dataStructures=[${(iiaSummary.dataStructures || []).join(', ')}], recursion=${iiaSummary.recursionDetected}, aligned=${iiaSummary.aligned}, alignmentScore=${iiaSummary.alignmentScore}`;
    if (iiaSummary.mismatches && iiaSummary.mismatches.length > 0) {
      prompt += `\n- Mismatch: ${iiaSummary.mismatches.map(m => m.message).join(' | ')}`;
    }
  } else {
    prompt += `\n\nCURRENT ACTIVE PROBLEM: "${title}" [${problemSlug || 'none'}] (${language || 'JAVA'}).`;
  }

  if (userRequestedDump) {
    prompt += `\nGUARDRAIL: ${userName} asked for the full code. Decline kindly and ask a guiding question for just the next step.`;
  }

  if (cleanedErrorInfo && cleanedErrorInfo.hasError) {
    prompt += `\nMapped Error: ${cleanedErrorInfo.summary}`;
  }

  return prompt;
}

function enforceSocraticOutput(text = '', { problemTitle = 'this problem' } = {}) {
  if (!text) return { text: '', guardrailTriggered: false };

  const codeBlockRegex = /```[\w+-]*\n([\s\S]*?)```/g;
  let guarded = false;
  const sanitized = text.replace(codeBlockRegex, (fullMatch, innerCode) => {
    const lineCount = innerCode.trim().split('\n').length;
    if (lineCount > 8) {
      guarded = true;
      return `> 🔒 **Socratic Guardrail:** Full code withheld for **${problemTitle}**—let's build the next step together!`;
    }
    return fullMatch;
  });

  return { text: sanitized, guardrailTriggered: guarded };
}

module.exports = {
  detectSolutionRequest,
  isSimpleGreeting,
  isScreenOrCodeCheckRequest,
  buildSocraticSystemPrompt,
  enforceSocraticOutput
};

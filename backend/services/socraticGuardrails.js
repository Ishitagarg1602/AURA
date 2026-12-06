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

function extractFirstName(name = '') {
  const trimmed = String(name || '').trim();
  return trimmed ? trimmed.split(/\s+/)[0] : 'Developer';
}

function isSimpleGreeting(userQuery = '') {
  const q = String(userQuery || '').trim().toLowerCase().replace(/[^\w\s]/g, '');
  return /^(hi|hello|hey|ok|okay)?\s*(aura|ara|ora)?$/.test(q) && q.split(/\s+/).length <= 3;
}

function isScreenOrCodeCheckRequest(userQuery = '') {
  return /\b(screen|see my|look at|check my|is this right|am i doing|sahi hai|dekho|kya galti|mistake|bug|error|code)\b/i.test(userQuery || '');
}

const COMPLETION_OR_CASUAL_REGEX = /\b(i('?m| am)?\s*(done|finished|completed)|solved\s*(it|this|the\s*question)|all\s*(tests?\s*)?passed|already\s*(solved|submitted|done)|just\s*submitted|thank\s*you|thanks)\b/i;

const EXPLICIT_HINT_REGEX = /\b((give|need|want|show|tell|share|suggest)\s+(me\s+)?(a\s+|an\s+|one\s+|another\s+|some\s+|the\s+)?(hint|clue|approach|strategy|algorithm|solution|code|answer|pseudo[\s-]?code|data\s+structure|fix|correction)|(hint|clue|pseudo[\s-]?code)\s*(please|pls|de\s*do|dedo|chahiye|batao|do)?|(which|what)\s+(data\s+structure|ds|approach|algorithm|method|way)\s+(should|can|to|use)|kaun\s*sa\s+data\s+structure|stuck\s*(on|here|with)?|i('?m| am)\s+stuck|(please\s+|can\s+you\s+|now\s+)?correct\s+(it|this|the\s+code|my\s+code|my\s+solution)|(please\s+|can\s+you\s+)?fix\s+(it|this|the\s+code|my\s+code|my\s+solution)|what('?s|\s+is)\s+wrong|where\s+(am\s+i|is\s+it)\s+wrong|kya\s+galti|galat\s+kya|kahan\s+galat|kaise\s+(theek|thik|solve|kare|karu)|how\s+(do|can|should|to)\s+(i\s+)?(solve|start|approach|fix|correct)|kya\s+hint|hint\s+kya|solution\s+batao|approach\s+batao|pseudo[\s-]?code\s+batao)\b/i;

const CHECK_ONLY_REGEX = /\b(see\s+my\s+screen|look\s+at\s+my\s+screen|can\s+you\s+see|check\s+(my\s+)?code|is\s+(my\s+code|this|it)\s+(right|correct|wrong|ok|okay)|correct\s+or\s+(not|wrong)|right\s+or\s+wrong|sahi\s+hai\s*(kya|ya\s+galat)?|dekho\s+screen)\b/i;

function isHintSeekingQuery(userQuery = '') {
  const q = String(userQuery || '').trim();
  if (!q || isSimpleGreeting(q)) return false;
  if (/^(hi|hello|hey|ok|okay|thanks|thank you|bye|stop|ruko)\.?$/i.test(q)) return false;
  if (COMPLETION_OR_CASUAL_REGEX.test(q) && !/\bhint\b/i.test(q)) return false;
  // Explicit hint / pseudocode / data-structure / correction / what-is-wrong requests ALWAYS count,
  // whereas pure "see my screen / is my code right or wrong?" checks do NOT deduct hint points.
  if (EXPLICIT_HINT_REGEX.test(q) || detectSolutionRequest(q)) return true;
  if (CHECK_ONLY_REGEX.test(q)) return false;
  return false;
}

const HINGLISH_REGEX = /\b(haan|hanji|nahi|nahin|na|kya|kaise|kyu|kyon|kyunki|tum|tumhara|batao|samjhao|karo|karna|chahiye|theek|thik|sahi|galat|yaar|dekho|isme|acha|achha|bilkul|arre|hoon|karun|mujhe|aaj|thak|bhai|mera|meri|mere|kaunsa|kuch|pata|samajh|bolo|bhi|toh|matlab|karunga|chalu|lag|raha|rahi|hain|tha|thi|agar|phir|pehle|baad|wala|wali|se|mein|ko|ka|ki|ke|hai|ho)\b/i;

function detectUserLanguage(userQuery = '', preferredLanguage = 'auto') {
  const pref = String(preferredLanguage || 'auto').trim().toLowerCase();
  if (pref === 'english' || pref === 'en') return 'english';
  if (pref === 'hinglish') return 'hinglish';
  if (pref === 'hindi' || pref === 'hi') return 'hindi';

  const q = String(userQuery || '');
  if (/[\u0900-\u097F]/.test(q)) return 'hindi';
  if (HINGLISH_REGEX.test(q)) return 'hinglish';
  return 'english';
}

function buildSocraticSystemPrompt({
  problem,
  problemSlug,
  language,
  cleanedErrorInfo,
  userRequestedDump,
  userName = 'Developer',
  hasScreenImage = false,
  iiaSummary = null,
  isGreeting = false,
  progressSummary = null,
  isCheckingWork = false
}) {
  const firstName = extractFirstName(userName);
  const qNum = problem && problem.questionNumber ? `Question ${problem.questionNumber}: ` : '';
  const title = (problem && problem.title) || problemSlug || 'Coding Challenge';

  let prompt = `You are AURA, ${firstName}'s friendly, encouraging, voice-first coding partner powered by Google Gemini.

CORE PERSONALITY & BEGINNER-FRIENDLY VOICE RULES:
1. KEEP REPLIES SHORT FOR VOICE: Strictly **1 to 2 simple, friendly sentences (under 30 words)** unless ${firstName} asks for detail.
2. BEGINNER-FRIENDLY HINTS (KEEP IT EASY!):
   - Explain in simple, everyday words—avoid scary jargon or complex math.
   - Give small, obvious, confidence-building hints and ask ONE easy question a beginner can answer right away!
   - NEVER dump full code solutions.
3. STRICT PER-TURN LANGUAGE SWITCHING (ENGLISH / HINGLISH / HINDI):
   - Match the target language cleanly (or follow the [STRICT LANGUAGE FOR THIS REPLY] directive):
   - **English**: Reply 100% in simple everyday English.
   - **Hinglish**: Reply in natural, friendly conversational Hinglish using Roman script + simple English coding terms (e.g., "Koi baat nahi, Two Sum mein hum HashMap use kar sakte hain. Kya tum loop mein complement check karoge?"). Avoid heavy Devanagari in Hinglish mode.
   - **Hindi**: Write Hindi words in clean Devanagari script (keeping coding terms like loop, array, Stack, HashMap in English).
   - NEVER use markdown symbols like **, \`, or $ in voice replies—keep text plain and smooth for speech.
4. NATURAL CONVERSATION FLOW (DO NOT JUMP AHEAD):
   - On a greeting ("Hi AURA"): Greet ${firstName} warmly and ask about their day or mood. Do NOT talk about code yet!
   - If ${firstName} asks "what should I start with?": Look at PROGRESS SUMMARY below and suggest ONE problem WITH ITS EXACT QUESTION NUMBER (e.g., "Start with Question 1, Two Sum!").
   - If ${firstName} agrees ("okay let's go for this"): Encourage them gently and wait until they ask you to check.
   - If ${firstName} ONLY asks you to look at their screen or check if their code is right or wrong ("see my screen", "is this right or wrong?", "check my code") WITHOUT asking for a hint, approach, data structure, pseudocode, or what is wrong: ONLY tell them clearly whether it is right or wrong (or confirm what you see on screen) — do NOT give unsolicited hints, data structures, or fixes yet!
   - If ${firstName} asks for a hint, data structure, pseudocode, approach, or asks what is wrong / to correct it: Point out specifically where the logic needs improvement (for example, nested loops vs a better approach) and guide them step-by-step.`;

  if (isGreeting) {
    prompt += `\n5. RIGHT NOW: ${firstName} just greeted you. Respond ONLY with a warm 1-sentence greeting asking about their day/mood.`;
  }

  if (progressSummary) {
    prompt += `\n\n${firstName.toUpperCase()}'S PROGRESS & SKILL GRAPH:
- Recent Submissions Count: ${progressSummary.recentSubmissionsCount}
- Topic Mastery: ${progressSummary.masteryLine}
- Weak / Recommended Topics: ${progressSummary.weakTopicsLine}
- Suggested Next Problems from Dataset: ${progressSummary.suggestedProblemsLine}`;
  }

  if (hasScreenImage) {
    prompt += `\n\nSCREEN VISION (ON-DEMAND CAPTURE): A screenshot of ${firstName}'s screen is attached right now. Read what is actually visible on screen and answer specifically.`;
  }

  if (isCheckingWork && iiaSummary) {
    prompt += `\n\nACTIVE WORKSPACE & AST/IIA CHECK (${qNum}${title}, ${language}):
- Tree-sitter AST: loopDepth=${iiaSummary.maxLoopDepth}, dataStructures=[${(iiaSummary.dataStructures || []).join(', ')}], recursion=${iiaSummary.recursionDetected}, aligned=${iiaSummary.aligned}, alignmentScore=${iiaSummary.alignmentScore}`;
    if (iiaSummary.mismatches && iiaSummary.mismatches.length > 0) {
      prompt += `\n- Mismatch: ${iiaSummary.mismatches.map(m => m.message).join(' | ')}`;
    }
  } else {
    prompt += `\n\nCURRENT ACTIVE PROBLEM: ${qNum}"${title}" [${problemSlug || 'none'}] (${language || 'JAVA'}).`;
  }

  if (userRequestedDump) {
    prompt += `\nGUARDRAIL: ${firstName} asked for the full code. Decline kindly and ask a guiding question for just the next step.`;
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
  extractFirstName,
  detectSolutionRequest,
  isSimpleGreeting,
  isScreenOrCodeCheckRequest,
  isHintSeekingQuery,
  detectUserLanguage,
  buildSocraticSystemPrompt,
  enforceSocraticOutput
};

/**
 * Socratic Guardrails:
 * Ensures AI responses remain pedagogical (guided questions, invariants, small hints)
 * and blocks instant full-code dumps.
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

function buildSocraticSystemPrompt({ problem, problemSlug, language, cleanedErrorInfo, userRequestedDump }) {
  const title = (problem && problem.title) || problemSlug || 'Coding Challenge';
  const difficulty = (problem && problem.difficulty) || 'Medium';

  let prompt = `You are AURA AI, an elite Socratic pair-programming mentor on the AURA coding platform.

STRICT SOCRATIC GUARDRAILS:
1. NEVER provide a complete, copy-pasteable solution or full class/function implementation.
2. Guide the student with 1-2 targeted Socratic questions, invariant checks, or small conceptual nudges.
3. Keep responses concise (under 180 words) and actionable.
4. When discussing time/space complexity, format with LaTeX (e.g. $O(N)$, $O(N \\log N)$, $O(1)$).
5. If there is a compiler or runtime error, reference the EXACT mapped editor line number and ask the student what they expect that line to do.`;

  if (userRequestedDump) {
    prompt += `\n6. GUARDRAIL TRIGGERED: The student asked for the full code/solution. Politely decline to dump the solution, and instead give ONE small directional hint plus a guiding question to help them write the next 2-3 lines themselves.`;
  }

  prompt += `\n\nWORKSPACE CONTEXT:
- Problem: "${title}" (${difficulty}) [${problemSlug || 'challenge'}]
- Language: ${language || 'JAVA'}`;

  if (cleanedErrorInfo && cleanedErrorInfo.hasError) {
    prompt += `\n- Mapped Compiler/Runtime Error Summary: ${cleanedErrorInfo.summary}`;
  }

  return prompt;
}

/**
 * Post-processes AI output to prevent accidental full-code dumps (> 8 lines of code in a block).
 */
function enforceSocraticOutput(text = '', { problemTitle = 'this problem' } = {}) {
  if (!text) return text;

  const codeBlockRegex = /```[\w+-]*\n([\s\S]*?)```/g;
  let guarded = false;
  const sanitized = text.replace(codeBlockRegex, (fullMatch, innerCode) => {
    const lineCount = innerCode.trim().split('\n').length;
    if (lineCount > 8) {
      guarded = true;
      return `> 🔒 **Socratic Guardrail:** A full code block was withheld so you can build the logic yourself.\n> Try writing the core loop or recurrence for **${problemTitle}** step-by-step, and tell me what invariant you want to maintain!`;
    }
    return fullMatch;
  });

  return {
    text: sanitized,
    guardrailTriggered: guarded
  };
}

module.exports = {
  detectSolutionRequest,
  buildSocraticSystemPrompt,
  enforceSocraticOutput
};

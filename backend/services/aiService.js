const problemStore = require('../models/ProblemStore');

class AIService {
  /**
   * Generates guided, Socratic pedagogical feedback based on code, error context, and user question.
   */
  async generateSocraticResponse({ problemSlug, language = 'JAVA', code = '', errorMessage = '', userQuery = '' }) {
    const problem = problemStore.getProblemBySlug(problemSlug) || { title: problemSlug || 'Coding Challenge' };

    const queryLower = (userQuery || '').toLowerCase();
    const errorLower = (errorMessage || '').toLowerCase();

    let SocraticGuidance = '';

    // Analysis 1: Index out of bounds or NullPointer error detection
    if (errorLower.includes('arrayindexoutofboundsexception') || errorLower.includes('out of bounds')) {
      SocraticGuidance = `### 🔍 Socratic Diagnostic: Array Index Out of Bounds

You hit an \`ArrayIndexOutOfBoundsException\`. In **${language}**, array indices range strictly from \`0\` to \`array.length - 1\`.

**Key Observation to Inspect:**
- Check your loop termination boundary. Are you using \`i <= array.length\` instead of \`i < array.length\`?
- If accessing \`array[i + 1]\`, ensure your loop stops at \`i < array.length - 1\`.

> 💡 **Self-Correction Action:** Examine line-by-line where index dereferencing occurs in your loop and test with a 2-element array manually.`;

    } else if (errorLower.includes('nullpointerexception') || errorLower.includes('npe') || errorLower.includes('cannot read property')) {
      SocraticGuidance = `### 🔍 Socratic Diagnostic: Null Pointer Reference

A reference variable was accessed before being initialized or after pointing to \`null\`.

**Questions to Consider:**
- If working with TreeNodes or ListNodes (e.g., \`node.next\` or \`node.left\`), are you checking \`if (node != null)\` before accessing its fields?
- Trace your base case in recursion: Is your recursive call stopping when reaching a leaf node?`;

    } else if (queryLower.includes('time complexity') || queryLower.includes('optimization') || queryLower.includes('faster')) {
      SocraticGuidance = `### ⏱️ Performance & Complexity Analysis

For **${problem.title}**:
- **Brute Force Approach:** Nested loops usually yield $O(N^2)$ time complexity.
- **Optimal Strategy:** Can you trade space for time using a **HashMap** or **HashSet** to achieve $O(N)$ linear time?
- **Two-Pointer Alternative:** If the array can be sorted, a two-pointer technique achieves $O(N \\log N)$ time and $O(1)$ auxiliary space.

> ❓ **Reflective Question:** What redundant work is your current implementation repeating across iterations?`;

    } else if (queryLower.includes('hint') || queryLower.includes('logic') || queryLower.includes('how to solve')) {
      SocraticGuidance = `### 💡 Guided Concept Hint for "${problem.title}"

1. **Understand the Goal:** Carefully map the input constraints and target output requirements.
2. **Break into Sub-problems:** Write out the state transition or dry-run a tiny sample input on paper first.
3. **Edge Cases to Guard:** Consider empty inputs, single-element arrays, negative values, or duplicate keys.

> 🛠️ **Next Step:** What algorithm or data structure best maintains fast lookup for elements you've already seen?`;

    } else {
      // General Socratic feedback synthesis
      SocraticGuidance = `### 🤖 AURA Socratic Pair-Programmer

I examined your **${language}** code for **${problem.title}**.

${code ? '**Code Inspection Notice:** Your code structure is set up. Let\'s step through your logic.' : ''}
${errorMessage ? `**Observed Output / Stderr:** \`${errorMessage}\`` : ''}

**Guided Socratic Feedback:**
- **Step 1:** Review your variable initializations and loop invariants.
- **Step 2:** Verify that your method signature matches the expected return type for **${problem.title}**.
- **Step 3:** Test your solution against the sample test cases provided in the workspace pane.

> 💬 Ask me a specific question like *"Why is my loop failing?"* or *"How do I optimize time complexity?"* to explore further!`;
    }

    return {
      success: true,
      replyText: SocraticGuidance,
      problemTitle: problem.title,
      timestamp: new Date().toISOString()
    };
  }
}

module.exports = new AIService();

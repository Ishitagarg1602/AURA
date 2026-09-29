/**
 * Compares and evaluates execution stdout against expected test case output.
 */

/**
 * Normalizes stdout text by handling line breaks and trailing spaces.
 * @param {string} text 
 * @returns {string} Normalized string
 */
function normalizeOutput(text) {
  if (text === null || text === undefined) return '';
  return text
    .toString()
    .replace(/\r\n/g, '\n') // Normalize Windows line endings
    .replace(/\r/g, '\n')   // Normalize Mac line endings
    .split('\n')
    .map(line => line.trimEnd()) // Remove trailing whitespace per line
    .join('\n')
    .trim(); // Trim leading/trailing blank lines
}

/**
 * Compares actual output with expected output.
 * @param {string} actualOutput 
 * @param {string} expectedOutput 
 * @returns {Object} { passed: boolean, actualNormalized: string, expectedNormalized: string, diff: Array }
 */
function compareOutput(actualOutput, expectedOutput) {
  const normActual = normalizeOutput(actualOutput);
  const normExpected = normalizeOutput(expectedOutput);

  const passed = normActual === normExpected;

  const actualLines = normActual.split('\n');
  const expectedLines = normExpected.split('\n');
  
  const diff = [];
  const maxLines = Math.max(actualLines.length, expectedLines.length);

  for (let i = 0; i < maxLines; i++) {
    const act = actualLines[i] !== undefined ? actualLines[i] : null;
    const exp = expectedLines[i] !== undefined ? expectedLines[i] : null;
    const lineMatch = act === exp;

    diff.push({
      lineNumber: i + 1,
      matched: lineMatch,
      actual: act,
      expected: exp
    });
  }

  return {
    passed,
    actualNormalized: normActual,
    expectedNormalized: normExpected,
    diff
  };
}

module.exports = {
  normalizeOutput,
  compareOutput
};

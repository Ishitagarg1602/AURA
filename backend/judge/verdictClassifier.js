/**
 * Standardized Verdict Constants for AURA Coding Platform
 */
const VERDICTS = {
  ACCEPTED: 'ACCEPTED',
  WRONG_ANSWER: 'WRONG_ANSWER',
  COMPILATION_ERROR: 'COMPILATION_ERROR',
  TIME_LIMIT_EXCEEDED: 'TIME_LIMIT_EXCEEDED',
  RUNTIME_ERROR: 'RUNTIME_ERROR'
};

/**
 * Determines the final verdict for a run or submission based on test results and process execution details.
 * 
 * @param {Object} executionParams
 * @param {boolean} [executionParams.isCompilationError] - True if compiler failed
 * @param {boolean} [executionParams.isTimeout] - True if process exceeded execution time cap
 * @param {boolean} [executionParams.isRuntimeError] - True if non-zero exit code or exception
 * @param {Array<Object>} [executionParams.testResults] - List of evaluated test cases [{ passed: true/false }]
 * @returns {string} One of the VERDICTS constants
 */
function classifyVerdict({ isCompilationError, isTimeout, isRuntimeError, testResults = [] }) {
  if (isCompilationError) {
    return VERDICTS.COMPILATION_ERROR;
  }

  if (isTimeout) {
    return VERDICTS.TIME_LIMIT_EXCEEDED;
  }

  if (isRuntimeError) {
    return VERDICTS.RUNTIME_ERROR;
  }

  if (testResults.length === 0) {
    return VERDICTS.RUNTIME_ERROR;
  }

  const allPassed = testResults.every(tr => tr.passed === true);
  
  if (allPassed) {
    return VERDICTS.ACCEPTED;
  } else {
    return VERDICTS.WRONG_ANSWER;
  }
}

module.exports = {
  VERDICTS,
  classifyVerdict
};

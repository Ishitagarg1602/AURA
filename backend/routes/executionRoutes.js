const express = require('express');
const router = express.Router();

const problemStore = require('../models/ProblemStore');
const submissionStore = require('../models/SubmissionStore');
const { runJava } = require('../compilers/javaRunner');
const { runCpp } = require('../compilers/cppRunner');
const { compareOutput } = require('../judge/outputComparer');
const { classifyVerdict } = require('../judge/verdictClassifier');

/**
 * Normalizes language string identifier.
 * @param {string} lang 
 * @returns {'JAVA' | 'CPP' | null}
 */
function normalizeLanguage(lang) {
  if (!lang || typeof lang !== 'string') return null;
  const upper = lang.trim().toUpperCase();
  if (upper === 'JAVA') return 'JAVA';
  if (upper === 'CPP' || upper === 'C++') return 'CPP';
  return null;
}

/**
 * Executes user code against a given set of test cases.
 * 
 * @param {string} language - 'JAVA' or 'CPP'
 * @param {string} code - Source code
 * @param {Array<Object>} testCases - List of test case objects [{ input, expectedOutput }]
 * @returns {Promise<Object>} Unified execution results, metrics, and test case outcomes
 */
async function runCodeAgainstTestCases(language, code, testCases = []) {
  const runner = language === 'JAVA' ? runJava : runCpp;
  
  let maxExecutionTimeMs = 0;
  let maxMemoryUsedKb = 0;
  let isCompilationError = false;
  let isTimeout = false;
  let isRuntimeError = false;
  let compilerOutput = '';
  
  const testCaseResults = [];

  // If no test cases are provided, execute code once with empty input
  const casesToRun = testCases.length > 0 ? testCases : [{ testCaseIndex: 1, input: '', expectedOutput: '' }];

  for (let i = 0; i < casesToRun.length; i++) {
    const tc = casesToRun[i];
    const input = tc.input !== undefined && tc.input !== null ? String(tc.input) : '';
    const expectedOutput = tc.expectedOutput !== undefined && tc.expectedOutput !== null ? String(tc.expectedOutput) : '';

    const runRes = await runner(code, input);

    // If compilation error occurs, break early on first test case
    if (runRes.isCompilationError) {
      isCompilationError = true;
      compilerOutput = runRes.compilerOutput || runRes.stderr || 'Compilation Error';
      maxExecutionTimeMs = runRes.executionTimeMs || 0;
      maxMemoryUsedKb = runRes.memoryUsedKb || 0;

      testCaseResults.push({
        testCaseIndex: tc.testCaseIndex || (i + 1),
        passed: false,
        input,
        expectedOutput,
        actualOutput: compilerOutput,
        stderr: runRes.stderr
      });
      break;
    }

    if (runRes.isTimeout) {
      isTimeout = true;
    }

    if (runRes.isRuntimeError) {
      isRuntimeError = true;
    }

    maxExecutionTimeMs = Math.max(maxExecutionTimeMs, runRes.executionTimeMs || 0);
    maxMemoryUsedKb = Math.max(maxMemoryUsedKb, runRes.memoryUsedKb || 0);

    const comparison = compareOutput(runRes.stdout, expectedOutput);

    testCaseResults.push({
      testCaseIndex: tc.testCaseIndex || (i + 1),
      passed: comparison.passed,
      input,
      expectedOutput,
      actualOutput: runRes.stdout,
      stderr: runRes.stderr,
      executionTimeMs: runRes.executionTimeMs,
      memoryUsedKb: runRes.memoryUsedKb
    });
  }

  const verdict = classifyVerdict({
    isCompilationError,
    isTimeout,
    isRuntimeError,
    testResults: testCaseResults
  });

  return {
    verdict,
    executionTimeMs: maxExecutionTimeMs,
    memoryUsedKb: maxMemoryUsedKb,
    compilerOutput,
    testCaseResults
  };
}

/**
 * POST /api/run
 * Runs code against sample/public test cases for candidate feedback.
 */
router.post('/run', async (req, res) => {
  try {
    const { problemSlug, language, code } = req.body;

    if (!problemSlug || !language || code === undefined || code === null) {
      return res.status(400).json({
        success: false,
        error: 'Missing required parameters: problemSlug, language, code.'
      });
    }

    const normLang = normalizeLanguage(language);
    if (!normLang) {
      return res.status(400).json({
        success: false,
        error: `Unsupported language '${language}'. Supported languages: JAVA, CPP.`
      });
    }

    // Retrieve problem details (including sample test cases)
    const problem = problemStore.getProblemBySlug(problemSlug);
    if (!problem) {
      return res.status(404).json({
        success: false,
        error: `Problem '${problemSlug}' not found.`
      });
    }

    const sampleCases = problem.sampleTestCases || [];
    const execResult = await runCodeAgainstTestCases(normLang, code, sampleCases);

    res.json({
      verdict: execResult.verdict,
      executionTimeMs: execResult.executionTimeMs,
      memoryUsedKb: execResult.memoryUsedKb,
      testCaseResults: execResult.testCaseResults,
      compilerOutput: execResult.compilerOutput
    });

  } catch (error) {
    console.error('[ExecutionRoutes] /api/run error:', error);
    res.status(500).json({
      success: false,
      error: `Internal server execution error: ${error.message}`
    });
  }
});

/**
 * POST /api/submit
 * Submits code against full secret test suite, evaluates verdict, and saves submission record.
 */
router.post('/submit', async (req, res) => {
  try {
    const { problemSlug, language, code } = req.body;

    if (!problemSlug || !language || code === undefined || code === null) {
      return res.status(400).json({
        success: false,
        error: 'Missing required parameters: problemSlug, language, code.'
      });
    }

    const normLang = normalizeLanguage(language);
    if (!normLang) {
      return res.status(400).json({
        success: false,
        error: `Unsupported language '${language}'. Supported languages: JAVA, CPP.`
      });
    }

    // Retrieve internal problem details (including secret test cases)
    const problem = problemStore.getInternalProblemBySlug(problemSlug);
    if (!problem) {
      return res.status(404).json({
        success: false,
        error: `Problem '${problemSlug}' not found.`
      });
    }

    const secretCases = problem.secretTestCases && problem.secretTestCases.length > 0
      ? problem.secretTestCases
      : (problem.sampleTestCases || []);

    const execResult = await runCodeAgainstTestCases(normLang, code, secretCases);
    const passedCount = execResult.testCaseResults.filter(tc => tc.passed).length;
    const totalTestCases = secretCases.length;

    // Save submission record into SubmissionStore
    const submissionRecord = submissionStore.saveSubmission({
      problemSlug: problem.slug,
      language: normLang,
      code,
      verdict: execResult.verdict,
      totalTestCases,
      passedCount,
      executionTimeMs: execResult.executionTimeMs,
      memoryUsedKb: execResult.memoryUsedKb
    });

    res.json({
      submissionId: submissionRecord.submissionId,
      verdict: submissionRecord.verdict,
      totalTestCases: submissionRecord.totalTestCases,
      passedCount: submissionRecord.passedCount,
      executionTimeMs: submissionRecord.executionTimeMs,
      memoryUsedKb: submissionRecord.memoryUsedKb,
      submittedAt: submissionRecord.submittedAt
    });

  } catch (error) {
    console.error('[ExecutionRoutes] /api/submit error:', error);
    res.status(500).json({
      success: false,
      error: `Internal server submission error: ${error.message}`
    });
  }
});

module.exports = router;

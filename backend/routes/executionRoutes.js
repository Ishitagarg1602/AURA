const express = require('express');
const router = express.Router();

const problemStore = require('../models/ProblemStore');
const { submissionRepository, hintSessionRepository, userRepository } = require('../db/repositories/dbRepositories');
const independenceScoreService = require('../services/independenceScoreService');
const auraCognitiveEngine = require('../services/auraCognitiveEngine');
const { optionalAuthenticateToken } = require('../middleware/authMiddleware');
const { preprocessCompilerError } = require('../services/contextPreprocessor');
const { runJava } = require('../compilers/javaRunner');
const { runCpp } = require('../compilers/cppRunner');
const { compareOutput } = require('../judge/outputComparer');
const { VERDICTS, classifyVerdict } = require('../judge/verdictClassifier');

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
 * Executes user code against a given set of test cases with problem limits.
 */
async function executeCodeSuite(language, code, testCases = [], options = {}) {
  const runner = language === 'JAVA' ? runJava : runCpp;
  const timeoutMs = options.timeLimitMs || 2000;

  let maxExecutionTimeMs = 0;
  let maxMemoryUsedKb = 0;
  let isCompilationError = false;
  let isTimeout = false;
  let isRuntimeError = false;
  let compilerOutput = '';
  
  const testCaseResults = [];

  const casesToRun = testCases.length > 0 ? testCases : [{ testCaseIndex: 1, input: '', expectedOutput: '' }];

  for (let i = 0; i < casesToRun.length; i++) {
    const tc = casesToRun[i];
    const input = tc.input !== undefined && tc.input !== null ? String(tc.input) : '';
    const expectedOutput = tc.expectedOutput !== undefined && tc.expectedOutput !== null ? String(tc.expectedOutput) : '';

    const runRes = await runner(code, input, { timeoutMs });

    // Stop execution early if compilation error occurs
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

    // If a test case fails or times out during submission, we can record progress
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
 * RUN CODE: Executes ONLY sample/public test cases. Never stores in DB.
 * Returns inputs, expected outputs, actual outputs, and diffs to candidate.
 */
router.post('/run', async (req, res) => {
  try {
    const { problemSlug, language, code, customInput } = req.body;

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

    const problem = problemStore.getProblemBySlug(problemSlug);
    if (!problem) {
      return res.status(404).json({
        success: false,
        error: `Problem '${problemSlug}' not found.`
      });
    }

    let sampleCases = problem.sampleTestCases || [];
    if (customInput !== undefined && customInput !== null && customInput.trim() !== '') {
      sampleCases = [{ testCaseIndex: 1, input: customInput.trim(), expectedOutput: '' }];
    }

    const execResult = await executeCodeSuite(normLang, code, sampleCases, {
      timeLimitMs: problem.timeLimitMs || 2000
    });

    const preprocessedError = execResult.compilerOutput
      ? preprocessCompilerError(execResult.compilerOutput, normLang, { userCode: code })
      : null;

    res.json({
      verdict: execResult.verdict,
      executionTimeMs: execResult.executionTimeMs,
      memoryUsedKb: execResult.memoryUsedKb,
      testCaseResults: execResult.testCaseResults,
      compilerOutput: execResult.compilerOutput,
      mappedErrors: preprocessedError ? preprocessedError.mappedErrors : []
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
 * SUBMIT CODE: Executes against secret test suite. Saves official submission record to DB.
 * NEVER exposes hidden test case inputs/outputs to frontend.
 */
router.post('/submit', optionalAuthenticateToken, async (req, res) => {
  try {
    const { problemSlug, language, code } = req.body;
    const userId = (req.user && req.user.userId) || req.body.userId || 'guest_user';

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

    const problem = problemStore.getInternalProblemBySlug(problemSlug);
    if (!problem) {
      return res.status(404).json({
        success: false,
        error: `Problem '${problemSlug}' not found.`
      });
    }

    const sampleCases = problem.sampleTestCases || [];
    const secretCases = problem.secretTestCases && problem.secretTestCases.length > 0
      ? problem.secretTestCases
      : sampleCases;

    const execResult = await executeCodeSuite(normLang, code, secretCases, {
      timeLimitMs: problem.timeLimitMs || 2000
    });

    const testsPassed = execResult.testCaseResults.filter(tc => tc.passed).length;
    const totalTests = secretCases.length;

    // Build public sample test case results by reusing matching evaluated cases or running missing sample cases
    const resultByInput = new Map(
      execResult.testCaseResults.map(r => [String(r.input || '').trim(), r])
    );
    const sampleCaseResults = [];
    for (let i = 0; i < sampleCases.length; i++) {
      const sc = sampleCases[i];
      const normIn = String(sc.input || '').trim();
      const matched = resultByInput.get(normIn);
      if (matched) {
        sampleCaseResults.push({
          ...matched,
          testCaseIndex: sc.testCaseIndex || (i + 1),
          isSample: true
        });
      } else if (execResult.verdict === VERDICTS.COMPILATION_ERROR) {
        sampleCaseResults.push({
          testCaseIndex: sc.testCaseIndex || (i + 1),
          passed: false,
          input: normIn,
          expectedOutput: sc.expectedOutput || '',
          actualOutput: execResult.compilerOutput || '',
          stderr: execResult.compilerOutput || '',
          isSample: true
        });
      } else {
        const single = await executeCodeSuite(normLang, code, [sc], {
          timeLimitMs: problem.timeLimitMs || 2000
        });
        const r = single.testCaseResults[0] || {
          testCaseIndex: sc.testCaseIndex || (i + 1),
          passed: false,
          input: normIn,
          expectedOutput: sc.expectedOutput || '',
          actualOutput: single.compilerOutput || '',
          stderr: single.compilerOutput || ''
        };
        sampleCaseResults.push({ ...r, testCaseIndex: sc.testCaseIndex || (i + 1), isSample: true });
      }
    }

    const sampleInputSet = new Set(sampleCases.map(sc => String(sc.input || '').trim()));
    const testCaseStatuses = execResult.testCaseResults.map((tc, idx) => ({
      testCaseIndex: tc.testCaseIndex || (idx + 1),
      passed: Boolean(tc.passed),
      isSample: sampleInputSet.has(String(tc.input || '').trim())
    }));

    // Expose ONLY the first failed test case (LeetCode-style) without exposing all hidden test cases
    const firstFailedSample = sampleCaseResults.find(tc => !tc.passed);
    const firstFailedAnyIdx = execResult.testCaseResults.findIndex(tc => !tc.passed);
    const firstFailedRaw = firstFailedSample || (firstFailedAnyIdx !== -1 ? execResult.testCaseResults[firstFailedAnyIdx] : null);
    const firstFailedCase = firstFailedRaw ? {
      testCaseIndex: firstFailedSample ? firstFailedSample.testCaseIndex : (firstFailedRaw.testCaseIndex || (firstFailedAnyIdx + 1)),
      isSample: Boolean(firstFailedSample),
      passed: false,
      input: firstFailedRaw.input,
      expectedOutput: firstFailedRaw.expectedOutput,
      actualOutput: firstFailedRaw.actualOutput,
      stderr: firstFailedRaw.stderr || ''
    } : null;

    // Fetch hint session state & compute Independence Score I(S)
    const hintState = await hintSessionRepository.getOrCreate(userId, problem.slug);
    const { aiTurnsUsed = 0, unresolvedCriticalAlerts = 0 } = req.body;
    const scoreResult = independenceScoreService.calculate({
      verdict: execResult.verdict,
      testsPassed,
      totalTests,
      hintPenaltyPoints: hintState.penaltyPoints || 0,
      hintTierUsed: hintState.currentTier || 0,
      aiTurnsUsed,
      unresolvedCriticalAlerts
    });

    // Save official submission record into PostgreSQL / SubmissionStore
    const primaryTopic = (problem.tags && problem.tags[0]) || problem.category || 'Algorithms';
    const submissionRecord = await submissionRepository.saveSubmission({
      userId,
      problemId: problem.slug,
      problemSlug: problem.slug,
      problemTitle: problem.title,
      category: primaryTopic,
      language: normLang,
      code,
      verdict: execResult.verdict,
      testsPassed,
      totalTests,
      runtime: execResult.executionTimeMs,
      memory: execResult.memoryUsedKb,
      compilerOutput: execResult.compilerOutput,
      firstFailedCase,
      testCaseStatuses,
      independenceScore: scoreResult.independenceScore,
      hintTierUsed: hintState.currentTier || 0
    });

    // Record submission outcome in user's Skill Graph & DB score
    auraCognitiveEngine.recordOutcome(userId, {
      topic: primaryTopic,
      solved: execResult.verdict === 'ACCEPTED',
      independent: scoreResult.independenceScore >= 80
    });
    const deltaPts = execResult.verdict === 'ACCEPTED'
      ? Math.max(25, Math.round(60 * ((scoreResult.independenceScore || 80) / 100)))
      : 0;
    userRepository.updateUserScore(userId, deltaPts, scoreResult.independenceScore).catch(() => {});

    // Balanced response: overall pass/fail statuses, public sample results, and first failing case only (hidden suite stays protected)
    res.json({
      submissionId: submissionRecord.submissionId,
      userId: submissionRecord.userId,
      problemId: submissionRecord.problemId,
      language: submissionRecord.language,
      code: submissionRecord.code,
      verdict: submissionRecord.verdict,
      testsPassed: submissionRecord.testsPassed,
      totalTests: submissionRecord.totalTests,
      passedCount: submissionRecord.testsPassed,
      totalTestCases: submissionRecord.totalTests,
      sampleCaseResults,
      testCaseStatuses,
      firstFailedCase,
      runtime: submissionRecord.runtime,
      executionTimeMs: submissionRecord.runtime,
      memory: submissionRecord.memory,
      memoryUsedKb: submissionRecord.memory,
      independenceScore: scoreResult.independenceScore,
      independenceGrade: scoreResult.grade,
      independenceBreakdown: scoreResult.breakdown,
      hintTierUsed: hintState.currentTier || 0,
      createdAt: submissionRecord.createdAt,
      submittedAt: submissionRecord.createdAt,
      compilerOutput: submissionRecord.compilerOutput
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

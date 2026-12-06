import { useState, useCallback } from 'react';
import { getRealtimeHttpBase } from '../utils/realtimeConfig';

/**
 * useExecution hook for AURA Coding Platform
 * Manages /api/run sample executions and /api/submit official submissions.
 */
export function useExecution() {
  const [isRunning, setIsRunning] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [executionState, setExecutionState] = useState(null);
  const [executionError, setExecutionError] = useState(null);

  /**
   * Executes code against visible sample test cases via POST /api/run
   * @param {string} problemSlug 
   * @param {'JAVA' | 'CPP'} language 
   * @param {string} code 
   */
  const runCode = useCallback(async (problemSlug, language, code) => {
    if (isRunning || isSubmitting) return;
    setIsRunning(true);
    setExecutionError(null);

    try {
      const res = await fetch(`${getRealtimeHttpBase()}/api/run`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          problemSlug,
          language,
          code
        })
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || `Execution failed with HTTP status ${res.status}`);
      }

      const runResult = {
        ...data,
        executionCode: code,
        type: 'run'
      };
      setExecutionState(runResult);
      return runResult;
    } catch (err) {
      console.error('[useExecution] runCode error:', err);
      const errorResult = {
        type: 'run',
        verdict: 'RUNTIME_ERROR',
        compilerOutput: `[System Error] ${err.message}`,
        executionTimeMs: 0,
        memoryUsedKb: 0,
        testCaseResults: []
      };
      setExecutionState(errorResult);
      setExecutionError(err.message);
      return errorResult;
    } finally {
      setIsRunning(false);
    }
  }, [isRunning, isSubmitting]);

  /**
   * Submits code against full secret test suite via POST /api/submit
   * @param {string} problemSlug 
   * @param {'JAVA' | 'CPP'} language 
   * @param {string} code 
   */
  const submitCode = useCallback(async (problemSlug, language, code, options = {}) => {
    if (isSubmitting || isRunning) return;
    setIsSubmitting(true);
    setExecutionError(null);

    try {
      const headers = { 'Content-Type': 'application/json' };
      if (options.token) {
        headers.Authorization = `Bearer ${options.token}`;
      }
      const res = await fetch(`${getRealtimeHttpBase()}/api/submit`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          problemSlug,
          language,
          code,
          userId: options.userId || 'guest_user',
          aiTurnsUsed: options.aiTurnsUsed || 0,
          unresolvedCriticalAlerts: options.unresolvedCriticalAlerts || 0
        })
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || `Submission failed with HTTP status ${res.status}`);
      }

      const submitResult = {
        ...data,
        executionCode: code,
        type: 'submit'
      };
      setExecutionState(submitResult);
      return submitResult;
    } catch (err) {
      console.error('[useExecution] submitCode error:', err);
      const errorResult = {
        type: 'submit',
        verdict: 'RUNTIME_ERROR',
        compilerOutput: `[Submission Error] ${err.message}`,
        executionTimeMs: 0,
        memoryUsedKb: 0,
        totalTestCases: 0,
        passedCount: 0
      };
      setExecutionState(errorResult);
      setExecutionError(err.message);
      return errorResult;
    } finally {
      setIsSubmitting(false);
    }
  }, [isSubmitting, isRunning]);

  const clearExecution = useCallback(() => {
    setExecutionState(null);
    setExecutionError(null);
  }, []);

  return {
    isRunning,
    isSubmitting,
    executionState,
    executionError,
    runCode,
    submitCode,
    clearExecution
  };
}

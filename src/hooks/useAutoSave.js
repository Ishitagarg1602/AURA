import { useState, useEffect, useRef, useCallback } from 'react';

function slugToCamelCase(slugOrTitle) {
  if (!slugOrTitle) return 'solve';
  const clean = slugOrTitle.replace(/^prob_[a-z0-9]+_/i, '').replace(/[^a-zA-Z0-9]+/g, ' ');
  const words = clean.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'solve';
  let fn = words[0].toLowerCase();
  for (let i = 1; i < words.length; i++) {
    fn += words[i].charAt(0).toUpperCase() + words[i].slice(1).toLowerCase();
  }
  return fn;
}

export function isStaleTwoSumDraft(code, problemSlug) {
  if (!code || typeof code !== 'string') return false;
  const normSlug = (problemSlug || '').toLowerCase();
  const isTwoSumCode = code.includes('twoSum(') || code.includes('twoSum (');
  const isNotTwoSumProblem = normSlug !== 'two-sum' && normSlug !== 'two_sum' && normSlug !== 'prob_arr_001';
  return isTwoSumCode && isNotTwoSumProblem;
}

export function generateFallbackTemplate(problemSlug, language) {
  const normSlug = (problemSlug || '').toLowerCase();
  const fnName = slugToCamelCase(problemSlug);

  if (normSlug === 'two-sum' || normSlug === 'prob_arr_001') {
    return language === 'JAVA'
      ? `import java.util.*;\n\nclass Solution {\n    public int[] twoSum(int[] nums, int target) {\n        // Write your solution here\n        return new int[]{};\n    }\n}\n`
      : `#include <iostream>\n#include <vector>\n#include <unordered_map>\n#include <string>\n\nusing namespace std;\n\nclass Solution {\npublic:\n    vector<int> twoSum(vector<int>& nums, int target) {\n        // Write your solution here\n        return {};\n    }\n};\n`;
  }

  if (normSlug.includes('climb') || normSlug.includes('stairs')) {
    return language === 'JAVA'
      ? `import java.util.*;\n\nclass Solution {\n    public int climbStairs(int n) {\n        // Write your solution here\n        return 0;\n    }\n}\n`
      : `#include <iostream>\n#include <vector>\n\nusing namespace std;\n\nclass Solution {\npublic:\n    int climbStairs(int n) {\n        // Write your solution here\n        return 0;\n    }\n};\n`;
  }

  if (normSlug.includes('tree')) {
    return language === 'JAVA'
      ? `import java.util.*;\n\nclass Solution {\n    public int ${fnName}(int[] preorder, int[] inorder) {\n        // Write your solution here\n        return 1;\n    }\n}\n`
      : `#include <iostream>\n#include <vector>\n\nusing namespace std;\n\nclass Solution {\npublic:\n    int ${fnName}(vector<int>& preorder, vector<int>& inorder) {\n        // Write your solution here\n        return 1;\n    }\n};\n`;
  }

  if (language === 'JAVA') {
    return `import java.util.*;\n\nclass Solution {\n    public int ${fnName}(int[] nums) {\n        // Write your solution here\n        return 0;\n    }\n}\n`;
  } else {
    return `#include <iostream>\n#include <vector>\n#include <string>\n\nusing namespace std;\n\nclass Solution {\npublic:\n    int ${fnName}(vector<int>& nums) {\n        // Write your solution here\n        return 0;\n    }\n};\n`;
  }
}

/**
 * Builds the isolated localStorage key for a user, problem, and language draft.
 */
export function getDraftKey(problemSlug, language, userId = 'guest') {
  if (!problemSlug || !language) return null;
  const uid = String(userId || 'guest').replace(/[^a-zA-Z0-9_-]/g, '_');
  return `aura_draft_${uid}_${problemSlug}_${language}`;
}

/**
 * Retrieves a saved draft from localStorage for the given user.
 */
export function loadSavedDraft(problemSlug, language, userId = 'guest') {
  const key = getDraftKey(problemSlug, language, userId);
  if (!key) return null;
  try {
    const val = localStorage.getItem(key);
    if (val !== null && typeof val === 'string' && val.trim().length > 0) {
      if (isStaleTwoSumDraft(val, problemSlug)) {
        localStorage.removeItem(key);
        return null;
      }
      return val;
    }
    return null;
  } catch (err) {
    console.error('[useAutoSave] loadSavedDraft error:', err);
    return null;
  }
}

/**
 * Persists a user-scoped code draft to localStorage.
 */
export function saveDraftLocally(problemSlug, language, code, userId = 'guest') {
  const key = getDraftKey(problemSlug, language, userId);
  if (!key || code === undefined || code === null) return false;
  if (typeof code !== 'string' || code.trim().length === 0) {
    return false;
  }
  // Don't save stale twoSum templates to non-twoSum problems
  if (isStaleTwoSumDraft(code, problemSlug)) {
    return false;
  }
  try {
    localStorage.setItem(key, code);
    return true;
  } catch (err) {
    console.error('[useAutoSave] saveDraftLocally error:', err);
    return false;
  }
}

/**
 * Removes a user-scoped saved draft from localStorage.
 */
export function clearSavedDraft(problemSlug, language, userId = 'guest') {
  const key = getDraftKey(problemSlug, language, userId);
  if (!key) return;
  try {
    localStorage.removeItem(key);
  } catch (err) {
    console.error('[useAutoSave] clearSavedDraft error:', err);
  }
}

/**
 * Resolves the initial code for a user/problem/language combination:
 * Returns the saved draft if one exists (and is not stale), otherwise returns problem-specific starter template.
 */
export function getInitialCode(problemSlug, language, problemObj = null, userId = 'guest') {
  const saved = loadSavedDraft(problemSlug, language, userId);
  if (saved !== null && !isStaleTwoSumDraft(saved, problemSlug)) {
    return saved;
  }
  if (problemObj && problemObj.starterTemplates && problemObj.starterTemplates[language]) {
    return problemObj.starterTemplates[language];
  }
  return generateFallbackTemplate(problemSlug, language);
}

/**
 * useAutoSave hook
 */
export function useAutoSave(arg1, arg2, arg3, arg4) {
  let problemSlug;
  let language;
  let code;
  let userId = 'guest';
  let delay = 1000;
  let enabled = true;

  if (typeof arg1 === 'object' && arg1 !== null) {
    problemSlug = arg1.problemSlug;
    language = arg1.language;
    code = arg1.code;
    if (arg1.userId) userId = arg1.userId;
    if (arg1.delay !== undefined) delay = arg1.delay;
    if (arg1.enabled !== undefined) enabled = arg1.enabled;
  } else {
    problemSlug = arg1;
    language = arg2;
    code = arg3;
    if (arg4 !== undefined) delay = arg4;
  }

  const [status, setStatus] = useState(() => {
    const existing = loadSavedDraft(problemSlug, language, userId);
    return existing !== null ? 'Saved' : 'Ready';
  });

  const timerRef = useRef(null);
  const lastSavedCodeRef = useRef(code);
  const activeParamsRef = useRef({ problemSlug, language, code, userId });

  useEffect(() => {
    activeParamsRef.current = { problemSlug, language, code, userId };
  }, [problemSlug, language, code, userId]);

  useEffect(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    const existing = loadSavedDraft(problemSlug, language, userId);
    lastSavedCodeRef.current = code;
    setStatus(existing !== null ? 'Saved' : 'Ready');

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [problemSlug, language, userId]);

  useEffect(() => {
    if (!enabled || !problemSlug || !language || code === undefined || code === null) {
      return;
    }

    if (code === lastSavedCodeRef.current) {
      return;
    }

    setStatus('Saving...');

    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }

    timerRef.current = setTimeout(() => {
      const key = getDraftKey(problemSlug, language, userId);
      if (key && code !== undefined && code !== null) {
        const success = saveDraftLocally(problemSlug, language, code, userId);
        if (success) {
          lastSavedCodeRef.current = code;
          setStatus('Saved');
        } else {
          setStatus('Ready');
        }
      }
      timerRef.current = null;
    }, delay);

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, [code, problemSlug, language, userId, delay, enabled]);

  const saveNow = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const { problemSlug: curSlug, language: curLang, code: curCode, userId: curUid } = activeParamsRef.current;
    if (curSlug && curLang && curCode !== undefined && curCode !== null) {
      const success = saveDraftLocally(curSlug, curLang, curCode, curUid);
      if (success) {
        lastSavedCodeRef.current = curCode;
        setStatus('Saved');
      }
    }
  }, []);

  return {
    status,
    autoSaveStatus: status,
    saveNow,
    clearDraft: () => clearSavedDraft(problemSlug, language, userId)
  };
}

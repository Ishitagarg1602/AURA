import { useState, useEffect, useRef, useCallback } from 'react';

export const STARTER_TEMPLATES = {
  JAVA: `import java.util.*;

class Solution {
    public int[] twoSum(int[] nums, int target) {
        // Write your solution here
        return new int[]{};
    }
}
`,
  CPP: `#include <iostream>
#include <vector>
#include <unordered_map>
#include <string>

using namespace std;

class Solution {
public:
    vector<int> twoSum(vector<int>& nums, int target) {
        // Write your solution here
        return {};
    }
};
`
};

/**
 * Builds the isolated localStorage key for a problem and language draft.
 * @param {string} problemSlug 
 * @param {'JAVA' | 'CPP'} language 
 * @returns {string | null}
 */
export function getDraftKey(problemSlug, language) {
  if (!problemSlug || !language) return null;
  return `aura_draft_${problemSlug}_${language}`;
}

/**
 * Retrieves a saved draft from localStorage.
 * Returns null if not found or empty.
 * @param {string} problemSlug 
 * @param {'JAVA' | 'CPP'} language 
 * @returns {string | null}
 */
export function loadSavedDraft(problemSlug, language) {
  const key = getDraftKey(problemSlug, language);
  if (!key) return null;
  try {
    const val = localStorage.getItem(key);
    if (val !== null && typeof val === 'string' && val.trim().length > 0) {
      return val;
    }
    return null;
  } catch (err) {
    console.error('[useAutoSave] loadSavedDraft error:', err);
    return null;
  }
}

/**
 * Persists a code draft to localStorage.
 * Skips empty or invalid state.
 * @param {string} problemSlug 
 * @param {'JAVA' | 'CPP'} language 
 * @param {string} code 
 * @returns {boolean}
 */
export function saveDraftLocally(problemSlug, language, code) {
  const key = getDraftKey(problemSlug, language);
  if (!key || code === undefined || code === null) return false;
  if (typeof code !== 'string' || code.trim().length === 0) {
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
 * Removes a saved draft from localStorage.
 * @param {string} problemSlug 
 * @param {'JAVA' | 'CPP'} language 
 */
export function clearSavedDraft(problemSlug, language) {
  const key = getDraftKey(problemSlug, language);
  if (!key) return;
  try {
    localStorage.removeItem(key);
  } catch (err) {
    console.error('[useAutoSave] clearSavedDraft error:', err);
  }
}

/**
 * Resolves the initial code for a problem/language combination:
 * Returns the saved draft if one exists, otherwise falls back to the starter template.
 * @param {string} problemSlug 
 * @param {'JAVA' | 'CPP'} language 
 * @returns {string}
 */
export function getInitialCode(problemSlug, language) {
  const saved = loadSavedDraft(problemSlug, language);
  if (saved !== null) {
    return saved;
  }
  return STARTER_TEMPLATES[language] || '';
}

/**
 * useAutoSave hook
 * Manages debounced local draft persistence for problem and language combinations.
 * 
 * Supports both object signature:
 *   useAutoSave({ problemSlug, language, code, delay })
 * and positional signature:
 *   useAutoSave(problemSlug, language, code, delay)
 */
export function useAutoSave(arg1, arg2, arg3, arg4) {
  let problemSlug;
  let language;
  let code;
  let delay = 1000;

  if (typeof arg1 === 'object' && arg1 !== null) {
    problemSlug = arg1.problemSlug;
    language = arg1.language;
    code = arg1.code;
    if (arg1.delay !== undefined) delay = arg1.delay;
  } else {
    problemSlug = arg1;
    language = arg2;
    code = arg3;
    if (arg4 !== undefined) delay = arg4;
  }

  const [status, setStatus] = useState(() => {
    const existing = loadSavedDraft(problemSlug, language);
    return existing !== null ? 'Saved' : 'Ready';
  });

  const timerRef = useRef(null);
  const lastSavedCodeRef = useRef(code);
  const activeParamsRef = useRef({ problemSlug, language, code });

  // Keep activeParamsRef fresh
  useEffect(() => {
    activeParamsRef.current = { problemSlug, language, code };
  }, [problemSlug, language, code]);

  // Synchronize when problemSlug or language changes
  useEffect(() => {
    // If there was an active timer from the previous problem/language, flush it first
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    const existing = loadSavedDraft(problemSlug, language);
    lastSavedCodeRef.current = code;
    setStatus(existing !== null ? 'Saved' : 'Ready');

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [problemSlug, language]);

  // Debounced auto-save effect
  useEffect(() => {
    if (!problemSlug || !language || code === undefined || code === null) {
      return;
    }

    // If code matches the last saved snapshot, no save needed
    if (code === lastSavedCodeRef.current) {
      return;
    }

    // Transition to Saving... state
    setStatus('Saving...');

    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }

    timerRef.current = setTimeout(() => {
      const key = getDraftKey(problemSlug, language);
      if (key && code !== undefined && code !== null) {
        const success = saveDraftLocally(problemSlug, language, code);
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
  }, [code, problemSlug, language, delay]);

  // Immediate save / flush helper
  const saveNow = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const { problemSlug: curSlug, language: curLang, code: curCode } = activeParamsRef.current;
    if (curSlug && curLang && curCode !== undefined && curCode !== null) {
      const success = saveDraftLocally(curSlug, curLang, curCode);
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
    clearDraft: () => clearSavedDraft(problemSlug, language)
  };
}

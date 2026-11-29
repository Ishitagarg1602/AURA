/**
 * Context Preprocessor:
 * Cleans raw javac / g++ compiler & runtime error output, strips internal temp paths,
 * and maps harness-shifted line numbers back to the user's Monaco editor line numbers.
 */

const JAVA_HARNESS_HEADER_LINES = 4; // import java.util.*; etc. prepended by javaHarness
const CPP_HARNESS_HEADER_LINES = 5;  // #include <bits/stdc++.h> etc. prepended by cppHarness

function stripTempPaths(rawText) {
  if (!rawText) return '';
  return rawText
    .replace(/[A-Za-z]:\\[^\s:]+\\(java_exec_|cpp_exec_)[^\\/\s:]+[\\/]/g, '')
    .replace(/\/[^\s:]+\/(java_exec_|cpp_exec_)[^/\s:]+\//g, '');
}

/**
 * Parses and cleans compiler/runtime errors and maps line numbers back to editor lines.
 * @param {string} rawError
 * @param {'JAVA'|'CPP'} language
 * @param {Object} [options]
 * @param {number} [options.lineOffset] - Custom harness line offset override
 * @param {string} [options.userCode] - User editor source code to extract offending line snippet
 */
function preprocessCompilerError(rawError, language = 'JAVA', options = {}) {
  if (!rawError || typeof rawError !== 'string' || !rawError.trim()) {
    return {
      hasError: false,
      cleanedError: '',
      mappedErrors: [],
      summary: ''
    };
  }

  const normLang = String(language || 'JAVA').toUpperCase() === 'CPP' ? 'CPP' : 'JAVA';
  const defaultOffset = normLang === 'JAVA' ? JAVA_HARNESS_HEADER_LINES : CPP_HARNESS_HEADER_LINES;
  const offset = Number.isInteger(options.lineOffset) ? options.lineOffset : defaultOffset;
  const codeLines = (options.userCode || '').split('\n');

  const stripped = stripTempPaths(rawError);
  const mappedErrors = [];

  const lines = stripped.split('\n').map(line => {
    // Java compiler pattern: Main.java:14: error: ';' expected
    // Or already sanitized: Solution.java:10: error: ...
    const javaMatch = line.match(/(?:Main|Solution)\.java:(\d+):\s*(error|warning|note)?\s*:?\s*(.*)/i);
    if (javaMatch) {
      const rawLine = parseInt(javaMatch[1], 10);
      const isAlreadySolution = /Solution\.java:/i.test(line);
      const editorLine = isAlreadySolution ? Math.max(1, rawLine) : Math.max(1, rawLine - offset);
      const severity = (javaMatch[2] || 'error').toLowerCase();
      const message = (javaMatch[3] || '').trim();
      const codeSnippet = codeLines[editorLine - 1] ? codeLines[editorLine - 1].trim() : undefined;

      mappedErrors.push({
        file: 'Solution.java',
        rawLine,
        editorLine,
        severity,
        message,
        codeSnippet
      });

      return line.replace(/(?:Main|Solution)\.java:\d+:/i, `Solution.java:${editorLine}:`);
    }

    // C++ compiler pattern: main.cpp:21:5: error: expected ';' before 'return'
    const cppMatch = line.match(/(?:main|solution)\.cpp:(\d+)(?::(\d+))?:\s*(fatal error|error|warning|note)?\s*:?\s*(.*)/i);
    if (cppMatch) {
      const rawLine = parseInt(cppMatch[1], 10);
      const column = cppMatch[2] ? parseInt(cppMatch[2], 10) : null;
      const isAlreadySolution = /solution\.cpp:/i.test(line);
      const editorLine = isAlreadySolution ? Math.max(1, rawLine) : Math.max(1, rawLine - offset);
      const severity = (cppMatch[3] || 'error').toLowerCase();
      const message = (cppMatch[4] || '').trim();
      const codeSnippet = codeLines[editorLine - 1] ? codeLines[editorLine - 1].trim() : undefined;

      mappedErrors.push({
        file: 'solution.cpp',
        rawLine,
        editorLine,
        column,
        severity,
        message,
        codeSnippet
      });

      return line.replace(/(?:main|solution)\.cpp:\d+(?::\d+)?:/i, `solution.cpp:${editorLine}${column ? `:${column}` : ''}:`);
    }

    return line;
  });

  const cleanedError = lines
    .filter((l, idx, arr) => l.trim() !== '' || (idx > 0 && arr[idx - 1].trim() !== ''))
    .join('\n')
    .trim();

  const primary = mappedErrors.find(e => e.severity.includes('error')) || mappedErrors[0];
  const summary = primary
    ? `Line ${primary.editorLine}: ${primary.message}`
    : cleanedError.split('\n')[0].slice(0, 180);

  return {
    hasError: true,
    cleanedError,
    mappedErrors,
    summary
  };
}

module.exports = {
  preprocessCompilerError,
  stripTempPaths,
  JAVA_HARNESS_HEADER_LINES,
  CPP_HARNESS_HEADER_LINES
};

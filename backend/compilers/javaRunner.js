const os = require('os');
const path = require('path');
const { createTempExecDir, writeSourceFile, cleanTempExecDir } = require('../utils/tempFileManager');
const {
  executeProcess,
  findSubdirBins,
  resolveBinaryCommand,
  buildPathEnvForBinary
} = require('./processExecutor');
const { RESOURCE_LIMITS } = require('../utils/resourceLimits');
const { wrapJavaHarness } = require('./javaHarness');

function getJdkCandidateDirs() {
  if (os.platform() !== 'win32') return [];
  const programFiles = process.env.ProgramFiles || 'C:\\Program Files';
  return [
    ...(process.env.JAVA_HOME ? [path.join(process.env.JAVA_HOME, 'bin')] : []),
    ...findSubdirBins(path.join(programFiles, 'Eclipse Adoptium'), 'jdk', 'bin'),
    ...findSubdirBins(path.join(programFiles, 'Java'), 'jdk', 'bin'),
    ...findSubdirBins(path.join(programFiles, 'Microsoft'), 'jdk', 'bin')
  ];
}

const jdkCandidateDirs = getJdkCandidateDirs();
const JAVAC_CMD = resolveBinaryCommand('javac', ['JAVAC_PATH'], jdkCandidateDirs);
const JAVA_CMD = resolveBinaryCommand('java', ['JAVA_PATH'], jdkCandidateDirs);
const JAVAC_ENV = buildPathEnvForBinary(JAVAC_CMD);
const JAVA_ENV = buildPathEnvForBinary(JAVA_CMD);

function sanitizeCompilerOutput(output, headerLineOffset = 4) {
  if (!output) return '';
  return output.split('\n').map(line => {
    return line.replace(/Main\.java:(\d+):/g, (match, p1) => {
      const lineNum = parseInt(p1, 10);
      const userLine = Math.max(1, lineNum - headerLineOffset);
      return `Solution.java:${userLine}:`;
    });
  }).join('\n');
}

/**
 * Java Compiler & Sandbox Execution Pipeline.
 * 
 * @param {string} code - Java source code
 * @param {string} [stdinInput=''] - Standard input string for program
 * @param {Object} [options={}]
 * @param {number} [options.timeoutMs] - CPU time limit in ms (default 2000ms)
 * @returns {Promise<Object>} Structured compilation and execution results
 */
async function runJava(code, stdinInput = '', options = {}) {
  const execDir = createTempExecDir('java_exec_');
  const timeoutMs = options.timeoutMs || RESOURCE_LIMITS.DEFAULT_TIMEOUT_MS;

  try {
    // 1. Wrap user code with LeetCode driver harness if class Solution is defined
    const executableCode = wrapJavaHarness(code);

    // Write source code to isolated Main.java file
    writeSourceFile(execDir, 'Main.java', executableCode);

    // 2. Compile step: javac Main.java
    const compileResult = await executeProcess(JAVAC_CMD, ['Main.java'], {
      cwd: execDir,
      timeoutMs: 10000, // 10s compile timeout limit
      env: JAVAC_ENV
    });

    if (compileResult.exitCode !== 0 || compileResult.isBinaryMissing) {
      const rawErr = compileResult.isBinaryMissing
        ? `[Java Engine] 'javac' compiler binary not found. Please ensure Java JDK is installed and added to system PATH.`
        : compileResult.stderr || compileResult.stdout || 'Java Compilation Error';
      const errDetail = sanitizeCompilerOutput(rawErr, 4);

      return {
        isCompilationError: true,
        compilerOutput: errDetail.trim(),
        stdout: '',
        stderr: errDetail.trim(),
        exitCode: compileResult.exitCode || 1,
        isTimeout: false,
        isRuntimeError: false,
        executionTimeMs: compileResult.executionTimeMs,
        memoryUsedKb: compileResult.memoryUsedKb
      };
    }

    // 3. Execution step: java -Xmx256m Main
    const runResult = await executeProcess(JAVA_CMD, ['-Xmx256m', 'Main'], {
      cwd: execDir,
      stdinInput,
      timeoutMs,
      env: JAVA_ENV
    });

    return {
      isCompilationError: false,
      compilerOutput: '',
      stdout: runResult.stdout,
      stderr: runResult.stderr,
      exitCode: runResult.exitCode,
      isTimeout: runResult.isTimeout,
      isRuntimeError: runResult.isRuntimeError,
      executionTimeMs: runResult.executionTimeMs,
      memoryUsedKb: runResult.memoryUsedKb
    };

  } finally {
    // 4. Always clean up temporary directory and generated files
    cleanTempExecDir(execDir);
  }
}

module.exports = {
  runJava
};

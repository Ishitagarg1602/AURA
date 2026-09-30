const fs = require('fs');
const os = require('os');
const path = require('path');
const { createTempExecDir, writeSourceFile, cleanTempExecDir } = require('../utils/tempFileManager');
const { executeProcess } = require('./processExecutor');
const { RESOURCE_LIMITS } = require('../utils/resourceLimits');
const { wrapCppHarness } = require('./cppHarness');

/**
 * Resolves the path to the C++ compiler executable.
 * Prioritizes explicit environment overrides (GXX_PATH, CPP_PATH),
 * followed by modern local toolchains if available, and defaults to 'g++'.
 */
function resolveGxxCmd() {
  if (process.env.GXX_PATH) return process.env.GXX_PATH;
  if (process.env.CPP_PATH) return process.env.CPP_PATH;

  const localCandidates = [
    path.join(os.homedir(), 'w64devkit', 'bin', 'g++.exe'),
    'C:\\w64devkit\\bin\\g++.exe'
  ];
  for (const candidate of localCandidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return 'g++';
}

const GXX_CMD = resolveGxxCmd();


/**
 * C++ Compiler (g++) & Sandbox Execution Pipeline.
 * 
 * @param {string} code - C++ source code
 * @param {string} [stdinInput=''] - Standard input string for program
 * @param {Object} [options={}]
 * @param {number} [options.timeoutMs] - CPU time limit in ms (default 2000ms)
 * @returns {Promise<Object>} Structured compilation and execution results
 */
async function runCpp(code, stdinInput = '', options = {}) {
  const execDir = createTempExecDir('cpp_exec_');
  const timeoutMs = options.timeoutMs || RESOURCE_LIMITS.DEFAULT_TIMEOUT_MS;
  const isWindows = os.platform() === 'win32';
  const binaryName = isWindows ? 'main.exe' : 'main.out';
  const binaryPath = isWindows ? binaryName : `./${binaryName}`;

  try {
    // 1. Wrap user code with LeetCode driver harness if class Solution is defined
    const executableCode = wrapCppHarness(code);

    // Write source code to isolated main.cpp file
    writeSourceFile(execDir, 'main.cpp', executableCode);

    // 2. Compile step: g++ -O2 -std=c++20 main.cpp -o main.exe
    const compileArgs = ['-O2', '-std=c++20', 'main.cpp', '-o', binaryName];
    const compileResult = await executeProcess(GXX_CMD, compileArgs, {
      cwd: execDir,
      timeoutMs: 10000 // 10s compile timeout limit
    });

    if (compileResult.exitCode !== 0 || compileResult.isBinaryMissing) {
      const errDetail = compileResult.isBinaryMissing
        ? `[C++ Engine] 'g++' compiler binary not found. Please ensure GCC/G++ is installed and added to system PATH.`
        : compileResult.stderr || compileResult.stdout || 'C++ Compilation Error';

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

    // 3. Execution step: execute binary with stdin piping & timeout guard
    const runResult = await executeProcess(binaryPath, [], {
      cwd: execDir,
      stdinInput,
      timeoutMs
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
    // 4. Always clean up temporary directory and generated executable
    cleanTempExecDir(execDir);
  }
}

module.exports = {
  runCpp
};

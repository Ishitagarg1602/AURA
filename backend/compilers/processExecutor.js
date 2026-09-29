const { spawn, execSync } = require('child_process');
const os = require('os');
const { RESOURCE_LIMITS, startTimer, getDurationMs, getMemoryUsedKb } = require('../utils/resourceLimits');

/**
 * Safely kills a child process and all its spawned process tree.
 * @param {ChildProcess} child 
 */
function killProcessTree(child) {
  if (!child || !child.pid || child.killed) return;

  try {
    if (os.platform() === 'win32') {
      execSync(`taskkill /F /T /PID ${child.pid}`, { stdio: 'ignore' });
    } else {
      child.kill('SIGKILL');
    }
  } catch (err) {
    try {
      child.kill('SIGKILL');
    } catch (e) {
      // Process already terminated
    }
  }
}

/**
 * Generic Process Executor for compiling and executing sandboxed code pipelines.
 * 
 * @param {string} command - Executable binary or command (e.g. 'javac', 'java', 'g++', or './main.exe')
 * @param {Array<string>} args - Command line arguments array
 * @param {Object} options
 * @param {string} [options.cwd] - Working directory for execution
 * @param {string} [options.stdinInput] - Input data string to pipe into stdin
 * @param {number} [options.timeoutMs] - Execution timeout in ms (default 2000ms)
 * @param {Object} [options.env] - Environment variables
 * @returns {Promise<Object>} Process execution metrics and outputs
 */
function executeProcess(command, args = [], options = {}) {
  return new Promise((resolve) => {
    const cwd = options.cwd || process.cwd();
    const stdinInput = options.stdinInput !== undefined && options.stdinInput !== null ? String(options.stdinInput) : '';
    const timeoutMs = options.timeoutMs || RESOURCE_LIMITS.DEFAULT_TIMEOUT_MS;
    const maxBuffer = RESOURCE_LIMITS.MAX_OUTPUT_BUFFER_BYTES;

    const startTime = startTimer();
    let stdoutData = '';
    let stderrData = '';
    let isTimeout = false;
    let isKilled = false;
    let timer = null;

    // Spawn process directly without shell invocation (prevents command injection)
    const child = spawn(command, args, {
      cwd,
      env: { ...process.env, ...(options.env || {}) },
      stdio: ['pipe', 'pipe', 'pipe']
    });

    // Handle spawn error (e.g., binary not found / ENOENT)
    child.on('error', (err) => {
      if (timer) clearTimeout(timer);
      const durationMs = getDurationMs(startTime);
      const isNotFound = err.code === 'ENOENT';
      
      resolve({
        stdout: stdoutData,
        stderr: isNotFound 
          ? `[System Error] Executable command '${command}' not found on system path.`
          : `[Process Error] ${err.message}`,
        exitCode: isNotFound ? 127 : 1,
        signal: null,
        isTimeout: false,
        isRuntimeError: true,
        isBinaryMissing: isNotFound,
        executionTimeMs: durationMs,
        memoryUsedKb: 0,
        error: err
      });
    });

    // Timeout Guard
    timer = setTimeout(() => {
      isTimeout = true;
      isKilled = true;
      killProcessTree(child);
    }, timeoutMs);

    // Stdin piping
    if (stdinInput) {
      try {
        child.stdin.write(stdinInput);
        if (!stdinInput.endsWith('\n')) {
          child.stdin.write('\n');
        }
        child.stdin.end();
      } catch (err) {
        // Stdin write error (e.g. process exited prematurely)
      }
    } else {
      child.stdin.end();
    }

    // Capture stdout with max buffer safety cap
    child.stdout.on('data', (chunk) => {
      if (stdoutData.length < maxBuffer) {
        stdoutData += chunk.toString('utf-8');
        if (stdoutData.length > maxBuffer) {
          stdoutData = stdoutData.substring(0, maxBuffer) + '\n[Output Truncated: Exceeded Maximum 1 MB Buffer]';
        }
      }
    });

    // Capture stderr with max buffer safety cap
    child.stderr.on('data', (chunk) => {
      if (stderrData.length < maxBuffer) {
        stderrData += chunk.toString('utf-8');
        if (stderrData.length > maxBuffer) {
          stderrData = stderrData.substring(0, maxBuffer) + '\n[Error Output Truncated]';
        }
      }
    });

    // Handle process close/exit
    child.on('close', (code, signal) => {
      if (timer) clearTimeout(timer);
      const durationMs = getDurationMs(startTime);
      const memoryUsedKb = getMemoryUsedKb(child);

      const isRuntimeError = !isTimeout && (code !== 0 || stderrData.trim().length > 0 && code !== 0);

      resolve({
        stdout: stdoutData,
        stderr: stderrData,
        exitCode: code,
        signal,
        isTimeout,
        isRuntimeError,
        isBinaryMissing: false,
        executionTimeMs: durationMs,
        memoryUsedKb,
        error: null
      });
    });
  });
}

module.exports = {
  executeProcess,
  killProcessTree
};

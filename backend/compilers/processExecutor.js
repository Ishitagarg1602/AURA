const { spawn, execSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { RESOURCE_LIMITS, startTimer, getDurationMs, getMemoryUsedKb } = require('../utils/resourceLimits');

/**
 * Lists `<baseDir>/<matchingChild>/<subPath>` directories when `<baseDir>` exists.
 * Used to locate WinGet package or JDK install folders regardless of version suffix.
 */
function findSubdirBins(baseDir, prefix, subPath) {
  if (!baseDir || !fs.existsSync(baseDir)) return [];
  try {
    return fs.readdirSync(baseDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && (!prefix || entry.name.toLowerCase().startsWith(prefix.toLowerCase())))
      .map((entry) => (subPath ? path.join(baseDir, entry.name, subPath) : path.join(baseDir, entry.name)));
  } catch {
    return [];
  }
}

/**
 * Resolves a compiler/runtime executable path from env overrides, PATH, or candidate directories.
 */
function resolveBinaryCommand(defaultCmd, envKeys = [], fallbackDirs = []) {
  for (const key of envKeys) {
    if (process.env[key]) return process.env[key];
  }

  const exeName = os.platform() === 'win32' && !defaultCmd.endsWith('.exe')
    ? `${defaultCmd}.exe`
    : defaultCmd;

  const pathDirs = (process.env.PATH || '').split(path.delimiter).filter(Boolean);
  for (const dir of [...pathDirs, ...fallbackDirs]) {
    if (!dir) continue;
    const candidate = path.join(dir, exeName);
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return defaultCmd;
}

/**
 * Returns an env override with `binaryCmd`'s directory prepended to PATH so toolchains and runtime DLLs resolve.
 */
function buildPathEnvForBinary(binaryCmd) {
  if (!binaryCmd || !path.isAbsolute(binaryCmd)) return undefined;
  const binDir = path.dirname(binaryCmd);
  const currentPath = process.env.PATH || '';
  if (currentPath.split(path.delimiter).includes(binDir)) return undefined;
  return { PATH: `${binDir}${path.delimiter}${currentPath}` };
}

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
  killProcessTree,
  findSubdirBins,
  resolveBinaryCommand,
  buildPathEnvForBinary
};

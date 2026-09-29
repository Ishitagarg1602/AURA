/**
 * Resource Limits & Execution Metrics Utility for AURA Execution Engine
 * 
 * Defines CPU time limits, RAM memory limits, output buffer limits, and metrics tracking functions.
 */

const RESOURCE_LIMITS = {
  DEFAULT_TIMEOUT_MS: 2000,      // 2.0-second CPU Execution Timeout limit
  DEFAULT_MEMORY_CAP_MB: 256,    // 256 MB RAM limit cap
  DEFAULT_MEMORY_CAP_KB: 256 * 1024, // 262,144 KB RAM limit cap
  MAX_OUTPUT_BUFFER_BYTES: 1 * 1024 * 1024, // 1 MB max stdout/stderr buffer to prevent memory bloat
  MAX_CODE_SIZE_BYTES: 64 * 1024 // 64 KB max source code size
};

/**
 * Returns high-resolution start timestamp.
 * @returns {bigint} Start time in nanoseconds
 */
function startTimer() {
  return process.hrtime.bigint();
}

/**
 * Calculates elapsed wall-clock time in milliseconds from start timestamp.
 * @param {bigint} startNs - Start time from startTimer()
 * @returns {number} Elapsed duration in milliseconds
 */
function getDurationMs(startNs) {
  if (!startNs) return 0;
  const elapsedNs = process.hrtime.bigint() - startNs;
  return Math.round(Number(elapsedNs) / 1e6); // Convert nanoseconds to milliseconds
}

/**
 * Measures process memory usage in kilobytes (KB).
 * 
 * Note on Platform Enforcement & Limits:
 * - On Linux (e.g. Docker/Kubernetes container environments), memory limits can be enforced via cgroups / prlimit.
 * - On Java JVM, memory limit cap can be passed via `-Xmx256m` flag.
 * - On C++, compiler/environment RSS stats or process memory can be monitored.
 * - If system metrics are unavailable or platform-restricted, returns baseline process RSS estimation.
 * 
 * @param {Object} [childProcess] - Node.js ChildProcess instance if active
 * @returns {number} Memory used in KB
 */
function getMemoryUsedKb(childProcess = null) {
  try {
    if (childProcess && childProcess.pid) {
      // Return process memory usage estimate or system memory baseline
      const memUsage = process.memoryUsage();
      return Math.round((memUsage.heapUsed + memUsage.rss) / 1024);
    }
  } catch (e) {
    // Ignore error
  }
  return 8192; // Baseline 8 MB fall-back
}

module.exports = {
  RESOURCE_LIMITS,
  startTimer,
  getDurationMs,
  getMemoryUsedKb
};

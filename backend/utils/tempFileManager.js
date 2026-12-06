const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const BASE_TEMP_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'aura_temp')
  : path.join(__dirname, '..', 'temp');

/**
 * Ensures base temporary directory exists.
 */
function ensureBaseTempDir() {
  try {
    if (!fs.existsSync(BASE_TEMP_DIR)) {
      fs.mkdirSync(BASE_TEMP_DIR, { recursive: true });
    }
  } catch {}
}

/**
 * Creates a unique isolated temporary working directory for a single execution task.
 * @param {string} [prefix='exec_']
 * @returns {string} Absolute path to unique execution directory
 */
function createTempExecDir(prefix = 'exec_') {
  ensureBaseTempDir();
  const randomHash = crypto.randomBytes(6).toString('hex');
  const timestamp = Date.now();
  const folderName = `${prefix}${timestamp}_${randomHash}`;
  const execDirPath = path.join(BASE_TEMP_DIR, folderName);

  fs.mkdirSync(execDirPath, { recursive: true });
  return execDirPath;
}

/**
 * Writes source code to an isolated file within the execution directory.
 * @param {string} dirPath - Absolute path to execution directory
 * @param {string} filename - Target filename (e.g. 'Main.java' or 'main.cpp')
 * @param {string} content - Source code content
 * @returns {string} Absolute path to created source file
 */
function writeSourceFile(dirPath, filename, content) {
  // Prevent path traversal
  const safeFilename = path.basename(filename);
  const filePath = path.join(dirPath, safeFilename);

  fs.writeFileSync(filePath, content || '', 'utf-8');
  return filePath;
}

/**
 * Safely removes execution directory and all generated files (binaries, class files, source files).
 * @param {string} dirPath - Absolute path to directory to clean
 */
function cleanTempExecDir(dirPath) {
  if (!dirPath || typeof dirPath !== 'string') return;

  try {
    if (fs.existsSync(dirPath)) {
      fs.rmSync(dirPath, { recursive: true, force: true });
    }
  } catch (err) {
    console.warn(`[TempFileManager] Warning: Failed to clean temp dir '${dirPath}': ${err.message}`);
  }
}

module.exports = {
  BASE_TEMP_DIR,
  createTempExecDir,
  writeSourceFile,
  cleanTempExecDir
};

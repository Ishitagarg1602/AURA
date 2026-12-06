const fs = require('fs');
const path = require('path');

const SEED_FILE_PATH = path.join(__dirname, 'problems.json');

/**
 * Loads problem dataset from problems.json or imports custom dataset JSON/CSV.
 */
function loadDataset(customFilePath = null) {
  if (!customFilePath) {
    try {
      const bundled = require('./problems.json');
      if (Array.isArray(bundled) && bundled.length > 0) {
        console.log(`[DatasetLoader] Successfully loaded ${bundled.length} problems from problems.json.`);
        return bundled;
      }
    } catch (err) {
      console.warn(`[DatasetLoader] Direct require fallback to fs: ${err.message}`);
    }
  }

  const targetPath = customFilePath || SEED_FILE_PATH;
  
  if (!fs.existsSync(targetPath)) {
    console.warn(`[DatasetLoader] File not found at ${targetPath}. Returning empty array.`);
    return [];
  }

  try {
    const rawData = fs.readFileSync(targetPath, 'utf-8');
    const problems = JSON.parse(rawData);
    
    console.log(`[DatasetLoader] Successfully loaded ${problems.length} problems from ${path.basename(targetPath)}.`);
    return problems;
  } catch (error) {
    console.error(`[DatasetLoader] Error parsing JSON dataset: ${error.message}`);
    return [];
  }
}

/**
 * Converts a raw Kaggle or external dataset format into standardized AURA problem schema.
 * @param {Array<Object>} rawArray - Array of raw problem objects
 * @returns {Array<Object>} Standardized problems list
 */
function normalizeExternalDataset(rawArray) {
  return rawArray.map((item, idx) => {
    const title = item.title || item.problem_name || item.name || `Problem ${idx + 1}`;
    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    
    return {
      id: item.id || `prob_${idx + 1}`,
      title,
      slug,
      difficulty: item.difficulty || item.level || 'Medium',
      category: item.category || item.tags || 'General',
      description: item.description || item.statement || item.problem_description || 'No description provided.',
      constraints: item.constraints || 'Standard constraints apply.',
      inputFormat: item.input_format || item.inputFormat || 'Standard input.',
      outputFormat: item.output_format || item.outputFormat || 'Standard output.',
      sampleTestCases: Array.isArray(item.sampleTestCases) ? item.sampleTestCases : [
        {
          testCaseIndex: 1,
          input: item.sample_input || item.input || '',
          expectedOutput: item.sample_output || item.output || ''
        }
      ],
      secretTestCases: Array.isArray(item.secretTestCases) ? item.secretTestCases : [
        {
          testCaseIndex: 1,
          input: item.sample_input || item.input || '',
          expectedOutput: item.sample_output || item.output || ''
        }
      ]
    };
  });
}

/**
 * Saves processed problems array into backend/dataset/problems.json
 */
function saveDataset(problems) {
  try {
    fs.writeFileSync(SEED_FILE_PATH, JSON.stringify(problems, null, 2), 'utf-8');
    console.log(`[DatasetLoader] Saved ${problems.length} problems to problems.json`);
    return true;
  } catch (err) {
    console.error(`[DatasetLoader] Failed to save dataset: ${err.message}`);
    return false;
  }
}

module.exports = {
  loadDataset,
  normalizeExternalDataset,
  saveDataset
};

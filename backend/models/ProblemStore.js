const { loadDataset } = require('../dataset/datasetLoader');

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

function generateStarterTemplates(problem) {
  if (problem.starterTemplates) return problem.starterTemplates;

  const slug = problem.slug || problem.id || 'problem';
  const title = problem.title || slug;

  const normSlug = slug.toLowerCase();
  const normTitle = title.toLowerCase();

  if (normSlug === 'two-sum' || normSlug === 'prob_arr_001' || normTitle.includes('two sum')) {
    return {
      JAVA: `import java.util.*;\n\nclass Solution {\n    public int[] twoSum(int[] nums, int target) {\n        // Write your solution here\n        return new int[]{};\n    }\n}\n`,
      CPP: `#include <iostream>\n#include <vector>\n#include <unordered_map>\n#include <string>\n\nusing namespace std;\n\nclass Solution {\npublic:\n    vector<int> twoSum(vector<int>& nums, int target) {\n        // Write your solution here\n        return {};\n    }\n};\n`
    };
  }

  if (normSlug.includes('climb') || normTitle.includes('climb') || normTitle.includes('stairs')) {
    return {
      JAVA: `import java.util.*;\n\nclass Solution {\n    public int climbStairs(int n) {\n        // Write your solution here\n        return 0;\n    }\n}\n`,
      CPP: `#include <iostream>\n#include <vector>\n\nusing namespace std;\n\nclass Solution {\npublic:\n    int climbStairs(int n) {\n        // Write your solution here\n        return 0;\n    }\n};\n`
    };
  }

  if (normSlug.includes('same') || normTitle.includes('same tree')) {
    return {
      JAVA: `import java.util.*;\n\nclass Solution {\n    public int sameTreeTraversal(int[] preorder, int[] inorder) {\n        // Write your solution here\n        return 1;\n    }\n}\n`,
      CPP: `#include <iostream>\n#include <vector>\n\nusing namespace std;\n\nclass Solution {\npublic:\n    int sameTreeTraversal(vector<int>& preorder, vector<int>& inorder) {\n        // Write your solution here\n        return 1;\n    }\n};\n`
    };
  }

  const fnName = slugToCamelCase(title);

  return {
    JAVA: `import java.util.*;\n\nclass Solution {\n    public int ${fnName}(int[] nums) {\n        // Write your solution here\n        return 0;\n    }\n}\n`,
    CPP: `#include <iostream>\n#include <vector>\n#include <string>\n\nusing namespace std;\n\nclass Solution {\npublic:\n    int ${fnName}(vector<int>& nums) {\n        // Write your solution here\n        return 0;\n    }\n};\n`
  };
}

class ProblemStore {
  constructor() {
    this.problems = loadDataset().map((p, idx) => ({
      ...p,
      questionNumber: p.questionNumber || (idx + 1)
    }));
  }

  /**
   * Reload dataset from disk
   */
  reload() {
    this.problems = loadDataset().map((p, idx) => ({
      ...p,
      questionNumber: p.questionNumber || (idx + 1)
    }));
  }

  /**
   * Get all problems metadata (summaries for list view)
   */
  getAllProblems() {
    return this.problems.map((p, idx) => ({
      id: p.id,
      questionNumber: p.questionNumber || (idx + 1),
      title: p.title,
      slug: p.slug,
      difficulty: p.difficulty,
      category: p.category
    }));
  }

  /**
   * Get problem details by slug, id, or questionNumber
   * @param {string|number} slug 
   */
  getProblemBySlug(slug) {
    const cleanNum = String(slug || '').replace(/^#/, '');
    const problem = this.problems.find(
      p => p.slug === slug || p.id === slug || (/^\d+$/.test(cleanNum) && String(p.questionNumber) === cleanNum)
    );
    if (!problem) return null;

    const templates = generateStarterTemplates(problem);

    return {
      id: problem.id,
      questionNumber: problem.questionNumber,
      title: problem.title,
      slug: problem.slug,
      difficulty: problem.difficulty,
      category: problem.category,
      description: problem.description,
      constraints: problem.constraints,
      inputFormat: problem.inputFormat,
      outputFormat: problem.outputFormat,
      sampleTestCases: problem.sampleTestCases,
      starterTemplates: templates
    };
  }

  /**
   * Get internal problem details including secret test cases
   * @param {string} slug 
   */
  getInternalProblemBySlug(slug) {
    const problem = this.problems.find(p => p.slug === slug || p.id === slug) || null;
    if (!problem) return null;
    return {
      ...problem,
      starterTemplates: generateStarterTemplates(problem)
    };
  }

  /**
   * Add a new problem to the store (Admin action)
   * @param {Object} problemData 
   */
  addProblem(problemData) {
    if (!problemData || !problemData.title || !problemData.slug) {
      throw new Error('Title and slug are required to add a problem.');
    }
    const existing = this.problems.find(p => p.slug === problemData.slug);
    if (existing) {
      throw new Error(`Problem with slug '${problemData.slug}' already exists.`);
    }
    const newProblem = {
      id: problemData.id || `prob_${Date.now()}`,
      title: problemData.title,
      slug: problemData.slug,
      difficulty: problemData.difficulty || 'MEDIUM',
      category: problemData.category || 'Algorithms',
      description: problemData.description || '',
      constraints: problemData.constraints || '',
      inputFormat: problemData.inputFormat || '',
      outputFormat: problemData.outputFormat || '',
      sampleTestCases: problemData.sampleTestCases || [],
      hiddenTestCases: problemData.hiddenTestCases || []
    };
    this.problems.unshift(newProblem);
    return newProblem;
  }

  /**
   * Append test cases to a problem (Admin action)
   * @param {string} slug 
   * @param {Array} newTestCases 
   */
  addTestCases(slug, newTestCases = []) {
    const problem = this.problems.find(p => p.slug === slug || p.id === slug);
    if (!problem) throw new Error(`Problem '${slug}' not found.`);

    if (!problem.hiddenTestCases) problem.hiddenTestCases = [];
    if (!problem.sampleTestCases) problem.sampleTestCases = [];

    newTestCases.forEach(tc => {
      if (tc.isHidden) {
        problem.hiddenTestCases.push(tc);
      } else {
        problem.sampleTestCases.push(tc);
      }
    });

    return {
      slug,
      sampleCount: problem.sampleTestCases.length,
      hiddenCount: problem.hiddenTestCases.length
    };
  }
}

// Singleton instance
module.exports = new ProblemStore();

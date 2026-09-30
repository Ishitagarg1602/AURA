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

  if (slug === 'two-sum') {
    return {
      JAVA: `import java.util.*;\n\nclass Solution {\n    public int[] twoSum(int[] nums, int target) {\n        // Write your solution here\n        return new int[]{};\n    }\n}\n`,
      CPP: `#include <iostream>\n#include <vector>\n#include <unordered_map>\n#include <string>\n\nusing namespace std;\n\nclass Solution {\npublic:\n    vector<int> twoSum(vector<int>& nums, int target) {\n        // Write your solution here\n        return {};\n    }\n};\n`
    };
  }

  if (slug === 'climbing-stairs') {
    return {
      JAVA: `import java.util.*;\n\nclass Solution {\n    public int climbStairs(int n) {\n        // Write your solution here\n        return 0;\n    }\n}\n`,
      CPP: `#include <iostream>\n#include <vector>\n\nusing namespace std;\n\nclass Solution {\npublic:\n    int climbStairs(int n) {\n        // Write your solution here\n        return 0;\n    }\n};\n`
    };
  }

  if (slug.includes('tree') || title.toLowerCase().includes('tree')) {
    return {
      JAVA: `import java.util.*;\n\nclass Solution {\n    public boolean isSameTree(String p, String q) {\n        // Write your solution here\n        return true;\n    }\n}\n`,
      CPP: `#include <iostream>\n#include <string>\n\nusing namespace std;\n\nclass Solution {\npublic:\n    bool isSameTree(string p, string q) {\n        // Write your solution here\n        return true;\n    }\n};\n`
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
    this.problems = loadDataset();
  }

  /**
   * Reload dataset from disk
   */
  reload() {
    this.problems = loadDataset();
  }

  /**
   * Get all problems metadata (summaries for list view)
   */
  getAllProblems() {
    return this.problems.map(p => ({
      id: p.id,
      title: p.title,
      slug: p.slug,
      difficulty: p.difficulty,
      category: p.category
    }));
  }

  /**
   * Get problem details by slug (includes sample test cases & starter templates)
   * @param {string} slug 
   */
  getProblemBySlug(slug) {
    const problem = this.problems.find(p => p.slug === slug || p.id === slug);
    if (!problem) return null;

    const templates = generateStarterTemplates(problem);

    return {
      id: problem.id,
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
}

// Singleton instance
module.exports = new ProblemStore();

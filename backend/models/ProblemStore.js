const { loadDataset } = require('../dataset/datasetLoader');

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
   * Get problem details by slug (includes sample test cases, hides secret test cases)
   * @param {string} slug 
   */
  getProblemBySlug(slug) {
    const problem = this.problems.find(p => p.slug === slug || p.id === slug);
    if (!problem) return null;

    // Return problem with sample test cases visible to candidate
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
      sampleTestCases: problem.sampleTestCases
    };
  }

  /**
   * Get internal problem details including secret test cases for Person 2/3 submission evaluation
   * @param {string} slug 
   */
  getInternalProblemBySlug(slug) {
    return this.problems.find(p => p.slug === slug || p.id === slug) || null;
  }
}

// Singleton instance
module.exports = new ProblemStore();

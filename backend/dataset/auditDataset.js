const fs = require('fs');
const path = require('path');

const SEED_FILE_PATH = path.join(__dirname, 'problems.json');

function auditDatabase() {
  console.log('====================================================');
  console.log('🔍 AURA PLATFORM — PROGRAMMATIC DATABASE AUDIT');
  console.log('====================================================\n');

  if (!fs.existsSync(SEED_FILE_PATH)) {
    console.error(`❌ Dataset file not found at ${SEED_FILE_PATH}`);
    return;
  }

  const rawData = fs.readFileSync(SEED_FILE_PATH, 'utf-8');
  const problems = JSON.parse(rawData);

  let totalProblems = problems.length;
  let fullyCompatible = 0;
  let missingMetadata = 0;
  let missingSampleTests = 0;
  let missingSecretTests = 0;
  let malformedTestCases = 0;
  let requiresCustomValidation = 0;
  let funcExecutionCount = 0;
  let stdinExecutionCount = 0;

  const difficultyBreakdown = {};
  const categoryBreakdown = {};
  const typeSupportMatrix = {
    integer: 0,
    array1D: 0,
    array2D: 0,
    string: 0,
    treeNode: 0,
    listNode: 0,
    json: 0,
    other: 0
  };

  const problematicProblems = [];
  const warnings = [];

  problems.forEach((prob, idx) => {
    let hasIssue = false;
    const issueList = [];

    // 1. Metadata check
    if (!prob.id || !prob.title || !prob.slug) {
      missingMetadata++;
      hasIssue = true;
      issueList.push('Missing basic metadata (id/title/slug)');
    }

    // 2. Difficulty & Category metrics
    const diff = prob.difficulty || 'Unspecified';
    difficultyBreakdown[diff] = (difficultyBreakdown[diff] || 0) + 1;

    const cat = prob.category || 'General';
    categoryBreakdown[cat] = (categoryBreakdown[cat] || 0) + 1;

    // 3. Test Cases check
    const samples = prob.sampleTestCases || [];
    const secrets = prob.secretTestCases || [];

    if (samples.length === 0) {
      missingSampleTests++;
      hasIssue = true;
      issueList.push('No sample test cases provided');
    }

    if (secrets.length === 0) {
      missingSecretTests++;
      warnings.push(`[${prob.slug}] Secret test cases empty. Falling back to sample test cases.`);
    }

    // Inspect inputs and test case formatting
    const allCases = [...samples, ...secrets];
    let malformedInProb = false;
    allCases.forEach(tc => {
      if (tc.input === undefined || tc.expectedOutput === undefined) {
        malformedInProb = true;
      }
    });
    if (malformedInProb) {
      malformedTestCases++;
      hasIssue = true;
      issueList.push('Malformed test cases (missing input or expectedOutput)');
    }

    // 4. Execution Model & Type Detection
    const sampleInput = (samples[0] && samples[0].input) ? String(samples[0].input) : '';
    const sampleOutput = (samples[0] && samples[0].expectedOutput) ? String(samples[0].expectedOutput) : '';

    if (sampleInput.startsWith('{') || sampleInput.startsWith('[')) {
      typeSupportMatrix.json++;
    } else if (sampleInput.includes('\n')) {
      stdinExecutionCount++;
    } else {
      funcExecutionCount++;
    }

    if (prob.description && (prob.description.toLowerCase().includes('tree') || prob.description.toLowerCase().includes('root'))) {
      typeSupportMatrix.treeNode++;
    } else if (prob.description && (prob.description.toLowerCase().includes('linked list') || prob.description.toLowerCase().includes('head'))) {
      typeSupportMatrix.listNode++;
    } else if (sampleInput.includes('[') || sampleOutput.includes('[')) {
      typeSupportMatrix.array1D++;
    } else if (sampleInput.match(/^\d+$/)) {
      typeSupportMatrix.integer++;
    } else {
      typeSupportMatrix.other++;
    }

    // Check if problem requires custom validation (e.g. multiple valid outputs, float precision)
    if (prob.description && (
      prob.description.toLowerCase().includes('any order') ||
      prob.description.toLowerCase().includes('return any') ||
      prob.description.toLowerCase().includes('10^-4') ||
      prob.description.toLowerCase().includes('relative error')
    )) {
      requiresCustomValidation++;
    }

    if (hasIssue) {
      problematicProblems.push({
        id: prob.id || `idx_${idx}`,
        title: prob.title || 'Untitled',
        slug: prob.slug || 'unknown',
        issues: issueList
      });
    } else {
      fullyCompatible++;
    }
  });

  console.log(`📊 TOTAL PROBLEMS AUDITED: ${totalProblems}`);
  console.log(`✅ Fully Compatible Problems: ${fullyCompatible} (${((fullyCompatible / totalProblems) * 100).toFixed(1)}%)`);
  console.log(`⚠️ Problems with Warnings/Issues: ${problematicProblems.length}`);
  console.log(`❌ Missing Basic Metadata: ${missingMetadata}`);
  console.log(`❌ Missing Sample Tests: ${missingSampleTests}`);
  console.log(`❌ Missing Secret Tests (Falling back to sample): ${missingSecretTests}`);
  console.log(`❌ Malformed Test Cases: ${malformedTestCases}`);
  console.log(`🔀 Requiring Flexible/Custom Validation: ${requiresCustomValidation}`);

  console.log('\n--- 📈 Difficulty Distribution ---');
  console.table(difficultyBreakdown);

  console.log('\n--- 🏷️ Top Categories ---');
  const topCategories = Object.entries(categoryBreakdown)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10);
  console.table(Object.fromEntries(topCategories));

  console.log('\n--- 🧩 Detected Data Structure Types ---');
  console.table(typeSupportMatrix);

  if (problematicProblems.length > 0) {
    console.log('\n--- 🚩 Sample Problematic Items Requiring Inspection ---');
    console.log(JSON.stringify(problematicProblems.slice(0, 5), null, 2));
  }

  return {
    totalProblems,
    fullyCompatible,
    problematicCount: problematicProblems.length,
    missingMetadata,
    missingSampleTests,
    missingSecretTests,
    malformedTestCases,
    requiresCustomValidation,
    problematicProblems
  };
}

if (require.main === module) {
  auditDatabase();
}

module.exports = {
  auditDatabase
};

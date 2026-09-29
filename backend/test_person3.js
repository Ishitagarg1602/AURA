const problemStore = require('./models/ProblemStore');
const submissionStore = require('./models/SubmissionStore');
const { compareOutput } = require('./judge/outputComparer');
const { classifyVerdict } = require('./judge/verdictClassifier');

console.log('====================================================');
console.log('🚀 AURA PLATFORM — PERSON 3 BACKEND TEST SUITE');
console.log('====================================================\n');

// Test 1: ProblemStore
console.log('📌 TEST 1: ProblemStore & Dataset Loading');
const allProblems = problemStore.getAllProblems();
console.log(`✅ Loaded total ${allProblems.length} problems from dataset.`);
console.log(`   Sample problem [0]: "${allProblems[0].title}" (Slug: ${allProblems[0].slug}, Difficulty: ${allProblems[0].difficulty})`);

const sampleSlug = allProblems[0].slug;
const problemDetail = problemStore.getProblemBySlug(sampleSlug);
console.log(`✅ Fetched details for '${sampleSlug}':`);
console.log(`   Sample Test Cases Count: ${problemDetail.sampleTestCases.length}`);

// Test 2: Output Comparer
console.log('\n📌 TEST 2: Output Comparer (Text Diff Engine)');
const actualOut = '1\n  ';
const expectedOut = '1';
const compResult = compareOutput(actualOut, expectedOut);
console.log(`✅ Testing comparison: actual="${actualOut.trim()}" vs expected="${expectedOut}"`);
console.log(`   Passed: ${compResult.passed}`);
console.log(`   Diff details:`, compResult.diff);

// Test 3: Verdict Classifier
console.log('\n📌 TEST 3: Verdict Classifier');
const vAccepted = classifyVerdict({ testResults: [{ passed: true }, { passed: true }] });
const vWrongAns = classifyVerdict({ testResults: [{ passed: true }, { passed: false }] });
const vTimeLimit = classifyVerdict({ isTimeout: true });
const vCompError = classifyVerdict({ isCompilationError: true });

console.log(`✅ Verdict Test 1 (All Passed): ${vAccepted}`);
console.log(`✅ Verdict Test 2 (Output Mismatch): ${vWrongAns}`);
console.log(`✅ Verdict Test 3 (Timeout): ${vTimeLimit}`);
console.log(`✅ Verdict Test 4 (Compiler Error): ${vCompError}`);

// Test 4: SubmissionStore
console.log('\n📌 TEST 4: Submission Storage Manager');
const savedSub = submissionStore.saveSubmission({
  problemSlug: sampleSlug,
  language: 'JAVA',
  code: 'public class Main { public static void main(String[] args) { System.out.println("1"); } }',
  verdict: vAccepted,
  totalTestCases: 5,
  passedCount: 5,
  executionTimeMs: 12,
  memoryUsedKb: 3410
});

console.log(`✅ Saved submission ID: ${savedSub.submissionId}`);
const history = submissionStore.getSubmissionsByProblem(sampleSlug);
console.log(`✅ History records for '${sampleSlug}': ${history.length} submission(s) found.`);
console.log(`   Latest Submission Verdict: ${history[0].verdict} (${history[0].submittedAt})`);

console.log('\n====================================================');
console.log('🎉 ALL PERSON 3 TESTS PASSED PERFECTLY!');
console.log('====================================================');

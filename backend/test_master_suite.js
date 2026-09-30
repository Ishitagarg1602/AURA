const { runJava } = require('./compilers/javaRunner');

async function runMasterTestSuite() {
  console.log('====================================================');
  console.log('🚀 AURA PLATFORM — MASTER REGRESSION AUDIT SUITE');
  console.log('====================================================\n');

  let passed = 0;
  let failed = 0;

  async function assertCase(name, code, input, expectedStdout, expectedVerdict) {
    console.log(`📌 TEST: ${name}`);
    try {
      const res = await runJava(code, input, { timeoutMs: 2000 });
      let isVerdictMatch = true;

      if (expectedVerdict === 'ACCEPTED') {
        isVerdictMatch = !res.isCompilationError && !res.isTimeout && !res.isRuntimeError;
      } else if (expectedVerdict === 'COMPILATION_ERROR') {
        isVerdictMatch = res.isCompilationError;
      } else if (expectedVerdict === 'TIME_LIMIT_EXCEEDED') {
        isVerdictMatch = res.isTimeout;
      } else if (expectedVerdict === 'RUNTIME_ERROR') {
        isVerdictMatch = res.isRuntimeError;
      }

      const normActual = (res.stdout || '').trim();
      const normExp = (expectedStdout || '').trim();
      const isStdoutMatch = expectedStdout === null || normActual === normExp;

      if (isVerdictMatch && isStdoutMatch) {
        console.log(`  ✅ PASSED (${res.executionTimeMs} ms, ${res.memoryUsedKb} KB)`);
        passed++;
      } else {
        console.log(`  ❌ FAILED: Actual stdout='${normActual}', expected='${normExp}', res:`, {
          isCompilationError: res.isCompilationError,
          isTimeout: res.isTimeout,
          isRuntimeError: res.isRuntimeError,
          stderr: res.stderr
        });
        failed++;
      }
    } catch (err) {
      console.log(`  ❌ EXCEPTION: ${err.message}`);
      failed++;
    }
    console.log('');
  }

  // 1. Array Return (Two Sum)
  await assertCase(
    '1. Array Return (Two Sum)',
    `import java.util.*; class Solution { public int[] twoSum(int[] nums, int target) { return new int[]{0, 1}; } }`,
    `{"nums":[2,7,11,15],"target":9}`,
    '0 1',
    'ACCEPTED'
  );

  // 2. Integer Return (Climbing Stairs)
  await assertCase(
    '2. Integer Return (Climbing Stairs)',
    `import java.util.*; class Solution { public int climbStairs(int n) { return n == 2 ? 2 : 3; } }`,
    `{"n":2}`,
    '2',
    'ACCEPTED'
  );

  // 3. Tree / Graph Traversal (Same Tree Traversal)
  await assertCase(
    '3. Tree Traversal Parameters',
    `import java.util.*; class Solution { public int sameTreeTraversal(int[] preorder, int[] inorder) { return 1; } }`,
    `{"inorder":[4,2,5,1,6,3,7],"preorder":[1,2,4,5,3,6,7]}`,
    '1',
    'ACCEPTED'
  );

  // 4. Compilation Error Handling
  await assertCase(
    '4. Compilation Error Interception',
    `class Solution { public int climbStairs(int n) { return 0 } }`, // missing semicolon
    `{"n":2}`,
    null,
    'COMPILATION_ERROR'
  );

  // 5. Runtime Error Interception
  await assertCase(
    '5. Runtime Exception Interception (NPE)',
    `class Solution { public int climbStairs(int n) { String s = null; return s.length(); } }`,
    `{"n":2}`,
    null,
    'RUNTIME_ERROR'
  );

  // 6. Time Limit Exceeded (Infinite Loop Protection)
  await assertCase(
    '6. Timeout Guard (Infinite Loop Protection)',
    `class Solution { public int climbStairs(int n) { while(true); } }`,
    `{"n":2}`,
    null,
    'TIME_LIMIT_EXCEEDED'
  );

  console.log('====================================================');
  console.log(`📊 AUDIT SUMMARY: ${passed} PASSED, ${failed} FAILED out of ${passed + failed} CASES`);
  console.log('====================================================');
}

if (require.main === module) {
  runMasterTestSuite();
}

module.exports = { runMasterTestSuite };

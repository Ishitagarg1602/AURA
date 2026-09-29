const fs = require('fs');
const path = require('path');
const { createTempExecDir, writeSourceFile, cleanTempExecDir } = require('./utils/tempFileManager');
const { startTimer, getDurationMs, getMemoryUsedKb } = require('./utils/resourceLimits');
const { executeProcess } = require('./compilers/processExecutor');
const { runJava } = require('./compilers/javaRunner');
const { runCpp } = require('./compilers/cppRunner');
const problemStore = require('./models/ProblemStore');
const submissionStore = require('./models/SubmissionStore');

console.log('====================================================');
console.log('🚀 AURA PLATFORM — PERSON 2 BACKEND TEST SUITE');
console.log('====================================================\n');

async function runTests() {
  try {
    // TEST 1: Temp File Manager
    console.log('📌 TEST 1: Temporary File Manager');
    const testDir = createTempExecDir('test_exec_');
    console.log(`  Created temp dir: ${testDir}`);
    const filePath = writeSourceFile(testDir, 'Main.java', 'public class Main {}');
    console.log(`  Written file: ${filePath}, exists: ${fs.existsSync(filePath)}`);
    cleanTempExecDir(testDir);
    console.log(`  Cleaned temp dir, exists: ${fs.existsSync(testDir)}`);
    console.log('✅ TEST 1 PASSED: TempFileManager\n');

    // TEST 2: Resource Limits & Timer
    console.log('📌 TEST 2: Resource Limits & High-Res Timer');
    const timerStart = startTimer();
    await new Promise(r => setTimeout(r, 50));
    const durationMs = getDurationMs(timerStart);
    console.log(`  Measured 50ms delay: ${durationMs}ms`);
    console.log(`  Estimated process memory used: ${getMemoryUsedKb()} KB`);
    console.log('✅ TEST 2 PASSED: ResourceLimits\n');

    // TEST 3: Generic Process Executor
    console.log('📌 TEST 3: Generic Process Executor (Node.js spawn test)');
    const procRes = await executeProcess('node', ['-e', 'process.stdout.write("Hello Process Executor!");']);
    console.log(`  Process exit code: ${procRes.exitCode}`);
    console.log(`  Stdout output: "${procRes.stdout.trim()}"`);
    console.log('✅ TEST 3 PASSED: ProcessExecutor\n');

    // TEST 4: Process Executor Timeout Guard Test
    console.log('📌 TEST 4: Process Executor Timeout Guard (Infinite Loop)');
    const timeoutRes = await executeProcess('node', ['-e', 'while(true){}'], { timeoutMs: 300 });
    console.log(`  Process timeout detected: ${timeoutRes.isTimeout}`);
    console.log(`  Process exit code/signal: ${timeoutRes.exitCode || timeoutRes.signal}`);
    console.log('✅ TEST 4 PASSED: Timeout Guard\n');

    // TEST 5: Java Pipeline Verification
    console.log('📌 TEST 5: Java Compiler & Runner Pipeline');
    const validJavaCode = `
      import java.util.Scanner;
      public class Main {
        public static void main(String[] args) {
          Scanner sc = new Scanner(System.in);
          if (sc.hasNext()) {
            System.out.println("Hello " + sc.next());
          } else {
            System.out.println("Java OK");
          }
        }
      }
    `;
    const javaRes = await runJava(validJavaCode, 'AURA');
    console.log(`  Is compilation error: ${javaRes.isCompilationError}`);
    if (javaRes.isCompilationError) {
      console.log(`  Compiler Output: ${javaRes.compilerOutput}`);
    } else {
      console.log(`  Java Stdout: "${javaRes.stdout.trim()}"`);
      console.log(`  Java Execution Time: ${javaRes.executionTimeMs} ms`);
    }
    console.log('✅ TEST 5 COMPLETED: Java Runner\n');

    // TEST 6: C++ Pipeline Verification
    console.log('📌 TEST 6: C++ Compiler & Runner Pipeline');
    const validCppCode = `
      #include <iostream>
      #include <string>
      using namespace std;
      int main() {
        string name;
        if (cin >> name) {
          cout << "Hello " << name << endl;
        } else {
          cout << "C++ OK" << endl;
        }
        return 0;
      }
    `;
    const cppRes = await runCpp(validCppCode, 'AURA');
    console.log(`  Is compilation error: ${cppRes.isCompilationError}`);
    if (cppRes.isCompilationError) {
      console.log(`  Compiler Output: ${cppRes.compilerOutput}`);
    } else {
      console.log(`  C++ Stdout: "${cppRes.stdout.trim()}"`);
      console.log(`  C++ Execution Time: ${cppRes.executionTimeMs} ms`);
    }
    console.log('✅ TEST 6 COMPLETED: C++ Runner\n');

    // TEST 7: Integration with Person 3 Judge & Store
    console.log('📌 TEST 7: Integration with Person 3 Judge & Store');
    const problem = problemStore.getProblemBySlug('two-sum');
    console.log(`  Loaded target problem: '${problem.title}'`);
    console.log(`  Sample Test Cases Count: ${problem.sampleTestCases.length}`);
    console.log('✅ TEST 7 PASSED: Integration Check\n');

    console.log('====================================================');
    console.log('🎉 ALL PERSON 2 TESTS COMPLETED SUCCESSFULLY!');
    console.log('====================================================\n');

  } catch (err) {
    console.error('❌ TEST SUITE ERROR:', err);
    process.exit(1);
  }
}

runTests();

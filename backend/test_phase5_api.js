/**
 * Automated Verification Test for Phase 5: Application APIs
 * (Leaderboard, Admin Telemetry, Problem & Testcase Management)
 */
const http = require('http');
const { app, server } = require('./server');

const TEST_PORT = 5059;

function request(options, postData = null) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => {
        try {
          const json = JSON.parse(body);
          resolve({ status: res.statusCode, headers: res.headers, body: json });
        } catch (e) {
          resolve({ status: res.statusCode, headers: res.headers, raw: body });
        }
      });
    });

    req.on('error', reject);
    if (postData) {
      req.write(typeof postData === 'string' ? postData : JSON.stringify(postData));
    }
    req.end();
  });
}

async function runPhase5Tests() {
  console.log('====================================================');
  console.log('🧪 Starting Phase 5 Application APIs Automated Test');
  console.log('====================================================\n');

  await new Promise((resolve) => server.listen(TEST_PORT, resolve));
  console.log(`[Setup] AURA Server running on test port ${TEST_PORT}\n`);

  let passedTests = 0;
  const totalTests = 8;

  try {
    // Register a real test user so leaderboard has an active participant (no fake seeded demo scores)
    const regUser = await request({
      hostname: '127.0.0.1',
      port: TEST_PORT,
      path: '/api/auth/register',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, {
      fullName: 'Phase 5 Tester',
      email: 'phase5_tester@aura.dev',
      password: 'password123'
    });
    const testerId = regUser.body?.user?.userId || 'guest_user';

    // Test 1: Global Leaderboard
    console.log('[Test 1] GET /api/leaderboard (Global)');
    const res1 = await request({
      hostname: '127.0.0.1',
      port: TEST_PORT,
      path: '/api/leaderboard?type=global&limit=10',
      method: 'GET'
    });
    if (res1.status === 200 && res1.body.success && Array.isArray(res1.body.leaderboard) && res1.body.leaderboard.length > 0) {
      console.log(`  ✅ Passed: Retrieved ${res1.body.leaderboard.length} real users. Top user: ${res1.body.leaderboard[0].fullName} (${res1.body.leaderboard[0].score} pts)`);
      passedTests++;
    } else {
      throw new Error(`Test 1 Failed: ${JSON.stringify(res1.body)}`);
    }

    // Test 2: Weekly & Friends Leaderboard Filtering
    console.log('\n[Test 2] GET /api/leaderboard (Weekly & Friends Filters)');
    const res2a = await request({
      hostname: '127.0.0.1',
      port: TEST_PORT,
      path: '/api/leaderboard?type=weekly',
      method: 'GET'
    });
    const res2b = await request({
      hostname: '127.0.0.1',
      port: TEST_PORT,
      path: `/api/leaderboard?type=friends&userId=${encodeURIComponent(testerId)}`,
      method: 'GET'
    });
    if (res2a.status === 200 && res2a.body.success && res2b.status === 200 && res2b.body.success) {
      console.log(`  ✅ Passed: Weekly board returned ${res2a.body.leaderboard.length} users, Friends board returned ${res2b.body.leaderboard.length} users.`);
      passedTests++;
    } else {
      throw new Error('Test 2 Failed');
    }

    // Test 3: User Leaderboard Profile Ranking
    console.log('\n[Test 3] GET /api/leaderboard/user/:userId');
    const res3 = await request({
      hostname: '127.0.0.1',
      port: TEST_PORT,
      path: `/api/leaderboard/user/${encodeURIComponent(testerId)}`,
      method: 'GET'
    });
    const userObj = res3.body.userRank || res3.body.user;
    if (res3.status === 200 && res3.body.success && userObj && userObj.score === 0 && userObj.problemsSolved === 0) {
      console.log(`  ✅ Passed: Fresh user ${userObj.fullName} starts cleanly at score ${userObj.score}, solved ${userObj.problemsSolved} [${userObj.badge}]`);
      passedTests++;
    } else {
      throw new Error(`Test 3 Failed: ${JSON.stringify(res3.body)}`);
    }

    // Test 4: Admin System Telemetry & Metrics
    console.log('\n[Test 4] GET /api/admin/system/metrics');
    const res4 = await request({
      hostname: '127.0.0.1',
      port: TEST_PORT,
      path: '/api/admin/system/metrics',
      method: 'GET'
    });
    if (res4.status === 200 && res4.body.success && res4.body.metrics) {
      const m = res4.body.metrics;
      console.log(`  ✅ Passed: Server status: ${m.status}, Memory RSS: ${m.memory.rssMb}MB, Dataset Problems: ${m.telemetry.totalDatasetProblems}`);
      passedTests++;
    } else {
      throw new Error(`Test 4 Failed: ${JSON.stringify(res4.body)}`);
    }

    // Test 5: Admin Problem Creation
    console.log('\n[Test 5] POST /api/admin/problems (Create Problem)');
    const newProblem = {
      title: 'Phase 5 Graph Matrix Inversion',
      slug: 'phase-5-graph-matrix-inversion',
      difficulty: 'HARD',
      category: 'Dynamic Programming',
      description: 'Compute the minimum cost to invert an adjacency matrix.',
      constraints: 'N <= 1000',
      inputFormat: 'Integer N followed by N lines',
      outputFormat: 'Single integer cost',
      sampleTestCases: [
        { input: '3\n1 0 1\n0 1 0\n1 0 1', expectedOutput: '2', explanation: 'Flip 2 elements' }
      ]
    };
    const res5 = await request({
      hostname: '127.0.0.1',
      port: TEST_PORT,
      path: '/api/admin/problems',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, newProblem);
    if (res5.status === 201 && res5.body.success && res5.body.problem.slug === newProblem.slug) {
      console.log(`  ✅ Passed: Problem created: "${res5.body.problem.title}" (ID: ${res5.body.problem.id})`);
      passedTests++;
    } else {
      throw new Error(`Test 5 Failed: ${JSON.stringify(res5.body)}`);
    }

    // Test 6: Admin Upload Additional Test Cases
    console.log('\n[Test 6] POST /api/admin/upload-testcases (Append Test Cases)');
    const testCasesPayload = {
      problemSlug: 'phase-5-graph-matrix-inversion',
      testCases: [
        { input: '4\n0 0 0 0\n0 0 0 0\n0 0 0 0\n0 0 0 0', expectedOutput: '4', isHidden: true },
        { input: '2\n1 1\n1 1', expectedOutput: '0', isHidden: true }
      ]
    };
    const res6 = await request({
      hostname: '127.0.0.1',
      port: TEST_PORT,
      path: '/api/admin/upload-testcases',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, testCasesPayload);
    const hiddenCount = res6.body.hiddenCount || (res6.body.details && res6.body.details.hiddenCount);
    if (res6.status === 200 && res6.body.success && hiddenCount === 2) {
      console.log(`  ✅ Passed: Appended test cases to '${res6.body.slug || testCasesPayload.problemSlug}'. Total hidden cases: ${hiddenCount}`);
      passedTests++;
    } else {
      throw new Error(`Test 6 Failed: ${JSON.stringify(res6.body)}`);
    }

    // Test 7: Verify via Public Problem API
    console.log('\n[Test 7] GET /api/problems/:slug (Public API retrieval)');
    const res7 = await request({
      hostname: '127.0.0.1',
      port: TEST_PORT,
      path: '/api/problems/phase-5-graph-matrix-inversion',
      method: 'GET'
    });
    const problemData = res7.body.data || res7.body.problem || res7.body;
    if (res7.status === 200 && problemData && problemData.title) {
      console.log(`  ✅ Passed: Public problem fetched: "${problemData.title}", category: ${problemData.category}`);
      passedTests++;
    } else {
      throw new Error(`Test 7 Failed: ${JSON.stringify(res7.body)}`);
    }

    // Test 8: Admin Problems List with Counts
    console.log('\n[Test 8] GET /api/admin/problems');
    const res8 = await request({
      hostname: '127.0.0.1',
      port: TEST_PORT,
      path: '/api/admin/problems',
      method: 'GET'
    });
    if (res8.status === 200 && res8.body.success && Array.isArray(res8.body.problems)) {
      const found = res8.body.problems.find(p => p.slug === 'phase-5-graph-matrix-inversion');
      if (found && found.hiddenTestCasesCount === 2) {
        console.log(`  ✅ Passed: Admin problem listing confirmed new problem with 2 hidden test cases.`);
        passedTests++;
      } else {
        throw new Error('Test 8: Problem found but testcase count mismatch');
      }
    } else {
      throw new Error(`Test 8 Failed: ${JSON.stringify(res8.body)}`);
    }

    console.log('\n====================================================');
    console.log(`🎉 ALL ${passedTests}/${totalTests} PHASE 5 TESTS PASSED SUCCESSFULLY!`);
    console.log('====================================================\n');

  } catch (err) {
    console.error('\n❌ Phase 5 Test Failed:', err.message);
    process.exitCode = 1;
  } finally {
    server.close();
  }
}

runPhase5Tests();

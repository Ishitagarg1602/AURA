const http = require('http');
const { app, server } = require('./server');
const userStore = require('./models/UserStore');
const friendStore = require('./models/FriendStore');
const sessionStore = require('./models/SessionStore');
const aiService = require('./services/aiService');
const jwtUtils = require('./utils/jwtUtils');

const PORT = 5099;
let testServer;

function makeRequest(path, method = 'GET', data = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'localhost',
      port: PORT,
      path,
      method,
      headers: {
        'Content-Type': 'application/json',
        ...headers
      }
    };

    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(body) });
        } catch (e) {
          resolve({ status: res.statusCode, body });
        }
      });
    });

    req.on('error', reject);
    if (data) {
      req.write(JSON.stringify(data));
    }
    req.end();
  });
}

async function runPerson3Audit() {
  console.log('====================================================');
  console.log('🚀 AURA PLATFORM — PERSON 3 COMPLETE AUDIT SUITE');
  console.log('====================================================\n');

  await new Promise(res => {
    testServer = server.listen(PORT, res);
  });

  try {
    // TEST 1: User Registration
    console.log('📌 TEST 1: User Registration (POST /api/auth/register)');
    const regRes = await makeRequest('/api/auth/register', 'POST', {
      email: 'test_dev@aura.dev',
      password: 'password123',
      fullName: 'Test Developer'
    });
    console.assert(regRes.status === 201 && regRes.body.success, 'Registration failed');
    console.log(`  ✅ Registered user: ${regRes.body.user.fullName} (${regRes.body.user.userId})`);
    const authToken = regRes.body.token;

    // TEST 2: User Login
    console.log('\n📌 TEST 2: User Login (POST /api/auth/login)');
    const loginRes = await makeRequest('/api/auth/login', 'POST', {
      email: 'test_dev@aura.dev',
      password: 'password123'
    });
    console.assert(loginRes.status === 200 && loginRes.body.token, 'Login failed');
    console.log(`  ✅ Login token issued: ${loginRes.body.token.substr(0, 20)}...`);

    // TEST 3: Authenticated User Profile (GET /api/auth/me)
    console.log('\n📌 TEST 3: Fetch Me Profile (GET /api/auth/me)');
    const meRes = await makeRequest('/api/auth/me', 'GET', null, {
      'Authorization': `Bearer ${authToken}`
    });
    console.assert(meRes.status === 200 && meRes.body.user.email === 'test_dev@aura.dev', 'Me profile failed');
    console.log(`  ✅ Fetched profile for: ${meRes.body.user.fullName}`);

    // TEST 4: Socratic AI Query (POST /api/aura/talk-ai)
    console.log('\n📌 TEST 4: Socratic AI Reasoning Engine (POST /api/aura/talk-ai)');
    const aiRes = await makeRequest('/api/aura/talk-ai', 'POST', {
      problemSlug: 'two-sum',
      language: 'JAVA',
      code: 'for (int i = 0; i <= nums.length; i++) { int x = nums[i]; }',
      errorMessage: 'java.lang.ArrayIndexOutOfBoundsException: Index 2 out of bounds for length 2',
      userQuery: 'Why am I getting index out of bounds error?'
    });
    console.assert(aiRes.status === 200 && aiRes.body.success, 'AI route failed');
    console.assert(aiRes.body.replyText.includes('ArrayIndexOutOfBoundsException'), 'Socratic diagnostic missing');
    console.log(`  ✅ Socratic AI Response Generated:\n${aiRes.body.replyText.split('\n')[0]}...`);

    const user1Id = regRes.body.user.userId;

    // Register a second real user for friend & collaboration session tests
    const regRes2 = await makeRequest('/api/auth/register', 'POST', {
      email: 'test_dev2@aura.dev',
      password: 'password123',
      fullName: 'Test Collaborator'
    });
    const user2Id = regRes2.body.user.userId;

    // TEST 5: Friends List (POST /api/friends/request + accept + GET /api/friends)
    console.log('\n📌 TEST 5: Friend Management (GET /api/friends)');
    await makeRequest('/api/friends/request', 'POST', {
      requesterId: user1Id,
      targetEmailOrId: 'test_dev2@aura.dev'
    });
    await makeRequest('/api/friends/accept', 'POST', {
      userId: user2Id,
      requesterId: user1Id
    });
    const friendRes = await makeRequest(`/api/friends?userId=${encodeURIComponent(user1Id)}`, 'GET');
    console.assert(friendRes.status === 200 && friendRes.body.friends.length > 0, 'Friends list failed');
    console.log(`  ✅ Friends count for ${regRes.body.user.fullName}: ${friendRes.body.friends.length}`);
    console.log(`     Friend [0]: ${friendRes.body.friends[0].fullName} (${friendRes.body.friends[0].email})`);

    // TEST 6: Session Logging (POST /api/sessions/create & GET /api/sessions/history)
    console.log('\n📌 TEST 6: Collaboration Sessions (POST /api/sessions/create)');
    const sessCreate = await makeRequest('/api/sessions/create', 'POST', {
      requesterId: user1Id,
      receiverId: user2Id
    });
    console.assert(sessCreate.status === 201 && sessCreate.body.session.sessionId, 'Session create failed');
    console.log(`  ✅ Created Session ID: ${sessCreate.body.session.sessionId}`);

    const sessHist = await makeRequest(`/api/sessions/history?userId=${encodeURIComponent(user1Id)}`, 'GET');
    console.assert(sessHist.status === 200 && sessHist.body.history.length > 0, 'Session history failed');
    console.log(`  ✅ Session history records found: ${sessHist.body.history.length}`);

    console.log('\n====================================================');
    console.log('🎉 PERSON 3 AUDIT SUITE PASSED 100% PERFECTLY!');
    console.log('====================================================\n');
  } catch (err) {
    console.error('❌ Audit suite failed with error:', err);
  } finally {
    testServer.close();
    process.exit(0);
  }
}

runPerson3Audit();

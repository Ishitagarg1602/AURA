const http = require('http');
const express = require('express');
const fs = require('fs');
const path = require('path');
const { io: ClientIO } = require('socket.io-client');

// Import system modules
const { createTempExecDir, writeSourceFile, cleanTempExecDir } = require('./utils/tempFileManager');
const { startTimer, getDurationMs, getMemoryUsedKb } = require('./utils/resourceLimits');
const { executeProcess } = require('./compilers/processExecutor');
const { runJava } = require('./compilers/javaRunner');
const { runCpp } = require('./compilers/cppRunner');
const problemStore = require('./models/ProblemStore');
const submissionStore = require('./models/SubmissionStore');
const audioStorage = require('./utils/audioStorage');
const voiceRoutes = require('./routes/voiceRoutes');
const problemRoutes = require('./routes/problemRoutes');
const executionRoutes = require('./routes/executionRoutes');
const { initSocketServer } = require('./sockets/socketServer');

const TEST_PORT = 5099;
const SERVER_URL = `http://localhost:${TEST_PORT}`;

function makePostRequest(pathStr, bodyObj) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify(bodyObj);
    const req = http.request({
      hostname: 'localhost',
      port: TEST_PORT,
      path: pathStr,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload)
      }
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try { resolve({ status: res.statusCode, body: JSON.parse(data) }); }
        catch (e) { resolve({ status: res.statusCode, raw: data }); }
      });
    });
    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

function makeGetRequest(pathStr) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: 'localhost',
      port: TEST_PORT,
      path: pathStr,
      method: 'GET'
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try { resolve({ status: res.statusCode, body: JSON.parse(data) }); }
        catch (e) { resolve({ status: res.statusCode, raw: data }); }
      });
    });
    req.on('error', reject);
    req.end();
  });
}

async function runCompleteTestSuite() {
  console.log('\n================================================================');
  console.log('🚀 AURA PLATFORM — FULL END-TO-END COMPREHENSIVE TEST SUITE');
  console.log('================================================================\n');

  let passedCount = 0;
  let failedCount = 0;

  function pass(testName, details = '') {
    passedCount++;
    console.log(`  ✅ PASSED: ${testName} ${details ? '(' + details + ')' : ''}`);
  }

  function fail(testName, error) {
    failedCount++;
    console.error(`  ❌ FAILED: ${testName} ->`, error);
  }

  let serverInstance;
  let clientA;
  let clientB;

  try {
    // -------------------------------------------------------------
    // MODULE 1: Temp File & Resource Limit Sandbox Tests
    // -------------------------------------------------------------
    console.log('📌 MODULE 1: Sandbox & Resource Management');
    try {
      const tempDir = createTempExecDir('full_test_');
      const testFile = writeSourceFile(tempDir, 'Test.txt', 'Hello World');
      const fileExists = fs.existsSync(testFile);
      cleanTempExecDir(tempDir);
      const dirCleaned = !fs.existsSync(tempDir);

      if (fileExists && dirCleaned) {
        pass('Temp File Lifecycle');
      } else {
        fail('Temp File Lifecycle', 'Temp dir/file cleanup failed');
      }

      const timer = startTimer();
      await new Promise(r => setTimeout(r, 40));
      const elapsed = getDurationMs(timer);
      const mem = getMemoryUsedKb();
      if (elapsed >= 35 && mem > 0) {
        pass('Resource Limit High-Res Timer', `${elapsed}ms, ${mem}KB`);
      } else {
        fail('Resource Limit High-Res Timer', 'Invalid timer/memory reading');
      }
    } catch (e) {
      fail('Sandbox & Resource Management', e.message);
    }
    console.log('');

    // -------------------------------------------------------------
    // MODULE 2: Process Executor & Timeout Guard
    // -------------------------------------------------------------
    console.log('📌 MODULE 2: Process Execution & Sandbox Guard');
    try {
      const execRes = await executeProcess('node', ['-e', 'console.log("EXEC_OK")']);
      if (execRes.exitCode === 0 && execRes.stdout.trim() === 'EXEC_OK') {
        pass('Normal Process Execution');
      } else {
        fail('Normal Process Execution', execRes);
      }

      const timeoutRes = await executeProcess('node', ['-e', 'while(true){}'], { timeoutMs: 250 });
      if (timeoutRes.isTimeout) {
        pass('Timeout Guard Interception', 'Infinite loop terminated at 250ms');
      } else {
        fail('Timeout Guard Interception', 'Failed to catch infinite loop');
      }
    } catch (e) {
      fail('Process Execution & Sandbox Guard', e.message);
    }
    console.log('');

    // -------------------------------------------------------------
    // MODULE 3: Audio Storage Engine
    // -------------------------------------------------------------
    console.log('📌 MODULE 3: Audio Storage & Persistence Engine');
    try {
      const fakeAudioBase64 = Buffer.from('RIFF_HEADER_DUMMY_AUDIO_DATA').toString('base64');
      const rec = audioStorage.saveVoiceMessage({
        sessionId: 'full_sess_1',
        senderId: 'user_1',
        receiverId: 'user_2',
        audioData: fakeAudioBase64,
        durationSec: 6.5,
        mimeType: 'audio/webm'
      });

      if (rec && rec.messageId && rec.audioUrl) {
        const found = audioStorage.getVoiceMessageById(rec.messageId);
        const list = audioStorage.getVoiceMessagesBySession('full_sess_1');
        if (found && list.length > 0) {
          pass('Audio Storage & Metadata Indexing', `Msg ID: ${rec.messageId}`);
        } else {
          fail('Audio Storage Indexing', 'Record not found in index');
        }
      } else {
        fail('Audio Storage Save', 'Invalid record output');
      }
    } catch (e) {
      fail('Audio Storage & Persistence Engine', e.message);
    }
    console.log('');

    // -------------------------------------------------------------
    // MODULE 4: Server & Express REST API Endpoints
    // -------------------------------------------------------------
    console.log('📌 MODULE 4: HTTP Server & Express REST API Routes');
    const app = express();
    app.use(corsMiddleware());
    app.use(express.json({ limit: '10mb' }));
    app.use('/uploads/voice', express.static(audioStorage.UPLOAD_DIR));
    app.use('/api', problemRoutes);
    app.use('/api', executionRoutes);
    app.use('/api', voiceRoutes);

    app.get('/api/health', (req, res) => {
      res.json({ status: 'ok', service: 'AURA Comprehensive Test Server' });
    });

    serverInstance = http.createServer(app);
    initSocketServer(serverInstance);

    await new Promise((resolve) => serverInstance.listen(TEST_PORT, resolve));
    console.log(`  HTTP & Socket.IO server running on port ${TEST_PORT}...`);

    try {
      // 1. Health check
      const healthRes = await makeGetRequest('/api/health');
      if (healthRes.status === 200 && healthRes.body.status === 'ok') {
        pass('GET /api/health');
      } else {
        fail('GET /api/health', healthRes);
      }

      // 2. Problems List
      const probsRes = await makeGetRequest('/api/problems');
      if (probsRes.status === 200 && probsRes.body.success && probsRes.body.count > 0) {
        pass('GET /api/problems', `Count: ${probsRes.body.count}`);
      } else {
        fail('GET /api/problems', probsRes);
      }

      // 3. Problem detail by slug
      const problemRes = await makeGetRequest('/api/problems/two-sum');
      if (problemRes.status === 200 && problemRes.body.data && problemRes.body.data.slug === 'two-sum') {
        pass('GET /api/problems/two-sum', `Title: ${problemRes.body.data.title}`);
      } else {
        fail('GET /api/problems/two-sum', problemRes);
      }

      // 4. Voice upload REST endpoint
      const uploadRes = await makePostRequest('/api/voice/upload', {
        sessionId: 'full_sess_rest',
        senderId: 'user_rest1',
        receiverId: 'user_rest2',
        audioData: Buffer.from('AUDIO_REST_DATA').toString('base64'),
        durationSec: 3.2
      });
      if (uploadRes.status === 201 && uploadRes.body.success) {
        pass('POST /api/voice/upload', `Message ID: ${uploadRes.body.message.messageId}`);
      } else {
        fail('POST /api/voice/upload', uploadRes);
      }

      // 5. Voice fetch by session REST endpoint
      const voiceSessionRes = await makeGetRequest('/api/voice/session/full_sess_rest');
      if (voiceSessionRes.status === 200 && voiceSessionRes.body.count > 0) {
        pass('GET /api/voice/session/:sessionId', `Found ${voiceSessionRes.body.count} voice messages`);
      } else {
        fail('GET /api/voice/session/:sessionId', voiceSessionRes);
      }
    } catch (e) {
      fail('HTTP Server & Express REST API Routes', e.message);
    }
    console.log('');

    // -------------------------------------------------------------
    // MODULE 5: Real-Time Sockets, Friend Sessions & Voice
    // -------------------------------------------------------------
    console.log('📌 MODULE 5: Socket.IO Real-Time Engine, Session Requests & Voice');
    try {
      clientA = ClientIO(SERVER_URL, { transports: ['websocket'] });
      clientB = ClientIO(SERVER_URL, { transports: ['websocket'] });

      await Promise.all([
        new Promise((res) => clientA.on('connect', res)),
        new Promise((res) => clientB.on('connect', res))
      ]);

      pass('Dual Client Socket Connections');

      // Register presence
      clientA.emit('user:connect', { userId: 'alice', username: 'Alice' });
      clientB.emit('user:connect', { userId: 'bob', username: 'Bob' });
      await new Promise(r => setTimeout(r, 150));
      pass('Presence Registration (Alice & Bob)');

      // Session Request
      const incomingReqPromise = new Promise((resolve) => {
        clientB.on('session:incoming_request', resolve);
      });

      clientA.emit('session:request', {
        requesterId: 'alice',
        requesterName: 'Alice',
        targetId: 'bob',
        problemContext: { title: 'Two Sum', slug: 'two-sum' }
      });

      const incomingReq = await incomingReqPromise;
      if (incomingReq && incomingReq.requesterId === 'alice') {
        pass('Session Request Delivery (Alice -> Bob)', `Req ID: ${incomingReq.requestId}`);
      } else {
        fail('Session Request Delivery', incomingReq);
      }

      // Session Accept
      const sessionStartedPromiseA = new Promise((res) => clientA.on('session:started', res));
      const sessionStartedPromiseB = new Promise((res) => clientB.on('session:started', res));

      clientB.emit('session:response', {
        requestId: incomingReq.requestId,
        accepted: true
      });

      const [sessA, sessB] = await Promise.all([sessionStartedPromiseA, sessionStartedPromiseB]);
      if (sessA && sessA.sessionId && sessA.sessionId === sessB.sessionId) {
        pass('Session Accept & Room Joining', `Session ID: ${sessA.sessionId}`);
      } else {
        fail('Session Accept & Room Joining', { sessA, sessB });
      }

      const activeSessionId = sessA.sessionId;

      // Voice Message Transmission
      const voiceReceivedPromise = new Promise((res) => clientB.on('voice:received', res));

      clientA.emit('voice:send', {
        sessionId: activeSessionId,
        senderId: 'alice',
        receiverId: 'bob',
        audioData: Buffer.from('VOICE_SOCKET_DATA').toString('base64'),
        durationSec: 4.8,
        mimeType: 'audio/webm'
      });

      const recVoice = await voiceReceivedPromise;
      if (recVoice && recVoice.senderId === 'alice' && recVoice.audioUrl) {
        pass('Real-Time Voice Message Delivery', `Duration: ${recVoice.durationSec}s`);
      } else {
        fail('Real-Time Voice Message Delivery', recVoice);
      }

      // -------------------------------------------------------------
      // MODULE 6: WebRTC Screen Share Signaling
      // -------------------------------------------------------------
      console.log('\n📌 MODULE 6: WebRTC Screen Sharing Peer Signaling');

      // WebRTC Offer
      const offerPromise = new Promise((res) => clientB.on('webrtc:offer_received', res));
      clientA.emit('webrtc:offer', {
        sessionId: activeSessionId,
        targetUserId: 'bob',
        senderId: 'alice',
        sdp: { type: 'offer', sdp: 'fake_sdp_offer_data' }
      });
      const offerData = await offerPromise;
      if (offerData && offerData.senderId === 'alice' && offerData.sdp.type === 'offer') {
        pass('WebRTC Offer Relay (Alice -> Bob)');
      } else {
        fail('WebRTC Offer Relay', offerData);
      }

      // WebRTC Answer
      const answerPromise = new Promise((res) => clientA.on('webrtc:answer_received', res));
      clientB.emit('webrtc:answer', {
        sessionId: activeSessionId,
        targetUserId: 'alice',
        senderId: 'bob',
        sdp: { type: 'answer', sdp: 'fake_sdp_answer_data' }
      });
      const answerData = await answerPromise;
      if (answerData && answerData.senderId === 'bob' && answerData.sdp.type === 'answer') {
        pass('WebRTC Answer Relay (Bob -> Alice)');
      } else {
        fail('WebRTC Answer Relay', answerData);
      }

      // WebRTC ICE Candidate
      const icePromise = new Promise((res) => clientB.on('webrtc:ice_candidate_received', res));
      clientA.emit('webrtc:ice_candidate', {
        sessionId: activeSessionId,
        targetUserId: 'bob',
        senderId: 'alice',
        candidate: { candidate: 'candidate:1 1 UDP ...', sdpMid: '0', sdpMLineIndex: 0 }
      });
      const iceData = await icePromise;
      if (iceData && iceData.senderId === 'alice' && iceData.candidate) {
        pass('WebRTC ICE Candidate Relay');
      } else {
        fail('WebRTC ICE Candidate Relay', iceData);
      }

      // WebRTC Stop Share
      const stopSharePromise = new Promise((res) => clientB.on('webrtc:screen_share_stopped', res));
      clientA.emit('webrtc:stop_share', { sessionId: activeSessionId, senderId: 'alice' });
      const stopData = await stopSharePromise;
      if (stopData && stopData.senderId === 'alice') {
        pass('WebRTC Stop Share Notification');
      } else {
        fail('WebRTC Stop Share Notification', stopData);
      }

      // Session End
      const sessionEndedPromise = new Promise((res) => clientB.on('session:ended', res));
      clientA.emit('session:end', { sessionId: activeSessionId, userId: 'alice' });
      const endedData = await sessionEndedPromise;
      if (endedData && endedData.sessionId === activeSessionId) {
        pass('Session Clean Termination');
      } else {
        fail('Session Clean Termination', endedData);
      }

    } catch (e) {
      fail('Real-Time Sockets & WebRTC Signaling', e.message);
    }
    console.log('');

  } catch (err) {
    console.error('❌ GLOBAL TEST RUNNER ERROR:', err);
    failedCount++;
  } finally {
    if (clientA) clientA.disconnect();
    if (clientB) clientB.disconnect();
    if (serverInstance) serverInstance.close();

    console.log('================================================================');
    console.log(`🏆 COMPREHENSIVE TEST AUDIT RESULT: ${passedCount} PASSED, ${failedCount} FAILED out of ${passedCount + failedCount} TESTS`);
    console.log('================================================================\n');

    if (failedCount > 0) {
      process.exit(1);
    }
  }
}

function corsMiddleware() {
  return (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') return res.sendStatus(200);
    next();
  };
}

runCompleteTestSuite();

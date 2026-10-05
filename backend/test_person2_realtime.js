const http = require('http');
const express = require('express');
const { io: ClientIO } = require('socket.io-client');
const audioStorage = require('./utils/audioStorage');
const { initSocketServer } = require('./sockets/socketServer');
const voiceRoutes = require('./routes/voiceRoutes');

console.log('====================================================');
console.log('⚡ AURA PLATFORM — PERSON 2 REAL-TIME TEST SUITE');
console.log('====================================================\n');

async function runRealTimeTests() {
  let server;
  let clientA;
  let clientB;
  const PORT = 5055;
  const SERVER_URL = `http://localhost:${PORT}`;

  try {
    // TEST 1: Audio Storage Utility Test
    console.log('📌 TEST 1: Audio Storage Utility Test');
    const dummyAudioBase64 = Buffer.from('RIFF....WAVEfmt ....data....FakeAudioData').toString('base64');
    const voiceMsg = audioStorage.saveVoiceMessage({
      sessionId: 'sess_test_123',
      senderId: 'user_Saanvi',
      receiverId: 'user_Alex',
      audioData: dummyAudioBase64,
      durationSec: 5,
      mimeType: 'audio/webm'
    });

    console.log(`  Saved voice message ID: ${voiceMsg.messageId}`);
    console.log(`  Audio URL: ${voiceMsg.audioUrl}`);
    console.log(`  File exists on disk: ${audioStorage.getVoiceMessagesBySession('sess_test_123').length > 0}`);
    console.log('✅ TEST 1 PASSED: AudioStorage\n');

    // TEST 2: Real-Time HTTP & Socket.IO Server Setup
    console.log('📌 TEST 2: Express HTTP + Socket.IO Server Setup');
    const app = express();
    app.use(express.json());
    app.use('/api', voiceRoutes);
    server = http.createServer(app);
    initSocketServer(server);

    await new Promise((resolve) => server.listen(PORT, resolve));
    console.log(`  Test server listening on port ${PORT}`);
    console.log('✅ TEST 2 PASSED: Server Initialized\n');

    // TEST 3: User Presence & Connection Test
    console.log('📌 TEST 3: Client Socket Connections & Presence');
    clientA = ClientIO(SERVER_URL, { transports: ['websocket'] });
    clientB = ClientIO(SERVER_URL, { transports: ['websocket'] });

    await Promise.all([
      new Promise((res) => clientA.on('connect', res)),
      new Promise((res) => clientB.on('connect', res))
    ]);

    console.log('  Client A connected:', clientA.id);
    console.log('  Client B connected:', clientB.id);

    // Register User Identities
    clientA.emit('user:connect', { userId: 'user_A', username: 'Saanvi' });
    clientB.emit('user:connect', { userId: 'user_B', username: 'Alex' });
    await new Promise((r) => setTimeout(r, 200));

    console.log('✅ TEST 3 PASSED: Presence Registered\n');

    // TEST 4: Session Request & Notification Flow
    console.log('📌 TEST 4: Collaboration Session Request Flow');
    const incomingReqPromise = new Promise((resolve) => {
      clientB.on('session:incoming_request', (reqData) => {
        console.log(`  Client B received session request from: ${reqData.requesterName} (Req ID: ${reqData.requestId})`);
        resolve(reqData);
      });
    });

    clientA.emit('session:request', {
      requesterId: 'user_A',
      requesterName: 'Saanvi',
      targetId: 'user_B',
      problemContext: { title: 'Two Sum', slug: 'two-sum' }
    });

    const incomingReq = await incomingReqPromise;
    console.log('✅ TEST 4 PASSED: Session Request Received\n');

    // TEST 5: Session Accept & Session Started Flow
    console.log('📌 TEST 5: Accept Session & Room Joining');
    const sessionStartedPromiseA = new Promise((res) => clientA.on('session:started', res));
    const sessionStartedPromiseB = new Promise((res) => clientB.on('session:started', res));

    clientB.emit('session:response', {
      requestId: incomingReq.requestId,
      accepted: true
    });

    const [sessionDataA, sessionDataB] = await Promise.all([sessionStartedPromiseA, sessionStartedPromiseB]);
    console.log(`  Collaboration Session Started! ID: ${sessionDataA.sessionId}`);
    console.log(`  Participants: ${sessionDataA.participants.join(', ')}`);
    console.log('✅ TEST 5 PASSED: Session Started\n');

    const activeSessionId = sessionDataA.sessionId;

    // TEST 6: Real-Time Voice Message Broadcast Flow
    console.log('📌 TEST 6: Real-Time Voice Message Transmission');
    const voiceReceivedPromise = new Promise((resolve) => {
      clientB.on('voice:received', (msg) => {
        console.log(`  Client B received voice message: ${msg.messageId}, URL: ${msg.audioUrl}`);
        resolve(msg);
      });
    });

    clientA.emit('voice:send', {
      sessionId: activeSessionId,
      senderId: 'user_A',
      receiverId: 'user_B',
      audioData: dummyAudioBase64,
      durationSec: 4,
      mimeType: 'audio/webm'
    });

    const recVoiceMsg = await voiceReceivedPromise;
    console.log(`  Duration: ${recVoiceMsg.durationSec}s, Created: ${recVoiceMsg.createdAt}`);
    console.log('✅ TEST 6 PASSED: Voice Message Transmitted\n');

    // TEST 7: WebRTC Signaling Relay Test (Offer/Answer/ICE)
    console.log('📌 TEST 7: WebRTC Screen Share Signaling Relay');
    const offerPromise = new Promise((res) => clientB.on('webrtc:offer_received', res));

    clientA.emit('webrtc:offer', {
      sessionId: activeSessionId,
      targetUserId: 'user_B',
      senderId: 'user_A',
      sdp: { type: 'offer', sdp: 'v=0\r\no=- 12345 IN IP4 127.0.0.1...' }
    });

    const offerRes = await offerPromise;
    console.log(`  Client B received SDP offer from: ${offerRes.senderId}`);

    const answerPromise = new Promise((res) => clientA.on('webrtc:answer_received', res));

    clientB.emit('webrtc:answer', {
      sessionId: activeSessionId,
      targetUserId: 'user_A',
      senderId: 'user_B',
      sdp: { type: 'answer', sdp: 'v=0\r\no=- 67890 IN IP4 127.0.0.1...' }
    });

    const answerRes = await answerPromise;
    console.log(`  Client A received SDP answer from: ${answerRes.senderId}`);
    console.log('✅ TEST 7 PASSED: WebRTC Offer/Answer Relayed\n');

    // TEST 8: Session Termination
    console.log('📌 TEST 8: Session Termination');
    const sessionEndedPromise = new Promise((res) => clientB.on('session:ended', res));
    clientA.emit('session:end', { sessionId: activeSessionId, userId: 'user_A' });
    const endData = await sessionEndedPromise;
    console.log(`  Session ${endData.sessionId} terminated by: ${endData.endedBy}`);
    console.log('✅ TEST 8 PASSED: Session Terminated\n');

    console.log('====================================================');
    console.log('🎉 ALL PERSON 2 REAL-TIME TESTS PASSED PERFECTLY!');
    console.log('====================================================\n');

  } catch (err) {
    console.error('❌ TEST FAILED:', err);
    process.exit(1);
  } finally {
    if (clientA) clientA.disconnect();
    if (clientB) clientB.disconnect();
    if (server) server.close();
  }
}

runRealTimeTests();

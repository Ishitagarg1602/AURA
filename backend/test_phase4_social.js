const http = require('http');
const express = require('express');
const { io: ioClient } = require('socket.io-client');
const { initSocketServer } = require('./sockets/socketServer');
const chatRoutes = require('./routes/chatRoutes');
const voiceRoutes = require('./routes/voiceRoutes');

const PORT = 5058;

async function runPhase4SocialTests() {
  console.log('\n======================================================');
  console.log('🧪 RUNNING PHASE 4 TESTS: Social Chat, Voice & Sessions');
  console.log('======================================================\n');

  const app = express();
  app.use(express.json({ limit: '10mb' }));
  app.use('/api/chat', chatRoutes);
  app.use('/api', voiceRoutes);

  const server = http.createServer(app);
  const io = initSocketServer(server);

  await new Promise((resolve) => server.listen(PORT, resolve));
  console.log(`✓ Test Social Server listening on http://localhost:${PORT}`);

  // Connect Client A (Alex) and Client B (Saanvi)
  const clientA = ioClient(`http://localhost:${PORT}`, {
    auth: { userId: 'usr_alex_social', username: 'Alex Jagdhari' },
    transports: ['websocket']
  });

  const clientB = ioClient(`http://localhost:${PORT}`, {
    auth: { userId: 'usr_saanvi_social', username: 'Saanvi Gupta' },
    transports: ['websocket']
  });

  await Promise.all([
    new Promise((resolve) => clientA.on('connect', resolve)),
    new Promise((resolve) => clientB.on('connect', resolve))
  ]);
  console.log('✓ Both test clients connected to socket server.');

  try {
    // -------------------------------------------------------------
    // TEST 1: User Presence Detection
    // -------------------------------------------------------------
    console.log('\n--- [Test 1] User Presence Tracking ---');
    // Register presence
    clientA.emit('user:connect', { userId: 'usr_alex_social', username: 'Alex Jagdhari' });
    clientB.emit('user:connect', { userId: 'usr_saanvi_social', username: 'Saanvi Gupta' });

    await new Promise((r) => setTimeout(r, 200));

    const onlineList = await new Promise((resolve) => {
      clientA.emit('user:get_online', resolve);
    });
    console.log(`✓ Online users detected: ${onlineList.onlineUsers.length} users online.`);
    const hasAlex = onlineList.onlineUsers.some((u) => u.userId === 'usr_alex_social');
    const hasSaanvi = onlineList.onlineUsers.some((u) => u.userId === 'usr_saanvi_social');
    if (!hasAlex || !hasSaanvi) throw new Error('User presence registration failed');

    // -------------------------------------------------------------
    // TEST 2: Session Invitation Lifecycle (Request -> Accept -> Started)
    // -------------------------------------------------------------
    console.log('\n--- [Test 2] Session Invitation Lifecycle ---');
    const incomingReqPromise = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Timeout waiting for session:incoming_request')), 3000);
      clientB.once('session:incoming_request', (data) => {
        clearTimeout(timeout);
        resolve(data);
      });
    });

    clientA.emit('session:request', {
      targetId: 'usr_saanvi_social',
      requesterName: 'Alex Jagdhari',
      problemContext: { title: 'Two Sum', slug: 'two-sum' }
    });

    const incomingReq = await incomingReqPromise;
    console.log('✓ Client B received incoming session invitation:', {
      requestId: incomingReq.requestId,
      requesterName: incomingReq.requesterName,
      problem: incomingReq.problemContext.title
    });

    // Client B accepts invitation
    const sessionStartedA = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Timeout waiting for session:started on Client A')), 3000);
      clientA.once('session:started', (data) => {
        clearTimeout(timeout);
        resolve(data);
      });
    });

    const sessionStartedB = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Timeout waiting for session:started on Client B')), 3000);
      clientB.once('session:started', (data) => {
        clearTimeout(timeout);
        resolve(data);
      });
    });

    clientB.emit('session:response', {
      requestId: incomingReq.requestId,
      accepted: true
    });

    const [sessionDataA, sessionDataB] = await Promise.all([sessionStartedA, sessionStartedB]);
    const activeSessionId = sessionDataA.sessionId;
    console.log('✓ Both clients received session:started with Session ID:', activeSessionId);
    if (!activeSessionId || sessionDataA.sessionId !== sessionDataB.sessionId) {
      throw new Error('Session ID mismatch or undefined');
    }

    // -------------------------------------------------------------
    // TEST 3: Real-Time Friend Chat & Typing Status
    // -------------------------------------------------------------
    console.log('\n--- [Test 3] Real-Time Friend Chat & Typing Indicators ---');
    const typingPromise = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Timeout waiting for chat:typing_status')), 3000);
      clientB.once('chat:typing_status', (data) => {
        clearTimeout(timeout);
        resolve(data);
      });
    });

    clientA.emit('chat:typing', {
      sessionId: activeSessionId,
      isTyping: true
    });

    const typingStatus = await typingPromise;
    console.log('✓ Client B received typing indicator status from:', typingStatus.username, '(isTyping: ' + typingStatus.isTyping + ')');

    // Send chat message
    const chatReceivedPromise = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Timeout waiting for chat:received')), 3000);
      clientB.once('chat:received', (data) => {
        clearTimeout(timeout);
        resolve(data);
      });
    });

    clientA.emit('chat:send', {
      sessionId: activeSessionId,
      text: 'Have you considered using a HashMap for complement lookups?'
    });

    const receivedChat = await chatReceivedPromise;
    console.log('✓ Client B received real-time chat message:', {
      messageId: receivedChat.messageId,
      sender: receivedChat.senderName,
      text: receivedChat.text
    });
    if (receivedChat.text !== 'Have you considered using a HashMap for complement lookups?') {
      throw new Error('Chat message text mismatch');
    }

    // -------------------------------------------------------------
    // TEST 4: Voice Note Recording Upload & Audio Stream
    // -------------------------------------------------------------
    console.log('\n--- [Test 4] Voice Note Recording Upload & Audio Stream ---');
    const voiceReceivedPromise = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Timeout waiting for voice:received')), 3000);
      clientB.once('voice:received', (data) => {
        clearTimeout(timeout);
        resolve(data);
      });
    });

    clientA.emit('voice:send', {
      sessionId: activeSessionId,
      senderId: 'usr_alex_social',
      senderName: 'Alex Jagdhari',
      audioData: 'GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQRChYECGFOAZwH/////////FUmpZpkq17GDD0JAe5cqEUt4Qwa8',
      durationSec: 4,
      mimeType: 'audio/webm'
    });

    const receivedVoice = await voiceReceivedPromise;
    console.log('✓ Client B received voice message broadcast:', {
      messageId: receivedVoice.messageId,
      duration: receivedVoice.durationSec + 's',
      url: receivedVoice.audioUrl
    });
    if (!receivedVoice.messageId || !receivedVoice.audioUrl) {
      throw new Error('Voice message payload missing ID or audioUrl');
    }

    // -------------------------------------------------------------
    // TEST 5: Session Termination
    // -------------------------------------------------------------
    console.log('\n--- [Test 5] Session Termination ---');
    const sessionEndedPromise = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Timeout waiting for session:ended')), 3000);
      clientB.once('session:ended', (data) => {
        clearTimeout(timeout);
        resolve(data);
      });
    });

    clientA.emit('session:end', {
      sessionId: activeSessionId,
      userId: 'usr_alex_social'
    });

    const sessionEnded = await sessionEndedPromise;
    console.log('✓ Client B received session:ended notice for session:', sessionEnded.sessionId);

    console.log('\n======================================================');
    console.log('🎉 ALL PHASE 4 SOCIAL, CHAT & VOICE TESTS PASSED (100%)!');
    console.log('======================================================\n');

  } catch (err) {
    console.error('❌ PHASE 4 TEST ERROR:', err.message);
    process.exitCode = 1;
  } finally {
    clientA.disconnect();
    clientB.disconnect();
    server.close();
  }
}

runPhase4SocialTests();

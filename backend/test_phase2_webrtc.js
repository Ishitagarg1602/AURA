const http = require('http');
const express = require('express');
const { io: ioClient } = require('socket.io-client');
const { initSocketServer } = require('./sockets/socketServer');

const PORT = 5056;
const TEST_SESSION_ID = 'sess_webrtc_test_88';

async function runPhase2WebRTCTests() {
  console.log('\n======================================================');
  console.log('🧪 RUNNING PHASE 2 TESTS: Screen Share & WebRTC Signaling');
  console.log('======================================================\n');

  const app = express();
  const server = http.createServer(app);
  const io = initSocketServer(server);

  await new Promise((resolve) => server.listen(PORT, resolve));
  console.log(`✓ Test WebRTC Signaling Server listening on http://localhost:${PORT}`);

  // Create Client A (Caller/Sharer) & Client B (Receiver)
  const clientA = ioClient(`http://localhost:${PORT}`, {
    auth: { userId: 'usr_caller_alex', username: 'Alex Jagdhari' },
    transports: ['websocket']
  });

  const clientB = ioClient(`http://localhost:${PORT}`, {
    auth: { userId: 'usr_receiver_saanvi', username: 'Saanvi Gupta' },
    transports: ['websocket']
  });

  await Promise.all([
    new Promise((resolve) => clientA.on('connect', resolve)),
    new Promise((resolve) => clientB.on('connect', resolve))
  ]);
  console.log('✓ Both test clients connected to signaling hub.');

  // Join session room
  await Promise.all([
    new Promise((resolve) => clientA.emit('session:join', { sessionId: TEST_SESSION_ID }, resolve)),
    new Promise((resolve) => clientB.emit('session:join', { sessionId: TEST_SESSION_ID }, resolve))
  ]);
  console.log(`✓ Both clients joined room session:${TEST_SESSION_ID}`);

  try {
    // -------------------------------------------------------------
    // TEST 1: Live Voice Call Request & Acceptance
    // -------------------------------------------------------------
    console.log('\n--- [Test 1] Live Voice Call Request & Accept ---');
    const incomingCallPromise = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Timeout waiting for webrtc:call_incoming')), 3000);
      clientB.once('webrtc:call_incoming', (data) => {
        clearTimeout(timeout);
        resolve(data);
      });
    });

    clientA.emit('webrtc:call_request', {
      sessionId: TEST_SESSION_ID,
      callerId: 'usr_caller_alex',
      callerName: 'Alex Jagdhari'
    });

    const incomingCall = await incomingCallPromise;
    console.log('✓ Client B received incoming call request from:', incomingCall.callerName);
    if (incomingCall.callerId !== 'usr_caller_alex') throw new Error('Caller ID mismatch');

    const callResponsePromise = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Timeout waiting for webrtc:call_response_received')), 3000);
      clientA.once('webrtc:call_response_received', (data) => {
        clearTimeout(timeout);
        resolve(data);
      });
    });

    clientB.emit('webrtc:call_response', {
      sessionId: TEST_SESSION_ID,
      responderId: 'usr_receiver_saanvi',
      accepted: true
    });

    const responseReceived = await callResponsePromise;
    console.log('✓ Client A received call acceptance confirmation (Accepted: ' + responseReceived.accepted + ')');

    // -------------------------------------------------------------
    // TEST 2: SDP Offer and Answer Negotiation
    // -------------------------------------------------------------
    console.log('\n--- [Test 2] SDP Offer & Answer Exchange ---');
    const offerPromise = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Timeout waiting for webrtc:offer_received')), 3000);
      clientB.once('webrtc:offer_received', (data) => {
        clearTimeout(timeout);
        resolve(data);
      });
    });

    clientA.emit('webrtc:offer', {
      sessionId: TEST_SESSION_ID,
      streamType: 'audio',
      sdp: { type: 'offer', sdp: 'v=0\r\no=alex 12345 2 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\n' }
    });

    const receivedOffer = await offerPromise;
    console.log('✓ Client B received SDP Offer (Stream Type: ' + receivedOffer.streamType + ')');

    const answerPromise = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Timeout waiting for webrtc:answer_received')), 3000);
      clientA.once('webrtc:answer_received', (data) => {
        clearTimeout(timeout);
        resolve(data);
      });
    });

    clientB.emit('webrtc:answer', {
      sessionId: TEST_SESSION_ID,
      streamType: 'audio',
      sdp: { type: 'answer', sdp: 'v=0\r\no=saanvi 67890 2 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\n' }
    });

    const receivedAnswer = await answerPromise;
    console.log('✓ Client A received SDP Answer (Stream Type: ' + receivedAnswer.streamType + ')');

    // -------------------------------------------------------------
    // TEST 3: ICE Candidate Relay
    // -------------------------------------------------------------
    console.log('\n--- [Test 3] ICE Candidate Relay ---');
    const icePromise = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Timeout waiting for webrtc:ice_candidate_received')), 3000);
      clientB.once('webrtc:ice_candidate_received', (data) => {
        clearTimeout(timeout);
        resolve(data);
      });
    });

    clientA.emit('webrtc:ice_candidate', {
      sessionId: TEST_SESSION_ID,
      streamType: 'audio',
      candidate: { candidate: 'candidate:1 1 UDP 2130706431 192.168.1.100 54321 typ host', sdpMid: '0', sdpMLineIndex: 0 }
    });

    const receivedCandidate = await icePromise;
    console.log('✓ Client B received ICE candidate for NAT traversal');

    // -------------------------------------------------------------
    // TEST 4: Screen Share Start, Frame Broadcast & Stop
    // -------------------------------------------------------------
    console.log('\n--- [Test 4] Screen Sharing Lifecycle & Frame Fallback ---');
    const screenStartedPromise = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Timeout waiting for webrtc:screenshare_started_received')), 3000);
      clientB.once('webrtc:screenshare_started_received', (data) => {
        clearTimeout(timeout);
        resolve(data);
      });
    });

    clientA.emit('webrtc:screenshare_started', {
      sessionId: TEST_SESSION_ID,
      senderName: 'Alex Jagdhari'
    });

    const screenStarted = await screenStartedPromise;
    console.log('✓ Client B received screen sharing started notice from:', screenStarted.senderName);

    // Test fail-safe canvas frame broadcast
    const framePromise = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Timeout waiting for screenshare:frame_received')), 3000);
      clientB.once('screenshare:frame_received', (data) => {
        clearTimeout(timeout);
        resolve(data);
      });
    });

    clientA.emit('screenshare:frame', {
      sessionId: TEST_SESSION_ID,
      frameData: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD'
    });

    const receivedFrame = await framePromise;
    console.log('✓ Client B received fail-safe screen frame broadcast (Length:', receivedFrame.frameData.length + ')');

    // Stop screen share
    const stopScreenPromise = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Timeout waiting for webrtc:screen_share_stopped')), 3000);
      clientB.once('webrtc:screen_share_stopped', (data) => {
        clearTimeout(timeout);
        resolve(data);
      });
    });

    clientA.emit('webrtc:stop_share', {
      sessionId: TEST_SESSION_ID,
      mode: 'screen'
    });

    const stoppedMedia = await stopScreenPromise;
    console.log('✓ Client B received screen share stopped event (Mode:', stoppedMedia.mode + ')');

    // -------------------------------------------------------------
    // TEST 5: Active Call Busy Guard
    // -------------------------------------------------------------
    console.log('\n--- [Test 5] Active Call Busy Guard ---');
    // Connect a third client C attempting to call into the same active session
    const clientC = ioClient(`http://localhost:${PORT}`, {
      auth: { userId: 'usr_third_party', username: 'Third Party User' },
      transports: ['websocket']
    });
    await new Promise((resolve) => clientC.on('connect', resolve));

    const busyPromise = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Timeout waiting for webrtc:call_busy')), 3000);
      clientC.once('webrtc:call_busy', (data) => {
        clearTimeout(timeout);
        resolve(data);
      });
    });

    clientC.emit('webrtc:call_request', {
      sessionId: TEST_SESSION_ID,
      callerId: 'usr_third_party'
    });

    const busyNotice = await busyPromise;
    console.log('✓ Third party caller received busy signal:', busyNotice.message);
    clientC.disconnect();

    // -------------------------------------------------------------
    // TEST 6: Call Hangup & Media Status Check
    // -------------------------------------------------------------
    console.log('\n--- [Test 6] Call Hangup & Status Verification ---');
    const hangupPromise = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Timeout waiting for webrtc:screen_share_stopped')), 3000);
      clientB.once('webrtc:screen_share_stopped', (data) => {
        clearTimeout(timeout);
        resolve(data);
      });
    });

    clientA.emit('webrtc:call_hangup', {
      sessionId: TEST_SESSION_ID,
      reason: 'user_ended_call'
    });

    const hangupEvent = await hangupPromise;
    console.log('✓ Client B received call termination notification (Reason:', hangupEvent.reason + ')');

    // Query status
    const finalStatus = await new Promise((resolve) => {
      clientA.emit('webrtc:get_media_status', { sessionId: TEST_SESSION_ID }, resolve);
    });
    console.log('✓ Final media session status: isCallActive = ' + finalStatus.isCallActive + ', isScreenSharing = ' + finalStatus.isScreenSharing);
    if (finalStatus.isCallActive !== false || finalStatus.isScreenSharing !== false) {
      throw new Error('Active call state was not cleanly reset');
    }

    console.log('\n======================================================');
    console.log('🎉 ALL PHASE 2 WEBRTC & SCREEN SHARING TESTS PASSED (100%)!');
    console.log('======================================================\n');

  } catch (err) {
    console.error('❌ PHASE 2 TEST ERROR:', err.message);
    process.exitCode = 1;
  } finally {
    clientA.disconnect();
    clientB.disconnect();
    server.close();
  }
}

runPhase2WebRTCTests();

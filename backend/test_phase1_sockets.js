const http = require('http');
const express = require('express');
const { io: ioClient } = require('socket.io-client');
const { initSocketServer } = require('./sockets/socketServer');

const PORT = 5055;
const TEST_SESSION_ID = 'sess_phase1_test_99';

async function runPhase1SocketTests() {
  console.log('\n======================================================');
  console.log('🧪 RUNNING PHASE 1 SOCKET TESTS: Whiteboard & Highlighter');
  console.log('======================================================\n');

  const app = express();
  const server = http.createServer(app);
  const io = initSocketServer(server);

  await new Promise((resolve) => server.listen(PORT, resolve));
  console.log(`✓ Test Socket.io server listening on http://localhost:${PORT}`);

  // Create Client A & Client B connections
  const clientA = ioClient(`http://localhost:${PORT}`, {
    auth: { userId: 'usr_person1_frontend', username: 'Frontend Lead' },
    transports: ['websocket']
  });

  const clientB = ioClient(`http://localhost:${PORT}`, {
    auth: { userId: 'usr_person3_you', username: 'Person 3 (Backend)' },
    transports: ['websocket']
  });

  await Promise.all([
    new Promise((resolve) => clientA.on('connect', resolve)),
    new Promise((resolve) => clientB.on('connect', resolve))
  ]);
  console.log('✓ Both test clients connected successfully.');

  // Both join the same session room
  await Promise.all([
    new Promise((resolve) => clientA.emit('session:join', { sessionId: TEST_SESSION_ID }, resolve)),
    new Promise((resolve) => clientB.emit('session:join', { sessionId: TEST_SESSION_ID }, resolve))
  ]);
  console.log(`✓ Both clients joined room session:${TEST_SESSION_ID}`);

  try {
    // -------------------------------------------------------------
    // TEST 1: Whiteboard Stroke Draw & Broadcast
    // -------------------------------------------------------------
    console.log('\n--- [Test 1] Whiteboard Stroke Broadcast ---');
    const strokePromise = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Timeout waiting for whiteboard:stroke_received')), 3000);
      clientB.once('whiteboard:stroke_received', (data) => {
        clearTimeout(timeout);
        resolve(data);
      });
    });

    clientA.emit('whiteboard:draw_stroke', {
      sessionId: TEST_SESSION_ID,
      strokeData: {
        id: 'stroke_test_001',
        type: 'path',
        path: 'M 10 10 L 50 50',
        stroke: '#6366f1',
        strokeWidth: 3
      }
    });

    const receivedStroke = await strokePromise;
    console.log('✓ Client B received stroke from Client A:', {
      strokeId: receivedStroke.strokeId,
      sender: receivedStroke.senderName,
      type: receivedStroke.strokeData.type
    });
    if (receivedStroke.strokeId !== 'stroke_test_001') {
      throw new Error('Stroke ID mismatch in broadcast payload');
    }

    // -------------------------------------------------------------
    // TEST 2: Whiteboard Modify Object & Clear Canvas
    // -------------------------------------------------------------
    console.log('\n--- [Test 2] Whiteboard Modify & Clear Canvas ---');
    const modifyPromise = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Timeout waiting for whiteboard:object_modified')), 3000);
      clientB.once('whiteboard:object_modified', (data) => {
        clearTimeout(timeout);
        resolve(data);
      });
    });

    clientA.emit('whiteboard:modify_object', {
      sessionId: TEST_SESSION_ID,
      objectId: 'stroke_test_001',
      changes: { strokeWidth: 6, stroke: '#10b981' }
    });

    const modifiedObj = await modifyPromise;
    console.log('✓ Client B received object modification:', modifiedObj.objectId, modifiedObj.changes);

    const clearPromise = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Timeout waiting for whiteboard:cleared')), 3000);
      clientB.once('whiteboard:cleared', (data) => {
        clearTimeout(timeout);
        resolve(data);
      });
    });

    clientA.emit('whiteboard:clear', { sessionId: TEST_SESSION_ID });
    const clearData = await clearPromise;
    console.log('✓ Client B received canvas clear signal:', clearData.clearedAt);

    // Verify state query returns 0 objects after clear
    const stateAfterClear = await new Promise((resolve) => {
      clientA.emit('whiteboard:get_state', { sessionId: TEST_SESSION_ID }, resolve);
    });
    console.log('✓ Whiteboard state after clear (count should be 0):', stateAfterClear.count);
    if (stateAfterClear.count !== 0) throw new Error('Whiteboard should be empty after clear');

    // -------------------------------------------------------------
    // TEST 3: Highlighter Annotation Sync
    // -------------------------------------------------------------
    console.log('\n--- [Test 3] Highlighter Real-Time Annotation Sync ---');
    const highlightPromise = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Timeout waiting for highlighter:sync_annotation')), 3000);
      clientB.once('highlighter:sync_annotation', (data) => {
        clearTimeout(timeout);
        resolve(data);
      });
    });

    clientA.emit('highlighter:add_annotation', {
      sessionId: TEST_SESSION_ID,
      problemSlug: 'two-sum',
      annotation: {
        id: 'hl_test_01',
        range: [25, 48],
        text: 'exactly one solution',
        color: 'yellow',
        note: 'Important problem constraint'
      }
    });

    const receivedHighlight = await highlightPromise;
    console.log('✓ Client B received synced highlight from Client A:', {
      annotationId: receivedHighlight.annotationId,
      color: receivedHighlight.annotation.color,
      text: receivedHighlight.annotation.text,
      note: receivedHighlight.annotation.note
    });
    if (receivedHighlight.annotationId !== 'hl_test_01') {
      throw new Error('Highlight ID mismatch in broadcast payload');
    }

    // -------------------------------------------------------------
    // TEST 4: Highlighter Remove Annotation
    // -------------------------------------------------------------
    console.log('\n--- [Test 4] Highlighter Remove Annotation ---');
    const removeHighlightPromise = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Timeout waiting for highlighter:annotation_removed')), 3000);
      clientB.once('highlighter:annotation_removed', (data) => {
        clearTimeout(timeout);
        resolve(data);
      });
    });

    clientA.emit('highlighter:remove_annotation', {
      sessionId: TEST_SESSION_ID,
      problemSlug: 'two-sum',
      annotationId: 'hl_test_01'
    });

    const removedHighlight = await removeHighlightPromise;
    console.log('✓ Client B received highlight removal event:', removedHighlight.annotationId);

    console.log('\n======================================================');
    console.log('🎉 ALL PHASE 1 SOCKET TESTS PASSED WITH 100% SUCCESS!');
    console.log('======================================================\n');

  } catch (err) {
    console.error('❌ PHASE 1 TEST ERROR:', err.message);
    process.exitCode = 1;
  } finally {
    clientA.disconnect();
    clientB.disconnect();
    server.close();
  }
}

runPhase1SocketTests();

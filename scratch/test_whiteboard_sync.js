const { io } = require('socket.io-client');

async function testWhiteboardSync() {
  console.log('--- Whiteboard Real-Time Socket Contract & Isolation Test ---');
  const SOCKET_URL = 'http://localhost:5000';
  const testSessionId = 'sess_test_wb_' + Date.now();
  const isolatedSessionId = 'sess_isolated_' + Date.now();

  const userA = io(SOCKET_URL, { transports: ['websocket'] });
  const userB = io(SOCKET_URL, { transports: ['websocket'] });
  const isolatedUser = io(SOCKET_URL, { transports: ['websocket'] });

  await Promise.all([
    new Promise(res => userA.on('connect', res)),
    new Promise(res => userB.on('connect', res)),
    new Promise(res => isolatedUser.on('connect', res))
  ]);
  console.log('✓ All 3 client sockets connected');

  // Register users
  userA.emit('user:connect', { userId: 'usr_saanvi', username: 'Saanvi Gupta' });
  userB.emit('user:connect', { userId: 'usr_arjun', username: 'Arjun Mehta' });
  isolatedUser.emit('user:connect', { userId: 'usr_rohan', username: 'Rohan Sharma' });

  // Join sessions
  await new Promise(r => userA.emit('session:join', { sessionId: testSessionId, userId: 'usr_saanvi' }, r));
  await new Promise(r => userB.emit('session:join', { sessionId: testSessionId, userId: 'usr_arjun' }, r));
  await new Promise(r => isolatedUser.emit('session:join', { sessionId: isolatedSessionId, userId: 'usr_rohan' }, r));
  console.log(`✓ User A and User B joined ${testSessionId}`);
  console.log(`✓ Isolated User joined ${isolatedSessionId}`);

  let isolatedReceivedAny = false;
  isolatedUser.on('whiteboard:stroke_received', () => { isolatedReceivedAny = true; });
  isolatedUser.on('whiteboard:object_modified', () => { isolatedReceivedAny = true; });
  isolatedUser.on('whiteboard:object_deleted', () => { isolatedReceivedAny = true; });
  isolatedUser.on('whiteboard:cleared', () => { isolatedReceivedAny = true; });

  // Test 1: Draw Stroke / Add Object
  const strokePromise = new Promise(resolve => {
    userB.on('whiteboard:stroke_received', (data) => {
      console.log('✓ User B received stroke from User A:', data.strokeId, data.strokeData.type || data.strokeData.customType);
      resolve(data);
    });
  });

  const testStrokeObj = {
    id: 'stroke_test_1',
    type: 'path',
    path: [['M', 10, 10], ['Q', 15, 20, 25, 30]],
    stroke: '#6366f1',
    strokeWidth: 4
  };

  userA.emit('whiteboard:draw_stroke', {
    sessionId: testSessionId,
    strokeData: testStrokeObj,
    senderId: 'usr_saanvi',
    senderName: 'Saanvi Gupta'
  });

  const receivedStroke = await strokePromise;
  if (!receivedStroke || receivedStroke.strokeId !== 'stroke_test_1') {
    throw new Error('Stroke synchronization failed!');
  }

  // Test 2: Modify Object
  const modifyPromise = new Promise(resolve => {
    userB.on('whiteboard:object_modified', (data) => {
      console.log('✓ User B received object modification:', data.objectId, data.changes);
      resolve(data);
    });
  });

  userA.emit('whiteboard:modify_object', {
    sessionId: testSessionId,
    objectId: 'stroke_test_1',
    changes: { left: 150, top: 200, scaleX: 1.5 },
    senderId: 'usr_saanvi'
  });

  await modifyPromise;

  // Test 3: Sticky Note Add
  const stickyPromise = new Promise(resolve => {
    userB.on('whiteboard:stroke_received', (data) => {
      if (data.strokeId === 'sticky_test_1') {
        console.log('✓ User B received sticky note:', data.strokeData.text);
        resolve(data);
      }
    });
  });

  userA.emit('whiteboard:draw_stroke', {
    sessionId: testSessionId,
    strokeData: {
      id: 'sticky_test_1',
      type: 'textbox',
      customType: 'sticky',
      text: '📌 Shared Insight\nCheck edge case: k > n',
      backgroundColor: '#fef08a',
      fill: '#1e293b'
    },
    senderId: 'usr_saanvi',
    senderName: 'Saanvi Gupta'
  });

  await stickyPromise;

  // Test 4: Undo / Redo Synchronization
  const undoRedoPromise = new Promise(resolve => {
    userB.on('whiteboard:state_updated', (data) => {
      console.log('✓ User B received undo/redo state update. Objects count:', data.fullCanvasState.length);
      resolve(data);
    });
  });

  userA.emit('whiteboard:undo_redo', {
    sessionId: testSessionId,
    fullCanvasState: [testStrokeObj],
    senderId: 'usr_saanvi'
  });

  await undoRedoPromise;

  // Test 5: Delete Object
  const deletePromise = new Promise(resolve => {
    userB.on('whiteboard:object_deleted', (data) => {
      console.log('✓ User B received object deletion:', data.objectId);
      resolve(data);
    });
  });

  userA.emit('whiteboard:delete_object', {
    sessionId: testSessionId,
    objectId: 'stroke_test_1',
    senderId: 'usr_saanvi'
  });

  await deletePromise;

  // Test 6: Clear Canvas
  const clearPromise = new Promise(resolve => {
    userB.on('whiteboard:cleared', (data) => {
      console.log('✓ User B received canvas cleared event from:', data.senderName);
      resolve(data);
    });
  });

  userA.emit('whiteboard:clear', {
    sessionId: testSessionId,
    senderId: 'usr_saanvi',
    senderName: 'Saanvi Gupta'
  });

  await clearPromise;

  // Test 7: Get State / Reconnection Recovery
  const getStateRes = await new Promise(resolve => {
    userB.emit('whiteboard:get_state', { sessionId: testSessionId }, resolve);
  });
  console.log('✓ User B fetched whiteboard state (empty after clear):', getStateRes.success, 'Count:', getStateRes.count);

  // Test 8: Session Isolation Verification
  if (isolatedReceivedAny) {
    throw new Error('FAILURE: Session isolation violated! User in another session received events.');
  } else {
    console.log('✓ Session isolation verified: User in another session received 0 events.');
  }

  userA.disconnect();
  userB.disconnect();
  isolatedUser.disconnect();
  console.log('--- All Socket Contract & Isolation Tests PASSED Successfully! ---');
}

testWhiteboardSync().catch(err => {
  console.error('Test error:', err);
  process.exit(1);
});

const http = require('http');
const express = require('express');
const WebSocket = require('ws');
const { initYjsServer, getYjsRoomsStatus } = require('./sockets/yjsServer');

const PORT = 5057;
const TEST_ROOM = 'session_collab_99';

async function runPhase3YjsTests() {
  console.log('\n======================================================');
  console.log('🧪 RUNNING PHASE 3 TESTS: Multi-Cursor Monaco Yjs Server');
  console.log('======================================================\n');

  const app = express();
  const server = http.createServer(app);
  const wss = initYjsServer(server);

  await new Promise((resolve) => server.listen(PORT, resolve));
  console.log(`✓ Test Yjs CRDT Server listening on ws://localhost:${PORT}/yjs`);

  // Connect Client A & Client B to TEST_ROOM
  const clientA = new WebSocket(`ws://localhost:${PORT}/yjs/${TEST_ROOM}`);
  const clientB = new WebSocket(`ws://localhost:${PORT}/yjs/${TEST_ROOM}`);

  await Promise.all([
    new Promise((resolve) => clientA.on('open', resolve)),
    new Promise((resolve) => clientB.on('open', resolve))
  ]);
  console.log(`✓ Client A & Client B connected to room "${TEST_ROOM}"`);

  try {
    // -------------------------------------------------------------
    // TEST 1: Real-Time Concurrent Code Delta Relay
    // -------------------------------------------------------------
    console.log('\n--- [Test 1] Real-Time Binary Code Edit Sync ---');
    const editPayload = Buffer.from('CRDT_EDIT:public class Solution { int twoSum() {} }');

    const clientBReceivedPromise = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Timeout waiting for CRDT edit on Client B')), 3000);
      clientB.once('message', (data) => {
        clearTimeout(timeout);
        resolve(data);
      });
    });

    clientA.send(editPayload);

    const receivedData = await clientBReceivedPromise;
    console.log('✓ Client B received binary CRDT edit from Client A:', receivedData.toString());
    if (receivedData.toString() !== editPayload.toString()) {
      throw new Error('CRDT payload corruption during transmission');
    }

    // -------------------------------------------------------------
    // TEST 2: Remote Cursor Awareness Broadcast (User name, color, cursor position)
    // -------------------------------------------------------------
    console.log('\n--- [Test 2] Remote Cursor Awareness Broadcast ---');
    const awarenessPayload = Buffer.from(JSON.stringify({
      user: { name: 'Alex Jagdhari', color: '#6366f1' },
      cursor: { lineNumber: 14, column: 8 }
    }));

    const awarenessPromise = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Timeout waiting for awareness on Client B')), 3000);
      clientB.once('message', (data) => {
        clearTimeout(timeout);
        resolve(data);
      });
    });

    clientA.send(awarenessPayload);
    const receivedAwareness = await awarenessPromise;
    const parsedAwareness = JSON.parse(receivedAwareness.toString());
    console.log('✓ Client B received peer cursor position:', parsedAwareness.cursor, 'from user:', parsedAwareness.user.name);

    // -------------------------------------------------------------
    // TEST 3: Late Joiner Catch-up Sync
    // -------------------------------------------------------------
    console.log('\n--- [Test 3] Late Joiner Catch-up Sync ---');
    // Connect Client C after edits have already been made
    const clientC = new WebSocket(`ws://localhost:${PORT}/yjs/${TEST_ROOM}`);
    
    const clientCReceivedPromise = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Timeout waiting for catch-up updates on Client C')), 3000);
      clientC.once('message', (data) => {
        clearTimeout(timeout);
        resolve(data);
      });
    });

    await new Promise((resolve) => clientC.on('open', resolve));
    const catchupData = await clientCReceivedPromise;
    console.log('✓ Client C (Late Joiner) immediately caught up with cached session update:', catchupData.toString().substring(0, 45) + '...');
    clientC.close();

    // -------------------------------------------------------------
    // TEST 4: Room Isolation (Ensure different sessions do not cross-talk)
    // -------------------------------------------------------------
    console.log('\n--- [Test 4] Room Isolation Guard ---');
    const clientD = new WebSocket(`ws://localhost:${PORT}/yjs/session_isolated_different`);
    await new Promise((resolve) => clientD.on('open', resolve));

    let clientDLeaked = false;
    clientD.on('message', () => { clientDLeaked = true; });

    // Send update in original TEST_ROOM
    clientA.send(Buffer.from('INTERNAL_UPDATE_FOR_ROOM_99_ONLY'));
    await new Promise((r) => setTimeout(r, 400));

    if (clientDLeaked) {
      throw new Error('Data leak detected across isolated session rooms!');
    }
    console.log('✓ Room isolation verified: Client in different session received 0 leaked messages.');
    clientD.close();

    // -------------------------------------------------------------
    // TEST 5: Active Room Telemetry
    // -------------------------------------------------------------
    console.log('\n--- [Test 5] Active Room Status Telemetry ---');
    const status = getYjsRoomsStatus();
    console.log('✓ Active Yjs Room Status:', status);
    if (!status.some((s) => s.roomName === TEST_ROOM)) {
      throw new Error('Room was not tracked in Yjs telemetry registry');
    }

    console.log('\n======================================================');
    console.log('🎉 ALL PHASE 3 YJS MULTI-CURSOR TESTS PASSED (100%)!');
    console.log('======================================================\n');

  } catch (err) {
    console.error('❌ PHASE 3 TEST ERROR:', err.message);
    process.exitCode = 1;
  } finally {
    clientA.close();
    clientB.close();
    server.close();
  }
}

runPhase3YjsTests();

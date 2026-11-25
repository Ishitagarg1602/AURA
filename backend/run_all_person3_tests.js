/**
 * Unified Test Runner for Person 3 Deliverables
 * Runs Phase 1 through Phase 5 verification tests sequentially.
 */
const { execSync } = require('child_process');

const testSuites = [
  { name: 'Phase 1: Real-Time Sockets (Whiteboard & Highlighter)', script: 'backend/test_phase1_sockets.js' },
  { name: 'Phase 2: WebRTC Screen Sharing & Audio Calling', script: 'backend/test_phase2_webrtc.js' },
  { name: 'Phase 3: Multi-Cursor Monaco CRDT (Yjs Server)', script: 'backend/test_phase3_yjs.js' },
  { name: 'Phase 4: Friend Chat, Voice Notes & Session Invites', script: 'backend/test_phase4_social.js' },
  { name: 'Phase 5: Application APIs (Leaderboard & Admin)', script: 'backend/test_phase5_api.js' },
];

console.log('================================================================');
console.log('🚀 AURA PERSON 3: FULL BACKEND TEST SUITE VERIFICATION');
console.log('================================================================\n');

let allPassed = true;

for (let i = 0; i < testSuites.length; i++) {
  const suite = testSuites[i];
  console.log(`\n▶️ Running [${i + 1}/${testSuites.length}] ${suite.name}...`);
  try {
    const output = execSync(`node ${suite.script}`, { encoding: 'utf8' });
    console.log(output);
  } catch (err) {
    console.error(`❌ Suite Failed: ${suite.name}`);
    console.error(err.stdout || err.message);
    allPassed = false;
    break;
  }
}

if (allPassed) {
  console.log('\n================================================================');
  console.log('🎉 ALL 5 PHASES OF PERSON 3 BACKEND ARE 100% OPERATIONAL & VERIFIED!');
  console.log('================================================================\n');
} else {
  console.log('\n❌ Verification encountered failures.');
  process.exitCode = 1;
}

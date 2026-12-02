const assert = require('assert');
const fs = require('fs');
const path = require('path');
const http = require('http');

const { app } = require('./server');
const { initLiveVoiceServer } = require('./sockets/liveVoiceCallServer');
const WebSocket = require('ws');
const { preprocessCompilerError } = require('./services/contextPreprocessor');
const { enforceSocraticOutput, detectSolutionRequest } = require('./services/socraticGuardrails');
const redisClient = require('./cache/redisClient');
const { createRateLimiter } = require('./middleware/rateLimiter');
const {
  userRepository,
  problemRepository,
  submissionRepository,
  highlightRepository
} = require('./db/repositories/dbRepositories');

const PORT = 5062;
const BASE_URL = `http://localhost:${PORT}`;

async function jsonReq(endpoint, method = 'GET', body = null) {
  const res = await fetch(`${BASE_URL}${endpoint}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json();
  return { status: res.status, headers: res.headers, data };
}

async function runTests() {
  const server = http.createServer(app);
  initLiveVoiceServer(server);
  await new Promise((resolve) => server.listen(PORT, resolve));
  console.log(`\n🚀 Person 2 Full Test Server listening on ${BASE_URL}\n`);

  let passed = 0;
  const check = (name, fn) => async () => {
    await fn();
    passed++;
    console.log(`  ✅ ${name}`);
  };

  try {
    // 1. PostgreSQL 16 Schema (11 Tables) & Repositories
    await check('1. PostgreSQL 16 Schema contains all 11 tables & indexes', async () => {
      const sql = fs.readFileSync(path.join(__dirname, 'db', 'migrations', '001_initial_schema.sql'), 'utf8');
      const tables = [
        'users', 'problems', 'test_cases', 'submissions', 'highlights',
        'collaboration_sessions', 'friendships', 'chat_messages',
        'voice_messages', 'ai_hint_sessions', 'ai_code_alerts'
      ];
      for (const t of tables) {
        assert(sql.includes(`CREATE TABLE IF NOT EXISTS ${t}`), `Missing table ${t}`);
      }
      assert(sql.includes('CREATE INDEX IF NOT EXISTS'), 'Missing indexes');

      const prob = await problemRepository.getProblemBySlug('two-sum');
      assert(prob && prob.title === 'Two Sum', 'ProblemRepository failed to load two-sum');

      const hl = await highlightRepository.saveHighlight({
        sessionId: 'sess_p2_test',
        userId: 'usr_saanvi',
        problemSlug: 'two-sum',
        lineStart: 3,
        lineEnd: 3,
        selectedText: 'target - nums[i]',
        note: 'HashMap lookup'
      });
      assert(hl.highlightId.startsWith('hl_'), 'HighlightRepository save failed');
      const hlList = await highlightRepository.getHighlightsBySession('sess_p2_test');
      assert(hlList.length >= 1, 'HighlightRepository load failed');
    })();

    // 2. Redis Caching & Rate Limiting
    await check('2. Redis Cache & Rate Limiter (with 429 enforcement)', async () => {
      await redisClient.setJSON('p2:test:key', { ok: true }, 30);
      const val = await redisClient.getJSON('p2:test:key');
      assert.deepStrictEqual(val, { ok: true });

      const limiter = createRateLimiter({ windowSec: 30, maxRequests: 2, keyPrefix: 'rl:test' });
      let statusSent = 200;
      const mkRes = () => ({
        headers: {},
        setHeader(k, v) { this.headers[k] = v; },
        status(s) { statusSent = s; return this; },
        json(obj) { return obj; }
      });

      const req = { ip: '10.0.0.99', headers: {} };
      let nextCalls = 0;
      await limiter(req, mkRes(), () => { nextCalls++; });
      await limiter(req, mkRes(), () => { nextCalls++; });
      await limiter(req, mkRes(), () => { nextCalls++; });
      assert.strictEqual(nextCalls, 2);
      assert.strictEqual(statusSent, 429);
    })();

    // 3. Context Preprocessor & Socratic Guardrails
    await check('3. Context Preprocessor maps Java & C++ compiler lines + Guardrails block code dumps', async () => {
      const javaErr = preprocessCompilerError(
        'D:\\GitHub\\AURA\\backend\\temp\\java_exec_123\\Main.java:14: error: \';\' expected',
        'JAVA'
      );
      assert.strictEqual(javaErr.mappedErrors[0].editorLine, 10);
      assert(!javaErr.cleanedError.includes('java_exec_123'), 'Temp path should be stripped');

      const cppErr = preprocessCompilerError('main.cpp:21:5: error: expected \';\'', 'CPP');
      assert.strictEqual(cppErr.mappedErrors[0].editorLine, 16);

      assert.strictEqual(detectSolutionRequest('Just give me the full code solution'), true);
      const bigDump = '```java\n' + Array(15).fill('int x = 1;').join('\n') + '\n```';
      const guarded = enforceSocraticOutput(bigDump, { problemTitle: 'Two Sum' });
      assert.strictEqual(guarded.guardrailTriggered, true);
      assert(guarded.text.includes('Socratic Guardrail'));
    })();

    // 4. SSE Streaming Endpoint (/api/aura/talk-ai/stream)
    await check('4. SSE Streaming Endpoint (/api/aura/talk-ai/stream)', async () => {
      const res = await fetch(`${BASE_URL}/api/aura/talk-ai/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          problemSlug: 'two-sum',
          language: 'JAVA',
          code: 'class Solution {\n  public int[] twoSum(int[] nums, int target) {\n    return new int[]{};\n  }\n}',
          errorMessage: 'Main.java:8: error: incompatible types',
          userQuery: 'Can you give me a hint on time complexity?'
        })
      });
      assert.strictEqual(res.status, 200);
      assert(res.headers.get('content-type').includes('text/event-stream'));
      const sseText = await res.text();
      assert(sseText.includes('event: meta'), 'Missing SSE meta event');
      assert(sseText.includes('event: token'), 'Missing SSE token event');
      assert(sseText.includes('event: done'), 'Missing SSE done event');
    })();

    // 5. Progressive 5-Tier Hint Ladder
    await check('5. Progressive 5-Tier Hint Ladder (sequential state machine + penalties)', async () => {
      const userId = 'usr_hint_test';
      await jsonReq('/api/aura/hints/reset', 'POST', { userId, problemSlug: 'two-sum' });

      const t1 = await jsonReq('/api/aura/hints/unlock', 'POST', { userId, problemSlug: 'two-sum', requestedTier: 1 });
      assert.strictEqual(t1.status, 200);
      assert.strictEqual(t1.data.tier, 1);
      assert.strictEqual(t1.data.totalPenaltyPoints, 5);

      // Skipping from Tier 1 to Tier 4 must fail with 409
      const skip = await jsonReq('/api/aura/hints/unlock', 'POST', { userId, problemSlug: 'two-sum', requestedTier: 4 });
      assert.strictEqual(skip.status, 409);
      assert.strictEqual(skip.data.sequentialViolation, true);

      const t2 = await jsonReq('/api/aura/hints/unlock', 'POST', { userId, problemSlug: 'two-sum', requestedTier: 2 });
      assert.strictEqual(t2.data.tier, 2);
      assert.strictEqual(t2.data.totalPenaltyPoints, 15);
    })();

    // 6. IIA AST Engine (Tree-sitter Java & C++)
    await check('6. IIA AST Engine (Tree-sitter Java/C++ loop depth, pointers & plan mismatch)', async () => {
      const javaNested = `
        class Solution {
          public int[] twoSum(int[] nums, int target) {
            for (int i = 0; i < nums.length; i++) {
              for (int j = i + 1; j < nums.length; j++) {
                if (nums[i] + nums[j] == target) return new int[]{i, j};
              }
            }
            return new int[]{};
          }
        }
      `;
      const resJava = await jsonReq('/api/aura/iia/analyze', 'POST', {
        language: 'JAVA',
        code: javaNested,
        statedPlan: 'Use a single pass O(n) HashMap'
      });
      assert.strictEqual(resJava.status, 200);
      assert.strictEqual(resJava.data.astParser, 'web-tree-sitter');
      assert.strictEqual(resJava.data.astMetrics.maxLoopDepth, 2);
      assert.strictEqual(resJava.data.aligned, false);
      assert(resJava.data.alignmentScore < 100);

      const cppPointer = `
        struct Node { int val; Node* next; };
        int traverse(Node* head) {
          if (!head) return 0;
          return 1 + traverse(head->next);
        }
      `;
      const resCpp = await jsonReq('/api/aura/iia/analyze', 'POST', {
        language: 'CPP',
        code: cppPointer,
        statedPlan: 'Use recursion with linked list pointers'
      });
      assert.strictEqual(resCpp.status, 200);
      assert(resCpp.data.astMetrics.pointerOrRefOps > 0, 'Should detect C++ pointer ops');
      assert.strictEqual(resCpp.data.astMetrics.recursionDetected, true);
      assert.strictEqual(resCpp.data.aligned, true);
    })();

    // 7. Proactive Socratic Code Alerts
    await check('7. Proactive Socratic Code Alerts (immediate + debounced snapshot)', async () => {
      const res = await jsonReq('/api/aura/alerts/snapshot', 'POST', {
        userId: 'usr_saanvi',
        problemSlug: 'two-sum',
        language: 'JAVA',
        code: 'class Solution { void f() { while(true) { int x = 1; } } }',
        debounced: false
      });
      assert.strictEqual(res.status, 200);
      assert(res.data.alerts.some(a => a.alertType === 'INFINITE_LOOP_RISK'));
    })();

    // 8. AI Graphical Learning Engine
    await check('8. AI Graphical Learning Engine (deterministic nodes, edges, steps)', async () => {
      const bs = await jsonReq('/api/aura/visualizer', 'POST', {
        query: 'binary search',
        inputData: [1, 3, 5, 7, 9, 11],
        target: 7
      });
      assert.strictEqual(bs.status, 200);
      assert(Array.isArray(bs.data.nodes) && bs.data.nodes.length === 6);
      assert(Array.isArray(bs.data.edges));
      assert(Array.isArray(bs.data.steps) && bs.data.steps.length >= 1);
      assert(bs.data.steps.some(s => s.found === true));

      const bfs = await jsonReq('/api/aura/visualizer', 'POST', { query: 'bfs traversal' });
      assert.strictEqual(bfs.data.type, 'graph');
      assert(bfs.data.steps.length === 6);
    })();

    // 9. Voice Dialogue Backend (TTS + Dialogue + STT validation)
    await check('9. Voice Dialogue Backend (TTS & End-to-End Voice Dialogue)', async () => {
      const tts = await jsonReq('/api/voice/tts', 'POST', {
        text: 'What invariant should hold inside your loop?'
      });
      assert.strictEqual(tts.status, 200);
      assert(tts.data.audioBase64 && tts.data.audioBase64.length > 20);

      const dialogue = await jsonReq('/api/voice/dialogue', 'POST', {
        problemSlug: 'two-sum',
        language: 'JAVA',
        textQuery: 'How do I optimize time complexity?',
        mode: 'partner',
        userName: 'Saanvi',
        screenImageBase64: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
      });
      assert.strictEqual(dialogue.status, 200);
      assert(dialogue.data.replyText && dialogue.data.audioBase64);
      assert(dialogue.data.intervention && dialogue.data.intervention.decision);

      const obs = await jsonReq('/api/aura/observe', 'POST', {
        userId: 'usr_saanvi',
        problemSlug: 'two-sum',
        language: 'JAVA',
        code: 'class Solution { public int[] twoSum(int[] nums, int t) { for(int i=0;i<nums.length;i++) for(int j=i+1;j<nums.length;j++) {} return new int[]{}; } }',
        statedPlan: 'Use O(n) HashMap',
        mode: 'partner',
        stuckness: 0.9
      });
      assert.strictEqual(obs.status, 200);
      assert(obs.data.intervention && obs.data.intervention.decision !== 'SILENT');

      const sg = await jsonReq('/api/aura/skill-graph/usr_saanvi');
      assert.strictEqual(sg.status, 200);
      assert(sg.data.topics && Array.isArray(sg.data.recommendedTopics));

      // Test /aura-live full-duplex WebSocket voice call + barge-in
      await new Promise((resolve, reject) => {
        const ws = new WebSocket(`ws://localhost:${PORT}/aura-live`);
        let gotSentence = false;
        let gotDone = false;
        const timer = setTimeout(() => {
          ws.close();
          reject(new Error('WebSocket /aura-live timeout'));
        }, 15000);

        ws.on('message', (buf) => {
          const m = JSON.parse(buf.toString());
          if (m.type === 'ready') {
            ws.send(JSON.stringify({
              type: 'turn',
              text: 'Hi AURA, give me one short tip on Two Sum.',
              problemSlug: 'two-sum',
              language: 'JAVA',
              userName: 'Saanvi'
            }));
          } else if (m.type === 'ai_sentence') {
            gotSentence = true;
            assert(m.audioBase64 && m.audioBase64.length > 20);
          } else if (m.type === 'ai_turn_done') {
            gotDone = true;
            ws.send(JSON.stringify({ type: 'barge_in' }));
          } else if (m.type === 'barge_in_ack') {
            clearTimeout(timer);
            assert(gotSentence && gotDone, 'Expected ai_sentence and ai_turn_done');
            ws.close();
            resolve();
          }
        });
        ws.on('error', reject);
      });
    })();

    // 10. Execution Sandbox, Independence Score I(S) & Health
    await check('10. Execution Sandbox, Independence Score I(S) & /api/health', async () => {
      const health = await jsonReq('/api/health');
      assert.strictEqual(health.status, 200);
      assert.strictEqual(health.data.status, 'ok');
      assert(health.data.postgres && health.data.redis);

      const scoreRes = await jsonReq('/api/aura/independence-score', 'POST', {
        verdict: 'ACCEPTED',
        testsPassed: 10,
        totalTests: 10,
        hintPenaltyPoints: 15,
        hintTierUsed: 2,
        aiTurnsUsed: 2
      });
      assert.strictEqual(scoreRes.status, 200);
      assert.strictEqual(scoreRes.data.independenceScore, 80);
      assert.strictEqual(scoreRes.data.grade, 'Guided Explorer');

      const submitRes = await jsonReq('/api/submit', 'POST', {
        userId: 'usr_hint_test',
        problemSlug: 'two-sum',
        language: 'JAVA',
        code: 'class Solution { public int[] twoSum(int[] nums, int target) { return new int[]{0,1}; } }'
      });
      assert.strictEqual(submitRes.status, 200);
      assert(submitRes.data.submissionId);
      assert(typeof submitRes.data.independenceScore === 'number');
      assert.strictEqual(submitRes.data.hintTierUsed, 2);
    })();

    console.log(`\n🎉 ALL ${passed}/10 PERSON 2 BACKEND TESTS PASSED SUCCESSFULLY!\n`);
  } catch (err) {
    console.error('\n❌ TEST FAILED:', err);
    process.exitCode = 1;
  } finally {
    await redisClient.close();
    server.close();
  }
}

runTests();

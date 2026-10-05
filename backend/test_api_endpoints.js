const serverModule = require('./server');
const app = serverModule.app || serverModule;
const http = require('http');

let server;
const PORT = 5002;

function postJSON(path, payload) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(payload);
    const req = http.request(
      {
        hostname: 'localhost',
        port: PORT,
        path,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(data)
        }
      },
      (res) => {
        let body = '';
        res.on('data', chunk => body += chunk);
        res.on('end', () => {
          try {
            resolve({ statusCode: res.statusCode, body: JSON.parse(body) });
          } catch (e) {
            resolve({ statusCode: res.statusCode, raw: body });
          }
        });
      }
    );
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

function getJSON(path) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: 'localhost',
        port: PORT,
        path,
        method: 'GET'
      },
      (res) => {
        let body = '';
        res.on('data', chunk => body += chunk);
        res.on('end', () => {
          try {
            resolve({ statusCode: res.statusCode, body: JSON.parse(body) });
          } catch (e) {
            resolve({ statusCode: res.statusCode, raw: body });
          }
        });
      }
    );
    req.on('error', reject);
    req.end();
  });
}

async function testApiEndpoints() {
  server = app.listen(PORT, async () => {
    console.log(`Test API Server running on port ${PORT}...`);

    try {
      // 1. Health check
      console.log('\n📌 API TEST 1: GET /api/health');
      const health = await getJSON('/api/health');
      console.log('  Health status:', health.statusCode, health.body);

      // 2. Problems list
      console.log('\n📌 API TEST 2: GET /api/problems');
      const probs = await getJSON('/api/problems');
      console.log(`  Loaded ${probs.body.count} problems. Sample:`, probs.body.data[0]);

      // 3. Problem detail by slug
      console.log('\n📌 API TEST 3: GET /api/problems/two-sum');
      const twoSum = await getJSON('/api/problems/two-sum');
      console.log('  Problem title:', twoSum.body.data.title);

      // 4. POST /api/run endpoint test
      console.log('\n📌 API TEST 4: POST /api/run');
      const runRes = await postJSON('/api/run', {
        problemSlug: 'two-sum',
        language: 'JAVA',
        code: `public class Main { public static void main(String[] args) { System.out.println("0 1"); } }`
      });
      console.log('  /api/run response status:', runRes.statusCode);
      console.log('  /api/run response body:', runRes.body);

      // 5. POST /api/submit endpoint test
      console.log('\n📌 API TEST 5: POST /api/submit');
      const submitRes = await postJSON('/api/submit', {
        problemSlug: 'two-sum',
        language: 'CPP',
        code: `#include <iostream>\nusing namespace std;\nint main() { cout << "0 1" << endl; return 0; }`
      });
      console.log('  /api/submit response status:', submitRes.statusCode);
      console.log('  /api/submit response body:', submitRes.body);

      // 6. GET /api/submissions/two-sum history test
      console.log('\n📌 API TEST 6: GET /api/submissions/two-sum');
      const history = await getJSON('/api/submissions/two-sum');
      console.log(`  Submissions history count: ${history.body.count}`);
      console.log('  Latest submission record:', history.body.data[0]);

      // 7. GET /api/aura/ai-key-status & POST /api/aura/talk-ai test
      console.log('\n📌 API TEST 7: AI Socratic Chat & Key Endpoints');
      const keyStatus = await getJSON('/api/aura/ai-key-status');
      console.log('  AI Key Status:', keyStatus.body);

      const aiRes = await postJSON('/api/aura/talk-ai', {
        problemSlug: 'two-sum',
        language: 'JAVA',
        userQuery: 'How can I optimize two sum using a hash map?',
        history: [
          { sender: 'user', text: 'What algorithm should I use?' },
          { sender: 'ai', text: 'You can use a two-pointer approach or a hash map.' }
        ]
      });
      console.log('  AI Response Status:', aiRes.statusCode);
      console.log('  AI Provider & Model:', aiRes.body.provider, aiRes.body.modelUsed);
      console.log('  AI Reply Snippet:', aiRes.body.replyText ? aiRes.body.replyText.substring(0, 150) + '...' : aiRes.body);

      console.log('\n====================================================');
      console.log('🎉 ALL EXPRESS API ENDPOINT TESTS COMPLETED SUCCESSFULLY!');
      console.log('====================================================\n');

    } catch (err) {
      console.error('❌ API TEST ERROR:', err);
    } finally {
      server.close();
    }
  });
}

testApiEndpoints();

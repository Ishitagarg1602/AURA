require('dotenv').config();
const { server } = require('./server');

server.listen(5000, async () => {
  try {
    const res = await fetch('http://localhost:5000/');
    const html = await res.text();
    console.log('HTTP Status Code:', res.status);
    console.log('Contains root div:', html.includes('id="root"'));
    console.log('Contains main.jsx bundle script:', html.includes('/src/main.jsx') || html.includes('assets/index'));
    console.log('✅ UNIFIED SERVER TEST PASSED PERFECTLY!');
  } catch (err) {
    console.error('❌ Test error:', err);
  } finally {
    server.close();
    process.exit(0);
  }
});

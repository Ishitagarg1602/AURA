try {
  const { app } = require('../backend/server');
  module.exports = app;
} catch (err) {
  console.error('[Vercel API Init Error]', err);
  module.exports = (req, res) => {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({
      success: false,
      vercelInitError: err.message,
      stack: err.stack
    }));
  };
}

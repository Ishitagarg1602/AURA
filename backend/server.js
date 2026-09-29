const express = require('express');
const cors = require('cors');

const problemRoutes = require('./routes/problemRoutes');
const executionRoutes = require('./routes/executionRoutes');

const app = express();
const PORT = process.env.PORT || 5000;

// Enable CORS and JSON body parsing
app.use(cors());
app.use(express.json({ limit: '2mb' }));

// Mount API routes
app.use('/api', problemRoutes);
app.use('/api', executionRoutes);

// Health check and root route
app.get('/', (req, res) => {
  res.send('🚀 AURA Backend Compiler & Sandbox Execution Server is running!');
});

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'AURA Execution Backend',
    timestamp: new Date().toISOString()
  });
});

// Global 404 handler
app.use((req, res) => {
  res.status(404).json({ success: false, error: 'Endpoint not found.' });
});

// Global Error Handler
app.use((err, req, res, next) => {
  console.error('[Server Error]', err);
  res.status(500).json({ success: false, error: err.message || 'Internal Server Error' });
});

// Start Express server
if (require.main === module) {
  app.listen(PORT, () => {
    console.log('\n====================================================');
    console.log(`🚀 AURA Execution Backend running on port ${PORT}`);
    console.log(`🔗 Problem API: http://localhost:${PORT}/api/problems`);
    console.log(`🔗 Run API:     http://localhost:${PORT}/api/run`);
    console.log(`🔗 Submit API:  http://localhost:${PORT}/api/submit`);
    console.log('====================================================\n');
  });
}

module.exports = app;

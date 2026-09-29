const express = require('express');
const cors = require('cors');
const problemRoutes = require('./routes/problemRoutes');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

// Mount Person 3 problem API routes
app.use('/api', problemRoutes);

app.get('/', (req, res) => {
  res.send('🚀 AURA Person 3 Problem Engine API Server is running! Access /api/problems');
});

app.listen(PORT, () => {
  console.log(`\n====================================================`);
  console.log(`🚀 AURA Problem Engine API Server running on port ${PORT}`);
  console.log(`🔗 API Base URL: http://localhost:${PORT}/api/problems`);
  console.log(`====================================================\n`);
});

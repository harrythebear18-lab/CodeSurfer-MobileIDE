const express = require('express');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = 3000;

// Serve static files
app.use(express.static('.'));

// Serve the main app
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// Mock API endpoints for testing
app.get('/api/user', (req, res) => {
  res.json({ user: 'test@example.com', isAuthenticated: true });
});

app.post('/api/login', (req, res) => {
  res.json({ success: true, user: 'test@example.com' });
});

// Start server
app.listen(PORT, () => {
  console.log(`🚀 CodeSurfer MobileIDE Test Server running on http://localhost:${PORT}`);
  console.log('📱 Open your browser to test the app');
});

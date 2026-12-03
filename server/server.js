const express = require('express');
const cors = require('cors');
const multer = require('multer');
require('dotenv').config();

const connectDB = require('./config/db');
const authRoutes = require('./routes/authRoutes');
const documentRoutes = require('./routes/documentRoutes');
const statementRoutes = require('./routes/statementRoutes');
const analyticsRoutes = require('./routes/analyticsRoutes');
const sharedPdfRoutes = require('./routes/sharedPdfRoutes');

const app = express();
app.use(cors());
app.use(express.json({ limit: '15mb' }));

connectDB();

app.get('/', (req, res) => {
  res.json({ status: 'Express API Gateway Running' });
});

app.use('/api/auth', authRoutes);
app.use('/api/documents', statementRoutes);
app.use('/api/documents', documentRoutes);
app.use('/api', documentRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/shared-pdfs', sharedPdfRoutes);

app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ error: `Upload error: ${err.message}`, code: err.code });
  }
  if (err) {
    return res.status(500).json({ error: err.message || 'Internal server error' });
  }
  next();
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Express API Gateway running on http://localhost:${PORT}`);
});
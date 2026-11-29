const express = require('express');
const axios = require('axios');
const router = express.Router();
const upload = require('../middlewares/upload');
const Document = require('../models/Document');
const { uploadAndProcessDocument } = require('../controllers/uploadController');

const AI_ENGINE_URL = process.env.AI_ENGINE_URL || 'http://localhost:8000';

router.post('/upload', upload.single('file'), uploadAndProcessDocument);

router.get('/', async (req, res) => {
  try {
    const docs = await Document.find().sort({ createdAt: -1 }).limit(50);
    return res.json({ documents: docs });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to fetch documents', details: err.message });
  }
});

router.post('/rag-query', async (req, res) => {
  try {
    const { question, documentId, document_context } = req.body;
    if (!question || !question.trim()) {
      return res.status(400).json({ error: 'Question is required' });
    }

    let contextText = document_context || '';
    if (!contextText && documentId) {
      const doc = await Document.findById(documentId);
      if (doc) {
        contextText = JSON.stringify({
          fileName: doc.originalFileName,
          rawText: doc.rawText,
          extractedData: doc.extractedData
        });
      }
    }

    const aiResponse = await axios.post(
      `${AI_ENGINE_URL}/api/rag-query`,
      {
        question: question.trim(),
        document_id: documentId || null,
        document_context: contextText
      },
      { timeout: 20000 }
    );

    return res.json(aiResponse.data);
  } catch (err) {
    return res.status(502).json({
      error: 'RAG query failed',
      details: err.response?.data?.detail || err.message
    });
  }
});

module.exports = router;
const express = require('express');
const axios = require('axios');
const mongoose = require('mongoose');
const router = express.Router();
const upload = require('../middlewares/upload');
const { protect } = require('../middlewares/authMiddleware');
const Document = require('../models/Document');
const { uploadAndProcessDocument } = require('../controllers/uploadController');

const AI_ENGINE_URL = process.env.AI_ENGINE_URL || 'http://localhost:8000';

router.post('/upload', protect, upload.single('file'), uploadAndProcessDocument);

router.get('/', protect, async (req, res) => {
  try {
    const docs = await Document.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .limit(100);
    return res.json({
      user: {
        id: req.user._id,
        name: req.user.name,
        email: req.user.email
      },
      documents: docs
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to fetch your documents', details: err.message });
  }
});

router.post('/rag-query', protect, async (req, res) => {
  try {
    const { question, documentId, document_context } = req.body;
    if (!question || !question.trim()) {
      return res.status(400).json({ error: 'Question is required' });
    }

    let contextText = '';

    if (documentId && mongoose.Types.ObjectId.isValid(documentId)) {
      const ownedDoc = await Document.findOne({ _id: documentId, userId: req.user._id });
      if (!ownedDoc) {
        return res.status(404).json({ error: 'Requested bill not found for your account' });
      }
      contextText = JSON.stringify({
        uploadedBy: ownedDoc.uploadedByName || req.user.name,
        fileName: ownedDoc.originalFileName,
        rawText: ownedDoc.rawText,
        extractedData: ownedDoc.extractedData
      });
    } else {
      const userDocs = await Document.find({ userId: req.user._id })
        .sort({ createdAt: -1 })
        .limit(20);
      contextText = JSON.stringify(
        userDocs.map((d) => ({
          uploadedBy: d.uploadedByName || req.user.name,
          fileName: d.originalFileName,
          extractedData: d.extractedData,
          rawText: d.rawText
        }))
      );
    }

    if (!contextText && document_context) {
      contextText = document_context;
    }

    const aiResponse = await axios.post(
      `${AI_ENGINE_URL}/api/rag-query`,
      {
        question: question.trim(),
        user_id: String(req.user._id),
        user_name: req.user.name,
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

router.delete('/:id', protect, async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid document ID' });
    }

    const deleted = await Document.findOneAndDelete({
      _id: id,
      userId: req.user._id
    });

    if (!deleted) {
      return res.status(404).json({ message: 'Document not found for your account' });
    }

    return res.status(200).json({ message: 'Deleted from MongoDB', id });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to delete document', details: err.message });
  }
});

module.exports = router;
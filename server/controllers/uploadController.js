const axios = require('axios');
const FormData = require('form-data');
const fs = require('fs');
const Document = require('../models/Document');

const AI_ENGINE_URL = process.env.AI_ENGINE_URL || 'http://localhost:8000';

const uploadAndProcessDocument = async (req, res) => {
  const filePath = req.file?.path;
  let docRecord = null;

  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded. Use field name "file".' });
    }

    const isPdf =
      req.file.mimetype === 'application/pdf' ||
      req.file.originalname.toLowerCase().endsWith('.pdf');

    docRecord = await Document.create({
      originalFileName: req.file.originalname,
      fileType: isPdf ? 'PDF' : 'IMAGE',
      status: 'Processing'
    });

    const formData = new FormData();
    formData.append('file', fs.createReadStream(filePath), req.file.originalname);

    const aiResponse = await axios.post(`${AI_ENGINE_URL}/api/extract`, formData, {
      headers: formData.getHeaders(),
      timeout: 30000
    });

    const aiPayload = aiResponse.data || {};
    const extracted = aiPayload.extracted || aiPayload.data || aiPayload;

    docRecord.status = 'Completed';
    docRecord.extractedData = extracted;
    docRecord.layoutMetadata = aiPayload.layout || extracted.boxes || {};
    docRecord.rawText =
      extracted.raw_text ||
      extracted.rawText ||
      JSON.stringify(extracted);
    docRecord.ragEmbedding = Array.isArray(aiPayload.embedding) ? aiPayload.embedding : [];

    await docRecord.save();

    return res.status(200).json({
      documentId: docRecord._id,
      fileName: docRecord.originalFileName,
      status: docRecord.status,
      extracted,
      data: extracted,
      rawText: docRecord.rawText
    });
  } catch (error) {
    if (docRecord) {
      docRecord.status = 'Failed';
      await docRecord.save().catch(() => {});
    }
    console.error('Upload & Extraction Error:', error.message);
    return res.status(502).json({
      error: 'Document processing failed',
      details: error.response?.data?.detail || error.message
    });
  } finally {
    if (filePath && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  }
};

module.exports = {
  uploadAndProcessDocument
};
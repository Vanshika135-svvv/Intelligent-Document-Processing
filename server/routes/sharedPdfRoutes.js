const express = require('express');
const router = express.Router();
const SharedPdf = require('../models/SharedPdf');

router.post('/', async (req, res) => {
  try {
    const { fileName, pdfBase64, createdBy, billCount } = req.body;

    if (!pdfBase64) {
      return res.status(400).json({ error: 'PDF data is required' });
    }

    const base64Clean = pdfBase64.includes(',')
      ? pdfBase64.split(',')[1].trim()
      : pdfBase64.trim();

    const pdfBuffer = Buffer.from(base64Clean, 'base64');

    const saved = await SharedPdf.create({
      fileName: fileName || 'DocuPulse_Filtered_Statement.pdf',
      pdfData: pdfBuffer,
      createdBy: createdBy || 'Merchant User',
      billCount: billCount || 0
    });

    res.status(201).json({
      id: saved._id,
      fileName: saved.fileName
    });
  } catch (err) {
    console.error('Error saving shared PDF:', err);
    res.status(500).json({ error: 'Failed to save PDF to MongoDB' });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const record = await SharedPdf.findById(req.params.id);
    if (!record || !record.pdfData) {
      return res.status(404).send('PDF statement not found');
    }

    const pdfBuffer = Buffer.isBuffer(record.pdfData)
      ? record.pdfData
      : Buffer.from(record.pdfData.buffer || record.pdfData);

    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${record.fileName}"`,
      'Content-Length': pdfBuffer.length
    });

    res.end(pdfBuffer);
  } catch (err) {
    res.status(404).send('Invalid or expired PDF link');
  }
});

module.exports = router;
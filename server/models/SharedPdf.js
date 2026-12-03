const mongoose = require('mongoose');

const sharedPdfSchema = new mongoose.Schema({
  fileName: {
    type: String,
    required: true,
    default: 'DocuPulse_Statement.pdf'
  },
  pdfData: {
    type: Buffer,
    required: true
  },
  contentType: {
    type: String,
    default: 'application/pdf'
  },
  createdBy: {
    type: String,
    default: 'Merchant User'
  },
  billCount: {
    type: Number,
    default: 0
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

module.exports = mongoose.model('SharedPdf', sharedPdfSchema);
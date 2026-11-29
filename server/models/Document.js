const mongoose = require('mongoose');

const documentSchema = new mongoose.Schema(
  {
    uploader: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    originalFileName: { type: String, required: true },
    fileType: { type: String, default: 'IMAGE' },
    uploadDate: { type: Date, default: Date.now },
    status: {
      type: String,
      enum: ['Pending', 'Processing', 'Completed', 'Failed'],
      default: 'Pending'
    },
    extractedData: { type: Object, default: {} },
    layoutMetadata: { type: Object, default: {} },
    rawText: { type: String, default: '' },
    ragEmbedding: { type: [Number], default: [] }
  },
  { timestamps: true }
);

module.exports = mongoose.model('Document', documentSchema);
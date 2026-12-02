const mongoose = require('mongoose');

const documentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    uploadedByName: {
      type: String,
      required: true,
      trim: true
    },
    uploadedByEmail: {
      type: String,
      default: '',
      trim: true,
      lowercase: true
    },
    originalFileName: {
      type: String,
      required: true
    },
    fileType: {
      type: String,
      default: 'IMAGE'
    },
    rawText: {
      type: String,
      default: ''
    },
    extractedData: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    },
    embedding: {
      type: [Number],
      default: []
    },
    status: {
      type: String,
      enum: ['Completed', 'Pending'],
      default: 'Completed'
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model('Document', documentSchema);
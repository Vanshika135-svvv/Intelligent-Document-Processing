const mongoose = require('mongoose');

const periodTotalSchema = new mongoose.Schema(
  {
    label: { type: String, required: true },
    amount: { type: Number, default: 0 },
    billCount: { type: Number, default: 0 }
  },
  { _id: false }
);

const analyticsSnapshotSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true
    },
    merchantName: {
      type: String,
      default: 'Merchant User'
    },
    totalBills: {
      type: Number,
      default: 0
    },
    totalSpend: {
      type: Number,
      default: 0
    },
    avgBillAmount: {
      type: Number,
      default: 0
    },
    topMerchant: {
      type: String,
      default: 'None'
    },
    weeklySummary: {
      type: [periodTotalSchema],
      default: []
    },
    monthlySummary: {
      type: [periodTotalSchema],
      default: []
    },
    yearlySummary: {
      type: [periodTotalSchema],
      default: []
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model('AnalyticsSnapshot', analyticsSnapshotSchema);
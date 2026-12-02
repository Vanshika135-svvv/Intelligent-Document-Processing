const express = require('express');
const router = express.Router();
const { protect } = require('../middlewares/authMiddleware');
const AnalyticsSnapshot = require('../models/AnalyticsSnapshot');

router.get('/', protect, async (req, res) => {
  try {
    const snapshot = await AnalyticsSnapshot.findOne({ userId: req.user._id });
    return res.json({ snapshot: snapshot || null });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load analytics snapshot', details: err.message });
  }
});

router.post('/', protect, async (req, res) => {
  try {
    const {
      totalBills = 0,
      totalSpend = 0,
      avgBillAmount = 0,
      topMerchant = 'None',
      weeklySummary = [],
      monthlySummary = [],
      yearlySummary = []
    } = req.body || {};

    const snapshot = await AnalyticsSnapshot.findOneAndUpdate(
      { userId: req.user._id },
      {
        $set: {
          userId: req.user._id,
          merchantName: req.user.name || 'Merchant User',
          totalBills: Number(totalBills) || 0,
          totalSpend: Number(totalSpend) || 0,
          avgBillAmount: Number(avgBillAmount) || 0,
          topMerchant: String(topMerchant || 'None'),
          weeklySummary: Array.isArray(weeklySummary) ? weeklySummary.slice(-8) : [],
          monthlySummary: Array.isArray(monthlySummary) ? monthlySummary.slice(-12) : [],
          yearlySummary: Array.isArray(yearlySummary) ? yearlySummary.slice(-6) : []
        }
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    return res.status(200).json({ message: 'Analytics saved to MongoDB', snapshot });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to save analytics snapshot', details: err.message });
  }
});

module.exports = router;
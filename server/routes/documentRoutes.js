const express = require('express');
const multer = require('multer');
const mongoose = require('mongoose');
const Document = require('../models/Document');
const authJwt = require('../middlewares/authJwt');
const requireRole = require('../middlewares/requireRole');

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 }
});

// GET /api/documents — Bills for the logged-in user (or all bills if admin)
router.get(
  '/',
  authJwt,
  requireRole('merchant', 'admin'),
  async (req, res) => {
    try {
      const filter = req.user.role === 'admin' ? {} : { userId: req.user.id };

      if (req.query.status && ['Completed', 'Pending'].includes(req.query.status)) {
        filter.status = req.query.status;
      }

      const documents = await Document.find(filter)
        .sort({ createdAt: -1 })
        .limit(200);

      return res.status(200).json({
        count: documents.length,
        user: {
          id: req.user.id,
          name: req.user.name || req.user.email || 'Merchant User',
          role: req.user.role
        },
        documents
      });
    } catch {
      return res.status(500).json({ message: 'Failed to load bills.' });
    }
  }
);

// POST /api/documents/upload — Merchant or Admin
router.post(
  '/upload',
  authJwt,
  requireRole('merchant', 'admin'),
  upload.single('file'),
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ message: 'No bill file uploaded.' });
      }

      const isPdf =
        req.file.mimetype === 'application/pdf' ||
        req.file.originalname.toLowerCase().endsWith('.pdf');
      const requestedStatus = req.body.status === 'Pending' ? 'Pending' : 'Completed';

      const parsedExtracted =
        typeof req.body.extractedData === 'string'
          ? JSON.parse(req.body.extractedData)
          : req.body.extractedData || {};

      const doc = await Document.create({
        userId: req.user.id,
        uploadedByName: req.body.uploadedByName || req.user.name || 'Merchant User',
        uploadedByEmail: req.user.email || '',
        originalFileName: req.file.originalname,
        fileType: isPdf ? 'PDF' : 'IMAGE',
        rawText: req.body.rawText || `Uploaded file: ${req.file.originalname}`,
        extractedData: parsedExtracted,
        status: requestedStatus
      });

      return res.status(201).json({
        documentId: doc._id,
        filename: doc.originalFileName,
        fileType: doc.fileType,
        status: doc.status,
        data: doc.extractedData
      });
    } catch {
      return res.status(500).json({ message: 'Failed to process uploaded bill.' });
    }
  }
);

// PATCH /api/documents/:id/status — Owner (Merchant) or any Admin
router.patch(
  '/:id/status',
  authJwt,
  requireRole('merchant', 'admin'),
  async (req, res) => {
    try {
      const { id } = req.params;
      const nextStatus = req.body.status;

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ message: 'Invalid document ID.' });
      }
      if (!['Completed', 'Pending'].includes(nextStatus)) {
        return res.status(400).json({ message: 'Status must be Completed or Pending.' });
      }

      const doc = await Document.findById(id);
      if (!doc) {
        return res.status(404).json({ message: 'Document not found.' });
      }

      const isOwner = String(doc.userId) === String(req.user.id);
      const isAdmin = req.user.role === 'admin';
      if (!isOwner && !isAdmin) {
        return res.status(403).json({ message: 'You can only update status on your own bills.' });
      }

      doc.status = nextStatus;
      await doc.save();

      return res.status(200).json({
        documentId: doc._id,
        status: doc.status
      });
    } catch {
      return res.status(500).json({ message: 'Failed to update bill status.' });
    }
  }
);

// GET /api/documents/admin/all — Admin only
router.get(
  '/admin/all',
  authJwt,
  requireRole('admin'),
  async (req, res) => {
    try {
      const filter = {};
      if (req.query.status && ['Completed', 'Pending'].includes(req.query.status)) {
        filter.status = req.query.status;
      }

      const documents = await Document.find(filter)
        .populate('userId', 'name email role')
        .sort({ createdAt: -1 })
        .limit(200);

      return res.status(200).json({ count: documents.length, documents });
    } catch {
      return res.status(500).json({ message: 'Failed to load admin documents.' });
    }
  }
);

// GET /api/documents/admin/summary — Admin only
router.get(
  '/admin/summary',
  authJwt,
  requireRole('admin'),
  async (req, res) => {
    try {
      const [totalBills, pendingBills, completedBills] = await Promise.all([
        Document.countDocuments(),
        Document.countDocuments({ status: 'Pending' }),
        Document.countDocuments({ status: 'Completed' })
      ]);

      return res.status(200).json({
        totalBills,
        pendingBills,
        completedBills
      });
    } catch {
      return res.status(500).json({ message: 'Failed to load admin summary.' });
    }
  }
);

module.exports = router;
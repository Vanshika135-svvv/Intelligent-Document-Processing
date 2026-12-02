const express = require('express');
const jwt = require('jsonwebtoken');
const PDFDocument = require('pdfkit');

const router = express.Router();

const JWT_SECRET = process.env.JWT_SECRET || 'your_jwt_secret_key';
const STATEMENT_TOKEN_TTL = process.env.STATEMENT_TOKEN_TTL || '5m';

function requireSessionAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Bearer session token required' });
  }
  const token = authHeader.slice(7).trim();
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    if (decoded?.purpose === 'statement_pdf') {
      return res.status(401).json({ error: 'Use a session token to request a statement token' });
    }
    req.user = decoded;
    return next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired session token' });
  }
}

function authenticateStatementToken(req, res, next) {
  const authHeader = req.headers.authorization || '';
  let token = '';

  if (authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else if (typeof req.query.token === 'string') {
    token = req.query.token.trim();
  }

  if (!token) {
    return res.status(401).json({ error: 'Download token required (?token= or Bearer)' });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    if (decoded?.purpose !== 'statement_pdf') {
      return res.status(401).json({ error: 'Token is not valid for PDF statement download' });
    }
    req.user = decoded;
    req.statementFilters = decoded.filters || {};
    return next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired statement download token' });
  }
}

// POST /api/documents/statement-token
router.post('/statement-token', requireSessionAuth, (req, res) => {
  const body = req.body || {};
  const filters = {
    supplier: String(body.supplier || 'ALL').trim() || 'ALL',
    type: String(body.type || 'ALL').trim().toUpperCase() || 'ALL',
    status: String(body.status || 'ALL').trim() || 'ALL',
    sort: String(body.sort || 'NEWEST').trim().toUpperCase() || 'NEWEST',
    q: String(body.q || '').trim()
  };

  const userId = req.user?.id || req.user?._id || req.user?.userId || 'user';
  const userName = req.user?.name || req.user?.email || 'Merchant User';

  const downloadToken = jwt.sign(
    {
      id: userId,
      name: userName,
      purpose: 'statement_pdf',
      filters
    },
    JWT_SECRET,
    { expiresIn: STATEMENT_TOKEN_TTL }
  );

  return res.json({
    token: downloadToken,
    expiresIn: STATEMENT_TOKEN_TTL,
    filters
  });
});

// Replace this helper with your real DB lookup (e.g. Mongoose Document.find)
async function loadUserDocuments(req) {
  const userId = req.user?.id || req.user?._id || req.user?.userId;

  if (Array.isArray(req.userDocuments)) {
    return userId
      ? req.userDocuments.filter((d) => !d.userId || String(d.userId) === String(userId))
      : req.userDocuments;
  }

  if (req.app && typeof req.app.get === 'function') {
    const store = req.app.get('userDocumentsStore');
    if (Array.isArray(store)) {
      return userId
        ? store.filter((d) => !d.userId || String(d.userId) === String(userId))
        : store;
    }
  }

  return [];
}

function normalizeStatus(status) {
  return String(status || '').trim().toLowerCase() === 'pending'
    ? 'Pending'
    : 'Completed';
}

function extractAmountAndCurrency(rawTotal) {
  if (typeof rawTotal === 'number') {
    return { currency: 'USD', amount: Number.isNaN(rawTotal) ? 0 : rawTotal };
  }
  if (!rawTotal || typeof rawTotal !== 'string') {
    return { currency: 'USD', amount: 0 };
  }
  const trimmed = rawTotal.trim();
  let currency = 'USD';
  if (trimmed.toUpperCase().includes('NZD')) currency = 'NZD';
  else if (trimmed.includes('₹') || trimmed.toUpperCase().includes('INR')) currency = 'INR';
  else if (trimmed.includes('$') || trimmed.toUpperCase().includes('USD')) currency = 'USD';

  const parsed = parseFloat(trimmed.replace(/[^0-9.]/g, ''));
  return {
    currency,
    amount: Number.isNaN(parsed) ? 0 : parsed
  };
}

function applyBillFilters(docs, query = {}) {
  const supplier = String(query.supplier || 'ALL').trim();
  const fileType = String(query.type || 'ALL').trim().toUpperCase();
  const status = String(query.status || 'ALL').trim();
  const sort = String(query.sort || 'NEWEST').trim().toUpperCase();
  const q = String(query.q || '').trim().toLowerCase();

  const filtered = docs.filter((doc) => {
    const extracted = doc?.extractedData || doc?.data || doc?.fields || {};
    const docVendor = String(
      extracted?.company || extracted?.vendor || doc?.vendor || ''
    ).trim();
    const docType = String(doc?.fileType || doc?.type || 'IMAGE').trim().toUpperCase();
    const docStatus = normalizeStatus(doc?.status);
    const docName = String(doc?.originalFileName || doc?.filename || doc?.name || '').toLowerCase();
    const docTotal = String(extracted?.total || doc?.total || '').toLowerCase();
    const docDate = String(extracted?.date || doc?.date || '').toLowerCase();

    if (supplier !== 'ALL' && docVendor !== supplier) return false;
    if (fileType !== 'ALL' && docType !== fileType) return false;
    if (status !== 'ALL' && docStatus.toLowerCase() !== status.toLowerCase()) return false;

    if (!q) return true;
    return (
      docName.includes(q) ||
      docVendor.toLowerCase().includes(q) ||
      docTotal.includes(q) ||
      docDate.includes(q) ||
      docStatus.toLowerCase().includes(q)
    );
  });

  if (sort === 'AMOUNT_HIGH') {
    return [...filtered].sort(
      (a, b) =>
        extractAmountAndCurrency(b?.extractedData?.total || b?.total).amount -
        extractAmountAndCurrency(a?.extractedData?.total || a?.total).amount
    );
  }
  if (sort === 'AMOUNT_LOW') {
    return [...filtered].sort(
      (a, b) =>
        extractAmountAndCurrency(a?.extractedData?.total || a?.total).amount -
        extractAmountAndCurrency(b?.extractedData?.total || b?.total).amount
    );
  }

  return filtered;
}

// GET /api/documents/statement.pdf?token=...
router.get('/statement.pdf', authenticateStatementToken, async (req, res) => {
  try {
    const allDocs = await loadUserDocuments(req);
    const mergedQuery = {
      ...(req.statementFilters || {}),
      ...req.query
    };
    const filteredDocs = applyBillFilters(allDocs, mergedQuery);
    const userName = req.user?.name || 'Merchant User';

    const totals = { USD: 0, NZD: 0, INR: 0 };
    filteredDocs.forEach((d) => {
      const rawTotal = d?.extractedData?.total || d?.total;
      const { currency, amount } = extractAmountAndCurrency(rawTotal);
      totals[currency] = (totals[currency] || 0) + amount;
    });

    const summaryParts = [];
    if (totals.USD > 0) summaryParts.push(`USD: $${totals.USD.toFixed(2)}`);
    if (totals.NZD > 0) summaryParts.push(`NZD: NZD$${totals.NZD.toFixed(2)}`);
    if (totals.INR > 0) summaryParts.push(`INR: Rs. ${totals.INR.toFixed(2)}`);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="DocuPulse_Filtered_Bill_Statement.pdf"'
    );

    const pdf = new PDFDocument({ margin: 40, size: 'A4' });
    pdf.pipe(res);

    pdf.rect(0, 0, pdf.page.width, 96).fill('#1e1b4b');
    pdf
      .fillColor('#a5b4fc')
      .font('Helvetica-Bold')
      .fontSize(9)
      .text('DOCUPULSE AI  •  FILTERED MERCHANT BILL STATEMENT', 40, 26);

    pdf
      .fillColor('#ffffff')
      .fontSize(18)
      .text('Bill & Expense Summary', 40, 44);

    pdf
      .fillColor('#cbd5e1')
      .font('Helvetica')
      .fontSize(9.5)
      .text(
        `Merchant: ${userName}   |   Filtered Bills: ${filteredDocs.length}   |   Totals: ${
          summaryParts.join(' | ') || 'None'
        }`,
        40,
        70
      );

    if (filteredDocs.length === 0) {
      pdf
        .fillColor('#475569')
        .font('Helvetica')
        .fontSize(11)
        .text('No bills match the requested filters.', 40, 120);
    } else {
      let y = 120;
      filteredDocs.forEach((doc, idx) => {
        if (y > pdf.page.height - 60) {
          pdf.addPage();
          y = 40;
        }
        const extracted = doc?.extractedData || doc?.data || doc?.fields || {};
        const name = doc?.originalFileName || doc?.filename || doc?.name || `Bill_${idx + 1}`;
        const vendor = extracted?.company || extracted?.vendor || doc?.vendor || '—';
        const status = normalizeStatus(doc?.status);
        const date = extracted?.date || doc?.date || '—';
        const total = String(extracted?.total || doc?.total || '—').replace('₹', 'Rs. ');

        pdf
          .fillColor('#0f172a')
          .font('Helvetica-Bold')
          .fontSize(10)
          .text(`#${idx + 1}  ${name}  —  ${total}`, 40, y);

        pdf
          .fillColor('#475569')
          .font('Helvetica')
          .fontSize(9)
          .text(`Supplier: ${vendor}   |   Status: ${status}   |   Date: ${date}`, 40, y + 14);

        y += 36;
      });
    }

    pdf.end();
  } catch (err) {
    console.error('Failed to generate filtered PDF:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Unable to generate PDF statement' });
    }
  }
});

module.exports = router;
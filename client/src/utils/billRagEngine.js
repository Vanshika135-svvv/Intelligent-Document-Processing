import { SAMPLE_BILLS } from '../data/sampleBills';

const POLITE_MISSING_INFO_TEMPLATES = [
  (scope) =>
    `I don't have that detail in ${scope}. Try asking about the supplier, bill or due date, invoice/receipt number, line items, taxes, discounts, or total amount.`,
  (scope) =>
    `That specific information isn't included in ${scope}. If you'd like, I can help check item quantities and prices, payment terms, status, or totals instead.`,
  (scope) =>
    `I couldn't find anything about that in ${scope}. Feel free to ask about the merchant or bill-to party, dates, subtotal, tax/GST, or grand total.`,
  (scope) =>
    `There isn't enough information in ${scope} to answer that accurately. Ask me about any listed product, rate, invoice ID, or payment/balance details and I'll gladly check.`,
  (scope) =>
    `I don't see that noted in ${scope}. You can ask me in any way about totals, line items, taxes, discounts, suppliers, or dates found on these bills.`
];

let fallbackCounter = 0;

export function getPoliteMissingInfoReply(scopeLabel = 'this bill') {
  const fn =
    POLITE_MISSING_INFO_TEMPLATES[
      fallbackCounter % POLITE_MISSING_INFO_TEMPLATES.length
    ];
  fallbackCounter += 1;
  return fn(scopeLabel);
}

export function parseBillAmount(raw) {
  if (typeof raw === 'number') return Number.isNaN(raw) ? 0 : raw;
  if (!raw) return 0;
  const cleaned = String(raw).replace(/[^0-9.]/g, '');
  const num = parseFloat(cleaned);
  return Number.isNaN(num) ? 0 : num;
}

function normalizeStatus(st) {
  return String(st || '').trim().toLowerCase() === 'pending'
    ? 'Pending'
    : 'Completed';
}

function getDocumentBlob(doc) {
  if (!doc) return '';
  const data = doc.data || doc;
  const itemsText = Array.isArray(data.items)
    ? data.items
        .map((it) =>
          typeof it === 'string'
            ? it
            : `${it.description || ''} ${it.qty || ''} ${it.price || it.unitPrice || ''} ${it.total || it.amount || ''}`
        )
        .join(' ')
    : '';

  return [
    doc.filename || doc.name || '',
    data.company || data.vendor || '',
    data.billTo || '',
    data.address || '',
    data.invoice_number || data.invoiceNumber || '',
    data.date || data.invoiceDate || '',
    data.dueDate || '',
    data.poNumber || '',
    data.paymentTerms || '',
    data.payment_method || data.paymentMethod || '',
    data.subtotal || '',
    data.tax || '',
    data.discount || '',
    data.total || '',
    doc.status || data.status || '',
    data.raw_text || data.rawText || '',
    itemsText
  ]
    .join(' ')
    .toLowerCase();
}

function findMatchingBills(question, docs = []) {
  const q = String(question || '').toLowerCase().trim();
  const pool = Array.isArray(docs) && docs.length > 0 ? docs : SAMPLE_BILLS;
  if (!q) return [];

  const tokens = q
    .replace(/[^a-z0-9.\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);

  return pool
    .map((doc) => {
      const blob = getDocumentBlob(doc);
      const score = tokens.reduce((acc, tok) => (blob.includes(tok) ? acc + 1 : acc), 0);
      return { doc, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.doc);
}

function formatSingleBillAnswer(q, doc) {
  const d = doc.data || doc;
  const fileName = doc.filename || doc.name || 'this bill';
  const vendor = d.company || d.vendor || 'Not listed';
  const billTo = d.billTo || '';
  const invNo = d.invoice_number || d.invoiceNumber || 'Not listed';
  const dateStr = d.date || d.invoiceDate || 'Not listed';
  const dueStr = d.dueDate || '';
  const totalStr = d.total || 'Not listed';
  const subtotalStr = d.subtotal || 'Not listed';
  const taxStr = d.tax || 'Not listed';
  const discountStr = d.discount || 'Not listed';
  const paymentStr = d.payment_method || d.paymentMethod || d.paymentTerms || 'Not listed';
  const statusStr = normalizeStatus(doc.status || d.status);
  const items = Array.isArray(d.items) ? d.items : [];

  const matchedItems = items.filter((it) => {
    const desc = String(it.description || '').toLowerCase();
    return q
      .split(/\W+/)
      .filter(
        (w) =>
          w.length > 2 &&
          !['item', 'items', 'price', 'rate', 'cost', 'qty', 'total', 'bill', 'how', 'much', 'many'].includes(w)
      )
      .some((w) => desc.includes(w));
  });

  if (matchedItems.length > 0 && !q.includes('all item')) {
    return matchedItems
      .map(
        (it) =>
          `• ${it.description} on ${fileName} (${vendor}): Qty ${it.qty || 1}, Rate ${it.price || it.unitPrice || '—'}, Amount ${it.total || it.amount || '—'}`
      )
      .join('\n');
  }

  if (/\b(item|items|product|line|bought|purchased|list|qty|quantity|rate|unit price)\b/.test(q)) {
    if (items.length === 0) {
      return getPoliteMissingInfoReply(`"${fileName}"`);
    }
    return `Items on ${fileName} (${vendor}):\n${items
      .map(
        (it) =>
          `• ${it.description} — Qty: ${it.qty || 1}, Rate: ${it.price || it.unitPrice || '—'}, Total: ${it.total || it.amount || '—'}`
      )
      .join('\n')}`;
  }

  if (/\b(discount|offer|coupon|rebate)\b/.test(q)) {
    return `Discount on ${fileName}: ${discountStr} (Subtotal: ${subtotalStr}, Total: ${totalStr}).`;
  }

  if (/\b(tax|gst|cgst|sgst|vat|surcharge|shipping|subtotal)\b/.test(q)) {
    return `Subtotal: ${subtotalStr} | Tax / Charges: ${taxStr} | Discount: ${discountStr} | Grand Total: ${totalStr}.`;
  }

  if (/\b(pay|payment|paid|due|balance|cash|card|wallet|bank|terms|net 30|advance)\b/.test(q)) {
    return `Payment & Terms on ${fileName}: ${paymentStr}${dueStr ? ` | Due Date: ${dueStr}` : ''} | Total: ${totalStr}.`;
  }

  if (/\b(status|pending|completed|overdue|partial)\b/.test(q)) {
    const rawNote = String(d.raw_text || d.rawText || '');
    const extraStatus = /overdue/i.test(rawNote)
      ? 'OVERDUE'
      : /partial/i.test(rawNote)
      ? 'PARTIAL'
      : statusStr;
    return `Status for ${fileName}: ${statusStr} (${extraStatus}) | Total: ${totalStr}.`;
  }

  if (/\b(total|amount|grand|sum|cost|bill)\b/.test(q)) {
    return `Total for ${fileName} (${vendor}): ${totalStr} (Subtotal: ${subtotalStr}, Status: ${statusStr}).`;
  }

  if (/\b(vendor|merchant|supplier|company|shop|store|who|bill to|billed|client|customer|address|location|email|phone|gstin)\b/.test(q)) {
    return `${fileName}: Supplier/Merchant is ${vendor}${billTo ? ` | Bill To: ${billTo}` : ''}${d.address ? ` | Details: ${d.address}` : ''}.`;
  }

  if (/\b(date|when|day|month|year|issued|order date)\b/.test(q)) {
    return `Date on ${fileName}: ${dateStr}${dueStr ? ` | Due Date: ${dueStr}` : ''}.`;
  }

  if (/\b(invoice|receipt|inv|rct|po|number|no|id|reference)\b/.test(q)) {
    return `Reference / Invoice No. on ${fileName}: ${invNo}${d.poNumber ? ` | ${d.poNumber}` : ''}.`;
  }

  const blob = getDocumentBlob(doc);
  const meaningfulWords = q
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(
      (w) =>
        w.length >= 3 &&
        !['what', 'which', 'where', 'when', 'who', 'how', 'tell', 'show', 'give', 'the', 'and', 'for', 'from', 'with'].includes(w)
    );

  if (meaningfulWords.some((w) => blob.includes(w))) {
    return `${fileName} (${vendor}, ${dateStr}) — Total: ${totalStr} | Payment: ${paymentStr} | Status: ${statusStr}.`;
  }

  return getPoliteMissingInfoReply(`"${fileName}"`);
}

export function answerSingleBillQuestion(question, activeDoc, extraDocs = []) {
  const q = String(question || '').trim();
  if (!q) return getPoliteMissingInfoReply('this bill');

  const ql = q.toLowerCase();
  const combinedPool = [
    ...(activeDoc ? [activeDoc] : []),
    ...extraDocs,
    ...SAMPLE_BILLS
  ];

  if (activeDoc) {
    const activeBlob = getDocumentBlob(activeDoc);
    const otherMatches = findMatchingBills(q, combinedPool).filter(
      (d) => getDocumentBlob(d) !== activeBlob
    );
    const asksOtherBill =
      /\b(apex|balaji|baldwin|bengal|imani|mejia|rahim|rodriguez|supermarket|metro print|san software|urbanbuild|atlas engineering|samira)\b/i.test(
        ql
      );

    if (asksOtherBill && otherMatches.length > 0) {
      return formatSingleBillAnswer(ql, otherMatches[0]);
    }

    return formatSingleBillAnswer(ql, activeDoc);
  }

  const matches = findMatchingBills(q, combinedPool);
  if (matches.length > 0) {
    return formatSingleBillAnswer(ql, matches[0]);
  }
  return getPoliteMissingInfoReply('your scanned bills');
}

export function answerMultiBillQuestion(question, targetDocs = [], allDocs = []) {
  const q = String(question || '').trim();
  if (!q) return getPoliteMissingInfoReply('the selected bills');

  const ql = q.toLowerCase();
  const pool =
    Array.isArray(targetDocs) && targetDocs.length > 0
      ? targetDocs
      : Array.isArray(allDocs) && allDocs.length > 0
      ? allDocs
      : SAMPLE_BILLS;

  const scopeLabel =
    pool.length === 1
      ? `"${pool[0].name || pool[0].filename || 'this bill'}"`
      : `the ${pool.length} selected bills`;

  const totalSum = pool.reduce((sum, d) => sum + parseBillAmount(d.total || d.data?.total), 0);
  const completedCount = pool.filter(
    (d) => normalizeStatus(d.status || d.data?.status) === 'Completed'
  ).length;
  const pendingCount = pool.length - completedCount;

  if (/\b(total|spend|spent|amount|sum|grand total|how much)\b/.test(ql)) {
    const rows = pool
      .map(
        (d) =>
          `• ${d.name || d.filename || 'Bill'} (${d.vendor || d.data?.company || 'Supplier'} • ${d.date || d.data?.date || '—'}): ${d.total || d.data?.total || '—'}`
      )
      .join('\n');
    return [
      `Combined amount across ${pool.length} bill(s): ${totalSum.toFixed(2)}`,
      `Status count: ${completedCount} Completed • ${pendingCount} Pending`,
      '',
      rows
    ].join('\n');
  }

  if (/\b(vendor|supplier|merchant|shop|store|company|who|bill to|billed)\b/.test(ql)) {
    const entries = pool.map(
      (d) =>
        `• ${d.vendor || d.data?.company || 'Supplier'}${d.billTo ? ` → Bill To: ${d.billTo}` : ''} (${d.name || d.filename || 'Bill'})`
    );
    return `Suppliers & Parties across ${pool.length} bill(s):\n${entries.join('\n')}`;
  }

  if (/\b(status|pending|completed|overdue|partial)\b/.test(ql)) {
    return `Status overview (${completedCount} Completed, ${pendingCount} Pending):\n${pool
      .map(
        (d) =>
          `• ${d.name || d.filename || 'Bill'} (${d.vendor || d.data?.company || 'Supplier'}) — ${normalizeStatus(d.status || d.data?.status)} (${d.total || d.data?.total || '—'})`
      )
      .join('\n')}`;
  }

  if (/\b(compare|highest|lowest|max|min|largest|smallest|list|all bills|rank)\b/.test(ql)) {
    const ranked = [...pool].sort(
      (a, b) =>
        parseBillAmount(b.total || b.data?.total) -
        parseBillAmount(a.total || a.data?.total)
    );
    return `Bills Ranked by Amount (${ranked.length}):\n${ranked
      .map(
        (d, i) =>
          `${i + 1}. ${d.name || d.filename || 'Bill'} — ${d.vendor || d.data?.company || 'Supplier'} | ${d.date || d.data?.date || '—'} | ${d.total || d.data?.total || '—'}`
      )
      .join('\n')}`;
  }

  if (/\b(item|items|product|line|bought|purchased|qty|rate|price)\b/.test(ql)) {
    const itemMatches = [];
    pool.forEach((doc) => {
      const items = doc.items || doc.data?.items || [];
      items.forEach((it) => {
        const lineStr = `${it.description || ''} ${it.qty || ''} ${it.price || it.unitPrice || ''} ${it.total || it.amount || ''}`.toLowerCase();
        const words = ql
          .replace(/[^a-z0-9\s]/g, ' ')
          .split(/\s+/)
          .filter(
            (w) =>
              w.length > 2 &&
              !['item', 'items', 'product', 'line', 'bought', 'purchased', 'list', 'all', 'which', 'bill', 'bills', 'price', 'rate', 'qty'].includes(w)
          );
        if (words.length === 0 || words.some((w) => lineStr.includes(w))) {
          itemMatches.push(
            `• ${it.description} (${it.qty || 1} × ${it.price || it.unitPrice || '—'} = ${it.total || it.amount || '—'}) — [${doc.name || doc.filename || 'Bill'}]`
          );
        }
      });
    });

    if (itemMatches.length > 0) {
      return `Matching Line Items (${itemMatches.length}):\n${itemMatches.slice(0, 20).join('\n')}`;
    }
    return getPoliteMissingInfoReply(scopeLabel);
  }

  const matchedDocs = findMatchingBills(ql, pool);
  if (matchedDocs.length > 0) {
    if (matchedDocs.length === 1) {
      return formatSingleBillAnswer(ql, matchedDocs[0]);
    }
    return `Found ${matchedDocs.length} matching bill(s):\n${matchedDocs
      .map(
        (d) =>
          `• ${d.name || d.filename || 'Bill'} (${d.vendor || d.data?.company || 'Supplier'}) — Date: ${d.date || d.data?.date || '—'} | Total: ${d.total || d.data?.total || '—'} | Status: ${normalizeStatus(d.status || d.data?.status)}`
      )
      .join('\n')}`;
  }

  return getPoliteMissingInfoReply(scopeLabel);
}
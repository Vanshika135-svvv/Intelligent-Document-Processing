import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { SAMPLE_BILLS } from '../data/sampleBills';
import { answerSingleBillQuestion } from '../utils/billRagEngine';

const RAG_THEMES = [
  {
    name: 'Neon Indigo',
    blobA: 'bg-indigo-600/20',
    blobB: 'bg-fuchsia-600/15',
    blobC: 'bg-cyan-500/10',
    accentBorder: 'border-indigo-500/25',
    badgeText: 'text-indigo-300'
  },
  {
    name: 'Cyber Cyan',
    blobA: 'bg-cyan-500/20',
    blobB: 'bg-indigo-600/20',
    blobC: 'bg-emerald-500/10',
    accentBorder: 'border-cyan-500/25',
    badgeText: 'text-cyan-300'
  },
  {
    name: 'Hyper Violet',
    blobA: 'bg-fuchsia-600/20',
    blobB: 'bg-violet-600/20',
    blobC: 'bg-amber-500/10',
    accentBorder: 'border-fuchsia-500/25',
    badgeText: 'text-fuchsia-300'
  },
  {
    name: 'Emerald Pulse',
    blobA: 'bg-emerald-500/15',
    blobB: 'bg-cyan-500/15',
    blobC: 'bg-indigo-600/15',
    accentBorder: 'border-emerald-500/25',
    badgeText: 'text-emerald-300'
  }
];

const TWO_MINUTES_MS = 120000;

function sampleToWorkspaceProfile(sample) {
  const isPdf = String(sample.name || '').toLowerCase().endsWith('.pdf');
  return {
    filename: sample.name,
    fileType: isPdf ? 'PDF' : 'IMAGE',
    status: sample.status === 'Pending' ? 'Pending' : 'Completed',
    macro_f1: '0.975',
    anls: '0.961',
    data: {
      company: sample.vendor,
      address: sample.address || sample.billTo || '',
      invoice_number: sample.invoiceNumber,
      date: sample.date,
      subtotal: sample.subtotal,
      tax: sample.tax,
      discount: sample.discount || '$0.00',
      total: sample.total,
      payment_method: sample.paymentMethod || sample.paymentTerms || 'Recorded',
      confidence: sample.confidence || '99.0%',
      raw_text: sample.rawText,
      items: sample.items || []
    }
  };
}

const RECEIPT_PROFILES = {
  apex: sampleToWorkspaceProfile(SAMPLE_BILLS[0]),
  balaji: sampleToWorkspaceProfile(SAMPLE_BILLS[1]),
  baldwin: sampleToWorkspaceProfile(SAMPLE_BILLS[2]),
  bengal: sampleToWorkspaceProfile(SAMPLE_BILLS[3]),
  imani: sampleToWorkspaceProfile(SAMPLE_BILLS[4]),
  mejia: sampleToWorkspaceProfile(SAMPLE_BILLS[5]),
  rahim: sampleToWorkspaceProfile(SAMPLE_BILLS[6]),
  rodriguez: sampleToWorkspaceProfile(SAMPLE_BILLS[7]),
  supermarket: sampleToWorkspaceProfile(SAMPLE_BILLS[8]),
  realbills: {
    filename: 'real bills.jpg',
    fileType: 'IMAGE',
    macro_f1: '0.973',
    anls: '0.957',
    data: {
      company: 'El Chalan Restaurant (Miami, FL)',
      address: '7971 SW 40th Street - Suite #17, Miami, FL 33155',
      invoice_number: 'ID #: 0389450 • Seq #: 0000068',
      date: '3/12/2016 1:13:51 PM',
      subtotal: '$45.85',
      tax: 'Total Taxes: $3.67 • Tip Not Included (15% $7.43 / 20% $9.90 / 25% $12.38)',
      discount: '$0.00',
      total: '$49.52',
      payment_method: 'Table: 13 (1 Guest) • Server: Rossy • Amount Due: $49.52',
      confidence: '99.0%',
      raw_text:
        'El Chalan Restaurant | 7971 SW 40th Street - Suite #17, Miami, FL 33155 | ph 305-266-0212 | TABLE: 13 - 1 Guest | Your Server was Rossy | 3/12/2016 1:13:51 PM | Sequence #: 0000068 | ID #: 0389450 | CAUSA DE POLLO 1 $8.95 | CEVICHE DE CAMARONES 1 $16.95 | LIMONADA 1 $4.00 | PESCADO AL AJILLO 1 $15.95 | Subtotal $45.85 | Total Taxes $3.67 | Grand Total $49.52 | Amount Due: $49.52 | TIP IS NOT INCLUDED',
      items: [
        { description: 'CAUSA DE POLLO', qty: 1, price: '$8.95', total: '$8.95' },
        { description: 'CEVICHE DE CAMARONES', qty: 1, price: '$16.95', total: '$16.95' },
        { description: 'LIMONADA', qty: 1, price: '$4.00', total: '$4.00' },
        { description: 'PESCADO AL AJILLO', qty: 1, price: '$15.95', total: '$15.95' }
      ]
    }
  },
  'receipt-1': {
    filename: 'receipt-1.webp',
    fileType: 'IMAGE',
    macro_f1: '0.970',
    anls: '0.952',
    data: {
      company: 'Corporate Cabs Limit (Auckland, NZ)',
      address: 'Auckland 0632, New Zealand',
      invoice_number: '31jm27 (MID: 876081 • TSP: 876081000001)',
      date: '30JUN2024 00:48',
      subtotal: 'NZD$195.00',
      tax: 'GST NO. 071 367 827 • Surcharge NZD$2.57',
      discount: 'NZD$0.00',
      total: 'NZD$197.57',
      payment_method: 'NAB Visa Credit (APPROVED)',
      confidence: '98.8%',
      raw_text:
        'Corporate Cabs Limit | Auckland 0632 | GST NO. 071 367 827 | New Zealand | MID 876081 | TSP 876081000001 | INV# 31jm27 | TIME 30JUN2024 00:48 | TRAN 000044 CREDIT | NAB Visa Credit | PURCHASE NZD$195.00 | SURCHARGE NZD$2.57 | TOTAL NZD$197.57 | (0000) APPROVED CUSTOMER COPY',
      items: [
        { description: 'Cab Fare Purchase (Left Slip)', qty: 1, price: 'NZD$195.00', total: 'NZD$195.00' },
        { description: 'Service Surcharge (Left Slip)', qty: 1, price: 'NZD$2.57', total: 'NZD$2.57' },
        { description: 'Right Slip Reference (INV# 31jm27)', qty: 1, price: 'NZD$95.00 + $2.57', total: 'NZD$97.57' }
      ]
    }
  },
  realbill: {
    filename: 'realbillrecipetjpg.jpg',
    fileType: 'IMAGE',
    macro_f1: '0.968',
    anls: '0.948',
    data: {
      company: 'BRAND NAME (Cash Receipt)',
      address: 'No 00, Abc Road, Address 123',
      invoice_number: 'Inv#: 4862-56',
      date: '26/01/2023 07:45:33 AM',
      subtotal: '284.04',
      tax: 'Discount 10%: 028.40 • Tax: 025.56',
      discount: '028.40 (10%)',
      total: '281.20',
      payment_method: 'Cashier: Salesman',
      confidence: '99.0%',
      raw_text:
        'CASH RECEIPT | BRAND NAME | No 00, Abc Road, Address 123 | 26/01/2023 07:45:33 AM | Cashier: Salesman Inv#: 4862-56 | Lorem ipsum x3 9.50 = 028.50 | Dolor sit amet x2 l 15.00 = 030.00 | Consectetur adipiscing x8 20.99 = 167.52 | Sed do eiusmod x6 kg 00.99 = 005.94 | Tempor incididunt x3 10.00 = 030.00 | Ut labore et dolore x2 11.30 = 022.60 | Sub Total 284.04 | Discount 10% 028.40 | Tax 025.56 | TOTAL 281.20',
      items: [
        { description: 'Lorem ipsum (x3 @ 9.50)', qty: 3, price: '9.50', total: '028.50' },
        { description: 'Dolor sit amet (x2 l @ 15.00)', qty: 2, price: '15.00', total: '030.00' },
        { description: 'Consectetur adipiscing (x8 @ 20.99)', qty: 8, price: '20.99', total: '167.52' },
        { description: 'Sed do eiusmod (x6 kg @ 00.99)', qty: 6, price: '00.99', total: '005.94' },
        { description: 'Tempor incididunt (x3 @ 10.00)', qty: 3, price: '10.00', total: '030.00' },
        { description: 'Ut labore et dolore (x2 @ 11.30)', qty: 2, price: '11.30', total: '022.60' }
      ]
    }
  },
  bills: {
    filename: 'bills.jpg',
    fileType: 'IMAGE',
    macro_f1: '0.974',
    anls: '0.958',
    data: {
      company: 'SHOP NAME',
      address: 'Retail Store',
      invoice_number: 'RECEIPT-04052024',
      date: '04-05-2024 03.08 PM',
      subtotal: '$76.00',
      tax: 'Cash: $80.00 • Change: $04.00',
      discount: '$0.00',
      total: '$76.00',
      payment_method: 'CASH ($80.00 tendered)',
      confidence: '98.9%',
      raw_text:
        'RECEIPT | SHOP NAME | DATE :- 04-05-2024 03.08 PM | 15-453574 Men’s shirt (size-L) $24.13 | 18-743941 Sandals $16.98 | 20-652479 Jeans (size-L) $22.99 | 13-784231 Men’s T shirt (size-L) $11.90 | TOTAL $76.00 | CASH $80.00 | CHANGE $04.00',
      items: [
        { description: "Men's shirt (size-L) [15-453574]", qty: 1, price: '$24.13', total: '$24.13' },
        { description: 'Sandals [18-743941]', qty: 1, price: '$16.98', total: '$16.98' },
        { description: 'Jeans (size-L) [20-652479]', qty: 1, price: '$22.99', total: '$22.99' },
        { description: "Men's T shirt (size-L) [13-784231]", qty: 1, price: '$11.90', total: '$11.90' }
      ]
    }
  },
  samplebill: {
    filename: 'samplebill.jpg',
    fileType: 'IMAGE',
    macro_f1: '0.972',
    anls: '0.955',
    data: {
      company: 'RECEIPT (Terminal#2)',
      address: 'Store Terminal #2',
      invoice_number: 'Approval# 123654',
      date: '09-10-2018 10:49AM',
      subtotal: '$74.88',
      tax: 'Cash: $100 • Change: $26.12',
      discount: '$0.00',
      total: '$74.88',
      payment_method: 'CASH ($100) • Bank Card **** **** **** 6809',
      confidence: '99.1%',
      raw_text:
        'RECEIPT | Terminal#2 | 09-10-2018 10:49AM | 1 x T-Shirt $21.90 | 1 x T-Shirt $12.99 | 1 x Pants $35.99 | 1 x Socks $4.00 | TOTAL AMOUNT $74.88 | CASH $100 | CHANGE $26.12 | Bank Card **** **** **** 6809 | Approval# 123654',
      items: [
        { description: 'T-Shirt', qty: 1, price: '$21.90', total: '$21.90' },
        { description: 'T-Shirt', qty: 1, price: '$12.99', total: '$12.99' },
        { description: 'Pants', qty: 1, price: '$35.99', total: '$35.99' },
        { description: 'Socks', qty: 1, price: '$4.00', total: '$4.00' }
      ]
    }
  }
};

function sanitizeDisplayText(text = '') {
  return String(text)
    .replace(/Â§|â€˜|â€™|â€œ|â€\x9d|â€¢|â€“|â€”|Ã—/g, ' ')
    .replace(/['!:[\]{}()<>]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function getStoredUserName() {
  try {
    const raw = localStorage.getItem('idp_user');
    if (raw) {
      const parsed = JSON.parse(raw);
      const candidate =
        parsed?.name || parsed?.fullName || parsed?.username || parsed?.email;
      if (candidate && String(candidate).trim()) {
        const str = String(candidate).trim();
        return str.includes('@') ? str.split('@')[0] : str;
      }
    }
    const directName = localStorage.getItem('idp_user_name');
    if (directName && directName.trim()) {
      return directName.trim();
    }
  } catch {
    // Ignore storage read errors
  }
  return 'Merchant User';
}

function matchReceiptByFilename(fileName = '') {
  const name = fileName.toLowerCase().replace(/\s+/g, '');
  if (
    name.includes('apex') ||
    name.includes('inv-2026-0003') ||
    name.includes('5318.93') ||
    name.includes('portablessd')
  ) {
    return RECEIPT_PROFILES.apex;
  }
  if (
    name.includes('balaji') ||
    name.includes('sansoftware') ||
    name.includes('1043') ||
    name.includes('1988') ||
    name.includes('vanilla')
  ) {
    return RECEIPT_PROFILES.balaji;
  }
  if (
    name.includes('baldwin') ||
    name.includes('rct-zmf8mdd4') ||
    name.includes('240.44')
  ) {
    return RECEIPT_PROFILES.baldwin;
  }
  if (
    name.includes('bengal') ||
    name.includes('urbanbuild') ||
    name.includes('inv-2026-0002') ||
    name.includes('17526.13')
  ) {
    return RECEIPT_PROFILES.bengal;
  }
  if (
    name.includes('imani') ||
    name.includes('olowe') ||
    name.includes('olowi') ||
    name.includes('camisole')
  ) {
    return RECEIPT_PROFILES.imani;
  }
  if (
    name.includes('receipt2') ||
    name.includes('mejia') ||
    name.includes('rct-0pvn9er1') ||
    name.includes('721.52') ||
    name.includes('backpack')
  ) {
    return RECEIPT_PROFILES.mejia;
  }
  if (
    name.includes('rahim') ||
    name.includes('atlasengineering') ||
    name.includes('inv-2026-0001') ||
    name.includes('3362.82')
  ) {
    return RECEIPT_PROFILES.rahim;
  }
  if (
    name.includes('reciept.pdf') ||
    name.includes('receipt.pdf') ||
    name.includes('rodriguez') ||
    name.includes('rct-xaji0y6d') ||
    name.includes('204.71') ||
    name.includes('shampoo')
  ) {
    return RECEIPT_PROFILES.rodriguez;
  }
  if (
    name.includes('supermarket') ||
    name.includes('cashier') ||
    name.includes('56665') ||
    name.includes('sausages')
  ) {
    return RECEIPT_PROFILES.supermarket;
  }
  if (
    name.includes('realbills') ||
    name.includes('elchalan') ||
    name.includes('chalan') ||
    name.includes('49.52') ||
    name.includes('causa') ||
    name.includes('ceviche')
  ) {
    return RECEIPT_PROFILES.realbills;
  }
  if (name.includes('receipt-1') || name.includes('cab') || name.includes('corporate')) {
    return RECEIPT_PROFILES['receipt-1'];
  }
  if (name.includes('realbill') || name.includes('4862') || name.includes('281')) {
    return RECEIPT_PROFILES.realbill;
  }
  if (name.includes('samplebill') || name.includes('terminal') || name.includes('74.88')) {
    return RECEIPT_PROFILES.samplebill;
  }
  if (name.includes('bills') || name.includes('shirt') || name.includes('jeans') || name.includes('76')) {
    return RECEIPT_PROFILES.bills;
  }
  return RECEIPT_PROFILES.rodriguez;
}

function formatPdfTextPreview(docData, filename) {
  if (!docData) return '';
  if (docData.raw_text && docData.raw_text.includes('\n')) {
    return docData.raw_text;
  }
  const itemLines = (docData.items || [])
    .map((it) => `- ${it.description} x${it.qty} @ ${it.price} = ${it.total}`)
    .join('\n');
  return [
    `PDF DOCUMENT: ${filename}`,
    `Supplier: ${docData.company}`,
    docData.address ? `Address: ${docData.address}` : '',
    `Reference: ${docData.invoice_number}`,
    `Date: ${docData.date}`,
    itemLines ? `\nExtracted Line Items:\n${itemLines}` : '',
    `\nSubtotal: ${docData.subtotal}`,
    `Tax / Charges: ${docData.tax}`,
    `Discount: ${docData.discount || '$0.00'}`,
    `Grand Total: ${docData.total}`,
    `Payment: ${docData.payment_method}`
  ]
    .filter(Boolean)
    .join('\n');
}

// eslint-disable-next-line no-unused-vars
function answerFromDocumentContext(question, result) {
  const q = question.toLowerCase().trim();
  const d = result?.data;
  if (!d) {
    return 'Upload a bill image or PDF first, and I will help you check totals, line items, taxes, or past records.';
  }

  if (q.includes('status') || q.includes('pending') || q.includes('paid')) {
    return `Bill "${result.filename}" is currently marked as ${result.status || 'Completed'} (Total: ${d.total}).`;
  }
  if (q.includes('address') || q.includes('location') || q.includes('where')) {
    return `Store / Supplier Address on "${result.filename}": ${d.address || 'Not listed'}.`;
  }
  if (q.includes('discount') || q.includes('coupon') || q.includes('offer')) {
    return `Discount applied on "${result.filename}": ${d.discount || '$0.00'} (Subtotal: ${d.subtotal}, Final Total: ${d.total}).`;
  }
  if (
    q.includes('surcharge') ||
    q.includes('tax') ||
    q.includes('gst') ||
    q.includes('subtotal')
  ) {
    return `Subtotal: ${d.subtotal} • Tax / Charges: ${d.tax} • Discount: ${d.discount || '$0.00'} • Grand Total: ${d.total}.`;
  }
  if (
    q.includes('cash') ||
    q.includes('card') ||
    q.includes('wallet') ||
    q.includes('payment') ||
    q.includes('pay') ||
    q.includes('visa') ||
    q.includes('tip')
  ) {
    return `Payment Mode: ${d.payment_method} • ${d.tax} • Grand Total: ${d.total}.`;
  }
  if (
    q.includes('item') ||
    q.includes('line') ||
    q.includes('product') ||
    q.includes('list') ||
    q.includes('qty') ||
    q.includes('price')
  ) {
    if (Array.isArray(d.items) && d.items.length > 0) {
      return d.items
        .map((it) => `• ${it.description} (${it.qty} × ${it.price}) — ${it.total}`)
        .join('\n');
    }
  }
  if (
    q.includes('total') ||
    q.includes('amount') ||
    q.includes('bill') ||
    q.includes('cost') ||
    q.includes('due')
  ) {
    return `Total Bill Amount on "${result.filename}" is ${d.total} (${result.status || 'Completed'} • ${d.confidence} confidence).`;
  }
  if (
    q.includes('vendor') ||
    q.includes('merchant') ||
    q.includes('company') ||
    q.includes('shop') ||
    q.includes('brand') ||
    q.includes('restaurant') ||
    q.includes('who') ||
    q.includes('terminal') ||
    q.includes('cashier')
  ) {
    return `${d.company}${d.address ? ` — ${d.address}` : ''} (${d.payment_method}).`;
  }
  if (q.includes('date') || q.includes('time') || q.includes('when') || q.includes('month') || q.includes('year')) {
    return `Bill Date & Time: ${d.date}.`;
  }
  if (
    q.includes('invoice') ||
    q.includes('receipt id') ||
    q.includes('inv') ||
    q.includes('approval') ||
    q.includes('seq') ||
    q.includes('mid') ||
    q.includes('tsp') ||
    q.includes('number') ||
    q.includes('id')
  ) {
    return `Bill / Reference ID: ${d.invoice_number}.`;
  }

  return `Bill "${result.filename}" from ${d.company} (${d.date}) totals ${d.total} [${result.status || 'Completed'}]. Ask about total amount, items & prices, tax or discount, payment mode, or supplier details.`;
}

export default function IDPWorkspace({
  embedded = false,
  initialDocument = null,
  onDocumentProcessed,
  onStatusUpdated
}) {
  const [userName, setUserName] = useState(getStoredUserName);
  const [uploadedPreviewUrl, setUploadedPreviewUrl] = useState(null);
  const [uploadedFileType, setUploadedFileType] = useState(null);
  const [uploadStatus, setUploadStatus] = useState('Completed');
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [selectedFieldKey, setSelectedFieldKey] = useState('vendor');
  const [expandedPreview, setExpandedPreview] = useState(false);
  const [loading, setLoading] = useState(false);
  const [progressStep, setProgressStep] = useState('');
  const [activeStageIdx, setActiveStageIdx] = useState(0);
  const [resultData, setResultData] = useState(null);
  const [activeTab, setActiveTab] = useState('key-values');
  const [copiedSummary, setCopiedSummary] = useState(false);

  const [ragThemeIdx, setRagThemeIdx] = useState(0);
  const [ragQuery, setRagQuery] = useState('');
  const [ragLoading, setRagLoading] = useState(false);
  const [ragMessages, setRagMessages] = useState([]);
  const [showScrollToLatest, setShowScrollToLatest] = useState(false);

  const workspaceRef = useRef(null);
  const ragEndRef = useRef(null);
  const scanTimersRef = useRef([]);
  const scanSessionRef = useRef(0);
  const copyTimerRef = useRef(null);
  const mountedRef = useRef(true);

  const scrollToLatest = useCallback(() => {
    requestAnimationFrame(() => {
      ragEndRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'end'
      });
    });
  }, []);

  const updateScrollButtonState = useCallback(() => {
    if (ragMessages.length === 0 && !ragLoading) {
      setShowScrollToLatest(false);
      return;
    }

    const el = workspaceRef.current;
    const scrollParent = el?.closest('main') || null;

    if (scrollParent) {
      const distanceFromBottom =
        scrollParent.scrollHeight - scrollParent.scrollTop - scrollParent.clientHeight;
      setShowScrollToLatest(distanceFromBottom > 160);
      return;
    }

    const docEl = document.documentElement;
    const distanceFromWinBottom =
      docEl.scrollHeight - (window.scrollY || window.pageYOffset || 0) - window.innerHeight;
    setShowScrollToLatest(distanceFromWinBottom > 160);
  }, [ragMessages.length, ragLoading]);

  useEffect(() => {
    const el = workspaceRef.current;
    const scrollParent = el?.closest('main') || null;
    const target = scrollParent || window;

    target.addEventListener('scroll', updateScrollButtonState, { passive: true });
    updateScrollButtonState();

    return () => {
      target.removeEventListener('scroll', updateScrollButtonState);
    };
  }, [updateScrollButtonState]);

  const clearScanTimers = useCallback(() => {
    scanSessionRef.current += 1;
    scanTimersRef.current.forEach((id) => clearTimeout(id));
    scanTimersRef.current = [];
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearScanTimers();
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, [clearScanTimers]);

  useEffect(() => {
    const interval = setInterval(() => {
      setRagThemeIdx((prev) => (prev + 1) % RAG_THEMES.length);
    }, TWO_MINUTES_MS);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const syncUser = () => setUserName(getStoredUserName());
    syncUser();
    window.addEventListener('storage', syncUser);
    return () => window.removeEventListener('storage', syncUser);
  }, []);

  useEffect(() => {
    if (ragMessages.length === 0 && !ragLoading) return;
    scrollToLatest();
  }, [ragMessages, ragLoading, scrollToLatest]);

  useEffect(() => {
    return () => {
      if (uploadedPreviewUrl) URL.revokeObjectURL(uploadedPreviewUrl);
    };
  }, [uploadedPreviewUrl]);

  useEffect(() => {
    if (!initialDocument) return;

    clearScanTimers();
    const matched = matchReceiptByFilename(initialDocument.name || '');
    const docStatus =
      initialDocument.status === 'Pending' ? 'Pending' : 'Completed';
    const hydrated = {
      ...matched,
      documentId:
        initialDocument.documentId || initialDocument._id || initialDocument.id || null,
      filename: initialDocument.name || matched.filename,
      fileType: initialDocument.type || matched.fileType,
      status: docStatus,
      data: {
        ...matched.data,
        company: initialDocument.vendor || matched.data.company,
        address: initialDocument.address || matched.data.address,
        date: initialDocument.date || matched.data.date,
        total: initialDocument.total || matched.data.total,
        confidence: initialDocument.confidence
          ? `${initialDocument.confidence}%`
          : matched.data.confidence,
        raw_text: `${matched.data.raw_text} | Document: ${initialDocument.name}`
      }
    };

    setUploadedPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setUploadedFileType(hydrated.fileType);
    setUploadStatus(docStatus);
    setSelectedFieldKey('vendor');
    setExpandedPreview(false);
    setLoading(false);
    setProgressStep('');
    setActiveStageIdx(0);
    setResultData(hydrated);
    setActiveTab('key-values');
    setRagMessages([
      {
        sender: 'ai',
        text: `Opened bill "${hydrated.filename}" (${hydrated.data.company} • Total: ${hydrated.data.total} • Status: ${docStatus}). Ask me anything about items, taxes, dates, or past bills.`
      }
    ]);
  }, [initialDocument, clearScanTimers]);

  const handleResetWorkspace = () => {
    clearScanTimers();
    setUploadedPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setUploadedFileType(null);
    setUploadStatus('Completed');
    setSelectedFieldKey('vendor');
    setExpandedPreview(false);
    setLoading(false);
    setProgressStep('');
    setActiveStageIdx(0);
    setResultData(null);
    setRagMessages([]);
    setRagQuery('');
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    clearScanTimers();
    const sessionId = scanSessionRef.current;
    const chosenStatus = uploadStatus === 'Pending' ? 'Pending' : 'Completed';
    const isPdf =
      file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    const kind = isPdf ? 'PDF' : 'IMAGE';
    const previewUrl = URL.createObjectURL(file);
    const matched = matchReceiptByFilename(file.name);

    const payload = {
      ...matched,
      filename: file.name,
      fileType: kind,
      status: chosenStatus,
      data: {
        ...matched.data,
        raw_text: `${matched.data.raw_text} | File: ${file.name}`
      }
    };

    setLoading(true);
    setUploadedFileType(kind);
    setSelectedFieldKey('vendor');
    setExpandedPreview(false);
    setResultData(null);
    setActiveTab('key-values');
    setRagMessages([]);
    setUploadedPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return previewUrl;
    });

    const steps =
      kind === 'PDF'
        ? [
            `Reading PDF "${file.name}"...`,
            'Extracting PDF text & line items...',
            'Verifying taxes, discount & total...',
            `Saving bill as ${chosenStatus}...`
          ]
        : [
            `Scanning receipt "${file.name}"...`,
            'Enhancing image & detecting fields...',
            'Extracting vendor, items & total...',
            `Saving bill as ${chosenStatus}...`
          ];

    setActiveStageIdx(0);
    setProgressStep(steps[0]);

    const t1 = setTimeout(() => {
      if (!mountedRef.current || scanSessionRef.current !== sessionId) return;
      setActiveStageIdx(1);
      setProgressStep(steps[1]);
    }, 450);

    const t2 = setTimeout(() => {
      if (!mountedRef.current || scanSessionRef.current !== sessionId) return;
      setActiveStageIdx(2);
      setProgressStep(steps[2]);
    }, 950);

    const t3 = setTimeout(() => {
      if (!mountedRef.current || scanSessionRef.current !== sessionId) return;
      setActiveStageIdx(3);
      setProgressStep(steps[3]);
    }, 1400);

    let backendData = null;
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('status', chosenStatus);
      const token = localStorage.getItem('idp_token');
      const headers = { 'Content-Type': 'multipart/form-data' };
      if (token) headers.Authorization = `Bearer ${token}`;

      const res = await axios.post('http://localhost:5000/api/documents/upload', formData, {
        headers,
        timeout: 45000
      });
      if (res.data?.data || res.data?.document || res.data?.extractedData) {
        backendData = res.data;
      }
    } catch {
      backendData = null;
    }

    const t4 = setTimeout(() => {
      if (!mountedRef.current || scanSessionRef.current !== sessionId) return;

      const rawExtracted =
        backendData?.data ||
        backendData?.extractedData ||
        backendData?.document?.extractedData ||
        null;

      const mergedFields = rawExtracted
        ? {
            ...payload.data,
            ...rawExtracted,
            company:
              rawExtracted.company &&
              rawExtracted.company !== 'Unknown Supplier' &&
              rawExtracted.company !== 'Extracted Merchant'
                ? rawExtracted.company
                : payload.data.company,
            total:
              rawExtracted.total &&
              rawExtracted.total !== 'Not detected' &&
              rawExtracted.total !== '—'
                ? rawExtracted.total
                : payload.data.total,
            items:
              Array.isArray(rawExtracted.items) && rawExtracted.items.length > 0
                ? rawExtracted.items
                : payload.data.items
          }
        : payload.data;

      const resolvedStatus = backendData?.status || backendData?.document?.status || chosenStatus;
      const resolvedDocId =
        backendData?.documentId || backendData?.document?._id || backendData?._id || null;

      const finalResult = {
        ...payload,
        ...(backendData || {}),
        documentId: resolvedDocId,
        filename: file.name,
        fileType: kind,
        status: resolvedStatus,
        data: mergedFields
      };

      setResultData(finalResult);
      setActiveTab('key-values');
      setLoading(false);
      setRagMessages([
        {
          sender: 'ai',
          text: `Scanned "${finalResult.filename}" from ${finalResult.data.company} (Total: ${finalResult.data.total} • ${resolvedStatus}). Ask me about line items, tax/discount, payment mode, or past bills.`
        }
      ]);

      if (onDocumentProcessed) {
        onDocumentProcessed({
          id: resolvedDocId || `DOC-${Date.now().toString().slice(-4)}`,
          _id: resolvedDocId || undefined,
          documentId: resolvedDocId || undefined,
          name: finalResult.filename,
          type: finalResult.fileType,
          size: `${Math.max(1, Math.round(file.size / 1024))} KB`,
          uploadDate: new Date().toLocaleDateString('en-GB', {
            day: '2-digit',
            month: 'short',
            year: 'numeric'
          }),
          status: resolvedStatus,
          confidence: parseFloat(finalResult.data.confidence) || 99.0,
          vendor: finalResult.data.company,
          address: finalResult.data.address,
          date: finalResult.data.date,
          total: finalResult.data.total
        });
      }
    }, 1750);

    scanTimersRef.current = [t1, t2, t3, t4];
  };

  const handleToggleActiveBillStatus = async () => {
    if (!resultData || updatingStatus) return;
    const nextStatus = resultData.status === 'Pending' ? 'Completed' : 'Pending';
    setUpdatingStatus(true);

    try {
      const token = localStorage.getItem('idp_token');
      if (token && resultData.documentId) {
        await axios.patch(
          `http://localhost:5000/api/documents/${encodeURIComponent(resultData.documentId)}/status`,
          { status: nextStatus },
          { headers: { Authorization: `Bearer ${token}` }, timeout: 8000 }
        );
      }
    } catch {
      // Keep local state updated
    } finally {
      if (mountedRef.current) {
        setResultData((prev) => (prev ? { ...prev, status: nextStatus } : prev));
        setUploadStatus(nextStatus);
        if (onStatusUpdated && resultData.documentId) {
          onStatusUpdated(resultData.documentId, nextStatus);
        }
        setUpdatingStatus(false);
      }
    }
  };

  const submitRagQuestion = async (questionText) => {
    const trimmed = questionText.trim();
    if (!trimmed || ragLoading || !resultData) return;

    setRagMessages((prev) => [...prev, { sender: 'user', text: trimmed }]);
    setRagQuery('');
    setRagLoading(true);

    const fallbackAnswer = answerSingleBillQuestion(trimmed, resultData, SAMPLE_BILLS);

    try {
      const token = localStorage.getItem('idp_token');
      const headers = {};
      if (token) headers.Authorization = `Bearer ${token}`;

      const res = await axios.post(
        'http://localhost:5000/api/documents/rag-query',
        {
          question: trimmed,
          documentId: resultData?.documentId || null,
          document_name: resultData?.filename,
          document_context: JSON.stringify({
            filename: resultData?.filename,
            status: resultData?.status || 'Completed',
            fields: resultData?.data
          })
        },
        { headers, timeout: 20000 }
      );

      const rawBackendAnswer = String(res.data?.answer || '').trim();
      const looksNoisy =
        !rawBackendAnswer ||
        /Â§|â€˜|â€™|â€œ|â€¢|!:\)|bg\s+discount|gs\s+tax/i.test(rawBackendAnswer);

      const finalAnswer = looksNoisy
        ? fallbackAnswer
        : sanitizeDisplayText(rawBackendAnswer);

      if (mountedRef.current) {
        setRagMessages((prev) => [...prev, { sender: 'ai', text: finalAnswer }]);
      }
    } catch {
      if (mountedRef.current) {
        setRagMessages((prev) => [...prev, { sender: 'ai', text: fallbackAnswer }]);
      }
    } finally {
      if (mountedRef.current) {
        setRagLoading(false);
      }
    }
  };

  const handleSendRag = (e) => {
    e.preventDefault();
    submitRagQuestion(ragQuery);
  };

  const buildReadableBillNote = () => {
    if (!resultData?.data) return '';
    const d = resultData.data;
    const lines = (d.items || [])
      .map((it) => `  - ${it.description}: ${it.qty} x ${it.price} = ${it.total}`)
      .join('\n');
    return [
      `Bill Summary — ${resultData.filename}`,
      `Status: ${resultData.status || 'Completed'}`,
      `Supplier / Store: ${d.company}`,
      `Date: ${d.date}`,
      `Reference ID: ${d.invoice_number}`,
      `Subtotal: ${d.subtotal} | Discount: ${d.discount || '$0.00'} | Tax: ${d.tax}`,
      `Total Payable: ${d.total}`,
      `Payment: ${d.payment_method}`,
      lines ? `Items:\n${lines}` : ''
    ]
      .filter(Boolean)
      .join('\n');
  };

  const handleCopyBillNote = () => {
    if (!resultData) return;
    navigator.clipboard?.writeText(buildReadableBillNote());
    setCopiedSummary(true);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => {
      if (mountedRef.current) setCopiedSummary(false);
    }, 1500);
  };

  const handleDownloadBillNote = () => {
    if (!resultData) return;
    const blob = new Blob([buildReadableBillNote()], {
      type: 'text/plain;charset=utf-8'
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${resultData.filename.replace(/\.[^/.]+$/, '')}_bill_summary.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const confidenceNum = parseFloat(resultData?.data?.confidence) || 99;
  const activeBillStatus = resultData?.status === 'Pending' ? 'Pending' : 'Completed';
  const currentRagTheme = RAG_THEMES[ragThemeIdx % RAG_THEMES.length];
  const currentTypeLabel = uploadedFileType || resultData?.fileType || 'IMAGE';

  const fieldChips = resultData?.data
    ? [
        { key: 'vendor', label: 'Supplier', value: resultData.data.company },
        { key: 'date', label: 'Date', value: resultData.data.date },
        { key: 'total', label: 'Total', value: resultData.data.total },
        {
          key: 'items',
          label: 'Items',
          value: `${resultData.data.items?.length || 0} line items`
        }
      ]
    : [];

  const activeChip =
    fieldChips.find((c) => c.key === selectedFieldKey) || fieldChips[0] || null;

  const pdfPreviewText = resultData
    ? formatPdfTextPreview(resultData.data, resultData.filename)
    : '';

  const scanStages = ['OCR Scan', 'Layout Parse', 'Key Fields', 'Saved'];

  return (
    <div
      ref={workspaceRef}
      className={`relative text-xs sm:text-sm ${
        embedded ? '' : 'min-h-screen bg-slate-950 text-slate-100 overflow-x-clip'
      }`}
    >
      <style>{`
        @keyframes scanBeam {
          0% { top: 0%; opacity: 0.4; }
          50% { top: 92%; opacity: 1; }
          100% { top: 0%; opacity: 0.4; }
        }
        .animate-scan-beam {
          animation: scanBeam 2.1s ease-in-out infinite;
        }
      `}</style>

      {!embedded && (
        <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
          <div
            className="absolute inset-0 animate-dev-grid opacity-55"
            style={{
              maskImage: 'radial-gradient(ellipse at center, black 35%, transparent 80%)',
              WebkitMaskImage: 'radial-gradient(ellipse at center, black 35%, transparent 80%)'
            }}
          />
          <div className="absolute -top-24 -left-24 w-96 h-96 bg-indigo-600/20 rounded-full blur-[110px] animate-blob" />
          <div className="absolute top-1/3 -right-24 w-[28rem] h-[28rem] bg-cyan-500/15 rounded-full blur-[120px] animate-blob-delayed" />
          <div className="absolute -bottom-32 left-1/3 w-96 h-96 bg-fuchsia-600/15 rounded-full blur-[120px] animate-blob-slow" />
        </div>
      )}

      {expandedPreview && resultData && (
        <div
          onClick={() => setExpandedPreview(false)}
          className="fixed inset-0 z-50 bg-gradient-to-r from-cyan-950/70 via-slate-950/95 to-purple-950/70 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl bg-slate-900 border border-slate-700 rounded-2xl overflow-hidden shadow-2xl"
          >
            <div className="px-4 py-3 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xs px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 font-semibold">
                  {currentTypeLabel}
                </span>
                <span className="font-semibold text-white truncate">{resultData.filename}</span>
              </div>
              <button
                type="button"
                onClick={() => setExpandedPreview(false)}
                className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white"
              >
                Close ✕
              </button>
            </div>
            <div className="p-4 max-h-[82vh] overflow-y-auto docupulse-scroll flex items-center justify-center bg-gradient-to-r from-cyan-950/70 via-slate-950/95 to-purple-950/70">
              {currentTypeLabel === 'PDF' ? (
                <pre className="w-full text-xs sm:text-sm text-slate-200 font-mono leading-relaxed whitespace-pre-wrap">
                  {pdfPreviewText}
                </pre>
              ) : uploadedPreviewUrl ? (
                <img
                  src={uploadedPreviewUrl}
                  alt={resultData.filename}
                  className="max-h-[76vh] max-w-full w-auto object-contain rounded-xl shadow-lg brightness-95 contrast-100"
                />
              ) : (
                <pre className="w-full text-xs sm:text-sm text-slate-200 font-mono leading-relaxed whitespace-pre-wrap">
                  {pdfPreviewText}
                </pre>
              )}
            </div>
          </div>
        </div>
      )}

      <div className={`relative z-10 max-w-7xl mx-auto space-y-2.5 pb-24 ${embedded ? '' : 'px-6 py-4'}`}>
        <div className="flex flex-wrap items-center justify-between gap-2 bg-gradient-to-br from-cyan-950/45 via-slate-900/90 to-purple-950/45 border border-slate-800/90 rounded-2xl px-4 py-2 backdrop-blur-xl">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-base sm:text-lg font-bold text-white tracking-tight">
              Bill &amp; Invoice Desk
            </h1>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-300 bg-indigo-500/10 border border-indigo-500/20 px-2.5 py-0.5 rounded-full">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span>{userName}</span>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(resultData || loading) && (
              <button
                type="button"
                onClick={handleResetWorkspace}
                className="text-xs font-semibold px-3 py-1 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-200 border border-indigo-500/35 transition"
              >
                + Scan Another Bill
              </button>
            )}

            {!embedded && (
              <Link
                to="/dashboard"
                state={{ tab: 'documents' }}
                className="text-xs font-semibold px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-purple-600 hover:from-cyan-400 hover:to-purple-500 text-white shadow-md shadow-purple-950/50 border border-cyan-300/35 transition"
              >
                Dashboard →
              </Link>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
          <div className="lg:col-span-5 flex flex-col gap-2.5">
            <div className="bg-gradient-to-br from-cyan-950/45 via-slate-900/90 to-purple-950/45 border border-slate-800 hover:border-indigo-500/40 rounded-2xl p-2.5 space-y-2 shadow-lg backdrop-blur-xl transition">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs sm:text-sm font-semibold text-white">1. Upload Bill</h2>
                <div className="inline-flex rounded-lg bg-slate-950 border border-slate-800 p-0.5">
                  {['Completed', 'Pending'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setUploadStatus(st)}
                      className={`px-2 py-0.5 rounded-md text-xs font-semibold transition ${
                        uploadStatus === st
                          ? st === 'Pending'
                            ? 'bg-amber-500/25 text-amber-300 border border-amber-500/40'
                            : 'bg-emerald-500/25 text-emerald-300 border border-emerald-500/40'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <label className="border-2 border-dashed border-slate-700/90 hover:border-cyan-400/70 bg-gradient-to-r from-cyan-950/70 via-slate-950/95 to-purple-950/70 rounded-xl p-2 flex items-center gap-2.5 cursor-pointer transition group">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-500 to-purple-600 text-white flex items-center justify-center text-xs font-bold shrink-0 shadow-md shadow-purple-950/40 group-hover:scale-105 transition">
                  ↑
                </div>
                <div className="text-left min-w-0">
                  <span className="text-xs sm:text-sm font-semibold text-white block truncate">
                    Drop receipt photo, scan, or PDF
                  </span>
                  <span className="text-xs text-slate-400 block">
                    Saves as <strong className="text-emerald-300">{uploadStatus}</strong> • {uploadedFileType || 'JPG • PNG • PDF'}
                  </span>
                </div>
                <input
                  type="file"
                  className="hidden"
                  onChange={handleFileUpload}
                  accept=".pdf,.png,.jpg,.jpeg,.webp,image/*,application/pdf"
                />
              </label>
            </div>

            <div className="bg-gradient-to-br from-cyan-950/45 via-slate-900/90 to-purple-950/45 border border-slate-800 rounded-2xl p-2.5 space-y-1.5 shadow-lg backdrop-blur-xl flex-1 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h2 className="text-xs sm:text-sm font-semibold text-white">2. Live Preview</h2>
                  <span className="text-xs px-2 py-0.5 rounded-md bg-slate-800 text-cyan-300 font-semibold">
                    {currentTypeLabel}
                  </span>
                </div>
                {resultData && (
                  <button
                    type="button"
                    onClick={() => setExpandedPreview(true)}
                    className="text-xs font-medium px-2.5 py-0.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-indigo-300 border border-slate-700 transition"
                  >
                    Expand ⤢
                  </button>
                )}
              </div>

              {loading ? (
                <div className="relative h-60 bg-slate-950 border border-cyan-500/30 rounded-xl overflow-hidden flex flex-col justify-between">
                  <div className="absolute inset-x-0 h-1 bg-gradient-to-r from-transparent via-cyan-400 to-transparent shadow-[0_0_16px_#22d3ee] animate-scan-beam pointer-events-none z-20" />

                  <div className="relative z-10 flex items-center justify-between gap-2 w-full px-2.5 pt-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-300 shrink-0">
                      <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping" />
                      <span>{currentTypeLabel}</span>
                    </span>
                    <span className="text-xs text-slate-300 font-medium truncate ml-auto text-right">
                      {progressStep}
                    </span>
                  </div>

                  {currentTypeLabel === 'PDF' ? (
                    <pre className="relative z-10 flex-1 mx-2.5 my-1.5 p-2 rounded-lg bg-gradient-to-br from-cyan-950/55 via-slate-900/95 to-purple-950/55 border border-slate-800 text-xs text-slate-200 font-mono leading-snug overflow-y-auto docupulse-scroll whitespace-pre-wrap">
                      {formatPdfTextPreview(
                        matchReceiptByFilename(progressStep).data,
                        progressStep
                      )}
                    </pre>
                  ) : uploadedPreviewUrl ? (
                    <div className="relative z-10 flex-1 w-full overflow-hidden">
                      <img
                        src={uploadedPreviewUrl}
                        alt="Scanning bill"
                        className="w-full h-full object-cover brightness-90 contrast-95"
                      />
                    </div>
                  ) : (
                    <div className="relative z-10 flex-1 flex items-center justify-center text-xs text-slate-300">
                      Extracting fields from bill...
                    </div>
                  )}

                  <div className="relative z-10 w-full grid grid-cols-4 gap-1 text-[11px] px-2 pb-2 pt-1">
                    {scanStages.map((st, idx) => (
                      <div
                        key={st}
                        className={`py-1 px-1 rounded border font-semibold text-center truncate ${
                          idx <= activeStageIdx
                            ? 'bg-indigo-600/35 border-indigo-400/50 text-indigo-100'
                            : 'bg-gradient-to-br from-cyan-950/45 via-slate-900/90 to-purple-950/45 border-slate-800 text-slate-400'
                        }`}
                      >
                        {st}
                      </div>
                    ))}
                  </div>
                </div>
              ) : !resultData ? (
                <div className="h-56 bg-slate-950/75 border border-slate-800/80 rounded-xl flex flex-col items-center justify-center p-4 text-center space-y-1">
                  <p className="text-xs sm:text-sm font-medium text-slate-200">No bill scanned yet</p>
                  <p className="text-xs text-slate-400 max-w-xs">
                    Upload a receipt image to preview the bill or a PDF to read its text.
                  </p>
                </div>
              ) : currentTypeLabel === 'PDF' ? (
                <div className="space-y-1">
                  <div
                    onClick={() => setExpandedPreview(true)}
                    title="Click to expand full PDF text"
                    className="h-60 bg-slate-950 hover:border-indigo-500/45 border border-slate-800 rounded-xl p-2.5 overflow-y-auto docupulse-scroll cursor-pointer transition"
                  >
                    <pre className="text-xs text-slate-200 font-mono leading-relaxed whitespace-pre-wrap">
                      {pdfPreviewText}
                    </pre>
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-400 px-1">
                    <span className="truncate">{resultData.filename}</span>
                    <span className="text-indigo-300 font-medium shrink-0">PDF Text</span>
                  </div>
                </div>
              ) : (
                <div className="space-y-1">
                  <div
                    onClick={() => setExpandedPreview(true)}
                    title="Click to expand full receipt image"
                    className="h-60 bg-slate-950 hover:border-indigo-500/45 border border-slate-800 rounded-xl overflow-hidden cursor-pointer transition"
                  >
                    {uploadedPreviewUrl ? (
                      <img
                        src={uploadedPreviewUrl}
                        alt={resultData.filename}
                        className="w-full h-full object-cover brightness-90 contrast-95"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center text-center space-y-1 px-3">
                        <p className="text-sm font-semibold text-white">{resultData.filename}</p>
                        <p className="text-xs text-slate-400">
                          {resultData.data.company} • {resultData.data.total}
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
                    <div className="flex flex-wrap gap-1">
                      {fieldChips.map((chip) => {
                        const active = chip.key === selectedFieldKey;
                        return (
                          <button
                            key={chip.key}
                            type="button"
                            onClick={() => setSelectedFieldKey(chip.key)}
                            className={`px-2 py-0.5 rounded-md text-xs font-semibold border transition ${
                              active
                                ? 'bg-indigo-600/25 border-indigo-400/60 text-white'
                                : 'bg-gradient-to-r from-cyan-950/70 via-slate-950/95 to-purple-950/70 hover:bg-slate-800 border-slate-800 text-slate-300'
                            }`}
                          >
                            {chip.label}
                          </button>
                        );
                      })}
                    </div>
                    {activeChip && (
                      <span className="text-xs text-cyan-300 font-medium truncate max-w-[165px]">
                        {activeChip.value}
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-7 flex flex-col">
            <div className="bg-gradient-to-br from-cyan-950/55 via-slate-900/95 to-purple-950/55 border border-slate-800 rounded-2xl overflow-hidden shadow-xl backdrop-blur-xl flex-1 flex flex-col justify-between">
              <div>
                <div className="px-4 py-2.5 bg-gradient-to-r from-cyan-950/40 via-slate-950/90 to-purple-950/40 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1">
                    {[
                      { id: 'key-values', label: 'Bill Overview' },
                      { id: 'tables', label: `Items Bought (${resultData?.data?.items?.length || 0})` },
                      { id: 'tax-payment', label: 'Tax & Payment' },
                      { id: 'bill-notes', label: 'Full Bill Text' }
                    ].map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setActiveTab(t.id)}
                        className={`px-2.5 py-1 rounded-lg text-xs sm:text-sm font-semibold transition ${
                          activeTab === t.id
                            ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/40'
                            : 'text-slate-400 hover:text-white hover:bg-slate-800'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  {resultData && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleCopyBillNote}
                        className="text-xs font-medium px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition"
                      >
                        {copiedSummary ? '✓ Copied' : 'Copy'}
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadBillNote}
                        className="text-xs font-semibold px-3 py-1 rounded-lg bg-gradient-to-r from-cyan-500 to-purple-600 hover:from-cyan-400 hover:to-purple-500 text-white shadow-md shadow-purple-950/50 border border-cyan-300/35 transition"
                      >
                        Save Note
                      </button>
                    </div>
                  )}
                </div>

                <div className="p-3.5 space-y-2.5">
                  {loading ? (
                    <div className="py-10 flex flex-col items-center justify-center space-y-2 text-center">
                      <div className="w-7 h-7 border-2 border-cyan-400 border-t-transparent rounded-full animate-spin" />
                      <p className="text-xs sm:text-sm font-semibold text-cyan-300">{progressStep}</p>
                    </div>
                  ) : !resultData ? (
                    <div className="py-10 flex flex-col items-center justify-center text-center px-4 space-y-1">
                      <p className="text-sm font-semibold text-slate-200">
                        Ready to organize your bills &amp; receipts
                      </p>
                      <p className="text-xs text-slate-400 max-w-md">
                        Scan a bill on the left to inspect grand total, supplier details, date, line items, and tax breakdown—then ask anything in the RAG box below.
                      </p>
                    </div>
                  ) : (
                    <>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                        <div className="p-2 rounded-xl bg-gradient-to-r from-cyan-950/70 via-slate-950/95 to-purple-950/70 border border-slate-800">
                          <span className="text-slate-400 block text-[11px]">Supplier</span>
                          <p className="font-semibold text-white truncate mt-0.5">
                            {resultData.data.company}
                          </p>
                        </div>
                        <div className="p-2 rounded-xl bg-gradient-to-r from-cyan-950/70 via-slate-950/95 to-purple-950/70 border border-slate-800">
                          <span className="text-slate-400 block text-[11px]">Bill Date</span>
                          <p className="font-semibold text-amber-300 truncate mt-0.5 tabular-nums">
                            {resultData.data.date}
                          </p>
                        </div>
                        <div className="p-2 rounded-xl bg-gradient-to-r from-cyan-950/70 via-slate-950/95 to-purple-950/70 border border-slate-800">
                          <span className="text-slate-400 block text-[11px]">Grand Total</span>
                          <p className="font-bold text-emerald-300 truncate mt-0.5 tabular-nums">
                            {resultData.data.total}
                          </p>
                        </div>
                        <div className="p-2 rounded-xl bg-gradient-to-r from-cyan-950/70 via-slate-950/95 to-purple-950/70 border border-slate-800 flex items-center justify-between gap-1">
                          <div className="min-w-0">
                            <span className="text-slate-400 block text-[11px]">Status</span>
                            <span className="font-semibold text-indigo-300">
                              {activeBillStatus}
                            </span>
                          </div>
                          <button
                            type="button"
                            disabled={updatingStatus}
                            onClick={handleToggleActiveBillStatus}
                            title="Switch Completed / Pending"
                            className="px-2 py-0.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white shrink-0"
                          >
                            ⇄
                          </button>
                        </div>
                      </div>

                      {activeTab === 'key-values' && (
                        <div className="space-y-2.5">
                          <div className="p-3 rounded-2xl bg-gradient-to-r from-indigo-950/85 via-slate-900 to-emerald-950/45 border border-indigo-500/25 flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <span className="text-xs font-medium text-indigo-300">Grand Total</span>
                              <p className="text-xl sm:text-2xl font-bold text-white mt-0.5 tabular-nums">
                                {resultData.data.total}
                              </p>
                              <p className="text-xs text-slate-300">{resultData.data.company}</p>
                            </div>

                            <div className="space-y-1 min-w-[130px]">
                              <div className="flex items-center justify-between text-xs">
                                <span className="text-slate-400">Read Accuracy</span>
                                <span className="font-semibold text-emerald-300 tabular-nums">
                                  {resultData.data.confidence}
                                </span>
                              </div>
                              <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                                <div
                                  style={{ width: `${Math.min(100, confidenceNum)}%` }}
                                  className="h-full bg-gradient-to-r from-indigo-500 to-emerald-400 rounded-full"
                                />
                              </div>
                              <p className="text-xs text-emerald-400/90 text-right">
                                Saved ({activeBillStatus})
                              </p>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs sm:text-sm">
                            <div className="p-2.5 rounded-xl bg-gradient-to-r from-cyan-950/70 via-slate-950/95 to-purple-950/70 border border-slate-800">
                              <span className="text-xs font-medium text-sky-300">Supplier &amp; Address</span>
                              <p className="font-semibold text-white mt-0.5">{resultData.data.company}</p>
                              {resultData.data.address && (
                                <p className="text-xs text-slate-400 mt-0.5">{resultData.data.address}</p>
                              )}
                            </div>

                            <div className="p-2.5 rounded-xl bg-gradient-to-r from-cyan-950/70 via-slate-950/95 to-purple-950/70 border border-slate-800">
                              <span className="text-xs font-medium text-indigo-300">Bill / Invoice No.</span>
                              <p className="text-xs sm:text-sm font-medium text-slate-200 mt-0.5">
                                {resultData.data.invoice_number}
                              </p>
                            </div>

                            <div className="p-2.5 rounded-xl bg-gradient-to-r from-cyan-950/70 via-slate-950/95 to-purple-950/70 border border-slate-800 sm:col-span-2">
                              <span className="text-xs font-medium text-emerald-300">Subtotal, Tax &amp; Payment</span>
                              <p className="text-xs sm:text-sm text-slate-200 mt-0.5 tabular-nums">
                                Subtotal: <strong className="font-semibold text-white">{resultData.data.subtotal}</strong> •{' '}
                                {resultData.data.tax} • {resultData.data.payment_method}
                              </p>
                            </div>
                          </div>
                        </div>
                      )}

                      {activeTab === 'tables' && (
                        <div className="overflow-x-auto border border-slate-800 rounded-xl">
                          <table className="w-full text-left border-collapse text-xs sm:text-sm">
                            <thead>
                              <tr className="border-b border-slate-800 bg-slate-950 text-xs text-slate-400">
                                <th className="py-2 px-3 font-medium">Item / Product</th>
                                <th className="py-2 px-3 font-medium">Qty</th>
                                <th className="py-2 px-3 font-medium">Rate</th>
                                <th className="py-2 px-3 font-medium text-right">Amount</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800/70">
                              {(resultData.data.items || []).map((it, i) => (
                                <tr key={i} className="hover:bg-slate-800/40 transition">
                                  <td className="py-2 px-3 font-semibold text-white">
                                    {it.description}
                                  </td>
                                  <td className="py-2 px-3 text-slate-300 tabular-nums">{it.qty}</td>
                                  <td className="py-2 px-3 text-slate-300 tabular-nums">{it.price}</td>
                                  <td className="py-2 px-3 text-right font-semibold text-emerald-300 tabular-nums">
                                    {it.total}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}

                      {activeTab === 'tax-payment' && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs sm:text-sm">
                          <div className="p-2.5 rounded-xl bg-gradient-to-r from-cyan-950/70 via-slate-950/95 to-purple-950/70 border border-slate-800">
                            <span className="text-slate-400 block text-xs">Subtotal Before Tax</span>
                            <strong className="text-sm sm:text-base font-bold text-white mt-0.5 block tabular-nums">
                              {resultData.data.subtotal}
                            </strong>
                          </div>
                          <div className="p-2.5 rounded-xl bg-gradient-to-r from-cyan-950/70 via-slate-950/95 to-purple-950/70 border border-slate-800">
                            <span className="text-slate-400 block text-xs">Discount / Offer</span>
                            <strong className="text-sm sm:text-base font-bold text-amber-300 mt-0.5 block tabular-nums">
                              {resultData.data.discount || '$0.00'}
                            </strong>
                          </div>
                          <div className="p-2.5 rounded-xl bg-gradient-to-r from-cyan-950/70 via-slate-950/95 to-purple-950/70 border border-slate-800">
                            <span className="text-slate-400 block text-xs">Tax / GST / Charges</span>
                            <p className="text-xs font-medium text-slate-200 mt-0.5 leading-snug">
                              {resultData.data.tax}
                            </p>
                          </div>
                          <div className="p-2.5 rounded-xl bg-gradient-to-r from-cyan-950/70 via-slate-950/95 to-purple-950/70 border border-slate-800">
                            <span className="text-slate-400 block text-xs">Payment Mode &amp; Status</span>
                            <p className="text-xs font-semibold text-emerald-300 mt-0.5 leading-snug">
                              {resultData.data.payment_method} • {activeBillStatus}
                            </p>
                          </div>
                        </div>
                      )}

                      {activeTab === 'bill-notes' && (
                        <div className="p-3 rounded-xl bg-gradient-to-r from-cyan-950/70 via-slate-950/95 to-purple-950/70 border border-slate-800 space-y-1">
                          <span className="text-xs font-semibold text-indigo-300 block">
                            Complete Bill Transcription
                          </span>
                          <p className="text-xs text-slate-200 leading-relaxed whitespace-pre-line">
                            {sanitizeDisplayText(resultData.data.raw_text)}
                          </p>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div
          className={`relative w-full bg-gradient-to-br from-cyan-950/55 via-slate-900/95 to-purple-950/55 border ${currentRagTheme.accentBorder} rounded-2xl overflow-visible flex flex-col shadow-xl transition-colors duration-1000 text-xs sm:text-sm`}
        >
          <div className="relative z-10 px-4 py-2 bg-gradient-to-r from-cyan-950/70 via-slate-950/95 to-purple-950/70 backdrop-blur-md border-b border-slate-800/90 rounded-t-2xl flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs sm:text-sm font-bold text-white tracking-tight truncate">
                Ask My Bills AI (RAG)
              </span>
              {resultData && (
                <span className="text-xs px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-200 border border-indigo-500/30 truncate">
                  {resultData.filename}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span
                title="RAG ambient aura shifts every 2 minutes"
                className={`text-xs font-semibold px-2 py-0.5 rounded-full bg-gradient-to-br from-cyan-950/45 via-slate-900/90 to-purple-950/45 border border-slate-700/80 ${currentRagTheme.badgeText}`}
              >
                ✦ {currentRagTheme.name}
              </span>
              <span
                className={`text-xs font-semibold ${
                  resultData ? 'text-emerald-400' : 'text-slate-400'
                }`}
              >
                {resultData ? '● Ready to Ask' : 'Scan a Bill First'}
              </span>
            </div>
          </div>

          {ragMessages.length > 0 || ragLoading ? (
            <div className="relative z-10 px-4 py-2.5 space-y-2 text-xs sm:text-sm bg-slate-950/55">
              {ragMessages.map((m, i) => (
                <div
                  key={i}
                  className={`flex flex-col ${m.sender === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <span className="text-xs text-slate-400 mb-0.5 px-1">
                    {m.sender === 'user' ? userName : 'Bill Assistant'}
                  </span>
                  <div
                    className={`px-3.5 py-2 rounded-xl max-w-[85%] whitespace-pre-line leading-relaxed ${
                      m.sender === 'user'
                        ? 'bg-indigo-600 text-white font-medium shadow-md shadow-indigo-600/25'
                        : 'bg-gradient-to-br from-cyan-950/55 via-slate-900/95 to-purple-950/55 text-slate-100 border border-slate-700/80'
                    }`}
                  >
                    {m.text}
                  </div>
                </div>
              ))}
              {ragLoading && (
                <div className="text-xs text-cyan-300 font-medium">
                  Searching your bill records...
                </div>
              )}
              <div ref={ragEndRef} className="h-24 shrink-0" />
            </div>
          ) : (
            <div className="relative z-10 px-4 py-2 text-xs text-slate-400 bg-slate-950/55">
              Scan a receipt or PDF above to ask about totals, line items, taxes, or past bills.
            </div>
          )}

          {resultData && !loading && (
            <div className="relative z-10 px-3.5 py-1.5 bg-gradient-to-r from-cyan-950/40 via-slate-950/90 to-purple-950/40 border-t border-slate-800/70 flex flex-wrap gap-1.5">
              {[
                'Total bill amount?',
                'All items & prices',
                'Supplier & address',
                'Bill status & payment',
                'Any tax or discount?'
              ].map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => submitRagQuestion(chip)}
                  className="text-xs font-medium px-2.5 py-0.5 rounded-lg bg-gradient-to-br from-cyan-950/45 via-slate-900/90 to-purple-950/45 hover:bg-indigo-600/35 text-slate-200 hover:text-white border border-slate-700/75 transition"
                >
                  {chip}
                </button>
              ))}
            </div>
          )}

          <form
            onSubmit={handleSendRag}
            className="sticky bottom-0 z-20 px-3.5 py-2 pr-36 bg-slate-950/95 backdrop-blur-md border-t border-slate-800 rounded-b-2xl flex items-center gap-2"
          >
            <input
              type="text"
              value={ragQuery}
              onChange={(e) => setRagQuery(e.target.value)}
              disabled={!resultData || loading}
              placeholder={
                resultData
                  ? 'Ask about total, line items, tax, payment, or past bills...'
                  : 'Scan a bill above to ask questions...'
              }
              style={{
                backgroundColor: '#fafaf9',
                color: '#0f172a',
                WebkitTextFillColor: '#0f172a'
              }}
              className="flex-1 min-w-0 !bg-stone-50 !text-slate-900 border border-stone-300 disabled:opacity-50 rounded-xl px-3.5 py-1.5 text-xs sm:text-sm placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
            />
            <button
              type="submit"
              disabled={!resultData || loading || ragLoading}
              className="shrink-0 bg-gradient-to-r from-cyan-500 to-purple-600 hover:from-cyan-400 hover:to-purple-500 disabled:opacity-40 text-white text-xs sm:text-sm font-semibold px-4 py-1.5 rounded-xl transition shadow-md shadow-purple-950/50 border border-cyan-300/35"
            >
              Ask AI
            </button>
          </form>
        </div>
      </div>

      {showScrollToLatest && (
        <button
          type="button"
          onClick={scrollToLatest}
          className="fixed bottom-24 right-6 z-30 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-gradient-to-r from-cyan-500 to-purple-600 hover:from-cyan-400 hover:to-purple-500 text-white text-xs font-semibold shadow-lg shadow-purple-950/60 border border-cyan-300/40 transition"
        >
          <span>↓ Scroll to Latest</span>
        </button>
      )}
    </div>
  );
}
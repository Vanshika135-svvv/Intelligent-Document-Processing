import React, { useState, useEffect, useMemo } from 'react';
import QRCode from 'qrcode';
import axios from 'axios';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

const PUBLIC_API_BASE =
  process.env.REACT_APP_API_URL || 'http://localhost:5000';

const GRADIENT_PRIMARY_BTN =
  'bg-gradient-to-r from-cyan-500 to-purple-600 hover:from-cyan-400 hover:to-purple-500 text-white shadow-md shadow-purple-950/50 border border-cyan-300/35 transition';

function buildFilterFingerprint({
  count,
  supplierFilter,
  fileTypeFilter,
  statusFilter,
  sortBy,
  searchQuery
}) {
  const cleanSearch = (searchQuery || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);

  const parts = [
    'DP',
    String(count).padStart(2, '0'),
    supplierFilter === 'ALL'
      ? 'ALLV'
      : supplierFilter.replace(/[^A-Z0-9]/gi, '').slice(0, 4).toUpperCase(),
    fileTypeFilter === 'ALL' ? 'ALLF' : fileTypeFilter.slice(0, 3).toUpperCase(),
    statusFilter === 'ALL' ? 'ALLS' : statusFilter.slice(0, 3).toUpperCase(),
    sortBy === 'NEWEST' ? 'NEW' : sortBy === 'AMOUNT_HIGH' ? 'HI' : 'LO',
    cleanSearch || 'ANY'
  ];

  return parts.join('-');
}

function buildFilteredBillText({
  codeText,
  userName = 'Merchant User',
  filteredDocs = []
}) {
  const topBills = filteredDocs.slice(0, 4);
  const lines = [
    `${codeText} | ${String(userName).slice(0, 16)}`,
    `Filtered: ${filteredDocs.length} bill(s)`,
    ...topBills.map(
      (d, idx) =>
        `${idx + 1}. ${String(d.name || 'Bill').slice(0, 15)} | ${d.total || '—'} | ${
          d.status || 'Completed'
        }`
    )
  ];

  if (filteredDocs.length > topBills.length) {
    lines.push(`+${filteredDocs.length - topBills.length} more in PDF`);
  }

  return lines.join('\n');
}

function hashCodeString(str) {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function generateBarcodeBars(codeStr) {
  const bars = [];
  const seed = hashCodeString(codeStr);

  bars.push({ w: 3, gap: 2.5 });
  bars.push({ w: 2.5, gap: 3.5 });

  for (let i = 0; i < 36; i += 1) {
    const bits = (seed >>> (i % 24)) & 0xff;
    const isWide = (bits + i) % 3 === 0;
    const isWideGap = (bits * 7 + i) % 4 === 0;
    bars.push({
      w: isWide ? 4.5 : 2,
      gap: isWideGap ? 4 : 2.5
    });
  }

  bars.push({ w: 3, gap: 2.5 });
  bars.push({ w: 2.5, gap: 0 });

  return bars;
}

export default function FilteredPdfBarcode({
  filteredDocs = [],
  totalCount = 0,
  userName = 'Merchant User',
  supplierFilter = 'ALL',
  fileTypeFilter = 'ALL',
  statusFilter = 'ALL',
  sortBy = 'NEWEST',
  searchQuery = '',
  onDownloadPdf
}) {
  const [mode, setMode] = useState('qrcode');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copiedText, setCopiedText] = useState(false);
  const [saving, setSaving] = useState(false);
  const [livePdfUrl, setLivePdfUrl] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const filteredCount = filteredDocs.length;

  const codeText = useMemo(
    () =>
      buildFilterFingerprint({
        count: filteredCount,
        supplierFilter,
        fileTypeFilter,
        statusFilter,
        sortBy,
        searchQuery
      }),
    [filteredCount, supplierFilter, fileTypeFilter, statusFilter, sortBy, searchQuery]
  );

  const qrBillText = useMemo(
    () =>
      buildFilteredBillText({
        codeText,
        userName,
        filteredDocs
      }),
    [codeText, userName, filteredDocs]
  );

  useEffect(() => {
    setLivePdfUrl('');
    setErrorMsg('');
  }, [codeText]);

  const qrPayload = livePdfUrl || qrBillText;

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(qrPayload, {
      errorCorrectionLevel: livePdfUrl ? 'M' : 'L',
      margin: 4,
      width: 360,
      color: {
        dark: '#000000',
        light: '#ffffff'
      }
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });

    return () => {
      active = false;
    };
  }, [qrPayload, livePdfUrl]);

  const bars = useMemo(() => generateBarcodeBars(codeText), [codeText]);
  const totalBarWidth = useMemo(
    () => bars.reduce((acc, b) => acc + b.w + b.gap, 0) + 16,
    [bars]
  );

  let cursorX = 8;

  const buildFilteredPdfBase64 = () => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();

    doc.setFillColor(30, 27, 75);
    doc.rect(0, 0, pageWidth, 95, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.text('DocuPulse AI — Filtered Bill Statement', 40, 48);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(203, 213, 225);
    doc.text(
      `Generated by: ${userName}   |   Bills: ${filteredCount} of ${totalCount}   |   Code: ${codeText}`,
      40,
      70
    );

    const rows =
      filteredDocs.length > 0
        ? filteredDocs.map((item, idx) => [
            `#${idx + 1}`,
            item.name || '—',
            item.vendor || '—',
            item.status || 'Completed',
            item.date || '—',
            String(item.total || '—').replace('₹', 'Rs. ')
          ])
        : [['—', 'No bills in current filter', '—', '—', '—', '—']];

    autoTable(doc, {
      startY: 115,
      margin: { left: 40, right: 40 },
      head: [['#', 'Bill / PDF', 'Supplier', 'Status', 'Date', 'Amount']],
      body: rows,
      theme: 'grid',
      headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255] }
    });

    return doc.output('datauristring');
  };

  const handleSaveAndGenerateQr = async () => {
    setSaving(true);
    setErrorMsg('');
    try {
      const pdfBase64 = buildFilteredPdfBase64();
      const fileName = `DocuPulse_${codeText}.pdf`;

      const res = await axios.post(`${PUBLIC_API_BASE}/api/shared-pdfs`, {
        fileName,
        pdfBase64,
        createdBy: userName,
        billCount: filteredCount
      });

      const url = `${PUBLIC_API_BASE}/api/shared-pdfs/${res.data.id}`;
      setLivePdfUrl(url);
      setMode('qrcode');
    } catch {
      setErrorMsg('Could not save PDF to MongoDB. Check that your server is running.');
    } finally {
      setSaving(false);
    }
  };

  const handleCopySummaryText = () => {
    navigator.clipboard?.writeText(qrBillText);
    setCopiedText(true);
    setTimeout(() => setCopiedText(false), 1500);
  };

  const handleCopyLiveLink = () => {
    if (!livePdfUrl) return;
    navigator.clipboard?.writeText(livePdfUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1500);
  };

  const handleCodeClick = () => {
    if (livePdfUrl) {
      window.open(livePdfUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    onDownloadPdf?.();
  };

  return (
    <div className="bg-slate-950/95 border border-indigo-500/35 rounded-2xl p-3 flex flex-wrap items-center gap-3.5 shadow-lg max-w-full">
      <div className="flex flex-col gap-1.5 shrink-0 text-xs">
        <button
          type="button"
          onClick={() => setMode('qrcode')}
          className={`px-2.5 py-1 rounded-lg font-semibold border transition ${
            mode === 'qrcode'
              ? 'bg-indigo-600 text-white border-indigo-400/50'
              : 'bg-slate-900 text-slate-400 hover:text-white border-slate-800'
          }`}
        >
          QR Code
        </button>
        <button
          type="button"
          onClick={() => setMode('barcode')}
          className={`px-2.5 py-1 rounded-lg font-semibold border transition ${
            mode === 'barcode'
              ? 'bg-indigo-600 text-white border-indigo-400/50'
              : 'bg-slate-900 text-slate-400 hover:text-white border-slate-800'
          }`}
        >
          Barcode
        </button>
      </div>

      <div
        onClick={handleCodeClick}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleCodeClick();
          }
        }}
        title={livePdfUrl ? 'Click to open live PDF or scan with phone' : 'Click to download filtered PDF'}
        className="bg-white rounded-xl p-2.5 shrink-0 flex flex-col items-center justify-center shadow-inner cursor-pointer hover:ring-2 hover:ring-cyan-400 transition"
      >
        {mode === 'qrcode' ? (
          qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`QR Code for ${codeText}`}
              className="w-36 h-36 object-contain rounded select-none"
            />
          ) : (
            <div className="w-36 h-36 flex items-center justify-center text-xs text-slate-700 font-mono">
              Generating QR...
            </div>
          )
        ) : (
          <svg
            width="240"
            height="56"
            viewBox={`0 0 ${totalBarWidth} 56`}
            className="block"
            aria-label={`Barcode ${codeText}`}
          >
            {bars.map((b, idx) => {
              const x = cursorX;
              cursorX += b.w + b.gap;
              return (
                <rect
                  key={idx}
                  x={x}
                  y={2}
                  width={b.w}
                  height={50}
                  rx={0.7}
                  fill="#000000"
                />
              );
            })}
          </svg>
        )}
        <span className="text-[11px] font-mono font-bold text-slate-950 tracking-wider mt-1 leading-none">
          {livePdfUrl ? 'LIVE PDF QR' : codeText}
        </span>
      </div>

      <div className="min-w-[200px] flex-1 space-y-1.5">
        <span className="text-xs sm:text-sm font-bold text-white block">
          {mode === 'qrcode' ? 'Filtered Bill QR Code' : 'Filtered Statement Barcode'}
        </span>
        <span className="text-xs text-slate-400 block tabular-nums">
          {filteredCount} of {totalCount} filtered bills
        </span>

        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveAndGenerateQr}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold disabled:opacity-50 ${GRADIENT_PRIMARY_BTN}`}
          >
            <span>{saving ? 'Saving to MongoDB...' : 'Save & Generate Live QR'}</span>
          </button>

          <button
            type="button"
            onClick={onDownloadPdf}
            className="px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700/80 text-xs font-semibold transition"
          >
            ⬇ Download PDF
          </button>

          <button
            type="button"
            onClick={handleCopySummaryText}
            className="px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-cyan-300 border border-slate-700/80 text-xs font-semibold transition"
          >
            {copiedText ? '✓ Copied' : 'Copy Summary'}
          </button>

          {livePdfUrl && (
            <button
              type="button"
              onClick={handleCopyLiveLink}
              className="px-2.5 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-xs font-semibold transition"
            >
              {copiedLink ? '✓ Link Copied' : 'Copy PDF Link'}
            </button>
          )}
        </div>

        {livePdfUrl && (
          <p className="text-[11px] text-emerald-300 truncate max-w-xs">
            Live QR ready: {livePdfUrl}
          </p>
        )}
        {errorMsg && <p className="text-[11px] text-rose-400">{errorMsg}</p>}
      </div>
    </div>
  );
}
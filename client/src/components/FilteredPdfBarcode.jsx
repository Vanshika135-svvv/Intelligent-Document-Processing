import React, { useState, useEffect, useMemo } from 'react';
import QRCode from 'qrcode';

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
  const [mode, setMode] = useState('qrcode'); // 'qrcode' | 'barcode'
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copiedText, setCopiedText] = useState(false);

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
    let active = true;
    QRCode.toDataURL(qrBillText, {
      errorCorrectionLevel: 'L',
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
  }, [qrBillText]);

  const bars = useMemo(() => generateBarcodeBars(codeText), [codeText]);
  const totalBarWidth = useMemo(
    () => bars.reduce((acc, b) => acc + b.w + b.gap, 0) + 16,
    [bars]
  );

  let cursorX = 8;

  const handleCopySummaryText = () => {
    navigator.clipboard?.writeText(qrBillText);
    setCopiedText(true);
    setTimeout(() => setCopiedText(false), 1500);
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
        onClick={onDownloadPdf}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onDownloadPdf?.();
          }
        }}
        title="Click to download filtered PDF"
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
          {codeText}
        </span>
      </div>

      <div className="min-w-[180px] flex-1 space-y-1.5">
        <span className="text-xs sm:text-sm font-bold text-white block">
          {mode === 'qrcode' ? 'Filtered Bill QR Code' : 'Filtered Statement Barcode'}
        </span>
        <span className="text-xs text-slate-400 block tabular-nums">
          {filteredCount} of {totalCount} filtered bills
        </span>

        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <button
            type="button"
            onClick={onDownloadPdf}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold ${GRADIENT_PRIMARY_BTN}`}
          >
            <span>⬇ Download Filtered PDF</span>
          </button>

          <button
            type="button"
            onClick={handleCopySummaryText}
            className="px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-cyan-300 border border-slate-700/80 text-xs font-semibold transition"
          >
            {copiedText ? '✓ Copied' : 'Copy Summary'}
          </button>
        </div>
      </div>
    </div>
  );
}
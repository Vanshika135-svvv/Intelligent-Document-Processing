import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import axios from 'axios';

const API_BASE = 'http://localhost:5000';

const GRADIENT_PRIMARY_BTN =
  'bg-gradient-to-r from-cyan-500 to-purple-600 hover:from-cyan-400 hover:to-purple-500 text-white shadow-md shadow-purple-950/50 border border-cyan-300/35 transition';

function parseAmountValue(rawTotal) {
  if (typeof rawTotal === 'number') return Number.isNaN(rawTotal) ? 0 : rawTotal;
  if (!rawTotal) return 0;
  const cleaned = String(rawTotal).replace(/[^0-9.]/g, '');
  const val = parseFloat(cleaned);
  return Number.isNaN(val) ? 0 : val;
}

function parseComparableDate(doc) {
  const candidates = [doc?.date, doc?.uploadDate, doc?.createdAt].filter(Boolean);
  for (const raw of candidates) {
    const str = String(raw).trim();
    const direct = new Date(str);
    if (!Number.isNaN(direct.getTime())) return direct;

    const dmy = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})/);
    if (dmy) {
      const day = parseInt(dmy[1], 10);
      const month = parseInt(dmy[2], 10) - 1;
      const year = dmy[3].length === 2 ? 2000 + parseInt(dmy[3], 10) : parseInt(dmy[3], 10);
      const parsed = new Date(year, month, day);
      if (!Number.isNaN(parsed.getTime())) return parsed;
    }
  }
  return null;
}

function toDayStart(dateInputStr) {
  if (!dateInputStr) return null;
  const parts = String(dateInputStr).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  return new Date(parts[0], parts[1] - 1, parts[2], 0, 0, 0, 0);
}

function toDayEnd(dateInputStr) {
  if (!dateInputStr) return null;
  const parts = String(dateInputStr).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  return new Date(parts[0], parts[1] - 1, parts[2], 23, 59, 59, 999);
}

function normalizeDocStatus(rawStatus) {
  return String(rawStatus || '').trim().toLowerCase() === 'pending'
    ? 'Pending'
    : 'Completed';
}

function sanitizeAnswerText(text = '') {
  return String(text)
    .replace(/Â§|â€˜|â€™|â€œ|â€\x9d|â€¢|â€“|â€”|Ã—/g, ' ')
    .replace(/['!:[\]{}()<>]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function buildMultiBillAnswer(question, targetDocs) {
  const q = question.toLowerCase().trim();

  if (!targetDocs || targetDocs.length === 0) {
    return 'No receipts or PDFs match your current selection or filters. Adjust the status, date, or bill selection and try again.';
  }

  const totalSum = targetDocs.reduce((acc, d) => acc + parseAmountValue(d.total), 0);
  const completedCount = targetDocs.filter(
    (d) => normalizeDocStatus(d.status) === 'Completed'
  ).length;
  const pendingCount = targetDocs.length - completedCount;

  if (
    q.includes('total') ||
    q.includes('spend') ||
    q.includes('spent') ||
    q.includes('amount') ||
    q.includes('sum')
  ) {
    const breakdown = targetDocs
      .map(
        (d) =>
          `• ${d.name} (${d.vendor || 'Supplier'} • ${d.date || '—'}): ${d.total || '—'}`
      )
      .join('\n');
    return [
      `Combined total across ${targetDocs.length} selected bill(s): ${totalSum.toFixed(2)}`,
      `Status breakdown: ${completedCount} Completed • ${pendingCount} Pending`,
      '',
      breakdown
    ].join('\n');
  }

  if (q.includes('vendor') || q.includes('supplier') || q.includes('merchant') || q.includes('shop')) {
    const vendors = Array.from(
      new Set(targetDocs.map((d) => d.vendor).filter(Boolean))
    );
    return vendors.length > 0
      ? `Suppliers across ${targetDocs.length} selected bill(s):\n${vendors
          .map((v) => `• ${v}`)
          .join('\n')}`
      : 'No supplier names were recorded on the selected bills.';
  }

  if (q.includes('status') || q.includes('pending') || q.includes('completed')) {
    const lines = targetDocs.map(
      (d) =>
        `• ${d.name} (${d.vendor || 'Supplier'}) — ${normalizeDocStatus(d.status)} (${d.total || '—'})`
    );
    return `Bill Status Summary (${completedCount} Completed, ${pendingCount} Pending):\n${lines.join('\n')}`;
  }

  if (q.includes('compare') || q.includes('highest') || q.includes('lowest') || q.includes('list')) {
    const sorted = [...targetDocs].sort(
      (a, b) => parseAmountValue(b.total) - parseAmountValue(a.total)
    );
    return `Selected Bills Ranked by Amount (${sorted.length}):\n${sorted
      .map(
        (d, idx) =>
          `${idx + 1}. ${d.name} — ${d.vendor || 'Supplier'} | ${d.date || '—'} | ${d.total || '—'} [${normalizeDocStatus(d.status)}]`
      )
      .join('\n')}`;
  }

  const keywords = q.split(/\W+/).filter((w) => w.length > 2);
  const matchingDocs = targetDocs.filter((d) => {
    const hay = `${d.name || ''} ${d.vendor || ''} ${d.date || ''} ${d.total || ''} ${d.status || ''}`.toLowerCase();
    return keywords.some((kw) => hay.includes(kw));
  });

  if (matchingDocs.length > 0) {
    return `Found ${matchingDocs.length} matching bill(s):\n${matchingDocs
      .map(
        (d) =>
          `• ${d.name} (${d.vendor || 'Supplier'}) — Date: ${d.date || '—'} | Total: ${d.total || '—'} | Status: ${normalizeDocStatus(d.status)}`
      )
      .join('\n')}`;
  }

  return `Queried ${targetDocs.length} selected bill(s) (Total: ${totalSum.toFixed(2)}). Ask about combined total spend, suppliers, Completed vs Pending bills, or highest/lowest receipts.`;
}

export default function MultiBillRagRoom({
  documents = [],
  userName = 'Merchant User'
}) {
  const [selectedIds, setSelectedIds] = useState([]);
  const [docSearch, setDocSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [prompt, setPrompt] = useState('');
  const [sending, setSending] = useState(false);
  const [showScrollToLatest, setShowScrollToLatest] = useState(false);
  const [messages, setMessages] = useState(() => [
    {
      role: 'assistant',
      text: `Welcome to the Multi-Receipt RAG Room. Filter bills by status or date range, select one or more receipts/PDFs, and ask cross-bill questions.`
    }
  ]);

  const containerRef = useRef(null);
  const messagesEndRef = useRef(null);

  const scrollToLatest = useCallback(() => {
    requestAnimationFrame(() => {
      messagesEndRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'end'
      });
    });
  }, []);

  const updateScrollButtonState = useCallback(() => {
    const el = containerRef.current;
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
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    const scrollParent = el?.closest('main') || null;
    const target = scrollParent || window;

    target.addEventListener('scroll', updateScrollButtonState, { passive: true });
    updateScrollButtonState();

    return () => {
      target.removeEventListener('scroll', updateScrollButtonState);
    };
  }, [updateScrollButtonState, messages.length]);

  useEffect(() => {
    setSelectedIds((prev) => {
      const validSet = new Set(documents.map((d) => d._id || d.id));
      const kept = prev.filter((id) => validSet.has(id));
      if (kept.length > 0) return kept;
      return documents.map((d) => d._id || d.id);
    });
  }, [documents]);

  useEffect(() => {
    scrollToLatest();
  }, [messages, sending, scrollToLatest]);

  const hasActiveFilters =
    docSearch.trim() !== '' || statusFilter !== 'ALL' || fromDate !== '' || toDate !== '';

  const filteredPickerDocs = useMemo(() => {
    const q = docSearch.trim().toLowerCase();
    const startBound = toDayStart(fromDate);
    const endBound = toDayEnd(toDate);

    return documents.filter((d) => {
      const docStatus = normalizeDocStatus(d.status);
      if (statusFilter !== 'ALL' && docStatus !== statusFilter) {
        return false;
      }

      if (startBound || endBound) {
        const parsedDate = parseComparableDate(d);
        if (!parsedDate) return false;
        if (startBound && parsedDate < startBound) return false;
        if (endBound && parsedDate > endBound) return false;
      }

      if (!q) return true;
      return `${d.name || ''} ${d.vendor || ''} ${d.total || ''} ${d.date || ''} ${docStatus}`
        .toLowerCase()
        .includes(q);
    });
  }, [documents, docSearch, statusFilter, fromDate, toDate]);

  const activeContextDocs = useMemo(() => {
    if (selectedIds.length === 0) {
      return hasActiveFilters ? filteredPickerDocs : documents;
    }
    const set = new Set(selectedIds);
    return documents.filter((d) => set.has(d._id || d.id));
  }, [documents, selectedIds, hasActiveFilters, filteredPickerDocs]);

  const toggleDocSelection = (docId) => {
    setSelectedIds((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
    );
  };

  const handleSelectFiltered = () => {
    const targetList = hasActiveFilters ? filteredPickerDocs : documents;
    setSelectedIds(targetList.map((d) => d._id || d.id));
  };

  const handleClearSelection = () => {
    setSelectedIds([]);
  };

  const handleResetFilters = () => {
    setDocSearch('');
    setStatusFilter('ALL');
    setFromDate('');
    setToDate('');
  };

  const sendMultiRagQuestion = async (questionText) => {
    const cleanQ = questionText.trim();
    if (!cleanQ || sending) return;

    setMessages((prev) => [...prev, { role: 'user', text: cleanQ }]);
    setPrompt('');
    setSending(true);

    const fallback = buildMultiBillAnswer(cleanQ, activeContextDocs);

    try {
      const token = localStorage.getItem('idp_token');
      const headers = {};
      if (token) headers.Authorization = `Bearer ${token}`;

      const res = await axios.post(
        `${API_BASE}/api/documents/rag-query`,
        {
          question: cleanQ,
          multiDocument: true,
          filters: {
            status: statusFilter,
            fromDate: fromDate || null,
            toDate: toDate || null
          },
          documentIds: activeContextDocs.map((d) => d._id || d.id),
          document_context: JSON.stringify(
            activeContextDocs.map((d) => ({
              id: d._id || d.id,
              name: d.name,
              vendor: d.vendor,
              date: d.date,
              total: d.total,
              status: normalizeDocStatus(d.status)
            }))
          )
        },
        { headers, timeout: 20000 }
      );

      const rawAns = String(res.data?.answer || '').trim();
      const looksNoisy =
        !rawAns || /Â§|â€˜|â€™|â€œ|â€¢|!:\)|bg\s+discount|gs\s+tax/i.test(rawAns);
      const finalText = looksNoisy ? fallback : sanitizeAnswerText(rawAns);

      setMessages((prev) => [...prev, { role: 'assistant', text: finalText }]);
    } catch {
      setMessages((prev) => [...prev, { role: 'assistant', text: fallback }]);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendMultiRagQuestion(prompt);
  };

  const quickPrompts = [
    'Total spend across selected bills?',
    'Compare highest & lowest bills',
    'List all suppliers',
    'Completed vs Pending bills'
  ];

  return (
    <div
      ref={containerRef}
      className="relative min-h-[calc(100vh-4rem)] flex flex-col gap-4 pb-24 text-xs sm:text-sm"
    >
      {/* Top Chat Room Header */}
      <div className="bg-gradient-to-br from-cyan-950/55 via-slate-900/95 to-purple-950/55 border border-slate-800 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-lg backdrop-blur-xl">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <h1 className="text-base sm:text-xl font-bold text-white tracking-tight">
            Ask My Bills (Multi-Receipt RAG)
          </h1>
          <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
            {activeContextDocs.length} of {documents.length} bills in context
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="text-xs font-semibold px-3 py-1 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 transition"
            >
              Reset Filters
            </button>
          )}
          <button
            type="button"
            onClick={handleSelectFiltered}
            className="text-xs font-semibold px-3 py-1 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition"
          >
            {hasActiveFilters ? `Select Filtered (${filteredPickerDocs.length})` : 'Select All'}
          </button>
          <button
            type="button"
            onClick={handleClearSelection}
            className="text-xs font-semibold px-3 py-1 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition"
          >
            Clear
          </button>
        </div>
      </div>

      {/* Full-Height Split RAG Chat Room */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 flex-1 items-stretch">
        {/* Left: Status, Date & Search Filters + Receipt Selector */}
        <div className="lg:col-span-4 bg-gradient-to-br from-cyan-950/55 via-slate-900/95 to-purple-950/55 border border-slate-800 rounded-2xl p-3.5 flex flex-col gap-3 shadow-xl">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs sm:text-sm font-semibold text-white">
                Receipts &amp; PDFs ({filteredPickerDocs.length})
              </h2>
              <span className="text-[11px] text-cyan-300 font-medium">
                Status &amp; Date Filter
              </span>
            </div>

            {/* Status Filter Pills */}
            <div className="flex items-center justify-between gap-2 bg-gradient-to-r from-cyan-950/70 via-slate-950/95 to-purple-950/70 border border-slate-800 rounded-xl p-1 text-xs">
              {['ALL', 'Completed', 'Pending'].map((st) => {
                const active = statusFilter === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`flex-1 py-1 px-2 rounded-lg font-semibold transition ${
                      active
                        ? st === 'Pending'
                          ? 'bg-amber-500/25 text-amber-300 border border-amber-500/40'
                          : st === 'Completed'
                          ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-500/40'
                          : 'bg-indigo-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {st === 'ALL' ? 'All' : st}
                  </button>
                );
              })}
            </div>

            {/* Date Range Inputs */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="space-y-1">
                <label className="text-[11px] text-slate-400 block">From Date</label>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  style={{
                    backgroundColor: '#fafaf9',
                    color: '#0f172a',
                    WebkitTextFillColor: '#0f172a'
                  }}
                  className="w-full !bg-stone-50 !text-slate-900 border border-stone-300 rounded-xl px-2.5 py-1.5 text-xs focus:outline-none focus:border-indigo-500"

                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-slate-400 block">To Date</label>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  style={{
                    backgroundColor: '#fafaf9',
                    color: '#0f172a',
                    WebkitTextFillColor: '#0f172a'
                  }}
                  className="w-full !bg-stone-50 !text-slate-900 border border-stone-300 rounded-xl px-2.5 py-1.5 text-xs focus:outline-none focus:border-indigo-500"

                />
              </div>
            </div>

            {/* Keyword Filter */}
            <input
              type="text"
              value={docSearch}
              onChange={(e) => setDocSearch(e.target.value)}
              placeholder="Filter receipts or suppliers..."
              style={{
                backgroundColor: '#0f172a',
                color: '#f1f5f9',
                WebkitTextFillColor: '#f1f5f9'
              }}
              className="w-full !bg-slate-900 !text-slate-100 border border-slate-700/80 rounded-xl px-3 py-1.5 text-xs placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="flex-1 max-h-[24rem] overflow-y-auto docupulse-scroll space-y-1.5 pr-1">
            {filteredPickerDocs.length === 0 ? (
              <div className="py-10 text-center space-y-2 text-xs text-slate-400">
                <p>No receipts or PDFs match the active status or date filter.</p>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-indigo-300 font-semibold transition"
                  >
                    Reset Filters
                  </button>
                )}
              </div>
            ) : (
              filteredPickerDocs.map((doc) => {
                const docId = doc._id || doc.id;
                const checked = selectedIds.includes(docId);
                const docStatus = normalizeDocStatus(doc.status);
                return (
                  <button
                    key={docId}
                    type="button"
                    onClick={() => toggleDocSelection(docId)}
                    className={`w-full text-left p-2.5 rounded-xl border transition flex items-start justify-between gap-2 ${
                      checked
                        ? 'bg-indigo-600/20 border-indigo-400/50 text-white'
                        : 'bg-gradient-to-r from-cyan-950/40 via-slate-950/90 to-purple-950/40 hover:bg-slate-800/70 border-slate-800 text-slate-300'
                    }`}
                  >
                    <div className="flex items-start gap-2 min-w-0">
                      <span
                        className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center text-[10px] font-bold border shrink-0 ${
                          checked
                            ? 'bg-indigo-600 border-indigo-400 text-white'
                            : 'bg-slate-900 border-slate-700 text-transparent'
                        }`}
                      >
                        ✓
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white truncate">
                          {doc.name}
                        </p>
                        <p className="text-[11px] text-slate-400 truncate">
                          {doc.vendor || 'Supplier'} • {doc.date || '—'}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0 space-y-0.5">
                      <span className="block text-xs font-semibold text-emerald-300 tabular-nums">
                        {doc.total || '—'}
                      </span>
                      <span
                        className={`inline-block text-[10px] font-semibold px-1.5 py-0.2 rounded ${
                          docStatus === 'Pending'
                            ? 'text-amber-300 bg-amber-500/15'
                            : 'text-emerald-300 bg-emerald-500/15'
                        }`}
                      >
                        {docStatus}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Full Multi-Receipt RAG Chat Stream */}
        <div className="lg:col-span-8 bg-gradient-to-br from-cyan-950/55 via-slate-900/95 to-purple-950/55 border border-indigo-500/25 rounded-2xl flex flex-col justify-between shadow-xl overflow-visible">
          <div>
            <div className="px-4 py-2.5 bg-gradient-to-r from-cyan-950/70 via-slate-950/95 to-purple-950/70 border-b border-slate-800 rounded-t-2xl flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs sm:text-sm font-bold text-white">
                Multi-Bill Q&amp;A Thread
              </span>
              <span className="text-xs text-emerald-400 font-semibold">
                ● Cross-Receipt Context Active
              </span>
            </div>

            <div className="px-4 py-3.5 space-y-3 bg-slate-950/45">
              {messages.map((m, idx) => (
                <div
                  key={idx}
                  className={`flex flex-col ${
                    m.role === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  <span className="text-[11px] text-slate-400 mb-0.5 px-1">
                    {m.role === 'user' ? userName : 'Multi-Bill AI'}
                  </span>
                  <div
                    className={`px-4 py-2.5 rounded-xl max-w-[88%] whitespace-pre-line leading-relaxed text-xs sm:text-sm ${
                      m.role === 'user'
                        ? 'bg-indigo-600 text-white font-medium shadow-md shadow-indigo-600/25'
                        : 'bg-gradient-to-br from-cyan-950/55 via-slate-900/95 to-purple-950/55 text-slate-100 border border-slate-700/80'
                    }`}
                  >
                    {m.text}
                  </div>
                </div>
              ))}

              {sending && (
                <div className="text-xs text-cyan-300 font-medium px-1">
                  Analyzing selected receipts...
                </div>
              )}

              <div ref={messagesEndRef} className="h-24 shrink-0" />
            </div>
          </div>

          <div className="sticky bottom-0 z-20 bg-slate-950/95 backdrop-blur-md border-t border-slate-800 rounded-b-2xl">
            <div className="px-3.5 py-2 border-b border-slate-800/70 flex flex-wrap gap-1.5">
              {quickPrompts.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => sendMultiRagQuestion(chip)}
                  className="text-xs font-medium px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-indigo-600/35 text-slate-200 hover:text-white border border-slate-700/75 transition"
                >
                  {chip}
                </button>
              ))}
            </div>

            <form
              onSubmit={handleSubmit}
              className="px-3.5 py-2.5 pr-36 flex items-center gap-2"
            >
              <input
                type="text"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Ask across all selected bills (totals, suppliers, status, comparisons)..."
                style={{
                  backgroundColor: '#0f172a',
                  color: '#f1f5f9',
                  WebkitTextFillColor: '#f1f5f9'
                }}
                className="flex-1 min-w-0 !bg-slate-900 !text-slate-100 border border-slate-700/80 rounded-xl px-3.5 py-2 text-xs sm:text-sm placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
              />
              <button
                type="submit"
                disabled={sending}
                className={`shrink-0 disabled:opacity-40 text-xs sm:text-sm font-semibold px-4 py-2 rounded-xl ${GRADIENT_PRIMARY_BTN}`}
              >
                Ask AI
              </button>
            </form>
          </div>
        </div>
      </div>

      {showScrollToLatest && (
        <button
          type="button"
          onClick={scrollToLatest}
          className={`fixed bottom-24 right-6 z-30 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold shadow-lg ${GRADIENT_PRIMARY_BTN}`}
        >
          <span>↓ Scroll to Latest</span>
        </button>
      )}
    </div>
  );
}
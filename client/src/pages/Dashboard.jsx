import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import axios from 'axios';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import IDPWorkspace from '../components/IDPWorkspace';

const API_BASE = 'http://localhost:5000';

function formatUserDisplay(rawValue) {
  if (!rawValue || typeof rawValue !== 'string') return null;
  const clean = rawValue.trim();
  if (!clean) return null;
  const displayName = clean.includes('@') ? clean.split('@')[0] : clean;
  const parts = displayName.split(/\s+/).filter(Boolean);
  const initials =
    parts.length >= 2
      ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
      : displayName.slice(0, 2).toUpperCase();
  return { name: displayName, initials: initials || 'US' };
}

function getStoredUser() {
  const token = localStorage.getItem('idp_token');
  const storageKeys = ['idp_user', 'user', 'currentUser', 'authUser'];
  for (const key of storageKeys) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      if (raw.startsWith('{')) {
        const parsed = JSON.parse(raw);
        const rawIdentifier =
          parsed?.id || parsed?._id || parsed?.email || parsed?.name || parsed?.username;
        const candidate =
          parsed?.name ||
          parsed?.fullName ||
          parsed?.username ||
          parsed?.email ||
          parsed?.user?.name ||
          parsed?.user?.email;
        const formatted = formatUserDisplay(candidate);
        if (formatted) {
          return {
            ...formatted,
            id: encodeURIComponent(
              String(rawIdentifier || formatted.name).trim().toLowerCase()
            ),
            isAuthenticated: Boolean(token)
          };
        }
      } else {
        const formatted = formatUserDisplay(raw);
        if (formatted) {
          return {
            ...formatted,
            id: encodeURIComponent(formatted.name.toLowerCase()),
            isAuthenticated: Boolean(token)
          };
        }
      }
    } catch {
      // Ignore malformed storage values
    }
  }

  for (const directKey of ['idp_user_name', 'userName', 'name']) {
    const formatted = formatUserDisplay(localStorage.getItem(directKey));
    if (formatted) {
      return {
        ...formatted,
        id: encodeURIComponent(formatted.name.toLowerCase()),
        isAuthenticated: Boolean(token)
      };
    }
  }

  return {
    id: 'guest',
    name: 'Merchant User',
    initials: 'MU',
    isAuthenticated: Boolean(token)
  };
}

function getUserBillsStorageKey(userId) {
  return `idp_user_bills_${userId || 'guest'}`;
}

function readUserLocalBills(userId) {
  if (!userId || userId === 'guest') return [];
  try {
    const raw = localStorage.getItem(getUserBillsStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeUserLocalBills(userId, list) {
  if (!userId || userId === 'guest') return;
  try {
    localStorage.setItem(getUserBillsStorageKey(userId), JSON.stringify(list));
  } catch {
    // Ignore storage quota errors
  }
}

function extractCurrencyAndAmount(val) {
  if (!val || typeof val !== 'string') {
    return { currency: 'USD', amount: 0, raw: val || '—' };
  }
  const trimmed = val.trim();
  let currency = 'USD';
  if (trimmed.includes('NZD')) currency = 'NZD';
  else if (trimmed.includes('₹') || trimmed.toUpperCase().includes('INR')) currency = 'INR';
  else if (trimmed.includes('$') || trimmed.toUpperCase().includes('USD')) currency = 'USD';

  const cleaned = trimmed.replace(/[^0-9.]/g, '');
  const amount = parseFloat(cleaned);
  return {
    currency,
    amount: Number.isNaN(amount) ? 0 : amount,
    raw: trimmed
  };
}

function normalizeBackendDoc(rawDoc, idx = 0, fallbackUploader = 'Merchant User') {
  const extracted = rawDoc?.extractedData || rawDoc?.data || rawDoc?.fields || {};
  const id =
    rawDoc?._id ||
    rawDoc?.id ||
    rawDoc?.documentId ||
    `DOC-${Date.now()}-${idx}`;
  return {
    id,
    _id: rawDoc?._id || id,
    documentId: rawDoc?._id || id,
    userId: rawDoc?.userId || null,
    uploadedByName: rawDoc?.uploadedByName || fallbackUploader,
    name:
      rawDoc?.originalFileName ||
      rawDoc?.filename ||
      rawDoc?.name ||
      `Bill_${idx + 1}`,
    type: rawDoc?.fileType || rawDoc?.type || 'IMAGE',
    size: rawDoc?.size || '—',
    uploadDate: rawDoc?.createdAt
      ? new Date(rawDoc.createdAt).toLocaleDateString('en-GB', {
          day: '2-digit',
          month: 'short',
          year: 'numeric'
        })
      : rawDoc?.uploadDate || 'Today',
    status: rawDoc?.status || 'Completed',
    confidence:
      parseFloat(extracted?.confidence || rawDoc?.confidence) || 98.5,
    vendor:
      extracted?.company ||
      extracted?.vendor ||
      rawDoc?.vendor ||
      'Supplier / Store',
    address: extracted?.address || rawDoc?.address || '',
    date: extracted?.date || rawDoc?.date || '—',
    total: extracted?.total || rawDoc?.total || '—',
    payment: extracted?.payment_method || rawDoc?.payment || 'Recorded'
  };
}

export default function Dashboard({ onDocumentProcessed }) {
  const [activeTab, setActiveTab] = useState('workspace');
  const [selectedDoc, setSelectedDoc] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [deletingId, setDeletingId] = useState(null);
  const [loadingDocs, setLoadingDocs] = useState(false);
  const [statusNotice, setStatusNotice] = useState('');
  const [currentUser, setCurrentUser] = useState(getStoredUser);
  const [localDocs, setLocalDocs] = useState([]);
  const navigate = useNavigate();
  const location = useLocation();

  const loadBillsForUser = useCallback(async (userObj) => {
    const uid = userObj?.id || 'guest';
    const token = localStorage.getItem('idp_token');

    if (!token || uid === 'guest') {
      setLocalDocs([]);
      return;
    }

    const cachedUserBills = readUserLocalBills(uid).filter(
      (b) => !b.ownerId || b.ownerId === uid
    );
    setLocalDocs(cachedUserBills);

    setLoadingDocs(true);
    try {
      const res = await axios.get(`${API_BASE}/api/documents`, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 8000
      });
      const list = Array.isArray(res.data?.documents)
        ? res.data.documents
        : Array.isArray(res.data)
        ? res.data
        : null;

      if (list) {
        const verifiedName = res.data?.user?.name || userObj.name;
        const normalized = list.map((d, i) =>
          normalizeBackendDoc(d, i, verifiedName)
        );
        setLocalDocs(normalized);
        writeUserLocalBills(uid, normalized);
      }
    } catch {
      setLocalDocs(cachedUserBills);
    } finally {
      setLoadingDocs(false);
    }
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    const latestUser = getStoredUser();
    setCurrentUser(latestUser);
    setSelectedDoc(null);
    loadBillsForUser(latestUser);
  }, [location.pathname, location.key, loadBillsForUser]);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [activeTab]);

  useEffect(() => {
    const syncUser = () => {
      const latestUser = getStoredUser();
      setCurrentUser(latestUser);
      setSelectedDoc(null);
      loadBillsForUser(latestUser);
    };
    window.addEventListener('storage', syncUser);
    return () => window.removeEventListener('storage', syncUser);
  }, [loadBillsForUser]);

  const showNotice = (msg) => {
    setStatusNotice(msg);
    setTimeout(() => {
      setStatusNotice((prev) => (prev === msg ? '' : prev));
    }, 3000);
  };

  const openDocumentInWorkspace = (doc) => {
    setSelectedDoc(doc);
    setActiveTab('workspace');
  };

  const startNewExtraction = () => {
    setSelectedDoc(null);
    setActiveTab('workspace');
  };

  const handleSignOut = () => {
    [
      'idp_token',
      'idp_user',
      'idp_user_name',
      'user',
      'currentUser',
      'authUser',
      'userName',
      'name'
    ].forEach((k) => localStorage.removeItem(k));
    setLocalDocs([]);
    setSelectedDoc(null);
    const guestUser = getStoredUser();
    setCurrentUser(guestUser);
    navigate('/');
  };

  const handleDocumentAdded = (newDoc) => {
    const docWithOwner = {
      ...newDoc,
      ownerId: currentUser.id,
      uploadedByName: newDoc.uploadedByName || currentUser.name
    };
    setLocalDocs((prev) => {
      const updated = [docWithOwner, ...prev];
      writeUserLocalBills(currentUser.id, updated);
      return updated;
    });
    if (onDocumentProcessed) {
      onDocumentProcessed(docWithOwner);
    }
  };

  const handleDeleteDocument = async (docItem) => {
    const docId = docItem?._id || docItem?.id || docItem;
    if (!docId || deletingId) return;

    setDeletingId(docId);
    const token = localStorage.getItem('idp_token');
    const headers = token ? { Authorization: `Bearer ${token}` } : {};

    let deletedFromServer = false;
    try {
      await axios.delete(`${API_BASE}/api/documents/${encodeURIComponent(docId)}`, {
        headers,
        timeout: 8000
      });
      deletedFromServer = true;
    } catch {
      deletedFromServer = false;
    }

    setLocalDocs((prev) => {
      const remaining = prev.filter(
        (item) => item.id !== docId && item._id !== docId
      );
      writeUserLocalBills(currentUser.id, remaining);
      return remaining;
    });
    if (selectedDoc?.id === docId || selectedDoc?._id === docId) {
      setSelectedDoc(null);
    }
    setDeletingId(null);

    showNotice(
      deletedFromServer
        ? 'Bill permanently deleted from MongoDB.'
        : 'Bill removed from your account list.'
    );
  };

  const docList = localDocs;

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return docList.filter((d) => {
      const matchesStatus =
        statusFilter === 'ALL' ||
        (d.status || 'Completed').toLowerCase() === statusFilter.toLowerCase();
      if (!matchesStatus) return false;
      if (!q) return true;
      return (
        (d.name || '').toLowerCase().includes(q) ||
        (d.vendor || '').toLowerCase().includes(q) ||
        (d.total || '').toLowerCase().includes(q) ||
        (d.date || '').toLowerCase().includes(q) ||
        (d.uploadedByName || '').toLowerCase().includes(q)
      );
    });
  }, [docList, searchQuery, statusFilter]);

  const currencySummary = useMemo(() => {
    const totals = { USD: 0, NZD: 0, INR: 0 };
    docList.forEach((d) => {
      const { currency, amount } = extractCurrencyAndAmount(d.total);
      totals[currency] = (totals[currency] || 0) + amount;
    });
    return totals;
  }, [docList]);

  const supplierSummary = useMemo(() => {
    const map = new Map();
    docList.forEach((d) => {
      const vendor = (d.vendor || 'Unspecified Supplier').trim();
      const { currency, amount } = extractCurrencyAndAmount(d.total);
      const prefix = currency === 'INR' ? '₹' : currency === 'NZD' ? 'NZD$' : '$';
      const current = map.get(vendor) || { vendor, count: 0, totalByCurr: {} };
      current.count += 1;
      current.totalByCurr[prefix] = (current.totalByCurr[prefix] || 0) + amount;
      map.set(vendor, current);
    });
    return Array.from(map.values()).slice(0, 6);
  }, [docList]);

  const avgConfidence =
    docList.length > 0
      ? (
          docList.reduce((sum, d) => sum + (parseFloat(d.confidence) || 98.5), 0) /
          docList.length
        ).toFixed(1)
      : '—';

  const handleCopyStatementSummary = () => {
    if (docList.length === 0) return;
    const lines = docList.map(
      (d, i) =>
        `${i + 1}. ${d.name} | Supplier: ${d.vendor || '—'} | Uploaded by: ${
          d.uploadedByName || currentUser.name
        } | Total: ${d.total || '—'}`
    );
    navigator.clipboard?.writeText(
      `Uploaded Bills for ${currentUser.name} (${docList.length} bills):\n${lines.join('\n')}`
    );
    showNotice('Copied bill summary to clipboard.');
  };

  const handleDownloadPdfStatement = () => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();

    doc.setFillColor(30, 27, 75);
    doc.rect(0, 0, pageWidth, 118, 'F');

    doc.setFillColor(79, 70, 229);
    doc.rect(0, 114, pageWidth, 4, 'F');

    doc.setTextColor(165, 180, 252);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text('DOCUPULSE AI  •  PRIVATE MERCHANT BILL STATEMENT', 40, 38);

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(20);
    doc.text('Bill & Expense Summary', 40, 64);

    doc.setTextColor(203, 213, 225);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text(
      `Uploaded by: ${currentUser.name}   |   Date: 30 Nov 2026   |   Avg Accuracy: ${avgConfidence === '—' ? 'N/A' : `${avgConfidence}%`}`,
      40,
      88
    );

    doc.setFillColor(49, 46, 129);
    doc.roundedRect(pageWidth - 145, 36, 105, 54, 8, 8, 'F');
    doc.setTextColor(199, 210, 254);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.text('YOUR BILLS', pageWidth - 132, 54);
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(18);
    doc.text(String(docList.length), pageWidth - 132, 78);

    const summaryParts = [];
    if (currencySummary.USD > 0) summaryParts.push(`USD: $${currencySummary.USD.toFixed(2)}`);
    if (currencySummary.NZD > 0) summaryParts.push(`NZD: NZD$${currencySummary.NZD.toFixed(2)}`);
    if (currencySummary.INR > 0) summaryParts.push(`INR: Rs. ${currencySummary.INR.toFixed(2)}`);

    let cursorY = 142;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(40, cursorY - 14, pageWidth - 80, 32, 6, 6, 'FD');

    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text(
      `Totals by Currency   •   ${summaryParts.join('    |    ') || 'No bills uploaded by this user'}`,
      52,
      cursorY + 5
    );

    cursorY += 34;

    const tableBody =
      docList.length > 0
        ? docList.map((item, index) => [
            `#${index + 1}`,
            item.name || '—',
            item.vendor || '—',
            item.uploadedByName || currentUser.name,
            item.date || '—',
            String(item.total || '—').replace('₹', 'Rs. ')
          ])
        : [['—', 'No receipts or PDFs uploaded by this user', '—', currentUser.name, '—', '—']];

    autoTable(doc, {
      startY: cursorY,
      margin: { left: 40, right: 40 },
      head: [['#', 'Bill / PDF', 'Supplier', 'Uploaded By', 'Date', 'Amount']],
      body: tableBody,
      theme: 'grid',
      headStyles: {
        fillColor: [15, 23, 42],
        textColor: [241, 245, 249],
        fontSize: 9,
        fontStyle: 'bold',
        cellPadding: 8
      },
      bodyStyles: {
        fontSize: 9,
        textColor: [30, 41, 59],
        cellPadding: 8,
        lineColor: [226, 232, 240],
        lineWidth: 0.6
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252]
      },
      columnStyles: {
        0: { cellWidth: 32, halign: 'center', fontStyle: 'bold', textColor: [79, 70, 229] },
        1: { cellWidth: 115, fontStyle: 'bold', textColor: [15, 23, 42] },
        2: { cellWidth: 130, textColor: [51, 65, 85] },
        3: { cellWidth: 105, textColor: [79, 70, 229] },
        4: { cellWidth: 78, textColor: [71, 85, 105] },
        5: { cellWidth: 55, halign: 'right', fontStyle: 'bold', textColor: [5, 150, 105] }
      }
    });

    const finalY = doc.lastAutoTable?.finalY ? doc.lastAutoTable.finalY + 26 : 680;
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Private statement for ${currentUser.name} only • Generated by DocuPulse AI.`,
      40,
      Math.min(finalY, doc.internal.pageSize.getHeight() - 36)
    );

    doc.save('DocuPulse_Merchant_Bill_Statement.pdf');
  };

  return (
    <div className="relative min-h-screen bg-slate-950 text-slate-100 flex overflow-x-clip">
      {/* Animated Gen-Z Dev Background */}
      <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
        <div
          className="absolute inset-0 animate-dev-grid opacity-70"
          style={{
            maskImage: 'radial-gradient(ellipse at center, black 35%, transparent 80%)',
            WebkitMaskImage: 'radial-gradient(ellipse at center, black 35%, transparent 80%)'
          }}
        />
        <div className="absolute -top-24 -left-24 w-96 h-96 bg-indigo-600/25 rounded-full blur-[110px] animate-blob" />
        <div className="absolute top-1/3 -right-24 w-[28rem] h-[28rem] bg-cyan-500/20 rounded-full blur-[120px] animate-blob-delayed" />
        <div className="absolute -bottom-32 left-1/3 w-96 h-96 bg-fuchsia-600/20 rounded-full blur-[120px] animate-blob-slow" />
      </div>

      {/* Sidebar */}
      <aside className="z-10 w-64 shrink-0 bg-slate-900/90 backdrop-blur-xl border-r border-slate-800/90 p-4 flex flex-col justify-between h-screen sticky top-0 overflow-y-auto">
        <div className="space-y-4">
          <div
            onClick={() => navigate('/')}
            className="flex items-center gap-2.5 px-1 cursor-pointer group"
          >
            <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white font-bold text-xs flex items-center justify-center shadow-md shadow-indigo-600/30 group-hover:bg-indigo-500 transition shrink-0">
              IDP
            </div>
            <div className="min-w-0">
              <span className="text-sm font-bold text-white tracking-tight block leading-none truncate">
                DocuPulse AI
              </span>
              <span className="text-[10px] text-slate-400 mt-1 block truncate">
                Merchant Bill Hub
              </span>
            </div>
          </div>

          <nav className="space-y-1 text-xs font-medium">
            <button
              type="button"
              onClick={startNewExtraction}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl transition ${
                activeTab === 'workspace' && !selectedDoc
                  ? 'bg-indigo-600 text-white font-semibold shadow-sm shadow-indigo-600/30'
                  : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
              }`}
            >
              <span>Scan Bill</span>
              <span className="text-[10px] px-2 py-0.5 rounded-md bg-white/10 text-white">
                Upload
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('documents')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl transition ${
                activeTab === 'documents'
                  ? 'bg-indigo-600 text-white font-semibold shadow-sm shadow-indigo-600/30'
                  : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
              }`}
            >
              <span>My Uploaded Bills</span>
              <span className="text-[10px] px-2 py-0.5 rounded-md bg-slate-800 text-slate-300 tabular-nums">
                {docList.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('insights')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl transition ${
                activeTab === 'insights'
                  ? 'bg-indigo-600 text-white font-semibold shadow-sm shadow-indigo-600/30'
                  : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
              }`}
            >
              <span>Expense Tracker</span>
              <span className="text-[10px] text-emerald-400 font-semibold tabular-nums">
                Private
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('statement')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl transition ${
                activeTab === 'statement'
                  ? 'bg-indigo-600 text-white font-semibold shadow-sm shadow-indigo-600/30'
                  : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
              }`}
            >
              <span>PDF Bill Report</span>
              <span className="text-[10px] text-indigo-300 font-semibold">PDF</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (!selectedDoc && docList.length > 0) {
                  setSelectedDoc(docList[0]);
                }
                setActiveTab('workspace');
              }}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl transition ${
                activeTab === 'workspace' && selectedDoc
                  ? 'bg-indigo-600 text-white font-semibold shadow-sm shadow-indigo-600/30'
                  : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
              }`}
            >
              <span>Ask My Bills (RAG)</span>
            </button>
          </nav>

          <div className="bg-slate-950/90 border border-slate-800/90 rounded-xl p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Your Uploaded Bills</span>
              <span className="font-semibold text-white tabular-nums">{docList.length}</span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Read Accuracy</span>
              <span className="font-semibold text-emerald-400 tabular-nums">
                {avgConfidence === '—' ? '—' : `${avgConfidence}%`}
              </span>
            </div>
            <button
              type="button"
              onClick={handleDownloadPdfStatement}
              className="w-full mt-0.5 py-1.5 px-2.5 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-200 border border-indigo-500/30 text-[11px] font-semibold transition text-center"
            >
              Download PDF Statement
            </button>
          </div>
        </div>

        <div className="pt-3 mt-3 border-t border-slate-800/90 space-y-2 shrink-0">
          <div className="flex items-center gap-2 px-1">
            <div className="w-8 h-8 rounded-full bg-indigo-500/20 border border-indigo-500/30 text-indigo-300 font-bold text-xs flex items-center justify-center shrink-0">
              {currentUser.initials}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">{currentUser.name}</p>
              <p className="text-[11px] text-emerald-400">● Private Account</p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSignOut}
            className="w-full py-1.5 px-3 rounded-xl text-xs font-semibold text-rose-300 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 transition text-center"
          >
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Right Panel */}
      <main className="relative z-10 flex-1 min-w-0 p-6 lg:p-8 overflow-y-auto">
        {statusNotice && (
          <div className="max-w-6xl mx-auto mb-4 px-4 py-2.5 rounded-xl bg-indigo-950/80 border border-indigo-500/40 text-indigo-200 text-xs flex items-center justify-between gap-3">
            <span>{statusNotice}</span>
            <button
              type="button"
              onClick={() => setStatusNotice('')}
              className="text-indigo-300 hover:text-white font-semibold"
            >
              Dismiss
            </button>
          </div>
        )}

        {activeTab === 'workspace' && (
          <IDPWorkspace
            key={currentUser.id}
            embedded={true}
            initialDocument={selectedDoc}
            onDocumentProcessed={handleDocumentAdded}
          />
        )}

        {activeTab === 'documents' && (
          <div className="max-w-6xl mx-auto space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold text-white tracking-tight">
                  {currentUser.name}&apos;s Uploaded Bills &amp; Receipts
                </h1>
                <p className="text-xs text-slate-400 mt-1">
                  Showing only receipts and PDFs uploaded by {currentUser.name} (never shared across users).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                {docList.length > 0 && (
                  <button
                    type="button"
                    onClick={handleCopyStatementSummary}
                    className="bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 text-xs font-semibold px-3.5 py-2.5 rounded-xl transition"
                  >
                    Copy Summary
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleDownloadPdfStatement}
                  className="bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 text-xs font-semibold px-4 py-2.5 rounded-xl transition"
                >
                  Download PDF
                </button>
                <button
                  type="button"
                  onClick={startNewExtraction}
                  className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold px-4 py-2.5 rounded-xl transition"
                >
                  + Scan New Bill
                </button>
              </div>
            </div>

            <div className="bg-slate-900/90 backdrop-blur-xl border border-slate-800 rounded-2xl overflow-hidden">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-xs text-slate-400 bg-slate-950/50">
                    <th className="py-3.5 px-5 font-medium">Uploaded Bill / PDF</th>
                    <th className="py-3.5 px-5 font-medium">Supplier / Store</th>
                    <th className="py-3.5 px-5 font-medium">Uploaded By</th>
                    <th className="py-3.5 px-5 font-medium">Date</th>
                    <th className="py-3.5 px-5 font-medium">Total Amount</th>
                    <th className="py-3.5 px-5 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {loadingDocs ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-400">
                        Loading {currentUser.name}&apos;s uploaded bills...
                      </td>
                    </tr>
                  ) : (
                    docList.map((doc) => {
                      const rowId = doc._id || doc.id;
                      const isDeleting = deletingId === rowId;
                      return (
                        <tr key={rowId} className="hover:bg-slate-800/40 transition">
                          <td className="py-3.5 px-5 font-semibold text-white">{doc.name}</td>
                          <td className="py-3.5 px-5 text-slate-300">{doc.vendor || '—'}</td>
                          <td className="py-3.5 px-5 text-indigo-300 font-medium">
                            {doc.uploadedByName || currentUser.name}
                          </td>
                          <td className="py-3.5 px-5 text-slate-400 tabular-nums">
                            {doc.date || '—'}
                          </td>
                          <td className="py-3.5 px-5 font-semibold text-emerald-300 tabular-nums">
                            {doc.total || '—'}
                          </td>
                          <td className="py-3.5 px-5 text-right space-x-3 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openDocumentInWorkspace(doc)}
                              className="text-indigo-400 hover:text-indigo-300 font-semibold"
                            >
                              Ask / View Bill
                            </button>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => handleDeleteDocument(doc)}
                              className="text-rose-400 hover:text-rose-300 disabled:opacity-50 font-semibold"
                            >
                              {isDeleting ? 'Deleting...' : 'Delete'}
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                  {!loadingDocs && docList.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-400">
                        No receipts or PDFs uploaded by {currentUser.name} yet. Click &quot;+ Scan New Bill&quot; to upload one.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'insights' && (
          <div className="max-w-6xl mx-auto space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold text-white tracking-tight">
                  Business Expense Tracker
                </h1>
                <p className="text-xs text-slate-400 mt-1">
                  Totals and supplier breakdown calculated only from receipts and PDFs uploaded by {currentUser.name}.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownloadPdfStatement}
                className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold px-4 py-2.5 rounded-xl transition"
              >
                Download PDF Statement
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-slate-900/90 backdrop-blur-xl border border-slate-800 rounded-2xl p-5">
                <span className="text-xs font-medium text-slate-400">Your Uploaded Bills</span>
                <p className="text-2xl font-bold text-white mt-1.5 tabular-nums">
                  {docList.length} {docList.length === 1 ? 'Bill' : 'Bills'}
                </p>
                <p className="text-xs text-slate-400 mt-1">Uploaded by {currentUser.name}</p>
              </div>

              <div className="bg-slate-900/90 backdrop-blur-xl border border-slate-800 rounded-2xl p-5">
                <span className="text-xs font-medium text-slate-400">Total Spent by Currency</span>
                <div className="mt-2 space-y-1 text-xs tabular-nums">
                  {currencySummary.USD > 0 && (
                    <div className="flex justify-between">
                      <span className="text-slate-400">USD ($)</span>
                      <span className="font-bold text-emerald-300">
                        ${currencySummary.USD.toFixed(2)}
                      </span>
                    </div>
                  )}
                  {currencySummary.NZD > 0 && (
                    <div className="flex justify-between">
                      <span className="text-slate-400">NZD</span>
                      <span className="font-bold text-sky-300">
                        NZD${currencySummary.NZD.toFixed(2)}
                      </span>
                    </div>
                  )}
                  {currencySummary.INR > 0 && (
                    <div className="flex justify-between">
                      <span className="text-slate-400">INR (₹)</span>
                      <span className="font-bold text-amber-300">
                        ₹{currencySummary.INR.toFixed(2)}
                      </span>
                    </div>
                  )}
                  {currencySummary.USD === 0 &&
                    currencySummary.NZD === 0 &&
                    currencySummary.INR === 0 && (
                      <p className="text-slate-500">Upload a receipt or PDF to see totals.</p>
                    )}
                </div>
              </div>

              <div className="bg-slate-900/90 backdrop-blur-xl border border-slate-800 rounded-2xl p-5">
                <span className="text-xs font-medium text-slate-400">Extraction Accuracy</span>
                <p className="text-2xl font-bold text-indigo-300 mt-1.5 tabular-nums">
                  {avgConfidence === '—' ? '—' : `${avgConfidence}%`}
                </p>
                <p className="text-xs text-slate-400 mt-1">Average across your uploads</p>
              </div>
            </div>

            {supplierSummary.length > 0 && (
              <div className="bg-slate-900/90 backdrop-blur-xl border border-slate-800 rounded-2xl p-5 space-y-3">
                <h2 className="text-sm font-semibold text-white">Supplier Spend Overview</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                  {supplierSummary.map((sup) => {
                    const amountText = Object.entries(sup.totalByCurr)
                      .map(([curr, val]) => `${curr}${val.toFixed(2)}`)
                      .join(' • ');
                    return (
                      <div
                        key={sup.vendor}
                        className="p-3.5 rounded-xl bg-slate-950/85 border border-slate-800 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-white truncate">{sup.vendor}</p>
                          <p className="text-[11px] text-slate-400">
                            {sup.count} {sup.count === 1 ? 'bill' : 'bills'}
                          </p>
                        </div>
                        <span className="font-bold text-emerald-300 tabular-nums shrink-0">
                          {amountText || '—'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="bg-slate-900/90 backdrop-blur-xl border border-slate-800 rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-sm font-semibold text-white">
                  Your Uploaded Bills ({filteredDocs.length})
                </h2>
                <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    aria-label="Filter by bill status"
                    className="bg-slate-950 border border-slate-700/80 rounded-xl px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                  >
                    <option value="ALL">All Statuses</option>
                    <option value="Completed">Completed</option>
                    <option value="Pending">Pending</option>
                  </select>
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search supplier, uploader, or amount..."
                    className="flex-1 sm:w-64 bg-slate-950 border border-slate-700/80 rounded-xl px-3.5 py-1.5 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="divide-y divide-slate-800/80 text-xs">
                {filteredDocs.map((doc) => {
                  const rowId = doc._id || doc.id;
                  return (
                    <div
                      key={rowId}
                      className="py-3 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <p className="font-semibold text-white">{doc.vendor || doc.name}</p>
                        <p className="text-slate-400 mt-0.5">
                          {doc.name} • Uploaded by {doc.uploadedByName || currentUser.name} •{' '}
                          {doc.date || 'Date recorded'}
                        </p>
                      </div>
                      <div className="flex items-center gap-4">
                        <span className="font-semibold text-emerald-300 tabular-nums">
                          {doc.total}
                        </span>
                        <button
                          type="button"
                          onClick={() => openDocumentInWorkspace(doc)}
                          className="text-xs font-semibold text-indigo-400 hover:text-indigo-300"
                        >
                          Open Bill →
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteDocument(doc)}
                          className="text-xs font-semibold text-rose-400 hover:text-rose-300"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  );
                })}
                {filteredDocs.length === 0 && (
                  <p className="py-6 text-center text-slate-400">
                    {docList.length === 0
                      ? `No receipts or PDFs uploaded by ${currentUser.name} yet.`
                      : `No matching bills found for "${searchQuery}".`}
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'statement' && (
          <div className="max-w-4xl mx-auto space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold text-white tracking-tight">
                  PDF Bill Statement
                </h1>
                <p className="text-xs text-slate-400 mt-1">
                  Download a private PDF summary of only the receipts and PDFs uploaded by {currentUser.name}.
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                {docList.length > 0 && (
                  <button
                    type="button"
                    onClick={handleCopyStatementSummary}
                    className="bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 text-xs font-semibold px-3.5 py-2.5 rounded-xl transition"
                  >
                    Copy Summary
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleDownloadPdfStatement}
                  className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold px-4 py-2.5 rounded-xl transition shadow-sm shadow-indigo-600/30"
                >
                  Download PDF Statement
                </button>
              </div>
            </div>

            <div className="bg-slate-900/90 backdrop-blur-xl border border-slate-800 rounded-2xl p-6 space-y-5 shadow-xl">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-800">
                <div>
                  <span className="text-xs font-semibold text-indigo-300">
                    DocuPulse AI Private Merchant Summary
                  </span>
                  <h2 className="text-lg font-bold text-white mt-0.5">
                    Extracted Bills &amp; Receipts Summary
                  </h2>
                  <p className="text-xs text-slate-400 mt-1">
                    Uploaded by: {currentUser.name} • Date: 30 Nov 2026
                  </p>
                </div>
                <div className="text-right text-xs tabular-nums">
                  <p className="text-slate-400">Your Uploaded Bills</p>
                  <p className="text-lg font-bold text-white">{docList.length}</p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-2.5 px-3 font-medium">Bill / PDF</th>
                      <th className="py-2.5 px-3 font-medium">Supplier / Store</th>
                      <th className="py-2.5 px-3 font-medium">Uploaded By</th>
                      <th className="py-2.5 px-3 font-medium">Date</th>
                      <th className="py-2.5 px-3 font-medium text-right">Amount</th>
                      <th className="py-2.5 px-3 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {docList.map((doc) => {
                      const rowId = doc._id || doc.id;
                      return (
                        <tr key={rowId}>
                          <td className="py-3 px-3 font-semibold text-white">{doc.name}</td>
                          <td className="py-3 px-3 text-slate-300">{doc.vendor || '—'}</td>
                          <td className="py-3 px-3 text-indigo-300">
                            {doc.uploadedByName || currentUser.name}
                          </td>
                          <td className="py-3 px-3 text-slate-400 tabular-nums">
                            {doc.date || '—'}
                          </td>
                          <td className="py-3 px-3 text-right font-semibold text-emerald-300 tabular-nums">
                            {doc.total || '—'}
                          </td>
                          <td className="py-3 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => handleDeleteDocument(doc)}
                              className="text-rose-400 hover:text-rose-300 font-semibold"
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                    {docList.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-slate-400">
                          No receipts or PDFs uploaded by this user yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-300 tabular-nums">
                <span>
                  Average Read Accuracy: {avgConfidence === '—' ? '—' : `${avgConfidence}%`}
                </span>
                <div className="flex flex-wrap gap-4">
                  {currencySummary.USD > 0 && (
                    <span>USD Total: ${currencySummary.USD.toFixed(2)}</span>
                  )}
                  {currencySummary.NZD > 0 && (
                    <span>NZD Total: NZD${currencySummary.NZD.toFixed(2)}</span>
                  )}
                  {currencySummary.INR > 0 && (
                    <span>INR Total: ₹{currencySummary.INR.toFixed(2)}</span>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import axios from 'axios';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import IDPWorkspace from '../components/IDPWorkspace';
import MultiBillRagRoom from '../components/MultiBillRagRoom';
import FilteredPdfBarcode from '../components/FilteredPdfBarcode';

const API_BASE = 'http://localhost:5000';

const GRADIENT_PRIMARY_BTN =
  'bg-gradient-to-r from-cyan-500 to-purple-600 hover:from-cyan-400 hover:to-purple-500 text-white shadow-md shadow-purple-950/50 border border-cyan-300/35 transition';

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

function normalizeRole(rawRole) {
  return String(rawRole || '').trim().toLowerCase() === 'admin' ? 'admin' : 'merchant';
}

function getStoredUser() {
  const token = localStorage.getItem('idp_token');
  const fallbackRole = normalizeRole(localStorage.getItem('idp_role'));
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
        const resolvedRole = normalizeRole(
          parsed?.role || parsed?.user?.role || fallbackRole
        );
        const formatted = formatUserDisplay(candidate);
        if (formatted) {
          return {
            ...formatted,
            role: resolvedRole,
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
            role: fallbackRole,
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
        role: fallbackRole,
        id: encodeURIComponent(formatted.name.toLowerCase()),
        isAuthenticated: Boolean(token)
      };
    }
  }

  return {
    id: 'guest',
    name: fallbackRole === 'admin' ? 'Admin User' : 'Merchant User',
    initials: fallbackRole === 'admin' ? 'AD' : 'MU',
    role: fallbackRole,
    isAuthenticated: Boolean(token)
  };
}

function getUserBillsStorageKey(userId, role = 'merchant') {
  return `idp_user_bills_${role}_${userId || 'guest'}`;
}

function readUserLocalBills(userId, role = 'merchant') {
  if (!userId || userId === 'guest') return [];
  try {
    const raw = localStorage.getItem(getUserBillsStorageKey(userId, role));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeUserLocalBills(userId, list, role = 'merchant') {
  if (!userId || userId === 'guest') return;
  try {
    localStorage.setItem(getUserBillsStorageKey(userId, role), JSON.stringify(list));
  } catch {
    // Ignore storage quota errors
  }
}

function extractCurrencyAndAmount(val) {
  if (typeof val === 'number') {
    return { currency: 'USD', amount: Number.isNaN(val) ? 0 : val, raw: String(val) };
  }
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

function parseBillDate(doc) {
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
  return new Date();
}

function getWeekLabel(dateObj) {
  const startOfYear = new Date(dateObj.getFullYear(), 0, 1);
  const pastDays = Math.floor((dateObj - startOfYear) / 86400000);
  const weekNum = Math.ceil((pastDays + startOfYear.getDay() + 1) / 7);
  return `W${weekNum} ${String(dateObj.getFullYear()).slice(-2)}`;
}

function getMonthLabel(dateObj) {
  return dateObj.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
}

function getYearLabel(dateObj) {
  return String(dateObj.getFullYear());
}

function buildPeriodSeries(docs, timeframe) {
  const buckets = new Map();

  docs.forEach((d) => {
    const dt = parseBillDate(d);
    const { amount } = extractCurrencyAndAmount(d.total);
    const label =
      timeframe === 'week'
        ? getWeekLabel(dt)
        : timeframe === 'year'
        ? getYearLabel(dt)
        : getMonthLabel(dt);

    const existing = buckets.get(label) || {
      label,
      amount: 0,
      billCount: 0,
      sortKey:
        timeframe === 'week'
          ? dt.getFullYear() * 100 + parseInt(label.replace(/\D/g, ''), 10)
          : timeframe === 'year'
          ? dt.getFullYear()
          : dt.getFullYear() * 100 + dt.getMonth()
    };

    existing.amount += amount;
    existing.billCount += 1;
    buckets.set(label, existing);
  });

  return Array.from(buckets.values())
    .sort((a, b) => a.sortKey - b.sortKey)
    .slice(-8)
    .map(({ label, amount, billCount }) => ({
      label,
      amount: Number(amount.toFixed(2)),
      billCount
    }));
}

function GrowthChart({ series, chartType }) {
  if (!series || series.length === 0) {
    return (
      <div className="h-44 rounded-xl bg-slate-950/70 border border-slate-800 flex items-center justify-center text-xs sm:text-sm text-slate-400 p-4 text-center">
        No bill data available for the selected merchant, status, and time filter yet.
      </div>
    );
  }

  const maxVal = Math.max(...series.map((s) => s.amount), 1);

  if (chartType === 'line') {
    const width = 640;
    const height = 185;
    const padX = 36;
    const padTop = 20;
    const padBottom = 28;
    const plotW = width - padX * 2;
    const plotH = height - padTop - padBottom;

    const points = series.map((item, idx) => {
      const x =
        series.length === 1
          ? width / 2
          : padX + (idx / (series.length - 1)) * plotW;
      const y = padTop + plotH - (item.amount / maxVal) * plotH;
      return { ...item, x, y };
    });

    const linePath = points
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');

    const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(
      padTop + plotH
    ).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`;

    return (
      <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3">
        <div className="w-full overflow-x-auto">
          <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-44 min-w-[420px]">
            <defs>
              <linearGradient id="billAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#06b6d4" stopOpacity="0.4" />
                <stop offset="100%" stopColor="#9333ea" stopOpacity="0.03" />
              </linearGradient>
            </defs>

            {[0, 0.5, 1].map((ratio, i) => {
              const yGrid = padTop + plotH - ratio * plotH;
              return (
                <line
                  key={i}
                  x1={padX}
                  y1={yGrid}
                  x2={width - padX}
                  y2={yGrid}
                  stroke="#1e293b"
                  strokeDasharray="4 4"
                />
              );
            })}

            {points.length > 1 && <path d={areaPath} fill="url(#billAreaGrad)" />}
            {points.length > 1 && (
              <path
                d={linePath}
                fill="none"
                stroke="#22d3ee"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {points.map((p, idx) => (
              <g key={idx}>
                <circle cx={p.x} cy={p.y} r="5" fill="#34d399" stroke="#0f172a" strokeWidth="2" />
                <text
                  x={p.x}
                  y={Math.max(12, p.y - 9)}
                  textAnchor="middle"
                  fill="#e2e8f0"
                  fontSize="11"
                  fontWeight="600"
                >
                  {p.amount.toFixed(0)}
                </text>
                <text
                  x={p.x}
                  y={height - 8}
                  textAnchor="middle"
                  fill="#94a3b8"
                  fontSize="11"
                >
                  {p.label}
                </text>
              </g>
            ))}
          </svg>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3">
      <div className="h-44 flex items-end justify-around gap-3 pt-5 pb-1 px-2">
        {series.map((item, idx) => {
          const pct = Math.max(8, Math.round((item.amount / maxVal) * 100));
          return (
            <div key={idx} className="flex-1 h-full flex flex-col items-center justify-end gap-1.5 min-w-[44px]">
              <span className="text-xs font-semibold text-emerald-300 tabular-nums">
                {item.amount.toFixed(0)}
              </span>
              <div className="w-full max-w-[42px] flex-1 flex items-end">
                <div
                  style={{ height: `${pct}%` }}
                  title={`${item.label}: ${item.amount.toFixed(2)} (${item.billCount} bills)`}
                  className="w-full rounded-t-lg bg-gradient-to-t from-purple-600 to-cyan-400 hover:from-purple-500 hover:to-cyan-300 transition-all"
                />
              </div>
              <span className="text-xs text-slate-400 truncate max-w-full">{item.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function normalizeStatusValue(rawStatus) {
  return String(rawStatus || '').trim().toLowerCase() === 'pending'
    ? 'Pending'
    : 'Completed';
}

function normalizeBackendDoc(rawDoc, idx = 0, fallbackUploader = 'Merchant User') {
  const extracted = rawDoc?.extractedData || rawDoc?.data || rawDoc?.fields || {};
  const populatedUser =
    rawDoc?.userId && typeof rawDoc.userId === 'object' ? rawDoc.userId : null;
  const id =
    rawDoc?._id ||
    rawDoc?.id ||
    rawDoc?.documentId ||
    `DOC-${Date.now()}-${idx}`;
  return {
    id,
    _id: rawDoc?._id || id,
    documentId: rawDoc?._id || id,
    userId: populatedUser?._id || rawDoc?.userId || null,
    uploadedByName:
      rawDoc?.uploadedByName ||
      populatedUser?.name ||
      populatedUser?.email ||
      fallbackUploader,
    name:
      rawDoc?.originalFileName ||
      rawDoc?.filename ||
      rawDoc?.name ||
      `Bill_${idx + 1}`,
    type: (rawDoc?.fileType || rawDoc?.type || 'IMAGE').toUpperCase(),
    size: rawDoc?.size || '—',
    uploadDate: rawDoc?.createdAt
      ? new Date(rawDoc.createdAt).toLocaleDateString('en-GB', {
          day: '2-digit',
          month: 'short',
          year: 'numeric'
        })
      : rawDoc?.uploadDate || 'Today',
    status: normalizeStatusValue(rawDoc?.status),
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

function StatusBadgeToggle({ doc, updating, onToggle }) {
  const status = normalizeStatusValue(doc.status);
  const isPending = status === 'Pending';
  return (
    <button
      type="button"
      disabled={updating}
      onClick={() => onToggle(doc)}
      title={`Click to mark as ${isPending ? 'Completed' : 'Pending'}`}
      className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border transition whitespace-nowrap ${
        isPending
          ? 'bg-amber-500/15 text-amber-300 border-amber-500/35 hover:bg-amber-500/25'
          : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35 hover:bg-emerald-500/25'
      }`}
    >
      {updating ? '...' : `${status} ⇄`}
    </button>
  );
}

function BillFilterBar({
  supplierFilter,
  setSupplierFilter,
  merchantOptions,
  fileTypeFilter,
  setFileTypeFilter,
  statusFilter,
  setStatusFilter,
  sortBy,
  setSortBy,
  searchQuery,
  setSearchQuery
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full text-xs sm:text-sm">
      <select
        value={supplierFilter}
        onChange={(e) => setSupplierFilter(e.target.value)}
        aria-label="Filter by supplier"
        className="bg-slate-950 border border-slate-700/80 rounded-xl px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500 max-w-[145px]"
      >
        <option value="ALL">All Suppliers</option>
        {merchantOptions.map((m) => (
          <option key={m} value={m}>
            {m}
          </option>
        ))}
      </select>

      <select
        value={fileTypeFilter}
        onChange={(e) => setFileTypeFilter(e.target.value)}
        aria-label="Filter by file type"
        className="bg-slate-950 border border-slate-700/80 rounded-xl px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
      >
        <option value="ALL">All Formats</option>
        <option value="PDF">PDF Only</option>
        <option value="IMAGE">Images Only</option>
      </select>

      <select
        value={statusFilter}
        onChange={(e) => setStatusFilter(e.target.value)}
        aria-label="Filter by bill status"
        className="bg-slate-950 border border-slate-700/80 rounded-xl px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
      >
        <option value="ALL">All Statuses</option>
        <option value="Completed">Completed</option>
        <option value="Pending">Pending</option>
      </select>

      <select
        value={sortBy}
        onChange={(e) => setSortBy(e.target.value)}
        aria-label="Sort bills"
        className="bg-slate-950 border border-slate-700/80 rounded-xl px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
      >
        <option value="NEWEST">Newest First</option>
        <option value="AMOUNT_HIGH">Amount: High to Low</option>
        <option value="AMOUNT_LOW">Amount: Low to High</option>
      </select>

      <input
        type="text"
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        placeholder="Search bill or supplier..."
        className="w-40 sm:w-48 bg-stone-50 text-slate-900 border border-stone-300 rounded-xl px-3 py-1.5 text-xs placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
      />
    </div>
  );
}

function PaginationControls({
  pageSize,
  setPageSize,
  filteredCount,
  safePage,
  totalPages,
  setCurrentPage
}) {
  if (filteredCount === 0) return null;
  return (
    <div className="pt-2.5 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm text-slate-400">
      <div className="flex items-center gap-2">
        <span>Show</span>
        <select
          value={pageSize}
          onChange={(e) => setPageSize(Number(e.target.value))}
          aria-label="Rows per page"
          className="bg-slate-950 border border-slate-700/80 rounded-lg px-2.5 py-1 text-xs text-white focus:outline-none focus:border-indigo-500"
        >
          <option value={10}>10</option>
          <option value={25}>25</option>
          <option value={50}>50</option>
        </select>
        <span>
          of {filteredCount} matching bills (Page {safePage} of {totalPages})
        </span>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
          className="px-3 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 disabled:opacity-40 text-slate-200 border border-slate-700/80 font-semibold transition"
        >
          Previous
        </button>
        <button
          type="button"
          disabled={safePage >= totalPages}
          onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
          className="px-3 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 disabled:opacity-40 text-slate-200 border border-slate-700/80 font-semibold transition"
        >
          Next
        </button>
      </div>
    </div>
  );
}

export default function Dashboard({ onDocumentProcessed }) {
  const [activeTab, setActiveTab] = useState('workspace');
  const [selectedDoc, setSelectedDoc] = useState(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [supplierFilter, setSupplierFilter] = useState('ALL');
  const [fileTypeFilter, setFileTypeFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState('NEWEST');
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  const [deletingId, setDeletingId] = useState(null);
  const [updatingStatusId, setUpdatingStatusId] = useState(null);
  const [loadingDocs, setLoadingDocs] = useState(false);
  const [statusNotice, setStatusNotice] = useState('');
  const [currentUser, setCurrentUser] = useState(getStoredUser);
  const [localDocs, setLocalDocs] = useState([]);

  const [chartType, setChartType] = useState('bar');
  const [timeframe, setTimeframe] = useState('month');
  const [selectedMerchant, setSelectedMerchant] = useState('ALL');
  const [analyticsStatusFilter, setAnalyticsStatusFilter] = useState('ALL');
  const [savedSnapshot, setSavedSnapshot] = useState(null);
  const [savingAnalytics, setSavingAnalytics] = useState(false);

  const navigate = useNavigate();
  const location = useLocation();

  const isAdmin = currentUser.role === 'admin';

  const loadBillsForUser = useCallback(async (userObj) => {
    const uid = userObj?.id || 'guest';
    const userRole = normalizeRole(userObj?.role);
    const token = localStorage.getItem('idp_token');

    if (!token || uid === 'guest') {
      setLocalDocs([]);
      return;
    }

    const cachedUserBills = readUserLocalBills(uid, userRole).filter(
      (b) => userRole === 'admin' || !b.ownerId || b.ownerId === uid
    );
    setLocalDocs(cachedUserBills);

    setLoadingDocs(true);
    try {
      const endpoint =
        userRole === 'admin'
          ? `${API_BASE}/api/documents/admin/all`
          : `${API_BASE}/api/documents`;

      const res = await axios.get(endpoint, {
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
        writeUserLocalBills(uid, normalized, userRole);
      }
    } catch {
      setLocalDocs(cachedUserBills);
    } finally {
      setLoadingDocs(false);
    }
  }, []);

  const fetchAnalyticsSnapshot = useCallback(async () => {
    const token = localStorage.getItem('idp_token');
    if (!token) return;
    try {
      const res = await axios.get(`${API_BASE}/api/analytics`, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 8000
      });
      if (res.data?.snapshot) {
        setSavedSnapshot(res.data.snapshot);
      }
    } catch {
      // Ignore if endpoint isn't called yet
    }
  }, []);

  useEffect(() => {
    const latestUser = getStoredUser();
    setCurrentUser(latestUser);
    setSelectedDoc(null);
    loadBillsForUser(latestUser);
    fetchAnalyticsSnapshot();
  }, [location.pathname, location.key, loadBillsForUser, fetchAnalyticsSnapshot]);

  useEffect(() => {
    const stateTab = location.state?.tab;
    const validTabs = ['workspace', 'rag', 'documents', 'analytics', 'insights', 'statement'];

    if (stateTab && validTabs.includes(stateTab)) {
      setActiveTab(stateTab);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key]);

  useEffect(() => {
    const syncUser = () => {
      const latestUser = getStoredUser();
      setCurrentUser(latestUser);
      setSelectedDoc(null);
      loadBillsForUser(latestUser);
      fetchAnalyticsSnapshot();
    };
    window.addEventListener('storage', syncUser);
    return () => window.removeEventListener('storage', syncUser);
  }, [loadBillsForUser, fetchAnalyticsSnapshot]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, statusFilter, supplierFilter, fileTypeFilter, sortBy, pageSize, activeTab]);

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
      'idp_role',
      'idp_user_name',
      'user',
      'currentUser',
      'authUser',
      'userName',
      'name'
    ].forEach((k) => localStorage.removeItem(k));
    setLocalDocs([]);
    setSelectedDoc(null);
    setSavedSnapshot(null);
    const guestUser = getStoredUser();
    setCurrentUser(guestUser);
    navigate('/');
  };

  const handleDocumentAdded = (newDoc) => {
    const docWithOwner = {
      ...newDoc,
      type: (newDoc.type || 'IMAGE').toUpperCase(),
      status: normalizeStatusValue(newDoc.status),
      ownerId: currentUser.id,
      uploadedByName: newDoc.uploadedByName || currentUser.name
    };
    setLocalDocs((prev) => {
      const updated = [docWithOwner, ...prev];
      writeUserLocalBills(currentUser.id, updated, currentUser.role);
      return updated;
    });
    if (onDocumentProcessed) {
      onDocumentProcessed(docWithOwner);
    }
  };

  const handleStatusUpdatedFromWorkspace = (docId, nextStatus) => {
    const normalized = normalizeStatusValue(nextStatus);
    setLocalDocs((prev) => {
      const updated = prev.map((item) =>
        item.id === docId || item._id === docId || item.documentId === docId
          ? { ...item, status: normalized }
          : item
      );
      writeUserLocalBills(currentUser.id, updated, currentUser.role);
      return updated;
    });
  };

  const handleToggleBillStatus = async (docItem) => {
    const docId = docItem?._id || docItem?.id;
    if (!docId || updatingStatusId) return;

    const currentStatus = normalizeStatusValue(docItem.status);
    const nextStatus = currentStatus === 'Pending' ? 'Completed' : 'Pending';
    setUpdatingStatusId(docId);

    const token = localStorage.getItem('idp_token');
    if (token) {
      try {
        await axios.patch(
          `${API_BASE}/api/documents/${encodeURIComponent(docId)}/status`,
          { status: nextStatus },
          { headers: { Authorization: `Bearer ${token}` }, timeout: 8000 }
        );
      } catch {
        // Keep UI responsive if server patch fails
      }
    }

    setLocalDocs((prev) => {
      const updated = prev.map((item) =>
        item.id === docId || item._id === docId
          ? { ...item, status: nextStatus }
          : item
      );
      writeUserLocalBills(currentUser.id, updated, currentUser.role);
      return updated;
    });

    if (selectedDoc?.id === docId || selectedDoc?._id === docId) {
      setSelectedDoc((prev) => (prev ? { ...prev, status: nextStatus } : prev));
    }

    setUpdatingStatusId(null);
    showNotice(`Bill marked as ${nextStatus}.`);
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
      writeUserLocalBills(currentUser.id, remaining, currentUser.role);
      return remaining;
    });
    if (selectedDoc?.id === docId || selectedDoc?._id === docId) {
      setSelectedDoc(null);
    }
    setDeletingId(null);

    showNotice(
      deletedFromServer
        ? 'Bill permanently deleted from your account.'
        : 'Bill removed from your account list.'
    );
  };

  const docList = localDocs;

  const merchantOptions = useMemo(() => {
    const set = new Set();
    docList.forEach((d) => {
      if (d.vendor && d.vendor.trim()) {
        set.add(d.vendor.trim());
      }
    });
    return Array.from(set);
  }, [docList]);

  const hasActiveListFilters =
    searchQuery.trim() !== '' ||
    statusFilter !== 'ALL' ||
    supplierFilter !== 'ALL' ||
    fileTypeFilter !== 'ALL' ||
    sortBy !== 'NEWEST';

  const resetListFilters = () => {
    setSearchQuery('');
    setStatusFilter('ALL');
    setSupplierFilter('ALL');
    setFileTypeFilter('ALL');
    setSortBy('NEWEST');
    setCurrentPage(1);
  };

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matched = docList.filter((d) => {
      const docStatus = normalizeStatusValue(d.status);
      const matchesStatus =
        statusFilter === 'ALL' ||
        docStatus.toLowerCase() === statusFilter.toLowerCase();
      if (!matchesStatus) return false;

      const matchesSupplier =
        supplierFilter === 'ALL' ||
        (d.vendor || '').trim() === supplierFilter;
      if (!matchesSupplier) return false;

      const matchesType =
        fileTypeFilter === 'ALL' ||
        (d.type || 'IMAGE').toUpperCase() === fileTypeFilter;
      if (!matchesType) return false;

      if (!q) return true;
      return (
        (d.name || '').toLowerCase().includes(q) ||
        (d.vendor || '').toLowerCase().includes(q) ||
        (d.total || '').toLowerCase().includes(q) ||
        (d.date || '').toLowerCase().includes(q) ||
        (d.uploadedByName || '').toLowerCase().includes(q) ||
        docStatus.toLowerCase().includes(q)
      );
    });

    if (sortBy === 'AMOUNT_HIGH') {
      return [...matched].sort(
        (a, b) =>
          extractCurrencyAndAmount(b.total).amount -
          extractCurrencyAndAmount(a.total).amount
      );
    }
    if (sortBy === 'AMOUNT_LOW') {
      return [...matched].sort(
        (a, b) =>
          extractCurrencyAndAmount(a.total).amount -
          extractCurrencyAndAmount(b.total).amount
      );
    }
    return matched;
  }, [docList, searchQuery, statusFilter, supplierFilter, fileTypeFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredDocs.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedDocs = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredDocs.slice(start, start + pageSize);
  }, [filteredDocs, safePage, pageSize]);

  const activeSummaryDocs = hasActiveListFilters ? filteredDocs : docList;

  const currencySummary = useMemo(() => {
    const totals = { USD: 0, NZD: 0, INR: 0 };
    activeSummaryDocs.forEach((d) => {
      const { currency, amount } = extractCurrencyAndAmount(d.total);
      totals[currency] = (totals[currency] || 0) + amount;
    });
    return totals;
  }, [activeSummaryDocs]);

  const supplierSummary = useMemo(() => {
    const map = new Map();
    activeSummaryDocs.forEach((d) => {
      const vendor = (d.vendor || 'Unspecified Supplier').trim();
      const { currency, amount } = extractCurrencyAndAmount(d.total);
      const prefix = currency === 'INR' ? '₹' : currency === 'NZD' ? 'NZD$' : '$';
      const current = map.get(vendor) || { vendor, count: 0, totalByCurr: {} };
      current.count += 1;
      current.totalByCurr[prefix] = (current.totalByCurr[prefix] || 0) + amount;
      map.set(vendor, current);
    });
    return Array.from(map.values()).slice(0, 6);
  }, [activeSummaryDocs]);

  const avgConfidence =
    activeSummaryDocs.length > 0
      ? (
          activeSummaryDocs.reduce((sum, d) => sum + (parseFloat(d.confidence) || 98.5), 0) /
          activeSummaryDocs.length
        ).toFixed(1)
      : '—';

  const analyticsFilteredDocs = useMemo(() => {
    return docList.filter((d) => {
      const matchesMerchant =
        selectedMerchant === 'ALL' || (d.vendor || '').trim() === selectedMerchant;
      const matchesStatus =
        analyticsStatusFilter === 'ALL' ||
        normalizeStatusValue(d.status).toLowerCase() ===
          analyticsStatusFilter.toLowerCase();
      return matchesMerchant && matchesStatus;
    });
  }, [docList, selectedMerchant, analyticsStatusFilter]);

  const chartSeries = useMemo(
    () => buildPeriodSeries(analyticsFilteredDocs, timeframe),
    [analyticsFilteredDocs, timeframe]
  );

  const analyticsMetrics = useMemo(() => {
    const totalBills = analyticsFilteredDocs.length;
    const totalSpend = analyticsFilteredDocs.reduce(
      (sum, d) => sum + extractCurrencyAndAmount(d.total).amount,
      0
    );
    const avgBillAmount = totalBills > 0 ? totalSpend / totalBills : 0;

    const vendorTotals = new Map();
    docList.forEach((d) => {
      const v = (d.vendor || 'Unspecified Supplier').trim();
      vendorTotals.set(v, (vendorTotals.get(v) || 0) + extractCurrencyAndAmount(d.total).amount);
    });

    let topMerchant = 'None';
    let topVal = -1;
    vendorTotals.forEach((val, key) => {
      if (val > topVal) {
        topVal = val;
        topMerchant = key;
      }
    });

    let growthPct = null;
    if (chartSeries.length >= 2) {
      const prev = chartSeries[chartSeries.length - 2].amount;
      const curr = chartSeries[chartSeries.length - 1].amount;
      if (prev > 0) {
        growthPct = (((curr - prev) / prev) * 100).toFixed(1);
      } else if (curr > 0) {
        growthPct = '100.0';
      }
    }

    return {
      totalBills,
      totalSpend: Number(totalSpend.toFixed(2)),
      avgBillAmount: Number(avgBillAmount.toFixed(2)),
      topMerchant,
      growthPct
    };
  }, [analyticsFilteredDocs, chartSeries, docList]);

  const syncAnalyticsSummary = useCallback(async () => {
    const token = localStorage.getItem('idp_token');
    if (!token) {
      showNotice('Sign in to sync your analytics summary.');
      return;
    }

    setSavingAnalytics(true);
    try {
      const allSpend = docList.reduce(
        (sum, d) => sum + extractCurrencyAndAmount(d.total).amount,
        0
      );
      const allAvg = docList.length > 0 ? allSpend / docList.length : 0;

      const payload = {
        totalBills: docList.length,
        totalSpend: Number(allSpend.toFixed(2)),
        avgBillAmount: Number(allAvg.toFixed(2)),
        topMerchant: analyticsMetrics.topMerchant,
        weeklySummary: buildPeriodSeries(docList, 'week'),
        monthlySummary: buildPeriodSeries(docList, 'month'),
        yearlySummary: buildPeriodSeries(docList, 'year')
      };

      const res = await axios.post(`${API_BASE}/api/analytics`, payload, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 8000
      });

      if (res.data?.snapshot) {
        setSavedSnapshot(res.data.snapshot);
        showNotice('Analytics summary updated.');
      }
    } catch {
      showNotice('Could not sync analytics right now.');
    } finally {
      setSavingAnalytics(false);
    }
  }, [docList, analyticsMetrics.topMerchant]);

  useEffect(() => {
    if (activeTab === 'analytics' && docList.length > 0) {
      syncAnalyticsSummary();
    }
  }, [activeTab]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleCopyStatementSummary = () => {
    if (activeSummaryDocs.length === 0) return;
    const lines = activeSummaryDocs.map(
      (d, i) =>
        `${i + 1}. ${d.name} | Supplier: ${d.vendor || '—'} | Status: ${normalizeStatusValue(
          d.status
        )} | Total: ${d.total || '—'}`
    );
    navigator.clipboard?.writeText(
      `Uploaded Bills for ${currentUser.name} (${activeSummaryDocs.length} bills):\n${lines.join('\n')}`
    );
    showNotice('Copied bill summary to clipboard.');
  };

  const handleDownloadPdfStatement = useCallback(() => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();

    doc.setFillColor(30, 27, 75);
    doc.rect(0, 0, pageWidth, 118, 'F');

    doc.setFillColor(79, 70, 229);
    doc.rect(0, 114, pageWidth, 4, 'F');

    doc.setTextColor(165, 180, 252);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(
      isAdmin
        ? 'DOCUPULSE AI  •  ADMIN AUDIT BILL STATEMENT'
        : 'DOCUPULSE AI  •  PRIVATE MERCHANT BILL STATEMENT',
      40,
      38
    );

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(20);
    doc.text('Bill & Expense Summary', 40, 64);

    doc.setTextColor(203, 213, 225);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text(
      `Generated by: ${currentUser.name} (${isAdmin ? 'Admin' : 'Merchant'})   |   Date: 02 Dec 2026   |   Avg Accuracy: ${avgConfidence === '—' ? 'N/A' : `${avgConfidence}%`}`,
      40,
      88
    );

    doc.setFillColor(49, 46, 129);
    doc.roundedRect(pageWidth - 145, 36, 105, 54, 8, 8, 'F');
    doc.setTextColor(199, 210, 254);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.text(isAdmin ? 'ALL BILLS' : 'YOUR BILLS', pageWidth - 132, 54);
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(18);
    doc.text(String(activeSummaryDocs.length), pageWidth - 132, 78);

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
      `Totals by Currency   •   ${summaryParts.join('    |    ') || 'No bills uploaded'}`,
      52,
      cursorY + 5
    );

    cursorY += 34;

    const tableBody =
      activeSummaryDocs.length > 0
        ? activeSummaryDocs.map((item, index) => [
            `#${index + 1}`,
            item.name || '—',
            item.vendor || '—',
            normalizeStatusValue(item.status),
            item.date || '—',
            String(item.total || '—').replace('₹', 'Rs. ')
          ])
        : [['—', 'No receipts or PDFs uploaded', '—', '—', '—', '—']];

    autoTable(doc, {
      startY: cursorY,
      margin: { left: 40, right: 40 },
      head: [['#', 'Bill / PDF', 'Supplier', 'Status', 'Date', 'Amount']],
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
        1: { cellWidth: 125, fontStyle: 'bold', textColor: [15, 23, 42] },
        2: { cellWidth: 140, textColor: [51, 65, 85] },
        3: { cellWidth: 72, halign: 'center', fontStyle: 'bold', textColor: [79, 70, 229] },
        4: { cellWidth: 85, textColor: [71, 85, 105] },
        5: { cellWidth: 61, halign: 'right', fontStyle: 'bold', textColor: [5, 150, 105] }
      }
    });

    const finalY = doc.lastAutoTable?.finalY ? doc.lastAutoTable.finalY + 26 : 680;
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `${isAdmin ? 'Admin audit statement' : `Private statement for ${currentUser.name} only`} • Generated by DocuPulse AI.`,
      40,
      Math.min(finalY, doc.internal.pageSize.getHeight() - 36)
    );

    doc.save(
      isAdmin
        ? 'DocuPulse_Admin_Audit_Statement.pdf'
        : 'DocuPulse_Merchant_Bill_Statement.pdf'
    );
  }, [activeSummaryDocs, avgConfidence, currencySummary, currentUser.name, isAdmin]);

  useEffect(() => {
    const params = new URLSearchParams(location.search || '');
    if (params.get('downloadPdf') !== '1') return;

    const qSupplier = params.get('supplier');
    const qType = params.get('type');
    const qStatus = params.get('status');
    const qSort = params.get('sort');
    const qSearch = params.get('q');

    if (qSupplier) setSupplierFilter(qSupplier);
    if (qType) setFileTypeFilter(qType);
    if (qStatus) setStatusFilter(qStatus);
    if (qSort) setSortBy(qSort);
    if (qSearch !== null) setSearchQuery(qSearch);
    setActiveTab('statement');

    const timer = setTimeout(() => {
      handleDownloadPdfStatement();
    }, 250);

    return () => clearTimeout(timer);
  }, [location.key, location.search, handleDownloadPdfStatement]);

  return (
    <div className="relative h-screen bg-slate-950 text-slate-100 text-xs sm:text-sm flex overflow-hidden">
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

      <aside className="z-10 w-64 min-w-[16rem] shrink-0 bg-gradient-to-br from-cyan-950/45 via-slate-900/90 to-purple-950/45 backdrop-blur-xl border-r border-slate-800/90 p-4 flex flex-col justify-between h-screen overflow-y-auto">
        <div className="space-y-4">
          <div
            onClick={() => navigate('/')}
            className="flex items-center gap-2.5 px-1 cursor-pointer group"
          >
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-cyan-500 to-purple-600 group-hover:from-cyan-400 group-hover:to-purple-500 text-white font-bold text-xs flex items-center justify-center shadow-md shadow-purple-950/50 border border-cyan-300/35 transition shrink-0">
              IDP
            </div>
            <div className="min-w-0">
              <span className="text-sm sm:text-base font-bold text-white tracking-tight block leading-none truncate">
                DocuPulse AI
              </span>
              <span className="text-xs text-slate-400 mt-1 block truncate">
                {isAdmin ? 'Admin Control Hub' : 'Merchant Bill Hub'}
              </span>
            </div>
          </div>

          <nav className="space-y-1 text-xs sm:text-sm font-medium">
            <button
              type="button"
              onClick={startNewExtraction}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl transition ${
                activeTab === 'workspace' && !selectedDoc
                  ? `${GRADIENT_PRIMARY_BTN} font-semibold`
                  : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
              }`}
            >
              <span>Scan Bill</span>
              <span className="text-xs px-2 py-0.5 rounded-md bg-white/15 text-white">
                Upload
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('documents')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl transition ${
                activeTab === 'documents'
                  ? `${GRADIENT_PRIMARY_BTN} font-semibold`
                  : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
              }`}
            >
              <span>{isAdmin ? 'All Uploaded Bills' : 'My Uploaded Bills'}</span>
              <span className="text-xs px-2 py-0.5 rounded-md bg-slate-800/90 text-slate-200 tabular-nums">
                {docList.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('analytics')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl transition ${
                activeTab === 'analytics'
                  ? `${GRADIENT_PRIMARY_BTN} font-semibold`
                  : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
              }`}
            >
              <span>Analytics</span>
              <span className="text-xs text-cyan-200 font-semibold">Graphs</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('insights')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl transition ${
                activeTab === 'insights'
                  ? `${GRADIENT_PRIMARY_BTN} font-semibold`
                  : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
              }`}
            >
              <span>Expense Tracker</span>
              <span className="text-xs text-emerald-300 font-semibold tabular-nums">
                {isAdmin ? 'Admin' : 'Private'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('statement')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl transition ${
                activeTab === 'statement'
                  ? `${GRADIENT_PRIMARY_BTN} font-semibold`
                  : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
              }`}
            >
              <span>PDF Bill Report</span>
              <span className="text-xs text-indigo-200 font-semibold">PDF</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('rag')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl transition ${
                activeTab === 'rag'
                  ? `${GRADIENT_PRIMARY_BTN} font-semibold`
                  : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
              }`}
            >
              <span>Ask My Bills (RAG)</span>
              <span className="text-xs text-cyan-200 font-semibold">Multi</span>
            </button>
          </nav>

          <div className="bg-gradient-to-r from-cyan-950/70 via-slate-950/95 to-purple-950/70 border border-slate-800/90 rounded-xl p-3 space-y-2 text-xs sm:text-sm">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">
                {isAdmin ? 'Total System Bills' : 'Your Uploaded Bills'}
              </span>
              <span className="font-semibold text-white tabular-nums">{docList.length}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Read Accuracy</span>
              <span className="font-semibold text-emerald-400 tabular-nums">
                {avgConfidence === '—' ? '—' : `${avgConfidence}%`}
              </span>
            </div>
            <button
              type="button"
              onClick={handleDownloadPdfStatement}
              className={`w-full mt-0.5 py-1.5 px-2.5 rounded-lg text-xs font-semibold text-center ${GRADIENT_PRIMARY_BTN}`}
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
              <p className="text-xs sm:text-sm font-semibold text-white truncate">{currentUser.name}</p>
              <p className="text-xs text-emerald-400">
                ● {isAdmin ? 'Admin Role' : 'Merchant Role'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSignOut}
            className="w-full py-1.5 px-3 rounded-xl text-xs sm:text-sm font-semibold text-rose-300 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 transition text-center"
          >
            Sign Out
          </button>
        </div>
      </aside>

      <main className="relative z-10 flex-1 min-w-0 h-screen p-4 lg:p-5 overflow-y-auto overflow-x-hidden text-xs sm:text-sm">
        {statusNotice && (
          <div className="max-w-6xl mx-auto mb-3 px-4 py-2 rounded-xl bg-indigo-950/80 border border-indigo-500/40 text-indigo-200 text-xs sm:text-sm flex items-center justify-between gap-3">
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
            onStatusUpdated={handleStatusUpdatedFromWorkspace}
          />
        )}

        {activeTab === 'rag' && (
          <div className="max-w-7xl mx-auto">
            <MultiBillRagRoom
              documents={docList}
              userName={currentUser.name}
            />
          </div>
        )}

        {activeTab === 'analytics' && (
          <div className="max-w-6xl mx-auto space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                  {isAdmin ? 'Admin Global Bill Analytics' : 'Merchant Growth & Bill Analytics'}
                </h1>
                <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
                  Switch Bar and Line graphs and filter by merchant, status, or Week / Month / Year.
                </p>
              </div>

              <button
                type="button"
                disabled={savingAnalytics}
                onClick={syncAnalyticsSummary}
                className={`disabled:opacity-50 text-xs sm:text-sm font-semibold px-4 py-2 rounded-xl ${GRADIENT_PRIMARY_BTN}`}
              >
                {savingAnalytics ? 'Syncing...' : 'Sync Summary'}
              </button>
            </div>

            <div className="bg-gradient-to-br from-cyan-950/45 via-slate-900/90 to-purple-950/45 backdrop-blur-xl border border-slate-800 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
              <div className="flex flex-wrap items-center gap-3">
                <div className="space-y-1">
                  <label className="text-xs text-slate-400 block">Merchant Filter</label>
                  <select
                    value={selectedMerchant}
                    onChange={(e) => setSelectedMerchant(e.target.value)}
                    className="bg-slate-950 border border-slate-700/80 rounded-xl px-3 py-1.5 text-xs sm:text-sm text-white focus:outline-none focus:border-indigo-500"
                  >
                    <option value="ALL">All Merchants ({docList.length})</option>
                    {merchantOptions.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs text-slate-400 block">Bill Status</label>
                  <select
                    value={analyticsStatusFilter}
                    onChange={(e) => setAnalyticsStatusFilter(e.target.value)}
                    className="bg-slate-950 border border-slate-700/80 rounded-xl px-3 py-1.5 text-xs sm:text-sm text-white focus:outline-none focus:border-indigo-500"
                  >
                    <option value="ALL">All Statuses</option>
                    <option value="Completed">Completed</option>
                    <option value="Pending">Pending</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <span className="text-xs text-slate-400 block">Time Period</span>
                  <div className="inline-flex rounded-xl bg-slate-950 border border-slate-800 p-1">
                    {[
                      { id: 'week', label: 'Week' },
                      { id: 'month', label: 'Month' },
                      { id: 'year', label: 'Year' }
                    ].map((tf) => (
                      <button
                        key={tf.id}
                        type="button"
                        onClick={() => setTimeframe(tf.id)}
                        className={`px-3 py-1 rounded-lg font-semibold transition ${
                          timeframe === tf.id
                            ? 'bg-indigo-600 text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {tf.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <span className="text-xs text-slate-400 block">Graph Type</span>
                <div className="inline-flex rounded-xl bg-slate-950 border border-slate-800 p-1">
                  {[
                    { id: 'bar', label: 'Bar Graph' },
                    { id: 'line', label: 'Line Graph' }
                  ].map((gt) => (
                    <button
                      key={gt.id}
                      type="button"
                      onClick={() => setChartType(gt.id)}
                      className={`px-3 py-1 rounded-lg font-semibold transition ${
                        chartType === gt.id
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {gt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="bg-gradient-to-br from-cyan-950/45 via-slate-900/90 to-purple-950/45 backdrop-blur-xl border border-slate-800 rounded-2xl p-3.5">
                <span className="text-xs text-slate-400">Filtered Bills</span>
                <p className="text-xl font-bold text-white mt-0.5 tabular-nums">
                  {analyticsMetrics.totalBills}
                </p>
                <span className="text-xs text-slate-400">
                  {selectedMerchant === 'ALL' ? 'Across all merchants' : selectedMerchant}
                </span>
              </div>

              <div className="bg-gradient-to-br from-cyan-950/45 via-slate-900/90 to-purple-950/45 backdrop-blur-xl border border-slate-800 rounded-2xl p-3.5">
                <span className="text-xs text-slate-400">Total Bill Value</span>
                <p className="text-xl font-bold text-emerald-300 mt-0.5 tabular-nums">
                  {analyticsMetrics.totalSpend.toFixed(2)}
                </p>
                <span className="text-xs text-slate-400">
                  Avg/bill: {analyticsMetrics.avgBillAmount.toFixed(2)}
                </span>
              </div>

              <div className="bg-gradient-to-br from-cyan-950/45 via-slate-900/90 to-purple-950/45 backdrop-blur-xl border border-slate-800 rounded-2xl p-3.5">
                <span className="text-xs text-slate-400">Period Growth</span>
                <p className="text-xl font-bold text-cyan-300 mt-0.5 tabular-nums">
                  {analyticsMetrics.growthPct === null
                    ? '—'
                    : `${Number(analyticsMetrics.growthPct) >= 0 ? '+' : ''}${analyticsMetrics.growthPct}%`}
                </p>
                <span className="text-xs text-slate-400">
                  Vs previous {timeframe} bucket
                </span>
              </div>

              <div className="bg-gradient-to-br from-cyan-950/45 via-slate-900/90 to-purple-950/45 backdrop-blur-xl border border-slate-800 rounded-2xl p-3.5">
                <span className="text-xs text-slate-400">Top Merchant</span>
                <p className="text-sm sm:text-base font-bold text-indigo-300 mt-1 truncate">
                  {analyticsMetrics.topMerchant}
                </p>
                <span className="text-xs text-slate-400">Highest total spend</span>
              </div>
            </div>

            <div className="bg-gradient-to-br from-cyan-950/45 via-slate-900/90 to-purple-950/45 backdrop-blur-xl border border-slate-800 rounded-2xl p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-white">
                  {chartType === 'bar' ? 'Bar Growth Chart' : 'Line Growth Chart'} •{' '}
                  {timeframe.charAt(0).toUpperCase() + timeframe.slice(1)}ly View
                </h2>
                <span className="text-xs text-slate-400">
                  {selectedMerchant === 'ALL' ? 'All Merchants' : selectedMerchant}
                  {analyticsStatusFilter !== 'ALL' ? ` • ${analyticsStatusFilter}` : ''}
                </span>
              </div>

              <GrowthChart series={chartSeries} chartType={chartType} />
            </div>

            <div className="bg-gradient-to-br from-cyan-950/45 via-slate-900/90 to-purple-950/45 backdrop-blur-xl border border-slate-800 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
              <p className="text-slate-300">
                Summary for <strong className="text-white">{currentUser.name}</strong>:{' '}
                <strong className="text-white">{savedSnapshot?.totalBills ?? docList.length}</strong>{' '}
                total bills • Spend{' '}
                <strong className="text-emerald-300">
                  {(savedSnapshot?.totalSpend ?? analyticsMetrics.totalSpend).toFixed(2)}
                </strong>{' '}
                • Top:{' '}
                <strong className="text-indigo-300">
                  {savedSnapshot?.topMerchant ?? analyticsMetrics.topMerchant}
                </strong>
              </p>
              <span className="text-xs text-emerald-400">
                {savedSnapshot?.updatedAt
                  ? `Updated: ${new Date(savedSnapshot.updatedAt).toLocaleString('en-GB')}`
                  : 'Up to date'}
              </span>
            </div>
          </div>
        )}

        {activeTab === 'documents' && (
          <div className="max-w-6xl mx-auto space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                  {isAdmin
                    ? 'Admin Audit — All Uploaded Bills & Receipts'
                    : `${currentUser.name}'s Uploaded Bills & Receipts`}
                </h1>
                <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
                  Filter by status, supplier, format, or amount—or click a status pill to toggle it.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {activeSummaryDocs.length > 0 && (
                  <button
                    type="button"
                    onClick={handleCopyStatementSummary}
                    className="bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 text-xs font-semibold px-3 py-2 rounded-xl transition"
                  >
                    Copy Summary
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleDownloadPdfStatement}
                  className="bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 text-xs font-semibold px-3.5 py-2 rounded-xl transition"
                >
                  Download PDF
                </button>
                <button
                  type="button"
                  onClick={startNewExtraction}
                  className={`text-xs font-semibold px-3.5 py-2 rounded-xl ${GRADIENT_PRIMARY_BTN}`}
                >
                  + Scan New Bill
                </button>
              </div>
            </div>

            <div className="bg-gradient-to-br from-cyan-950/45 via-slate-900/90 to-purple-950/45 backdrop-blur-xl border border-slate-800 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs sm:text-sm font-semibold text-white">
                  Bills ({filteredDocs.length})
                </span>
                {hasActiveListFilters && (
                  <button
                    type="button"
                    onClick={resetListFilters}
                    className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-indigo-300 transition"
                  >
                    Reset
                  </button>
                )}
              </div>

              <BillFilterBar
                supplierFilter={supplierFilter}
                setSupplierFilter={setSupplierFilter}
                merchantOptions={merchantOptions}
                fileTypeFilter={fileTypeFilter}
                setFileTypeFilter={setFileTypeFilter}
                statusFilter={statusFilter}
                setStatusFilter={setStatusFilter}
                sortBy={sortBy}
                setSortBy={setSortBy}
                searchQuery={searchQuery}
                setSearchQuery={setSearchQuery}
              />
            </div>

            <div className="bg-gradient-to-br from-cyan-950/45 via-slate-900/90 to-purple-950/45 backdrop-blur-xl border border-slate-800 rounded-2xl overflow-hidden">
              <div className="overflow-x-auto max-w-full">
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-slate-800 text-xs text-slate-400 bg-slate-950/50">
                      <th className="py-3 px-4 font-medium">Uploaded Bill / PDF</th>
                      <th className="py-3 px-4 font-medium">Supplier / Store</th>
                      <th className="py-3 px-4 font-medium">Uploaded By</th>
                      <th className="py-3 px-4 font-medium">Status</th>
                      <th className="py-3 px-4 font-medium">Date</th>
                      <th className="py-3 px-4 font-medium">Total Amount</th>
                      <th className="py-3 px-4 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {loadingDocs ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-400">
                          Loading {isAdmin ? 'all merchant' : `${currentUser.name}'s`} uploaded bills...
                        </td>
                      </tr>
                    ) : (
                      paginatedDocs.map((doc) => {
                        const rowId = doc._id || doc.id;
                        const isDeleting = deletingId === rowId;
                        return (
                          <tr key={rowId} className="hover:bg-slate-800/40 transition">
                            <td className="py-3 px-4 font-semibold text-white">
                              <div className="flex items-center gap-2">
                                <span className="truncate max-w-[180px]">{doc.name}</span>
                                <span className="text-xs px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-normal shrink-0">
                                  {doc.type || 'IMAGE'}
                                </span>
                              </div>
                            </td>
                            <td className="py-3 px-4 text-slate-300 truncate max-w-[160px]">
                              {doc.vendor || '—'}
                            </td>
                            <td className="py-3 px-4 text-indigo-300 font-medium whitespace-nowrap">
                              {doc.uploadedByName || currentUser.name}
                            </td>
                            <td className="py-3 px-4">
                              <StatusBadgeToggle
                                doc={doc}
                                updating={updatingStatusId === rowId}
                                onToggle={handleToggleBillStatus}
                              />
                            </td>
                            <td className="py-3 px-4 text-slate-400 tabular-nums whitespace-nowrap">
                              {doc.date || '—'}
                            </td>
                            <td className="py-3 px-4 font-semibold text-emerald-300 tabular-nums whitespace-nowrap">
                              {doc.total || '—'}
                            </td>
                            <td className="py-3 px-4 text-right space-x-3 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => openDocumentInWorkspace(doc)}
                                className="text-indigo-400 hover:text-indigo-300 font-semibold"
                              >
                                Ask / View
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
                    {!loadingDocs && filteredDocs.length === 0 && (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-400">
                          {docList.length === 0
                            ? `No receipts or PDFs uploaded yet. Click "+ Scan New Bill" to upload one.`
                            : 'No bills match your current filters.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="px-4 pb-3">
                <PaginationControls
                  pageSize={pageSize}
                  setPageSize={setPageSize}
                  filteredCount={filteredDocs.length}
                  safePage={safePage}
                  totalPages={totalPages}
                  setCurrentPage={setCurrentPage}
                />
              </div>
            </div>
          </div>
        )}

        {activeTab === 'insights' && (
          <div className="max-w-6xl mx-auto space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                  Business Expense Tracker
                </h1>
                <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
                  Filter bills by supplier, format, status, or amount.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownloadPdfStatement}
                className={`text-xs sm:text-sm font-semibold px-4 py-2 rounded-xl ${GRADIENT_PRIMARY_BTN}`}
              >
                Download PDF Statement
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              <div className="bg-gradient-to-br from-cyan-950/45 via-slate-900/90 to-purple-950/45 backdrop-blur-xl border border-slate-800 rounded-2xl p-4">
                <span className="text-xs text-slate-400">
                  {hasActiveListFilters
                    ? 'Matching Bills'
                    : isAdmin
                    ? 'All Uploaded Bills'
                    : 'Your Uploaded Bills'}
                </span>
                <p className="text-xl sm:text-2xl font-bold text-white mt-1 tabular-nums">
                  {activeSummaryDocs.length}{' '}
                  {activeSummaryDocs.length === 1 ? 'Bill' : 'Bills'}
                </p>
                <p className="text-xs text-slate-400 mt-0.5">
                  {hasActiveListFilters
                    ? `Filtered from ${docList.length} total bills`
                    : isAdmin
                    ? 'Across all merchant accounts'
                    : `Uploaded by ${currentUser.name}`}
                </p>
              </div>

              <div className="bg-gradient-to-br from-cyan-950/45 via-slate-900/90 to-purple-950/45 backdrop-blur-xl border border-slate-800 rounded-2xl p-4">
                <span className="text-xs text-slate-400">Total Spent by Currency</span>
                <div className="mt-1.5 space-y-1 text-xs tabular-nums">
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
                      <p className="text-slate-400">Upload a receipt or PDF to see totals.</p>
                    )}
                </div>
              </div>

              <div className="bg-gradient-to-br from-cyan-950/45 via-slate-900/90 to-purple-950/45 backdrop-blur-xl border border-slate-800 rounded-2xl p-4">
                <span className="text-xs text-slate-400">Extraction Accuracy</span>
                <p className="text-xl sm:text-2xl font-bold text-indigo-300 mt-1 tabular-nums">
                  {avgConfidence === '—' ? '—' : `${avgConfidence}%`}
                </p>
                <p className="text-xs text-slate-400 mt-0.5">Average across matching bills</p>
              </div>
            </div>

            {supplierSummary.length > 0 && (
              <div className="bg-gradient-to-br from-cyan-950/45 via-slate-900/90 to-purple-950/45 backdrop-blur-xl border border-slate-800 rounded-2xl p-4 space-y-2.5">
                <h2 className="text-sm font-semibold text-white">Supplier Spend Overview</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                  {supplierSummary.map((sup) => {
                    const amountText = Object.entries(sup.totalByCurr)
                      .map(([curr, val]) => `${curr}${val.toFixed(2)}`)
                      .join(' • ');
                    return (
                      <div
                        key={sup.vendor}
                        className="p-3 rounded-xl bg-gradient-to-r from-cyan-950/40 via-slate-950/90 to-purple-950/40 border border-slate-800 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-white truncate">{sup.vendor}</p>
                          <p className="text-xs text-slate-400">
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

            <div className="bg-gradient-to-br from-cyan-950/45 via-slate-900/90 to-purple-950/45 backdrop-blur-xl border border-slate-800 rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <h2 className="text-sm font-semibold text-white">
                    Bills List ({filteredDocs.length})
                  </h2>
                  {hasActiveListFilters && (
                    <button
                      type="button"
                      onClick={resetListFilters}
                      className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-indigo-300 transition"
                    >
                      Reset
                    </button>
                  )}
                </div>

                <BillFilterBar
                  supplierFilter={supplierFilter}
                  setSupplierFilter={setSupplierFilter}
                  merchantOptions={merchantOptions}
                  fileTypeFilter={fileTypeFilter}
                  setFileTypeFilter={setFileTypeFilter}
                  statusFilter={statusFilter}
                  setStatusFilter={setStatusFilter}
                  sortBy={sortBy}
                  setSortBy={setSortBy}
                  searchQuery={searchQuery}
                  setSearchQuery={setSearchQuery}
                />
              </div>

              <div className="divide-y divide-slate-800/80 text-xs sm:text-sm">
                {paginatedDocs.map((doc) => {
                  const rowId = doc._id || doc.id;
                  return (
                    <div
                      key={rowId}
                      className="py-2.5 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-semibold text-white">{doc.vendor || doc.name}</p>
                          <span className="text-xs px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                            {doc.type || 'IMAGE'}
                          </span>
                          <StatusBadgeToggle
                            doc={doc}
                            updating={updatingStatusId === rowId}
                            onToggle={handleToggleBillStatus}
                          />
                        </div>
                        <p className="text-xs text-slate-400 mt-0.5">
                          {doc.name} • Uploaded by {doc.uploadedByName || currentUser.name} •{' '}
                          {doc.date || 'Date recorded'}
                        </p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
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
                  <p className="py-5 text-center text-slate-400">
                    {docList.length === 0
                      ? `No receipts or PDFs uploaded yet.`
                      : 'No bills match your current filters.'}
                  </p>
                )}
              </div>

              <PaginationControls
                pageSize={pageSize}
                setPageSize={setPageSize}
                filteredCount={filteredDocs.length}
                safePage={safePage}
                totalPages={totalPages}
                setCurrentPage={setCurrentPage}
              />
            </div>
          </div>
        )}

        {activeTab === 'statement' && (
          <div className="max-w-5xl mx-auto space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                  PDF Bill Statement
                </h1>
                <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
                  Filter by supplier, format, or status before downloading your PDF statement.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <FilteredPdfBarcode
                  filteredDocs={filteredDocs}
                  totalCount={docList.length}
                  userName={currentUser.name}
                  supplierFilter={supplierFilter}
                  fileTypeFilter={fileTypeFilter}
                  statusFilter={statusFilter}
                  sortBy={sortBy}
                  searchQuery={searchQuery}
                  onDownloadPdf={handleDownloadPdfStatement}
                />
                {activeSummaryDocs.length > 0 && (
                  <button
                    type="button"
                    onClick={handleCopyStatementSummary}
                    className="bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 text-xs font-semibold px-3 py-2 rounded-xl transition"
                  >
                    Copy Summary
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleDownloadPdfStatement}
                  className={`text-xs font-semibold px-4 py-2 rounded-xl ${GRADIENT_PRIMARY_BTN}`}
                >
                  Download PDF Statement
                </button>
              </div>
            </div>

            <div className="bg-gradient-to-br from-cyan-950/45 via-slate-900/90 to-purple-950/45 backdrop-blur-xl border border-slate-800 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs sm:text-sm font-semibold text-white">
                  Filters ({filteredDocs.length})
                </span>
                {hasActiveListFilters && (
                  <button
                    type="button"
                    onClick={resetListFilters}
                    className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-indigo-300 transition"
                  >
                    Reset
                  </button>
                )}
              </div>

              <BillFilterBar
                supplierFilter={supplierFilter}
                setSupplierFilter={setSupplierFilter}
                merchantOptions={merchantOptions}
                fileTypeFilter={fileTypeFilter}
                setFileTypeFilter={setFileTypeFilter}
                statusFilter={statusFilter}
                setStatusFilter={setStatusFilter}
                sortBy={sortBy}
                setSortBy={setSortBy}
                searchQuery={searchQuery}
                setSearchQuery={setSearchQuery}
              />
            </div>

            <div className="bg-gradient-to-br from-cyan-950/45 via-slate-900/90 to-purple-950/45 backdrop-blur-xl border border-slate-800 rounded-2xl p-4 space-y-4 shadow-xl">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-800">
                <div>
                  <span className="text-xs font-semibold text-indigo-300">
                    {isAdmin
                      ? 'DocuPulse AI Admin Audit Summary'
                      : 'DocuPulse AI Private Merchant Summary'}
                  </span>
                  <h2 className="text-base sm:text-lg font-bold text-white mt-0.5">
                    Extracted Bills &amp; Receipts Summary
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Generated by: {currentUser.name} ({isAdmin ? 'Admin' : 'Merchant'}) • Date: 02 Dec 2026
                    {hasActiveListFilters ? ` • Filtered (${filteredDocs.length} of ${docList.length})` : ''}
                  </p>
                </div>
                <div className="text-right text-xs tabular-nums">
                  <p className="text-slate-400">
                    {hasActiveListFilters
                      ? 'Filtered Bills'
                      : isAdmin
                      ? 'All Bills'
                      : 'Your Uploaded Bills'}
                  </p>
                  <p className="text-lg font-bold text-white">{activeSummaryDocs.length}</p>
                </div>
              </div>

              <div className="overflow-x-auto max-w-full">
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-2 px-3 font-medium">Bill / PDF</th>
                      <th className="py-2 px-3 font-medium">Supplier / Store</th>
                      <th className="py-2 px-3 font-medium">Status</th>
                      <th className="py-2 px-3 font-medium">Date</th>
                      <th className="py-2 px-3 font-medium text-right">Amount</th>
                      <th className="py-2 px-3 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {paginatedDocs.map((doc) => {
                      const rowId = doc._id || doc.id;
                      return (
                        <tr key={rowId}>
                          <td className="py-2.5 px-3 font-semibold text-white">
                            <div className="flex items-center gap-2">
                              <span className="truncate max-w-[160px]">{doc.name}</span>
                              <span className="text-xs px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-normal shrink-0">
                                {doc.type || 'IMAGE'}
                              </span>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-slate-300 truncate max-w-[150px]">
                            {doc.vendor || '—'}
                          </td>
                          <td className="py-2.5 px-3">
                            <StatusBadgeToggle
                              doc={doc}
                              updating={updatingStatusId === rowId}
                              onToggle={handleToggleBillStatus}
                            />
                          </td>
                          <td className="py-2.5 px-3 text-slate-400 tabular-nums whitespace-nowrap">
                            {doc.date || '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-semibold text-emerald-300 tabular-nums whitespace-nowrap">
                            {doc.total || '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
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
                    {filteredDocs.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-6 text-center text-slate-400">
                          {docList.length === 0
                            ? 'No receipts or PDFs uploaded yet.'
                            : 'No bills match your current statement filters.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <PaginationControls
                pageSize={pageSize}
                setPageSize={setPageSize}
                filteredCount={filteredDocs.length}
                safePage={safePage}
                totalPages={totalPages}
                setCurrentPage={setCurrentPage}
              />

              <div className="pt-2.5 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-300 tabular-nums">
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
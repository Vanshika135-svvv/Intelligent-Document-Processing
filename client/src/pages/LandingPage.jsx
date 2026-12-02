import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';

const MONTHLY_BILL_TREND = [
  { month: 'Jun', billsAmt: 42, salesAmt: 68, trendPct: '62%' },
  { month: 'Jul', billsAmt: 51, salesAmt: 76, trendPct: '74%' },
  { month: 'Aug', billsAmt: 47, salesAmt: 82, trendPct: '79%' },
  { month: 'Sep', billsAmt: 63, salesAmt: 91, trendPct: '86%' },
  { month: 'Oct', billsAmt: 58, salesAmt: 96, trendPct: '92%' },
  { month: 'Nov', billsAmt: 67, salesAmt: 100, trendPct: '98%' }
];

const EXPENSE_BREAKDOWN = [
  { label: 'Supplier Invoices', value: '₹1,84,200', share: 78, tone: 'bg-indigo-500' },
  { label: 'Retail & Utility Bills', value: '₹64,950', share: 54, tone: 'bg-emerald-400' },
  { label: 'Taxes & Surcharges', value: '₹32,410', share: 38, tone: 'bg-sky-400' },
  { label: 'Line-Item Reimbursements', value: '₹19,800', share: 26, tone: 'bg-violet-400' }
];

const QUICK_ACCESS_CARDS = [
  {
    badge: 'Scan',
    badgeTone: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/25',
    title: 'Upload Receipt or PDF',
    detail: 'Auto-read vendor, line items, tax & grand total in seconds.',
    actionLabel: 'Scan Bill →',
    target: { path: '/workspace', state: { tab: 'workspace' } }
  },
  {
    badge: 'Track',
    badgeTone: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25',
    title: 'Completed & Pending Bills',
    detail: 'Filter bills by supplier, format, status & amount with ease.',
    actionLabel: 'View Bills →',
    target: { path: '/dashboard', state: { tab: 'documents' } }
  },
  {
    badge: 'Growth',
    badgeTone: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/25',
    title: 'Bar & Line Bill Charts',
    detail: 'Switch views across Week, Month & Year merchant trends.',
    actionLabel: 'See Charts →',
    target: { path: '/dashboard', state: { tab: 'analytics' } }
  },
  {
    badge: 'Q&A',
    badgeTone: 'bg-violet-500/15 text-violet-300 border-violet-500/25',
    title: 'Ask Past Bills (RAG)',
    detail: 'Check totals, items & history from weeks or months back.',
    actionLabel: 'Ask AI →',
    target: { path: '/dashboard', state: { tab: 'workspace', openRag: true } }
  }
];

const WORKFLOW_STEPS = [
  {
    step: '01',
    tabLabel: 'Upload & Scan',
    title: 'Drop Any Receipt Photo or PDF',
    subtitle: 'No templates, rigid layouts, or manual sorting required.',
    description:
      'Snap a quick photo of a paper receipt or upload a supplier PDF invoice. Automatic image cleanup straightens angled shots and prepares every line for reading.',
    highlights: [
      'Supports JPG, PNG, WEBP & multi-page PDFs',
      'Mark bills as Completed or Pending right on upload',
      'Private per-merchant workspace isolation'
    ],
    ctaLabel: 'Open Bill Scanner',
    target: { path: '/workspace', state: { tab: 'workspace' } }
  },
  {
    step: '02',
    tabLabel: 'Auto-Extract',
    title: 'Instant Totals, Vendors & Line Items',
    subtitle: 'Turn messy paper and PDFs into clean financial cards.',
    description:
      'Layout-aware AI reads supplier names, invoice dates, tax/GST lines, discounts, and itemized quantities in seconds so you never type bills by hand again.',
    highlights: [
      'Extracts vendor name, date, subtotal, tax & grand total',
      'Clean itemized table with quantity, rate & line amount',
      'One-click PDF statement & summary export'
    ],
    ctaLabel: 'Explore Dashboard',
    target: { path: '/dashboard', state: { tab: 'documents' } }
  },
  {
    step: '03',
    tabLabel: 'Ask Past Bills',
    title: 'Search Weeks, Months, or Years Back',
    subtitle: 'Ask plain-English questions across your bill history.',
    description:
      'Every bill you upload stays searchable in your account history. Ask for a supplier total, check tax paid last quarter, or verify items from months ago.',
    highlights: [
      'Instant answers from your own uploaded bills',
      'Filter analytics by merchant, status & Week / Month / Year',
      'Switch between Bar and Line growth graphs anytime'
    ],
    ctaLabel: 'Try Ask My Bills',
    target: { path: '/dashboard', state: { tab: 'workspace', openRag: true } }
  }
];

const SAMPLE_RAG_PROMPTS = [
  {
    question: '“How much did we pay Aegis Technologies last quarter?”',
    answer:
      'Total paid: ₹84,560.00 across 1 verified invoice (INV-1048, dated 02 Oct 2026) • Status: Completed.'
  },
  {
    question: '“Which bills are still marked as Pending this month?”',
    answer:
      'You have 2 Pending supplier bills totaling ₹19,420.00—filter by Pending in your Expense Tracker to review them.'
  },
  {
    question: '“Show line items and tax from our latest receipt.”',
    answer:
      '4 line items extracted with Subtotal ₹672.82, Tax ₹52.70, Discount ₹4.00, and Grand Total ₹721.52.'
  },
  {
    question: '“How did our monthly bill spend compare to sales in Nov?”',
    answer:
      'Nov bill volume reached 67 index units against 100 sales momentum (+24.8% net business margin).'
  }
];

function extractLabel(rawValue) {
  if (!rawValue || typeof rawValue !== 'string') return '';
  const clean = rawValue.trim();
  if (!clean || clean.toLowerCase() === 'guest') return '';
  return clean.includes('@') ? clean.split('@')[0] : clean;
}

function readSignedInUser() {
  try {
    const token = localStorage.getItem('idp_token');
    const hasToken = Boolean(token && String(token).trim());
    const storedRole = String(localStorage.getItem('idp_role') || '').trim().toLowerCase();
    const userKeys = ['idp_user', 'user', 'currentUser', 'authUser'];

    for (const key of userKeys) {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      if (raw.startsWith('{')) {
        const parsed = JSON.parse(raw);
        const role =
          String(parsed?.role || parsed?.user?.role || storedRole || 'merchant')
            .trim()
            .toLowerCase() === 'admin'
            ? 'admin'
            : 'merchant';
        const candidate =
          parsed?.name ||
          parsed?.fullName ||
          parsed?.username ||
          parsed?.email ||
          parsed?.user?.name ||
          parsed?.user?.email;
        const label = extractLabel(candidate);
        if (label) {
          return { signedIn: true, name: label, role };
        }
        if (hasToken || parsed?.id || parsed?._id) {
          return {
            signedIn: true,
            name: role === 'admin' ? 'Admin Account' : 'Merchant Account',
            role
          };
        }
      } else {
        const label = extractLabel(raw);
        const role = storedRole === 'admin' ? 'admin' : 'merchant';
        if (label) {
          return { signedIn: true, name: label, role };
        }
      }
    }

    const fallbackRole = storedRole === 'admin' ? 'admin' : 'merchant';
    for (const directKey of ['idp_user_name', 'userName', 'name']) {
      const label = extractLabel(localStorage.getItem(directKey));
      if (label) {
        return { signedIn: true, name: label, role: fallbackRole };
      }
    }

    if (hasToken) {
      return {
        signedIn: true,
        name: fallbackRole === 'admin' ? 'Admin Account' : 'Merchant Account',
        role: fallbackRole
      };
    }
  } catch {
    // Ignore storage read errors
  }

  return { signedIn: false, name: '', role: 'merchant' };
}

function buildRedirectUrl(path, state) {
  const params = new URLSearchParams();
  params.set('next', path);
  if (state?.tab) params.set('tab', state.tab);
  if (state?.openRag) params.set('openRag', '1');
  return `/login?${params.toString()}`;
}

export default function LandingPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const analyticsRef = useRef(null);
  const [authInfo, setAuthInfo] = useState(readSignedInUser);
  const [graphActive, setGraphActive] = useState(false);
  const [runKey, setRunKey] = useState(0);
  const [activeWorkflowIdx, setActiveWorkflowIdx] = useState(0);
  const [isStepBoxPaused, setIsStepBoxPaused] = useState(false);
  const [activePromptIdx, setActivePromptIdx] = useState(0);

  const syncAuthState = useCallback(() => {
    setAuthInfo(readSignedInUser());
  }, []);

  useEffect(() => {
    syncAuthState();
    window.addEventListener('storage', syncAuthState);
    window.addEventListener('focus', syncAuthState);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') syncAuthState();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('storage', syncAuthState);
      window.removeEventListener('focus', syncAuthState);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [location.pathname, location.key, syncAuthState]);

  const navigateWithAuthGuard = (e, path, state = {}) => {
    if (e) e.preventDefault();
    const currentAuth = readSignedInUser();
    setAuthInfo(currentAuth);
    if (currentAuth.signedIn) {
      navigate(path, { state });
    } else {
      navigate(buildRedirectUrl(path, state), {
        state: { redirectTo: path, redirectState: state }
      });
    }
  };

  const triggerGraphAnimation = () => {
    setGraphActive(false);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setRunKey((k) => k + 1);
        setGraphActive(true);
      });
    });
  };

  useEffect(() => {
    if (isStepBoxPaused) return undefined;
    const timer = setInterval(() => {
      setActiveWorkflowIdx((prev) => (prev + 1) % WORKFLOW_STEPS.length);
    }, 3600);
    return () => clearInterval(timer);
  }, [isStepBoxPaused]);

  useEffect(() => {
    const node = analyticsRef.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            triggerGraphAnimation();
          }
        });
      },
      { threshold: 0.25 }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const linePoints = MONTHLY_BILL_TREND.map((pt, i) => {
    const x = 72 + i * 92;
    const y = 140 - Math.round((pt.salesAmt / 100) * 115);
    return `${x},${y}`;
  }).join(' ');

  const currentStep = WORKFLOW_STEPS[activeWorkflowIdx];
  const currentPrompt = SAMPLE_RAG_PROMPTS[activePromptIdx];
  const roleLabel = authInfo.role === 'admin' ? 'Admin' : 'Merchant';

  return (
    <div className="relative min-h-screen bg-slate-950 text-slate-100 font-sans selection:bg-indigo-500 selection:text-white overflow-x-clip">
      <style>{`
        @keyframes drawLinePath {
          0% {
            stroke-dashoffset: 900;
          }
          100% {
            stroke-dashoffset: 0;
          }
        }
        @keyframes pulseDotMove {
          0% {
            offset-distance: 0%;
            opacity: 1;
          }
          95% {
            offset-distance: 100%;
            opacity: 1;
          }
          100% {
            offset-distance: 100%;
            opacity: 0.85;
          }
        }
        .sales-line-draw {
          stroke-dasharray: 900;
          stroke-dashoffset: 900;
        }
        .sales-line-draw.is-playing {
          animation: drawLinePath 1.65s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        .moving-line-head {
          offset-path: path("M 72,62 L 164,53 L 256,46 L 348,35 L 440,30 L 532,25");
          offset-rotate: auto;
          opacity: 0;
        }
        .moving-line-head.is-playing {
          animation: pulseDotMove 1.65s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
      `}</style>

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

      <div className="relative z-10">
        {/* Navigation Header */}
        <header className="border-b border-slate-800/80 px-6 lg:px-10 py-3.5 flex justify-between items-center sticky top-0 bg-gradient-to-r from-cyan-950/70 via-slate-950/95 to-purple-950/70 backdrop-blur-md z-40">
          <Link to="/" className="flex items-center space-x-3">
            <div className="bg-indigo-600 text-white font-extrabold px-3.5 py-2 rounded-xl text-base tracking-wider shadow-lg shadow-indigo-500/20">
              IDP
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-bold text-white tracking-wide">
                DocuPulse AI
              </h1>
              <p className="text-xs text-indigo-300 font-semibold tracking-wider uppercase">
                Merchant Bill &amp; Expense Hub
              </p>
            </div>
          </Link>

          <nav className="hidden md:flex items-center space-x-7 text-sm font-medium text-slate-300">
            <a href="#quick-actions" className="hover:text-indigo-400 transition">Features</a>
            <a href="#workflow" className="hover:text-indigo-400 transition">How It Works</a>
            <a href="#rag-history" className="hover:text-indigo-400 transition">Ask Bills</a>
            <a href="#analytics" className="hover:text-indigo-400 transition">Analytics</a>
            <button
              type="button"
              onClick={(e) => navigateWithAuthGuard(e, '/dashboard', { tab: 'documents' })}
              className="hover:text-indigo-400 transition"
            >
              Dashboard
            </button>
          </nav>

          <div className="flex items-center space-x-2.5">
            {!authInfo.signedIn ? (
              <>
                <Link
                  to="/login"
                  className="text-xs sm:text-sm font-semibold text-slate-300 hover:text-white px-3 py-2 transition"
                >
                  Sign In
                </Link>
                <Link
                  to="/signup"
                  className="hidden sm:inline-block bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white text-xs sm:text-sm font-semibold px-4 py-2 rounded-xl transition"
                >
                  Sign Up
                </Link>
              </>
            ) : (
              <button
                type="button"
                onClick={(e) => navigateWithAuthGuard(e, '/dashboard', { tab: 'documents' })}
                className="hidden sm:inline-flex items-center gap-2 bg-slate-900 hover:bg-slate-800 border border-emerald-500/30 text-emerald-300 text-xs sm:text-sm font-semibold px-3.5 py-2 rounded-xl transition"
              >
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                <span>{authInfo.name} ({roleLabel})</span>
              </button>
            )}

            <button
              type="button"
              onClick={(e) => navigateWithAuthGuard(e, '/workspace', { tab: 'workspace' })}
              className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs sm:text-sm font-bold px-4 sm:px-5 py-2.5 rounded-xl transition shadow-lg shadow-indigo-600/30"
            >
              Scan a Bill →
            </button>
          </div>
        </header>

        {/* Hero Section */}
        <section className="max-w-7xl mx-auto px-6 pt-10 pb-16 lg:pt-12 lg:pb-20 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <div className="lg:col-span-7 space-y-5">
            <div className="inline-flex items-center space-x-2 bg-indigo-500/10 border border-indigo-500/20 px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-semibold text-indigo-300">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>
                {authInfo.signedIn
                  ? `Active ${roleLabel} Session: ${authInfo.name} • Direct Hub Access Ready`
                  : 'Built for Merchants, Admins & Finance Teams'}
              </span>
            </div>

            <h2 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-white leading-[1.12]">
              Turn Bills, Invoices &amp; Receipts Into{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 via-cyan-300 to-emerald-300">
                Instant Business Answers.
              </span>
            </h2>

            <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
              Upload any receipt photo or PDF and let AI extract vendors, line items, taxes, and totals automatically—then ask questions about expenses from weeks, months, or years ago. Track Completed or Pending bills, filter large histories, and export clean PDF statements in one private merchant hub.
            </p>

            <div className="flex flex-wrap gap-3.5 pt-1">
              <button
                type="button"
                onClick={(e) => navigateWithAuthGuard(e, '/workspace', { tab: 'workspace' })}
                className="bg-indigo-600 hover:bg-indigo-500 text-white font-semibold px-6 py-3 rounded-xl transition shadow-xl shadow-indigo-600/25 text-sm sm:text-base"
              >
                Start Scanning Bills
              </button>
              <button
                type="button"
                onClick={(e) => navigateWithAuthGuard(e, '/dashboard', { tab: 'documents' })}
                className="bg-gradient-to-br from-cyan-950/45 via-slate-900/90 to-purple-950/45 hover:bg-slate-800 text-slate-100 font-semibold px-6 py-3 rounded-xl transition border border-slate-700 text-sm sm:text-base"
              >
                {authInfo.signedIn && authInfo.role === 'admin'
                  ? 'Open Admin Dashboard'
                  : 'Open Merchant Dashboard'}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-6 pt-3 text-xs sm:text-sm text-slate-300">
              <span><strong className="text-white">JPG • PNG • PDF</strong> supported</span>
              <span><strong className="text-emerald-400">97.0%</strong> layout accuracy</span>
              <span><strong className="text-indigo-300">Role-Based</strong> Merchant &amp; Admin hub</span>
            </div>
          </div>

          {/* Hero Live Merchant Preview Card */}
          <div className="lg:col-span-5">
            <div className="bg-gradient-to-br from-cyan-950/45 via-slate-900/90 to-purple-950/45 border border-slate-800 rounded-2xl p-5 shadow-2xl space-y-3.5 backdrop-blur-xl">
              <div className="flex justify-between items-center pb-3 border-b border-slate-800">
                <div>
                  <span className="text-sm sm:text-base font-bold text-white block">Live Bill Snapshot</span>
                  <span className="text-xs sm:text-sm text-slate-400">Tax_Invoice_Aegis_Tech.pdf</span>
                </div>
                <span className="text-xs sm:text-sm font-semibold text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-full border border-emerald-500/20">
                  Completed • 97.0%
                </span>
              </div>

              <div className="space-y-2 text-xs sm:text-sm">
                <div className="p-3 bg-gradient-to-r from-cyan-950/40 via-slate-950/90 to-purple-950/40 rounded-xl border border-slate-800 flex justify-between items-center gap-2">
                  <span className="text-slate-400 shrink-0">Supplier / Store</span>
                  <span className="font-bold text-indigo-300 text-right">Aegis Technologies Pvt Ltd</span>
                </div>
                <div className="p-3 bg-gradient-to-r from-cyan-950/40 via-slate-950/90 to-purple-950/40 rounded-xl border border-slate-800 flex justify-between items-center gap-2">
                  <span className="text-slate-400 shrink-0">Bill Date &amp; Ref</span>
                  <span className="font-medium text-slate-200 text-right">02 Oct 2026 • INV-1048</span>
                </div>
                <div className="p-3 bg-gradient-to-r from-cyan-950/40 via-slate-950/90 to-purple-950/40 rounded-xl border border-slate-800 flex justify-between items-center gap-2">
                  <span className="text-slate-400 shrink-0">Payment Status</span>
                  <span className="font-semibold text-emerald-300 text-right">Completed • PDF Ready</span>
                </div>
                <div className="p-3.5 bg-gradient-to-r from-indigo-950/70 to-emerald-950/40 rounded-xl border border-indigo-500/30 flex justify-between items-center gap-2">
                  <span className="text-indigo-200 font-semibold shrink-0">Grand Total</span>
                  <span className="text-base sm:text-lg font-extrabold text-white tabular-nums">₹84,560.00</span>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-xs sm:text-sm text-slate-400">
                <span>4 line items &amp; tax fields extracted</span>
                <button
                  type="button"
                  onClick={(e) => navigateWithAuthGuard(e, '/dashboard', { tab: 'documents' })}
                  className="text-cyan-300 hover:text-cyan-200 font-semibold"
                >
                  View in Hub →
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Next Section: Expanded 4-Card Merchant Highlights Grid */}
        <section id="quick-actions" className="py-14 border-t border-slate-800/80 bg-slate-900/25">
          <div className="max-w-7xl mx-auto px-6 space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <span className="text-xs sm:text-sm font-bold uppercase tracking-widest text-cyan-300">
                  Merchant Toolkit
                </span>
                <h3 className="text-2xl sm:text-3xl font-extrabold text-white mt-1">
                  Jump Straight Into What You Need
                </h3>
              </div>
              <p className="text-xs sm:text-sm text-slate-400">
                Every tool is built to keep bill tracking fast, clean, and private to your account.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {QUICK_ACCESS_CARDS.map((card) => (
                <button
                  key={card.title}
                  type="button"
                  onClick={(e) => navigateWithAuthGuard(e, card.target.path, card.target.state)}
                  className="text-left group bg-gradient-to-br from-cyan-950/45 via-slate-900/90 to-purple-950/45 hover:bg-slate-900 border border-slate-800 hover:border-indigo-500/50 rounded-2xl p-5 transition flex flex-col justify-between space-y-4 shadow-lg backdrop-blur-xl min-w-0"
                >
                  <div className="space-y-2.5 min-w-0">
                    <span
                      className={`inline-block text-xs font-bold px-2.5 py-1 rounded-lg border ${card.badgeTone}`}
                    >
                      {card.badge}
                    </span>
                    <h4 className="text-base font-bold text-white leading-snug">
                      {card.title}
                    </h4>
                    <p className="text-xs sm:text-sm text-slate-300/90 leading-relaxed">
                      {card.detail}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-xs sm:text-sm font-semibold text-indigo-300 group-hover:text-cyan-300 transition">
                    <span>{card.actionLabel}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Solutions & How It Works */}
        <section id="workflow" className="py-16 border-t border-slate-800/80">
          <div className="max-w-6xl mx-auto px-6 space-y-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <span className="text-xs sm:text-sm font-bold uppercase tracking-widest text-indigo-400">
                  Solutions &amp; How It Works
                </span>
                <h3 className="text-2xl sm:text-3xl font-extrabold text-white mt-1">
                  One Clean Flow from Receipt to Insight
                </h3>
              </div>

              <div className="inline-flex flex-wrap rounded-2xl bg-gradient-to-br from-cyan-950/55 via-slate-900/95 to-purple-950/55 border border-slate-800 p-1.5 gap-1">
                {WORKFLOW_STEPS.map((item, idx) => {
                  const active = idx === activeWorkflowIdx;
                  return (
                    <button
                      key={item.step}
                      type="button"
                      onClick={() => setActiveWorkflowIdx(idx)}
                      className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition flex items-center gap-2 ${
                        active
                          ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/30'
                          : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
                      }`}
                    >
                      <span className="text-xs opacity-80">{item.step}</span>
                      <span>{item.tabLabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div
              onMouseEnter={() => setIsStepBoxPaused(true)}
              onMouseLeave={() => setIsStepBoxPaused(false)}
              className="bg-gradient-to-br from-cyan-950/45 via-slate-900/90 to-purple-950/45 hover:border-indigo-500/40 border border-slate-800 rounded-3xl p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center shadow-xl backdrop-blur-xl transition"
            >
              <div className="lg:col-span-7 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
                  <div className="inline-flex items-center gap-2 font-bold text-cyan-300">
                    <span>STEP {currentStep.step}</span>
                    <span className="text-slate-600">•</span>
                    <span className="text-slate-300 font-semibold">{currentStep.subtitle}</span>
                  </div>
                  <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-gradient-to-r from-cyan-950/70 via-slate-950/95 to-purple-950/70 border border-slate-700/80 text-slate-300">
                    {isStepBoxPaused ? '⏸ Paused on Hover' : '▶ Auto-Cycling'}
                  </span>
                </div>

                <h4 className="text-2xl sm:text-3xl font-extrabold text-white">{currentStep.title}</h4>
                <p className="text-sm sm:text-base text-slate-300 leading-relaxed">{currentStep.description}</p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={(e) =>
                      navigateWithAuthGuard(e, currentStep.target.path, currentStep.target.state)
                    }
                    className="inline-flex items-center bg-indigo-600 hover:bg-indigo-500 text-white text-xs sm:text-sm font-bold px-5 py-2.5 rounded-xl transition shadow-md shadow-indigo-600/25"
                  >
                    {currentStep.ctaLabel} →
                  </button>
                </div>
              </div>

              <div className="lg:col-span-5 bg-gradient-to-r from-cyan-950/70 via-slate-950/95 to-purple-950/70 border border-slate-800 rounded-2xl p-5 space-y-3">
                <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-indigo-300 block">
                  Merchant Highlights
                </span>
                <ul className="space-y-2.5 text-xs sm:text-sm text-slate-200">
                  {currentStep.highlights.map((pt) => (
                    <li key={pt} className="flex items-start gap-2.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 mt-1.5 shrink-0" />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* Interactive Past-Bill RAG Assistant Preview */}
        <section id="rag-history" className="py-16 bg-slate-900/40 border-t border-slate-800/80">
          <div className="max-w-6xl mx-auto px-6">
            <div className="bg-gradient-to-br from-indigo-950/65 via-slate-900/95 to-slate-900/95 border border-indigo-500/25 rounded-3xl p-6 sm:p-9 space-y-6 shadow-2xl">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <span className="text-xs sm:text-sm font-bold uppercase tracking-widest text-cyan-300">
                    Ask Past &amp; Current Bills (RAG)
                  </span>
                  <h3 className="text-2xl sm:text-3xl font-extrabold text-white mt-1">
                    Tap a Question to Preview Instant Bill Answers
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={(e) =>
                    navigateWithAuthGuard(e, '/dashboard', { tab: 'workspace', openRag: true })
                  }
                  className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs sm:text-sm font-bold px-4 py-2.5 rounded-xl transition"
                >
                  Ask Your Own Bills →
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5 text-xs sm:text-sm">
                  {SAMPLE_RAG_PROMPTS.map((item, idx) => {
                    const isSelected = idx === activePromptIdx;
                    return (
                      <button
                        key={item.question}
                        type="button"
                        onClick={() => setActivePromptIdx(idx)}
                        className={`text-left rounded-xl px-4 py-3 font-medium border transition ${
                          isSelected
                            ? 'bg-indigo-600/25 border-indigo-400/60 text-white shadow-sm'
                            : 'bg-slate-950/80 hover:bg-slate-900 border-slate-800 text-slate-300'
                        }`}
                      >
                        {item.question}
                      </button>
                    );
                  })}
                </div>

                <div className="lg:col-span-6 bg-gradient-to-r from-cyan-950/70 via-slate-950/95 to-purple-950/70 border border-slate-800 rounded-2xl p-5 flex flex-col justify-between space-y-4">
                  <div className="space-y-3 text-xs sm:text-sm">
                    <div className="flex items-center justify-between text-xs sm:text-sm text-slate-400">
                      <span className="font-semibold text-indigo-300">Sample Bill Q&amp;A</span>
                      <span className="text-emerald-400">● Instant Retrieval</span>
                    </div>
                    <div className="p-3 rounded-xl bg-indigo-600/15 border border-indigo-500/30 text-indigo-100 font-medium">
                      {currentPrompt.question}
                    </div>
                    <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-200 leading-relaxed">
                      {currentPrompt.answer}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-xs sm:text-sm text-slate-400">
                    <span>Works across receipts, PDFs &amp; date ranges</span>
                    <button
                      type="button"
                      onClick={(e) => navigateWithAuthGuard(e, '/workspace', { tab: 'workspace' })}
                      className="text-indigo-300 hover:text-indigo-200 font-semibold"
                    >
                      Launch Workspace →
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Business Sales & Bill Analytics Section */}
        <section id="analytics" ref={analyticsRef} className="py-16 border-t border-slate-800/80">
          <div className="max-w-7xl mx-auto px-6">
            <div className="text-center max-w-2xl mx-auto mb-12">
              <h2 className="text-xs sm:text-sm font-bold uppercase tracking-widest text-indigo-400 mb-2">
                Business &amp; Bill Analytics
              </h2>
              <h3 className="text-3xl font-extrabold text-white">
                Monitor Sales, Bill Amounts &amp; Spending Trends
              </h3>
              <p className="text-sm sm:text-base text-slate-400 mt-2">
                Spot spending spikes early with interactive monthly charts and category breakdowns.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <div
                onClick={triggerGraphAnimation}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    triggerGraphAnimation();
                  }
                }}
                title="Click anywhere on this graph to replay the animation from start to end"
                className="lg:col-span-7 bg-gradient-to-br from-cyan-950/45 via-slate-900/90 to-purple-950/45 hover:border-indigo-500/50 border border-slate-800 rounded-2xl p-6 shadow-xl flex flex-col justify-between space-y-6 cursor-pointer transition select-none"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="text-sm font-bold text-white block">
                      Sales &amp; Bill Volume Graph (6-Month View)
                    </span>
                    <span className="text-xs sm:text-sm text-slate-400">
                      Scroll into view or click graph to animate from start (Jun) to end (Nov)
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-xs sm:text-sm">
                    <span className="flex items-center gap-1.5 text-indigo-300">
                      <span className="w-2.5 h-2.5 rounded-sm bg-indigo-500" />
                      Bill Amounts
                    </span>
                    <span className="flex items-center gap-1.5 text-emerald-300">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                      Sales Line
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        triggerGraphAnimation();
                      }}
                      className="px-2.5 py-1 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/35 text-indigo-200 border border-indigo-500/30 text-xs font-semibold transition"
                    >
                      ↻ Replay
                    </button>
                  </div>
                </div>

                <div
                  key={runKey}
                  className="relative bg-slate-950/75 border border-slate-800/90 rounded-2xl p-4 pt-6"
                >
                  <svg
                    viewBox="0 0 600 170"
                    className="w-full h-40 overflow-visible"
                    role="img"
                    aria-label="Animated sales and bill amounts line chart"
                  >
                    <defs>
                      <linearGradient id="salesLineGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="#38bdf8" />
                        <stop offset="50%" stopColor="#34d399" />
                        <stop offset="100%" stopColor="#818cf8" />
                      </linearGradient>
                    </defs>

                    <line x1="20" y1="30" x2="580" y2="30" stroke="#1e293b" strokeDasharray="4 4" />
                    <line x1="20" y1="80" x2="580" y2="80" stroke="#1e293b" strokeDasharray="4 4" />
                    <line x1="20" y1="130" x2="580" y2="130" stroke="#1e293b" strokeDasharray="4 4" />

                    {MONTHLY_BILL_TREND.map((pt, i) => {
                      const barWidth = 34;
                      const gap = 92;
                      const x = 55 + i * gap;
                      const targetHeight = Math.round((pt.billsAmt / 100) * 105);
                      const currentHeight = graphActive ? targetHeight : 0;
                      const y = 140 - currentHeight;
                      return (
                        <g key={pt.month}>
                          <rect
                            x={x}
                            y={y}
                            width={barWidth}
                            height={currentHeight}
                            rx="6"
                            fill="rgba(99, 102, 241, 0.35)"
                            stroke="#6366f1"
                            strokeWidth="1.2"
                            style={{
                              transition: `height 900ms cubic-bezier(0.22, 1, 0.36, 1) ${i * 150}ms, y 900ms cubic-bezier(0.22, 1, 0.36, 1) ${i * 150}ms`
                            }}
                          />
                          <text
                            x={x + barWidth / 2}
                            y="158"
                            textAnchor="middle"
                            fill="#94a3b8"
                            fontSize="11"
                          >
                            {pt.month}
                          </text>
                        </g>
                      );
                    })}

                    <polyline
                      fill="none"
                      stroke="rgba(148, 163, 184, 0.16)"
                      strokeWidth="2"
                      strokeDasharray="3 4"
                      points={linePoints}
                    />

                    <polyline
                      fill="none"
                      stroke="url(#salesLineGrad)"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={linePoints}
                      className={`sales-line-draw ${graphActive ? 'is-playing' : ''}`}
                    />

                    <circle
                      r="6"
                      fill="#34d399"
                      stroke="#ffffff"
                      strokeWidth="2"
                      className={`moving-line-head ${graphActive ? 'is-playing' : ''}`}
                    />

                    {MONTHLY_BILL_TREND.map((pt, i) => {
                      const x = 72 + i * 92;
                      const y = 140 - Math.round((pt.salesAmt / 100) * 115);
                      return (
                        <circle
                          key={`dot-${pt.month}`}
                          cx={x}
                          cy={y}
                          r="4.5"
                          fill="#34d399"
                          stroke="#020617"
                          strokeWidth="2"
                          style={{
                            opacity: graphActive ? 1 : 0,
                            transition: `opacity 300ms ease ${220 + i * 240}ms`
                          }}
                        />
                      );
                    })}
                  </svg>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm text-slate-400">
                  <span>
                    Track <strong className="text-white">sales growth</strong>,{' '}
                    <strong className="text-white">bill totals</strong>, and{' '}
                    <strong className="text-white">monthly cash flow</strong> in one place.
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      navigateWithAuthGuard(e, '/dashboard', { tab: 'analytics' });
                    }}
                    className="text-indigo-400 hover:text-indigo-300 font-semibold transition"
                  >
                    Open Analytics Tab →
                  </button>
                </div>
              </div>

              <div className="lg:col-span-5 bg-gradient-to-br from-cyan-950/45 via-slate-900/90 to-purple-950/45 border border-slate-800 rounded-2xl p-6 shadow-xl flex flex-col justify-between space-y-5">
                <div>
                  <span className="text-sm sm:text-base font-bold text-white block">
                    Bill &amp; Expense Breakdown
                  </span>
                  <span className="text-xs sm:text-sm text-slate-400">
                    See where bill amounts go across vendors, taxes &amp; items
                  </span>
                </div>

                <div className="space-y-4">
                  {EXPENSE_BREAKDOWN.map((row, idx) => (
                    <div key={row.label} className="space-y-1.5">
                      <div className="flex justify-between items-center text-xs sm:text-sm">
                        <span className="text-slate-300 font-medium">{row.label}</span>
                        <span className="text-white font-bold tabular-nums">{row.value}</span>
                      </div>
                      <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                        <div
                          style={{
                            width: graphActive ? `${row.share}%` : '0%',
                            transition: `width 950ms cubic-bezier(0.22, 1, 0.36, 1) ${idx * 140}ms`
                          }}
                          className={`h-full ${row.tone} rounded-full`}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-800">
                  <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800">
                    <span className="text-xs uppercase tracking-wider text-slate-400 block">
                      Sales vs. Bills
                    </span>
                    <strong className="text-base sm:text-lg font-extrabold text-emerald-400 mt-0.5 block">
                      +24.8% Net
                    </strong>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800">
                    <span className="text-xs uppercase tracking-wider text-slate-400 block">
                      Avg. Bill Check
                    </span>
                    <strong className="text-base sm:text-lg font-extrabold text-indigo-300 mt-0.5 block">
                      ₹18,450
                    </strong>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Accuracy / Benchmarks Section */}
        <section id="accuracy" className="py-16 border-t border-slate-800/80">
          <div className="max-w-5xl mx-auto px-6">
            <div className="text-center mb-10">
              <h2 className="text-xs sm:text-sm font-bold uppercase tracking-widest text-indigo-400 mb-2">
                Proven Reliability
              </h2>
              <h3 className="text-3xl font-extrabold text-white">
                Tested Across 8,000 Business Documents
              </h3>
              <p className="text-sm sm:text-base text-slate-400 mt-2">
                Outperforms traditional OCR by over 66% on complex invoices, receipts, and forms.
              </p>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-xs sm:text-sm font-semibold text-slate-400 uppercase bg-slate-950/50">
                    <th className="py-4 px-6">Accuracy Metric</th>
                    <th className="py-4 px-6">Standard OCR</th>
                    <th className="py-4 px-6 text-indigo-400">DocuPulse AI</th>
                    <th className="py-4 px-6">Gain</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-sm sm:text-base">
                  <tr>
                    <td className="py-4 px-6 font-medium text-white">Layout Detection (Macro F1)</td>
                    <td className="py-4 px-6 text-slate-400">0.582</td>
                    <td className="py-4 px-6 font-bold text-emerald-400">0.970</td>
                    <td className="py-4 px-6 text-indigo-300 font-semibold">+66.7%</td>
                  </tr>
                  <tr>
                    <td className="py-4 px-6 font-medium text-white">Text Fidelity (ANLS)</td>
                    <td className="py-4 px-6 text-slate-400">0.614</td>
                    <td className="py-4 px-6 font-bold text-emerald-400">0.952</td>
                    <td className="py-4 px-6 text-indigo-300 font-semibold">+55.0%</td>
                  </tr>
                  <tr>
                    <td className="py-4 px-6 font-medium text-white">Field Extraction Precision</td>
                    <td className="py-4 px-6 text-slate-400">0.601</td>
                    <td className="py-4 px-6 font-bold text-emerald-400">0.972</td>
                    <td className="py-4 px-6 text-indigo-300 font-semibold">+61.7%</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Footer */}
        <footer className="bg-slate-950 border-t border-slate-800 pt-12 pb-20 text-slate-400 text-xs sm:text-sm">
          <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 md:grid-cols-4 gap-8 mb-10">
            <div className="space-y-3">
              <div className="flex items-center space-x-3">
                <div className="bg-indigo-600 text-white font-extrabold px-3 py-1.5 rounded-lg text-sm">
                  IDP
                </div>
                <span className="font-bold text-white text-sm sm:text-base">DocuPulse AI</span>
              </div>
              <p className="text-slate-400 leading-relaxed text-xs sm:text-sm">
                Helping merchants and businesses organize bills, extract line items, and query historical records effortlessly.
              </p>
            </div>

            <div>
              <h4 className="text-white font-bold mb-3 uppercase tracking-wider text-xs sm:text-sm">
                Quick Links
              </h4>
              <ul className="space-y-2 text-xs sm:text-sm">
                <li>
                  <button
                    type="button"
                    onClick={(e) => navigateWithAuthGuard(e, '/workspace', { tab: 'workspace' })}
                    className="hover:text-indigo-400 transition"
                  >
                    Scan &amp; Extract
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={(e) => navigateWithAuthGuard(e, '/dashboard', { tab: 'documents' })}
                    className="hover:text-indigo-400 transition"
                  >
                    {authInfo.signedIn && authInfo.role === 'admin'
                      ? 'Admin Dashboard'
                      : 'Merchant Dashboard'}
                  </button>
                </li>
                <li><a href="#workflow" className="hover:text-indigo-400 transition">How It Works</a></li>
                <li><a href="#rag-history" className="hover:text-indigo-400 transition">Ask Bills</a></li>
              </ul>
            </div>

            <div>
              <h4 className="text-white font-bold mb-3 uppercase tracking-wider text-xs sm:text-sm">
                Account
              </h4>
              <ul className="space-y-2 text-xs sm:text-sm">
                {!authInfo.signedIn ? (
                  <>
                    <li><Link to="/login" className="hover:text-indigo-400 transition">Sign In</Link></li>
                    <li><Link to="/signup" className="hover:text-indigo-400 transition">Create Account</Link></li>
                  </>
                ) : (
                  <li>
                    <button
                      type="button"
                      onClick={(e) => navigateWithAuthGuard(e, '/dashboard', { tab: 'documents' })}
                      className="hover:text-indigo-400 transition"
                    >
                      {authInfo.name} ({roleLabel}) • Hub
                    </button>
                  </li>
                )}
              </ul>
            </div>

            <div>
              <h4 className="text-white font-bold mb-3 uppercase tracking-wider text-xs sm:text-sm">
                System Status
              </h4>
              <p className="text-slate-400 leading-relaxed mb-2 text-xs sm:text-sm">
                Role-based merchant &amp; admin bill storage with real-time document extraction.
              </p>
              <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs sm:text-sm font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                ● All Systems Operational
              </span>
            </div>
          </div>

          <div className="max-w-7xl mx-auto px-6 pr-24 border-t border-slate-900 pt-6 flex flex-col md:flex-row justify-between items-center text-xs sm:text-sm text-slate-400 gap-3">
            <p>© 2026 DocuPulse AI. All rights reserved.</p>
            <div className="flex space-x-6">
              {!authInfo.signedIn && (
                <>
                  <Link to="/login" className="hover:text-slate-200 transition">Sign In</Link>
                  <Link to="/signup" className="hover:text-slate-200 transition">Sign Up</Link>
                </>
              )}
              <button
                type="button"
                onClick={(e) => navigateWithAuthGuard(e, '/workspace', { tab: 'workspace' })}
                className="hover:text-slate-200 transition"
              >
                Workspace
              </button>
              <button
                type="button"
                onClick={(e) => navigateWithAuthGuard(e, '/dashboard', { tab: 'documents' })}
                className="hover:text-slate-200 transition"
              >
                Dashboard
              </button>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
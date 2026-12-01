import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';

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

export default function LandingPage() {
  const analyticsRef = useRef(null);
  const [graphActive, setGraphActive] = useState(false);
  const [runKey, setRunKey] = useState(0);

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

  return (
    <div className="relative min-h-screen bg-slate-950 text-slate-100 font-sans selection:bg-indigo-500 selection:text-white">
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
        {/* Moving Cyber Grid */}
        <div
          className="absolute inset-0 animate-dev-grid opacity-70"
          style={{
            maskImage: 'radial-gradient(ellipse at center, black 35%, transparent 80%)',
            WebkitMaskImage: 'radial-gradient(ellipse at center, black 35%, transparent 80%)'
          }}
        />
        {/* Floating Aurora Glow Orbs */}
        <div className="absolute -top-24 -left-24 w-96 h-96 bg-indigo-600/25 rounded-full blur-[110px] animate-blob" />
        <div className="absolute top-1/3 -right-24 w-[28rem] h-[28rem] bg-cyan-500/20 rounded-full blur-[120px] animate-blob-delayed" />
        <div className="absolute -bottom-32 left-1/3 w-96 h-96 bg-fuchsia-600/20 rounded-full blur-[120px] animate-blob-slow" />
      </div>

      {/* Existing Page Content */}
      <div className="relative z-10">
        {/* Navigation Header */}
        <header className="border-b border-slate-800/80 px-6 lg:px-10 py-4 flex justify-between items-center sticky top-0 bg-slate-950/90 backdrop-blur-md z-40">
          <Link to="/" className="flex items-center space-x-3">
            <div className="bg-indigo-600 text-white font-extrabold px-3.5 py-2 rounded-xl text-base tracking-wider shadow-lg shadow-indigo-500/20">
              IDP
            </div>
            <div>
              <h1 className="text-sm sm:text-base font-bold text-white tracking-wide">
                Intelligent Document Processing
              </h1>
              <p className="text-[10px] text-indigo-400 font-semibold tracking-widest uppercase">
                Merchant &amp; Finance Automation Suite
              </p>
            </div>
          </Link>

          <nav className="hidden md:flex items-center space-x-7 text-xs font-medium text-slate-300">
            <a href="#solutions" className="hover:text-indigo-400 transition">Solutions</a>
            <a href="#how-it-works" className="hover:text-indigo-400 transition">How It Works</a>
            <a href="#rag-history" className="hover:text-indigo-400 transition">Past-Bill RAG</a>
            <a href="#analytics" className="hover:text-indigo-400 transition">Analytics</a>
            <a href="#accuracy" className="hover:text-indigo-400 transition">Accuracy</a>
            <Link to="/dashboard" className="hover:text-indigo-400 transition">Dashboard</Link>
          </nav>

          <div className="flex items-center space-x-2.5">
            <Link
              to="/login"
              className="text-xs font-semibold text-slate-300 hover:text-white px-3 py-2 transition"
            >
              Sign In
            </Link>
            <Link
              to="/signup"
              className="hidden sm:inline-block bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white text-xs font-semibold px-4 py-2 rounded-xl transition"
            >
              Sign Up
            </Link>
            <Link
              to="/workspace"
              className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold px-4 sm:px-5 py-2.5 rounded-xl transition shadow-lg shadow-indigo-600/30"
            >
              Upload a Bill →
            </Link>
          </div>
        </header>

        {/* Hero Section */}
        <section className="max-w-7xl mx-auto px-6 pt-16 pb-14 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center space-x-2 bg-indigo-500/10 border border-indigo-500/20 px-3.5 py-1.5 rounded-full text-xs font-semibold text-indigo-300">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>Built for Merchants, Accountants &amp; Business Teams</span>
            </div>

            <h2 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white leading-tight">
              Turn Bills, Invoices &amp; Receipts Into{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 to-sky-400">
                Instant Business Answers.
              </span>
            </h2>

            <p className="text-sm sm:text-base text-slate-400 leading-relaxed max-w-xl">
              Stop typing supplier bills by hand. Upload any receipt image or PDF—our layout-aware AI extracts vendors, line items, taxes, and totals automatically, and lets you ask questions about expenses from weeks, months, or a year ago.
            </p>

            <div className="flex flex-wrap gap-3.5 pt-1">
              <Link
                to="/workspace"
                className="bg-indigo-600 hover:bg-indigo-500 text-white font-semibold px-6 py-3.5 rounded-xl transition shadow-xl shadow-indigo-600/20 text-sm"
              >
                Upload Invoice or Receipt
              </Link>
              <Link
                to="/dashboard"
                className="bg-slate-900 hover:bg-slate-800 text-slate-200 font-semibold px-6 py-3.5 rounded-xl transition border border-slate-700 text-sm"
              >
                Open Merchant Dashboard
              </Link>
            </div>

            {/* Quick Trust Strip */}
            <div className="flex flex-wrap items-center gap-6 pt-3 text-xs text-slate-400">
              <span className="flex items-center gap-1.5">
                <strong className="text-white">JPG • PNG • PDF</strong> supported
              </span>
              <span className="flex items-center gap-1.5">
                <strong className="text-emerald-400">97.0%</strong> layout accuracy
              </span>
              <span className="flex items-center gap-1.5">
                <strong className="text-indigo-300">Zero</strong> manual templates
              </span>
            </div>
          </div>

          {/* Hero Live Merchant Preview Card */}
          <div className="lg:col-span-5">
            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-2xl space-y-4">
              <div className="flex justify-between items-center pb-3.5 border-b border-slate-800">
                <div>
                  <span className="text-xs font-bold text-white block">Live Bill Extraction</span>
                  <span className="text-[11px] text-slate-400">Tax_Invoice_Aegis_Tech.pdf</span>
                </div>
                <span className="text-[11px] font-semibold text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-md border border-emerald-500/20">
                  97.0% Verified
                </span>
              </div>

              <div className="space-y-2.5">
                <div className="p-3 bg-slate-950/80 rounded-xl border border-slate-800 flex justify-between items-center">
                  <span className="text-xs text-slate-400">Supplier / Vendor</span>
                  <span className="text-xs font-bold text-indigo-300">Aegis Technologies Pvt Ltd</span>
                </div>
                <div className="p-3 bg-slate-950/80 rounded-xl border border-slate-800 flex justify-between items-center">
                  <span className="text-xs text-slate-400">Invoice Date &amp; ID</span>
                  <span className="text-xs font-medium text-slate-200">02 Oct 2026 • INV-1048</span>
                </div>
                <div className="p-3 bg-indigo-950/40 rounded-xl border border-indigo-500/30 flex justify-between items-center">
                  <span className="text-xs text-indigo-300 font-medium">Total Payable</span>
                  <span className="text-base font-extrabold text-white">₹84,560.00</span>
                </div>
              </div>

              {/* Mini RAG History Preview */}
              <div className="pt-3 border-t border-slate-800 space-y-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-400">
                  Instant RAG History Query
                </span>
                <div className="bg-indigo-600/20 border border-indigo-500/30 rounded-xl px-3.5 py-2 text-xs text-indigo-200">
                  “How much did we pay Aegis Technologies last quarter?”
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-300 leading-relaxed">
                  Total paid: <strong className="text-emerald-400">₹84,560.00</strong> (Invoice INV-1048, dated 02 Oct 2026). Saved &amp; indexed in MongoDB Atlas.
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Quick-Links Strip for Merchants */}
        <section className="max-w-7xl mx-auto px-6 pb-16">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            {[
              {
                title: 'Upload Bill / PDF',
                desc: 'Extract fields & line items',
                to: '/workspace',
                badge: 'Start Here'
              },
              {
                title: 'Merchant Dashboard',
                desc: 'Track all processed records',
                to: '/dashboard',
                badge: 'Overview'
              },
              {
                title: 'Ask Past Bills (RAG)',
                desc: 'Query weeks or months back',
                to: '/workspace',
                badge: 'AI Search'
              },
              {
                title: 'Account &amp; Sync',
                desc: 'Save history to MongoDB',
                to: '/login',
                badge: 'Cloud'
              }
            ].map((item, idx) => (
              <Link
                key={idx}
                to={item.to}
                className="group bg-slate-900/80 hover:bg-slate-900 border border-slate-800 hover:border-indigo-500/50 rounded-2xl p-4 transition flex flex-col justify-between"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300">
                    {item.badge}
                  </span>
                  <span className="text-slate-500 group-hover:text-indigo-400 transition text-sm">→</span>
                </div>
                <div>
                  <h3
                    className="text-sm font-bold text-white"
                    dangerouslySetInnerHTML={{ __html: item.title }}
                  />
                  <p className="text-xs text-slate-400 mt-0.5">{item.desc}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* Merchant Solutions Section */}
        <section id="solutions" className="py-20 bg-slate-900/40 border-t border-slate-800/80">
          <div className="max-w-7xl mx-auto px-6">
            <div className="text-center max-w-2xl mx-auto mb-14">
              <h2 className="text-xs font-bold uppercase tracking-widest text-indigo-400 mb-3">
                Built for Daily Business Operations
              </h2>
              <h3 className="text-3xl font-extrabold text-white">
                Everything Merchants Need to Manage Bills Effortlessly
              </h3>
              <p className="text-sm text-slate-400 mt-2">
                Designed to save hours of bookkeeping every week—without rigid templates or manual sorting.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-7">
              <div className="bg-slate-900 border border-slate-800 p-7 rounded-2xl hover:border-indigo-500/50 transition">
                <div className="w-11 h-11 bg-indigo-600/15 text-indigo-400 rounded-xl flex items-center justify-center font-bold text-base mb-4">
                  01
                </div>
                <h4 className="text-lg font-bold text-white mb-2">Any Receipt or Invoice Format</h4>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Upload phone photos (JPG, PNG, WEBP) or digital PDFs. OpenCV image cleanup and LayoutLMv3 spatial AI read tilted scans, multi-line headers, and itemized tables accurately.
                </p>
              </div>

              <div className="bg-slate-900 border border-slate-800 p-7 rounded-2xl hover:border-indigo-500/50 transition">
                <div className="w-11 h-11 bg-emerald-500/15 text-emerald-400 rounded-xl flex items-center justify-center font-bold text-base mb-4">
                  02
                </div>
                <h4 className="text-lg font-bold text-white mb-2">Ask Weeks, Months, or Years Back</h4>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Every bill is indexed with 384-D semantic vectors in MongoDB Atlas. Ask natural questions about past supplier totals, tax paid, or specific items anytime you need answers.
                </p>
              </div>

              <div className="bg-slate-900 border border-slate-800 p-7 rounded-2xl hover:border-indigo-500/50 transition">
                <div className="w-11 h-11 bg-sky-500/15 text-sky-400 rounded-xl flex items-center justify-center font-bold text-base mb-4">
                  03
                </div>
                <h4 className="text-lg font-bold text-white mb-2">Clean Tables &amp; Instant Export</h4>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Review structured key-value cards and line-item tables in seconds, then copy or export clean JSON payloads straight into your accounting or ERP workflow.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works (3 Simple Steps) */}
        <section id="how-it-works" className="py-20 border-t border-slate-800/80">
          <div className="max-w-7xl mx-auto px-6">
            <div className="text-center max-w-2xl mx-auto mb-14">
              <h2 className="text-xs font-bold uppercase tracking-widest text-indigo-400 mb-3">
                Simple 3-Step Workflow
              </h2>
              <h3 className="text-3xl font-extrabold text-white">
                From Paper Bill to Searchable Record in Seconds
              </h3>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="bg-slate-900/70 border border-slate-800 p-6 rounded-2xl">
                <span className="text-xs font-bold text-indigo-400 uppercase">Step 1 • Upload</span>
                <h4 className="text-base font-bold text-white mt-1.5">Drop Your Image or PDF</h4>
                <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                  Upload a supplier invoice, retail receipt, or purchase order in the Workspace—no formatting or template setup required.
                </p>
              </div>

              <div className="bg-slate-900/70 border border-slate-800 p-6 rounded-2xl">
                <span className="text-xs font-bold text-emerald-400 uppercase">Step 2 • Auto-Extract</span>
                <h4 className="text-base font-bold text-white mt-1.5">Layout-Aware Parsing &amp; Save</h4>
                <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                  Our FastAPI + LayoutLMv3 engine extracts vendor names, dates, line items, and totals, saving everything securely to MongoDB Atlas.
                </p>
              </div>

              <div className="bg-slate-900/70 border border-slate-800 p-6 rounded-2xl">
                <span className="text-xs font-bold text-sky-400 uppercase">Step 3 • Ask &amp; Export</span>
                <h4 className="text-base font-bold text-white mt-1.5">Query History with RAG Chat</h4>
                <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                  Use the built-in RAG Chat Room to verify totals, compare line items, or look up past bills from weeks, months, or a year ago.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Historical RAG Use Cases */}
        <section id="rag-history" className="py-20 bg-slate-900/40 border-t border-slate-800/80">
          <div className="max-w-5xl mx-auto px-6">
            <div className="bg-gradient-to-br from-indigo-950/60 via-slate-900 to-slate-900 border border-indigo-500/25 rounded-3xl p-8 sm:p-10">
              <div className="max-w-2xl mb-8">
                <span className="text-xs font-bold uppercase tracking-widest text-indigo-400">
                  Historical RAG Assistant
                </span>
                <h3 className="text-2xl sm:text-3xl font-extrabold text-white mt-2">
                  Ask Real Business Questions Anytime
                </h3>
                <p className="text-sm text-slate-300 mt-2">
                  Instead of digging through folders of old PDFs and photos, just ask the RAG assistant in plain English:
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                {[
                  '“What was the total amount on our last supplier invoice?”',
                  '“List all line items and quantities from bills.jpg.”',
                  '“Who is the vendor and what date was this receipt issued?”',
                  '“How much tax or surcharge was charged on this bill?”'
                ].map((q, i) => (
                  <div
                    key={i}
                    className="bg-slate-950/80 border border-slate-800 rounded-xl px-4 py-3.5 text-slate-200 font-medium"
                  >
                    {q}
                  </div>
                ))}
              </div>

              <div className="mt-7">
                <Link
                  to="/workspace"
                  className="inline-flex items-center bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold px-5 py-3 rounded-xl transition shadow-lg shadow-indigo-600/25"
                >
                  Try RAG Chat in Workspace →
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Business Sales & Bill Analytics Section (Scroll- & Click-Animated Graph + Line Chart) */}
        <section id="analytics" ref={analyticsRef} className="py-20 border-t border-slate-800/80">
          <div className="max-w-7xl mx-auto px-6">
            <div className="text-center max-w-2xl mx-auto mb-12">
              <h2 className="text-xs font-bold uppercase tracking-widest text-indigo-400 mb-3">
                Business &amp; Bill Analytics
              </h2>
              <h3 className="text-3xl font-extrabold text-white">
                Monitor Sales, Bill Amounts &amp; Spending Trends in Real Time
              </h3>
              <p className="text-sm text-slate-400 mt-2">
                Visualize monthly sales flow, invoice totals, and expense categories with interactive graphs and line charts so business owners can spot spikes early.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {/* Left: Clickable & Scroll-Animated Sales + Bill Graph */}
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
                className="lg:col-span-7 bg-slate-900/90 hover:border-indigo-500/50 border border-slate-800 rounded-2xl p-6 shadow-xl flex flex-col justify-between space-y-6 cursor-pointer transition select-none"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="text-xs font-bold text-white block">
                      Sales &amp; Bill Volume Graph (6-Month View)
                    </span>
                    <span className="text-[11px] text-slate-400">
                      Scroll into view or click graph to animate from start (Jun) to end (Nov)
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-[11px]">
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
                      className="px-2.5 py-1 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/35 text-indigo-200 border border-indigo-500/30 text-[10px] font-semibold transition"
                    >
                      ↻ Replay
                    </button>
                  </div>
                </div>

                {/* SVG Line Chart + Animated Bars from Start to End */}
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

                    {/* Grid reference lines */}
                    <line x1="20" y1="30" x2="580" y2="30" stroke="#1e293b" strokeDasharray="4 4" />
                    <line x1="20" y1="80" x2="580" y2="80" stroke="#1e293b" strokeDasharray="4 4" />
                    <line x1="20" y1="130" x2="580" y2="130" stroke="#1e293b" strokeDasharray="4 4" />

                    {/* Bill Amount Bars rising sequentially from start to end */}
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

                    {/* Base guide line */}
                    <polyline
                      fill="none"
                      stroke="rgba(148, 163, 184, 0.16)"
                      strokeWidth="2"
                      strokeDasharray="3 4"
                      points={linePoints}
                    />

                    {/* Animated Sales Line drawing from start point to end point */}
                    <polyline
                      fill="none"
                      stroke="url(#salesLineGrad)"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={linePoints}
                      className={`sales-line-draw ${graphActive ? 'is-playing' : ''}`}
                    />

                    {/* Moving tracer dot riding along the line from start to end */}
                    <circle
                      r="6"
                      fill="#34d399"
                      stroke="#ffffff"
                      strokeWidth="2"
                      className={`moving-line-head ${graphActive ? 'is-playing' : ''}`}
                    />

                    {/* Data Points appearing along the line */}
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

                <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
                  <span>
                    Track <strong className="text-white">sales growth</strong>,{' '}
                    <strong className="text-white">bill totals</strong>, and{' '}
                    <strong className="text-white">monthly cash flow</strong> in one place.
                  </span>
                  <Link
                    to="/dashboard"
                    onClick={(e) => e.stopPropagation()}
                    className="text-indigo-400 hover:text-indigo-300 font-semibold transition"
                  >
                    View Full Analytics in Dashboard →
                  </Link>
                </div>
              </div>

              {/* Right: Category Breakdown & Business KPIs */}
              <div className="lg:col-span-5 bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl flex flex-col justify-between space-y-5">
                <div>
                  <span className="text-xs font-bold text-white block">
                    Bill &amp; Expense Breakdown
                  </span>
                  <span className="text-[11px] text-slate-400">
                    See where bill amounts go across vendors, taxes &amp; items
                  </span>
                </div>

                <div className="space-y-4">
                  {EXPENSE_BREAKDOWN.map((row, idx) => (
                    <div key={row.label} className="space-y-1.5">
                      <div className="flex justify-between items-center text-xs">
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
                    <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
                      Sales vs. Bills
                    </span>
                    <strong className="text-base font-extrabold text-emerald-400 mt-0.5 block">
                      +24.8% Net
                    </strong>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800">
                    <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
                      Avg. Bill Check
                    </span>
                    <strong className="text-base font-extrabold text-indigo-300 mt-0.5 block">
                      ₹18,450
                    </strong>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Accuracy / Benchmarks Section */}
        <section id="accuracy" className="py-20 border-t border-slate-800/80">
          <div className="max-w-5xl mx-auto px-6">
            <div className="text-center mb-10">
              <h2 className="text-xs font-bold uppercase tracking-widest text-indigo-400 mb-2">
                Proven Reliability
              </h2>
              <h3 className="text-3xl font-extrabold text-white">
                Tested Across 8,000 Business Documents
              </h3>
              <p className="text-sm text-slate-400 mt-2">
                Outperforms traditional OCR by over 66% on complex invoices, receipts, and forms.
              </p>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-xs font-semibold text-slate-400 uppercase bg-slate-950/50">
                    <th className="py-4 px-6">Accuracy Metric</th>
                    <th className="py-4 px-6">Standard OCR</th>
                    <th className="py-4 px-6 text-indigo-400">Our IDP Engine</th>
                    <th className="py-4 px-6">Gain</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-sm">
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

        {/* Footer (Extra bottom/right clearance for floating help bot) */}
        <footer className="bg-slate-950 border-t border-slate-800 pt-12 pb-20 text-slate-400 text-xs">
          <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 md:grid-cols-4 gap-8 mb-10">
            <div className="space-y-3">
              <div className="flex items-center space-x-3">
                <div className="bg-indigo-600 text-white font-extrabold px-3 py-1.5 rounded-lg text-sm">
                  IDP
                </div>
                <span className="font-bold text-white text-sm">Intelligent Document Suite</span>
              </div>
              <p className="text-slate-500 leading-relaxed">
                Helping merchants and businesses organize bills, extract line items, and query historical records with AI.
              </p>
            </div>

            <div>
              <h4 className="text-white font-bold mb-3 uppercase tracking-wider text-[11px]">
                Quick Links
              </h4>
              <ul className="space-y-2">
                <li><Link to="/workspace" className="hover:text-indigo-400 transition">Upload &amp; Extract</Link></li>
                <li><Link to="/dashboard" className="hover:text-indigo-400 transition">Merchant Dashboard</Link></li>
                <li><a href="#solutions" className="hover:text-indigo-400 transition">Business Solutions</a></li>
                <li><a href="#rag-history" className="hover:text-indigo-400 transition">Historical RAG</a></li>
              </ul>
            </div>

            <div>
              <h4 className="text-white font-bold mb-3 uppercase tracking-wider text-[11px]">
                Account &amp; Code
              </h4>
              <ul className="space-y-2">
                <li><Link to="/login" className="hover:text-indigo-400 transition">Sign In</Link></li>
                <li><Link to="/signup" className="hover:text-indigo-400 transition">Create Account</Link></li>
                <li>
                  <a
                    href="https://github.com/Vanshika135-svvv/Intelligent-Document-Processing"
                    target="_blank"
                    rel="noreferrer"
                    className="hover:text-indigo-400 transition"
                  >
                    GitHub Repository
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="text-white font-bold mb-3 uppercase tracking-wider text-[11px]">
                System Status
              </h4>
              <p className="text-slate-500 leading-relaxed mb-2">
                Encrypted document storage powered by MongoDB Atlas &amp; decoupled FastAPI inference.
              </p>
              <span className="inline-flex items-center px-2.5 py-1 rounded-md text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                ● All Systems Operational
              </span>
            </div>
          </div>

          <div className="max-w-7xl mx-auto px-6 pr-24 border-t border-slate-900 pt-6 flex flex-col md:flex-row justify-between items-center text-slate-500 gap-3">
            <p>© 2026 Intelligent Document Processing Suite. All rights reserved.</p>
            <div className="flex space-x-6">
              <Link to="/login" className="hover:text-slate-300 transition">Sign In</Link>
              <Link to="/signup" className="hover:text-slate-300 transition">Sign Up</Link>
              <Link to="/workspace" className="hover:text-slate-300 transition">Workspace</Link>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
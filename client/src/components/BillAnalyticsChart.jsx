import React, { useMemo, useState, useEffect } from 'react';
import {
  extractNumericTotal,
  extractMerchantName,
  buildAnalyticsSeries
} from '../utils/billAnalyticsHelper';

export function BillAnalyticsChart({ docs = [], period = 'Year', graphType = 'line' }) {
  const [motionReady, setMotionReady] = useState(false);

  const series = useMemo(() => buildAnalyticsSeries(docs, period), [docs, period]);

  const totalValue = useMemo(
    () => docs.reduce((sum, d) => sum + extractNumericTotal(d), 0),
    [docs]
  );

  const topMerchant = useMemo(() => {
    const totalsByMerchant = new Map();
    docs.forEach((d) => {
      const name = extractMerchantName(d);
      totalsByMerchant.set(
        name,
        (totalsByMerchant.get(name) || 0) + extractNumericTotal(d)
      );
    });
    let bestName = 'Supplier / Store';
    let bestVal = -1;
    totalsByMerchant.forEach((val, name) => {
      if (val > bestVal) {
        bestVal = val;
        bestName = name;
      }
    });
    return bestName;
  }, [docs]);

  useEffect(() => {
    setMotionReady(false);
    const frame = requestAnimationFrame(() => {
      const timer = setTimeout(() => setMotionReady(true), 40);
      return () => clearTimeout(timer);
    });
    return () => cancelAnimationFrame(frame);
  }, [period, graphType, series.length, totalValue]);

  const maxVal = Math.max(...series.map((s) => s.total), 1);

  return (
    <div className="space-y-4">
      <style>{`
        @keyframes lineDrawMotion {
          0% {
            stroke-dashoffset: 1400;
            opacity: 0.45;
          }
          100% {
            stroke-dashoffset: 0;
            opacity: 1;
          }
        }
        @keyframes nodePulseMotion {
          0%, 100% {
            transform: scale(1);
            opacity: 0.9;
          }
          50% {
            transform: scale(1.25);
            opacity: 1;
          }
        }
        .motion-line-path {
          stroke-dasharray: 1400;
          stroke-dashoffset: 1400;
          animation: lineDrawMotion 1.1s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        .motion-area-fade {
          transition: opacity 0.85s ease-out;
        }
        .motion-node-ring {
          transform-box: fill-box;
          transform-origin: center;
          animation: nodePulseMotion 2.4s ease-in-out infinite;
        }
      `}</style>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-3 rounded-xl bg-gradient-to-br from-cyan-950/50 via-slate-900/90 to-purple-950/50 border border-slate-800 transition hover:border-cyan-500/40">
          <span className="text-xs text-slate-400">Total Bill Value</span>
          <p className="text-lg font-bold text-emerald-300 mt-1 tabular-nums">
            {totalValue.toLocaleString(undefined, {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2
            })}
          </p>
        </div>
        <div className="p-3 rounded-xl bg-gradient-to-br from-cyan-950/50 via-slate-900/90 to-purple-950/50 border border-slate-800 transition hover:border-cyan-500/40">
          <span className="text-xs text-slate-400">Avg / Bill</span>
          <p className="text-lg font-bold text-cyan-300 mt-1 tabular-nums">
            {docs.length > 0
              ? (totalValue / docs.length).toLocaleString(undefined, {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2
                })
              : '0.00'}
          </p>
        </div>
        <div className="p-3 rounded-xl bg-gradient-to-br from-cyan-950/50 via-slate-900/90 to-purple-950/50 border border-slate-800 transition hover:border-purple-500/40">
          <span className="text-xs text-slate-400">Top Merchant</span>
          <p className="text-lg font-bold text-indigo-300 mt-1 truncate">{topMerchant}</p>
        </div>
      </div>

      <div className="p-4 rounded-2xl bg-slate-950/85 border border-slate-800/90 shadow-lg">
        {series.length === 0 ? (
          <p className="text-xs text-slate-400 py-10 text-center">
            No bills available to plot.
          </p>
        ) : graphType === 'bar' ? (
          <div className="h-60 flex items-end gap-3 pt-7 px-2 overflow-x-auto">
            {series.map((pt, idx) => {
              const targetPct = Math.max(10, Math.round((pt.total / maxVal) * 100));
              const currentHeight = motionReady ? `${targetPct}%` : '4%';
              return (
                <div
                  key={`${pt.label}-${idx}`}
                  style={{ transitionDelay: `${idx * 65}ms` }}
                  className="flex-1 min-w-[68px] h-full flex flex-col items-center justify-end gap-1.5 transition-transform duration-300 hover:-translate-y-1"
                >
                  <span
                    className={`text-[11px] text-emerald-300 font-semibold tabular-nums transition-opacity duration-500 ${
                      motionReady ? 'opacity-100' : 'opacity-0'
                    }`}
                  >
                    {pt.total.toFixed(2)}
                  </span>
                  <div className="w-full max-w-[50px] flex-1 flex items-end rounded-t-lg bg-slate-900/60 p-0.5 border border-slate-800/60">
                    <div
                      style={{
                        height: currentHeight,
                        transitionDelay: `${idx * 70}ms`
                      }}
                      title={`${pt.label}: ${pt.total.toFixed(2)} (${pt.billCount} bills)`}
                      className="w-full rounded-t-md bg-gradient-to-t from-purple-600 via-indigo-500 to-cyan-400 shadow-[0_0_18px_rgba(34,211,238,0.35)] transition-all duration-700 ease-out"
                    />
                  </div>
                  <span className="text-[11px] text-slate-300 font-medium truncate max-w-full">
                    {pt.label}
                  </span>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="h-60 flex flex-col justify-between pt-4">
            <svg
              key={`${period}-${series.length}`}
              viewBox="0 0 600 185"
              className="w-full h-48 overflow-visible"
            >
              <defs>
                <linearGradient id="motionBillAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.42" />
                  <stop offset="65%" stopColor="#a855f7" stopOpacity="0.14" />
                  <stop offset="100%" stopColor="#0f172a" stopOpacity="0.0" />
                </linearGradient>
                <filter id="neonGlowFilter" x="-20%" y="-20%" width="140%" height="140%">
                  <feGaussianBlur stdDeviation="3" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {[0, 0.5, 1].map((ratio, idx) => {
                const yGrid = 158 - ratio * 125;
                return (
                  <line
                    key={idx}
                    x1="20"
                    y1={yGrid}
                    x2="580"
                    y2={yGrid}
                    stroke="#1e293b"
                    strokeDasharray="4 4"
                  />
                );
              })}

              {series.length > 1 && (
                <path
                  d={`${series
                    .map((pt, i) => {
                      const x = (i / (series.length - 1)) * 560 + 20;
                      const y = 158 - (pt.total / maxVal) * 125;
                      return `${i === 0 ? 'M' : 'L'} ${x} ${y}`;
                    })
                    .join(' ')} L 580 158 L 20 158 Z`}
                  fill="url(#motionBillAreaGrad)"
                  className={`motion-line-path motion-area-fade ${
                    motionReady ? 'opacity-100' : 'opacity-0'
                  }`}
                />
              )}

              {series.length > 1 && (
                <polyline
                  fill="none"
                  stroke="#22d3ee"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  filter="url(#neonGlowFilter)"
                  className="motion-line-path"
                  points={series
                    .map((pt, i) => {
                      const x = (i / (series.length - 1)) * 560 + 20;
                      const y = 158 - (pt.total / maxVal) * 125;
                      return `${x},${y}`;
                    })
                    .join(' ')}
                />
              )}

              {series.map((pt, i) => {
                const x =
                  series.length === 1 ? 300 : (i / (series.length - 1)) * 560 + 20;
                const y = 158 - (pt.total / maxVal) * 125;
                return (
                  <g
                    key={`${pt.label}-${i}`}
                    style={{ transitionDelay: `${i * 90}ms` }}
                    className={`transition-opacity duration-500 ${
                      motionReady ? 'opacity-100' : 'opacity-0'
                    }`}
                  >
                    <circle
                      cx={x}
                      cy={y}
                      r="8"
                      fill="rgba(34, 211, 238, 0.22)"
                      className="motion-node-ring"
                    />
                    <circle
                      cx={x}
                      cy={y}
                      r="4.5"
                      fill="#a855f7"
                      stroke="#22d3ee"
                      strokeWidth="1.8"
                    />
                    <text
                      x={x}
                      y={Math.max(14, y - 11)}
                      textAnchor="middle"
                      fill="#6ee7b7"
                      fontSize="11"
                      fontWeight="600"
                    >
                      {pt.total.toFixed(0)}
                    </text>
                  </g>
                );
              })}
            </svg>

            <div className="flex justify-between text-[11px] text-slate-300 font-medium px-2">
              {series.map((pt, i) => (
                <span key={`${pt.label}-${i}`} className="truncate">
                  {pt.label}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
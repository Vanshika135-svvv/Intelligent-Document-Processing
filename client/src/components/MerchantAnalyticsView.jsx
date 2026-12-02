import React, { useState, useMemo } from 'react';
import { SAMPLE_BILLS } from '../data/sampleBills';
import { BillAnalyticsChart } from './BillAnalyticsChart';

export default function MerchantAnalyticsView({ documents = [] }) {
  const [selectedMerchant, setSelectedMerchant] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [period, setPeriod] = useState('Year');
  const [graphType, setGraphType] = useState('line');
  const [replayKey, setReplayKey] = useState(0);

  const sourceBills = documents.length > 0 ? documents : SAMPLE_BILLS;

  const merchantOptions = useMemo(() => {
    const names = new Set(
      sourceBills
        .map((b) => b.vendor || b.merchant || b.data?.company)
        .filter(Boolean)
    );
    return ['ALL', ...Array.from(names)];
  }, [sourceBills]);

  const filteredBills = useMemo(() => {
    return sourceBills.filter((bill) => {
      const vendor = bill.vendor || bill.merchant || bill.data?.company || '';
      const rawStatus = String(bill.status || bill.data?.status || '').toLowerCase();

      if (selectedMerchant !== 'ALL' && vendor !== selectedMerchant) {
        return false;
      }
      if (statusFilter !== 'ALL') {
        const isPending =
          rawStatus === 'pending' || rawStatus === 'overdue' || rawStatus === 'partial';
        if (statusFilter === 'Pending' && !isPending) return false;
        if (statusFilter === 'Completed' && isPending) return false;
      }
      return true;
    });
  }, [sourceBills, selectedMerchant, statusFilter]);

  const handleReplayMotion = () => {
    setReplayKey((prev) => prev + 1);
  };

  return (
    <div className="space-y-4 text-xs sm:text-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900/90 border border-slate-800 rounded-2xl p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedMerchant}
            onChange={(e) => setSelectedMerchant(e.target.value)}
            className="bg-slate-950 text-white border border-slate-700 rounded-xl px-3 py-1.5 text-xs"
          >
            {merchantOptions.map((m) => (
              <option key={m} value={m}>
                {m === 'ALL' ? `All Merchants (${sourceBills.length})` : m}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-slate-950 text-white border border-slate-700 rounded-xl px-3 py-1.5 text-xs"
          >
            <option value="ALL">All Statuses</option>
            <option value="Completed">Completed</option>
            <option value="Pending">Pending</option>
          </select>

          <div className="inline-flex rounded-xl bg-slate-950 border border-slate-800 p-0.5">
            {['Week', 'Month', 'Year'].map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                  period === p
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleReplayMotion}
            className="px-3 py-1.5 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/35 text-indigo-200 border border-indigo-400/40 text-xs font-semibold transition"
          >
            ↻ Replay Motion
          </button>

          <div className="inline-flex rounded-xl bg-slate-950 border border-slate-800 p-0.5">
            {[
              { id: 'bar', label: 'Bar Graph' },
              { id: 'line', label: 'Line Graph' }
            ].map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setGraphType(g.id)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition ${
                  graphType === g.id
                    ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-500/40'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <BillAnalyticsChart
        docs={filteredBills}
        period={period}
        graphType={graphType}
        replayKey={replayKey}
      />
    </div>
  );
}
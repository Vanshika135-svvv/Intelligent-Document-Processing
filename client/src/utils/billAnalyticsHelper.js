export function extractNumericTotal(doc) {
  const candidates = [
    doc?.totalAmount,
    doc?.amount,
    doc?.total,
    doc?.grandTotal,
    doc?.data?.total,
    doc?.extractedData?.total
  ];

  for (const raw of candidates) {
    if (typeof raw === 'number' && !Number.isNaN(raw)) {
      return raw;
    }
    if (raw !== undefined && raw !== null) {
      const cleaned = String(raw).replace(/[^0-9.-]/g, '');
      const parsed = parseFloat(cleaned);
      if (!Number.isNaN(parsed)) {
        return parsed;
      }
    }
  }
  return 0;
}

export function extractBillDate(doc) {
  const candidates = [
    doc?.date,
    doc?.invoiceDate,
    doc?.billDate,
    doc?.uploadDate,
    doc?.createdAt,
    doc?.data?.date
  ].filter(Boolean);

  for (const raw of candidates) {
    const str = String(raw).trim();
    const direct = new Date(str);
    if (!Number.isNaN(direct.getTime())) return direct;

    const dmy = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})/);
    if (dmy) {
      const day = parseInt(dmy[1], 10);
      const month = parseInt(dmy[2], 10) - 1;
      const year =
        dmy[3].length === 2 ? 2000 + parseInt(dmy[3], 10) : parseInt(dmy[3], 10);
      const dt = new Date(year, month, day);
      if (!Number.isNaN(dt.getTime())) return dt;
    }
  }
  return null;
}

export function extractMerchantName(doc) {
  return (
    doc?.vendor ||
    doc?.merchant ||
    doc?.supplier ||
    doc?.data?.company ||
    doc?.name ||
    'Unknown Supplier'
  );
}

export function extractBillStatus(doc) {
  const raw = String(doc?.status || doc?.data?.status || '').trim().toLowerCase();
  if (raw === 'pending' || raw === 'overdue' || raw === 'partial') {
    return 'Pending';
  }
  return 'Completed';
}

export function buildAnalyticsSeries(docs = [], period = 'Year') {
  const safeDocs = Array.isArray(docs) ? docs : [];
  const buckets = new Map();

  safeDocs.forEach((doc, idx) => {
    const amount = extractNumericTotal(doc);
    const dt = extractBillDate(doc);
    const merchant = extractMerchantName(doc);

    let key = merchant;
    if (period === 'Year') {
      key = dt ? String(dt.getFullYear()) : `Bill ${idx + 1}`;
    } else if (period === 'Month') {
      key = dt
        ? `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`
        : `Bill ${idx + 1}`;
    } else if (period === 'Week') {
      key = dt
        ? `${dt.getFullYear()}-W${String(
            Math.max(
              1,
              Math.ceil(
                ((dt - new Date(dt.getFullYear(), 0, 1)) / 86400000 +
                  new Date(dt.getFullYear(), 0, 1).getDay() +
                  1) /
                  7
              )
            )
          ).padStart(2, '0')}`
        : `Bill ${idx + 1}`;
    }

    const current = buckets.get(key) || {
      label: key,
      total: 0,
      count: 0,
      merchant
    };
    current.total += amount;
    current.count += 1;
    buckets.set(key, current);
  });

  return Array.from(buckets.values()).sort((a, b) =>
    String(a.label).localeCompare(String(b.label))
  );
}
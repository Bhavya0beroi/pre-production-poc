#!/usr/bin/env node
/**
 * READ-ONLY: compare legacy stored day count vs date-derived days and Finance breakdown.
 * Matches src/lib/shootDays.ts + FinanceDashboard equipment table (rate × qty × derived days).
 *
 * Local (default refuses non-localhost DATABASE_URL):
 *   cd server && npm run report:shoot-day-count
 *
 * Production (you run this yourself — SELECT only, no writes):
 *   SHOOTFLOW_READ_ONLY_PRODUCTION=1 DATABASE_URL='postgresql://...' npm run report:shoot-day-count
 */
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
const {
  getShootDayCount,
  getStoredDateRange,
  isoRangeFromDisplayDate,
  inclusiveDaysFromIso,
} = require('../../shared/shootDays');

(function loadEnv() {
  const loadFile = (envPath, { override = false } = {}) => {
    if (!fs.existsSync(envPath)) return;
    for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
      const match = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(line);
      if (!match) continue;
      const [, key, rawValue] = match;
      if (!override && process.env[key] !== undefined) continue;
      process.env[key] = rawValue.replace(/^["']|["']$/g, '');
    }
  };
  loadFile(path.join(__dirname, '..', '..', '.env'));
  loadFile(path.join(__dirname, '..', '.env.local'), { override: true });
})();

function assertDatabaseAllowed() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL is not set.');
  }
  const allowProd = process.env.SHOOTFLOW_READ_ONLY_PRODUCTION === '1';
  const isLocal = /(localhost|127\.0\.0\.1)/i.test(url);
  if (!isLocal && !allowProd) {
    throw new Error(
      'Refusing non-local DATABASE_URL. To run read-only against production, set SHOOTFLOW_READ_ONLY_PRODUCTION=1 explicitly.',
    );
  }
  if (allowProd) {
    console.warn(
      '⚠️  SHOOTFLOW_READ_ONLY_PRODUCTION=1 — read-only SELECTs only. No writes will be executed.\n',
    );
  }
}

function parseJson(value, fallback) {
  if (value == null) return fallback;
  if (typeof value === 'object') return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

/** Legacy UI day count: duration "N Days" or equipment item `.days`, else 1. */
function getLegacyStoredDayCount(shootRow) {
  const requestor = parseJson(shootRow.requestor, {});
  const shoot = {
    date: shootRow.date,
    duration: shootRow.duration,
    requestor,
    created_at: shootRow.created_at,
  };

  const fromDuration = /^(\d+)\s*Days?$/i.exec(String(shootRow.duration || '').trim());
  if (fromDuration) {
    const n = Number(fromDuration[1]);
    if (Number.isFinite(n) && n >= 1) return n;
  }

  const equipment = parseJson(shootRow.equipment, []);
  let maxItemDays = 0;
  for (const item of equipment) {
    const d = Number(item.days ?? item.dayCount ?? 0);
    if (Number.isFinite(d) && d > maxItemDays) maxItemDays = d;
  }
  if (maxItemDays >= 1) return maxItemDays;

  return 1;
}

function resolveStartEndLabels(shootRow) {
  const requestor = parseJson(shootRow.requestor, {});
  const shoot = {
    date: shootRow.date,
    duration: shootRow.duration,
    requestor,
    created_at: shootRow.created_at,
  };

  const storedRange = getStoredDateRange(shoot);
  if (storedRange) {
    return { start: storedRange.start, end: storedRange.end, source: 'requestor.dateRange' };
  }

  const year = shootRow.created_at
    ? new Date(shootRow.created_at).getFullYear()
    : new Date().getFullYear();
  const fromDisplay = isoRangeFromDisplayDate(shootRow.date || '', year);
  if (fromDisplay) {
    return { start: fromDisplay.start, end: fromDisplay.end, source: 'date label' };
  }

  return { start: '—', end: '—', source: 'unknown' };
}

function vendorQuoteQuantity(item) {
  const qty = item.quantity ?? item.qty ?? 1;
  const n = Number(qty);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

function vendorQuoteRatePerDay(item) {
  const rate =
    item.dailyRate ??
    item.vendorRate ??
    item.rate ??
    item.price ??
    item.rentalCost ??
    item.cost ??
    0;
  const n = Number(rate);
  return Number.isFinite(n) ? n : 0;
}

function financeLineTotal(item, shootDays) {
  if (item.total != null) {
    const t = Number(item.total);
    if (Number.isFinite(t) && t > 0) return t;
  }
  if (item.totalCost != null) {
    const t = Number(item.totalCost);
    if (Number.isFinite(t) && t > 0) return t;
  }
  const days = Number(shootDays);
  return (
    vendorQuoteQuantity(item) *
    vendorQuoteRatePerDay(item) *
    (Number.isFinite(days) && days > 0 ? days : 1)
  );
}

function formatFinanceBreakdown(equipment, derivedDays) {
  if (!equipment?.length) return '(no equipment lines)';
  return equipment
    .map((item) => {
      const name = item.name || item.itemName || '?';
      const qty = vendorQuoteQuantity(item);
      const rate = vendorQuoteRatePerDay(item);
      const lineTotal = financeLineTotal(item, derivedDays);
      return `${name}: ${qty}×₹${rate}×${derivedDays}d=₹${Math.round(lineTotal)}`;
    })
    .join('; ');
}

function storedInvoiceAmount(row) {
  const approved = row.approved_amount != null ? Number(row.approved_amount) : NaN;
  if (Number.isFinite(approved) && approved > 0) return approved;
  const vq = parseJson(row.vendor_quote, null);
  const v = vq?.amount != null ? Number(vq.amount) : NaN;
  return Number.isFinite(v) ? v : 0;
}

async function main() {
  assertDatabaseAllowed();
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: /railway/i.test(process.env.DATABASE_URL || '')
      ? { rejectUnauthorized: false }
      : false,
  });

  const client = await pool.connect();
  try {
    await client.query('BEGIN READ ONLY');
    await client.query('SET TRANSACTION READ ONLY');

    const { rows } = await client.query(`
      SELECT id, name, date, duration, equipment, requestor, status, paid,
             approved_amount, vendor_quote, created_at
      FROM shoots
      ORDER BY created_at ASC NULLS LAST, name ASC
    `);

    const header = [
      'shoot_name',
      'status',
      'paid',
      'start_date',
      'end_date',
      'date_source',
      'stored_days',
      'derived_days',
      'DAYS_MISMATCH',
      'stored_invoice_amount',
      'finance_breakdown_total',
      'finance_footer_amount',
      'AMOUNT_MISMATCH',
      'finance_line_breakdown',
    ].join('\t');

    console.log(header);

    let dayMismatches = 0;
    let amountMismatches = 0;

    for (const row of rows) {
      const requestor = parseJson(row.requestor, {});
      const shootForDays = {
        date: row.date,
        duration: row.duration,
        requestor,
        created_at: row.created_at,
      };

      const { start, end, source } = resolveStartEndLabels(row);
      const storedDays = getLegacyStoredDayCount(row);
      const derivedDays = getShootDayCount(shootForDays);
      const daysMismatch = storedDays !== derivedDays;

      const equipment = parseJson(row.equipment, []);
      const breakdownTotal = equipment.reduce(
        (sum, item) => sum + financeLineTotal(item, derivedDays),
        0,
      );
      const footerAmount = storedInvoiceAmount(row);
      const amountMismatch =
        equipment.length > 0 &&
        Math.round(breakdownTotal) !== Math.round(footerAmount);

      if (daysMismatch) dayMismatches += 1;
      if (amountMismatch) amountMismatches += 1;

      const line = [
        row.name,
        row.status,
        row.paid ? 'yes' : 'no',
        start,
        end,
        source,
        storedDays,
        derivedDays,
        daysMismatch ? 'YES' : '',
        Math.round(footerAmount),
        Math.round(breakdownTotal),
        Math.round(footerAmount),
        amountMismatch ? 'YES' : '',
        formatFinanceBreakdown(equipment, derivedDays),
      ]
        .map((c) => String(c).replace(/\t/g, ' '))
        .join('\t');

      console.log(line);
    }

    await client.query('ROLLBACK');

    console.error(
      `\n--- Summary: ${rows.length} shoots, ${dayMismatches} day mismatches, ${amountMismatches} amount mismatches (breakdown vs stored invoice amount) ---`,
    );
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
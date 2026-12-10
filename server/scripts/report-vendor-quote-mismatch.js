#!/usr/bin/env node
/**
 * Read-only: shoots where stored vendor_quote.amount ≠ sum(qty × rate × days) on equipment.
 * Formula matches src/lib/vendorQuoteMath.ts (and FinanceDashboard).
 * Usage: cd server && npm run report:vendor-quote-mismatch
 */
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
const { getShootDayCount } = require('../../shared/shootDays');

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

function assertLocalhostOnly() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL is not set. Copy server/.env.local.example → server/.env.local');
  }
  if (!/(localhost|127\.0\.0\.1)/i.test(url)) {
    throw new Error(`Refusing: DATABASE_URL must point to localhost (got non-local host)`);
  }
  if (/railway\.internal|railway\.app/i.test(url)) {
    throw new Error('Refusing: production Railway database detected in DATABASE_URL');
  }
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

function vendorQuoteLineTotal(item, shootDays) {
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

function sumVendorQuoteFromEquipment(equipment, shootRow) {
  if (!equipment?.length) return 0;
  const shootDays = getShootDayCount({
    date: shootRow.date,
    duration: shootRow.duration,
    requestor: shootRow.requestor,
    created_at: shootRow.created_at,
  });
  return equipment.reduce((sum, item) => sum + vendorQuoteLineTotal(item, shootDays), 0);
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

async function main() {
  assertLocalhostOnly();
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: false });

  const { rows } = await pool.query(
    `SELECT id, name, vendor_quote, equipment FROM shoots WHERE vendor_quote IS NOT NULL`,
  );

  const mismatches = [];

  for (const row of rows) {
    const vendorQuote = parseJson(row.vendor_quote, null);
    const storedAmount = Number(vendorQuote?.amount);
    if (!Number.isFinite(storedAmount) || storedAmount <= 0) continue;

    const equipment = parseJson(row.equipment, []);
    const computed = sumVendorQuoteFromEquipment(equipment, row);
    if (Math.round(storedAmount) !== Math.round(computed)) {
      mismatches.push({
        id: row.id,
        name: row.name,
        storedVendorQuoteAmount: storedAmount,
        computedFromEquipment: computed,
        difference: storedAmount - computed,
      });
    }
  }

  await pool.end();

  if (mismatches.length === 0) {
    console.log('No mismatches: every stored vendor_quote.amount matches qty × rate × days on equipment.');
    return;
  }

  console.log(
    `Found ${mismatches.length} shoot(s) where stored vendor_quote.amount ≠ computed line totals:\n`,
  );
  console.table(mismatches);
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
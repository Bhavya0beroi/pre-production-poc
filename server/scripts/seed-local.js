#!/usr/bin/env node
/**
 * Seed LOCAL Postgres only. Refuses remote / Railway hosts.
 * Usage: cd server && npm run seed:local
 */
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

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
    throw new Error(`Refusing to seed: DATABASE_URL must point to localhost (got non-local host)`);
  }
  if (/railway\.internal|railway\.app/i.test(url)) {
    throw new Error('Refusing to seed: production Railway database detected in DATABASE_URL');
  }
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: false,
  connectionTimeoutMillis: 8_000,
});

const SHOOTS = [
  { id: 'local-seed-1', name: 'Mutual Fund Podcast', status: 'pending_invoice', month: '2026-08', amount: 45000, ip: 'Varsity' },
  { id: 'local-seed-2', name: 'Gold Loan Explainer', status: 'pending_invoice', month: '2026-09', amount: 32000, ip: 'ZO' },
  { id: 'local-seed-3', name: 'Zerodha Studio Day', status: 'ready_for_shoot', month: '2026-10', amount: 28000, ip: 'Zero1' },
  { id: 'local-seed-4', name: 'Investing Series B-roll', status: 'with_swati', month: '2026-07', amount: 51000, ip: 'Varsity' },
  { id: 'local-seed-5', name: 'Cyber Scam Awareness', status: 'with_vendor', month: '2026-06', amount: 22000, ip: 'ZO' },
  { id: 'local-seed-6', name: 'Office Opening', status: 'new_request', month: '2026-05', amount: 15000 },
  { id: 'local-seed-7', name: 'Luxury Car Review', status: 'completed', month: '2026-04', amount: 38000, paid: true, ip: 'Zero1' },
  { id: 'local-seed-8', name: 'Varsity Live AMA', status: 'pending_invoice', month: '2026-03', amount: 41000, ip: 'Varsity' },
  { id: 'local-seed-9', name: 'International Trip DIY', status: 'ready_for_shoot', month: '2026-02', amount: 55000 },
  { id: 'local-seed-10', name: 'Podcast Monkey Magic', status: 'pending_invoice', month: '2026-01', amount: 29000 },
];

const USERS = [
  { email: 'shoots.only@learnapp.local', name: 'Shoots Only', password: 'Learnapp@123', role: 'user', module_access: { shoots: true, repairs: false } },
  { email: 'repairs.only@learnapp.local', name: 'Repairs Only', password: 'Learnapp@123', role: 'user', module_access: { shoots: false, repairs: true } },
  { email: 'both.modules@learnapp.local', name: 'Both Modules', password: 'Learnapp@123', role: 'user', module_access: { shoots: true, repairs: true } },
  { email: 'admin.local@learnapp.local', name: 'Local Admin', password: 'Learnapp@123', role: 'admin', module_access: { shoots: true, repairs: true } },
];

const REPAIRS = [
  { id: 'local-repair-1', status: 'Pending Approval', cost: 12000, item: 'MacBook Pro screen' },
  { id: 'local-repair-2', status: 'Pending Invoice', cost: 3500, item: 'UPS battery', approved_by: 'Auto-approved' },
  { id: 'local-repair-3', status: 'In Finance', cost: 8000, item: 'Sony FX3 HDMI port', invoice_url: '/uploads/seed-placeholder.pdf', invoice_filename: 'seed-invoice.pdf' },
  { id: 'local-repair-4', status: 'Rejected', cost: 15000, item: 'iPad display', rejection_reason: 'Over budget this quarter' },
  { id: 'local-repair-5', status: 'Pending Approval', cost: 22000, item: 'Editing workstation RAM upgrade' },
];

async function main() {
  assertLocalhostOnly();
  console.log('🌱 Seeding LOCAL database…');

  const requestor = { name: 'Local Seed', email: 'seed@learnapp.local', department: 'Production' };
  const equipment = [{ id: 'eq-1', name: 'Camera Sony FX3', quantity: 1, dailyRate: 1800, category: 'Camera' }];

  for (const s of SHOOTS) {
    const created = `${s.month}-15T10:00:00.000Z`;
    await pool.query(
      `INSERT INTO shoots (
        id, name, date, duration, location, equipment, status, requestor,
        vendor_quote, approved, approved_amount, paid, created_at, ip
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
      ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name, status = EXCLUDED.status, approved_amount = EXCLUDED.approved_amount,
        paid = EXCLUDED.paid, ip = EXCLUDED.ip`,
      [
        s.id,
        s.name,
        s.month.replace('-', '/'),
        '2 Days',
        'Mumbai Studio',
        JSON.stringify(equipment),
        s.status,
        JSON.stringify(requestor),
        JSON.stringify({ amount: s.amount, notes: 'Seed quote' }),
        s.status !== 'new_request' && s.status !== 'with_vendor',
        s.amount,
        !!s.paid,
        created,
        s.ip ?? null,
      ]
    );
  }

  for (const u of USERS) {
    await pool.query(
      `INSERT INTO users (email, name, password, role, department, module_access)
       VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (email) DO UPDATE SET
         name = EXCLUDED.name, password = EXCLUDED.password, role = EXCLUDED.role,
         module_access = EXCLUDED.module_access`,
      [u.email, u.name, u.password, u.role, 'Local', JSON.stringify(u.module_access)]
    );
  }

  const today = new Date().toISOString().slice(0, 10);
  for (const r of REPAIRS) {
    await pool.query(
      `INSERT INTO repair_requests (
        id, requestor_name, approval_tags, item, action, device_type, device_id,
        assigned_users, date, cost, status, created_by, approved_by, approved_at,
        rejection_reason, invoice_url, invoice_filename
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
      ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status, cost = EXCLUDED.cost, item = EXCLUDED.item`,
      [
        r.id,
        'Local Seed',
        JSON.stringify([{ name: 'Local Admin', slackId: 'U000LOCAL' }]),
        r.item,
        'Repair',
        'Laptop',
        'ASSET-LOCAL-001',
        JSON.stringify(['Local Admin']),
        today,
        r.cost,
        r.status,
        'admin.local@learnapp.local',
        r.approved_by || null,
        r.status !== 'Pending Approval' && r.status !== 'Rejected' ? new Date() : null,
        r.rejection_reason || null,
        r.invoice_url || null,
        r.invoice_filename || null,
      ]
    );
  }

  console.log(`✅ Seeded ${SHOOTS.length} shoots, ${USERS.length} users, ${REPAIRS.length} repairs`);
  await pool.end();
}

main().catch((err) => {
  console.error('❌ Seed failed:', err.message);
  process.exit(1);
});
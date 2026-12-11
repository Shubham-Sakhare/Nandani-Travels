/**
 * Quick verification script: test bidirectional sync between local SQLite and Strapi.
 * 
 * This:
 * 1. Counts current records in Strapi
 * 2. Calls the Express /api/admin/strapi/sync endpoint
 * 3. Shows the pull and push counts
 */
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const env = {};
for (const line of fs.readFileSync(path.join(root, '.env'), 'utf8').split(/\r?\n/)) {
  const i = line.indexOf('=');
  if (i > 0 && !line.trim().startsWith('#')) env[line.slice(0, i)] = line.slice(i + 1).trim().replace(/^["']|["']$/g, '');
}

const TOKEN = env.STRAPI_API_TOKEN;
const BASE = (env.STRAPI_API_URL || 'http://localhost:1337').replace(/\/+$/, '');
const API_BASE = 'http://localhost:3000';

if (!TOKEN) {
  console.error('STRAPI_API_TOKEN missing in backend/.env');
  process.exit(1);
}

const adminIdentifier = env.ADMIN_EMAIL || env.ADMIN_USERNAME || 'admin';
console.log(`Using admin identifier: ${adminIdentifier}`);

// Need a valid session token — for testing, we can use the ADMIN_PASSWORD if set
const envAdminPass = env.ADMIN_PASSWORD;
if (!envAdminPass) {
  console.error('Set ADMIN_PASSWORD in backend/.env to auto-login for this test');
  process.exit(1);
}

(async () => {
  // 1. Login as admin to get a session token
  const loginRes = await fetch(`${API_BASE}/api/admin/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: adminIdentifier, password: envAdminPass }),
  });
  if (!loginRes.ok) {
    console.error('Admin login failed:', loginRes.status, await loginRes.text());
    process.exit(1);
  }
  const { token: adminToken } = await loginRes.json();
  console.log('✓ Logged in as admin\n');

  // 2. Count current Strapi records
  async function count(collection) {
    const r = await fetch(`${BASE}/api/${collection}?pagination[pageSize]=1`, {
      headers: { Authorization: `Bearer ${TOKEN}` },
    });
    const j = await r.json();
    return j.meta?.pagination?.total || 0;
  }

  console.log('Current Strapi record counts:');
  const strapiCounts = {
    'vehicle-categories': await count('vehicle-categories'),
    vehicles: await count('vehicles'),
    drivers: await count('drivers'),
    testimonials: await count('testimonials'),
    bookings: await count('bookings'),
  };
  for (const [k, v] of Object.entries(strapiCounts)) {
    console.log(`  ${k}: ${v}`);
  }

  console.log('\nRunning bidirectional sync via /api/admin/strapi/sync...\n');

  // 3. Trigger sync
  const syncRes = await fetch(`${API_BASE}/api/admin/strapi/sync`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
  });
  if (!syncRes.ok) {
    console.error('Sync endpoint failed:', syncRes.status, await syncRes.text());
    process.exit(1);
  }
  const syncData = await syncRes.json();
  console.log('Sync result:', JSON.stringify(syncData.result, null, 2));
  console.log('\nRecent sync logs (top 10):');
  for (const log of syncData.logs.slice(0, 10)) {
    console.log(`  [${log.direction}] ${log.entityType} → ${log.status}: ${log.detail}`);
  }

  console.log('\n✓ Bidirectional sync test complete');
})();

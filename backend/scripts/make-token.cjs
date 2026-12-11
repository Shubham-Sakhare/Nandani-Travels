const fs = require('fs');
const crypto = require('crypto');
const path = require('path');

const root = path.resolve(__dirname, '..');
const envText = fs.readFileSync(path.join(root, 'strapi', '.env'), 'utf8');
const env = {};
for (const line of envText.split(/\r?\n/)) {
  const i = line.indexOf('=');
  if (i > 0) env[line.slice(0, i)] = line.slice(i + 1).replace(/^["']|["']$/g, '');
}
const salt = env.API_TOKEN_SALT;
if (!salt) {
  console.log('NO SALT');
  process.exit(1);
}
const tok = 'NTSYNC-' + crypto.randomBytes(24).toString('hex');
const hmac = crypto.createHmac('sha512', salt).update(tok).digest('hex');

const db = require('better-sqlite3')(path.join(root, 'strapi', '.tmp', 'data.db'));
db.pragma('busy_timeout = 10000');
const docId = crypto.randomBytes(12).toString('base64url');
const now = Date.now();
const info = db
  .prepare(
    `INSERT INTO strapi_api_tokens
     (document_id, name, description, kind, type, access_key, encrypted_key, last_used_at, expires_at, lifespan, created_at, updated_at, published_at, created_by_id, updated_by_id, locale)
     VALUES (?, ?, NULL, 'content-api', 'full-access', ?, NULL, NULL, NULL, NULL, ?, ?, ?, NULL, NULL, NULL)`
  )
  .run(docId, 'Local Data Sync', hmac, now, now, now);
console.log('inserted token row id', info.lastInsertRowid);

const envPath = path.join(root, '.env');
let cur = fs.readFileSync(envPath, 'utf8');
cur = cur.replace(/^STRAPI_API_TOKEN=.*$/m, '').replace(/\s+$/, '') + '\n';
cur += 'STRAPI_API_TOKEN=' + tok + '\n';
fs.writeFileSync(envPath, cur);
console.log('token saved to backend/.env');

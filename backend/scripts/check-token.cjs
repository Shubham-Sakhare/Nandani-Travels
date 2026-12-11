const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const envLine = fs
  .readFileSync(path.join(root, '.env'), 'utf8')
  .split(/\r?\n/)
  .find((l) => l.startsWith('STRAPI_API_TOKEN='));
const tok = envLine.slice('STRAPI_API_TOKEN='.length).trim();

const env = {};
for (const line of fs.readFileSync(path.join(root, 'strapi', '.env'), 'utf8').split(/\r?\n/)) {
  const i = line.indexOf('=');
  if (i > 0) env[line.slice(0, i)] = line.slice(i + 1).replace(/^["']|["']$/g, '');
}
const hmac = crypto.createHmac('sha512', env.API_TOKEN_SALT).update(tok).digest('hex');

const db = require('better-sqlite3')(path.join(root, 'strapi', '.tmp', 'data.db'), { readonly: true });
const row = db.prepare('SELECT id, name, type, access_key FROM strapi_api_tokens WHERE access_key = ?').get(hmac);
console.log('row found:', JSON.stringify(row, null, 1));
console.log('salt length:', env.API_TOKEN_SALT ? env.API_TOKEN_SALT.length : 0);

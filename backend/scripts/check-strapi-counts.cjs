const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..');
const env = {};
for (const line of fs.readFileSync(path.join(root, '.env'), 'utf8').split(/\r?\n/)) {
  const i = line.indexOf('=');
  if (i > 0) env[line.slice(0, i)] = line.slice(i + 1).replace(/^["']|["']$/g, '').trim();
}
const tok = env.STRAPI_API_TOKEN;
const BASE = (env.STRAPI_API_URL || 'http://localhost:1337').replace(/\/+$/, '');
(async () => {
  for (const col of ['vehicle-categories', 'vehicles', 'drivers', 'testimonials', 'bookings']) {
    const r = await fetch(`${BASE}/api/${col}?pagination[pageSize]=1`, { headers: { Authorization: 'Bearer ' + tok } });
    const j = await r.json();
    console.log(col + ':', j.meta?.pagination?.total ?? 'ERR');
  }
})();

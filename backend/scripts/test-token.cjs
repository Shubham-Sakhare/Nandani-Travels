const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const envLine = fs
  .readFileSync(path.join(root, '.env'), 'utf8')
  .split(/\r?\n/)
  .find((l) => l.startsWith('STRAPI_API_TOKEN='));
const tok = envLine.slice('STRAPI_API_TOKEN='.length).trim();

(async () => {
  const res = await fetch('http://localhost:1337/api/vehicles?pagination[pageSize]=100', {
    headers: { Authorization: 'Bearer ' + tok },
  });
  const body = await res.text();
  console.log('status:', res.status);
  console.log('body:', body.slice(0, 300));
})();

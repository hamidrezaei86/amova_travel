// Puts a backup back on the Amova server. By default only fills in what is missing (never overwrites newer data).
//   AMOVA_ADMIN_KEY=… node restore.js backup/amova-2026-12-06.bin backup-private-key.pem [--overwrite]
const fs = require('fs'), { open, counts } = require('./backup.js');
const API = process.env.AMOVA_API || 'https://amova-travel-api.hamid-ebb.workers.dev';
(async () => {
  const d = open(fs.readFileSync(process.argv[2]), fs.readFileSync(process.argv[3])), over = process.argv.includes('--overwrite'); let n = 0;
  console.log('restoring backup from', d.at, counts(d));
  for (let i = 0; i < d.items.length; i += 200) {
    const r = await fetch(API + '/admin/import', { method: 'POST', headers: { 'X-Admin-Key': process.env.AMOVA_ADMIN_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ items: d.items.slice(i, i + 200), onlyMissing: !over }) });
    if (!r.ok) throw new Error(`import failed: ${r.status} ${await r.text()}`); n += (await r.json()).restored;
  }
  console.log('restored', n, 'records');
})().catch(e => { console.error(e.message); process.exit(1); });

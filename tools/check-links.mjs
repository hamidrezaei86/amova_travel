// Opens every address in place-links.json once (twice when it fails) and says which are gone or lead to another site.
// Run: node tools/check-links.mjs   (GitHub runs it on pull requests that change the list: .github/workflows/links.yml)
import fs from 'node:fs';
import { checkLink, linksOf } from '../server/linkcheck.js';
const list = JSON.parse(fs.readFileSync(new URL('../place-links.json', import.meta.url), 'utf8'));
const name = u => Object.values(list.places).find(p => p.w === u || p.t === u)?.n;
const todo = linksOf(list), out = { ok: [], unsure: [], gone: [], moved: [] };
await Promise.all(Array.from({ length: 12 }, async () => { let u; while ((u = todo.shift())) { let c = await checkLink(u); if (c.state !== 'ok') { await new Promise(r => setTimeout(r, 3000)); c = await checkLink(u, fetch, 30000); }
  out[c.state].push(`${name(u)} | ${u} | ${c.why}`); } }));
const say = (kind, title, L) => { console.log(`\n${title}: ${L.length}\n` + L.join('\n')); if (process.env.GITHUB_ACTIONS) for (let i = 0; i < L.length; i += 25) console.log(`::${kind} title=${title} ${i + 1}::` + L.slice(i, i + 25).join('%0A').replace(/\n/g, '%0A')); };
console.log('Working: ' + out.ok.length); if (process.env.GITHUB_ACTIONS) console.log('::notice title=Working::' + out.ok.length);
say('notice', 'Could not tell (blocked or slow)', out.unsure); say('error', 'Gone', out.gone); say('error', 'Leads to another site', out.moved);
if (out.gone.length + out.moved.length) process.exitCode = 1;

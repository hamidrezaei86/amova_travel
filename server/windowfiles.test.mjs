// The Amova window in Claude and ChatGPT runs on the chat app's own address, so a file it reads from amovatravel.com with fetch
// needs Access-Control-Allow-Origin in _headers. This finds every such file in the code: node server/windowfiles.test.mjs
import assert from 'node:assert/strict'; import fs from 'node:fs';
const root = new URL('../', import.meta.url), read = f => fs.readFileSync(new URL(f, root), 'utf8'), src = ['src/app.html', ...fs.readdirSync(new URL('tools/', root)).filter(f => /\.(py|js)$/.test(f)).map(f => 'tools/' + f)].map(read).join('\n');
const files = [...new Set([...src.matchAll(/\bfetchT?\(\s*['"`]\/?((?!https?:)[\w-]+(?:\/|\.json)[^'"`]*)/g)].map(m => m[1]))]; assert.ok(files.includes('airports.json') && files.some(f => f.startsWith('audio-guides/')), 'found: ' + files);
const open = []; let at = ''; for (const l of read('_headers').split('\n')) { if (/^\//.test(l)) at = l.trim(); else if (/^\s+Access-Control-Allow-Origin:\s*\*\s*$/i.test(l)) open.push(at); }
for (const f of files) assert.ok(open.some(p => p.endsWith('*') ? ('/' + f).startsWith(p.slice(0, -1)) : p === '/' + f), f + ' is read by the Amova window but _headers does not let other addresses read it');
// the chat app runs the window on its own address and ignores our <base>: nothing on the page may point at our site with a short address, and a short fetch is sent to our site
const { APP } = await import('./mcp-app.js'); assert.deepEqual(APP.match(/(?:src|href)=\\?["'](?:icons|assets|guides)\/|(?:src|href)=\\?["'](?:about|help|privacy|terms)\.html/g), null);
const asked = [], w = { fetch: u => asked.push(u) }; new Function('window', 'document', APP.match(/<script>(window\.AMOVA_EMBED=1;[\s\S]*?)<\/script>/)[1])(w, { documentElement: { classList: { add() {} } } });
['airports.json', '/audio-guides/rome.json?v=1', 'https://api.amovatravel.com/x', 'blob:abc', '//a.b/c'].forEach(u => w.fetch(u)); assert.deepEqual(asked, ['https://amovatravel.com/airports.json', 'https://amovatravel.com/audio-guides/rome.json?v=1', 'https://api.amovatravel.com/x', 'blob:abc', '//a.b/c']);
console.log('files the chat window reads from the site: ' + files.length + ' checked');

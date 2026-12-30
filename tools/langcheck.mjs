#!/usr/bin/env node
// Names every text that Chinese, Russian or Italian is still missing.
//   python3 build.py && node tools/langcheck.mjs            (add --stub to print the missing lines ready to paste)
// How the words work: a text is translated when its English words have a row in I18N (French, Spanish, Farsi, Arabic, in src/app.html or a tools/*.py
// part) AND a line in "text" in src/lang/zh.json, ru.json and it.json. A text with a number or a name in it has a row in I18P and a line in "patterns",
// keyed by the pattern exactly as written between the slashes. In those lines $1 is the first piece and {1:ночь|ночи|ночей} picks the word for its number.
// It reads the built pages (index.html, staging/index.html), so it sees what every part adds. No browser, no network.
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), LANGS = ['zh', 'ru', 'it'], rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

// the literal that starts at i ("{" or "[" or "("), up to its matching end; strings, templates, comments and regular expressions are stepped over
function lit(s, i) { const st = []; let prev = '';
  for (let p = i; p < s.length; p++) { const c = s[p];
    if (c === '"' || c === "'" || c === '`') { for (p++; s[p] !== c; p++) if (s[p] === '\\') p++; prev = c; continue; }
    if (c === '/' && s[p + 1] === '/') { while (s[p] !== '\n') p++; continue; }
    if (c === '/' && s[p + 1] === '*') { p = s.indexOf('*/', p) + 1; continue; }
    if (c === '/' && /[\[(,=:!&|?{};\s]/.test(prev || '(')) { let cl = false; for (p++; s[p] !== '/' || cl; p++) { if (s[p] === '\\') p++; else if (s[p] === '[') cl = true; else if (s[p] === ']') cl = false; } prev = '/'; continue; }
    if ('{[('.includes(c)) st.push(c); if ('}])'.includes(c)) { st.pop(); if (!st.length) return s.slice(i, p + 1); }
    if (!/\s/.test(c)) prev = c; }
  throw new Error('langcheck: a list does not close near: ' + s.slice(i, i + 60)); }

export function corpus(page) {
  let s = rd(page); s += [...s.matchAll(/src="(?:\.\.\/)?(assets\/[\w.-]+\.js)"/g)].map(m => rd(m[1])).join('\n');
  const text = new Set(), pats = new Set(), get = c => { try { return vm.runInNewContext('(' + c + ')', { FROLES: [], console }); } catch (e) { return null; } };
  const i0 = s.indexOf('const I18N = {'), rows = [get(lit(s, i0 + 13))];
  for (const m of s.matchAll(/Object\.assign\(I18N,\s*(?=\{)/g)) { const o = get(lit(s, m.index + m[0].length)); if (!o) throw new Error('langcheck: cannot read the words near: ' + s.slice(m.index, m.index + 90)); rows.push(o); }
  for (const m of s.matchAll(/of Object\.entries\((?=\{)/g)) { const L = lit(s, m.index + m[0].length); if (/^\)\)[^;]{0,120}I18N\[k\] = v/.test(s.slice(m.index + m[0].length + L.length, m.index + m[0].length + L.length + 160))) rows.push(get(L)); }
  for (const m of s.matchAll(/const add = o => \{ for \(const k in o\) if \(!I18N\[k\]\) I18N\[k\] = o\[k\]; \};/g)) { let p = m.index + m[0].length, r; while ((r = /^\s*add\((?=\{)/.exec(s.slice(p, p + 200)))) { const L = lit(s, p + r[0].length); rows.push(get(L)); p += r[0].length + L.length + 2; } }
  for (const o of rows) for (const k in o) if (Array.isArray(o[k])) text.add(k);
  const pat = L => { const a = get(L); if (a) for (const r of a) if (r && r[0]?.source && Array.isArray(r[1]) && r[1].length === 4) pats.add(r[0].source); return !!a; };
  pat(lit(s, s.indexOf('const I18P = [') + 13));
  for (const m of s.matchAll(/I18P\.(?:push|unshift)\((?=\s*\[\/)/g)) { const L = lit(s, m.index + m[0].length - 1); if (!pat('[' + L.slice(1, -1) + ']')) throw new Error('langcheck: cannot read the patterns near: ' + s.slice(m.index, m.index + 90)); }
  const q = s.indexOf('].forEach(([re, tr]) => (/^\\/\\^Hotel in/'); if (q > 0) { const st = s.lastIndexOf('\n[\n', q); pat(s.slice(st + 1, q + 1)); }
  return { text, pats }; }

export function missing() { const out = {}; const C = ['index.html', 'staging/index.html'].map(corpus), text = new Set(C.flatMap(c => [...c.text])), pats = new Set(C.flatMap(c => [...c.pats]));
  if (text.size < 1000 || pats.size < 150) throw new Error(`langcheck: only ${text.size} texts and ${pats.size} patterns read, so the pages changed shape: update tools/langcheck.mjs`);
  const all = Object.fromEntries(LANGS.map(l => [l, JSON.parse(rd(`src/lang/${l}.json`))]));   // a line one of the three has (some texts are still English in the older languages), the other two need too
  for (const l of LANGS) { for (const k in all[l].text) text.add(k); for (const k in all[l].patterns) pats.add(k); }
  for (const l of LANGS) { const X = all[l], bad = [];
    for (const k in X.patterns) { let n = 0; try { n = new RegExp(k + '|').exec('').length - 1; } catch (e) { bad.push('not a pattern: ' + k); } for (const m of X.patterns[k].matchAll(/\$(\d)|\{(\d):/g)) if (+(m[1] || m[2]) > n) bad.push(`"${X.patterns[k]}" uses piece ${m[1] || m[2]}, the pattern has ${n}`); }
    for (const k in { ...X.text }) if (!String(X.text[k]).trim()) bad.push('empty: ' + k);
    out[l] = { text: [...text].filter(k => !(k in X.text)), patterns: [...pats].filter(k => !(k in X.patterns)), bad }; }
  return { out, n: text.size, p: pats.size }; }

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { out, n, p } = missing(), stub = process.argv.includes('--stub'); let k = 0;
  for (const l of LANGS) { const m = out[l]; k += m.text.length + m.patterns.length + m.bad.length; console.log(`${l}: ${m.text.length} texts and ${m.patterns.length} patterns missing${m.bad.length ? `, ${m.bad.length} faulty` : ''}`);
    m.bad.forEach(x => console.log('  FAULTY  ' + x)); for (const [w, a] of [['text', m.text], ['patterns', m.patterns]]) a.forEach(x => console.log(stub ? `  ${JSON.stringify(x)}: "",` : `  ${w}  ${x}`)); }
  console.log(k ? `\nAdd them to src/lang/<code>.json, run python3 build.py, then this again. The rules are at the top of tools/langcheck.mjs.` : `All ${n} texts and ${p} patterns are there in Chinese, Russian and Italian.`); process.exit(k ? 1 : 0); }

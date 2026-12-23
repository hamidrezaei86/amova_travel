// temporary: lists English text left untranslated in French mode (not for merge)
const { test } = require('@playwright/test'); const { offline, openWho } = require('./helpers');
test('harvest untranslated', async ({ page }) => {
  test.setTimeout(120000); await offline(page);
  await openWho(page, '&lang=fr'); await page.waitForTimeout(2500);
  const grab = () => page.evaluate(() => { const out = new Set(), SK = 'script,style,.maplibregl-ctrl-attrib,input,textarea,select#langSel,[data-notr]';
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
    while ((n = w.nextNode())) { const p = n.parentElement; if (!p || p.closest(SK)) continue; const v = n.nodeValue.trim(); if (/[A-Za-z]{3,}/.test(v) && t(v) === v) out.add(v); }
    document.querySelectorAll('[placeholder],[aria-label],[title]').forEach(el => { if (el.closest('.maplibregl-map')) return; for (const a of ['placeholder','aria-label','title']) { const v = (el.getAttribute(a)||'').trim(); if (/[A-Za-z]{3,}/.test(v) && t(v) === v) out.add(v); } });
    return [...out]; });
  const all = new Set(); const add = async () => (await grab()).forEach(x => all.add(x));
  await add();
  for (const s of ['where']) { await page.evaluate(s => go(s), s); await page.waitForTimeout(1200); await add(); }
  await page.evaluate(() => document.querySelector('#sample').click()); await page.waitForTimeout(3000);
  for (const s of ['who','where','explore','stay','plan','go']) { await page.evaluate(s => go(s), s); await page.waitForTimeout(1500); await add(); }
  await page.evaluate(() => document.querySelector('#gear').click()); await page.waitForTimeout(1000); await add();
  for (const id of await page.$$eval('.stabs .stb', b => b.map(x => x.id))) { await page.evaluate(id => document.getElementById(id).click(), id); await page.waitForTimeout(700); await add(); }
  console.log('HARVEST_START\n' + JSON.stringify([...all].sort()) + '\nHARVEST_END');
});

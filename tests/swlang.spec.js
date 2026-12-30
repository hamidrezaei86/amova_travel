// The service worker must not keep handing out an older word list after a release (Dec 30: Russian labels stayed English for people who had opened the site before).
const { test, expect } = require('@playwright/test');
test.use({ serviceWorkers: 'allow' });

test('a new version of a language file replaces the saved one, and the saved one still works offline', async ({ page, context }) => {
  await page.goto('manifest.json');   // a plain page on the site, so only the service worker is under test
  const get = v => page.evaluate(v => fetch('/assets/lang/ru.js?v=' + v).then(r => r.text()), v);
  await page.evaluate(async () => { await navigator.serviceWorker.register('/sw.js'); await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise(r => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
    const name = (await caches.keys()).find(k => k.startsWith('amova-shell')); await (await caches.open(name)).put('/assets/lang/ru.js?v=old', new Response('old words')); });
  expect(await get('old')).toBe('old words');
  const fresh = await get('new'); expect(fresh).toContain('window.AMOVA_LX');
  expect(await page.evaluate(async () => { const all = []; for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) if (r.url.includes('/assets/lang/')) all.push(r.url.split('?')[1]); return all; })).toEqual(['v=new']);
  await context.setOffline(true); expect(await get('later')).toBe(fresh);
});

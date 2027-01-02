// A chat app that opens a second Amova window in one chat. Claude moves the new one into its side panel and the old one back into
// the chat, so the new one takes the trip over; ChatGPT leaves the large one where it is, so that one keeps it. Never two live windows,
// and never a retired one in the large place.
const { test, expect } = require('@playwright/test'); const path = require('path'), fs = require('fs'), os = require('os'); const { offline } = require('./helpers');
test.skip(!!process.env.AMOVA_PAGE, 'one window for the live and the staging page');
const window_ = async () => { const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'amova-')), 'app.mjs'); fs.copyFileSync(path.join(__dirname, '../server/mcp-app.js'), f); return import(f); };
const TRIP = { v: 2, step: 'plan', cities: [{ id: 'c1', name: 'Prague', sub: 'Czechia', lat: 50.0874, lng: 14.4213, nights: 3 }], cur: 'c1', legs: {}, hubs: {}, dayCfg: {}, picks: {}, settings: { startDate: '2099-05-10' }, places: [{ id: 'p1', city: 'c1', name: 'Prague Castle', lat: 50.0909, lng: 14.4005, type: 'stop', duration: 60, priority: 'must', open: '', close: '', fixed: '', pin: '', emoji: '📍', img: '', wid: null, cat: '', auto: false }] };
const HOST = gpt => `<body style="margin:0"><script>const V=[],GPT=${gpt};const X=GPT?{'openai/occludingRects':[]}:{},tell=(v,c)=>v.f.contentWindow.postMessage({jsonrpc:'2.0',method:'ui/notifications/host-context-changed',params:c},'*');
function large(v){if(GPT&&V.some(o=>o!==v&&o.mode==='fullscreen'))return;V.forEach(o=>{if(o!==v&&o.mode==='fullscreen'){o.mode='inline';tell(o,{displayMode:'inline'});}});v.mode='fullscreen';v.f.style.height='700px';tell(v,{displayMode:'fullscreen'});}
function add(result){const f=document.createElement('iframe');f.src='/chat-window';f.style.cssText='display:block;border:0;width:100%;height:600px';V.push({f,result,mode:'inline'});document.body.append(f);}
addEventListener('message',e=>{const v=V.find(x=>x.f.contentWindow===e.source),m=e.data;if(!v||!m||m.jsonrpc!=='2.0')return;
if(m.method==='ui/initialize')v.f.contentWindow.postMessage({jsonrpc:'2.0',id:m.id,result:{hostContext:{displayMode:'inline',availableDisplayModes:['inline','fullscreen'],...X}}},'*');
else if(m.method==='ui/notifications/initialized'){v.f.contentWindow.postMessage({jsonrpc:'2.0',method:'ui/notifications/tool-result',params:v.result},'*');setTimeout(large,300,v);}
else if(m.method==='ui/notifications/size-changed'){if(v.mode==='inline')v.f.style.height=m.params.height+'px';}
else if(m.id!=null&&m.method)v.f.contentWindow.postMessage({jsonrpc:'2.0',id:m.id,result:{}},'*');})</script>`;
for (const [app, gpt, live] of [['Claude', false, 1], ['ChatGPT', true, 0]]) test(`a second window in ${app}: one live window, in the large place`, async ({ page }) => {
  test.setTimeout(90000); const errors = await offline(page), { APP } = await window_(), ref = 'wTESTTESTTESTTESTTEST34', t0 = Date.now(); let latest = 0;
  await page.routeWebSocket(/api\.amovatravel\.com\/window\//, ws => ws.onMessage(m => { m = JSON.parse(m); if (m.t === 'join') { latest = Math.max(latest, Math.floor(m.at)); ws.send(JSON.stringify({ t: 'hello', latest, at: t0 - 9000, rev: 3, updated: 5, trip: TRIP })); } }));
  await page.route('http://localhost:8080/chat-window', r => r.fulfill({ contentType: 'text/html', body: APP, headers: { 'Content-Security-Policy': "base-uri 'self'" } })); await page.route('http://localhost:8080/chat', r => r.fulfill({ contentType: 'text/html', body: HOST(gpt) }));
  await page.goto('http://localhost:8080/chat'); const frame = async i => (await page.locator('iframe').nth(i).elementHandle()).contentFrame(), call = (tool, at, args, x = {}) => ({ structuredContent: { amova_window: ref, amova_call: { at, seq: 0, tool, args }, ...x } });
  await page.evaluate(r => add(r), call('open_amova', t0 - 9000, { window: ref }, { amova_restore: true })); const a = await frame(0); await a.waitForFunction(() => typeof cities === 'function' && cities().length === 1 && S.plans, null, { timeout: 30000 }); await expect.poll(() => page.evaluate(() => V[0].mode)).toBe('fullscreen');
  await page.evaluate(r => add(r), call('find_hotels', Date.now(), { city: 'Prague' }, { amova_screen: 'stay' })); const b = await frame(1), W = [a, b], gone = f => f.evaluate(() => document.getElementById('embedNote')?.textContent || '');
  await expect.poll(async () => [!!await gone(a), !!await gone(b)], { timeout: 30000 }).toEqual([live !== 0, live !== 1]);
  await expect.poll(() => page.evaluate(() => V.map(v => v.mode + (v.mode === 'inline' ? v.f.style.height : '')))).toEqual(live ? ['inline52px', 'fullscreen'] : ['fullscreen', 'inline52px']);
  await expect.poll(() => W[live].evaluate(() => S.step + cities().map(c => c.name + c.nights).join()), { timeout: 20000 }).toBe('stayPrague3'); expect(errors.filter(e => !/base URI/.test(e))).toEqual([]);
});

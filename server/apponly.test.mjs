import assert from 'node:assert';
import { appOnly, stampCall } from './mcp.js';
const r = appOnly('find_hotels', { content: [{ type: 'text', text: 'long list' }], structuredContent: { city: 'Rome', hotels: [{ a: 1 }], open_in_amova: 'https://amovatravel.com/?trip=x', amova_screen: 'stay' } });
assert.ok(r.content[0].text.startsWith('Shown in the Amova app on the Stay screen') && r.content[0].text.includes('open in Amova above'), 'text');
assert.ok(!('hotels' in r.structuredContent) && r.structuredContent.open_in_amova && r.structuredContent.amova_screen === 'stay', 'sc');
assert.ok(r._meta.amova_result.hotels.length === 1, 'meta');
const p = appOnly('plan_trip', { content: [{ type: 'text', text: 'x' }], structuredContent: { open_in_amova: 'l' } });
assert.ok(p.structuredContent.amova_screen === 'plan', 'plan');
const g = appOnly('get_my_trip', { content: [{ type: 'text', text: 'x' }] }); assert.ok(g.content[0].text === 'x', 'untouched');
const e = appOnly('find_tours', { content: [{ type: 'text', text: 'err' }], isError: true }); assert.ok(e.content[0].text === 'err', 'err');
// a follow-up reaches the window already open: each call carries when it was made and what was asked, through appOnly too
const s1 = stampCall('plan_trip', { content: [], structuredContent: { open_in_amova: 'l' } }, { destinations: [{ city: 'Prague' }], pace: 'balanced', total_budget: 10000, show: 'flights', secret: 'x' });
const s2 = stampCall('plan_trip', { content: [], structuredContent: { open_in_amova: 'l' } }, { destinations: [{ city: 'Prague' }] });
assert.ok(s1.structuredContent.amova_call.args.total_budget === 10000 && s1.structuredContent.amova_call.args.show === 'flights' && !('secret' in s1.structuredContent.amova_call.args), 'stamp args');
assert.ok(s2.structuredContent.amova_call.seq > s1.structuredContent.amova_call.seq && s2.structuredContent.amova_call.at >= s1.structuredContent.amova_call.at, 'stamp order');
assert.ok(appOnly('plan_trip', s1, {}).structuredContent.amova_call.tool === 'plan_trip', 'stamp kept for ChatGPT');
assert.ok(!stampCall('get_my_trip', { content: [], structuredContent: { trip: null } }).structuredContent.amova_call, 'no stamp on data tools');
console.log('appOnly ok');

// A hotel's description and guest review summary (LiteAPI content): off without the key, matched to the right hotel, real reviews only.
import assert from 'node:assert/strict';
import { hotelInfo, pickHotel, sameHotel } from './partners.js';

assert.deepEqual(await hotelInfo({}, { lat: 40.85, lng: 14.25, name: 'X' }), { enabled: false });
const L = [{ id: 'a', name: 'Hotel Nettuno', latitude: 40.8420, longitude: 14.2520 }, { id: 'b', name: 'Grand Hotel Vesuvio', latitude: 40.8300, longitude: 14.2480 }, { id: 'c', name: 'Other', latitude: 40.84201, longitude: 14.25201 }];
assert.equal(pickHotel(L, { lat: 40.8301, lng: 14.2481, name: 'Grand Hotel Vesuvio' }).id, 'b');
assert.equal(pickHotel(L, { lat: 40.8421, lng: 14.2521, name: 'Albergo Nettuno' }).id, 'a');   // same name without "hotel"/"albergo"
assert.equal(pickHotel(L, { lat: 41.9, lng: 12.5, name: 'Hotel Nettuno' }), null);   // same name in another city is not it
assert.equal(pickHotel(L, { lat: 40.84201, lng: 14.25201, name: 'Unknown Inn' }), null);   // no name match: never the hotel next door
assert.equal(sameHotel('World Music Hostel', 'Porto River Infante'), false);
assert.equal(sameHotel('Taipas Apartments', 'Historical Center - Taipas Apartments'), true);
assert.equal(sameHotel('Grand Hotel Vesuvio', 'Hotel Vesuvio'), true);
assert.equal(sameHotel('Hotel Roma', 'Roma Termini Luxury Palace'), false);

const calls = [];
globalThis.fetch = async u => { u = String(u); calls.push(u);
  if (u.includes('/data/hotels?')) return new Response(JSON.stringify({ data: L }));
  if (u.includes('/data/hotel?')) return new Response(JSON.stringify({ data: { name: 'Hotel Nettuno', hotelDescription: '<p><strong>Location.</strong> Steps from the port &amp; old town.</p><p>Rooms have balconies.</p>', rating: 8.4, reviewCount: 1203 } }));
  if (u.includes('/data/reviews?')) return new Response(JSON.stringify({ data: [{ name: 'Anna', country: 'it', averageScore: 9, date: '2026-10-02 10:00', pros: 'Lovely staff and a great breakfast on the terrace.', source: 'Nuitee' }, { name: 'B', pros: 'ok' }],
    sentimentAnalysis: { pros: ['Friendly staff', 'Central location'], cons: ['Small rooms'], categories: [{ name: 'Cleanliness', rating: 8.66, description: 'x' }, { name: 'Bad', rating: 0 }] } }));
  return new Response('{}', { status: 404 }); };
const r = await hotelInfo({ LITEAPI_KEY: 'k' }, { lat: 40.8421, lng: 14.2521, name: 'Hotel Nettuno' });
assert.equal(r.found, true);
assert.equal(r.about, 'Steps from the port & old town. Rooms have balconies.');   // the bold heading at the start of a paragraph is left out
assert.equal(r.rating, 8.4); assert.equal(r.reviewCount, 1203);
assert.deepEqual(r.summary, { pros: ['Friendly staff', 'Central location'], cons: ['Small rooms'], categories: [{ name: 'Cleanliness', rating: 8.7 }] });
assert.equal(r.reviews.length, 1); assert.equal(r.reviews[0].who, 'Anna'); assert.equal(r.reviews[0].country, 'IT'); assert.equal(r.reviews[0].source, 'Nuitée');
assert.ok(calls.every(u => !u.includes('rates')));   // never a price search
const none = await hotelInfo({ LITEAPI_KEY: 'k' }, { lat: 10, lng: 10, name: 'Nowhere' });
assert.deepEqual(none, { enabled: true, found: false });
console.log('hotel info: ok');

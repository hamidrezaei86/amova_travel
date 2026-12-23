// Hotel photos from LiteAPI's hotel list: only https photos, no prices, off without the key.
import assert from 'node:assert/strict';
import { searchHotelPhotos, searchHotelRates, hotelPic } from './partners.js';

assert.deepEqual(await searchHotelPhotos({}, { lat: 40.85, lng: 14.25 }), { enabled: false, hotels: [] });
assert.equal(hotelPic({ main_photo: 'https://static.example/a.jpg' }), 'https://static.example/a.jpg');
assert.equal(hotelPic({ thumbnail: 'https://static.example/t.jpg' }), 'https://static.example/t.jpg');
assert.equal(hotelPic({ main_photo: 'http://insecure/a.jpg' }), '');
assert.equal(hotelPic({ main_photo: 'javascript:alert(1)' }), '');

const calls = [];
globalThis.fetch = async (u, o) => { calls.push(String(u));
  if (String(u).includes('/data/hotels')) return new Response(JSON.stringify({ data: [
    { id: 'lp1', name: 'Hotel Nettuno', latitude: 40.842, longitude: 14.252, stars: 3, main_photo: 'https://static.cupid.travel/hotels/1.jpg' },
    { id: 'lp2', name: 'No Photo Inn', latitude: 40.843, longitude: 14.253, stars: 2 },
    { id: 'lp3', name: 'Plain Http', latitude: 40.844, longitude: 14.254, main_photo: 'http://x/y.jpg' } ] }));
  return new Response(JSON.stringify({ data: [{ hotelId: 'lp1', roomTypes: [{ offerRetailRate: { amount: 400, currency: 'EUR' }, rates: [{ name: 'Double' }] }] }] })); };
const env = { LITEAPI_KEY: 'k' };
const p = await searchHotelPhotos(env, { lat: 40.8421, lng: 14.2523 });
assert.equal(p.enabled, true);
assert.deepEqual(p.hotels, [{ name: 'Hotel Nettuno', lat: 40.842, lng: 14.252, stars: 3, img: 'https://static.cupid.travel/hotels/1.jpg' }]);
assert.equal(calls.length, 1); assert.ok(calls[0].includes('/data/hotels') && !calls[0].includes('rates'));   // never a price search

const r = await searchHotelRates(env, { lat: 40.84, lng: 14.25, checkin: '2027-01-10', checkout: '2027-01-14' });
assert.equal(r.hotels[0].img, 'https://static.cupid.travel/hotels/1.jpg');
assert.equal(r.hotels[1].img, undefined);
console.log('hotel photos: ok');

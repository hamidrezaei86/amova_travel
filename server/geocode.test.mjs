// Place search falls back to Nominatim when Photon is down: node server/geocode.test.mjs
import assert from 'node:assert/strict';
import { geocode } from './mcp.js';
let photonDown = false, calls = [];
globalThis.fetch = async (u) => { u = String(u); calls.push(u.split('/')[2]);
  if (u.includes('photon.komoot.io')) return photonDown ? new Response('down', { status: 503 }) : new Response(JSON.stringify({ features: [{ geometry: { coordinates: [12.49, 41.89] }, properties: { name: 'Rome', state: 'Lazio', country: 'Italy' } }] }));
  if (u.includes('nominatim')) return new Response(JSON.stringify([{ name: 'Rome', lat: '41.89', lon: '12.48', boundingbox: ['41.6', '42.1', '12.2', '12.8'], address: { state: 'Lazio', country: 'Italy' } }]));
  return new Response('{}', { status: 404 }); };
let r = await geocode('Rome'); assert.equal(r.name, 'Rome'); assert.equal(r.country, 'Italy'); assert.deepEqual(calls, ['photon.komoot.io']);
photonDown = true; calls = []; r = await geocode('Rome'); assert.equal(r.lat, 41.89); assert.deepEqual(r.extent, [12.2, 42.1, 12.8, 41.6]); assert.deepEqual(calls, ['photon.komoot.io', 'nominatim.openstreetmap.org']);
console.log('geocode fallback: ok');

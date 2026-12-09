// Review 7 Dec (AT-01/02): places that no longer exist, venues and events never become sights; each big city's must-sees are known.
import assert from 'node:assert/strict';
import { GONE_TITLE, VENUE, coreOf, GONE_SPARQL, goneIds } from './sightfilters.js';

for (const t of ['Tuileries Palace', 'Bastille', 'Lutetia', 'Tour de Nesle affair', 'Grand Guignol', 'Boulevard du Temple', 'Palais de la Cité']) assert.ok(GONE_TITLE.test(t), t);
for (const t of ['Louvre', 'Eiffel Tower', 'Sainte-Chapelle', 'Tuileries Garden', 'Place de la Bastille']) assert.ok(!GONE_TITLE.test(t), t);
for (const d of ['multi-purpose indoor arena in Paris', 'concert hall in Paris', 'restaurant in Paris', 'football stadium in Rome']) assert.ok(VENUE.test(d), d);
for (const d of ['art museum in Paris', 'Gothic cathedral', 'royal chapel']) assert.ok(!VENUE.test(d), d);
const paris = coreOf('Paris'); for (const t of ['Sacré-Cœur, Paris', 'Montmartre', 'Jardin du Luxembourg', 'Louvre', 'Eiffel Tower', "Musée d'Orsay", 'Sainte-Chapelle', 'Notre-Dame de Paris']) assert.ok(paris.includes(t), t);
const rome = coreOf('Rome'); for (const t of ['Vatican Museums', 'Piazza Navona', 'Pantheon, Rome', 'Trevi Fountain', 'Colosseum', 'Roman Forum', 'Galleria Borghese']) assert.ok(rome.includes(t), t);
// Wikidata IDs of the places the review found (Tuileries Palace, Bastille, Lutetia, Tour de Nesle affair, Grand Guignol) are what the query checks
const q = GONE_SPARQL(['Q234364', 'Q1865480']); assert.ok(q.includes('wd:Q234364') && q.includes('wdt:P576') && q.includes('wd:Q19860854'));
// with a stubbed Wikidata answer, the filter returns exactly the IDs Wikidata flags
const fake = async () => ({ json: async () => ({ results: { bindings: ['Q234364', 'Q1865480', 'Q270273', 'Q2825957', 'Q751317'].map(id => ({ item: { value: 'http://www.wikidata.org/entity/' + id } })) } }) });
const g = await goneIds(['Q234364', 'Q1865480', 'Q270273', 'Q2825957', 'Q751317', 'Q19675'], fake);
assert.deepEqual([...g].sort(), ['Q1865480', 'Q234364', 'Q270273', 'Q2825957', 'Q751317']);
assert.equal((await goneIds(['Q1'], async () => { throw new Error('offline'); })).size, 0);   // Wikidata down: nothing is dropped
// the app carries a copy of these rules: it must stay identical to this file
import { readFileSync } from 'node:fs';
const srv = readFileSync(new URL('./sightfilters.js', import.meta.url), 'utf8'), app = readFileSync(new URL('../src/app.html', import.meta.url), 'utf8');
const block = srv.slice(srv.indexOf('// Review 7 Dec (AT-01/02)')).replace(/export const/g, 'const').replace(/export async function/g, 'async function').trim();
assert.ok(app.includes(block), 'src/app.html has an outdated copy of server/sightfilters.js (from "Review 7 Dec") — copy it over');
console.log('sight filters: all checks passed');

// node server/guidecheck.test.mjs
import assert from 'node:assert/strict';
import { guideOk, endAtSentence, sameTitle } from './guidecheck.js';

const whole = 'Stand at the river and look up. '.repeat(20).trim();
assert.equal(guideOk(whole, 'en', false), true, 'a whole guide passes');
assert.equal(guideOk(whole + ' And then the bridge was', 'en', false), false, 'a guide cut mid-sentence fails');
assert.equal(guideOk('Too short.', 'en', false), false, 'a stub fails');
assert.equal(guideOk("I'm sorry, but the notes don't describe this place. " + whole, 'en', false), false, 'an apology fails');
assert.equal(guideOk('Error: rate limit reached. ' + whole, 'en', false), false, 'an error message fails');
assert.equal(guideOk('NOMATCH', 'en', false), false, 'the not-this-place answer fails');
assert.equal(guideOk('这座教堂建于十二世纪，抬头就能看到彩色玻璃窗。'.repeat(12), 'zh', false), true, 'a Chinese guide is shorter in letters and ends with 。');
assert.equal(guideOk('这座教堂建于十二世纪，抬头就能看到彩色玻璃窗。'.repeat(12) + '然后', 'zh', false), false, 'a Chinese guide cut short is caught');
assert.equal(endAtSentence('你好。然后我们'), '你好。');
assert.equal(guideOk('این مکان زیباست. '.repeat(40).trim(), 'fa', false), true, 'a Farsi guide ending with a full stop passes');
assert.equal(guideOk('آیا می‌توانی برج را پیدا کنی؟ '.repeat(20).trim(), 'fa', true), true, 'a Farsi question mark ends a sentence');

assert.equal(endAtSentence(whole + ' And then the bridge was'), whole, 'cut back to the last whole sentence');
assert.equal(endAtSentence('no sentence end at all'), '', 'nothing whole: empty');
assert.equal(endAtSentence('He said "go." Then'), 'He said "go."', 'keeps a closing quote');

assert.equal(sameTitle('Cotroceni Palace', 'Casa da Música'), false, 'another place');
assert.equal(sameTitle('Dom Luís I Bridge', 'Dom Luis I Bridge'), true, 'accents');
assert.equal(sameTitle('Clérigos Church', 'Torre dos Clérigos'), true, 'shared distinctive word');
assert.equal(sameTitle('Ribeira (Porto)', 'Ribeira'), true, 'brackets ignored');
assert.equal(sameTitle('Livraria Lello', 'Lello Bookshop'), true, 'one shared word is enough');
assert.equal(sameTitle('Porto Cathedral', 'برج کلریگوش'), true, 'other scripts pass');
assert.equal(sameTitle('Old Cathedral', 'Cathedral'), true, 'only generic words: pass');
assert.equal(sameTitle('Belém Tower', 'Jerónimos Monastery'), false, 'two Lisbon places');
assert.equal(guideOk('The notes I have describe Cotroceni in Bucharest, not Casa da Música, so I can\'t write an accurate guide. ' + whole, 'en', true), false, 'the writer explaining its notes fails');
console.log('guidecheck ok');

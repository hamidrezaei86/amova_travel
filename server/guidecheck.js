// Audio guide checks (used by /guide): a kept guide must be whole, written for the place it is filed under, and never an error or refusal.
const GUIDE_END = /[.!?…"'»”’)؟۔。！？」]\s*$/;
const GUIDE_BAD = /^(?:i['’]?m sorry|i am sorry|sorry|i can(?:no|['’])t|i cannot|i do(?: not|n['’]t) have|unfortunately|as an ai|error\b|the notes (?:do not|don['’]t))|NOMATCH|\b(?:rate limit|overloaded_error|internal server error)\b/i;

const GUIDE_NOTE = /\bcan(?:no|['’])t write\b|\bcannot write\b|\bthe notes (?:i have |you sent |provided )?(?:describe|are about|cover)\b|\bnot enough information\b/i;   // the writer talking about its notes, not a guide

// Cut a guide that ran out of room back to its last whole sentence ('' if there is none).
export function endAtSentence(t) {
  const s = String(t || '').trim(); if (GUIDE_END.test(s)) return s;
  const m = s.match(/^[\s\S]*[.!?…؟۔。！？]["'»”’)」]?/); return m ? m[0].trim() : '';
}

// Long enough, ends on a whole sentence, and isn't an apology, an error message or the "not this place" answer.
export function guideOk(t, lang, kids) {
  const s = String(t || '').trim();
  return s.length >= (lang === 'zh' ? (kids ? 120 : 200) : kids ? 250 : 400) && GUIDE_END.test(s) && !GUIDE_BAD.test(s.slice(0, 160)) && !GUIDE_NOTE.test(s.slice(0, 300)) && !/NOMATCH/.test(s);
}

const GENERIC = new Set(['church', 'palace', 'museum', 'bridge', 'tower', 'castle', 'square', 'garden', 'gardens', 'park', 'cathedral', 'basilica', 'house', 'street', 'national', 'saint', 'santa', 'with', 'from', 'city']);
const titleWords = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\([^)]*\)/g, ' ')
  .split(/[^a-z0-9]+/).filter(w => w.length >= 4 && !GENERIC.has(w));

// Is a Wikipedia page title about the place this name names? Names with nothing to compare (other scripts, only generic words) pass.
export function sameTitle(a, b) {
  const A = titleWords(a), B = titleWords(b); if (!A.length || !B.length) return true;
  return A.some(x => B.some(y => x === y || (x.length >= 5 && y.length >= 5 && (x.startsWith(y.slice(0, 5)) || y.startsWith(x.slice(0, 5))))));
}

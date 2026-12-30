"""Review card after the first plan (staging only until the owner says live).

Owner, Dec 29 2026: picked "After the plan" from four review ideas. The words-only card of tools/fbcard.py gets five stars,
a microphone and a permission switch. Everything goes to /feedback and stays private: nothing is shown on the site by this change.

When it asks: once per person, after a trip is saved AND its days are planned, with every other sheet closed. Never in a shared
plan, in the chat apps, or over another card. It keeps fbcard's own mark (amova.fbask), so someone who has already answered or
closed the older card isn't asked again.
Rules it follows: no reward for a review, everyone is asked the same way, the stars start empty, and the permission switch
starts off. The exact words, the permission's wording and the time are stored together (Competition Act s. 74.02 asks for
written approval before a testimonial is published).

After sending: a thank-you screen of its own with a softly beating heart (owner, Dec 29: "a very charming nice message and screen ... how important
their review is and thank you. The love icon is very good too"). Same words for every number of stars; still for reduced motion.

To go live: use reviewcard.convert in place of fbcard.convert on build.py's live line, and turn the test's stagingOnly off."""

CSS = r"""
#rvCard{position:fixed;z-index:36;inset-inline-end:24px;bottom:24px;box-sizing:border-box;width:min(380px,calc(100vw - 24px));max-height:calc(100dvh - 48px);overflow:auto;padding:20px 18px 18px;border:0;border-radius:26px;background:#FBF6ED;color:#0F4C52;box-shadow:0 18px 48px rgba(10,30,32,.24);font-family:inherit;transform:translateY(24px);opacity:0;transition:transform .4s cubic-bezier(.2,.8,.2,1),opacity .3s ease}
#rvCard.on{transform:none;opacity:1}
#rvCard h2{margin:0;padding-inline-end:34px;font-size:20px;line-height:1.25;font-weight:800;letter-spacing:-.01em;color:inherit}
#rvCard .rvp{margin:3px 0 0;font-size:14px;line-height:1.45;color:#4d6f72}
#rvCard .rvx{position:absolute;inset-inline-end:10px;top:10px;width:40px;height:40px;border:0;border-radius:50%;background:none;color:inherit;font-size:22px;line-height:1;opacity:.6;cursor:pointer;transition:opacity .2s,background-color .2s}
#rvCard .rvx:hover{opacity:1;background:rgba(15,76,82,.08)}
#rvCard .rvs{display:flex;gap:2px;margin:12px -5px 12px;padding:0;border:0;min-width:0}
#rvCard .rvs label{position:relative;display:grid;place-items:center;width:46px;height:46px;border-radius:50%;cursor:pointer}
#rvCard .rvs input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer}
#rvCard .rvs svg{width:36px;height:36px;fill:#8A918E;pointer-events:none;transition:fill .15s,transform .2s ease}
#rvCard .rvs label.f svg{fill:#E2563C}
#rvCard .rvs label:hover svg{transform:scale(1.1)}
#rvCard .rvs label:has(input:focus-visible){box-shadow:inset 0 0 0 3px #0F4C52}
#rvCard .rvb{position:relative}
#rvCard textarea{display:block;width:100%;box-sizing:border-box;min-height:74px;resize:none;border:0;outline:none;border-radius:16px;padding:12px 14px;font:inherit;font-size:16px;line-height:1.4;background:rgba(27,156,148,.10);color:inherit}
#rvCard .rvb.mic textarea{padding-inline-end:56px}
#rvCard textarea::placeholder{color:#4d6f72;opacity:1;font-size:14.5px}
#rvCard textarea:focus{background:rgba(27,156,148,.17)}
#rvCard .rvm{position:absolute;inset-inline-end:9px;bottom:9px;width:40px;height:40px;display:grid;place-items:center;border:0;border-radius:50%;background:#fff;color:#0F4C52;cursor:pointer;transition:transform .2s ease}
#rvCard .rvm:hover{transform:scale(1.06)}
#rvCard .rvm.on{background:#EE6A50;color:#fff}
#rvCard .rvm[hidden]{display:none}
#rvCard .rvo{display:flex;align-items:center;gap:14px;width:100%;margin:8px 0 0;padding:8px 2px;border:0;background:none;color:inherit;font:inherit;font-size:14px;line-height:1.4;font-weight:600;text-align:start;cursor:pointer}
#rvCard .rvo span{flex:1;min-width:0}
#rvCard .rvo i{flex:none;position:relative;width:42px;height:25px;border-radius:99px;background:#868C8A;transition:background-color .2s}
#rvCard .rvo i::after{content:'';position:absolute;inset-inline-start:3px;top:3px;width:19px;height:19px;border-radius:50%;background:#fff;transition:inset-inline-start .2s ease}
#rvCard .rvo[aria-checked="true"] i{background:#0F7F78}
#rvCard .rvo[aria-checked="true"] i::after{inset-inline-start:20px}
#rvCard .rvsend{display:block;width:100%;margin:10px 0 0;padding:14px;border:0;border-radius:99px;background:#C2503A;color:#fff;font:inherit;font-size:16px;font-weight:800;cursor:pointer;transition:transform .2s ease}
#rvCard .rvsend:hover{transform:scale(1.02)}
#rvCard .rvsend:disabled{opacity:.6;cursor:default;transform:none}
#rvCard :is(.rvx,.rvm,.rvsend):focus-visible{outline:0!important;box-shadow:0 0 0 3px #FBF6ED,0 0 0 6px #0F4C52}
#rvCard .rvo:focus-visible{outline:0!important}
#rvCard .rvo:focus-visible i{box-shadow:0 0 0 3px #FBF6ED,0 0 0 6px #0F4C52}
#rvCard .rvlive{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
html[data-theme="dark"] body:not(.nodark) #rvCard{background:#102226;color:#EAF4F2;box-shadow:0 18px 48px rgba(0,0,0,.5)}
html[data-theme="dark"] body:not(.nodark) #rvCard .rvp{color:#A9C6C3}
html[data-theme="dark"] body:not(.nodark) #rvCard textarea::placeholder{color:#A9C6C3!important}
html[data-theme="dark"] body:not(.nodark) #rvCard textarea{background:rgba(92,198,189,.14)}
html[data-theme="dark"] body:not(.nodark) #rvCard .rvs label:not(.f) svg{fill:#66787A}
html[data-theme="dark"] body:not(.nodark) #rvCard .rvs label.f svg{fill:#F0765D}
html[data-theme="dark"] body:not(.nodark) #rvCard .rvs label:has(input:focus-visible){box-shadow:inset 0 0 0 3px #EAF4F2}
html[data-theme="dark"] body:not(.nodark) #rvCard :is(.rvx,.rvm,.rvsend):focus-visible,html[data-theme="dark"] body:not(.nodark) #rvCard .rvo:focus-visible i{box-shadow:0 0 0 3px #102226,0 0 0 6px #EAF4F2}
html[data-theme="dark"] body:not(.nodark) #rvCard .rvm:not(.on){background:#24474A;color:#EAF4F2}
html[data-theme="dark"] body:not(.nodark) #rvCard .rvx:hover{background:rgba(255,255,255,.08)}
html[data-theme="dark"] body:not(.nodark) #rvCard .rvo[aria-checked="false"] i{background:#6C7B7D}
html[data-theme="dark"] body:not(.nodark) #rvCard .rvo[aria-checked="true"] i{background:#2BB3A9}
@media (max-width:820px){#rvCard{inset-inline:12px;width:auto;bottom:calc(env(safe-area-inset-bottom) + 12px)}}
/* the thank-you moment after a review: the feedback note's heart (round26), larger and with a screen of its own */
#rvThanks{position:fixed;inset:0;z-index:60;box-sizing:border-box;display:grid;place-items:center;padding:24px;overflow:auto;background:radial-gradient(120% 80% at 50% 30%,#FFF6E8 0%,#FBEAD6 45%,#CFE8E3 100%);color:#0F4C52;text-align:center;font-family:inherit;opacity:0;transition:opacity .35s ease}
#rvThanks.on{opacity:1}
#rvThanks .ty{width:min(420px,100%);transform:translateY(16px);transition:transform .6s cubic-bezier(.2,.8,.2,1)}
#rvThanks.on .ty{transform:none}
#rvThanks .tyh{position:relative;width:116px;height:116px;margin:0 auto 30px}
#rvThanks .tyh b{position:absolute;inset:0;border-radius:50%;display:grid;place-items:center;background:linear-gradient(135deg,#ffd9a8,#EE6A50);color:#fff;box-shadow:0 20px 44px -14px rgba(238,106,80,.65)}
#rvThanks .tyh b svg{width:58px;height:58px;animation:rvbeat 2.4s ease-in-out .4s infinite}
#rvThanks .tyh i{position:absolute;inset:0;border-radius:50%;background:rgba(238,106,80,.22);animation:rvring 2.4s ease-out .4s infinite}
#rvThanks .tyh u{position:absolute;bottom:84px;color:#EE6A50;opacity:0;text-decoration:none;animation:rvrise 3.2s ease-out both}
#rvThanks .tyh u svg{display:block;width:100%;height:auto}
#rvThanks .tyh u:nth-of-type(1){left:0;width:24px;animation-delay:.5s}
#rvThanks .tyh u:nth-of-type(2){left:49px;width:18px;animation-delay:.95s;color:#1B9C94}
#rvThanks .tyh u:nth-of-type(3){left:88px;width:28px;animation-delay:.7s}
#rvThanks h2{margin:0 0 12px;font-size:32px;line-height:1.15;font-weight:800;letter-spacing:-.02em;color:inherit}
#rvThanks p{margin:0 auto 8px;max-width:350px;text-wrap:balance;font-size:17px;line-height:1.55;color:inherit}
#rvThanks .tys{margin-top:16px;font-weight:700;color:#A93F2B}
#rvThanks button{margin:30px 0 0;padding:15px 34px;border:0;outline:0;border-radius:99px;background:#C2503A;color:#fff;font:inherit;font-size:16px;font-weight:800;cursor:pointer;transition:transform .2s ease}
#rvThanks button:hover{transform:scale(1.04)}
#rvThanks button:focus-visible{outline:0!important;box-shadow:0 0 0 3px #FBEAD6,0 0 0 6px #0F4C52}
html[data-theme="dark"] body:not(.nodark) #rvThanks button:focus-visible{outline:0!important;box-shadow:0 0 0 3px #12292D,0 0 0 6px #EAF4F2}
html[data-theme="dark"] body:not(.nodark) #rvThanks{background:radial-gradient(120% 80% at 50% 30%,#1D4549 0%,#12292D 55%,#0B1B1E 100%);color:#EAF4F2}
html[data-theme="dark"] body:not(.nodark) #rvThanks .tys{color:#FFB59F}
@keyframes rvbeat{0%,40%,100%{transform:scale(1)}10%{transform:scale(1.13)}20%{transform:scale(1.02)}30%{transform:scale(1.09)}}
@keyframes rvring{0%{transform:scale(1);opacity:.9}70%,100%{transform:scale(1.55);opacity:0}}
@keyframes rvrise{0%{opacity:0;transform:translateY(10px) scale(.6)}25%{opacity:1}60%{opacity:.9}100%{opacity:0;transform:translateY(-74px) scale(1)}}
@media (prefers-reduced-motion:reduce){#rvThanks,#rvThanks .ty{transition:none}#rvThanks *{animation:none!important}#rvThanks .tyh :is(u,i){display:none}}
@media (prefers-reduced-motion:reduce){#rvCard,#rvCard *{transition:none!important}}
"""

JS = r"""
(function () {   // review card after the first plan
  if (typeof I18N === 'object') Object.assign(I18N, {
    'How was planning your trip?': ["Comment s'est passée la planification de votre voyage ?", '¿Qué tal fue planificar tu viaje?', 'برنامه‌ریزی سفرتان چطور بود؟', 'كيف كان التخطيط لرحلتك؟'],
    'Tap a star. A few words help even more.': ['Touchez une étoile. Quelques mots aident encore plus.', 'Toca una estrella. Unas palabras ayudan aún más.', 'روی یک ستاره بزنید. چند کلمه کمک بیشتری می‌کند.', 'اضغط على نجمة. بضع كلمات تساعد أكثر.'],
    'What helped, what didn’t': ["Ce qui a aidé, ce qui n'a pas aidé", 'Qué ayudó y qué no', 'چه چیزی کمک کرد، چه چیزی نه', 'ما الذي ساعد وما الذي لم يساعد'],
    'Your rating': ['Votre note', 'Tu valoración', 'امتیاز شما', 'تقييمك'],
    '1 star': ['1 étoile', '1 estrella', '1 ستاره', 'نجمة واحدة'], '2 stars': ['2 étoiles', '2 estrellas', '2 ستاره', 'نجمتان'], '3 stars': ['3 étoiles', '3 estrellas', '3 ستاره', '3 نجوم'],
    '4 stars': ['4 étoiles', '4 estrellas', '4 ستاره', '4 نجوم'], '5 stars': ['5 étoiles', '5 estrellas', '5 ستاره', '5 نجوم'],
    'Amova can show this with my first name': ['Amova peut afficher ceci avec mon prénom', 'Amova puede mostrar esto con mi nombre de pila', 'Amova می‌تواند این را با نام کوچکم نشان دهد', 'يمكن لـ Amova عرض هذا مع اسمي الأول'],
    'Amova can show this without my name': ['Amova peut afficher ceci sans mon nom', 'Amova puede mostrar esto sin mi nombre', 'Amova می‌تواند این را بدون نامم نشان دهد', 'يمكن لـ Amova عرض هذا من دون اسمي'],
    'Your review means more to us than you know.': ['Votre avis compte pour nous plus que vous ne l’imaginez.', 'Tu reseña significa para nosotros más de lo que imaginas.', 'نظر شما بیش از آنچه فکر کنید برای ما ارزش دارد.', 'رأيك يعني لنا أكثر مما تتصور.'],
    'A real person reads every one, and yours will help make planning better for the next traveler.': ['Une vraie personne lit chaque avis, et le vôtre aidera à mieux préparer le voyage de la prochaine personne.', 'Una persona real lee cada reseña, y la tuya ayudará a que planificar sea mejor para el próximo viajero.', 'یک آدم واقعی همهٔ نظرها را می‌خواند و نظر شما برنامه‌ریزی را برای مسافر بعدی بهتر می‌کند.', 'شخص حقيقي يقرأ كل رأي، ورأيك سيساعد على جعل التخطيط أفضل للمسافر التالي.'],
    'With love, Amova': ['Avec toute notre affection, Amova', 'Con cariño, Amova', 'با عشق، Amova', 'مع الحب، Amova'],
    'Back to my trip': ['Revenir à mon voyage', 'Volver a mi viaje', 'بازگشت به سفرم', 'العودة إلى رحلتي'],
    'Tap a star or write a few words first': ["Touchez d'abord une étoile ou écrivez quelques mots", 'Toca una estrella o escribe unas palabras primero', 'اول روی یک ستاره بزنید یا چند کلمه بنویسید', 'اضغط على نجمة أو اكتب بضع كلمات أولًا'] });
  if (typeof I18P === 'object') I18P.push([/^How was planning (.+)\?$/, ["Comment s'est passée la planification pour $1 ?", '¿Qué tal fue planificar $1?', 'برنامه‌ریزی برای $1 چطور بود؟', 'كيف كان التخطيط لـ $1؟']]);
  const K = 'amova.fbask';
  const done = () => { try { return !!localStorage.getItem(K); } catch (e) { return true; } };
  const mark = v => { try { localStorage.setItem(K, v); } catch (e) {} };
  const busy = () => !!document.querySelector('.sheet.on, #fbThanks, #rvThanks, #acMenu, #langPop.on, #mapPick.on');
  const ready = () => typeof tbSaved === 'function' && tbSaved() && !!S.plans && (S.step === 'plan') && !document.body.classList.contains('ro');
  const first = () => { try { return cloudSess() ? String((S.account && S.account.name) || '').trim().split(/\s+/)[0].slice(0, 40) : ''; } catch (e) { return ''; } };
  const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 16.8l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg>';
  const MIC = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg>';
  const HEART = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 20.5s-7.5-4.4-7.5-10.1A4.4 4.4 0 0 1 12 7.7a4.4 4.4 0 0 1 7.5 2.7c0 5.7-7.5 10.1-7.5 10.1z"/></svg>';
  // the same words whatever the stars: a hard review is thanked as warmly as a glowing one, and nothing is offered for it
  function thanks() { if (document.getElementById('rvThanks')) return; const n = first(), d = document.createElement('div'); d.id = 'rvThanks'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'tyH'); d.setAttribute('aria-describedby', 'tyP');
    d.innerHTML = `<div class="ty"><div class="tyh" aria-hidden="true"><i></i><u>${HEART}</u><u>${HEART}</u><u>${HEART}</u><b>${HEART}</b></div><h2 id="tyH"></h2><div id="tyP"><p>Your review means more to us than you know.</p><p>A real person reads every one, and yours will help make planning better for the next traveler.</p></div><p class="tys">With love, Amova</p><button type="button">Back to my trip</button></div>`;
    d.querySelector('h2').textContent = n ? 'Thank you, ' + n + '.' : 'Thank you.';
    const back = document.activeElement, b = d.querySelector('button'), shut = () => { removeEventListener('keydown', key, true); d.classList.remove('on'); setTimeout(() => d.remove(), 360); try { const f = back && back.isConnected && back !== document.body ? back : document.querySelector('.step.on'); f && f.focus({ preventScroll: true }); } catch (e) {} };
    const key = e => { if (e.key === 'Escape') { e.stopPropagation(); shut(); } else if (e.key === 'Tab') { e.preventDefault(); b.focus(); } };   // one button, so focus stays on it
    b.onclick = shut; addEventListener('keydown', key, true); document.body.appendChild(d); requestAnimationFrame(() => d.classList.add('on')); setTimeout(() => b.focus({ preventScroll: true }), 60); }
  let shown = false, waiting = null;
  function show() {
    if (shown || done() || document.getElementById('rvCard')) return; shown = true;
    const C = cities(), one = C.length === 1 ? String(C[0].name) : '', name = first(), trip = C.map(x => x.name).join(', ').slice(0, 120);
    const c = document.createElement('div'); c.id = 'rvCard'; c.setAttribute('role', 'dialog'); c.setAttribute('aria-labelledby', 'rvH');
    c.innerHTML = '<button class="rvx" type="button" aria-label="Close">×</button><h2 id="rvH"></h2><p class="rvp">Tap a star. A few words help even more.</p>'
      + '<fieldset class="rvs" aria-label="Your rating">' + [1, 2, 3, 4, 5].map(n => `<label><input type="radio" name="rvStar" value="${n}" aria-label="${n === 1 ? '1 star' : n + ' stars'}">${STAR}</label>`).join('') + '</fieldset>'
      + `<div class="rvb"><textarea id="rvMsg" rows="2" maxlength="2000" placeholder="What helped, what didn’t" aria-label="What helped, what didn’t"></textarea><button class="rvm" type="button" aria-label="Speak your message" hidden>${MIC}</button></div>`
      + `<button class="rvo" type="button" role="switch" aria-checked="false"><span>${name ? 'Amova can show this with my first name' : 'Amova can show this without my name'}</span><i aria-hidden="true"></i></button>`
      + '<button class="rvsend" type="button">Send</button>';
    c.querySelector('#rvH').textContent = one ? 'How was planning ' + one + '?' : 'How was planning your trip?';
    const say = document.createElement('span'); say.className = 'rvlive'; say.setAttribute('role', 'status'); c.appendChild(say); document.body.appendChild(c); requestAnimationFrame(() => c.classList.add('on'));
    setTimeout(() => { say.textContent = c.querySelector('#rvH').textContent; }, 300);   // screen readers hear the question; focus stays where the person was
    const under = setInterval(() => { if (!c.isConnected) return clearInterval(under); c.inert = busy(); }, 400);   // a sheet opened later covers the card
    const ta = c.querySelector('#rvMsg'), L = [...c.querySelectorAll('.rvs label')], paint = n => L.forEach((l, i) => l.classList.toggle('f', i < n));
    let stars = 0, rec = null, mute = false, ended = null;
    const stop = () => { try { rec && rec.stop(); } catch (e) {} };
    const close = () => { stop(); c.classList.remove('on'); setTimeout(() => c.remove(), 320); };
    c.querySelector('.rvs').addEventListener('change', e => { stars = +e.target.value; paint(stars); });
    L.forEach((l, i) => { l.addEventListener('mouseenter', () => { if (matchMedia('(hover:hover)').matches) paint(i + 1); }); });
    c.querySelector('.rvs').addEventListener('mouseleave', () => paint(stars));
    ta.addEventListener('input', e => { if (e.isTrusted && rec) { mute = true; stop(); }   // typing takes over from the voice
      ta.style.height = 'auto'; ta.style.height = Math.min(180, Math.max(74, ta.scrollHeight)) + 'px'; });
    const sw = c.querySelector('.rvo'); sw.onclick = () => sw.setAttribute('aria-checked', String(sw.getAttribute('aria-checked') !== 'true'));
    c.querySelector('.rvx').onclick = () => { mark('closed'); close(); };
    const esc = e => { if (!c.isConnected) return removeEventListener('keydown', esc, true); const at = document.activeElement; if (e.key === 'Escape' && !busy() && (!at || at === document.body || c.contains(at))) { removeEventListener('keydown', esc, true); mark('closed'); close(); } }; addEventListener('keydown', esc, true);   // before the page's own handler: Escape on a sheet closes only the sheet
    // voice: the browser's own speech recognition turns words into text in the box, to edit before sending. No audio is kept.
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition, mic = c.querySelector('.rvm');
    if (SR) { mic.hidden = false; mic.parentElement.classList.add('mic');
      mic.onclick = () => { if (rec) return stop();
        mute = false; rec = new SR(); rec.lang = (typeof LOC === 'string' && LOC) || navigator.language || 'en-US'; rec.interimResults = true; rec.continuous = true; const base = ta.value ? ta.value.replace(/\s*$/, ' ') : '';
        rec.onresult = e => { if (mute) return; let t = ''; for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript; ta.value = (base + t).slice(0, 2000); ta.dispatchEvent(new Event('input')); };
        rec.onerror = e => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') toast('Allow the microphone to speak your message'); };
        rec.onend = () => { rec = null; if (ended) ended(); mic.classList.remove('on'); mic.setAttribute('aria-label', 'Speak your message'); };
        try { rec.start(); mic.classList.add('on'); mic.setAttribute('aria-label', 'Stop listening'); } catch (e) { rec = null; } }; }
    const send = c.querySelector('.rvsend');
    send.onclick = async () => { if (rec) { send.disabled = true; await new Promise(r => { ended = r; stop(); setTimeout(r, 1500); }); ended = null; mute = true; send.disabled = false; }   // let the last spoken words arrive
      const m = ta.value.trim(); if (!stars && m.length < 3) return toast('Tap a star or write a few words first');
      send.disabled = true; const ok = sw.getAttribute('aria-checked') === 'true';
      const body = { kind: 'review', m, stars, trip, show: ok, mail: (S.account && S.account.email) || '', v: window.AMOVA_V, step: S.step, cities: C.length };
      if (ok) { body.name = name; body.said = sw.textContent.trim().slice(0, 120); }   // what they agreed to, in the words they saw
      try { const r = await fetchT(API + '/feedback', 15000, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body) });
        if (!r.ok) throw 0; mark('sent'); close(); thanks(); }
      catch (e) { send.disabled = false; send.focus({ preventScroll: true }); toast('Could not send. Check your connection and try again.'); } };
  }
  // wait for a calm moment on the finished plan: nothing else open, and a few seconds to look at it first
  function later() { if (done() || shown || waiting) return; let calm = 0, tries = 0;
    waiting = setInterval(() => { if (done() || shown || ++tries > 200) { clearInterval(waiting); waiting = null; return; }
      calm = ready() && !busy() ? calm + 1 : 0; if (calm >= 3) { clearInterval(waiting); waiting = null; show(); } }, 1500); }
  if (!window.AMOVA_EMBED) {
    if (typeof tbSave === 'function') { const t = tbSave; tbSave = function () { const r = t.apply(this, arguments); later(); return r; }; }
    if (typeof go === 'function') { const g = go; go = function (s) { const r = g.apply(this, arguments); if (s === 'plan') later(); return r; }; }
  }
  window.rvCardShow = show; window.rvThanksShow = thanks;   // for checks
})();
"""


def convert(s):
    if '</style>' not in s or '</body>' not in s:
        raise SystemExit('reviewcard: marker not found')
    i = s.index('</style>'); s = s[:i] + CSS + s[i:]
    i = s.rfind('</body>')
    return s[:i] + '<script>' + JS + '</script>\n' + s[i:]

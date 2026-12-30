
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

// ===== Amova Glass look (staging): switch + collapsed rail =====
(function () {
  const K = 'amova.look', root = document.documentElement;
  const set = v => { root.classList.toggle('glass', v === 'glass'); try { localStorage.setItem(K, v); } catch (e) {} document.querySelectorAll('#gLook button').forEach(b => b.classList.toggle('on', b.dataset.look === v)); };
  if (!document.getElementById('gLook')) {
    const sw = document.createElement('div'); sw.id = 'gLook'; sw.setAttribute('role', 'group'); sw.setAttribute('aria-label', 'Look');
    sw.innerHTML = '<button type="button" data-look="bento">Current look</button><button type="button" data-look="glass">Glass</button>';
    sw.addEventListener('click', e => { const b = e.target.closest('[data-look]'); if (b) set(b.dataset.look); });
    if (!navigator.webdriver) document.body.appendChild(sw);
  }
  set((() => { try { return localStorage.getItem(K) || 'glass'; } catch (e) { return 'glass'; } })());
  if (document.getElementById('gRail')) return;
  const rail = document.createElement('nav'); rail.id = 'gRail'; rail.setAttribute('aria-label', 'Trip steps');
  const logo = document.querySelector('.logo svg'), open = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>';
  let h = `<button type="button" class="gLogo" data-open aria-label="Open the panel">${logo ? logo.outerHTML : ''}</button><button type="button" class="gOpen" data-open aria-label="Open the panel">${open}</button>`;
  h += `<button type="button" data-ask data-tip="Ask Amova" aria-label="Ask Amova">${typeof aOrb === 'function' ? aOrb(22) : '✨'}</button><hr>`;
  document.querySelectorAll('.steps .step[data-step]').forEach(s => { const svg = s.querySelector('svg'), lbl = (s.querySelector('span') || s).textContent.trim();
    h += `<button type="button" data-go="${s.dataset.step}" data-tip="${lbl}" aria-label="${lbl}">${svg ? svg.outerHTML : lbl[0]}</button>`; });
  h += `<hr><button type="button" data-set data-tip="Settings" aria-label="Settings">${(document.getElementById('gear') || {}).innerHTML || '⚙'}</button>`;
  rail.innerHTML = h; document.body.appendChild(rail);
  const expand = () => { const c = document.getElementById('rvCol'); if (document.body.classList.contains('rvcol') && c) c.click(); };
  rail.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-open')) return expand();
    if (b.hasAttribute('data-ask')) return typeof openAsk === 'function' && openAsk();
    if (b.hasAttribute('data-set')) return document.getElementById('gear')?.click();
    if (b.dataset.go) { document.querySelector(`.steps .step[data-step="${b.dataset.go}"]`)?.click(); expand(); }
  });
  const sync = () => { const on = document.querySelector('.steps .step.on'); rail.querySelectorAll('[data-go]').forEach(b => b.classList.toggle('on', !!on && b.dataset.go === on.dataset.step)); };
  new MutationObserver(sync).observe(document.querySelector('.steps') || document.body, { subtree: true, attributes: true, attributeFilter: ['class'] }); sync();
})();

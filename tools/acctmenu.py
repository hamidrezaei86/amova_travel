"""Account button and menu (staging until Hamid has seen the pictures; Dec 26 2026 call).
- One long account button at the bottom of the side panel: photo (or initial) and name only, with a small arrow.
  Signed out it reads "Sign up". Ask Amova (Peak) sits right beside it in the same row.
- A tap opens a small menu upward, in Amova's own look (palette, Manrope, no border lines), light and dark:
  Sign up or sign in (signed out only), Settings, Language, Integrations, Help, Send feedback, and a dark mode switch
  that agrees with Settings > Appearance at all times.
- Language opens a pop-up of square buttons, each with its flags and the language's own name:
  English (US, Canada, UK), Español (Spain), Français (France), Italiano (Italy), Русский (Russia), 简体中文 (China), فارسی (Lion and Sun), العربية (UAE, Egypt, Morocco).
  Flags are our own small drawings (emoji flags don't show on Windows).
- The Settings and feedback buttons at the top, and their copies on the collapsed rail, go away; on the rail the
  picture at the bottom opens the same menu.
- Settings > AI assistants: a clean chat icon in Amova's style in place of the link icon, with room for a real logo later.
- The Settings sheet is solid, so the page behind never shows through (light and dark)."""

FLAG = {
 'us': '<svg viewBox="0 0 30 20" aria-hidden="true"><rect width="30" height="20" fill="#fff"/><g fill="#B22234"><rect width="30" height="1.54"/><rect y="3.08" width="30" height="1.54"/><rect y="6.15" width="30" height="1.54"/><rect y="9.23" width="30" height="1.54"/><rect y="12.3" width="30" height="1.54"/><rect y="15.4" width="30" height="1.54"/><rect y="18.46" width="30" height="1.54"/></g><rect width="13" height="10.77" fill="#3C3B6E"/><g fill="#fff"><circle cx="2.2" cy="2" r=".6"/><circle cx="5.2" cy="2" r=".6"/><circle cx="8.2" cy="2" r=".6"/><circle cx="11.2" cy="2" r=".6"/><circle cx="3.7" cy="4.2" r=".6"/><circle cx="6.7" cy="4.2" r=".6"/><circle cx="9.7" cy="4.2" r=".6"/><circle cx="2.2" cy="6.4" r=".6"/><circle cx="5.2" cy="6.4" r=".6"/><circle cx="8.2" cy="6.4" r=".6"/><circle cx="11.2" cy="6.4" r=".6"/><circle cx="3.7" cy="8.6" r=".6"/><circle cx="6.7" cy="8.6" r=".6"/><circle cx="9.7" cy="8.6" r=".6"/></g></svg>',
 'ca': '<svg viewBox="0 0 30 20" aria-hidden="true"><rect width="30" height="20" fill="#fff"/><rect width="7.5" height="20" fill="#D52B1E"/><rect x="22.5" width="7.5" height="20" fill="#D52B1E"/><path fill="#D52B1E" d="M15 3.6l1 1.9 1.1-.5-.4 2.9 1.6-1.6.4.9 1.7-.3-.6 1.8.8.4-2.8 2.3.3 1.1-2.6-.4.1 2.8h-.6l.1-2.8-2.6.4.3-1.1-2.8-2.3.8-.4-.6-1.8 1.7.3.4-.9 1.6 1.6-.4-2.9 1.1.5z"/></svg>',
 'gb': '<svg viewBox="0 0 30 20" aria-hidden="true"><rect width="30" height="20" fill="#012169"/><path d="M0 0L30 20M30 0L0 20" stroke="#fff" stroke-width="4"/><path d="M0 0L30 20M30 0L0 20" stroke="#C8102E" stroke-width="1.6"/><path d="M15 0v20M0 10h30" stroke="#fff" stroke-width="6"/><path d="M15 0v20M0 10h30" stroke="#C8102E" stroke-width="3.4"/></svg>',
 'es': '<svg viewBox="0 0 30 20" aria-hidden="true"><rect width="30" height="20" fill="#AA151B"/><rect y="5" width="30" height="10" fill="#F1BF00"/></svg>',
 'fr': '<svg viewBox="0 0 30 20" aria-hidden="true"><rect width="10" height="20" fill="#0055A4"/><rect x="10" width="10" height="20" fill="#fff"/><rect x="20" width="10" height="20" fill="#EF4135"/></svg>',
 'ir': '<svg viewBox="0 0 30 20" aria-hidden="true"><rect width="30" height="20" fill="#fff"/><rect width="30" height="6.67" fill="#239F40"/><rect y="13.33" width="30" height="6.67" fill="#DA0000"/><g stroke="#E0A40A" stroke-width=".55" stroke-linecap="round"><path d="M17.6 4.6v-1M19.6 5.3l.7-.7M20.4 7.3h1M15.6 5.3l-.7-.7M14.8 7.3h-1M19.6 9.3l.7.7"/></g><circle cx="17.6" cy="7.3" r="2.2" fill="#F2B705"/><path fill="#C98A00" d="M10.6 13c.1-1.6 1.1-2.6 2.6-2.8l3-.3c.5-.8 1.3-1.3 2.2-1.2.9.1 1.4.8 1.3 1.7l-.4.8.8 1.8h-1l-.6-1.1-1.1.3.3.8h-1l-.3-.9-2.8.1-.5.8h-1l.3-.9c-.7.2-1.3.5-1.8 1z"/><path d="M11.4 10.6l-1.4-1.5" stroke="#C98A00" stroke-width=".7" stroke-linecap="round"/><path d="M19.1 9.6l2.9-4.4" stroke="#6b5a2a" stroke-width=".55" stroke-linecap="round"/></svg>',
 'ae': '<svg viewBox="0 0 30 20" aria-hidden="true"><rect width="30" height="6.67" fill="#00732F"/><rect y="6.67" width="30" height="6.67" fill="#fff"/><rect y="13.33" width="30" height="6.67" fill="#000"/><rect width="7.5" height="20" fill="#FF0000"/></svg>',
 'eg': '<svg viewBox="0 0 30 20" aria-hidden="true"><rect width="30" height="6.67" fill="#CE1126"/><rect y="6.67" width="30" height="6.67" fill="#fff"/><rect y="13.33" width="30" height="6.67" fill="#000"/><path fill="#C09300" d="M15 7.5c.6 0 1 .4 1 .9l1.6-.4-.6 1.2.6 1.3-1.6-.2v1.2h-2v-1.2l-1.6.2.6-1.3-.6-1.2 1.6.4c0-.5.4-.9 1-.9z"/></svg>',
 'cn': '<svg viewBox="0 0 30 20" aria-hidden="true"><rect width="30" height="20" fill="#DE2910"/><g fill="#FFDE00"><path d="M5 2l.67 2.07h2.18L6.09 5.35l.67 2.08L5 6.15 3.24 7.43l.67-2.08-1.76-1.28h2.18z"/><path d="M10 1l.22.69h.73l-.59.43.23.69-.59-.42-.59.42.23-.69-.59-.43h.73zM12 3l.22.69h.73l-.59.43.23.69-.59-.42-.59.42.23-.69-.59-.43h.73zM12 6l.22.69h.73l-.59.43.23.69-.59-.42-.59.42.23-.69-.59-.43h.73zM10 8l.22.69h.73l-.59.43.23.69-.59-.42-.59.42.23-.69-.59-.43h.73z"/></g></svg>',
 'ru': '<svg viewBox="0 0 30 20" aria-hidden="true"><rect width="30" height="6.67" fill="#fff"/><rect y="6.67" width="30" height="6.67" fill="#0039A6"/><rect y="13.33" width="30" height="6.67" fill="#D52B1E"/></svg>',
 'it': '<svg viewBox="0 0 30 20" aria-hidden="true"><rect width="10" height="20" fill="#009246"/><rect x="10" width="10" height="20" fill="#fff"/><rect x="20" width="10" height="20" fill="#CE2B37"/></svg>',
 'ma': '<svg viewBox="0 0 30 20" aria-hidden="true"><rect width="30" height="20" fill="#C1272D"/><path d="M15 5.6l2.6 8-6.8-4.9h8.4l-6.8 4.9z" fill="none" stroke="#006233" stroke-width=".9" stroke-linejoin="round"/></svg>',
}
LANGS = [('en', 'English', ['us', 'ca', 'gb']), ('es', 'Español', ['es']), ('fr', 'Français', ['fr']), ('it', 'Italiano', ['it']), ('ru', 'Русский', ['ru']), ('zh', '简体中文', ['cn']), ('fa', 'فارسی', ['ir']), ('ar', 'العربية', ['ae', 'eg', 'ma'])]

CSS = r"""
/* top Settings and feedback buttons, and their rail copies, give way to the account menu */
#gear,#fbTop,body>#fbTop,#askTop,body>#askTop{display:none!important}
#gRail [data-set],#gRail [data-fb]{display:none!important}
/* the bottom row: account button and Ask Amova */
#acRow{order:6;display:flex;align-items:center;gap:10px;width:calc(100% - 24px);margin:10px 12px 12px;flex:none}
#acRow #pRow{order:0;flex:1;width:auto;margin:0;min-height:56px}
#acRow #pRow .ptx small,#pRow .pstar,#gRail .gMe .pstar{display:none!important}
#acRow #pRow .pgo{transform:rotate(-90deg);transition:transform .2s}
#acRow #pRow[aria-expanded="true"] .pgo{transform:rotate(90deg)}
#acAsk{flex:none;width:56px;height:56px;border:0;border-radius:18px;display:grid;place-items:center;cursor:pointer;background:var(--g-tile,rgba(255,255,255,.55));transition:transform .2s,background-color .2s}
#acAsk:hover{transform:scale(1.05);background:var(--g-tileh,rgba(255,255,255,.75))}
/* the menu */
#acMenu{position:fixed;z-index:70;min-width:240px;padding:8px;border-radius:20px;background:rgba(251,246,237,.98);color:#0F4C52;box-shadow:0 18px 50px rgba(10,30,32,.24);transform:translateY(8px) scale(.98);opacity:0;transform-origin:bottom left;transition:transform .2s cubic-bezier(.2,.8,.2,1),opacity .18s}
#acMenu.on{transform:none;opacity:1}
html[data-theme="dark"] body:not(.nodark) #acMenu{background:rgba(16,34,38,.98);color:#EAF4F2;box-shadow:0 18px 50px rgba(0,0,0,.5)}
#acMenu button{display:flex;align-items:center;gap:12px;width:100%;border:0;background:none;color:inherit;font:inherit;font-size:15px;font-weight:600;text-align:left;padding:10px 12px;border-radius:14px;cursor:pointer;transition:background-color .15s}
#acMenu button:hover,#acMenu button:focus-visible{background:rgba(27,156,148,.10);outline:none}
html[data-theme="dark"] body:not(.nodark) #acMenu button:hover{background:rgba(92,198,189,.14)}
#acMenu svg.mi{width:20px;height:20px;flex:none;opacity:.85}
#acMenu .mx{margin-left:auto;font-size:13px;font-weight:600;opacity:.6}
#acMenu hr{border:0;height:1px;margin:6px 10px;background:rgba(15,76,82,.08)}
html[data-theme="dark"] body:not(.nodark) #acMenu hr{background:rgba(234,244,242,.08)}
#acMenu button.msign{background:#C2503A!important;color:#fff!important;margin-bottom:4px}
#acMenu button.msign:hover,#acMenu button.msign:focus-visible{background:#b0462f!important}
#acRow #pRow.out::after{content:"";flex:none;width:7px;height:7px;margin-right:6px;border-right:2.2px solid currentColor;border-top:2.2px solid currentColor;transform:rotate(-45deg);opacity:.55}
#acMenu .sw{margin-left:auto;width:42px;height:24px;border-radius:999px;background:rgba(15,76,82,.18);position:relative;flex:none;transition:background-color .2s}
#acMenu .sw::after{content:"";position:absolute;top:3px;left:3px;width:18px;height:18px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.25);transition:transform .2s}
#acMenu [aria-checked="true"] .sw{background:#1B9C94}
#acMenu [aria-checked="true"] .sw::after{transform:translateX(18px)}
/* the language pop-up */
#langPop{position:fixed;inset:0;z-index:80;display:grid;place-items:center;background:rgba(10,30,32,.32);opacity:0;transition:opacity .2s}
#langPop.on{opacity:1}
#langPop .lp{position:relative;width:min(460px,calc(100vw - 28px));padding:22px 20px 20px;border-radius:26px;background:#fffaf2;color:#0F4C52;box-shadow:0 24px 60px rgba(0,0,0,.25)}
html[data-theme="dark"] body:not(.nodark) #langPop .lp{background:#13282c;color:#EAF4F2}
#langPop h2{margin:0 0 4px;font-size:21px}#langPop p{margin:0 0 16px;font-size:14px;opacity:.72}
#langPop .lx{position:absolute;top:14px;right:14px;width:34px;height:34px;border:0;border-radius:50%;background:#fff;color:#0F4C52;font-size:20px;line-height:1;display:grid;place-items:center;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.12);transition:transform .2s}
#langPop .lx:hover{transform:scale(1.08)}
#langPop .lg{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
@media (max-width:420px){#langPop .lg{grid-template-columns:repeat(2,1fr)}}
#langPop .lb{position:relative;aspect-ratio:1;border:0;border-radius:20px;padding:12px 8px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;background:rgba(27,156,148,.08);color:inherit;font:inherit;cursor:pointer;transition:transform .18s,background-color .18s}
html[data-theme="dark"] body:not(.nodark) #langPop .lb{background:rgba(92,198,189,.10)}
#langPop .lb:hover{transform:scale(1.04)}
#langPop .lb .fl{display:flex;gap:5px;justify-content:center}
#langPop .lb .fl svg{width:34px;height:23px;border-radius:5px;display:block;box-shadow:0 1px 3px rgba(0,0,0,.18)}
#langPop .lb.many .fl svg{width:28px;height:19px}
#langPop .lb b{font-size:15.5px;font-weight:700}
#langPop .lb.on{background:#0F4C52;color:#fff}
html[data-theme="dark"] body:not(.nodark) #langPop .lb.on{background:#5CC6BD;color:#0b2427}
#langPop .lb.on::after{content:"✓";position:absolute;top:8px;right:10px;width:20px;height:20px;border-radius:50%;background:#EE6A50;color:#fff;font-size:12px;font-weight:800;display:grid;place-items:center}
html body:not(#_):not(#__) #acMenu button:is(:focus,:focus-visible),html body:not(#_):not(#__) #langPop button:is(:focus,:focus-visible){outline:none!important;box-shadow:none!important}
html body:not(#_):not(#__) #acMenu .sw{background:rgba(15,76,82,.18)!important}
html[data-theme="dark"] body:not(#_):not(#__):not(.nodark) #acMenu .sw{background:rgba(234,244,242,.22)!important}
html body:not(#_):not(#__) #acMenu [aria-checked="true"] .sw,html[data-theme] body:not(#_):not(#__):not(.nodark) #acMenu [aria-checked="true"] .sw{background:#1B9C94!important}
html body:not(#_):not(#__) #acMenu .sw::after{background:#fff!important}
html body:not(#_):not(#__) #langPop .lx{background:#fff!important;color:#0F4C52!important}
html[data-theme] body:not(#_):not(#__):not(.nodark) #langPop .lb.on{background:#0F4C52!important;color:#fff!important}
html[data-theme="dark"] body:not(#_):not(#__):not(.nodark) #langPop .lb.on,html[data-theme="dark"] body:not(#_):not(#__):not(.nodark) #langPop .lb.on b{background:#5CC6BD!important;color:#0b2427!important}
html[data-theme="dark"] body:not(#_):not(#__):not(.nodark) #langPop .lb.on b{background:none!important}
html body:not(#_):not(#__) #langPop .lb:not(.many) .fl svg{width:48px;height:32px;border-radius:6px}
@media (prefers-reduced-motion:reduce){#acMenu,#langPop{transition:none}}
/* AI assistants: a clean chat icon in place of the link icon, with room for a real logo later */
#appsBox .prow .pic.aiic{display:grid;place-items:center;color:#1B9C94}
#appsBox .prow .pic.aiic svg{width:20px;height:20px}
/* the Settings sheet is solid, so nothing behind it shows through */
html body:not(#_):not(#__) #setSheet>.in{background:rgba(251,246,237,.97)!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}
html[data-theme="dark"] body:not(#_):not(#__):not(.nodark) #setSheet>.in{background:rgba(12,30,33,.97)!important}
"""

JS = r"""
(function () {   // account button and menu
  if (typeof I18N === 'object') Object.assign(I18N, { 'Sign up or sign in': ["S'inscrire ou se connecter", 'Regístrate o inicia sesión', 'ثبت‌نام یا ورود', 'أنشئ حسابًا أو سجّل الدخول'],
    'Sign up': ["S'inscrire", 'Regístrate', 'ثبت‌نام', 'إنشاء حساب'], 'Dark mode': ['Mode sombre', 'Modo oscuro', 'حالت تاریک', 'الوضع الداكن'],
    'Amova changes to the language you pick.': ['Amova passe à la langue choisie.', 'Amova cambia al idioma que elijas.', 'Amova به زبانی که انتخاب کنید تغییر می‌کند.', 'يتحول Amova إلى اللغة التي تختارها.'] });
  const FL = __FLAGS__, LG = __LANGS__;
  const L = d => `<svg class="mi" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const IC = { set: L('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
    lang: L('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>'),
    int: L('<path d="M9 3v4M15 3v4M7 7h10v4a5 5 0 0 1-10 0z"/><path d="M12 16v5"/>'),
    help: L('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.4M12 17h.01"/>'),
    fb: L('<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4A1.5 1.5 0 0 1 4 14.5z"/>'),
    moon: L('<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>'),
    sign: L('<circle cx="10" cy="8" r="4"/><path d="M3 20a7 7 0 0 1 14 0M19 8v6M16 11h6"/>'),
    chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4A1.5 1.5 0 0 1 4 14.5z"/><path d="M12 6.8l.8 1.9 1.9.8-1.9.8-.8 1.9-.8-1.9-1.9-.8 1.9-.8z" fill="currentColor" stroke="none"/></svg>' };
  const signed = () => { try { return !!cloudSess(); } catch (e) { return false; } };
  const isDark = () => document.documentElement.getAttribute('data-theme') === 'dark';
  const row = document.getElementById('pRow'); if (!row || document.getElementById('acRow')) return;
  // 1. the bottom row
  const box = document.createElement('div'); box.id = 'acRow'; row.before(box); box.appendChild(row);
  const ask = document.createElement('button'); ask.id = 'acAsk'; ask.type = 'button'; ask.title = 'Ask Amova'; ask.setAttribute('aria-label', 'Ask Amova');
  ask.innerHTML = typeof aOrb === 'function' ? aOrb(36) : '✨'; ask.onclick = () => typeof openAsk === 'function' && openAsk(); box.appendChild(ask);
  row.setAttribute('aria-haspopup', 'menu'); row.setAttribute('aria-expanded', 'false');
  // 2. the menu
  let menu = null, from = null;
  const close = () => { if (!menu) return; const m = menu; menu = null; m.classList.remove('on'); row.setAttribute('aria-expanded', 'false'); setTimeout(() => m.remove(), 200); };
  const goTab = id => { document.getElementById('gear')?.click(); if (id) setTimeout(() => document.getElementById(id)?.click(), 60); };
  function open(anchor) {
    if (menu) return close();
    from = anchor || row; const m = document.createElement('div'); m.id = 'acMenu'; m.setAttribute('role', 'menu');
    const cur = (LG.find(x => x[0] === (window.LANG || 'en')) || LG[0])[1];
    m.innerHTML = (signed() ? '' : `<button role="menuitem" class="msign" data-a="sign">${IC.sign}Sign up or sign in</button>`)
      + `<button role="menuitem" data-a="set">${IC.set}Settings</button>`
      + `<button role="menuitem" data-a="lang">${IC.lang}Language<span class="mx" data-notr>${cur}</span></button>`
      + `<button role="menuitem" data-a="int">${IC.int}Integrations</button>`
      + `<button role="menuitem" data-a="help">${IC.help}Help</button>`
      + `<button role="menuitem" data-a="fb">${IC.fb}Send feedback</button><hr>`
      + `<button role="menuitemcheckbox" data-a="dark" aria-checked="${isDark()}">${IC.moon}Dark mode<span class="sw" aria-hidden="true"></span></button>`;
    document.body.appendChild(m); menu = m; row.setAttribute('aria-expanded', String(from === row));
    const r = from.getBoundingClientRect(), mw = Math.max(240, from === row ? r.width : 240);
    m.style.width = mw + 'px'; m.style.left = Math.max(8, Math.min(r.left, innerWidth - mw - 8)) + 'px'; m.style.bottom = (innerHeight - r.top + 8) + 'px';
    requestAnimationFrame(() => m.classList.add('on'));
    m.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a;
      if (a === 'dark') { const d = !isDark(); try { localStorage.setItem('amova.theme', d ? 'dark' : 'light'); } catch (x) {} if (typeof applyTheme === 'function') applyTheme(); else document.documentElement.setAttribute('data-theme', d ? 'dark' : 'light'); b.setAttribute('aria-checked', String(isDark())); return; }
      close();
      if (a === 'sign') return typeof signInSheet === 'function' ? signInSheet('account') : goTab();
      if (a === 'set') return goTab('stb-account');
      if (a === 'int') return goTab('stb-int');
      if (a === 'help') return goTab('stb-help');
      if (a === 'fb') return typeof openFeedback === 'function' && openFeedback();
      if (a === 'lang') return langPop(); });
    setTimeout(() => m.querySelector('button')?.focus(), 50);
  }
  row.onclick = e => { e.stopPropagation(); open(row); };
  const rail = document.getElementById('gRail');
  if (rail) rail.addEventListener('click', e => { const g = e.target.closest('.gMe'); if (!g) return; e.stopPropagation(); e.preventDefault(); open(g); }, true);
  addEventListener('click', e => { if (menu && !e.target.closest('#acMenu')) close(); });
  addEventListener('keydown', e => { if (e.key === 'Escape') { close(); document.getElementById('langPop') && closeLang(); } });
  addEventListener('resize', close);
  // 3. the language pop-up
  function closeLang() { const p = document.getElementById('langPop'); if (!p) return; p.classList.remove('on'); setTimeout(() => p.remove(), 200); }
  function langPop() {
    const now = window.LANG || 'en', p = document.createElement('div'); p.id = 'langPop'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-modal', 'true'); p.setAttribute('aria-labelledby', 'lpH');
    p.innerHTML = `<div class="lp"><button class="lx" type="button" aria-label="Close">×</button><h2 id="lpH">Language</h2><p>Amova changes to the language you pick.</p><div class="lg" data-notr>`
      + LG.map(([k, n, f]) => `<button type="button" class="lb${k === now ? ' on' : ''}${f.length > 1 ? ' many' : ''}" data-lang="${k}" aria-pressed="${k === now}" lang="${k}"><span class="fl">${f.map(x => FL[x]).join('')}</span><b>${n}</b></button>`).join('')
      + `</div></div>`;
    document.body.appendChild(p); requestAnimationFrame(() => p.classList.add('on'));
    p.addEventListener('click', e => { if (e.target === p || e.target.closest('.lx')) return closeLang();
      const b = e.target.closest('[data-lang]'); if (!b) return; const k = b.dataset.lang; if (k === now) return closeLang();
      try { localStorage.setItem('amova_lang', k); } catch (x) {} try { track('lang:' + k); } catch (x) {} location.reload(); });
    setTimeout(() => p.querySelector('.lb.on, .lb')?.focus(), 60);
  }
  window.acMenuOpen = open; window.acLangPop = langPop;   // for checks
  // 4. AI assistants: a clean chat icon in place of the link icon
  const ai = () => document.querySelectorAll('#appsBox .prow .pic:not(.aiic)').forEach(p => { p.classList.add('aiic'); p.dataset.logo = ''; p.innerHTML = IC.chat; });
  new MutationObserver(ai).observe(document.body, { childList: true, subtree: true }); ai();
})();
"""


def convert(s):
    import json
    js = JS.replace('__FLAGS__', json.dumps(FLAG)).replace('__LANGS__', json.dumps(LANGS, ensure_ascii=False))
    if '</style>' not in s or '</body>' not in s:
        raise SystemExit('acctmenu: marker not found')
    i = s.index('</style>'); s = s[:i] + CSS + s[i:]
    i = s.rfind('</body>')
    return s[:i] + '<script>' + js + '</script>\n' + s[i:]

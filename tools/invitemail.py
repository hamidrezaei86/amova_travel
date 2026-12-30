"""Share > invite by email, Dec 30 2026 (live only once the owner has seen the pictures and said yes).

Owner's words: "when a user clicks on Share, a popup window appears and asks for email address of the user who want to invite him/her,
a customized message and send email. Also design an email template for this purpose to use."

- The Share button on the wallet's invite link opens this window: their email, a note, Send. Copy link stays where it was, and is here too.
- The server sends the email (server/invitemail.js: limits, one invitation per person, stop link). While the server says email is off
  (GET /me/invite has no `mail`), Share does what it did before: the device's own share menu.
- No borders or outlines, fills only; light, dark and glass; phone and desktop; all languages, right to left too."""
import json

I18N = {
 "Invite a friend": ["Inviter un proche", "Invitar a alguien", "دعوت از یک دوست", "دعوة صديق"],
 "We'll email them your invite link with your note.": ["Nous lui enverrons votre lien d'invitation avec votre mot.", "Le enviaremos tu enlace de invitación con tu nota.", "پیوند دعوت شما را همراه یادداشتتان برایش ایمیل می‌کنیم.", "سنرسل رابط دعوتك مع رسالتك بالبريد الإلكتروني."],
 "Their email": ["Son adresse e-mail", "Su correo", "ایمیل او", "البريد الإلكتروني للمدعو أو المدعوة"],
 "Your full name": ["Votre nom complet", "Tu nombre completo", "نام کامل شما", "اسمك الكامل"],
 "Your note": ["Votre mot", "Tu nota", "یادداشت شما", "رسالتك"],
 "Email language": ["Langue de l'e-mail", "Idioma del correo", "زبان ایمیل", "لغة الرسالة"],
 "Send invitation": ["Envoyer l'invitation", "Enviar invitación", "فرستادن دعوت‌نامه", "إرسال الدعوة"],
 "Sending…": ["Envoi…", "Enviando…", "در حال فرستادن…", "جارٍ الإرسال…"],
 "Invite people you know. They get one email with your name on it.": ["Invitez des personnes que vous connaissez. Elles reçoivent un seul e-mail, à votre nom.", "Invita a personas que conozcas. Recibirán un solo correo con tu nombre.", "کسانی را دعوت کنید که می‌شناسید. فقط یک ایمیل با نام شما می‌گیرند.", "ادعُ من تعرفهم. ستصلهم رسالة واحدة تحمل اسمك."],
 "Copy link instead": ["Copier plutôt le lien", "Mejor copiar el enlace", "به‌جایش پیوند را کپی کنید", "انسخ الرابط بدلًا من ذلك"],
 "More ways to share": ["Autres façons de partager", "Otras formas de compartir", "راه‌های دیگر", "طرق أخرى للمشاركة"],
 "Invitation sent": ["Invitation envoyée", "Invitación enviada", "دعوت‌نامه فرستاده شد", "أُرسلت الدعوة"],
 "It's on its way to": ["Elle est en route vers", "Va en camino a", "فرستاده شد به", "أُرسلت إلى"],
 "Invite someone else": ["Inviter quelqu'un d'autre", "Invitar a otra persona", "دعوت از یک نفر دیگر", "دعوة شخص آخر"],
 "Close": ["Fermer", "Cerrar", "بستن", "إغلاق"],
 "Link copied": ["Lien copié", "Enlace copiado", "پیوند کپی شد", "نُسخ الرابط"],
 "Please check this email address.": ["Vérifiez cette adresse e-mail.", "Revisa esta dirección de correo.", "این نشانی ایمیل را بررسی کنید.", "يرجى التحقق من عنوان البريد هذا."],
 "That's your own address.": ["C'est votre propre adresse.", "Esa es tu propia dirección.", "این نشانی خود شماست.", "هذا عنوانك أنت."],
 "Please add your first and last name. They'll see who invited them.": ["Indiquez votre prénom et votre nom. La personne verra qui l'invite.", "Añade tu nombre y apellido. Verá quién le invita.", "نام و نام خانوادگی‌تان را بنویسید تا بداند چه کسی دعوتش کرده است.", "أضف اسمك الأول واسم العائلة ليظهرا في الدعوة."],
 "Please leave out links and email addresses. Your invite link is already in the email.": ["Retirez les liens et adresses e-mail. Votre lien d'invitation est déjà dans l'e-mail.", "Quita los enlaces y correos. Tu enlace de invitación ya va en el mensaje.", "پیوند و نشانی ایمیل ننویسید. پیوند دعوت شما در ایمیل هست.", "يرجى حذف الروابط وعناوين البريد. رابط دعوتك موجود في الرسالة."],
 "We can't email an invitation to this address. You can copy your link and send it yourself.": ["Nous ne pouvons pas envoyer d'invitation à cette adresse. Vous pouvez copier votre lien et l'envoyer vous-même.", "No podemos enviar una invitación a esta dirección. Puedes copiar tu enlace y enviarlo tú.", "نمی‌توانیم به این نشانی دعوت‌نامه بفرستیم. می‌توانید پیوندتان را کپی کنید و خودتان بفرستید.", "لا يمكننا إرسال دعوة إلى هذا العنوان. يمكنك نسخ رابطك وإرساله بنفسك."],
 "You've sent all your invitations for today. You can still copy your link.": ["Vous avez envoyé toutes vos invitations du jour. Vous pouvez toujours copier votre lien.", "Ya enviaste todas tus invitaciones de hoy. Aún puedes copiar tu enlace.", "همهٔ دعوت‌نامه‌های امروزتان را فرستاده‌اید. هنوز می‌توانید پیوندتان را کپی کنید.", "أرسلت كل دعواتك لهذا اليوم. ما زال بإمكانك نسخ رابطك."],
 "You've sent all your invitations for this month. You can still copy your link.": ["Vous avez envoyé toutes vos invitations du mois. Vous pouvez toujours copier votre lien.", "Ya enviaste todas tus invitaciones de este mes. Aún puedes copiar tu enlace.", "همهٔ دعوت‌نامه‌های این ماهتان را فرستاده‌اید. هنوز می‌توانید پیوندتان را کپی کنید.", "أرسلت كل دعواتك لهذا الشهر. ما زال بإمكانك نسخ رابطك."],
 "Email invitations are full for today. Please try again tomorrow, or copy your link.": ["Le quota d'invitations par e-mail est atteint pour aujourd'hui. Réessayez demain ou copiez votre lien.", "Se acabaron las invitaciones por correo de hoy. Prueba mañana o copia tu enlace.", "ظرفیت دعوت‌نامه‌های ایمیلی امروز پر شده است. فردا دوباره امتحان کنید یا پیوندتان را کپی کنید.", "اكتمل عدد دعوات البريد لهذا اليوم. حاول غدًا أو انسخ رابطك."],
 "The invitation wasn't sent. Please try again in a moment, or copy your link.": ["L'invitation n'est pas partie. Réessayez dans un instant ou copiez votre lien.", "La invitación no se envió. Inténtalo en un momento o copia tu enlace.", "دعوت‌نامه فرستاده نشد. کمی بعد دوباره امتحان کنید یا پیوندتان را کپی کنید.", "لم تُرسل الدعوة. حاول بعد لحظات أو انسخ رابطك."],
 "We couldn't confirm that it was sent. To be safe, copy your link and send it yourself.": ["Nous n'avons pas pu confirmer l'envoi. Par sécurité, copiez votre lien et envoyez-le vous-même.", "No pudimos confirmar el envío. Por si acaso, copia tu enlace y envíalo tú.", "نتوانستیم فرستاده شدنش را تأیید کنیم. برای اطمینان پیوندتان را کپی کنید و خودتان بفرستید.", "لم نتمكن من تأكيد الإرسال. للاحتياط، انسخ رابطك وأرسله بنفسك."],
 "Please sign in again to send an invitation.": ["Reconnectez-vous pour envoyer une invitation.", "Vuelve a iniciar sesión para enviar una invitación.", "برای فرستادن دعوت‌نامه دوباره وارد شوید.", "يرجى تسجيل الدخول مرة أخرى لإرسال دعوة."],
}
NOTE = {
 "en": "I plan my trips with Amova Travel and thought of you. Have a look before your next one!",
 "fr": "Je prépare mes voyages avec Amova Travel et j'ai pensé à toi. Jettes-y un œil avant ton prochain départ !",
 "es": "Planifico mis viajes con Amova Travel y pensé en ti. ¡Échale un vistazo antes de tu próximo viaje!",
 "it": "Organizzo i miei viaggi con Amova Travel e ho pensato a te. Dacci un'occhiata prima del prossimo!",
 "ru": "Планирую поездки с Amova Travel – думаю, тебе тоже понравится. Загляни перед следующей!",
 "zh": "我用 Amova Travel 规划旅行，想到了你。下次出发前来看看吧！",
 "fa": "من سفرهایم را با Amova Travel برنامه‌ریزی می‌کنم و یاد تو افتادم. پیش از سفر بعدی‌ات نگاهی به آن بینداز!",
 "ar": "أخطط لرحلاتي مع Amova Travel وأحببت أن أشاركه معك. يستحق نظرة قبل رحلتك القادمة!",
}

CSS = r"""
/* ===== Share > invite by email ===== */
#invPop{position:fixed;inset:0;z-index:80;display:grid;place-items:center;padding:14px;overflow:auto;background:rgba(10,30,32,.5);opacity:0;transition:opacity .2s}
#invPop.on{opacity:1}
#invPop .ip{--i-ink:#0F4C52;--i-sub:#3F666A;--i-fill:#EAF3F0;--i-err:#A93B26;position:relative;width:min(440px,100%);padding:26px 24px 20px;border-radius:26px;background:#fffaf2;color:var(--i-ink);box-shadow:0 24px 60px rgba(10,30,32,.28);transform:translateY(10px);transition:transform .25s cubic-bezier(.2,.8,.2,1)}
#invPop.on .ip{transform:none}
html[data-theme="dark"] body:not(.nodark) #invPop{background:rgba(2,10,12,.66)}
html[data-theme="dark"] body:not(.nodark) #invPop .ip{--i-ink:#EAF4F2;--i-sub:#A9C2C1;--i-fill:#1E3A3F;--i-err:#FFB3A3;background:#13282c}
#invPop :is(h2,p,label,b,span){color:inherit}
#invPop h2{margin:0 40px 4px 0;font-size:23px;line-height:1.25;font-weight:800;letter-spacing:-.01em}
#invPop .isub{margin:0 0 20px;font-size:15px;line-height:1.5;color:var(--i-sub)}
#invPop .ix{position:absolute;top:18px;right:18px;width:34px;height:34px;padding:0;border:0;border-radius:50%;display:grid;place-items:center;background:var(--i-fill);color:var(--i-ink);cursor:pointer;transition:transform .2s}
#invPop .ix:hover{transform:scale(1.08)}
#invPop .ix svg{width:14px;height:14px}
#invPop .if{display:block;margin:0 0 14px}
#invPop .if>span{display:block;margin:0 0 6px;font-size:13.5px;font-weight:700}
#invPop .if :is(input,textarea){display:block;width:100%;margin:0;padding:13px 15px;border:0;border-radius:15px;background:var(--i-fill);color:var(--i-ink);font:inherit;font-size:16px;line-height:1.45;font-weight:500;box-shadow:none;outline:0}
#invPop .if textarea{min-height:104px;max-height:220px;resize:none}
html[data-theme] body:not(#_):not(#__) #invPop .ip :is(input,textarea)::placeholder{color:var(--i-sub)!important;opacity:.85}
#invPop .ierr{margin:10px 2px 0;font-size:13.5px;line-height:1.45;font-weight:600;color:var(--i-err)}
#invPop .ierr:empty{display:none}
#invPop .irow{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:-2px 2px 16px;font-size:13.5px;color:var(--i-sub)}
#invPop .irow label{display:flex;align-items:center;gap:8px}
#invPop .irow select{border:0;border-radius:10px;padding:7px 10px;background:var(--i-fill);color:var(--i-ink);font:inherit;font-size:13.5px;font-weight:700;cursor:pointer;outline:0;max-width:150px;box-shadow:none!important;-webkit-appearance:none;appearance:none}
#invPop .isel{position:relative;display:inline-flex}#invPop .isel select{padding-inline-end:30px}
#invPop .isel::after{content:"";position:absolute;top:50%;inset-inline-end:13px;width:6px;height:6px;margin-top:-5px;border-right:2px solid var(--i-ink);border-bottom:2px solid var(--i-ink);transform:rotate(45deg);pointer-events:none}
#invPop .icnt{font-variant-numeric:tabular-nums}
#invPop .igo{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;min-height:52px;border:0;border-radius:999px;background:#C2503A;color:#fff;font:inherit;font-size:16px;font-weight:800;cursor:pointer;transition:transform .2s,background-color .2s}
@media (hover:hover){#invPop .igo:hover{transform:scale(1.015);background:#b0462f}}
@media (max-width:600px){#invPop .igo{min-height:46px;font-size:15px}}
#invPop .igo[aria-busy="true"]{pointer-events:none;background:#b0462f}
#invPop .ispin{width:17px;height:17px;border-radius:50%;background:conic-gradient(#fff,rgba(255,255,255,.15));-webkit-mask:radial-gradient(circle,transparent 5.5px,#000 6px);mask:radial-gradient(circle,transparent 5.5px,#000 6px);animation:ispin .8s linear infinite}
@keyframes ispin{to{transform:rotate(1turn)}}
#invPop .ifoot{margin:12px 6px 0;text-align:center;font-size:13px;line-height:1.5;color:var(--i-sub)}
#invPop .ialt{display:flex;flex-wrap:wrap;justify-content:center;gap:4px 8px;margin:10px 0 0}
#invPop .ialt button,#invPop .idone .isec{border:0;border-radius:999px;padding:10px 14px;background:none;color:var(--i-ink);font:inherit;font-size:14px;font-weight:700;cursor:pointer;transition:background-color .15s}
#invPop .ialt button:hover,#invPop .idone .isec:hover{background:var(--i-fill)}
#invPop .idone{padding:14px 0 4px;text-align:center}
#invPop .idone h2{margin:18px 0 6px}
#invPop .idone .isub b{display:block;word-break:break-word;color:var(--i-ink)}
#invPop .itick{width:72px;height:72px;margin:0 auto;border-radius:50%;display:grid;place-items:center;background:#1B9C94;color:#fff}
#invPop .itick svg{width:34px;height:34px}
#invPop .itick path{stroke-dasharray:30;stroke-dashoffset:30;animation:itick .45s .12s ease-out forwards}
@keyframes itick{to{stroke-dashoffset:0}}
#invPop .idone .isec{margin-top:8px}
#invPop :is(input,textarea,select,button):focus-visible{box-shadow:0 0 0 3px rgba(27,156,148,.45)!important;outline:0!important}
[dir="rtl"] #invPop h2{margin:0 0 4px 40px}[dir="rtl"] #invPop .ix{right:auto;left:18px}[dir="rtl"] #invPop .idone h2,#invPop .idone h2{margin:18px 0 6px}
#invPop input[type="email"]{direction:ltr}[dir="rtl"] #invPop input[type="email"]{text-align:right}
/* the glass look and the generated dark theme restyle every field and button: these keep the window's own fills */
html[data-theme] body:not(#_):not(#__) #invPop .ip :is(input,textarea,select){background:var(--i-fill)!important;color:var(--i-ink)!important;border:0!important}
html[data-theme] body:not(#_):not(#__) #invPop .ip .igo{background:#C2503A!important;color:#fff!important}
html[data-theme] body:not(#_):not(#__) #invPop .ip .igo *{color:#fff!important}
@media (max-width:480px){#invPop .ip{padding:24px 18px 16px;border-radius:24px}#invPop .if textarea{min-height:92px}}
@media (prefers-reduced-motion:reduce){#invPop,#invPop .ip,#invPop .igo,#invPop .ix{transition:none}#invPop .itick path{animation:none;stroke-dashoffset:0}#invPop .igo:hover,#invPop .ix:hover{transform:none}}
"""

JS = r"""
/* ===== Share > invite by email (server: /me/invite/email) ===== */
(function () {
  if (typeof I18N === 'object') Object.assign(I18N, __I18N__);
  const NOTE = __NOTE__, MAX = 500, X = '<svg viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M2 2l10 10M12 2L2 12"/></svg>';
  const NAMES = { en: 'English', fr: 'Français', es: 'Español', it: 'Italiano', ru: 'Русский', zh: '简体中文', fa: 'فارسی', ar: 'العربية' }, site = () => (NAMES[window.LANG || (typeof LANG === 'string' ? LANG : 'en')] ? (window.LANG || LANG) : 'en');
  const WHY = { email: 'Please check this email address.', self: "That's your own address.", name: "Please add your first and last name. They'll see who invited them.", link: 'Please leave out links and email addresses. Your invite link is already in the email.',
    taken: "We can't email an invitation to this address. You can copy your link and send it yourself.", day: "You've sent all your invitations for today. You can still copy your link.", month: "You've sent all your invitations for this month. You can still copy your link.",
    busy: 'Email invitations are full for today. Please try again tomorrow, or copy your link.', unsure: "We couldn't confirm that it was sent. To be safe, copy your link and send it yourself.", signin: 'Please sign in again to send an invitation.', send: "The invitation wasn't sent. Please try again in a moment, or copy your link." };
  const FIELD = { email: 'ipTo', self: 'ipTo', taken: 'ipTo', name: 'ipName', link: 'ipNote' };
  let pop = null, back = null, d = null, draft = null, whose = '', busy = false;   // draft: what was typed stays if the window is closed by mistake
  const $i = id => pop && pop.querySelector('#' + id);
  function close() { if (!pop || busy) return; const p = pop; pop = null; p.classList.remove('on'); setTimeout(() => p.remove(), 200); removeEventListener('keydown', keys, true); if (back && document.contains(back)) back.focus({ preventScroll: true }); }
  function keys(e) { if (!pop) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
    if (e.key !== 'Tab') return; const f = [...pop.querySelectorAll('button,input,textarea,select')].filter(x => !x.disabled && x.offsetParent !== null); if (!f.length) return;
    const a = document.activeElement, i = f.indexOf(a); if (i < 0 || (e.shiftKey && i === 0) || (!e.shiftKey && i === f.length - 1)) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } }
  async function copy() { let ok = false; try { await navigator.clipboard.writeText(d.link); ok = true; } catch (e) { try { const a = document.createElement('textarea'); a.value = d.link; a.setAttribute('readonly', ''); a.style.cssText = 'position:fixed;opacity:0;top:0'; pop.appendChild(a); a.select(); ok = document.execCommand('copy'); a.remove(); } catch (x) {} }
    if (ok) { try { toast('Link copied'); } catch (e) {} } else prompt('Copy this link', d.link); }
  function say(id, m) { pop.querySelectorAll('.ierr').forEach(x => { x.textContent = ''; }); pop.querySelectorAll('[aria-invalid]').forEach(x => { x.removeAttribute('aria-invalid'); });
    if (!m) return; const f = $i(id), box = $i((id || 'ipForm') + 'E') || $i('ipFormE'); box.textContent = m; if (f) { f.setAttribute('aria-invalid', 'true'); f.focus(); } }
  const box = html => { const c = pop.querySelector('.ip'); c.innerHTML = `<button type="button" class="ix" data-ix aria-label="Close">${X}</button>` + html; };
  function form() {
    const lang = draft?.lang || site(), note = draft?.note ?? NOTE[lang];
    box(`<h2 id="ipT">Invite a friend</h2><p class="isub">We'll email them your invite link with your note.</p>
      <form novalidate><label class="if"><span>Their email</span><input id="ipTo" type="email" inputmode="email" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="200" placeholder="name@example.com" aria-describedby="ipToE"><span class="ierr" id="ipToE" role="alert"></span></label>
      ${d.from ? '' : '<label class="if"><span>Your full name</span><input id="ipName" type="text" autocomplete="name" maxlength="60" aria-describedby="ipNameE"><span class="ierr" id="ipNameE" role="alert"></span></label>'}
      <label class="if"><span>Your note</span><textarea id="ipNote" rows="4" maxlength="${MAX}" dir="auto" aria-describedby="ipNoteE"></textarea><span class="ierr" id="ipNoteE" role="alert"></span></label>
      <div class="irow"><label><span>Email language</span><span class="isel"><select id="ipLang" data-notr>${Object.entries(NAMES).map(([k, v]) => `<option value="${k}"${k === lang ? ' selected' : ''}>${v}</option>`).join('')}</select></span></label><span class="icnt" id="ipCnt" data-notr dir="ltr"></span></div>
      <button class="igo" type="submit"><span>Send invitation</span></button><p class="ierr" id="ipFormE" role="alert" style="text-align:center"></p></form>
      <p class="ifoot">Invite people you know. They get one email with your name on it.</p>
      <div class="ialt"><button type="button" data-ic>Copy link instead</button>${navigator.share ? '<button type="button" data-is>More ways to share</button>' : ''}</div>`);
    const to = $i('ipTo'), nt = $i('ipNote'), lg = $i('ipLang'), nm = $i('ipName'), cnt = () => { const n = nt.value.length; $i('ipCnt').textContent = n > MAX - 120 ? n + ' / ' + MAX : ''; };
    to.value = draft?.to || ''; nt.value = note; if (nm) nm.value = draft?.name || ''; cnt();
    const keep = () => { draft = { to: to.value, note: nt.value, lang: lg.value, name: nm ? nm.value : '' }; };
    nt.addEventListener('input', () => { cnt(); keep(); }); to.addEventListener('input', keep); nm && nm.addEventListener('input', keep);
    lg.addEventListener('change', () => { if (Object.values(NOTE).includes(nt.value)) { nt.value = NOTE[lg.value]; cnt(); } keep(); });   // an untouched note follows the language picked
    pop.querySelector('form').addEventListener('submit', e => { e.preventDefault(); send(); });
    setTimeout(() => to.focus({ preventScroll: true }), 80);
  }
  async function send() {
    if (busy) return; const to = $i('ipTo').value.trim(), note = $i('ipNote').value.trim(), nm = $i('ipName'), name = nm ? nm.value.trim() : ''; say();
    if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]{2,}$/.test(to)) return say('ipTo', WHY.email);
    if (nm && name.split(/\s+/).filter(Boolean).length < 2 && !/^[\u4e00-\u9fff]{2,}$/.test(name)) return say('ipName', WHY.name);
    const go = pop.querySelector('.igo'), here = pop; busy = true; go.setAttribute('aria-busy', 'true'); go.innerHTML = '<i class="ispin" aria-hidden="true"></i><span>Sending…</span>';
    let why = 'unsure', ok = false;
    try { const r = await apiFetch('/me/invite/email', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: to, note, name, lang: $i('ipLang').value }) }, 20000), j = await r.json().catch(() => ({})); ok = r.ok && j.ok; why = r.status === 401 ? 'signin' : WHY[j.why] ? j.why : 'send'; } catch (e) {}
    busy = false; if (pop !== here) return;
    if (ok) { draft = { ...(draft || {}), to: '' }; try { track('invite:email'); } catch (e) {} return done(to); }
    go.removeAttribute('aria-busy'); go.innerHTML = '<span>Send invitation</span>'; say(FIELD[why] && $i(FIELD[why]) ? FIELD[why] : 'ipForm', WHY[why]);
  }
  function done(to) {
    box(`<div class="idone" role="status"><div class="itick"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.6 4.6L19 7.5"/></svg></div>
      <h2 id="ipT">Invitation sent</h2><p class="isub"><span>It's on its way to</span> <b data-notr dir="ltr">${esc(to)}</b></p>
      <button class="igo" type="button" data-ix><span>Done</span></button><button class="isec" type="button" data-again>Invite someone else</button></div>`);
    pop.querySelector('.igo').focus({ preventScroll: true });
  }
  window.openInviteMail = data => { if (pop || !data?.link) return; d = data; back = document.activeElement; const who = cloudSess(); if (whose !== who) { draft = null; whose = who; } const p = document.createElement('div'); p.id = 'invPop'; p.innerHTML = '<div class="ip" role="dialog" aria-modal="true" aria-labelledby="ipT"></div>'; document.body.appendChild(p); pop = p; form();
    let down = null; p.addEventListener('pointerdown', e => { down = e.target; });
    p.addEventListener('click', e => { const b = e.target.closest('button'); if (e.target === p && down === p) return close(); if (!b) return;
      if (b.hasAttribute('data-ix')) close(); else if (b.hasAttribute('data-ic')) copy(); else if (b.hasAttribute('data-again')) form();
      else if (b.hasAttribute('data-is')) navigator.share({ title: 'Amova Travel', text: 'Plan your trip day by day with Amova Travel', url: d.link }).catch(() => {}); });
    addEventListener('keydown', keys, true); requestAnimationFrame(() => requestAnimationFrame(() => p.classList.add('on'))); };
})();
"""


def convert(s):
    assert '</style>' in s and '</body>' in s
    assert 'data-walshare' in s, 'invite by email: the wallet comes first'
    s = s.replace('</style>', CSS + '\n</style>', 1)
    i = s.rindex('</body>')
    js = JS.replace('__I18N__', json.dumps(I18N, ensure_ascii=False)).replace('__NOTE__', json.dumps(NOTE, ensure_ascii=False))
    return s[:i] + '<script>' + js + '</script>\n' + s[i:]

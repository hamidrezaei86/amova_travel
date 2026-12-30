// Share > invite by email (Dec 30 2026, owner: "when a user clicks on Share, a popup window appears and asks for email address of the user who want to
// invite him/her, a customized message and send email. Also design an email template for this purpose to use.")
// A signed-in person sends one invitation, from Amova Travel, with their own note and their own invite link.
// Canada's anti-spam law (CRTC guidance on referrals): one message only, the full name of the person who referred, a line saying it follows a referral,
// who is sending, a mailing address, and a way to stop. So: one invitation per address, INVITE_POSTAL must be filled in, and every email carries a stop link.
// The invited person's address is never stored. Storage (KV) holds only a keyed hash of it:
//   ima:<hash> = { at } invited once, never again, or { x } asked us to stop. If SESSION_KEY is ever changed, these stop matching: carry the old key over for this hash.
//   imu:<uid>  = [times of this account's invitations in the last 30 days] (kept when the account is deleted, so deleting doesn't reset the limit; it expires by itself)
//   imd:<day>  = invitations sent by everyone that day
import { esc, SITE } from './emails.js';

export const INVITE_POSTAL = '1500 Fern Street, North Vancouver, BC V7J 0E6, Canada';   // the mailing address shown in the email, the same one as in emails.js (owner's choice, Dec 29). EMPTY = the whole feature is off (the app then keeps the plain Share).
export const IM = { day: 5, month: 20, all: 40, monthMail: 2400, note: 500 };   // per account per 24 hours and per 30 days; everyone per day (Resend's free plan: 100 a day, 3,000 a month, shared with welcome and launch emails); invitations stop once this many emails of any kind went out in the month
export const imOn = env => !!(env.INVITE_POSTAL_TEST || INVITE_POSTAL) && env.INVITE_MAIL !== 'off' && !!env.RESEND_KEY;   // INVITE_MAIL=off in the Cloudflare dashboard stops it at once
export const LANGS = ['en', 'fr', 'es', 'it', 'ru', 'zh', 'fa', 'ar'];

const JUNK = /[\u0000-\u0009\u000B-\u001F\u007F-\u009F\u00AD\u034F\u061C\u180E\u200B\u200E\u200F\u202A-\u202E\u2060-\u2069\uFEFF\u{E0000}-\u{E007F}]/gu;   // control, direction and invisible characters (never the zero-width joiners Farsi and emoji need)
export const tidy = (t, n) => [...String(t ?? '').normalize('NFKC').replace(/\r\n?/g, '\n').replace(JUNK, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim()].slice(0, n).join('');
const TLD = 'com|net|org|io|co|app|ai|dev|info|biz|xyz|top|shop|site|online|store|link|click|live|club|travel|ru|cn|ly|gl|gg|ca|uk|de|fr|eu|ir|ae|us|page|web|cc|tk', END = '(?![\\p{L}\\p{N}])';
const L1 = new RegExp(`https?:|hxxp|(?<![\\p{L}\\p{N}])www\\.|://|[^\\s@]@[^\\s@]+\\.|[\\p{L}\\p{N}-]{2,}\\s[.。]\\s?(?:${TLD})${END}`, 'iu'), L2 = new RegExp(`[\\p{L}\\p{N}-]{2,}[.。](?:${TLD})${END}`, 'giu'), L3 = /[\p{L}\p{N}-][.。]\p{L}{2,}\//gu;
const sentence = m => /[.。]\p{Lu}\p{Ll}/u.test(m);   // "Nice.Then", "great.Top": a missing space, not a web address (flat() below still keeps it from becoming a link)
export const hasLink = t => { const v = String(t || '').normalize('NFKC').replace(/[\p{Cf}\p{M}]/gu, ''); return L1.test(v) || [...v.matchAll(L2), ...v.matchAll(L3)].some(m => !sentence(m[0])); };
const flat = t => String(t).replace(/([.。@])(?=[^\s.])/gu, (m, d, i, all) => /\d/.test(all[i - 1] || '') && /\d/.test(all[i + 1] || '') ? m : d + '\u200B');   // mail apps turn "word.word" into a link by themselves; an invisible gap stops that (9.30 stays as it is)
export function fullName(n) {   // the inviter's name as it may appear in someone else's inbox, or '' when it can't be used
  const v = tidy(n, 80).replace(/\s+/g, ' '); return !v || v.length > 60 || /amova/i.test(v) || hasLink(v) || /[@<>{}[\]\\/|"=]/.test(v) || (v.match(/\d/g) || []).length > 4 || !/\p{L}/u.test(v) || (v.split(' ').length < 2 && !/^[\u4e00-\u9fff]{2,}$/.test(v)) ? '' : v; }   // a Chinese name is written with no space
export function cleanEmail(e) {   // one plain address, or ''
  const v = String(e ?? '').trim().toLowerCase(); if (v.length > 200) return '';
  const m = /^([a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64})@((?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9])$/.exec(v); return !m || /^\.|\.\.|\.$/.test(m[1]) ? '' : v; }
const ROLE = /^(no-?reply|do-?not-?reply|postmaster|abuse|mailer-daemon|spam|unsubscribe|hostmaster|webmaster|root|security)(\+.*)?@/;
export const sameBox = e => { let [u, d] = e.split('@'); u = u.split('+')[0]; if (d === 'googlemail.com') d = 'gmail.com'; if (d === 'gmail.com') u = u.replace(/\./g, ''); return u + '@' + d; };   // a+b@x.com and a@x.com reach one person, so they count as one
export async function domainOk(e) {   // does the part after @ take mail? Only the domain is looked up. When the lookup itself fails, let it through.
  try { const q = async type => (await (await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(e.split('@')[1])}&type=${type}`, { headers: { Accept: 'application/dns-json' }, signal: AbortSignal.timeout(3000) })).json());
    const mx = await q('MX'); if (mx.Status === 3) return false; const rows = (mx.Answer || []).filter(a => a.type === 15); if (rows.length) return !rows.every(a => /^\d+\s+\.?$/.test(a.data)); if (mx.Status !== 0) return true;
    const a = await q('A'); return a.Status !== 0 || (a.Answer || []).some(x => x.type === 1); } catch (x) { return true; } }

// ---- the email ----
const T = {
  en: { s: n => `${n} invited you to Amova Travel`, pre: 'Plan the whole trip in one place, with your own AI.', tag: 'Invitation', h: n => `${n} invited you to Amova Travel`, from: 'From', to: 'To', you: 'You', note: f => `A note from ${f}`,
    p: 'Amova Travel plans the whole trip in one place: where to stay, what to see, and every day in a sensible order. It also works with your own AI.', cta: 'Start planning',
    why: n => `You got this email because ${n} gave us your address to invite you to Amova Travel. It is the only invitation we will send you, and we don't add your address to any mailing list.`,
    who: (n, stop) => `Don't know ${n}? You can ignore this email, or ${stop}.`, stop: 'stop all invitations', stopT: 'Stop all invitations', rep: f => `Replies go to Amova's support team, not to ${f}.`, by: 'Amova Travel is made by Amova Solutions Inc.', priv: 'Privacy',
    pg: ['Stop invitations?', 'We will never send an Amova Travel invitation to this email address again, whoever asks us to.', 'Stop invitations', 'Done', 'No more Amova Travel invitations will be sent to this email address.', 'This link is not complete', 'Please open the link in the email again, or write to support@amovatravel.com and we will do it for you.', 'Go to Amova Travel', "That didn't work"] },
  fr: { s: n => `${n} vous invite sur Amova Travel`, pre: 'Tout le voyage au même endroit, avec votre propre IA.', tag: 'Invitation', h: n => `${n} vous invite sur Amova Travel`, from: 'De', to: 'À', you: 'Vous', note: f => `Un mot de ${f}`,
    p: "Amova Travel prépare tout le voyage au même endroit : où dormir, quoi voir, et chaque journée dans un ordre logique. L'application fonctionne aussi avec votre propre IA.", cta: 'Préparer un voyage',
    why: n => `Vous recevez cet e-mail parce que ${n} nous a donné votre adresse pour vous inviter sur Amova Travel. C'est la seule invitation que nous vous enverrons, et votre adresse n'est ajoutée à aucune liste de diffusion.`,
    who: (n, stop) => `Vous ne connaissez pas ${n} ? Ignorez cet e-mail, ou ${stop}.`, stop: 'refusez toute invitation', stopT: 'Refuser toute invitation', rep: f => `Les réponses arrivent à l'équipe d'assistance d'Amova, pas à ${f}.`, by: 'Amova Travel est créé par Amova Solutions Inc.', priv: 'Confidentialité',
    pg: ['Ne plus recevoir d\'invitations ?', "Nous n'enverrons plus jamais d'invitation Amova Travel à cette adresse, quelle que soit la personne qui le demande.", 'Ne plus recevoir', "C'est fait", "Plus aucune invitation Amova Travel ne sera envoyée à cette adresse.", 'Ce lien est incomplet', "Ouvrez à nouveau le lien reçu par e-mail, ou écrivez à support@amovatravel.com et nous le ferons pour vous.", 'Aller sur Amova Travel', "Cela n'a pas fonctionné"] },
  es: { s: n => `${n} te invita a Amova Travel`, pre: 'Todo el viaje en un solo lugar, con tu propia IA.', tag: 'Invitación', h: n => `${n} te invita a Amova Travel`, from: 'De', to: 'Para', you: 'Ti', note: f => `Una nota de ${f}`,
    p: 'Amova Travel planifica todo el viaje en un solo lugar: dónde alojarte, qué ver y cada día en un orden lógico. También funciona con tu propia IA.', cta: 'Empezar a planificar',
    why: n => `Recibes este correo porque ${n} nos dio tu dirección para invitarte a Amova Travel. Es la única invitación que te enviaremos y no añadimos tu dirección a ninguna lista de correo.`,
    who: (n, stop) => `¿No conoces a ${n}? Puedes ignorar este correo o ${stop}.`, stop: 'rechazar todas las invitaciones', stopT: 'Rechazar todas las invitaciones', rep: f => `Las respuestas llegan al equipo de soporte de Amova, no a ${f}.`, by: 'Amova Travel es un producto de Amova Solutions Inc.', priv: 'Privacidad',
    pg: ['¿No recibir más invitaciones?', 'No volveremos a enviar una invitación de Amova Travel a esta dirección, la pida quien la pida.', 'No recibir más', 'Listo', 'No se enviarán más invitaciones de Amova Travel a esta dirección.', 'Este enlace está incompleto', 'Abre de nuevo el enlace del correo, o escribe a support@amovatravel.com y lo haremos por ti.', 'Ir a Amova Travel', 'No ha funcionado'] },
  fa: { s: n => `${n} شما را به Amova Travel دعوت کرده است`, pre: 'همهٔ سفر در یک جا، با هوش مصنوعی خودتان.', tag: 'دعوت‌نامه', h: n => `${n} شما را به Amova Travel دعوت کرده است`, from: 'از طرف', to: 'برای', you: 'شما', note: f => `یادداشت ${f}`,
    p: 'Amova Travel همهٔ سفر را در یک جا برنامه‌ریزی می‌کند: کجا بمانید، چه ببینید و هر روز با ترتیبی منطقی. با هوش مصنوعی خودتان هم کار می‌کند.', cta: 'شروع برنامه‌ریزی',
    why: n => `این ایمیل را گرفته‌اید چون ${n} نشانی شما را برای دعوت به Amova Travel به ما داده است. این تنها دعوت‌نامه‌ای است که برایتان می‌فرستیم و نشانی شما را به هیچ فهرست ایمیلی اضافه نمی‌کنیم.`,
    who: (n, stop) => `${n} را نمی‌شناسید؟ این ایمیل را نادیده بگیرید یا ${stop}.`, stop: 'همهٔ دعوت‌نامه‌ها را متوقف کنید', stopT: 'توقف همهٔ دعوت‌نامه‌ها', rep: f => `پاسخ‌ها به پشتیبانی Amova می‌رسد، نه به ${f}.`, by: 'سازندهٔ Amova Travel: Amova Solutions Inc.\u200E', priv: 'حریم خصوصی',
    pg: ['دعوت‌نامه‌ها متوقف شود؟', 'دیگر هرگز دعوت‌نامهٔ Amova Travel به این نشانی نمی‌فرستیم، هر کسی هم که بخواهد.', 'توقف دعوت‌نامه‌ها', 'انجام شد', 'دیگر هیچ دعوت‌نامه‌ای از Amova Travel به این نشانی فرستاده نمی‌شود.', 'این پیوند کامل نیست', 'پیوند داخل ایمیل را دوباره باز کنید، یا به support@amovatravel.com بنویسید تا برایتان انجام دهیم.', 'رفتن به Amova Travel', 'انجام نشد'] },
  ar: { s: n => `دعوة من ${n} إلى Amova Travel`, pre: 'الرحلة كلها في مكان واحد، مع ذكائك الاصطناعي.', tag: 'دعوة', h: n => `دعوة من ${n} إلى Amova Travel`, from: 'من', to: 'إلى', you: 'أنت', note: f => `رسالة من ${f}`,
    p: 'يخطط Amova Travel للرحلة كلها في مكان واحد: أين تقيم، وماذا تزور، وكل يوم بترتيب منطقي. ويعمل أيضًا مع مساعد الذكاء الاصطناعي الخاص بك.', cta: 'ابدأ التخطيط',
    why: n => `وصلتك هذه الرسالة لأننا تلقّينا عنوانك من ${n} لدعوتك إلى Amova Travel. هذه هي الدعوة الوحيدة التي سنرسلها إليك، ولا نضيف عنوانك إلى أي قائمة بريدية.`,
    who: (n, stop) => `لا تعرف ${n}؟ يمكنك تجاهل هذه الرسالة أو ${stop}.`, stop: 'إيقاف كل الدعوات', stopT: 'إيقاف كل الدعوات', rep: f => `تصل الردود إلى فريق دعم Amova، وليس إلى ${f}.`, by: 'مطوّر Amova Travel: Amova Solutions Inc.\u200E', priv: 'الخصوصية',
    pg: ['إيقاف الدعوات؟', 'لن نرسل أي دعوة من Amova Travel إلى هذا العنوان مرة أخرى، أيًا كان من يطلب ذلك.', 'إيقاف الدعوات', 'تم', 'لن تُرسل أي دعوات أخرى من Amova Travel إلى هذا العنوان.', 'هذا الرابط غير مكتمل', 'افتح الرابط في الرسالة مرة أخرى، أو اكتب إلى support@amovatravel.com وسنقوم بذلك نيابة عنك.', 'الانتقال إلى Amova Travel', 'لم ينجح ذلك'] },
  it: { s: n => `${n} ti invita su Amova Travel`, pre: 'Tutto il viaggio in un unico posto, con la tua IA.', tag: 'Invito', h: n => `${n} ti invita su Amova Travel`, from: 'Da', to: 'Per', you: 'Te', note: f => `Un messaggio di ${f}`,
    p: 'Amova Travel organizza tutto il viaggio in un unico posto: dove dormire, cosa vedere e in che ordine, giorno per giorno. Funziona anche con la tua IA.', cta: 'Inizia a organizzare',
    why: n => `Hai ricevuto questa email perché ${n} ci ha dato il tuo indirizzo per invitarti su Amova Travel. È l'unico invito che ti invieremo e non aggiungiamo il tuo indirizzo a nessuna mailing list.`,
    who: (n, stop) => `Non conosci ${n}? Puoi ignorare questa email oppure ${stop}.`, stop: 'bloccare tutti gli inviti', stopT: 'Blocca tutti gli inviti', rep: f => `Le risposte arrivano all'assistenza di Amova, non a ${f}.`, by: 'Amova Travel è realizzato da Amova Solutions Inc.', priv: 'Privacy',
    pg: ['Bloccare gli inviti?', 'Non invieremo mai più un invito di Amova Travel a questo indirizzo email, chiunque ce lo chieda.', 'Blocca gli inviti', 'Fatto', 'Non verranno più inviati inviti di Amova Travel a questo indirizzo email.', 'Questo link è incompleto', 'Apri di nuovo il link nell\'email, oppure scrivi a support@amovatravel.com e ci pensiamo noi.', 'Vai su Amova Travel', 'Non ha funzionato'] },
  ru: { s: n => `${n} приглашает вас в Amova Travel`, pre: 'Вся поездка в одном месте – и с вашим собственным ИИ.', tag: 'Приглашение', h: n => `${n} приглашает вас в Amova Travel`, from: 'От кого', to: 'Кому', you: 'Вам', note: f => `${f} пишет вам`,
    p: 'Amova Travel планирует всю поездку в одном месте: где остановиться, что посмотреть и как удобно выстроить каждый день. Работает и с вашим собственным ИИ.', cta: 'Начать планировать',
    why: n => `Вы получили это письмо, потому что ${n} приглашает вас в Amova Travel. Ваш адрес нам сообщил отправитель приглашения. Это единственное приглашение, которое мы вам отправим, и мы не добавляем ваш адрес ни в какие рассылки.`,
    who: (n, stop) => `Имя ${n} вам незнакомо? Просто не обращайте внимания на это письмо или ${stop}.`, stop: 'откажитесь от всех приглашений', stopT: 'Отказаться от всех приглашений', rep: f => `Ответы на это письмо получает служба поддержки Amova, а не ${f}.`, by: 'Amova Travel – продукт компании Amova Solutions Inc.', priv: 'Конфиденциальность',
    pg: ['Больше не присылать приглашения?', 'Мы больше никогда не отправим приглашение в Amova Travel на этот адрес, кто бы об этом ни попросил.', 'Не присылать', 'Готово', 'Приглашения в Amova Travel на этот адрес больше приходить не будут.', 'Ссылка неполная', 'Откройте ссылку из письма ещё раз или напишите на support@amovatravel.com – мы всё сделаем за вас.', 'Перейти в Amova Travel', 'Не получилось'] },
  zh: { s: n => `${n} 邀请你使用 Amova Travel`, pre: '整趟旅行一站式规划，还能搭配你自己的 AI。', tag: '邀请函', h: n => `${n} 邀请你使用 Amova Travel`, from: '邀请人', to: '受邀人', you: '你', note: f => `${f} 的留言`,
    p: '用 Amova Travel，整趟旅行都能在一个地方规划好：住哪里、看什么，每天的先后顺序也安排得合理顺路。你还可以搭配自己的 AI 使用。', cta: '开始规划',
    why: n => `你收到这封邮件，是因为 ${n} 向我们提供了你的邮箱地址，邀请你使用 Amova Travel。我们只会给你发送这一封邀请邮件，也不会把你的邮箱地址加入任何邮件列表。`,
    who: (n, stop) => `不认识 ${n}？可以忽略这封邮件，或者${stop}。`, stop: '拒收所有邀请', stopT: '拒收所有邀请', rep: f => `回复会发送给 Amova 客服团队，而不是 ${f}。`, by: 'Amova Travel 由 Amova Solutions Inc. 开发。', priv: '隐私',
    pg: ['不再接收邀请？', '今后无论谁想邀请你，我们都不会再向这个邮箱地址发送 Amova Travel 邀请。', '不再接收', '已完成', '以后不会再向这个邮箱地址发送 Amova Travel 邀请。', '这个链接不完整', '请重新打开邮件中的链接，或发邮件到 support@amovatravel.com，我们会帮你处理。', '前往 Amova Travel', '操作没有成功'] },
};
const first = n => { const w = n.split(' '); return /^(dr|mr|mrs|ms|mx|miss|prof|sir|eng|sr|sra|m|mme|دکتر|مهندس|د|م|أ)\.?$/i.test(w[0]) ? n : w[0]; };   // "Dr. Sam Rivera" stays whole
const FONT = "Manrope,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Tahoma,Helvetica,Arial,sans-serif";

export function inviteEmail({ name, note, link, stop, lang = 'en', postal = INVITE_POSTAL }) {
  const L = T[lang] || T.en, rtl = lang === 'fa' || lang === 'ar', dir = rtl ? 'rtl' : 'ltr', A = rtl ? 'right' : 'left', Z = rtl ? 'left' : 'right';
  const nm = flat(name), n = `<bdi>${esc(nm)}</bdi>`, f = `<bdi>${esc(flat(first(name)))}</bdi>`, body = flat(note || '');
  const cell = (k, v, al) => `<td class="im-w" align="${al}" style="vertical-align:top;font-size:15px;line-height:1.35;font-weight:700;color:#ffffff"><span class="im-w" style="display:block;font-size:12px;font-weight:600;color:#D9F1EE">${k}</span>${v}</td>`;
  const html = `<!doctype html><html lang="${lang}" dir="${dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><meta name="format-detection" content="telephone=no,date=no,address=no,email=no,url=no"><title>${esc(L.s(nm))}</title>
<style>:root{color-scheme:light dark;supported-color-schemes:light dark}
@media (max-width:480px){.im-p{padding-left:22px!important;padding-right:22px!important}.im-h{font-size:25px!important}}
@media (prefers-color-scheme:dark){.im-bg{background:#0C1E21!important}.im-card{background:#13282C!important}.im-note{background:#1B383C!important}.im-t{color:#EAF4F2!important}.im-s,.im-s a{color:#A9C2C1!important}.im-notch{background:#0C1E21!important}.im-top{background:#0F625D!important}.im-w{color:#ffffff!important}.im-b{background:#C2503A!important}}</style></head>
<body class="im-bg" style="margin:0;padding:0;background:#FBF5EC;font-family:${FONT};-webkit-font-smoothing:antialiased">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(L.pre)}&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;</div>
<table role="presentation" class="im-bg" width="100%" cellpadding="0" cellspacing="0" dir="${dir}" style="background:#FBF5EC"><tr><td align="center" style="padding:28px 14px 34px">
<table role="presentation" class="im-card" width="100%" cellpadding="0" cellspacing="0" style="max-width:540px;background:#ffffff;border-radius:26px;overflow:hidden">
<tr><td class="im-top im-p" bgcolor="#127A74" style="background:#127A74;padding:24px 32px 20px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td align="${A}" style="vertical-align:middle;white-space:nowrap"><span dir="ltr"><img src="${SITE}/amova-icon-180.png?v=compass-o" width="34" height="34" alt="" style="display:inline-block;vertical-align:middle;border:0;border-radius:10px"><span class="im-w" style="display:inline-block;vertical-align:middle;margin-left:10px;font-size:18px;font-weight:800;color:#ffffff;letter-spacing:-.2px">Amova Travel</span></span></td>
<td align="${Z}" class="im-w" style="vertical-align:middle;font-size:13px;font-weight:700;color:#ffffff">${L.tag}</td></tr></table>
<h1 class="im-w im-h" style="margin:26px 0 24px;font-size:29px;line-height:1.22;font-weight:800;color:#ffffff;letter-spacing:-.4px;text-align:${A}">${L.h(n).replace('Amova Travel', 'Amova&nbsp;Travel')}</h1>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${cell(L.from, n, A)}${cell(L.to, L.you, Z)}</tr></table>
</td></tr>
<tr><td class="im-top" bgcolor="#127A74" style="background:#127A74;padding:0;font-size:0;line-height:0">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td width="11" style="width:11px"><div class="im-notch" style="width:11px;height:22px;background:#FBF5EC;border-radius:${rtl ? '11px 0 0 11px' : '0 11px 11px 0'}"></div></td><td style="padding:0 8px"><div style="height:0;border-top:2px dashed #6DB5B0"></div></td><td width="11" style="width:11px"><div class="im-notch" style="width:11px;height:22px;background:#FBF5EC;border-radius:${rtl ? '0 11px 11px 0' : '11px 0 0 11px'}"></div></td></tr></table></td></tr>
<tr><td class="im-top" bgcolor="#127A74" style="background:#127A74;height:12px;font-size:0;line-height:12px">&nbsp;</td></tr>
<tr><td class="im-p" style="padding:28px 32px 34px;text-align:${A}">
${body ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px"><tr><td class="im-note" style="background:#EDF6F4;border-radius:18px;padding:18px 20px;text-align:${A}"><p class="im-s" style="margin:0 0 6px;font-size:13px;font-weight:700;color:#3F666A">${L.note(f)}</p><p class="im-t" dir="auto" style="margin:0;font-size:17px;line-height:1.55;color:#0F4C52;word-break:break-word">${esc(body).replace(/\n/g, '<br>')}</p></td></tr></table>` : ''}
<p class="im-t" style="margin:0 0 24px;font-size:16px;line-height:1.6;color:#0F4C52">${L.p}</p>
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td class="im-b" bgcolor="#C2503A" style="background:#C2503A;border-radius:999px"><a class="im-w" href="${esc(link)}" style="display:inline-block;padding:15px 30px;font-family:${FONT};font-size:16px;font-weight:800;color:#ffffff;text-decoration:none;border-radius:999px">${L.cta}</a></td></tr></table>
</td></tr></table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:540px"><tr><td class="im-s im-p" style="padding:22px 32px 0;font-size:12.5px;line-height:1.65;color:#4F6B6E;text-align:${A}">
<p style="margin:0 0 8px">${L.why(n)}</p>
<p style="margin:0 0 8px">${L.who(n, `<a href="${esc(stop)}" style="color:#0F6F69;font-weight:700">${L.stop}</a>`)} ${L.rep(f)}</p>
<p style="margin:0">${L.by}<br>${esc(postal)}<br><a href="mailto:support@amovatravel.com" style="color:#4F6B6E">support@amovatravel.com</a> &nbsp;·&nbsp; <a href="${SITE}/privacy.html" style="color:#4F6B6E">${L.priv}</a></p>
</td></tr></table>
</td></tr></table></body></html>`;
  const f0 = flat(first(name)), text = [L.h(nm), '', ...(body ? [L.note(f0) + ':', ...body.split('\n').map(x => '> ' + x), ''] : []), L.p, '', `${L.cta}: ${link}`, '', '--', L.why(nm), '', L.rep(f0), '', `${L.stopT}: ${stop}`, '', L.by, postal, `support@amovatravel.com · ${SITE}/privacy.html`].join('\n');
  return { subject: L.s(nm), html, text, tag: 'invite', headers: { 'List-Unsubscribe': `<${stop}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } };
}

// ---- the server's side. h = { sendMail, hash(text), refLink(), origin } from worker.js ----
const no = (status, why) => ({ status, body: { error: why, why } });
// Storage is slow to agree with itself, so each server copy also counts in memory: many requests at the same moment can't slip past the stored counts.
let MEM = { day: '', all: 0, by: new Map() };
export async function sendInvite(env, uid, me, b, h) {
  if (!imOn(env)) return no(503, 'off');
  if (!me) return no(401, 'signin');   // the account was deleted; its old session still looks valid
  const to = cleanEmail(b.email); if (!to || ROLE.test(to) || /@(.+\.)?amovatravel\.com$/.test(to)) return no(400, 'email');
  if (me.email && sameBox(to) === sameBox(String(me.email).trim().toLowerCase())) return no(400, 'self');
  const name = fullName(me.name) || fullName(b.name); if (!name) return no(400, 'name');
  if (String(b.note ?? '').length > IM.note + 200) return no(400, 'long');
  const note = tidy(b.note, IM.note); if (hasLink(note)) return no(400, 'link');
  if (!(await domainOk(to))) return no(400, 'email');
  const now = Date.now(), day = new Date(now).toISOString().slice(0, 10), id = await h.hash('im|' + sameBox(to)), kv = env.AMOVA, U = 'imu:' + uid, D = 'imd:' + day, A = 'ima:' + id, lang = LANGS.includes(b.lang) ? b.lang : 'en';
  const stop = await stopLink(h, id, lang), link = await h.refLink();
  const [u0, d0, m0, a0] = await Promise.all([kv.get(U), kv.get(D), kv.get('mail:' + day.slice(0, 7)), kv.get(A)]);
  if (MEM.day !== day) MEM = { day, all: 0, by: new Map([...MEM.by].map(([k, v]) => [k, v.filter(t => now - t < 864e5)]).filter(([, v]) => v.length)) };
  const mine = [...new Set([...JSON.parse(u0 || '[]'), ...(MEM.by.get(uid) || [])])].filter(t => now - t < 30 * 864e5).sort((x, y) => x - y), all = Math.max(+d0 || 0, MEM.all);
  if (mine.filter(t => now - t < 864e5).length >= IM.day) return no(429, 'day');
  if (mine.length >= IM.month) return no(429, 'month');
  if (all >= IM.all || +m0 >= IM.monthMail) return no(429, 'busy');
  if (a0) return no(409, 'taken');   // already invited, or asked us to stop: the answer never says which
  // take the place first, then send: a problem while counting can then never lead to a second email
  const mark = Math.max(now, (mine.at(-1) || 0) + 1), next = [...mine, mark]; MEM.all = all + 1; MEM.by.set(uid, next.filter(t => now - t < 864e5));
  const back = () => { MEM.all--; MEM.by.set(uid, (MEM.by.get(uid) || []).filter(t => t !== mark)); };
  const put = (k, v, ttl) => kv.put(k, v, ttl ? { expirationTtl: ttl } : undefined).then(() => true, () => false);
  if (!(await put(A, JSON.stringify({ at: now })))) { back(); return no(503, 'send'); }
  await Promise.all([put(U, JSON.stringify(next), 31 * 86400), put(D, String(all + 1), 3 * 86400)]);
  const ok = await h.sendMail(env, to, inviteEmail({ name, note, link, stop, lang, postal: env.INVITE_POSTAL_TEST || INVITE_POSTAL }), 'invmail:' + id);
  if (ok === null) return no(502, 'unsure');   // the connection dropped: it may have gone, so it counts as sent
  if (!ok) { back(); await Promise.all([kv.delete(A).catch(() => {}), put(U, JSON.stringify(mine), 31 * 86400), put(D, String(all), 3 * 86400)]); return no(502, 'send'); }
  return { status: 200, body: { ok: true, left: Math.max(0, IM.day - next.filter(t => now - t < 864e5).length) } };
}
const stopSig = async (h, id) => h.hash('im.stop.' + id);
const stopLink = async (h, id, lang) => `${h.origin}/invite-mail/stop?a=${id}&t=${await stopSig(h, id)}${lang === 'en' ? '' : '&l=' + lang}`;
const page = (L, lang, title, body, status = 200) => new Response(`<!doctype html><html lang="${lang}" dir="${lang === 'fa' || lang === 'ar' ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><meta name="referrer" content="no-referrer"><title>${esc(title)} · Amova Travel</title><link rel="icon" href="${SITE}/favicon.svg"><style>:root{color-scheme:light dark}*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#FBF5EC;color:#0F4C52;font:17px/1.6 ${FONT}}main{width:min(440px,calc(100vw - 32px));padding:36px 30px;border-radius:26px;background:#fff;text-align:center}img{width:56px;height:56px;border-radius:16px}h1{margin:14px 0 8px;font-size:25px;line-height:1.25}p{margin:0 0 22px;color:#3F666A}button{border:0;border-radius:999px;padding:15px 28px;background:#C2503A;color:#fff;font:inherit;font-weight:800;cursor:pointer}button:hover{background:#b0462f}button:focus-visible,a:focus-visible{outline:3px solid #1B9C94;outline-offset:3px}a{color:#0F6F69;font-weight:700}@media (prefers-color-scheme:dark){body{background:#0C1E21;color:#EAF4F2}main{background:#13282C}p{color:#A9C2C1}a{color:#8FDCD4}}</style></head><body><main><img src="${SITE}/amova-icon-180.png?v=compass-o" alt=""><h1>${esc(title)}</h1>${body}</main></body></html>`, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer' } });
export async function stopInvites(req, env, url, h) {   // opening the link only shows the page (mail scanners open links by themselves); the button, or the mail app's own unsubscribe, does it
  const lang = LANGS.includes(url.searchParams.get('l')) ? url.searchParams.get('l') : 'en', P = (T[lang] || T.en).pg, id = String(url.searchParams.get('a') || ''), home = `<p style="margin:0"><a href="${SITE}/">${P[7]}</a></p>`;
  if (!/^[\w-]{20,40}$/.test(id) || String(url.searchParams.get('t') || '') !== await stopSig(h, id)) return page(T, lang, P[5], `<p>${P[6]}</p>${home}`);
  if (req.method === 'POST') { try { if (!JSON.parse(await env.AMOVA.get('ima:' + id) || '{}').x) await env.AMOVA.put('ima:' + id, JSON.stringify({ x: Date.now() })); } catch (e) { return page(T, lang, P[8], `<p>${P[6]}</p>${home}`, 503); } return page(T, lang, P[3], `<p>${P[4]}</p>${home}`); }
  return page(T, lang, P[0], `<p>${P[1]}</p><form method="post"><button>${P[2]}</button></form>`);
}

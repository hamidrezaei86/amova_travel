// Amova Travel emails: one branded layout (midnight-and-gold, like the website) and every message the server sends.
// Each template returns { subject, html, text }; worker.js sends it through Resend with sendMail().
// Dynamic values are escaped here, so callers pass plain text (names, titles, notes), never HTML.

export const SITE = 'https://amovatravel.com';
export const PORTAL = 'https://billing.stripe.com/p/login/9B6aEXc7Ig1Ca1B3sc97G00';   // Stripe billing page: cancel, restart, update card, invoices
const C = { navy: '#0F4C52', ink: '#0F4C52', soft: '#5B7176', paper: '#FBF5EC', line: '#ECE3D6', teal: '#0F7A74', gold: '#EE6A50', goldInk: '#C2503A', mute: '#7B8C90' };   // Bento Pass palette (deep teal, coral, cream), Dec 22 2026
const FONT = "Inter,-apple-system,BlinkMacSystemFont,'SF Pro Text','Segoe UI',Roboto,Helvetica,Arial,sans-serif";
export const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const b = t => `<b style="color:${C.ink}">${esc(t)}</b>`;
export const fmtDate = ms => { try { return new Date(ms).toLocaleDateString('en-CA', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }); } catch (e) { return new Date(ms).toISOString().slice(0, 10); } };
export const fmtMoney = (amount, cur) => { const n = +amount || 0, c = String(cur || 'USD').toUpperCase(); try { return new Intl.NumberFormat('en-CA', { style: 'currency', currency: c, currencyDisplay: 'narrowSymbol' }).format(n) + ' ' + c; } catch (e) { return c + ' ' + n.toFixed(2); } };
// '2027-02-14' → 'February 14, 2027'; '2027-02-14T18:45' → 'February 14, 2027, 18:45' (local time as entered, no time zone shift)
export const fmtWhen = v => { const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}:\d{2}))?/.exec(String(v || '')); if (!m) return String(v || ''); return fmtDate(Date.UTC(+m[1], +m[2] - 1, +m[3])) + (m[4] ? ', ' + m[4] : ''); };
const hello = name => `Hello ${esc(String(name || '').trim().split(/\s+/)[0] || 'there')},`;

// ---- layout ----
// pre: inbox preview line · badge: small label in the header (Amova Pro, Amova Business) · eyebrow: gold line above the title
// lines: paragraphs (HTML, already escaped) · rows: [label, value] facts shown in a card · cta + link: one teal button
// after: paragraphs under the button · why: why this person got the email (footer)
export function layout({ pre, badge, eyebrow, title, lines = [], rows = [], cta, link, after = [], why }) {
  const p = l => `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#3d4766">${l}</p>`;
  const card = rows.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 18px;background:${C.paper};border:1px solid ${C.line};border-radius:12px">
${rows.map(([k, v], i) => `<tr><td style="padding:11px 16px;${i ? `border-top:1px solid ${C.line};` : ''}font-size:13px;color:${C.soft};white-space:nowrap;vertical-align:top">${esc(k)}</td><td align="right" style="padding:11px 16px;${i ? `border-top:1px solid ${C.line};` : ''}font-size:14px;color:${C.ink};font-weight:600;text-align:right">${v}</td></tr>`).join('\n')}
</table>` : '';
  const button = cta && link ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 10px"><tr><td style="border-radius:12px;background:${C.teal}"><a href="${esc(link)}" style="display:inline-block;padding:13px 24px;font-family:${FONT};font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:12px">${esc(cta)}</a></td></tr></table>
<p style="margin:0 0 18px;font-size:12px;line-height:1.5;color:${C.mute};word-break:break-all">Or open this link: <a href="${esc(link)}" style="color:${C.teal}">${esc(link)}</a></p>` : '';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:${C.paper};font-family:${FONT};color:${C.ink};-webkit-font-smoothing:antialiased">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(pre || title)}&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.paper};padding:28px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid ${C.line};border-radius:18px;overflow:hidden">
<tr><td style="background:${C.navy};padding:20px 28px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td style="vertical-align:middle;white-space:nowrap"><a href="${SITE}" style="text-decoration:none;white-space:nowrap"><img src="${SITE}/amova-icon-180.png?v=compass-o" width="36" height="36" alt="" style="display:inline-block;vertical-align:middle;border:0;border-radius:9px"><span style="display:inline-block;vertical-align:middle;margin-left:10px;font-size:23px;font-weight:800;color:#ffffff;letter-spacing:-.3px">Amova</span><span style="display:inline-block;vertical-align:middle;margin-left:5px;font-size:11px;font-weight:600;letter-spacing:2px;color:${C.gold};text-transform:lowercase">travel</span></a></td>
${badge ? `<td align="right" style="vertical-align:middle;padding-left:10px"><span style="display:inline-block;white-space:nowrap;padding:5px 10px;border:1px solid rgba(238,106,80,.55);border-radius:999px;font-size:11px;font-weight:700;letter-spacing:.8px;text-transform:uppercase;color:${C.gold}">${esc(badge)}</span></td>` : ''}
</tr></table></td></tr>
<tr><td style="height:3px;line-height:3px;font-size:0;background:${C.gold}">&nbsp;</td></tr>
<tr><td style="padding:30px 28px 10px">
${eyebrow ? `<p style="margin:0 0 8px;font-size:12px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:${C.goldInk}">${esc(eyebrow)}</p>` : ''}
<h1 style="margin:0 0 16px;font-size:23px;line-height:1.3;font-weight:800;color:${C.ink};letter-spacing:-.2px">${esc(title)}</h1>
${lines.filter(Boolean).map(p).join('\n')}
${card}${button}${after.filter(Boolean).map(p).join('\n')}
</td></tr>
<tr><td style="padding:18px 28px 26px;border-top:1px solid ${C.line};background:#fbf9f4;font-size:12px;line-height:1.6;color:${C.mute}">
${why ? `<p style="margin:0 0 8px">${why}</p>` : ''}
<p style="margin:0 0 8px"><a href="${SITE}/help.html" style="color:${C.soft}">Help</a> &nbsp;·&nbsp; <a href="${SITE}/privacy.html" style="color:${C.soft}">Privacy</a> &nbsp;·&nbsp; <a href="${SITE}/terms.html" style="color:${C.soft}">Terms</a> &nbsp;·&nbsp; <a href="mailto:support@amovatravel.com" style="color:${C.soft}">support@amovatravel.com</a></p>
<p style="margin:0">Amova Travel is made by Amova Solutions Inc. · 1500 Fern Street, North Vancouver, BC V7J 0E6, Canada</p>
</td></tr>
</table></td></tr></table></body></html>`;
}

// Plain-text copy of the same message (better delivery, and readable in any mail app)
const strip = h => String(h || '').replace(/<a [^>]*href="([^"]+)"[^>]*>(.*?)<\/a>/g, '$2 ($1)').replace(/<br\s*\/?>/g, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
function text({ title, lines = [], rows = [], cta, link, after = [], why }) {
  return [`AMOVA TRAVEL`, '', title.toUpperCase(), '', ...lines.filter(Boolean).map(l => strip(l) + '\n'), ...rows.map(([k, v]) => `${k}: ${strip(v)}`), rows.length ? '' : null,
    cta && link ? `${cta}: ${link}\n` : null, ...after.filter(Boolean).map(l => strip(l) + '\n'), '--', why ? strip(why) : null,
    'Help: ' + SITE + '/help.html · support@amovatravel.com', 'Amova Solutions Inc. · 1500 Fern Street, North Vancouver, BC V7J 0E6, Canada'].filter(x => x !== null).join('\n');
}
const mail = (subject, m, tag) => ({ subject, html: layout(m), text: text(m), tag });

// ---- account ----
const WHY_ACCOUNT = 'You get this email because you have an Amova Travel account.';
export const welcome = ({ name }) => mail('Welcome to Amova Travel', {
  pre: 'Save the places you love. Amova turns them into days that work.', eyebrow: 'Welcome aboard', title: 'Your trips, planned around real life',
  lines: [hello(name), 'Thanks for joining Amova Travel. Add a city, save the places you want to see, and Amova puts them into day-by-day plans that respect opening hours, the weather and what needs booking ahead.'],
  rows: [['Plan', 'Days ordered by hours and distance'], ['Go', 'Turn-by-turn and live transit'], ['Share', 'Read-only trip links for friends']],
  cta: 'Plan your first trip', link: SITE + '/', after: ['Amova works offline once a trip is loaded, and it speaks English, French, Spanish, Persian and Arabic. Questions? Just reply to this email.'], why: WHY_ACCOUNT }, 'welcome');

export const accountDeleted = ({ name }) => mail('Your Amova Travel account was deleted', {
  pre: 'Your trips and profile have been removed.', title: 'Your account was deleted',
  lines: [hello(name), 'As you asked, we deleted your Amova Travel account, your saved trips and their backups, and your profile.', 'Purchase records (date, plan and amount) are kept only as long as tax law requires. Anything still on your devices stays there until you remove the app or clear its data.'],
  after: ['If you did not ask for this, reply to this email right away. You are always welcome back.'], why: 'You get this email because an Amova Travel account with this address was deleted.' }, 'account-deleted');

// ---- Amova Pro and payments ----
const WHY_PAY = 'You get this email because you bought an Amova plan. Stripe, our payment provider, sends the receipt with tax details separately.';
const paidRow = (amount, cur) => amount ? [['Paid', esc(fmtMoney(amount, cur))]] : [];
export const proYear = ({ name, until, amount, currency }) => mail('Welcome to Amova Pro', {
  pre: 'Amova Pro is on. Here is what you just unlocked.', badge: 'Amova Pro', eyebrow: 'Thank you', title: 'Amova Pro is on',
  lines: [hello(name), 'Thanks for supporting Amova. Pro is active on your account on every device where you sign in.'],
  rows: [['Plan', 'Amova Pro, yearly'], ...paidRow(amount, currency), ['Renews on', esc(fmtDate(until))]],
  cta: 'Open Amova', link: SITE + '/', after: [`You can cancel any time on the <a href="${PORTAL}" style="color:${C.teal}">billing page</a>. Pro then stays on until the end of the paid year.`], why: WHY_PAY }, 'pro-year');

export const tripPass = ({ name, until, amount, currency }) => mail('Your Amova Trip Pass is active', {
  pre: '30 days of Amova Pro for your trip.', badge: 'Trip Pass', eyebrow: 'Have a great trip', title: 'Your Trip Pass is active',
  lines: [hello(name), 'Your Trip Pass gives you every Amova Pro feature for 30 days. It does not renew by itself, so there is nothing to cancel.'],
  rows: [['Plan', 'Amova Trip Pass, 30 days'], ...paidRow(amount, currency), ['Active until', esc(fmtDate(until))]],
  cta: 'Open your trip', link: SITE + '/', why: WHY_PAY }, 'trip-pass');

export const businessStart = ({ name, until, amount, currency }) => mail('Amova Business is ready for your team', {
  pre: 'Next step: invite your travellers.', badge: 'Amova Business', eyebrow: 'Thank you', title: 'Amova Business is ready',
  lines: [hello(name), 'Your company account is active. You are its main owner. Add your company details, then invite up to 10 travellers. Each of them gets Amova Pro.'],
  rows: [['Plan', 'Amova Business, yearly'], ...paidRow(amount, currency), ['Renews on', esc(fmtDate(until))]],
  cta: 'Set up your company', link: SITE + '/', after: ['Open Amova, then Settings › Business. Personal trips stay private; only Business trips and cost reports are shared with the owners.'], why: WHY_PAY }, 'business-start');

export const renewed = ({ name, plan, until, amount, currency }) => { const biz = plan === 'business';
  return mail(`Your ${biz ? 'Amova Business' : 'Amova Pro'} plan renewed`, {
    pre: `Paid through ${fmtDate(until)}.`, badge: biz ? 'Amova Business' : 'Amova Pro', title: `${biz ? 'Amova Business' : 'Amova Pro'} renewed for another year`,
    lines: [hello(name), 'Your yearly plan renewed, and nothing changes on your account. Thank you for travelling with Amova for another year.'],
    rows: [['Plan', biz ? 'Amova Business, yearly' : 'Amova Pro, yearly'], ...paidRow(amount, currency), ['Next renewal', esc(fmtDate(until))]],
    cta: 'Open Amova', link: SITE + '/', after: [`Invoices and cancellation are on the <a href="${PORTAL}" style="color:${C.teal}">billing page</a>. If you cancel, you will not be charged again and the plan stays on until the date above.`], why: WHY_PAY }, 'renewed'); };

export const canceled = ({ name, plan, until }) => { const biz = plan === 'business', what = biz ? 'Amova Business' : 'Amova Pro';
  return mail(`Your ${what} plan was cancelled`, {
    pre: `It stays on until ${fmtDate(until)}.`, badge: what, title: `${what} won't renew`,
    lines: [hello(name), `Your ${what} subscription was cancelled and will not renew. Its features stay on until the date below.`],
    rows: [['Active until', esc(fmtDate(until))], ['After that', biz ? 'Travellers move to the Free plan' : 'Your account moves to the Free plan']],
    cta: biz ? 'See Amova Business' : 'Get Pro again', link: SITE + (biz ? '/?business=1' : '/?pro=1'), after: ['Your trips stay yours: nothing is deleted when a plan ends.'], why: WHY_PAY }, 'canceled'); };

export const tripPassEnding = ({ name, until }) => mail('Your Trip Pass ends soon', {
  pre: `Pro features end on ${fmtDate(until)}.`, badge: 'Trip Pass', title: 'Your Trip Pass ends soon',
  lines: [hello(name), 'Your 30-day Trip Pass ends soon. Your trips stay saved; only the Pro features switch off.'],
  rows: [['Ends on', esc(fmtDate(until))], ['Amova Pro yearly', '$39.99 a year, plus tax']],
  cta: 'See Pro options', link: SITE + '/?pro=1', why: WHY_PAY }, 'trip-pass-ending');

// ---- special dates (birthdays, anniversaries, the day a pet joined the family): trip ideas 3 months and 1 month before ----
const OCC = {
  anniversary: { what: 'your anniversary', ideas: [['A city break for two', 'Lisbon, Paris or Quebec City: walkable, romantic, great food'], ['Wine country', 'Okanagan, Napa or Tuscany: tastings and a quiet farm stay'], ['Somewhere warm', 'Mexico, Hawaii or the Algarve: beach days and long dinners']] },
  birthday: { what: 'a birthday', ideas: [['A trip they will remember', 'A city with a big park, a zoo or an aquarium for the day itself'], ['A weekend away', 'Two nights somewhere new, an easy drive or a short flight'], ['Their favourite things', 'Plan the day around what they love most']] },
  mybirthday: { what: 'your birthday', ideas: [['Treat yourself', 'The trip you keep putting off: Amova plans every day around you'], ['A weekend escape', 'Two or three nights somewhere new'], ['Something different', 'A food city, a spa town or a mountain lodge']] },
  graduation: { what: 'a graduation', ideas: [['A celebration trip', 'A city they have always wanted to see'], ['Somewhere to unwind', 'A beach or a mountain lodge after the hard work'], ['A first trip on their own', 'An easy, safe city break']] },
  milestone: { what: 'a milestone', ideas: [['Mark it with a trip', 'The place you keep talking about'], ['A slow week away', 'One base, no rushing'], ['Somewhere new', 'A country you have never visited']] },
  other: { what: 'a special day', ideas: [['A trip for the day', 'Two or three nights somewhere new'], ['Close to home', 'A drive-away weekend'], ['Further away', 'A flight to somewhere you have been dreaming of']] },
  petday: { what: 'the day your pet joined the family', ideas: [['A dog-friendly getaway', 'Trails, beaches and pet-friendly hotels'], ['A road trip', 'No crates in the hold: drive somewhere with parks to explore'], ['A cabin weekend', 'Quiet, outdoors and pets welcome']] } };
const WHY_DATES = 'You get this email because you added this date to your travelers in Amova Travel and turned on trip ideas. Turn them off in Settings → Travelers.';
const WHAT = { firstdate: 'the anniversary of your first date', engagement: 'your engagement anniversary', valentine: "Valentine's Day", workanniv: 'a work anniversary', retirement: 'a retirement anniversary', schoolbreak: 'the school break', nameday: 'a name day', graduation: 'a graduation' };
export const specialDate = ({ name, occ, what, when, months, who }) => { const o0 = OCC[occ] || OCC.other, o = WHAT[what] ? { ...o0, what: WHAT[what] } : o0, whose = who ? ` (${esc(who)})` : '';
  return mail(`${months === 3 ? 'Three months' : 'One month'} until ${o.what}: trip ideas`, {
    pre: `${fmtWhen(when)} is coming up. Here are a few ideas.`, badge: 'Special date', title: `${months === 3 ? 'Three months' : 'One month'} until ${o.what}${whose}`,
    lines: [hello(name), months === 3 ? `${esc(fmtWhen(when))} is three months away: a good time to plan, while flights and hotels are still easy to find.` : `${esc(fmtWhen(when))} is a month away. There is still time for a trip, and Amova can plan every day of it.`],
    rows: o.ideas.map(([a, b]) => [esc(a), esc(b)]), cta: 'Plan a trip with Amova', link: SITE + '/?from=date', why: WHY_DATES }, 'special-date'); };

// ---- invite a fellow traveler to add their own preferences ----
export const travelerInvite = ({ by, link }) => mail(`${String(by || 'Someone').split(/\s+/)[0]} is planning a trip with you`, {
  pre: 'Two minutes: tell Amova how you like to travel.', badge: 'Amova Travel', title: 'Tell Amova how you like to travel',
  lines: [`Hello,`, `${esc(String(by || 'Someone').split(/\s+/)[0])} added you as a fellow traveler on Amova Travel and would like the trips to suit you too.`, 'Answer a few quick questions: your pace, food, what you love and anything that makes travel easier for you. It takes about two minutes and needs no account.'],
  cta: 'Add my preferences', link, after: ['Your answers go only to the person who invited you, for planning your trips together. The link works for 30 days.'],
  why: 'You get this email because someone you travel with entered your address in Amova Travel. If you do not know them, ignore this email.' }, 'traveler-invite');

// ---- Amova Business ----
const WHY_BIZ = co => `You get this email because of your place on ${esc(co)}'s Amova Business account.`;
export const bizInvite = ({ name, by, co, email, link }) => mail(`Join ${co} on Amova`, {
  pre: `${by || 'Your company'} added you to ${co} on Amova`, badge: 'Amova Business', eyebrow: 'You are invited', title: `Join ${co} on Amova`,
  lines: [hello(name), `${esc(by || 'Your company')} added you to ${b(co)}'s Amova Business account as a business traveller.`, `Sign in with your work email, ${b(email)}. Amova Pro is included. Your account has two sections: ${b('Personal')} stays private, while ${b('Business')} trips and the cost reports you submit are shared with ${esc(co)}.`],
  cta: `Join ${co}`, link, why: `This invitation works for 30 days. If you were not expecting it, you can ignore this email.` }, 'biz-invite');

export const bizCoowner = ({ name, by, co, link }) => mail(`You are now a co-owner of ${co} on Amova`, {
  pre: 'You can now manage travellers, bookings and cost reports.', badge: 'Amova Business', title: `You're a co-owner of ${co}`,
  lines: [hello(name), `${esc(by || 'The owner')} made you a co-owner of ${b(co)}'s Amova Business account. You can now invite travellers, book travel and stays for them, and review their cost reports.`],
  cta: 'Open Amova Business', link, why: WHY_BIZ(co) }, 'biz-coowner');

export const bizOwner = ({ name, by, co, link }) => mail(`You are now the owner of ${co} on Amova`, {
  pre: `${by || 'The previous owner'} handed the account to you.`, badge: 'Amova Business', title: `You're now the main owner of ${co}`,
  lines: [hello(name), `${esc(by || 'The previous owner')} handed ${b(co)}'s Amova Business account to you. They stay on as a co-owner until you remove them.`, 'The plan stays paid by the original subscription until it is cancelled.'],
  cta: 'Open Amova Business', link, why: WHY_BIZ(co) }, 'biz-owner');

export const bizJoined = ({ name, email, co, link }) => mail(`${name} joined ${co} on Amova`, {
  pre: `${name} accepted your invitation.`, badge: 'Amova Business', title: `${name} joined your team`,
  lines: [`${b(name)} (${esc(email)}) accepted the invitation and is now a business traveller on ${b(co)}'s Amova account.`],
  cta: 'Open Amova Business', link, why: WHY_BIZ(co) }, 'biz-joined');

export const bizBooked = ({ name, co, what, title, start, end, ref, provider, link }) => mail(`${co} booked ${what} for you`, {
  pre: title, badge: 'Amova Business', eyebrow: 'New booking', title: `${co} booked ${what} for you`,
  lines: [hello(name), `Here are the details. Open Amova and switch to ${b('Business')} to add it to your trip. How you plan your days is up to you.`],
  rows: [['Booking', esc(title)], ...(provider ? [['With', esc(provider)]] : []), ...(start ? [['From', esc(fmtWhen(start))]] : []), ...(end ? [['To', esc(fmtWhen(end))]] : []), ...(ref ? [['Confirmation', esc(ref)]] : [])],
  cta: 'Open Amova', link, why: WHY_BIZ(co) }, 'biz-booked');

export const reportSubmitted = ({ name, co, title, from, to, count, total, currency, purpose, link }) => mail(`Cost report from ${name}: ${title}`, {
  pre: `${count} expense${count === 1 ? '' : 's'}, ${fmtMoney(total, currency)}`, badge: 'Amova Business', eyebrow: 'Needs your review', title: `New cost report from ${name}`,
  lines: [`${b(name)} submitted a cost report. Review it in Amova Business, then approve it, mark it paid or send it back with a note.`],
  rows: [['Trip', esc(title)], ...(from ? [['Dates', esc(fmtWhen(from) + (to ? ' to ' + fmtWhen(to) : ''))]] : []), ...(purpose ? [['Purpose', esc(purpose)]] : []), ['Expenses', String(count)], ['Total', esc(fmtMoney(total, currency))]],
  cta: 'Review the report', link, why: WHY_BIZ(co) }, 'report-submitted');

export const reportReviewed = ({ name, co, title, status, total, currency, note, by, link }) => { const word = { approved: 'approved', paid: 'paid', returned: 'returned to you' }[status] || status;
  return mail(`Your cost report was ${word}: ${title}`, {
    pre: `${title}: ${fmtMoney(total, currency)}`, badge: 'Amova Business', title: `Your cost report was ${word}`,
    lines: [hello(name), status === 'returned' ? 'Your company sent your report back. Open Amova to correct it and submit it again.' : status === 'paid' ? 'Your company marked your report as paid.' : 'Your company approved your report.'],
    rows: [['Trip', esc(title)], ['Total', esc(fmtMoney(total, currency))], ['Status', esc(word.replace(' to you', '').replace(/^./, c => c.toUpperCase()))], ...(note ? [[`Note from ${by || co}`, esc(note)]] : [])],
    cta: 'Open Amova', link, why: WHY_BIZ(co) }, 'report-' + status); };

// ---- waiting list (CASL: who is sending, why they get it, and an unsubscribe link in every message) ----
const WHY_LIST = unsub => `You get this email because you signed up for Amova Travel news on amovatravel.com. <a href="${esc(unsub)}" style="color:${C.teal}">Unsubscribe</a> any time with one click.`;
export const waitlistConfirm = ({ confirm, unsub }) => mail('Please confirm your email for Amova Travel', {
  pre: 'One tap and you are on the list.', eyebrow: 'Almost there', title: 'Confirm your email',
  lines: ['Thanks for signing up for Amova Travel news and tips. Please confirm this is your email address, so we know it was you.', 'If you did not sign up, ignore this email. Nothing happens unless you confirm, and we forget unconfirmed sign-ups after 14 days.'],
  cta: 'Yes, keep me posted', link: confirm, why: WHY_LIST(unsub) }, 'waitlist-confirm');
export const launch = ({ unsub }) => mail('Amova Travel is here', {
  pre: 'Plan day-by-day trips around real life.', eyebrow: 'We are live', title: 'Amova Travel is here',
  lines: ['You asked us to tell you when Amova Travel launched. Today is the day.', 'Add the cities you are visiting and the places you love. Amova turns them into day-by-day plans ordered around opening hours, travel times, meals and breaks, then guides you stop by stop.'],
  rows: [['Plan', 'Multi-city trips, day by day'], ['Go', 'Walking, transit and Uber, stop by stop'], ['Ask', 'Talk to Amova to change any day']],
  cta: 'Plan your first trip', link: SITE + '/?src=launch', after: ['It works on any phone or computer, and you can add it to your home screen like an app. Questions? Just reply to this email.'], why: WHY_LIST(unsub) }, 'launch');

// Every template with sample data: used for previews and test sends (never with real people's data)
export const SAMPLES = {
  waitlistConfirm: () => waitlistConfirm({ confirm: SITE + '/#confirm-sample', unsub: SITE + '/#unsub-sample' }),
  launch: () => launch({ unsub: SITE + '/#unsub-sample' }),
  welcome: () => welcome({ name: 'Sam Traveller' }),
  proYear: () => proYear({ name: 'Sam', until: Date.UTC(2027, 11, 1), amount: 31.49, currency: 'USD' }),
  tripPass: () => tripPass({ name: 'Sam', until: Date.UTC(2026, 11, 31), amount: 7.34, currency: 'USD' }),
  tripPassEnding: () => tripPassEnding({ name: 'Sam', until: Date.UTC(2026, 11, 31) }),
  specialDate: () => specialDate({ name: 'Sam', occ: 'anniversary', when: '2027-03-14', months: 3, who: 'your partner' }),
  travelerInvite: () => travelerInvite({ by: 'Sam Rivera', link: SITE + '/invite.html?t=sample' }),
  renewed: () => renewed({ name: 'Sam', plan: 'year', until: Date.UTC(2027, 11, 1), amount: 31.49, currency: 'USD' }),
  canceled: () => canceled({ name: 'Sam', plan: 'year', until: Date.UTC(2027, 11, 1) }),
  businessStart: () => businessStart({ name: 'Sam', until: Date.UTC(2027, 11, 1), amount: 183.75, currency: 'USD' }),
  bizInvite: () => bizInvite({ name: 'Alex Rivera', by: 'Sam Owner', co: 'Northwind Ltd.', email: 'alex@example.com', link: SITE + '/?join=sample' }),
  bizCoowner: () => bizCoowner({ name: 'Alex', by: 'Sam Owner', co: 'Northwind Ltd.', link: SITE + '/' }),
  bizOwner: () => bizOwner({ name: 'Alex', by: 'Sam Owner', co: 'Northwind Ltd.', link: SITE + '/' }),
  bizJoined: () => bizJoined({ name: 'Alex Rivera', email: 'alex@example.com', co: 'Northwind Ltd.', link: SITE + '/' }),
  bizBooked: () => bizBooked({ name: 'Alex', co: 'Northwind Ltd.', what: 'a flight', title: 'YVR → LHR, AC 854', provider: 'Air Canada', start: '2027-02-14T18:45', end: '2027-02-15T12:10', ref: 'K7Q2ZP', link: SITE + '/' }),
  reportSubmitted: () => reportSubmitted({ name: 'Alex Rivera', co: 'Northwind Ltd.', title: 'London client visit', from: '2027-02-14', to: '2027-02-19', count: 9, total: 1842.6, currency: 'CAD', purpose: 'Quarterly review with Contoso UK', link: SITE + '/' }),
  reportReviewed: () => reportReviewed({ name: 'Alex', co: 'Northwind Ltd.', title: 'London client visit', status: 'approved', total: 1842.6, currency: 'CAD', note: 'Thanks, paid with the March payroll.', by: 'Sam Owner', link: SITE + '/' }),
  accountDeleted: () => accountDeleted({ name: 'Sam' }),
  signinCode: () => signinCode({ code: '482913', lang: 'en' }),
};

// one-time code for an app-directory reviewer signing in to Amova's demo account (OpenAI's plugin review)
export const reviewerCode = ({ code }) => mail(`Your Amova reviewer code: ${code}`, {
  pre: 'Your one-time code to sign in to the Amova Travel demo account', title: 'Your reviewer sign-in code',
  lines: [`Enter <b style="font-size:22px;letter-spacing:3px">${esc(code)}</b> on the Amova sign-in page to connect the Amova Travel demo account.`, 'The code works once and expires in 15 minutes.'] }, 'reviewer-code');

// a traveller's note from Send feedback, to the support inbox the owner reads (the person's own words, escaped; their email only if they gave it)
export const feedbackIn = ({ m, mail: from, account, where, v }) => ({   // account: the signed-in sender, checked; mail: what they typed in the form, not checked
  subject: 'Amova feedback' + (where ? ' from ' + where : '') + ': ' + String(m).replace(/\s+/g, ' ').slice(0, 60),
  html: `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#123"><p style="white-space:pre-wrap;margin:0 0 14px">${esc(m)}</p><p style="color:#667;font-size:13px;margin:0">Screen: ${esc(where || 'unknown')}${account ? ' · Account: ' + esc(account) : ''} · Address typed: ${from ? esc(from) : 'not given'} · Version ${esc(v || '?')}</p></div>`,
  text: `${m}\n\nScreen: ${where || 'unknown'}${account ? ' · Account: ' + account : ''} · Address typed: ${from || 'not given'} · Version ${v || '?'}`,
});

// the one-time code for signing in with an email address (emailsign.js), in the language the person is using Amova in
const SIGNIN_T = {
  en: ['Your Amova sign-in code', 'Enter this code in Amova to sign in:', 'It works for 10 minutes. Never share it: Amova will never ask you for it. If you did not ask for it, you can ignore this email.', 'You get this email because someone asked to sign in to Amova Travel with this address.'],
  fr: ['Votre code de connexion Amova', 'Saisissez ce code dans Amova pour vous connecter :', 'Il est valable 10 minutes. Ne le communiquez à personne : Amova ne vous le demandera jamais. Si vous ne l\'avez pas demandé, ignorez cet e-mail.', 'Vous recevez cet e-mail parce que quelqu\'un a demandé à se connecter à Amova Travel avec cette adresse.'],
  es: ['Tu código de acceso a Amova', 'Escribe este código en Amova para iniciar sesión:', 'Sirve durante 10 minutos. No lo compartas: Amova nunca te lo pedirá. Si no lo pediste, ignora este correo.', 'Recibes este correo porque alguien pidió iniciar sesión en Amova Travel con esta dirección.'],
  fa: ['کد ورود شما به Amova', 'این کد را در Amova وارد کنید تا وارد شوید:', 'این کد ۱۰ دقیقه اعتبار دارد. آن را به کسی ندهید: Amova هرگز آن را از شما نمی‌خواهد. اگر شما آن را نخواسته‌اید، این ایمیل را نادیده بگیرید.', 'این ایمیل را دریافت می‌کنید چون کسی خواسته است با این نشانی وارد Amova Travel شود.'],
  ar: ['رمز تسجيل الدخول إلى Amova', 'أدخل هذا الرمز في Amova لتسجيل الدخول:', 'صالح لمدة 10 دقائق. لا تشاركه مع أحد: لن يطلبه منك Amova أبدًا. إن لم تطلبه فتجاهل هذه الرسالة.', 'تصلك هذه الرسالة لأن أحدًا طلب تسجيل الدخول إلى Amova Travel بهذا العنوان.'],
  zh: ['您的 Amova 登录验证码', '在 Amova 中输入此验证码即可登录：', '验证码 10 分钟内有效。请勿告诉任何人：Amova 绝不会向您索要。如果不是您本人申请，请忽略此邮件。', '您收到此邮件，是因为有人申请用此邮箱地址登录 Amova Travel。'],
  ru: ['Ваш код для входа в Amova', 'Введите этот код в Amova, чтобы войти:', 'Код действует 10 минут. Никому его не сообщайте: Amova никогда его не попросит. Если вы его не запрашивали, просто проигнорируйте это письмо.', 'Вы получили это письмо, потому что кто-то запросил вход в Amova Travel с этим адресом.'],
  it: ['Il tuo codice di accesso ad Amova', 'Inserisci questo codice in Amova per accedere:', 'Vale per 10 minuti. Non condividerlo: Amova non te lo chiederà mai. Se non l\'hai chiesto tu, ignora questa email.', 'Ricevi questa email perché qualcuno ha chiesto di accedere ad Amova Travel con questo indirizzo.'] };
export const signinCode = ({ code, lang }) => {
  const l = String(lang || 'en').slice(0, 2).toLowerCase(), t = SIGNIN_T[l] || SIGNIN_T.en, rtl = l === 'fa' || l === 'ar', d = s => rtl ? `<span dir="rtl" style="display:block;text-align:right">${s}</span>` : s, c = esc(String(code).replace(/\D/g, '').slice(0, 6));
  return mail(`${t[0]}: ${c}`, { pre: t[1] + ' ' + c, title: t[0],
    lines: [d(esc(t[1])), `<b style="display:block;font-size:30px;letter-spacing:6px;color:#0F4C52;text-align:center;margin:6px 0">${c}</b>`, d(esc(t[2]))], why: esc(t[3]) }, 'signin-code');
};

"""Microsoft sign-in shows as coming soon (Dec 30 2026, owner: "For Microsoft, put a sign of coming soon and the link should be
disabled for now. The button should be there but no backend because Microsoft is not connected yet.")
The Continue with Microsoft button (sign-in sheet) and the Microsoft button under Add account (Settings) stay where they are,
switched off (disabled: no click, tap or keyboard), with a small "Coming soon" label that screen readers read too.
No one had signed in with Microsoft when this went in (checked in the trip store, Dec 30). To switch Microsoft back on,
take mssoon.convert out of the two chains in build.py."""
import sys

CSS = r"""
<style id="amova-mssoon">
.sbtn.soon,.addb.soon{cursor:default;pointer-events:none}
.sbtn.soon>svg,.sbtn.soon>span,.addb.soon>svg{opacity:.55}
.soonl{font-style:normal;font-size:11px;font-weight:800;letter-spacing:.02em;padding:2px 8px;border-radius:999px;background:rgba(27,156,148,.12);color:#0F7A74;white-space:nowrap}
html[data-theme="dark"] body:not(.nodark) .soonl{background:rgba(92,198,189,.16);color:#8fe0d6}
.addb.soon{display:inline-flex;align-items:center;gap:6px;width:auto!important;padding:0 10px!important}
.mssr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
</style>
"""

REPL = [
    # no Microsoft sign-in or new Microsoft account from any other path either (no backend yet)
    ("async function signIn(prov) {\n  try {", "async function signIn(prov) {\n  if (prov === 'microsoft') { toast('Coming soon'); return false; }\n  try {"),
    ("async function addAccount(prov, email) {\n", "async function addAccount(prov, email) {\n  if (prov === 'microsoft' && !email) { toast('Coming soon'); return; }\n"),
    ('<button class="sbtn" data-sign="microsoft">${ICON.microsoft}<span>Continue with Microsoft</span></button>',
     '<button class="sbtn soon" type="button" disabled aria-disabled="true">${ICON.microsoft}<span>Continue with Microsoft</span><em class="soonl">Coming soon</em></button>'),
    ('<button class="mini addb" data-add="microsoft" aria-label="Add a Microsoft account">${ICON.microsoft}</button>',
     '<button class="mini addb soon" type="button" disabled aria-disabled="true">${ICON.microsoft}<span class="mssr">Add a Microsoft account</span><em class="soonl">Coming soon</em></button>'),
]


# Texts that sent people to Microsoft now name Google only (the Microsoft button itself says Coming soon).
# Required ones must be there; the wallet text is only on pages that carry the wallet.
TEXTS = [
    ('Add a Google or Microsoft account first', 'Add a Google account first', True),
    ('Sign in with Google or Microsoft and Amova finds the flights and hotels you booked in your calendar.',
     'Sign in with Google and Amova finds the flights and hotels you booked in your calendar.', True),
    ('Sign in on the Account tab to connect Google or Microsoft calendars.', 'Sign in on the Account tab to connect Google calendars.', True),
    ('Sign in with your <b>work</b> Google or Microsoft account', 'Sign in with your <b>work</b> Google account', True),
    ('They sign up with Google or Microsoft.', 'They sign up with Google.', False),
    ('Use your Google or Microsoft account. Your trips stay safe and open on every device.',
     'Use your Google account or your email address. Your trips stay safe and open on every device.', True),   # email sign-in, Jan 2027
]

# fr, es, fa, ar (Chinese, Russian and Italian are in src/lang/*.json)
I18N = {
    'Coming soon': ['Bientôt', 'Próximamente', 'به‌زودی', 'قريبًا'],
    'Add a Google account first': ["Ajoutez d'abord un compte Google", 'Primero añade una cuenta de Google', 'ابتدا یک حساب گوگل اضافه کنید', 'أضف حساب Google أولًا'],
    'Sign in with Google and Amova finds the flights and hotels you booked in your calendar.': [
        'Connectez-vous avec Google et Amova trouve dans votre agenda les vols et hôtels réservés.',
        'Inicia sesión con Google y Amova encuentra en tu calendario los vuelos y hoteles reservados.',
        'با گوگل وارد شوید تا Amova پروازها و هتل‌های رزروشده را در تقویم شما پیدا کند.',
        'سجّل الدخول عبر Google وسيجد Amova الرحلات والفنادق المحجوزة في تقويمك.'],
    'Sign in on the Account tab to connect Google calendars.': [
        "Connectez-vous dans l'onglet Compte pour relier vos agendas Google.",
        'Inicia sesión en la pestaña Cuenta para conectar tus calendarios de Google.',
        'برای اتصال تقویم Google در زبانهٔ «حساب» وارد شوید.',
        'سجّل الدخول من تبويب «الحساب» لربط تقويمات Google.'],
    'Use your Google account or your email address. Your trips stay safe and open on every device.': [
        "Utilisez votre compte Google ou votre adresse e-mail. Vos voyages restent en sécurité et s'ouvrent sur tous vos appareils.",
        'Usa tu cuenta de Google o tu correo electrónico. Tus viajes quedan seguros y se abren en todos tus dispositivos.',
        'با حساب گوگل یا نشانی ایمیل خود وارد شوید. سفرهایتان امن می‌ماند و روی همه دستگاه‌ها باز می‌شود.',
        'استخدم حسابك في Google أو بريدك الإلكتروني. تبقى رحلاتك آمنة وتفتح على كل أجهزتك.'],
    'They sign up with Google.': ["Elle s'inscrit avec Google.", 'Se registra con Google.', 'با گوگل ثبت‌نام می‌کند.', 'يسجّل عبر Google.'],
}


def convert(s):
    import json
    for old, new in REPL:
        if s.count(old) != 1:
            sys.exit('mssoon: marker not found once: ' + old[:60])
        s = s.replace(old, new)
    for old, new, need in TEXTS:
        if need and old not in s:
            sys.exit('mssoon: text not found: ' + old[:60])
        s = s.replace(old, new)
    js = '<script id="amova-mssoon-t">if (typeof I18N === \'object\') Object.assign(I18N, ' + json.dumps(I18N, ensure_ascii=False) + ');</script>'
    i = s.index('</head>')
    s = s[:i] + CSS + s[i:]
    j = s.rindex('</body>')
    return s[:j] + js + s[j:]

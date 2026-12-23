"""Jan 5, 2027 launch switch: the waiting-list box becomes a news-and-tips sign-up, in every language.
Run once on launch day: python3 tools/golive.py && python3 build.py   (prepared Dec 23; changes text only)"""
import pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
EN = [("<h2>Be first to know</h2>", "<h2>Travel tips, now and then</h2>"),
      ("Amova Travel launches on 5 January. Leave your email and we'll tell you the day it's live, plus the occasional travel-planning tip.",
       "Amova Travel is live. Leave your email for the occasional travel-planning tip and news about new features."),
      (">Get notified</button>", ">Sign me up</button>"),
      ("Yes, email me when Amova Travel launches, and occasionally with news and travel-planning tips from Amova Solutions Inc.",
       "Yes, email me occasional news and travel-planning tips from Amova Solutions Inc."),
      ('<a href="#notify">Get launch news</a>', '<a href="#notify">Get travel tips</a>'),
      ('<h2 id="waitlist">Launch news (waiting list)</h2><p>If you sign up for launch news on amovatravel.com', '<h2 id="waitlist">News and tips (mailing list)</h2><p>If you sign up for news and tips on amovatravel.com'),
      ("we use your address only to tell you when Amova Travel launches and, occasionally, to send Amova news and travel-planning t",
       "we use your address only to send occasional Amova news and travel-planning t")]
LANG = {
 'fr': [("Soyez parmi les premiers informés", "Des conseils de voyage, de temps en temps"),
        ("Amova Travel ouvre le 5 janvier. Laissez votre e-mail : nous vous préviendrons le jour du lancement, avec de temps en temps un conseil pour préparer vos voyages.",
         "Amova Travel est en ligne. Laissez votre e-mail pour recevoir de temps en temps un conseil de voyage et les nouveautés."),
        ("Me prévenir", "M'inscrire"),
        ("Oui, envoyez-moi un e-mail au lancement d'Amova Travel, et de temps en temps des nouvelles", "Oui, envoyez-moi de temps en temps des nouvelles"),
        ("Oui, envoyez-moi un e-mail au lancement d&#x27;Amova Travel, et de temps en temps des nouvelles", "Oui, envoyez-moi de temps en temps des nouvelles")],
 'es': [("Entérate el primero", "Consejos de viaje, de vez en cuando"),
        ("Amova Travel abre el 5 de enero. Déjanos tu correo y te avisaremos el día del lanzamiento, con algún consejo ocasional para planificar viajes.",
         "Amova Travel ya está disponible. Déjanos tu correo para recibir algún consejo de viaje y las novedades."),
        ("Avísame", "Suscribirme"),
        ("Sí, envíenme un correo cuando Amova Travel se lance y, de vez en cuando, novedades", "Sí, envíenme de vez en cuando novedades")],
 'fa': [("اولین نفری باشید که باخبر می‌شود", "نکته‌های سفر، هر از گاهی"),
        ("Amova Travel روز ۵ ژانویه راه‌اندازی می‌شود. ایمیلتان را بگذارید تا روز راه‌اندازی خبرتان کنیم، همراه با گاهی یک نکتهٔ برنامه‌ریزی سفر.",
         "Amova Travel اکنون در دسترس است. ایمیلتان را بگذارید تا گاهی یک نکتهٔ برنامه‌ریزی سفر و خبر امکانات تازه برایتان بفرستیم."),
        ("خبرم کنید", "عضو می‌شوم"),
        ("بله، وقتی Amova Travel راه‌اندازی شد به من ایمیل بزنید و گاهی هم اخبار", "بله، گاهی اخبار")],
 'ar': [("كن أول من يعرف", "نصائح السفر بين حين وآخر"),
        ("ينطلق Amova Travel في 5 يناير. اترك بريدك الإلكتروني وسنخبرك يوم الإطلاق، مع نصيحة لتخطيط السفر بين حين وآخر.",
         "Amova Travel متاح الآن. اترك بريدك الإلكتروني لتصلك نصيحة لتخطيط السفر وأخبار الميزات الجديدة بين حين وآخر."),
        ("أخبرني", "اشترك"),
        ("نعم، راسلوني عند إطلاق Amova Travel، ومن حين لآخر بأخبار", "نعم، راسلوني من حين لآخر بأخبار")],
}
def sub(path, pairs):
    p = ROOT / path
    if not p.exists(): return 0
    s = p.read_text(encoding='utf-8'); t = s
    for a, b in pairs: t = t.replace(a, b)
    if t != s: p.write_text(t, encoding='utf-8')
    return int(t != s)
n = sum(sub(f, EN) for f in ['about.html', 'staging/about.html', 'tools/about-soft.body.html', 'privacy.html'])
for l, pairs in LANG.items():
    n += sub(f'{l}/index.html', pairs) + sub('tools/lang_notify.py', pairs)
n += sub('server/emails.js', [("you signed up for Amova Travel launch news on amovatravel.com", "you signed up for Amova Travel news on amovatravel.com")])
print('golive: files changed', n)

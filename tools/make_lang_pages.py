#!/usr/bin/env python3
"""Landing pages for search engines in French, Spanish, Farsi, Arabic, Chinese (simplified), Russian and Italian (review AT-34): /fr/, /es/, /fa/, /ar/, /zh/, /ru/, /it/.
Each opens the app in its language (?lang=xx), links the city guides, and is tied to about.html with hreflang.
Run: python3 tools/make_lang_pages.py (also adds the hreflang links to about.html and the pages to sitemap.xml)."""
import pathlib, re, html, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from lang_notify import add as add_notify   # launch-news sign-up box in each language
ROOT = pathlib.Path(__file__).resolve().parent.parent
about = (ROOT / 'about.html').read_text(encoding='utf-8')
style = re.search(r'<style>.*?</style>', about, re.S).group(0)
LANGS = ['fr', 'es', 'fa', 'ar', 'zh', 'ru', 'it']
TAG = lambda l: {'zh': 'zh-Hans'}.get(l, l)   # the Chinese page is in simplified characters
ALT = ''.join(f'<link rel="alternate" hreflang="{TAG(l)}" href="https://amovatravel.com/{l}/">' for l in LANGS) + '<link rel="alternate" hreflang="en" href="https://amovatravel.com/about.html"><link rel="alternate" hreflang="x-default" href="https://amovatravel.com/about.html">'
GUIDES = [('paris-3-day-itinerary', 'Paris'), ('rome-3-day-itinerary', 'Rome'), ('florence-2-day-itinerary', 'Florence'), ('venice-2-day-itinerary', 'Venice'), ('london-3-day-itinerary', 'London'), ('barcelona-3-day-itinerary', 'Barcelona'),
          ('amsterdam-3-day-itinerary', 'Amsterdam'), ('lisbon-3-day-itinerary', 'Lisbon'), ('prague-3-day-itinerary', 'Prague'), ('istanbul-3-day-itinerary', 'Istanbul'), ('tokyo-3-day-itinerary', 'Tokyo'), ('new-york-3-day-itinerary', 'New York')]
T = {
 'fr': dict(title="Amova Travel — votre voyage, organisé jour par jour", desc="Planificateur de voyage : ajoutez vos villes et Amova organise chaque journée selon les horaires d'ouverture, les trajets, les repas et les pauses, puis vous guide d'étape en étape.",
   h1="Votre voyage, organisé jour par jour.", lead="Ajoutez les villes que vous visitez. Amova choisit les lieux qui valent le détour et organise chaque journée selon les horaires d'ouverture, les repas et les pauses. Le jour J, il vous guide d'une étape à l'autre.",
   cta="Ouvrir Amova en français", note="Dans le navigateur de votre téléphone — rien à installer.", how="Comment ça marche",
   steps=[("Où", "Ajoutez vos villes, vos nuits et votre vol ou train."), ("Explorer et dormir", "Choisissez les lieux à voir et un hôtel — ou planifiez d'abord, l'hôtel plus tard."), ("Planifier", "Amova ordonne chaque journée sans allers-retours, vérifie les horaires et prévoit déjeuner, dîner et pauses café."), ("Partir", "Le jour venu, Amova vous guide vers l'étape suivante et ajuste la journée si vous prenez du retard.")],
   guides="Itinéraires de villes (en anglais)", guide_note="Ouvrez un exemple, puis choisissez vos dates dans Amova.", more="En savoir plus (anglais)"),
 'es': dict(title="Amova Travel — tu viaje, planificado día a día", desc="Planificador de viajes: añade tus ciudades y Amova organiza cada día según los horarios, los traslados, las comidas y los descansos, y luego te guía parada a parada.",
   h1="Tu viaje, planificado día a día.", lead="Añade las ciudades que visitas. Amova elige los lugares que merecen la pena y organiza cada día según los horarios, las comidas y los descansos. El día del viaje te lleva de una parada a la siguiente.",
   cta="Abrir Amova en español", note="En el navegador de tu móvil: no hay nada que instalar.", how="Cómo funciona",
   steps=[("Dónde", "Añade tus ciudades, tus noches y tu vuelo o tren."), ("Explorar y alojarse", "Elige qué ver y un hotel, o planifica primero y elige el hotel después."), ("Planificar", "Amova ordena cada día para no ir y volver, comprueba horarios y encaja comida, cena y cafés."), ("Ir", "El día del viaje, Amova te guía a la siguiente parada y ajusta el resto si te retrasas.")],
   guides="Itinerarios por ciudad (en inglés)", guide_note="Abre un ejemplo y luego elige tus fechas en Amova.", more="Más información (inglés)"),
 'fa': dict(title="Amova Travel — سفر شما، روز به روز برنامه‌ریزی‌شده", desc="برنامه‌ریز سفر: شهرهایتان را اضافه کنید تا Amova هر روز را بر اساس ساعت کاری جاذبه‌ها، زمان رفت‌وآمد، وعده‌های غذا و استراحت بچیند و شما را قدم به قدم راهنمایی کند.",
   h1="سفر شما، روز به روز برنامه‌ریزی‌شده.", lead="شهرهایی را که می‌روید اضافه کنید. Amova جاهای دیدنی ارزشمند را انتخاب می‌کند و هر روز را بر اساس ساعت کاری، غذا و استراحت می‌چیند. روز سفر هم شما را از یک ایستگاه به ایستگاه بعد می‌برد.",
   cta="باز کردن Amova به فارسی", note="در مرورگر گوشی — نیازی به نصب نیست.", how="چطور کار می‌کند",
   steps=[("کجا", "شهرها، تعداد شب‌ها و پرواز یا قطارتان را اضافه کنید."), ("گشت و اقامت", "جاهای دیدنی و هتل را انتخاب کنید — یا اول برنامه بریزید و هتل را بعداً."), ("برنامه", "Amova هر روز را بدون رفت‌وبرگشت اضافه می‌چیند، ساعت کاری را بررسی می‌کند و ناهار، شام و استراحت را جا می‌دهد."), ("حرکت", "روز سفر، Amova شما را به ایستگاه بعدی می‌برد و اگر دیر کنید باقی روز را تنظیم می‌کند.")],
   guides="برنامهٔ شهرها (به انگلیسی)", guide_note="یک نمونه را باز کنید و بعد در Amova تاریخ‌هایتان را انتخاب کنید.", more="اطلاعات بیشتر (انگلیسی)"),
 'ar': dict(title="Amova Travel — رحلتك مخطّطة يومًا بيوم", desc="مخطط رحلات: أضف مدنك وسيرتّب Amova كل يوم حسب مواعيد الافتتاح والتنقل والوجبات والاستراحات، ثم يرشدك من محطة إلى أخرى.",
   h1="رحلتك مخطّطة يومًا بيوم.", lead="أضف المدن التي تزورها. يختار Amova الأماكن التي تستحق وقتك ويرتّب كل يوم حسب مواعيد الافتتاح والوجبات والاستراحات. وفي يوم الرحلة يرشدك من محطة إلى التالية.",
   cta="افتح Amova بالعربية", note="في متصفح هاتفك — لا شيء لتثبيته.", how="كيف يعمل",
   steps=[("أين", "أضف مدنك وعدد الليالي ورحلتك الجوية أو القطار."), ("استكشف وأقم", "اختر ما تريد رؤيته وفندقًا — أو خطّط أولًا واختر الفندق لاحقًا."), ("خطّط", "يرتّب Amova كل يوم دون ذهاب وإياب، ويتحقق من المواعيد ويضيف الغداء والعشاء والاستراحات."), ("انطلق", "في يوم الرحلة يرشدك Amova إلى المحطة التالية ويعدّل بقية اليوم إذا تأخرت.")],
   guides="برامج المدن (بالإنجليزية)", guide_note="افتح مثالًا ثم اختر تواريخك في Amova.", more="مزيد من المعلومات (بالإنجليزية)"),
 'zh': dict(title="Amova Travel：把旅行的每一天都安排好", desc="旅行规划工具：添加你要去的城市，Amova 会根据开放时间、路上时间、用餐和休息安排好每一天，再一站一站为你导航。", h1="把旅行的每一天都安排好。", lead="添加你要去的城市，Amova 会选出值得去的地方，并根据开放时间、用餐和休息安排好每一天。到了出行当天，它会带你从一站走到下一站。", cta="打开中文版 Amova", note="在手机浏览器里就能用，无需安装。", how="使用方法", steps=[("目的地", "添加城市、住几晚，以及航班或火车信息。"), ("探索和住宿", "选好想看的地方和酒店，也可以先排日程，稍后再订酒店。"), ("日程", "Amova 会理顺每天的路线，让你不走回头路，还会核对开放时间，留出午餐、晚餐和喝咖啡的时间。"), ("出发", "到了当天，Amova 会带你去下一站；如果路上耽搁了，还会调整当天后面的安排。")], guides="城市行程（英文）", guide_note="先打开一个示例，再到 Amova 里选择你的日期。", more="了解更多（英文）"),
 'ru': dict(title="Amova Travel – ваша поездка, расписанная по дням", desc="Планировщик поездок: добавьте города, и Amova распишет каждый день с учётом часов работы, дороги, еды и перерывов, а потом проведёт вас от остановки к остановке.", h1="Ваша поездка, расписанная по дням.", lead="Добавьте города, в которые едете. Amova выберет места, ради которых стоит ехать, и распишет каждый день с учётом часов работы, обедов, ужинов и перерывов. А в дороге проведёт вас от одной остановки к другой.", cta="Открыть Amova на русском", note="Прямо в браузере телефона – ничего устанавливать не нужно.", how="Как это работает", steps=[("Куда", "Добавьте города, число ночей и свой рейс или поезд."), ("Места и жильё", "Выберите, что посмотреть и где жить, – или сначала составьте план, а отель добавьте позже."), ("План", "Amova выстроит каждый день без лишних переездов, проверит часы работы и найдёт время на обед, ужин и кофе."), ("В путь", "В день поездки Amova подскажет дорогу к следующей остановке и подстроит план, если вы задержитесь.")], guides="Маршруты по городам (на английском)", guide_note="Откройте пример, а затем выберите свои даты в Amova.", more="Подробнее (на английском)"),
 'it': dict(title="Amova Travel: il tuo viaggio, organizzato giorno per giorno", desc="App per organizzare viaggi: aggiungi le tue città e Amova organizza ogni giornata in base a orari di apertura, spostamenti, pasti e pause, poi ti guida tappa dopo tappa.", h1="Il tuo viaggio, organizzato giorno per giorno.", lead="Aggiungi le città che vuoi visitare. Amova sceglie i luoghi che meritano e organizza ogni giornata in base a orari di apertura, pasti e pause. Durante il viaggio ti accompagna da una tappa all'altra.", cta="Apri Amova in italiano", note="Nel browser del telefono: niente da installare.", how="Come funziona", steps=[("Dove", "Aggiungi le tue città, le notti e il volo o il treno."), ("Esplora e scegli dove dormire", "Scegli cosa vedere e un hotel, oppure organizza prima le giornate e pensa all'hotel dopo."), ("Programma", "Amova mette in ordine ogni giornata senza avanti e indietro, controlla gli orari e trova spazio per pranzo, cena e pause caffè."), ("Vai", "Durante il viaggio Amova ti guida alla tappa successiva e adatta la giornata se sei in ritardo.")], guides="Itinerari per città (in inglese)", guide_note="Apri un esempio, poi scegli le tue date in Amova.", more="Scopri di più (in inglese)"),
}
e = html.escape
for l in LANGS:
    t = T[l]; rtl = l in ('fa', 'ar')
    font = {'fa': '<link href="https://fonts.googleapis.com/css2?family=Vazirmatn:wght@400;600;700&display=swap" rel="stylesheet"><style>body{font-family:Vazirmatn,system-ui,sans-serif}</style>',
            'ar': '<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Arabic:wght@400;600;700&display=swap" rel="stylesheet"><style>body{font-family:"Noto Sans Arabic",system-ui,sans-serif}</style>',
            'zh': '<style>body,h1,h2,h3,button,input{font-family:Manrope,"PingFang SC","Microsoft YaHei","Noto Sans SC","Noto Sans CJK SC",system-ui,sans-serif!important;letter-spacing:0!important}</style>'}.get(l, '')
    page = f'''<!doctype html><html lang="{TAG(l)}"{' dir="rtl"' if rtl else ''}><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="canonical" href="https://amovatravel.com/{l}/">{ALT}
<title>{e(t['title'])}</title><meta name="description" content="{e(t['desc'])}">
<meta property="og:title" content="{e(t['title'])}"><meta property="og:description" content="{e(t['desc'])}"><meta property="og:image" content="https://amovatravel.com/og.png"><meta property="og:type" content="website"><meta property="og:site_name" content="Amova Travel"><meta property="og:url" content="https://amovatravel.com/{l}/"><meta property="og:locale" content="{ {'fr':'fr_FR','es':'es_ES','fa':'fa_IR','ar':'ar_AR','zh':'zh_CN','ru':'ru_RU','it':'it_IT'}[l] }"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/png" sizes="32x32" href="../amova-icon-32.png?v=compass-o"><link rel="apple-touch-icon" href="../amova-icon-180.png?v=compass-o">
{style}{font}
<style>.brand{{color:#0F4C52!important;letter-spacing:-.03em}}.brand small{{color:#0F7A74!important}}</style>
</head><body>
<!-- generated by tools/make_lang_pages.py -->
<header style="max-width:1120px;margin:0 auto;padding:12px 16px 0"><div class="nav"><a class="brand" dir="ltr" href="../{l}/"><img src="../icons/amova-192.png" alt=""><span style="display:inline-flex;align-items:center;gap:0">am<img src="../brand/compass-o/amova-compass-mark.svg" alt="o" style="width:.66em;height:.66em;margin:.14em .02em 0;border-radius:0;box-shadow:none">va</span><small>travel</small></a><a class="btn n" href="../">Amova</a></div></header>
<div class="hero"><div>
  <h1>{e(t['h1'])}</h1><p class="lead">{e(t['lead'])}</p>
  <a class="cta" href="../?lang={l}">{e(t['cta'])}</a><span class="note">{e(t['note'])}</span>
</div><div class="phones" aria-hidden="true"><img src="../img/app-plan.jpg" alt=""><img src="../img/app-day.jpg" alt=""><img src="../img/app-go.jpg" alt=""></div></div>
<section><h2>{e(t['how'])}</h2><ol class="steps">{''.join(f'<li><b>{e(a)}</b><p>{e(b)}</p></li>' for a, b in t['steps'])}</ol></section>
<section><h2>{e(t['guides'])}</h2><p>{e(t['guide_note'])}</p><p>{' · '.join(f'<a href="../guides/{g}.html" hreflang="en">{e(n)}</a>' for g, n in GUIDES)}</p></section>
<section><p><a href="../about.html" hreflang="en">{e(t['more'])}</a> · <a href="../privacy.html">Privacy</a> · <a href="../terms.html">Terms</a> · {' · '.join(f'<a href="../{x}/" hreflang="{TAG(x)}">{x.upper()}</a>' for x in LANGS if x != l)} · <a href="../about.html" hreflang="en">EN</a></p></section>
</body></html>
'''
    d = ROOT / l; d.mkdir(exist_ok=True); (d / 'index.html').write_text(add_notify(page, l), encoding='utf-8')
# about.html joins the language group
a = re.sub(r'(<link rel="alternate" hreflang="[^"]+" href="[^"]+">)+', '', about)
a = a.replace('<link rel="canonical" href="https://amovatravel.com/about.html">', '<link rel="canonical" href="https://amovatravel.com/about.html">' + ALT, 1)
(ROOT / 'about.html').write_text(a, encoding='utf-8')
sm = ROOT / 'sitemap.xml'; s = sm.read_text(encoding='utf-8')
for l in LANGS:
    u = f'https://amovatravel.com/{l}/'
    if u not in s: s = s.replace('</urlset>', f'  <url><loc>{u}</loc><lastmod>2026-12-09</lastmod></url>\n</urlset>')
sm.write_text(s, encoding='utf-8')
print('language pages:', ', '.join('/' + l + '/' for l in LANGS))

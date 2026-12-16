"""Launch-news sign-up box (waiting list, CASL consent in the page's language) for the /fr/ /es/ /fa/ /ar/ landing pages.
Used by make_lang_pages.py; run directly to add it to the existing pages: python3 tools/lang_notify.py"""
import pathlib, html, json
e = html.escape
N = {
 'fr': dict(h="Soyez parmi les premiers informés", sub="Amova Travel ouvre le 5 janvier. Laissez votre e-mail : nous vous préviendrons le jour du lancement, avec de temps en temps un conseil pour préparer vos voyages.", btn="Me prévenir", label="Adresse e-mail", ph="vous@exemple.com",
   consent="Oui, envoyez-moi un e-mail au lancement d'Amova Travel, et de temps en temps des nouvelles et des conseils de planification de voyage d'Amova Solutions Inc. Je peux me désabonner à tout moment.", fine="Nous envoyons un seul e-mail pour confirmer votre adresse.", privacy="Confidentialité",
   m=dict(bad="Veuillez saisir une adresse e-mail valide.", tick="Cochez la case pour accepter de recevoir nos e-mails.", sending="Envoi…", ok="Vérifiez votre boîte de réception et touchez le lien pour confirmer.", already="Vous êtes déjà inscrit. Merci !", err="Une erreur s'est produite. Réessayez.", net="Impossible de joindre Amova. Réessayez.")),
 'es': dict(h="Entérate el primero", sub="Amova Travel abre el 5 de enero. Déjanos tu correo y te avisaremos el día del lanzamiento, con algún consejo ocasional para planificar viajes.", btn="Avísame", label="Correo electrónico", ph="tu@ejemplo.com",
   consent="Sí, envíenme un correo cuando Amova Travel se lance y, de vez en cuando, novedades y consejos para planificar viajes de Amova Solutions Inc. Puedo darme de baja en cualquier momento.", fine="Enviamos un solo correo para confirmar tu dirección.", privacy="Privacidad",
   m=dict(bad="Introduce un correo electrónico válido.", tick="Marca la casilla para aceptar recibir correos.", sending="Enviando…", ok="Revisa tu bandeja de entrada y toca el enlace para confirmar.", already="Ya estás en la lista. ¡Gracias!", err="Algo salió mal. Inténtalo de nuevo.", net="No se pudo conectar con Amova. Inténtalo de nuevo.")),
 'fa': dict(h="اولین نفری باشید که باخبر می‌شود", sub="Amova Travel روز ۵ ژانویه راه‌اندازی می‌شود. ایمیلتان را بگذارید تا روز راه‌اندازی خبرتان کنیم، همراه با گاهی یک نکتهٔ برنامه‌ریزی سفر.", btn="خبرم کنید", label="نشانی ایمیل", ph="you@example.com",
   consent="بله، وقتی Amova Travel راه‌اندازی شد به من ایمیل بزنید و گاهی هم اخبار و نکته‌های برنامه‌ریزی سفر از Amova Solutions Inc. بفرستید. هر زمان بخواهم می‌توانم لغو اشتراک کنم.", fine="فقط یک ایمیل برای تأیید نشانی شما می‌فرستیم.", privacy="حریم خصوصی",
   m=dict(bad="لطفاً یک نشانی ایمیل درست وارد کنید.", tick="برای دریافت ایمیل، لطفاً گزینه را تیک بزنید.", sending="در حال ارسال…", ok="صندوق ایمیلتان را ببینید و برای تأیید روی پیوند بزنید.", already="شما از قبل در فهرست هستید. ممنون!", err="مشکلی پیش آمد. دوباره امتحان کنید.", net="ارتباط با Amova برقرار نشد. دوباره امتحان کنید.")),
 'ar': dict(h="كن أول من يعرف", sub="ينطلق Amova Travel في 5 يناير. اترك بريدك الإلكتروني وسنخبرك يوم الإطلاق، مع نصيحة لتخطيط السفر بين حين وآخر.", btn="أخبرني", label="البريد الإلكتروني", ph="you@example.com",
   consent="نعم، راسلوني عند إطلاق Amova Travel، ومن حين لآخر بأخبار ونصائح لتخطيط السفر من Amova Solutions Inc. يمكنني إلغاء الاشتراك في أي وقت.", fine="نرسل رسالة واحدة فقط لتأكيد عنوانك.", privacy="الخصوصية",
   m=dict(bad="يرجى إدخال بريد إلكتروني صحيح.", tick="يرجى تحديد المربع للموافقة على تلقي الرسائل.", sending="جارٍ الإرسال…", ok="تفقّد بريدك واضغط على الرابط للتأكيد.", already="أنت في القائمة بالفعل. شكرًا!", err="حدث خطأ. حاول مرة أخرى.", net="تعذّر الوصول إلى Amova. حاول مرة أخرى.")),
}
CSS = """<style>.notify{padding:40px 20px}.notify .nbox{max-width:640px;margin:0 auto;text-align:center;background:#fff;border:1px solid rgba(12,22,51,.08);border-radius:28px;padding:0 28px 32px;overflow:hidden;box-shadow:0 30px 60px -40px rgba(12,22,51,.35)}
.notify .nart{display:block;width:calc(100% + 56px);margin:0 -28px 22px;height:auto;aspect-ratio:16/8;object-fit:cover;-webkit-mask-image:linear-gradient(#000 70%,transparent);mask-image:linear-gradient(#000 70%,transparent)}.notify .nrow{display:flex;gap:10px;margin:18px 0 12px}.notify input[type=email]{flex:1;min-width:0;font:inherit;padding:14px 18px;border-radius:999px;border:1px solid #cfd4de;background:#fbfaf7;direction:ltr}
.notify .nrow button{font:inherit;font-weight:600;border:0;border-radius:999px;padding:14px 22px;background:#30D5C8;color:#0c1633;cursor:pointer}.notify .nrow button:disabled{opacity:.6}
.notify .ncon{display:flex;gap:10px;align-items:flex-start;text-align:start;font-size:14px;color:#4a5268;line-height:1.6;cursor:pointer}.notify .ncon input{margin-top:4px;width:18px;height:18px;accent-color:#30D5C8;flex:none}
.notify .nmsg{min-height:1.4em;margin:12px 0 0;font-weight:600;color:#075a50}.notify .nmsg.err{color:#b42318}.notify .nfine{font-size:12.5px;color:#5d6478;margin:14px 0 0}
.notify .vh{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}@media (max-width:560px){.notify .nrow{flex-direction:column}.notify .nbox{padding:0 18px 26px}.notify .nart{width:calc(100% + 36px);margin:0 -18px 18px}}</style>"""
def block(l):
    t = N[l]
    js = """<script>(function(){var T=%s,f=document.getElementById('wlForm');if(!f)return;var m=document.getElementById('wlMsg');
f.addEventListener('submit',function(e){e.preventDefault();var em=document.getElementById('wlEmail').value.trim(),ok=document.getElementById('wlOk').checked;m.className='nmsg';
if(!/^[^@\\s]+@[^@\\s]+\\.[a-z]{2,}$/i.test(em)){m.className='nmsg err';m.textContent=T.bad;return;}
if(!ok){m.className='nmsg err';m.textContent=T.tick;return;}
var b=f.querySelector('button');b.disabled=true;m.textContent=T.sending;
fetch('https://api.amovatravel.com/waitlist',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:em,consent:true,src:'lang-%s',lang:'%s'})})
.then(function(r){return r.json().then(function(j){return[r.ok,j]})}).then(function(x){b.disabled=false;if(x[0]){m.textContent=x[1].already?T.already:T.ok;f.reset();}else{m.className='nmsg err';m.textContent=T.err;}})
.catch(function(){b.disabled=false;m.className='nmsg err';m.textContent=T.net;});});})();</script>""" % (json.dumps(t['m'], ensure_ascii=False), l, l)
    return f'''<section id="notify" class="notify"><div class="nbox"><img class="nart" src="../assets/city/hero.webp" alt="" width="1280" height="720" loading="lazy">
<h2>{e(t['h'])}</h2><p class="sub">{e(t['sub'])}</p>
<form id="wlForm" novalidate><label class="vh" for="wlEmail">{e(t['label'])}</label><div class="nrow"><input id="wlEmail" type="email" autocomplete="email" placeholder="{e(t['ph'])}" required><button type="submit">{e(t['btn'])}</button></div>
<label class="ncon"><input id="wlOk" type="checkbox"> <span>{e(t['consent'])}</span></label>
<p id="wlMsg" class="nmsg" role="status" aria-live="polite"></p></form>
<p class="nfine">{e(t['fine'])} Amova Solutions Inc., 1500 Fern Street, North Vancouver, BC V7J 0E6, Canada · <a href="../privacy.html#waitlist">{e(t['privacy'])}</a></p>
</div></section>
{CSS}
{js}
'''
MARK = '<section><p><a href="../about.html"'
def add(page, l):
    if 'id="notify"' in page: return page
    return page.replace(MARK, block(l) + MARK, 1)
if __name__ == '__main__':
    root = pathlib.Path(__file__).resolve().parent.parent
    for l in N:
        p = root / l / 'index.html'; s = p.read_text(encoding='utf-8'); n = add(s, l)
        assert n != s or 'id="notify"' in s, l
        p.write_text(n, encoding='utf-8'); print('notify box:', l)

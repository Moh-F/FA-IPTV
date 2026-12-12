// Buy page for app licences: /buy?app=fa-iptv&d=FA-XXXX-XXXX (or &fp=<fingerprint>) [&l=ar|en|de] [#k=<licence key>]
//   - shows the device and its state, the plans with prices in the buyer's currency, and the payment ways that
//     the owner turned on (card via Stripe, crypto, manual transfer), plus "I have a code" and a donate link
//   - after paying: /buy?app=…&o=<order> waits for the payment and shows the licence end, its key and bundle codes
//   - with the licence key (#k=… from the app, or typed): "Manage / cancel subscription" (Stripe portal)
// The licence starts right away, so the buyer must agree to that and to losing the 14-day withdrawal right
// (EU rule for digital content) before any payment. No external scripts, nothing stored in the browser.

const HEADERS = {
  "content-type": "text/html; charset=utf-8", "cache-control": "no-store",
  "x-frame-options": "DENY", "referrer-policy": "no-referrer", "x-content-type-options": "nosniff",
  "content-security-policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
};
export function buyPage() { return new Response(BUY, { headers: HEADERS }); }

export const BUY = String.raw`<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark"><meta name="robots" content="noindex"><title>Licence</title>
<style>
:root{--bg:#f4f6fb;--card:#fff;--fg:#0f172a;--mut:#475569;--line:#cbd5e1;--acc:#0f766e;--accfg:#fff;--err:#b91c1c;--warn:#92400e;--chip:#e2e8f0}
@media (prefers-color-scheme:dark){:root{--bg:#0b1220;--card:#172033;--fg:#f8fafc;--mut:#cbd5e1;--line:#475569;--acc:#2dd4bf;--accfg:#04201c;--err:#fca5a5;--warn:#fcd34d;--chip:#24314a}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:17px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans Arabic",sans-serif}
main{max-width:620px;margin:0 auto;padding:16px 14px 48px}
header{display:flex;align-items:center;gap:10px;margin-bottom:12px}header h1{font-size:21px;margin:0;flex:1}
select{padding:6px 8px;border-radius:8px;border:1px solid var(--line);background:var(--card);color:var(--fg);font:inherit;font-size:14px}
h2{font-size:18px;margin:0 0 8px}p{color:var(--mut);margin:4px 0 10px}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px;margin:0 0 12px}
label{display:block;font-weight:600;margin:10px 0 4px;font-size:15px}
input[type=text],input[type=email]{width:100%;padding:11px;border-radius:10px;border:1px solid var(--line);background:var(--bg);color:var(--fg);font:inherit}
.ltr{direction:ltr;unicode-bidi:isolate}.code{font-family:ui-monospace,Consolas,monospace;letter-spacing:.04em}
.row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.grow{flex:1 1 auto;min-width:0}
button{font:inherit;cursor:pointer}
.go{padding:12px 16px;border:0;border-radius:11px;background:var(--acc);color:var(--accfg);font-weight:700;width:100%;margin-top:8px}
.sec{padding:10px 13px;border:1px solid var(--line);border-radius:10px;background:var(--card);color:var(--fg);font-weight:600;font-size:15px}
button:disabled{opacity:.5;cursor:default}
.plans{display:grid;gap:8px}.plan{display:flex;gap:10px;align-items:center;padding:12px;border:2px solid var(--line);border-radius:12px;cursor:pointer}
.plan.on{border-color:var(--acc)}.plan b{font-size:18px}.plan .pr{margin-inline-start:auto;font-weight:800;font-size:19px}
.plan small{display:block;color:var(--mut);font-size:13px}
.chip{display:inline-block;padding:1px 9px;border-radius:99px;background:var(--chip);font-size:13px;font-weight:700}
.chip.ok{background:var(--acc);color:var(--accfg)}.chip.bad{background:var(--err);color:#fff}
.agree{display:flex;gap:10px;align-items:flex-start;font-size:14px;color:var(--fg);margin:12px 0 4px;font-weight:500}.agree input{margin-top:4px;width:20px;height:20px;flex:0 0 auto}
.msg{margin:10px 0 0;font-weight:600;min-height:1em}.err{color:var(--err)}.ok{color:var(--acc)}
pre{white-space:pre-wrap;background:var(--bg);border:1px solid var(--line);border-radius:10px;padding:10px;font:inherit;font-size:15px;margin:8px 0}
footer{font-size:13px;color:var(--mut);text-align:center;margin-top:18px}footer a{color:var(--mut);margin:0 6px}
[hidden]{display:none!important}
</style></head><body><main id="app"></main><script>
"use strict";
var T={
ar:{lang:"اللغة",title:"ترخيص التطبيق",dev:"رقم الجهاز",dev_hint:"تجده في التطبيق: الإعدادات ← الترخيص.",show:"عرض",nodev:"لم نجد هذا الجهاز. افتح التطبيق مرة وهو متصل بالإنترنت ثم حاول.",
 st_off:"التراخيص غير مفعّلة بعد: التطبيق يعمل بدون قيود.",st_trial:"تجربة مجانية حتى",st_active:"مرخّص حتى",st_grace:"انتهى الترخيص (مهلة) في",st_expired:"انتهت التجربة أو الترخيص في",st_blocked:"هذا الجهاز موقوف. تواصل مع الدعم.",
 renews:"يتجدد تلقائياً",ends:"ينتهي ولا يتجدد",plans:"اختر المدة",per_dev:"لهذا الجهاز",devices:"أجهزة (أكواد للأجهزة الأخرى)",auto:"يتجدد تلقائياً، يمكن إلغاؤه بأي وقت",once:"دفعة واحدة",
 cur:"العملة",pay:"الدفع",card:"بطاقة / Apple Pay / Google Pay",crypto:"عملات مشفّرة (USDT، USDC…)",manual:"تحويل يدوي",no_rail:"الدفع أونلاين غير متاح حالياً. استخدم كود تفعيل أو تواصل مع الدعم.",
 agree:"أريد أن يبدأ الترخيص فوراً، وأعلم أنني أفقد بذلك حق الإلغاء خلال 14 يوماً.",terms:"شروط البيع",email:"بريدك للإيصال (اختياري)",
 crypto_once:"بالعملات المشفّرة: دفعة واحدة لمدة واحدة، بدون تجديد تلقائي.",
 manual_ref:"اكتب هذا الرقم في ملاحظة التحويل:",manual_amount:"المبلغ:",manual_done:"دفعت",manual_note:"رقم العملية أو اسم المحوِّل (اختياري)",manual_wait:"شكراً. سيُفعَّل الترخيص بعد تأكيد التحويل. يمكنك إغلاق الصفحة.",
 code_t:"عندي كود تفعيل",code:"الكود",redeem:"تفعيل",code_ok:"تم! الترخيص فعّال حتى",code_bad:"الكود غير صحيح.",code_used:"هذا الكود مستخدم.",
 manage_t:"إدارة الاشتراك",key:"مفتاح الترخيص",manage:"إدارة / إلغاء الاشتراك",key_bad:"المفتاح غير صحيح.",nosub:"لا يوجد اشتراك متجدد لهذا الترخيص.",
 donate:"ادعم التطوير ❤",wait:"بانتظار تأكيد الدفع…",paid:"تم الدفع. الترخيص فعّال حتى",paid_key:"احتفظ بمفتاح الترخيص لنقله لجهاز جديد:",paid_codes:"أكواد الأجهزة الأخرى (كل كود لجهاز واحد):",
 back:"العودة للتطبيق: الترخيص يظهر خلال دقيقة، أو اضغط «فحص الآن» في الإعدادات ← الترخيص.",refunded:"أُعيد المبلغ لهذا الطلب.",failed:"لم يكتمل الدفع.",slow:"لم يصل التأكيد بعد. إذا دفعت، سيُفعَّل الترخيص تلقائياً خلال دقائق.",
 err:"حدث خطأ، حاول مرة أخرى.",wait429:"محاولات كثيرة، انتظر قليلاً.",seller:"البائع",impressum:"بيانات الناشر",privacy:"الخصوصية",support:"الدعم",days:"يوم",y1:"سنة",y2:"سنتان"},
en:{lang:"Language",title:"App licence",dev:"Device number",dev_hint:"Find it in the app: Settings → Licence.",show:"Show",nodev:"Device not found. Open the app once while online, then try again.",
 st_off:"Licences are not switched on yet: the app works without limits.",st_trial:"Free trial until",st_active:"Licensed until",st_grace:"Licence ended (grace) on",st_expired:"Trial or licence ended on",st_blocked:"This device is blocked. Please contact support.",
 renews:"renews automatically",ends:"ends, does not renew",plans:"Choose a period",per_dev:"for this device",devices:"devices (codes for the other devices)",auto:"Renews automatically, cancel any time",once:"One payment",
 cur:"Currency",pay:"Payment",card:"Card / Apple Pay / Google Pay",crypto:"Crypto (USDT, USDC…)",manual:"Manual transfer",no_rail:"Online payment is not available right now. Use an activation code or contact support.",
 agree:"I want the licence to start right away and I know that I lose my 14-day right of withdrawal.",terms:"Terms of sale",email:"Your e-mail for the receipt (optional)",
 crypto_once:"With crypto: one payment for one period, no automatic renewal.",
 manual_ref:"Put this number in the transfer note:",manual_amount:"Amount:",manual_done:"I have paid",manual_note:"Transaction id or sender name (optional)",manual_wait:"Thank you. The licence starts once the transfer is confirmed. You can close this page.",
 code_t:"I have an activation code",code:"Code",redeem:"Activate",code_ok:"Done! Licensed until",code_bad:"Wrong code.",code_used:"This code was already used.",
 manage_t:"Manage subscription",key:"Licence key",manage:"Manage / cancel subscription",key_bad:"Wrong key.",nosub:"This licence has no renewing subscription.",
 donate:"Support development ❤",wait:"Waiting for the payment…",paid:"Paid. Licensed until",paid_key:"Keep the licence key to move it to a new device:",paid_codes:"Codes for your other devices (one device each):",
 back:"Back to the app: the licence shows within a minute, or press \"Check now\" in Settings → Licence.",refunded:"This order was refunded.",failed:"The payment did not go through.",slow:"No confirmation yet. If you paid, the licence starts by itself within minutes.",
 err:"Something went wrong, please try again.",wait429:"Too many tries, please wait a little.",seller:"Seller",impressum:"Imprint",privacy:"Privacy",support:"Support",days:"days",y1:"1 year",y2:"2 years"},
de:{lang:"Sprache",title:"App-Lizenz",dev:"Gerätenummer",dev_hint:"Steht in der App: Einstellungen → Lizenz.",show:"Anzeigen",nodev:"Gerät nicht gefunden. Öffne die App einmal mit Internet und versuche es erneut.",
 st_off:"Lizenzen sind noch nicht eingeschaltet: die App läuft ohne Einschränkung.",st_trial:"Kostenlos testen bis",st_active:"Lizenziert bis",st_grace:"Lizenz abgelaufen (Kulanz) am",st_expired:"Test oder Lizenz abgelaufen am",st_blocked:"Dieses Gerät ist gesperrt. Bitte den Support kontaktieren.",
 renews:"verlängert sich automatisch",ends:"läuft aus, keine Verlängerung",plans:"Laufzeit wählen",per_dev:"für dieses Gerät",devices:"Geräte (Codes für die weiteren Geräte)",auto:"Verlängert sich automatisch, jederzeit kündbar",once:"Einmalige Zahlung",
 cur:"Währung",pay:"Zahlung",card:"Karte / Apple Pay / Google Pay",crypto:"Krypto (USDT, USDC…)",manual:"Überweisung",no_rail:"Online-Zahlung ist gerade nicht möglich. Nutze einen Aktivierungscode oder den Support.",
 agree:"Ich möchte, dass die Lizenz sofort beginnt, und weiß, dass ich dadurch mein 14-tägiges Widerrufsrecht verliere.",terms:"Verkaufsbedingungen",email:"Deine E-Mail für den Beleg (optional)",
 crypto_once:"Mit Krypto: eine Zahlung für eine Laufzeit, keine automatische Verlängerung.",
 manual_ref:"Diese Nummer in den Verwendungszweck schreiben:",manual_amount:"Betrag:",manual_done:"Ich habe bezahlt",manual_note:"Transaktions-ID oder Name des Absenders (optional)",manual_wait:"Danke. Die Lizenz startet, sobald die Zahlung bestätigt ist. Du kannst die Seite schließen.",
 code_t:"Ich habe einen Aktivierungscode",code:"Code",redeem:"Aktivieren",code_ok:"Fertig! Lizenziert bis",code_bad:"Falscher Code.",code_used:"Dieser Code wurde schon benutzt.",
 manage_t:"Abo verwalten",key:"Lizenzschlüssel",manage:"Abo verwalten / kündigen",key_bad:"Falscher Schlüssel.",nosub:"Zu dieser Lizenz gibt es kein laufendes Abo.",
 donate:"Entwicklung unterstützen ❤",wait:"Warte auf die Zahlung…",paid:"Bezahlt. Lizenziert bis",paid_key:"Den Lizenzschlüssel aufbewahren, um die Lizenz auf ein neues Gerät zu übertragen:",paid_codes:"Codes für deine weiteren Geräte (je ein Gerät):",
 back:"Zurück zur App: die Lizenz erscheint innerhalb einer Minute, oder „Jetzt prüfen“ in Einstellungen → Lizenz.",refunded:"Diese Bestellung wurde erstattet.",failed:"Die Zahlung ist nicht durchgegangen.",slow:"Noch keine Bestätigung. Wenn du bezahlt hast, startet die Lizenz in wenigen Minuten von selbst.",
 err:"Etwas ist schiefgegangen, bitte erneut versuchen.",wait429:"Zu viele Versuche, bitte kurz warten.",seller:"Verkäufer",impressum:"Impressum",privacy:"Datenschutz",support:"Support",days:"Tage",y1:"1 Jahr",y2:"2 Jahre"}};
var Q=new URLSearchParams(location.search),H=new URLSearchParams(location.hash.slice(1));
var L=Q.get("l")||((navigator.language||"").slice(0,2));if(!T[L])L="en";
var APP=Q.get("app")||"fa-iptv",DEV=Q.get("fp")||Q.get("d")||"",INFO=null,PLAN=null,CUR=null,BUSY=false;
function t(k){return T[L][k]||T.en[k]||k}
function $(id){return document.getElementById(id)}
function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function day(ms){return new Date(ms).toLocaleDateString(L==="ar"?"ar-u-nu-latn":L,{year:"numeric",month:"long",day:"numeric"})}
function money(a,c){try{return new Intl.NumberFormat(L==="ar"?"ar-u-nu-latn":L,{style:"currency",currency:c}).format(a/100)}catch(e){return (a/100).toFixed(2)+" "+c}}
function api(path,body){return fetch(path,body?{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)}:{}).then(function(r){return r.json().then(function(j){j._s=r.status;return j},function(){return{_s:r.status,error:"net"}})},function(){return{_s:0,error:"net"}})}
function errText(j){return j._s===429?t("wait429"):t("err")}
function planName(p){return (p.label&&p.label[L])||(p.days===365?t("y1"):p.days===730?t("y2"):p.days+" "+t("days"))}
function shell(inner){document.documentElement.lang=L;document.documentElement.dir=L==="ar"?"rtl":"ltr";
 var langs='<select id="lang" aria-label="'+t("lang")+'">'+["ar","en","de"].map(function(x){return '<option value="'+x+'"'+(x===L?" selected":"")+">"+{ar:"العربية",en:"English",de:"Deutsch"}[x]+"</option>"}).join("")+"</select>";
 $("app").innerHTML="<header><h1>"+esc((INFO&&INFO.name)||"")+" · "+t("title")+"</h1>"+langs+"</header>"+inner+footer();
 $("lang").onchange=function(){L=this.value;render()}}
function footer(){if(!INFO)return "";var g=INFO.legal||{},a=[];
 if(g.terms)a.push('<a href="'+esc(g.terms)+'" target="_blank" rel="noopener">'+t("terms")+"</a>");
 if(g.privacy)a.push('<a href="'+esc(g.privacy)+'" target="_blank" rel="noopener">'+t("privacy")+"</a>");
 if(g.impressum)a.push('<a href="'+esc(g.impressum)+'" target="_blank" rel="noopener">'+t("impressum")+"</a>");
 if(g.support)a.push('<a href="'+esc(g.support)+'" target="_blank" rel="noopener">'+t("support")+"</a>");
 return "<footer>"+(g.seller?t("seller")+": "+esc(g.seller)+"<br>":"")+a.join("")+"</footer>"}
function render(){if(Q.get("o"))return order();if(!INFO)return load();
 var d=INFO.device,h="";
 h+='<div class="card"><label for="dev">'+t("dev")+'</label><div class="row"><input type="text" id="dev" class="grow ltr code" value="'+esc(d?d.pub:(DEV.length===64?"":DEV))+'" placeholder="'+esc(INFO.prefix)+'-XXXX-XXXX" autocomplete="off"><button class="sec" id="devGo">'+t("show")+'</button></div><p>'+t("dev_hint")+"</p>";
 if(DEV&&!d)h+='<p class="err">'+t("nodev")+"</p>";
 if(d){var s=d.st,line=s==="off"?t("st_off"):s==="blocked"?t("st_blocked"):t("st_"+s)+" "+day(d.exp);
  h+='<p><span class="chip '+(s==="active"?"ok":s==="expired"||s==="blocked"?"bad":"")+'">'+esc(d.model||d.pub)+"</span> "+esc(line)+(d.sub&&s==="active"?" · "+(d.sub.cancelAtEnd||d.sub.state==="canceled"?t("ends"):t("renews")):"")+"</p>"}
 h+="</div>";
 if(d&&d.st!=="blocked"){
  var R=INFO.rails,any=R.card||R.crypto||R.manual;
  h+='<div class="card"><h2>'+t("plans")+'</h2><div class="plans">'+INFO.plans.map(function(p){var a=p.prices[CUR];if(!a)return "";
    return '<div class="plan'+(PLAN===p.id?" on":"")+'" data-p="'+esc(p.id)+'"><input type="radio" name="plan"'+(PLAN===p.id?" checked":"")+'><div><b>'+esc(planName(p))+"</b><small>"+(p.devices>1?p.devices+" "+t("devices"):t("per_dev"))+" · "+(p.recurring&&R.card?t("auto"):t("once"))+'</small></div><span class="pr ltr">'+money(a,CUR)+"</span></div>"}).join("")+"</div>";
  if(INFO.curs.length>1)h+='<label for="cur">'+t("cur")+'</label><select id="cur">'+INFO.curs.map(function(c){return '<option'+(c===CUR?" selected":"")+">"+c+"</option>"}).join("")+"</select>";
  if(any){h+='<label class="agree"><input type="checkbox" id="agree"><span>'+t("agree")+(INFO.legal.terms?' (<a href="'+esc(INFO.legal.terms)+'" target="_blank" rel="noopener">'+t("terms")+"</a>)":"")+"</span></label>";
   h+='<label for="email">'+t("email")+'</label><input type="email" id="email" class="ltr" autocomplete="email">';
   if(R.card)h+='<button class="go" data-r="card">'+t("card")+"</button>";
   if(R.crypto)h+='<button class="go" data-r="crypto">'+t("crypto")+'</button><p>'+t("crypto_once")+"</p>";
   if(R.manual)h+='<button class="go" data-r="manual">'+t("manual")+"</button>";
  }else h+='<p class="warn">'+t("no_rail")+"</p>";
  h+='<div class="msg" id="pmsg"></div><div id="manual"></div></div>';
  h+='<div class="card"><h2>'+t("code_t")+'</h2><div class="row"><input type="text" id="code" class="grow ltr code" placeholder="XXXX-XXXX-XXXX" maxlength="14" autocomplete="off"><button class="sec" id="redeem">'+t("redeem")+'</button></div><div class="msg" id="cmsg"></div></div>'}
 h+='<div class="card"><h2>'+t("manage_t")+'</h2><div class="row"><input type="text" id="key" class="grow ltr code" placeholder="XXXX-XXXX-XXXX-XXXX" maxlength="19" value="'+esc(H.get("k")||"")+'" autocomplete="off"><button class="sec" id="manage">'+t("manage")+'</button></div><div class="msg" id="kmsg"></div></div>';
 if(INFO.donate)h+='<div class="card"><a class="sec" style="display:block;text-align:center;text-decoration:none" href="'+esc(INFO.donate)+'" target="_blank" rel="noopener">'+t("donate")+"</a></div>";
 shell(h);wire()}
function wire(){$("devGo").onclick=function(){DEV=$("dev").value.trim();INFO=null;load()};
 $("dev").onkeydown=function(e){if(e.key==="Enter")$("devGo").click()};
 [].forEach.call(document.querySelectorAll(".plan"),function(el){el.onclick=function(){PLAN=el.getAttribute("data-p");render()}});
 if($("cur"))$("cur").onchange=function(){CUR=this.value;render()};
 [].forEach.call(document.querySelectorAll("[data-r]"),function(b){b.onclick=function(){start(b.getAttribute("data-r"))}});
 if($("agree"))$("agree").onchange=function(){$("pmsg").textContent=""};if($("redeem"))$("redeem").onclick=redeem;$("manage").onclick=manage;
 if($("code"))$("code").oninput=function(){var v=this.value.toUpperCase().replace(/[^0-9A-Z]/g,"").replace(/[IL]/g,"1").replace(/O/g,"0").replace(/U/g,"V").slice(0,12);this.value=v.replace(/(.{4})(?=.)/g,"$1-")};
 $("key").oninput=function(){var v=this.value.toUpperCase().replace(/[^0-9A-Z]/g,"").slice(0,16);this.value=v.replace(/(.{4})(?=.)/g,"$1-")}}
function load(){shell('<div class="card"><p>…</p></div>');
 api("/v1/pay/info?app="+encodeURIComponent(APP)+"&d="+encodeURIComponent(DEV)+(CUR?"&cur="+CUR:"")).then(function(j){if(j.error){shell('<div class="card"><p class="err">'+errText(j)+"</p></div>");return}
  INFO=j;CUR=CUR&&j.curs.indexOf(CUR)>=0?CUR:j.cur;
  if(!PLAN||!j.plans.some(function(p){return p.id===PLAN}))PLAN=(j.plans.filter(function(p){return p.prices[CUR]})[0]||j.plans[0]||{}).id;render()})}
function start(rail){if(BUSY)return;var m=$("pmsg");m.className="msg err";
 if(!$("agree").checked){m.textContent=t("agree");$("agree").focus();return}
 BUSY=true;m.className="msg";m.textContent="…";
 api("/v1/pay/start",{app:APP,d:DEV.length===64?DEV:INFO.device.pub,plan:PLAN,cur:CUR,rail:rail,consent:true,email:$("email").value.trim(),lang:L}).then(function(j){BUSY=false;
  if(j.url){location.href=j.url;return}
  if(j.order&&rail==="manual"){m.textContent="";$("manual").innerHTML="<p>"+t("manual_amount")+' <b class="ltr">'+money(j.amount,j.cur)+"</b></p><pre>"+esc(j.text)+"</pre><p>"+t("manual_ref")+'</p><pre class="ltr code" style="font-size:20px;text-align:center">'+esc(j.ref)+'</pre><label for="mnote">'+t("manual_note")+'</label><input type="text" id="mnote"><button class="go" id="mdone">'+t("manual_done")+"</button>";
   $("mdone").onclick=function(){api("/v1/pay/claim",{id:j.order,note:$("mnote").value.trim()}).then(function(){$("manual").innerHTML='<p class="ok">'+t("manual_wait")+"</p>"})};return}
  m.className="msg err";m.textContent=errText(j)})}
function redeem(){var c=$("code").value,m=$("cmsg");m.className="msg";m.textContent="…";
 api("/v1/pay/redeem",{app:APP,d:DEV.length===64?DEV:INFO.device.pub,code:c}).then(function(j){if(j.ok){m.className="msg ok";m.textContent=t("code_ok")+" "+day(j.exp);setTimeout(function(){INFO=null;load()},2500);return}
  m.className="msg err";m.textContent=j.error==="used"?t("code_used"):j.error==="code"?t("code_bad"):errText(j)})}
function manage(){var m=$("kmsg");m.className="msg";m.textContent="…";
 api("/v1/pay/portal",{app:APP,key:$("key").value}).then(function(j){if(j.url){location.href=j.url;return}
  m.className="msg err";m.textContent=j.error==="key"?t("key_bad"):j.error==="nosub"?t("nosub"):errText(j)})}
function order(){var id=Q.get("o"),n=0;
 function poll(){api("/v1/pay/order?id="+encodeURIComponent(id)).then(function(j){
  if(!INFO&&j.app){APP=j.app;api("/v1/pay/info?app="+encodeURIComponent(APP)).then(function(i){if(!i.error){INFO=i;INFO.device=null}draw(j)})}else draw(j);
  if(j.state!=="paid"&&j.state!=="refunded"&&j.state!=="failed"&&++n<40)setTimeout(poll,3000)})}
 function draw(j){var h='<div class="card">';
  if(j.state==="paid"){h+='<h2 class="ok">✓ '+t("paid")+" "+(j.end?day(j.end):"")+"</h2>";if(j.pub)h+='<p class="ltr code">'+esc(j.pub)+"</p>";
   if(j.key)h+="<p>"+t("paid_key")+'</p><pre class="ltr code" style="font-size:19px;text-align:center">'+esc(j.key.replace(/(.{4})(?=.)/g,"$1-"))+"</pre>";
   if(j.codes&&j.codes.length)h+="<p>"+t("paid_codes")+'</p><pre class="ltr code">'+esc(j.codes.join("\n"))+"</pre>";
   h+="<p>"+t("back")+"</p>"}
  else if(j.state==="refunded")h+='<p class="err">'+t("refunded")+"</p>";
  else if(j.state==="failed"||j.error)h+='<p class="err">'+t("failed")+"</p>";
  else h+="<p>"+(n>=40?t("slow"):t("wait"))+"</p>";
  shell(h+"</div>")}
 shell('<div class="card"><p>'+t("wait")+"</p></div>");poll()}
render();
</script></body></html>`;

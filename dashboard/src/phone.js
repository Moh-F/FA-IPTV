// Phone page of FA IPTV: the TV shows a QR code with a link to /p#<relay id>.<key>.<lang>.
// What is typed here is encrypted in the browser (AES-256-GCM, key from the #fragment, which never
// reaches the server) and dropped into the relay, where only the TV can read it.

export const PHONE = `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark"><title>FA IPTV</title>
<style>
:root{--bg:#f4f6fb;--card:#fff;--fg:#0f172a;--mut:#475569;--line:#cbd5e1;--acc:#0f766e;--accfg:#fff;--err:#b91c1c}
@media (prefers-color-scheme:dark){:root{--bg:#0b1220;--card:#172033;--fg:#f8fafc;--mut:#cbd5e1;--line:#475569;--acc:#2dd4bf;--accfg:#04201c;--err:#fca5a5}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:17px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans Arabic",sans-serif}
main{max-width:460px;margin:0 auto;padding:20px 16px 40px}h1{font-size:22px;margin:4px 0 2px}p{color:var(--mut);margin:4px 0 16px}
.tabs{display:flex;gap:6px;margin:0 0 14px}.tabs button{flex:1;padding:10px 6px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--fg);font:inherit;font-size:15px;font-weight:600}
.tabs button.on{background:var(--acc);color:var(--accfg);border-color:var(--acc)}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px}
.mask{position:relative}.mask input,.mask .ghost{font-family:ui-monospace,Consolas,monospace;letter-spacing:.06em}.mask .ghost{position:absolute;inset:0;padding:13px;pointer-events:none;white-space:pre;overflow:hidden;direction:ltr;text-align:left}
.mask .ghost i{font-style:normal;visibility:hidden}.mask .ghost b{font-weight:inherit;color:var(--mut);opacity:.6}
label{display:block;font-weight:600;margin:10px 0 4px}input{width:100%;padding:12px;border-radius:10px;border:1px solid var(--line);background:var(--bg);color:var(--fg);font:inherit;direction:ltr}
.go{width:100%;margin-top:16px;padding:14px;border:0;border-radius:12px;background:var(--acc);color:var(--accfg);font:inherit;font-weight:700;font-size:18px}
.go:disabled{opacity:.6}.msg{margin-top:14px;font-weight:600}.err{color:var(--err)}.ok{color:var(--acc);font-size:20px;text-align:center}
.lock{font-size:13px;color:var(--mut);margin-top:14px}[hidden]{display:none}
</style></head><body><main>
<h1 id="t"></h1><p id="s"></p>
<div class="tabs"><button data-k="xtream" class="on">Xtream</button><button data-k="m3u">M3U</button><button data-k="sync" id="tsync"></button></div>
<form class="card" id="f" autocomplete="off">
 <div data-for="xtream"><label id="lsrv"></label><input name="server" inputmode="url" placeholder="http://example.com:8080">
  <label id="lusr"></label><input name="user" autocapitalize="off"><label id="lpw"></label><input name="pass" type="password" autocapitalize="off"></div>
 <div data-for="m3u" hidden><label id="lurl"></label><input name="url" inputmode="url" placeholder="http://…/get.php?…"><label id="lepg"></label><input name="epg" inputmode="url" placeholder="http://…/epg.xml.gz"></div>
 <div data-for="sync" hidden><label id="lcode"></label><div class="mask"><input name="code" id="code" autocapitalize="characters" autocomplete="off" spellcheck="false" maxlength="19" style="text-align:left"><span class="ghost" id="ghost" aria-hidden="true"><i id="gt"></i><b id="gr">____-____-____-____</b></span></div><p id="hcode" style="margin:8px 0 0;font-size:14px"></p></div>
 <div data-for="xtream m3u"><label id="lname"></label><input name="name"></div>
 <button class="go" id="go"></button><div class="msg" id="m"></div><div class="lock" id="lock"></div>
</form>
<div class="card ok" id="done" hidden></div>
</main><script>
var T={
ar:{t:"إعداد FA IPTV من الجوال",s:"اكتب بيانات اشتراكك هنا، وستظهر فوراً على التلفاز.",sync:"رمز المزامنة",srv:"عنوان السيرفر",usr:"اسم المستخدم",pw:"كلمة المرور",url:"رابط قائمة M3U",epg:"رابط دليل البرامج EPG (اختياري)",code:"رمز المزامنة من جهازك الآخر",hcode:"تجده في الجهاز الآخر: الإعدادات ← المزامنة. سيُنقل كل شيء تلقائياً: السيرفرات والمفضلة وسجل المشاهدة والإعدادات.",name:"الاسم (اختياري)",go:"إرسال إلى التلفاز",ok:"✓ تم الإرسال. انظر إلى التلفاز.",bad:"الرابط غير صالح. امسح رمز QR من التلفاز مرة أخرى.",fill:"يرجى تعبئة الحقول المطلوبة.",net:"تعذر الإرسال. تحقق من الإنترنت وحاول مرة أخرى.",old:"انتهت صلاحية الرمز. اعرض رمز QR جديداً على التلفاز.",lock:"🔒 تُشفَّر البيانات على جوالك قبل الإرسال، ولا يستطيع قراءتها إلا التلفاز."},
en:{t:"Set up FA IPTV from your phone",s:"Type your subscription here, it appears on the TV right away.",sync:"Sync code",srv:"Server address",usr:"Username",pw:"Password",url:"M3U playlist link",epg:"Programme guide (EPG) link (optional)",code:"Sync code from your other device",hcode:"On the other device: Settings → Sync. Everything comes over by itself: servers, favourites, watch history, settings.",name:"Name (optional)",go:"Send to the TV",ok:"✓ Sent. Look at the TV.",bad:"This link is not valid. Scan the QR code on the TV again.",fill:"Please fill in the required fields.",net:"Could not send. Check the internet and try again.",old:"This code has expired. Show a new QR code on the TV.",lock:"🔒 Encrypted on your phone before sending; only the TV can read it."},
de:{t:"FA IPTV vom Handy einrichten",s:"Gib dein Abo hier ein, es erscheint sofort auf dem Fernseher.",sync:"Sync-Code",srv:"Serveradresse",usr:"Benutzername",pw:"Passwort",url:"M3U-Playlist-Link",epg:"Programmführer (EPG), optional",code:"Sync-Code vom anderen Gerät",hcode:"Auf dem anderen Gerät: Einstellungen → Synchronisierung. Alles kommt von selbst mit: Server, Favoriten, Verlauf, Einstellungen.",name:"Name (optional)",go:"An den Fernseher senden",ok:"✓ Gesendet. Schau auf den Fernseher.",bad:"Dieser Link ist ungültig. Scanne den QR-Code am Fernseher erneut.",fill:"Bitte die nötigen Felder ausfüllen.",net:"Senden fehlgeschlagen. Internet prüfen und erneut versuchen.",old:"Der Code ist abgelaufen. Zeige am Fernseher einen neuen QR-Code an.",lock:"🔒 Wird auf dem Handy verschlüsselt; nur der Fernseher kann es lesen."}};
var h=location.hash.slice(1).split("."),sid=h[0]||"",kb=h[1]||"",lang=T[h[2]]?h[2]:((navigator.language||"en").slice(0,2) in T?(navigator.language||"en").slice(0,2):"en"),L=T[lang],kind="xtream";
document.documentElement.lang=lang;document.documentElement.dir=lang==="ar"?"rtl":"ltr";
function $(i){return document.getElementById(i)}
$("t").textContent=L.t;$("s").textContent=L.s;$("tsync").textContent=L.sync;$("lsrv").textContent=L.srv;$("lusr").textContent=L.usr;$("lpw").textContent=L.pw;
$("lurl").textContent=L.url;$("lepg").textContent=L.epg;$("lcode").textContent=L.code;$("hcode").textContent=L.hcode;$("lname").textContent=L.name;$("go").textContent=L.go;$("lock").textContent=L.lock;
function b64u(s){s=s.replace(/-/g,"+").replace(/_/g,"/");while(s.length%4)s+="=";var b=atob(s),a=new Uint8Array(b.length);for(var i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return a}
function msg(t,e){var m=$("m");m.textContent=t;m.className="msg"+(e?" err":"")}
var ok=/^[A-Za-z0-9_-]{24,64}$/.test(sid)&&kb.length>=43&&window.crypto&&crypto.subtle;
if(!ok){msg(L.bad,1);$("go").disabled=true}
Array.prototype.forEach.call(document.querySelectorAll(".tabs button"),function(b){b.onclick=function(e){e.preventDefault();kind=b.dataset.k;
 Array.prototype.forEach.call(document.querySelectorAll(".tabs button"),function(x){x.classList.toggle("on",x===b)});
 Array.prototype.forEach.call(document.querySelectorAll("[data-for]"),function(d){d.hidden=d.dataset.for.split(" ").indexOf(kind)<0});msg("")}});
// sync code field: FA.CodeMask.sync of the apps (only its characters, upper case, dashes, the rest of the shape faintly)
(function(){var A="23456789ABCDEFGHJKLMNPQRSTUVWXYZ",T0="____-____-____-____",i=$("code");
 i.addEventListener("input",function(){var v=i.value.toUpperCase(),c=i.selectionStart==null?v.length:i.selectionStart,r="",n=0,k,f="";
  for(k=0;k<v.length&&r.length<16;k++)if(A.indexOf(v.charAt(k))>=0){r+=v.charAt(k);if(k<c)n++}
  for(k=0;k<r.length;k++)f+=(k&&k%4===0?"-":"")+r.charAt(k);
  if(f!==i.value){i.value=f;var p=n>0?n+Math.floor((n-1)/4):0;try{i.setSelectionRange(p,p)}catch(e){}}
  $("gt").textContent=f;$("gr").textContent=T0.slice(f.length)})})();
$("f").onsubmit=function(e){e.preventDefault();if(!ok)return;var f=e.target,v=function(n){return (f.elements[n].value||"").trim()},o={t:kind,name:v("name")};
 if(kind==="xtream"){o.server=v("server");o.user=v("user");o.pass=f.elements.pass.value;if(!o.server||!o.user){msg(L.fill,1);return}}
 else if(kind==="m3u"){o.url=v("url");o.epg=v("epg");if(!o.url){msg(L.fill,1);return}}
 else{o.code=v("code");if(o.code.replace(/[^A-Za-z0-9]/g,"").length<8){msg(L.fill,1);return}}
 $("go").disabled=true;msg("…");
 var iv=crypto.getRandomValues(new Uint8Array(12));
 crypto.subtle.importKey("raw",b64u(kb),"AES-GCM",false,["encrypt"]).then(function(k){return crypto.subtle.encrypt({name:"AES-GCM",iv:iv},k,new TextEncoder().encode(JSON.stringify(o)))})
 .then(function(c){var all=new Uint8Array(13+c.byteLength);all[0]=1;all.set(iv,1);all.set(new Uint8Array(c),13);var s="";for(var i=0;i<all.length;i++)s+=String.fromCharCode(all[i]);
  return fetch("/v1/relay/"+sid,{method:"PUT",headers:{"content-type":"application/json"},body:JSON.stringify({data:btoa(s)})})})
 .then(function(r){if(r.status===409)throw 409;if(!r.ok)throw 0;$("f").hidden=true;$("done").hidden=false;$("done").textContent=L.ok})
 .catch(function(x){$("go").disabled=false;msg(x===409?L.old:L.net,1)})};
</script></body></html>`;

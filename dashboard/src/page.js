// The dashboard page (one file, no build step). Arabic, right-to-left, dark.
export const PAGE = (loggedIn, wrong) => `<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>لوحة التطبيقات</title>
<style>
:root{--bg:#080d18;--card:#0f1727;--card2:#152036;--line:#1e2c48;--tx:#f8fafc;--tx2:#cbd5e1;--mut:#94a3b8;--acc:#2ee6cf;--acc2:#60c8ff;--bad:#ff7a8a;--warn:#ffd166}
*{box-sizing:border-box}body{margin:0;font-family:system-ui,"Segoe UI",Tahoma,sans-serif;background:var(--bg);color:var(--tx)}
header{display:flex;align-items:center;gap:12px;padding:14px 18px;border-bottom:1px solid var(--line);position:sticky;top:0;background:var(--bg);z-index:5}
header h1{font-size:18px;margin:0}header .sp{flex:1}a{color:var(--acc2)}
.tabs{display:flex;gap:6px;flex-wrap:wrap;padding:12px 18px}
.tab{padding:8px 14px;border-radius:999px;background:var(--card);border:1px solid var(--line);cursor:pointer;font-size:14px;color:var(--tx2)}
.tab.on{background:var(--acc);color:#00211c;border-color:var(--acc);font-weight:700}
main{padding:0 18px 40px;max-width:1300px;margin:auto}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px;margin:8px 0 16px}
.tile{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px}
.tile b{display:block;font-size:26px;font-variant-numeric:tabular-nums}.tile span{color:var(--mut);font-size:13px}
.row{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px;margin-bottom:12px}
.card h2{font-size:15px;margin:0 0 10px;color:var(--acc)}
.bar{display:flex;align-items:center;gap:8px;font-size:13px;margin:5px 0}
.bar .k{width:130px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--tx2);direction:ltr;text-align:right}
.bar .t{flex:1;height:10px;background:var(--card2);border-radius:6px;overflow:hidden}.bar .t i{display:block;height:100%;background:var(--acc2)}
.bar .n{width:44px;text-align:left;font-variant-numeric:tabular-nums}
svg text{fill:var(--mut);font-size:10px}
input,textarea,select{width:100%;background:var(--card2);border:1px solid var(--line);color:var(--tx);border-radius:10px;padding:10px;font:inherit}
textarea{min-height:64px}label{display:block;font-size:13px;color:var(--tx2);margin:10px 0 4px}
button{background:var(--acc);color:#00211c;border:0;border-radius:10px;padding:10px 16px;font-weight:700;cursor:pointer;font:inherit;font-weight:700}
button.sec{background:var(--card2);color:var(--tx);border:1px solid var(--line)}button.bad{background:var(--bad);color:#2a0007}
table{width:100%;border-collapse:collapse;font-size:13px}th,td{padding:7px 6px;border-bottom:1px solid var(--line);text-align:right;white-space:nowrap}
th{color:var(--mut);font-weight:600}td.ltr{direction:ltr;text-align:right;font-variant-numeric:tabular-nums}.tw{overflow:auto}
.pill{padding:2px 8px;border-radius:999px;background:var(--card2);font-size:12px}.pill.b{background:var(--bad);color:#2a0007}
.flag{display:flex;gap:8px;align-items:center;margin:6px 0}.flag input[type=text]{flex:1}.flag input[type=checkbox]{width:auto}
.login{max-width:360px;margin:12vh auto;background:var(--card);border:1px solid var(--line);border-radius:18px;padding:26px}
.ok{color:var(--acc);font-size:13px;margin-inline-start:10px}.err{color:var(--bad)}.mut{color:var(--mut);font-size:12px}
.dirty{color:var(--warn)}
button.ic{padding:6px 12px;font-size:16px;line-height:1}button.ic.spin{opacity:.6;cursor:wait}
label.auto{display:flex;align-items:center;gap:6px;margin:0;font-size:12px;color:var(--mut);cursor:pointer;white-space:nowrap}label.auto input{width:auto;margin:0}
#cd{font-variant-numeric:tabular-nums;white-space:nowrap}
.iss{border:1px solid var(--line);border-radius:12px;margin:8px 0;background:var(--card2)}
.ih{display:flex;gap:8px;align-items:center;padding:10px 12px;cursor:pointer;font-size:13px;flex-wrap:wrap}
.ih .m{flex:1;min-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;direction:ltr;text-align:right}
.lv{padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;background:var(--warn);color:#2a1d00}.lv.error,.lv.fatal{background:var(--bad);color:#2a0007}
.idt{padding:0 12px 12px;font-size:13px}.idt dl{display:grid;grid-template-columns:max-content 1fr;gap:4px 12px;margin:0 0 10px}.idt dt{color:var(--mut)}.idt dd{margin:0;direction:ltr;text-align:right;word-break:break-word}
pre{background:var(--bg);border:1px solid var(--line);border-radius:10px;padding:10px;max-height:320px;overflow:auto;direction:ltr;text-align:left;font-size:12px;white-space:pre-wrap;word-break:break-word;margin:6px 0 10px}
.acts{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
</style></head><body>
${loggedIn ? `
<header><h1>📊 لوحة التطبيقات</h1><span class="sp"></span><span class="mut" id="upd"></span>
  <span class="mut" id="cd"></span>
  <label class="auto" title="تحديث البيانات كل 5 دقائق بدون إعادة تحميل الصفحة؛ يتوقف مؤقتاً أثناء الكتابة ولا يمس التعديلات غير المحفوظة"><input type="checkbox" id="auto" onchange="setAuto(this.checked)"> تلقائي</label>
  <button class="sec ic" id="rf" onclick="refreshNow()" title="تحديث الآن">⟳</button>
  <a href="/logout">خروج</a></header>
<div class="tabs" id="tabs"></div>
<main>
  <div class="grid" id="tiles"></div>
  <div class="card" id="issCard"><h2>أخطاء التطبيقات</h2>
    <div class="acts"><label class="auto"><input type="checkbox" id="showRes" onchange="loadIssues()"> عرض الأخطاء المحلولة</label>
      <span class="mut">اضغط على الخطأ لرؤية التفاصيل، ثم «نسخ للتحليل» والصقه لـ Claude.</span></div>
    <div id="issues"></div></div>
  <div class="card"><h2>المستخدمون النشطون يومياً (60 يوماً)</h2><div id="chart"></div></div>
  <div class="row">
    <div class="card"><h2>النسخ</h2><div id="versions"></div></div>
    <div class="card"><h2>نوع الجهاز</h2><div id="kinds"></div></div>
    <div class="card"><h2>الدول</h2><div id="countries"></div></div>
    <div class="card"><h2>لغة التطبيق</h2><div id="langs"></div></div>
    <div class="card"><h2>الأجهزة</h2><div id="models"></div></div>
  </div>
  <div class="card" id="ctl" style="display:none"><h2>التحكم بالتطبيق: <span id="ctlApp"></span></h2>
    <label>رسالة للمستخدمين (تظهر مرة واحدة عند فتح التطبيق) — عربي</label><textarea id="mAr" dir="rtl"></textarea>
    <label>English</label><textarea id="mEn" dir="ltr"></textarea>
    <label>Deutsch</label><textarea id="mDe" dir="ltr"></textarea>
    <div class="row">
      <div><label>نوع الرسالة</label><select id="mLevel"><option value="info">معلومة</option><option value="warn">تنبيه</option></select></div>
      <div><label>فقط للنسخ الأقدم من رقم البناء (0 = للجميع)</label><input id="mBelow" type="number" min="0"></div>
      <div><label>أقل رقم بناء مسموح (تحديث إجباري، 0 = لا)</label><input id="minBuild" type="number" min="0"></div>
    </div>
    <label>مفاتيح الميزات (تشغيل / إيقاف عن بُعد)</label><div id="flags"></div>
    <button class="sec" onclick="addFlag()">+ مفتاح</button>
    <div style="margin-top:14px"><button onclick="saveCfg()">حفظ</button><button class="sec" onclick="clearMsg()" style="margin-inline-start:8px">حذف الرسالة</button><span class="ok" id="saved"></span></div>
  </div>
  <div class="card"><h2>الأجهزة (آخر 300)</h2>
    <input id="q" placeholder="بحث: نسخة، طراز، دولة، ملاحظة…" oninput="clearTimeout(window.qt);window.qt=setTimeout(loadDevices,300)">
    <div class="tw"><table><thead><tr><th>التطبيق</th><th>آخر ظهور</th><th>النسخة</th><th>النوع</th><th>الطراز</th><th>أندرويد</th><th>الدولة</th><th>اللغة</th><th>مرات الفتح</th><th>أخطاء</th><th>أول ظهور</th><th></th></tr></thead><tbody id="devs"></tbody></table></div>
  </div>
</main>
<script>
const $=id=>document.getElementById(id);let APP="";let CFG=null;let DIRTY=false;
const fmt=t=>t?new Date(t).toLocaleString("de-DE",{day:"2-digit",month:"2-digit",year:"2-digit",hour:"2-digit",minute:"2-digit"}):"—";
const esc=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const NAMES={"fa-iptv":"FA IPTV","mawaqit-home":"Mawaqit Home","mawaqit-alathan":"Mawaqit Alathan"};
const KIND={tv:"تلفاز",phone:"جوال",tablet:"تابلت"};
async function api(p,o){const r=await fetch(p,o);if(r.status===401){location.reload();throw 0}return r.json()}
async function loadApps(){const a=await api("/api/apps");const t=$("tabs");t.innerHTML="";
  const all=a.reduce((s,x)=>s+(x.d30||0),0);
  [["","كل التطبيقات · "+all],...a.map(x=>[x.app,(NAMES[x.app]||x.app)+" · "+(x.d30||0)])].forEach(([k,l])=>{
    const b=document.createElement("div");b.className="tab"+(k===APP?" on":"");b.textContent=l;b.onclick=()=>{if(DIRTY&&!confirm("في التحكم تعديلات غير محفوظة. تجاهلها والانتقال؟"))return;DIRTY=false;APP=k;loadAll()};t.appendChild(b)})}
function bars(el,rows,map){const m=Math.max(1,...rows.map(r=>r.n));$(el).innerHTML=rows.length?rows.map(r=>
  '<div class="bar"><span class="k" title="'+esc(r.k)+'">'+esc((map&&map[r.k])||r.k||"—")+'</span><span class="t"><i style="width:'+(r.n*100/m)+'%"></i></span><span class="n">'+r.n+'</span></div>').join(""):'<span class="mut">—</span>'}
function chart(series){const W=1000,H=180,P=24;const days=[];const now=new Date();for(let i=59;i>=0;i--){const d=new Date(now-i*864e5).toISOString().slice(0,10);days.push(d)}
  const m=new Map(series.map(s=>[s.day,s.n]));const v=days.map(d=>m.get(d)||0);const mx=Math.max(1,...v);
  const x=i=>P+i*(W-2*P)/59,y=n=>H-P-n*(H-2*P)/mx;const pts=v.map((n,i)=>x(i)+","+y(n)).join(" ");
  let s='<svg viewBox="0 0 '+W+' '+H+'" width="100%" style="direction:ltr"><polyline fill="none" stroke="#2ee6cf" stroke-width="2.5" points="'+pts+'"/>';
  s+='<polygon fill="rgba(46,230,207,.12)" points="'+x(0)+','+(H-P)+' '+pts+' '+x(59)+','+(H-P)+'"/>';
  [0,15,30,45,59].forEach(i=>s+='<text x="'+x(i)+'" y="'+(H-6)+'" text-anchor="middle">'+days[i].slice(5)+'</text>');
  s+='<text x="'+(P-4)+'" y="'+(y(mx)+4)+'" text-anchor="end">'+mx+'</text><text x="'+(P-4)+'" y="'+(H-P)+'" text-anchor="end">0</text></svg>';$("chart").innerHTML=s}
async function loadStats(){const s=await api("/api/stats?app="+APP);
  $("tiles").innerHTML=[["نشط اليوم",s.d1],["نشط هذا الأسبوع",s.d7],["نشط هذا الشهر",s.d30],["كل الأجهزة",s.total],["جدد آخر 7 أيام",s.new7],["أخطاء مسجلة",s.errors],["أخطاء مفتوحة",s.open]]
    .map(([l,n])=>'<div class="tile"><b>'+(n||0)+'</b><span>'+l+'</span></div>').join("");
  chart(s.series);bars("versions",s.versions);bars("kinds",s.kinds,KIND);bars("countries",s.countries);bars("langs",s.langs);bars("models",s.models);
  $("upd").textContent="آخر تحديث "+new Date().toLocaleTimeString("de-DE",{hour:"2-digit",minute:"2-digit"})}
function flagRow(k,v){const d=document.createElement("div");d.className="flag";d.innerHTML='<input type="checkbox" '+(v?"checked":"")+'><input type="text" value="'+esc(k)+'" placeholder="اسم المفتاح" dir="ltr"><button class="sec" onclick="this.parentNode.remove();setDirty()">✕</button>';$("flags").appendChild(d)}
function addFlag(){flagRow("",true);setDirty()}
function setDirty(v=true){DIRTY=v;$("saved").className=v?"ok dirty":"ok";$("saved").textContent=v?"● تعديلات غير محفوظة (التحديث التلقائي لن يلمسها)":""}
async function loadCfg(){if(!APP){$("ctl").style.display="none";return}$("ctl").style.display="";$("ctlApp").textContent=NAMES[APP]||APP;
  CFG=await api("/api/config?app="+APP);const m=CFG.message||{};$("mAr").value=m.ar||"";$("mEn").value=m.en||"";$("mDe").value=m.de||"";
  $("mLevel").value=m.level||"info";$("mBelow").value=m.belowBuild||0;$("minBuild").value=CFG.minBuild||0;$("flags").innerHTML="";
  Object.entries(CFG.flags||{}).forEach(([k,v])=>flagRow(k,v));setDirty(false)}
async function saveCfg(){const flags={};document.querySelectorAll("#flags .flag").forEach(r=>{const k=r.querySelector("input[type=text]").value.trim();if(k)flags[k]=r.querySelector("input[type=checkbox]").checked});
  const old=CFG&&CFG.message||{};const txt=[$("mAr").value,$("mEn").value,$("mDe").value].join("|");
  const message={ar:$("mAr").value.trim(),en:$("mEn").value.trim(),de:$("mDe").value.trim(),level:$("mLevel").value,belowBuild:+$("mBelow").value||0,
    id:(old.ar+"|"+old.en+"|"+old.de)===txt&&old.id?old.id:String(Date.now())};
  CFG=await api("/api/config?app="+APP,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({message,minBuild:+$("minBuild").value||0,flags})});
  setDirty(false);$("saved").textContent="✓ تم الحفظ — يصل للأجهزة عند فتح التطبيق"}
function clearMsg(){$("mAr").value=$("mEn").value=$("mDe").value="";saveCfg()}
async function loadDevices(){const d=await api("/api/devices?app="+APP+"&q="+encodeURIComponent($("q").value));
  $("devs").innerHTML=d.map(x=>'<tr><td>'+esc(NAMES[x.app]||x.app)+'</td><td class="ltr">'+fmt(x.last_seen)+'</td><td class="ltr">'+esc(x.ver)+' ('+(x.build||0)+')</td><td>'+esc(KIND[x.kind]||x.kind||"—")+
    '</td><td class="ltr">'+esc(x.model)+'</td><td class="ltr">'+esc(x.android)+'</td><td>'+esc(x.country)+'</td><td>'+esc(x.lang)+'</td><td class="ltr">'+(x.starts||0)+'</td><td class="ltr">'+(x.errors||0)+
    '</td><td class="ltr">'+fmt(x.first_seen)+'</td><td>'+(x.note?'<span class="pill">'+esc(x.note)+'</span> ':"")+
    '<button class="'+(x.blocked?"sec":"bad")+'" onclick="block(\\''+x.app+'\\',\\''+x.id+'\\','+(x.blocked?0:1)+')">'+(x.blocked?"إلغاء الحظر":"حظر")+'</button></td></tr>').join("")}
async function block(app,id,b){const note=b?prompt("ملاحظة (اختياري):")||"":"";await api("/api/block",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({app,id,blocked:!!b,note})});loadDevices()}
// ---- app errors: grouped per distinct error, details + copy for diagnosis
let ISS=new Map();const OPEN=new Set();
const LV={fatal:"انهيار",error:"خطأ",warn:"تحذير"};
function issText(x){return ["خطأ في تطبيق "+(NAMES[x.app]||x.app)+" — أرجو تحليل السبب واقتراح حل",
  "App: "+x.app+"   Version: "+(x.ver||"?")+" (build "+(x.build||0)+")",
  "Device: "+(x.kind||"?")+" · "+(x.model||"?")+" · Android "+(x.android||"?")+" · id "+(x.device||"?"),
  "Level: "+(x.level||"error")+"   Tag: "+(x.tag||"—")+"   Count: "+x.count,
  "First: "+new Date(x.first_seen).toISOString()+"   Last: "+new Date(x.last_seen).toISOString()+(x.at?"   Device time: "+x.at:""),
  "","Message:",x.msg||"—",
  ...(x.ctx?["","Context (last log lines before the error):",x.ctx]:[]),
  ...(x.stack?["","Stack trace:",x.stack]:[])].join("\\n")}
async function copyText(t,btn){try{await navigator.clipboard.writeText(t)}catch(e){const a=document.createElement("textarea");a.value=t;a.style.position="fixed";a.style.opacity="0";document.body.appendChild(a);a.select();document.execCommand("copy");a.remove()}
  const o=btn.textContent;btn.textContent="✓ تم النسخ";setTimeout(()=>btn.textContent=o,1800)}
async function loadIssues(){const d=await api("/api/issues?app="+APP+"&resolved="+($("showRes").checked?1:0));ISS=new Map(d.map(x=>[x.app+"/"+x.hash,x]));
  $("issues").innerHTML=d.length?d.map(x=>{const k=x.app+"/"+x.hash;const op=OPEN.has(k);return '<div class="iss" data-k="'+esc(k)+'"><div class="ih" onclick="issToggle(this)">'+
    '<span class="lv '+esc(x.level)+'">'+esc(LV[x.level]||x.level)+'</span><b>'+esc(NAMES[x.app]||x.app)+'</b><span class="mut">'+esc(x.tag||"")+'</span>'+
    '<span class="m" title="'+esc(x.msg)+'">'+esc(x.msg||"—")+'</span><span class="pill">×'+x.count+'</span><span class="mut">'+fmt(x.last_seen)+'</span></div>'+
    '<div class="idt"'+(op?"":" hidden")+'><dl><dt>النسخة</dt><dd>'+esc(x.ver)+' ('+(x.build||0)+')</dd><dt>الجهاز</dt><dd>'+esc(KIND[x.kind]||x.kind||"—")+' · '+esc(x.model)+' · Android '+esc(x.android)+'</dd>'+
    '<dt>أول مرة</dt><dd>'+fmt(x.first_seen)+'</dd><dt>آخر مرة</dt><dd>'+fmt(x.last_seen)+'</dd><dt>عدد المرات</dt><dd>'+x.count+'</dd></dl>'+
    '<div class="mut">الرسالة</div><pre>'+esc(x.msg||"—")+'</pre>'+(x.ctx?'<div class="mut">ما حدث قبل الخطأ (آخر سطور السجل)</div><pre>'+esc(x.ctx)+'</pre>':"")+
    (x.stack?'<div class="mut">تتبع الخطأ (Stack trace)</div><pre>'+esc(x.stack)+'</pre>':"")+
    '<div class="acts"><button onclick="copyText(issText(ISS.get(K(this))),this)">📋 نسخ للتحليل</button>'+
    '<button class="sec" onclick="issResolve(K(this),'+(x.resolved?0:1)+')">'+(x.resolved?"إعادة فتح":"✓ تم الحل")+'</button>'+
    '<button class="sec" onclick="issDelete(K(this))">حذف</button></div></div></div>'}).join(""):'<span class="mut">لا توجد أخطاء '+($("showRes").checked?"محلولة":"مفتوحة")+' 🎉</span>'}
const K=el=>el.closest(".iss").dataset.k;
function issToggle(h){const d=h.nextElementSibling;d.hidden=!d.hidden;const k=h.parentNode.dataset.k;d.hidden?OPEN.delete(k):OPEN.add(k)}
async function issPost(path,k,extra){const x=ISS.get(k);if(!x)return;await api(path,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({app:x.app,hash:x.hash,...extra})});loadIssues();loadStats()}
function issResolve(k,r){issPost("/api/issues/resolve",k,{resolved:!!r})}
function issDelete(k){if(confirm("حذف هذا الخطأ من القائمة؟"))issPost("/api/issues/delete",k,{})}

// ---- refresh: manual button + automatic every 5 minutes with countdown.
// Only data is fetched again (no page reload): typed text, search and unsaved settings stay.
// The control form is not reloaded while it has unsaved changes; the countdown waits while typing or while the tab is hidden.
const EVERY=300;let LEFT=EVERY,AUTO=true,BUSY=false;
try{AUTO=localStorage.getItem("autoRefresh")!=="0"}catch(e){}
function setAuto(v){AUTO=v;LEFT=EVERY;try{localStorage.setItem("autoRefresh",v?"1":"0")}catch(e){}tick(true)}
function typing(){const a=document.activeElement;return !!a&&a.matches("textarea,select,input:not([type=checkbox])")}
async function refreshNow(){if(BUSY)return;BUSY=true;$("rf").classList.add("spin");
  try{await Promise.all([loadApps(),loadStats(),loadDevices(),loadIssues(),DIRTY?null:loadCfg()])}
  catch(e){$("upd").textContent="⚠ تعذّر التحديث — سيُعاد المحاولة"}
  finally{BUSY=false;LEFT=EVERY;$("rf").classList.remove("spin");tick(true)}}
function tick(show){if(!AUTO){$("cd").textContent="";return}
  if(!show&&!document.hidden){LEFT--;if(LEFT<=0){if(typing()){LEFT=30}else{refreshNow();return}}}
  const m=Math.floor(LEFT/60),s=LEFT%60;$("cd").textContent="· تحديث خلال "+m+":"+String(s).padStart(2,"0")+(typing()&&LEFT<=30?" (بعد الانتهاء من الكتابة)":"")}
$("ctl").addEventListener("input",()=>setDirty());
addEventListener("beforeunload",e=>{if(DIRTY){e.preventDefault();e.returnValue=""}});
async function loadAll(){await loadApps();await Promise.all([loadStats(),loadCfg(),loadDevices(),loadIssues()]);LEFT=EVERY;tick(true)}
$("auto").checked=AUTO;loadAll();setInterval(()=>tick(false),1000);
</script>` : `
<form class="login" method="post" action="/login">
  <h1 style="font-size:20px;margin:0 0 16px">📊 لوحة التطبيقات</h1>
  ${wrong ? '<p class="err">كلمة المرور غير صحيحة</p>' : ""}
  <label>كلمة المرور</label><input type="password" name="password" autofocus autocomplete="current-password">
  <div style="margin-top:16px"><button type="submit" style="width:100%">دخول</button></div>
</form>`}
</body></html>`;

// The dashboard page (one file, no build step). Arabic, right-to-left, dark.
// Everything below is one template literal: client code must not use backticks or "${", and "\n" is written as "\\n".
// Values that come from apps (ids, models, messages) are never put into JavaScript inside attributes:
// rows are referenced by index or data attribute, text goes through esc().
export const PAGE = (loggedIn, wrong, wait, o = {}) => `<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>مركز التحكم</title>
<style>
:root{--bg:#080d18;--card:#0f1727;--card2:#152036;--line:#1e2c48;--tx:#f8fafc;--tx2:#cbd5e1;--mut:#94a3b8;--acc:#2ee6cf;--acc2:#60c8ff;--bad:#ff7a8a;--warn:#ffd166;--good:#4ade80}
*{box-sizing:border-box}body{margin:0;font-family:system-ui,"Segoe UI",Tahoma,sans-serif;background:var(--bg);color:var(--tx)}
header{display:flex;align-items:center;gap:12px;padding:14px 18px;border-bottom:1px solid var(--line);position:sticky;top:0;background:var(--bg);z-index:5;flex-wrap:wrap}
header h1{font-size:18px;margin:0}header .sp{flex:1}a{color:var(--acc2)}
.tabs{display:flex;gap:6px;flex-wrap:wrap;padding:12px 18px}
.tab{padding:8px 14px;border-radius:999px;background:var(--card);border:1px solid var(--line);cursor:pointer;font-size:14px;color:var(--tx2)}
.tab.on{background:var(--acc);color:#00211c;border-color:var(--acc);font-weight:700}
main{padding:0 18px 40px;max-width:1300px;margin:auto}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px;margin:8px 0 16px}
.tile{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px}
.tile b{display:block;font-size:26px;font-variant-numeric:tabular-nums}.tile span{color:var(--mut);font-size:13px}
.tile small{display:block;font-size:12px;margin-top:2px}
.up{color:var(--good)}.down{color:var(--bad)}
.row{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px;margin-bottom:12px}
.card h2{font-size:15px;margin:0 0 10px;color:var(--acc)}
.bar{display:flex;align-items:center;gap:8px;font-size:13px;margin:5px 0}
.bar .k{width:130px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--tx2);direction:ltr;text-align:right}
.bar .t{flex:1;height:10px;background:var(--card2);border-radius:6px;overflow:hidden}.bar .t i{display:block;height:100%;background:var(--acc2);border-radius:0 4px 4px 0}
.bar .n{width:44px;text-align:left;font-variant-numeric:tabular-nums}
svg text{fill:var(--mut);font-size:12px}
.charts{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,460px),1fr));gap:12px}
.ch{position:relative}.ch .tip{position:absolute;top:0;pointer-events:none;background:var(--card2);border:1px solid var(--line);border-radius:8px;padding:4px 8px;font-size:12px;white-space:nowrap;display:none;color:var(--tx)}
.ch .tip b{font-variant-numeric:tabular-nums}
input,textarea,select{width:100%;background:var(--card2);border:1px solid var(--line);color:var(--tx);border-radius:10px;padding:10px;font:inherit}
textarea{min-height:64px}label{display:block;font-size:13px;color:var(--tx2);margin:10px 0 4px}
button{background:var(--acc);color:#00211c;border:0;border-radius:10px;padding:10px 16px;cursor:pointer;font:inherit;font-weight:700}
button.sec{background:var(--card2);color:var(--tx);border:1px solid var(--line)}button.bad{background:var(--bad);color:#2a0007}
button.sm{padding:5px 10px;font-size:12px}
table{width:100%;border-collapse:collapse;font-size:13px}th,td{padding:7px 6px;border-bottom:1px solid var(--line);text-align:right;white-space:nowrap}
th{color:var(--mut);font-weight:600}td.ltr{direction:ltr;text-align:right;font-variant-numeric:tabular-nums}.tw{overflow:auto}
tr.click{cursor:pointer}tr.click:hover td{background:var(--card2)}
.pill{padding:2px 8px;border-radius:999px;background:var(--card2);font-size:12px;display:inline-block}.pill.b{background:var(--bad);color:#2a0007}
.pill.g{background:rgba(74,222,128,.15);color:var(--good)}.pill.w{background:rgba(255,209,102,.15);color:var(--warn)}.pill.r{background:rgba(255,122,138,.15);color:var(--bad)}
.flag{display:flex;gap:8px;align-items:center;margin:6px 0}.flag input[type=text]{flex:1}.flag input[type=checkbox]{width:auto}
.login{max-width:360px;margin:12vh auto;background:var(--card);border:1px solid var(--line);border-radius:18px;padding:26px}
.ok{color:var(--acc);font-size:13px;margin-inline-start:10px}.err{color:var(--bad)}.warn{color:var(--warn)}.steps{margin:6px 0 10px;padding-inline-start:20px;line-height:1.9;font-size:13px}span.ltr,b.ltr{direction:ltr;unicode-bidi:isolate}.mut{color:var(--mut);font-size:12px}
.dirty{color:var(--warn)}
button.ic{padding:6px 12px;font-size:16px;line-height:1}button.ic.spin{opacity:.6;cursor:wait}
label.auto{display:flex;align-items:center;gap:6px;margin:0;font-size:12px;color:var(--mut);cursor:pointer;white-space:nowrap}label.auto input{width:auto;margin:0}
#cd{font-variant-numeric:tabular-nums;white-space:nowrap}
#bell{cursor:pointer}#bell.on{color:var(--bad);font-weight:700}
.iss{border:1px solid var(--line);border-radius:12px;margin:8px 0;background:var(--card2)}
.ih{display:flex;gap:8px;align-items:center;padding:10px 12px;cursor:pointer;font-size:13px;flex-wrap:wrap}
.ih .m{flex:1;min-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;direction:ltr;text-align:right}
.lv{padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;background:var(--warn);color:#2a1d00}.lv.error,.lv.fatal{background:var(--bad);color:#2a0007}
.idt{padding:0 12px 12px;font-size:13px}.idt dl,dl.kv{display:grid;grid-template-columns:max-content 1fr;gap:4px 12px;margin:0 0 10px}.idt dt,dl.kv dt{color:var(--mut)}.idt dd,dl.kv dd{margin:0;direction:ltr;text-align:right;word-break:break-word}dl.kv dd{unicode-bidi:plaintext}
pre{background:var(--bg);border:1px solid var(--line);border-radius:10px;padding:10px;max-height:320px;overflow:auto;direction:ltr;text-align:left;font-size:12px;white-space:pre-wrap;word-break:break-word;margin:6px 0 10px}
.acts{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.apps{display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:12px;margin-bottom:12px}
.ac{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px;cursor:pointer}.ac:hover{border-color:var(--acc)}
.ac.wide{cursor:default}.ac.wide:hover{border-color:var(--line)}
.ac h3{margin:0;font-size:16px;display:flex;align-items:center;gap:8px}
.dot{width:10px;height:10px;border-radius:50%;display:inline-block;background:var(--mut)}.dot.g{background:var(--good)}.dot.w{background:var(--warn)}.dot.r{background:var(--bad)}
.nums{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:12px 0}.nums div{background:var(--card2);border-radius:10px;padding:8px;text-align:center}
.nums b{display:block;font-size:18px;font-variant-numeric:tabular-nums}.nums span{font-size:11px;color:var(--mut)}
.line{display:flex;gap:6px;flex-wrap:wrap;align-items:center;font-size:12px;margin:6px 0;color:var(--tx2)}
.meter{height:8px;background:var(--card2);border-radius:6px;overflow:hidden;flex:1;min-width:80px}.meter i{display:block;height:100%;background:var(--acc)}
.al{display:flex;gap:10px;align-items:flex-start;padding:9px 0;border-bottom:1px solid var(--line);font-size:13px}.al:last-child{border-bottom:0}
.al .s{font-size:11px;font-weight:700;padding:2px 8px;border-radius:999px;white-space:nowrap}
.al .s.bad{background:var(--bad);color:#2a0007}.al .s.warn{background:var(--warn);color:#2a1d00}.al .s.info{background:var(--card2);color:var(--tx2)}
.al .tx{flex:1}.al .tx div{color:var(--mut);font-size:12px;margin-top:2px;word-break:break-word}
.days{display:flex;flex-wrap:wrap;gap:3px;direction:ltr;margin:8px 0}.days i{width:12px;height:12px;border-radius:3px;background:var(--card2)}.days i.a{background:var(--acc)}.days i.e{background:var(--bad)}
dialog{background:var(--card);color:var(--tx);border:1px solid var(--line);border-radius:16px;max-width:720px;width:94vw;padding:18px}dialog::backdrop{background:rgba(0,0,0,.6)}
.hide{display:none!important}
td.nm{white-space:normal;min-width:130px}td.nm b{color:var(--tx)}td.nm small{display:block;color:var(--mut);font-size:11px}
.ned{background:none;border:0;color:var(--mut);padding:2px 6px;font-weight:400;cursor:pointer}.ned:hover{color:var(--acc)}
input.nin{padding:5px 8px;font-size:13px;min-width:140px}
.qr{background:#fff;border-radius:12px;padding:6px;display:inline-block;line-height:0}.qr svg{width:200px;height:200px}
.codes{display:grid;grid-template-columns:repeat(2,max-content);gap:4px 18px;direction:ltr;font-family:ui-monospace,Consolas,monospace;font-size:15px;margin:8px 0}
.sess{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:7px 0;border-bottom:1px solid var(--line);font-size:13px}.sess:last-child{border-bottom:0}.sess .tx{flex:1}
.stat{display:flex;gap:8px;align-items:center;margin:4px 0;font-size:13px}
@media (max-width:600px){header{gap:8px;padding:10px 12px}main{padding:0 12px 30px}.tabs{padding:10px 12px}.nums{grid-template-columns:repeat(2,1fr)}.bar .k{width:96px}}
</style></head><body>
${loggedIn ? `
<header><h1>🛰 مركز التحكم</h1><span class="sp"></span>
  <span id="bell" class="mut" onclick="go('')" title="التنبيهات">🔔 0</span>
  <span class="mut" id="upd"></span><span class="mut" id="cd"></span>
  <label class="auto" title="تحديث البيانات كل 5 دقائق بدون إعادة تحميل الصفحة؛ يتوقف مؤقتاً أثناء الكتابة ولا يمس التعديلات غير المحفوظة"><input type="checkbox" id="auto" onchange="setAuto(this.checked)"> تلقائي</label>
  <button class="sec ic" id="rf" onclick="refreshNow()" title="تحديث الآن">⟳</button>
  <a href="/logout">خروج</a></header>
<div class="tabs" id="tabs"></div>
<main>
  <!-- overview: alerts + one card per app -->
  <section id="vHome">
    <div class="card"><h2>التنبيهات</h2><div id="alerts"></div></div>
    <div class="apps" id="appCards"></div>
  </section>
  <!-- one app: header card -->
  <section id="vApp" class="hide"><div id="appHead"></div></section>
  <!-- system: health, notifications, security, audit log -->
  <section id="vSys" class="hide">
    <div class="row">
      <div class="card"><h2>صحة النظام</h2><dl class="kv" id="health"></dl>
        <div class="acts"><button class="sec" onclick="ghRefresh(this)">⟳ تحديث بيانات GitHub الآن</button></div></div>
      <div class="card"><h2>الإشعارات على الجوال</h2><div id="notif"></div></div>
      <div class="card"><h2>مفتاح GitHub</h2><div id="ghtok"></div></div>
      <div class="card"><h2>الأمان</h2><div id="secBox" class="mut">…</div></div>
    </div>
    <div class="card"><h2>الأجهزة المسجّل دخولها إلى اللوحة</h2><div id="sessBox"></div>
      <div class="acts" style="margin-top:8px"><button class="bad" onclick="endOthers()">خروج من كل الأجهزة الأخرى</button></div></div>
    <div class="card"><h2>سجل التعديلات</h2><div class="tw"><table><thead><tr><th>الوقت</th><th>العملية</th><th>التطبيق</th><th>التفاصيل</th></tr></thead><tbody id="audit"></tbody></table></div></div>
  </section>
  <section id="vData">
  <div class="grid" id="tiles"></div>
  <div class="card" id="issCard"><h2>أخطاء التطبيقات</h2>
    <div class="acts"><label class="auto"><input type="checkbox" id="showRes" onchange="loadIssues()"> عرض الأخطاء المحلولة</label>
      <span class="mut">اضغط على الخطأ لرؤية التفاصيل، ثم «نسخ للتحليل» والصقه لـ Claude.</span></div>
    <div id="issues"></div></div>
  <div class="charts">
    <div class="card"><h2>المستخدمون النشطون يومياً (60 يوماً)</h2><div class="ch" id="cAct"></div></div>
    <div class="card"><h2>أجهزة جديدة يومياً</h2><div class="ch" id="cNew"></div></div>
    <div class="card"><h2>تقارير الأخطاء يومياً</h2><div class="ch" id="cRep"></div></div>
    <div class="card"><h2>أجهزة بلا أخطاء (٪ من النشطين)</h2><div class="ch" id="cOk"></div></div>
  </div>
  <div class="row">
    <div class="card"><h2>النسخ</h2><div id="versions"></div></div>
    <div class="card"><h2>نوع الجهاز</h2><div id="kinds"></div></div>
    <div class="card"><h2>الدول</h2><div id="countries"></div></div>
    <div class="card"><h2>لغة التطبيق</h2><div id="langs"></div></div>
    <div class="card"><h2>الأجهزة</h2><div id="models"></div></div>
    <div class="card"><h2>نسخة أندرويد</h2><div id="androids"></div></div>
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
  <div class="card" id="licCard"><h2>التراخيص <span class="mut">— تجربة، ترخيص لكل جهاز، أكواد التفعيل</span></h2>
    <div id="licWarn"></div>
    <div class="grid" id="licTiles"></div>
    <div class="row">
      <div><label class="auto"><input type="checkbox" id="lOn"> نظام التراخيص مفعّل (مطفأ = التطبيق يعمل للجميع بدون قيود)</label></div>
      <div><label>أيام التجربة</label><input id="lTrial" type="number" min="0" max="90"></div>
      <div><label>أيام السماح بعد الانتهاء</label><input id="lGrace" type="number" min="0" max="60"></div>
      <div><label>نقل مجاني في السنة</label><input id="lMoves" type="number" min="0" max="20"></div>
      <div><label>أيام العمل بدون إنترنت</label><input id="lOff" type="number" min="1" max="60"></div>
    </div>
    <div class="acts"><button onclick="licSave()">حفظ إعدادات التراخيص</button><span class="ok" id="lSaved"></span></div>
    <h3>الطلبات المفتوحة</h3><div id="licReq"></div>
    <h3>أكواد التفعيل</h3>
    <div class="row">
      <div><label>العدد</label><input id="cN" type="number" min="1" max="500" value="10"></div>
      <div><label>المدة (أيام)</label><input id="cDays" type="number" min="1" max="3650" value="365"></div>
      <div><label>اسم الدفعة (مثلاً اسم الموزّع)</label><input id="cBatch" maxlength="40"></div>
      <div><label>سعر الكود (اختياري، للمالية)</label><input id="cPrice" type="number" min="0" step="0.01" placeholder="0.00"></div>
      <div><label>العملة</label><select id="cCur"><option>EUR</option><option>USD</option><option>GBP</option><option>CHF</option><option>AED</option><option>SAR</option><option>QAR</option></select></div>
    </div>
    <div class="acts"><button onclick="licCodes()">إنشاء أكواد</button><span class="mut">الأكواد تظهر مرة واحدة فقط، انسخها فوراً.</span></div>
    <textarea id="cOut" dir="ltr" readonly style="display:none;height:120px"></textarea>
    <div class="tw"><table><thead><tr><th>الدفعة</th><th>المدة</th><th>العدد</th><th>مستخدم</th><th>أُنشئت</th><th></th></tr></thead><tbody id="cBatches"></tbody></table></div>
    <h3>أجهزة التراخيص</h3>
    <input id="lq" placeholder="بحث: FA-XXXX-XXXX أو الطراز أو ملاحظتك…" oninput="clearTimeout(window.lqt);window.lqt=setTimeout(licDevices,300)">
    <div class="tw"><table><thead><tr><th>رقم الجهاز</th><th>ملاحظتك</th><th>الحالة</th><th>ينتهي</th><th>المنصة</th><th>الطراز</th><th>النسخة</th><th>آخر ظهور</th></tr></thead><tbody id="licDevs"></tbody></table></div>
  </div>
  <div class="card" id="payCard"><h2>البيع والمالية <span class="mut">— الأسعار، طرق الدفع، الطلبات، الإيرادات</span></h2>
    <div id="payWarn"></div>
    <div class="grid" id="payTiles"></div>
    <p class="mut">صفحة الشراء لهذا التطبيق: <a id="buyLink" target="_blank" rel="noopener"></a> (التطبيق يفتحها برقم الجهاز)</p>
    <h3>الخطط والأسعار <span class="mut">— السعر شامل الضريبة كما يراه الزبون؛ عملة فارغة = غير متاحة بها</span></h3>
    <div class="tw"><table><thead><tr><th>المعرّف</th><th>الاسم عربي</th><th>English</th><th>Deutsch</th><th>أيام</th><th>أجهزة</th><th>تجديد تلقائي</th><th>EUR</th><th>USD</th><th>GBP</th><th>CHF</th><th>AED</th><th>SAR</th><th>QAR</th><th></th></tr></thead><tbody id="plans"></tbody></table></div>
    <div class="acts"><button class="sec" onclick="planAdd()">+ خطة</button><span class="mut">باقة عدة أجهزة تُدفع مرة واحدة (بلا تجديد) وتعطي أكواداً للأجهزة الأخرى.</span></div>
    <div class="row">
      <div><label class="auto"><input type="checkbox" id="pCard"> بطاقات عبر Stripe (Apple Pay و Google Pay ضمنها)</label></div>
      <div><label class="auto"><input type="checkbox" id="pTax"> حساب الضريبة في Stripe (Stripe Tax، +0.5%)</label></div>
      <div><label class="auto"><input type="checkbox" id="pCrypto"> عملات مشفّرة (NOWPayments)</label></div>
      <div><label class="auto"><input type="checkbox" id="pManual"> تحويل يدوي (أؤكده بنفسي)</label></div>
    </div>
    <label>تعليمات التحويل اليدوي (IBAN، عنوان USDT/USDC والشبكة…) — تظهر للزبون مع رقم الطلب</label><textarea id="pManualText" dir="auto"></textarea>
    <div class="row">
      <div><label>اسم التطبيق في صفحة الشراء</label><input id="pName" maxlength="40" dir="auto"></div>
      <div><label>البائع (الاسم كما في Impressum)</label><input id="pSeller" maxlength="120" dir="auto"></div>
      <div><label>رابط الدعم/التبرع (اختياري)</label><input id="pDonate" dir="ltr" placeholder="https://…"></div>
    </div>
    <div class="row">
      <div><label>شروط البيع</label><input id="pTerms" dir="ltr" placeholder="https://…"></div>
      <div><label>الخصوصية</label><input id="pPrivacy" dir="ltr" placeholder="https://…"></div>
      <div><label>Impressum</label><input id="pImpressum" dir="ltr" placeholder="https://…"></div>
      <div><label>الدعم (رابط أو mailto:)</label><input id="pSupport" dir="ltr" placeholder="mailto:…"></div>
    </div>
    <div class="acts"><button onclick="paySave()">حفظ إعدادات البيع</button><span class="ok" id="pSaved"></span></div>
    <h3>الطلبات</h3>
    <div class="acts"><select id="pState" onchange="loadPay()"><option value="">الكل</option><option value="claimed">تحويل بانتظار التأكيد</option><option value="open">مفتوح</option><option value="paid">مدفوع</option><option value="refunded">مُعاد</option><option value="failed">فشل</option><option value="canceled">مرفوض</option></select></div>
    <div class="tw"><table><thead><tr><th>التاريخ</th><th>رقم الجهاز</th><th>الخطة</th><th>المبلغ</th><th>الطريقة</th><th>الحالة</th><th>بريد / ملاحظة</th><th>الدولة</th><th></th></tr></thead><tbody id="orders"></tbody></table></div>
  </div>
  <div class="card"><h2>الأجهزة (آخر 300) <span class="mut">— اضغط على جهاز لرؤية تفاصيله، و ✎ لكتابة اسم له</span></h2>
    <input id="q" placeholder="بحث: ملاحظتك (مثل «جوال أخي»)، نسخة، طراز، دولة…" oninput="clearTimeout(window.qt);window.qt=setTimeout(loadDevices,300)">
    <div class="tw"><table><thead><tr><th>الجهاز (ملاحظتك)</th><th>التطبيق</th><th>آخر ظهور</th><th>النسخة</th><th>النوع</th><th>أندرويد</th><th>الدولة</th><th>اللغة</th><th>مرات الفتح</th><th>أخطاء</th><th>أول ظهور</th><th></th></tr></thead><tbody id="devs"></tbody></table></div>
  </div>
  </section>
</main>
<dialog id="dlg"><div id="dlgBody"></div><div class="acts" style="margin-top:12px"><button class="sec" onclick="$('dlg').close()">إغلاق</button></div></dialog>
<script>
const $=id=>document.getElementById(id);let APP="";let CFG=null;let DIRTY=false;let OV=null;let DEVS=[];
const SYS="@sys";
const fmt=t=>t?new Date(t).toLocaleString("de-DE",{day:"2-digit",month:"2-digit",year:"2-digit",hour:"2-digit",minute:"2-digit"}):"—";
const fmtD=t=>t?new Date(t).toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit",year:"2-digit"}):"—";
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let NAMES={"fa-iptv":"FA IPTV","mawaqit-home":"Mawaqit Home","mawaqit-alathan":"Mawaqit Alathan","device-agent":"Device Agent"};
const KIND={tv:"تلفاز",phone:"جوال",tablet:"تابلت"};
function ago(t){if(!t)return "أبداً";const m=Math.round((Date.now()-t)/6e4);if(m<1)return "الآن";if(m<60)return "قبل "+m+" د";const h=Math.round(m/60);if(h<48)return "قبل "+h+" س";return "قبل "+Math.round(h/24)+" يوم"}
function delta(a,b){if(!b)return a?'<small class="up">جديد هذا الأسبوع</small>':"";const d=Math.round((a-b)*100/b);return '<small class="'+(d>=0?"up":"down")+'">'+(d>=0?"▲ ":"▼ ")+Math.abs(d)+"% عن الأسبوع الماضي</small>"}
const CSRF="${o.csrf || ""}";
async function api(p,o){const r=await fetch(p,o);if(r.status===401){location.reload();throw 0}return r.json()}
const post=(p,b)=>api(p,{method:"POST",headers:{"content-type":"application/json","x-csrf":CSRF},body:JSON.stringify(b||{})});

// ---- navigation: overview (""), one app, system
function go(k){if(DIRTY&&!confirm("في التحكم تعديلات غير محفوظة. تجاهلها والانتقال؟"))return;DIRTY=false;APP=k;loadAll()}
async function loadApps(){const a=await api("/api/apps");const t=$("tabs");t.innerHTML="";
  const all=a.reduce((s,x)=>s+(x.d30||0),0);
  [["","🛰 نظرة عامة · "+all],...a.map(x=>[x.app,(NAMES[x.app]||x.app)+" · "+(x.d30||0)]),[SYS,"⚙ النظام"]].forEach(([k,l])=>{
    const b=document.createElement("div");b.className="tab"+(k===APP?" on":"");b.textContent=l;b.onclick=()=>go(k);t.appendChild(b)})}
function show(){$("vHome").classList.toggle("hide",APP!=="");$("vApp").classList.toggle("hide",!APP||APP===SYS);$("vSys").classList.toggle("hide",APP!==SYS);$("vData").classList.toggle("hide",APP===SYS)}

// ---- overview
function status(a){if(!a.total)return ["","غير مربوط"];const h=(Date.now()-a.last)/36e5;if(h<=24)return ["g","يعمل"];if(h<=72)return ["w","هادئ"];return ["r","متوقف"]}
function ciLine(a){if(!a.ci||!a.ci.length)return "";return '<div class="line">'+a.ci.map(w=>{const c=w.status!=="completed"?"w":w.conclusion==="success"?"g":w.conclusion==="failure"?"r":"";
  const i=w.status!=="completed"?"⏳":w.conclusion==="success"?"✓":w.conclusion==="failure"?"✗":"•";return '<a class="pill '+c+'" href="'+esc(w.url)+'" target="_blank" rel="noopener" onclick="event.stopPropagation()" title="'+esc(fmt(Date.parse(w.date)))+'">'+i+" "+esc(w.name)+"</a>"}).join("")+"</div>"}
function appCard(a,wide){const [sc,sl]=status(a);const r=a.release;
  let h='<div class="ac'+(wide?" wide":"")+'"'+(wide?"":' data-app="'+esc(a.app)+'" onclick="go(this.dataset.app)"')+'><h3><span class="dot '+sc+'"></span>'+esc(a.name)+'<span class="mut">'+sl+" · آخر إرسال "+ago(a.last)+"</span></h3>";
  h+='<div class="nums"><div><b>'+a.d1+'</b><span>اليوم</span></div><div><b>'+a.d7+'</b><span>الأسبوع</span></div><div><b>'+a.d30+'</b><span>الشهر</span></div><div><b class="'+(a.open?"down":"")+'">'+a.open+"</b><span>أخطاء مفتوحة</span></div></div>";
  h+=delta(a.w7,a.wPrev);
  if(a.new24||a.fatal)h+='<div class="line">'+(a.new24?'<span class="pill r">'+a.new24+" خطأ جديد خلال 24 س</span>":"")+(a.fatal?'<span class="pill r">'+a.fatal+" انهيار مفتوح</span>":"")+"</div>";
  if(r){h+='<div class="line">📦 آخر إصدار <a href="'+esc(r.url)+'" target="_blank" rel="noopener" onclick="event.stopPropagation()"><b>'+esc(r.ver||r.tag)+"</b></a> · "+fmtD(Date.parse(r.date))+" · ⬇ "+r.downloads+(a.downloads>r.downloads?" (الكل "+a.downloads+")":"")+"</div>";
    if(a.onLatestPct!=null)h+='<div class="line"><span>على آخر نسخة</span><span class="meter"><i style="width:'+a.onLatestPct+'%"></i></span><b>'+a.onLatestPct+"%</b></div>"}
  else if(a.repo)h+='<div class="line mut">📦 لا توجد بيانات إصدار بعد</div>';
  if(a.versions.length)h+='<div class="line">النسخ: '+a.versions.map(v=>'<span class="pill">'+esc(v.k||"?")+" · "+v.n+"</span>").join("")+"</div>";
  const c=a.control;const chips=[];if(c.message)chips.push('<span class="pill w">💬 رسالة فعّالة</span>');if(c.minBuild)chips.push('<span class="pill r">⬆ تحديث إجباري ≥ '+c.minBuild+"</span>");
  if(c.flags)chips.push('<span class="pill">🎚 '+c.flags+" مفتاح"+(c.flagsOff?" ("+c.flagsOff+" مطفأ)":"")+"</span>");if(a.blocked)chips.push('<span class="pill r">⛔ '+a.blocked+" محظور</span>");
  if(chips.length)h+='<div class="line">'+chips.join("")+"</div>";
  h+=ciLine(a);
  if(a.prs&&a.prs.length)h+='<div class="line">🔀 '+(wide?a.prs.map(p=>'<a class="pill" href="'+esc(p.url)+'" target="_blank" rel="noopener">#'+p.n+" "+esc(p.title)+"</a>").join(""):a.prs.length+" طلب دمج مفتوح")+"</div>";
  if(wide&&a.releases&&a.releases.length>1)h+='<div class="line">الإصدارات: '+a.releases.map(x=>'<a class="pill" href="'+esc(x.url)+'" target="_blank" rel="noopener">'+esc(x.ver)+" · "+fmtD(Date.parse(x.date))+" · ⬇ "+x.downloads+"</a>").join("")+"</div>";
  return h+"</div>"}
const SEV={bad:"عاجل",warn:"انتباه",info:"معلومة"};
function renderAlerts(){const al=OV.alerts;const n=al.filter(a=>a.sev!=="info").length;$("bell").textContent="🔔 "+n;$("bell").className=n?"on":"mut";
  $("alerts").innerHTML=al.length?al.map(a=>'<div class="al"><span class="s '+a.sev+'">'+(a.sev==="bad"?"⛔ ":a.sev==="warn"?"⚠ ":"ℹ ")+SEV[a.sev]+'</span><div class="tx"><b>'+esc(a.title)+"</b>"+
    (a.url?' <a href="'+esc(a.url)+'" target="_blank" rel="noopener">فتح</a>':"")+"<div>"+esc(a.detail)+(a.t?" · "+ago(a.t):"")+"</div></div></div>").join(""):'<span class="mut">✓ لا توجد تنبيهات، كل شيء يعمل</span>'}
async function loadOverview(){OV=await api("/api/overview");OV.apps.forEach(a=>NAMES[a.app]=a.name);renderAlerts();
  $("appCards").innerHTML=OV.apps.map(a=>appCard(a,false)).join("");
  const a=OV.apps.find(x=>x.app===APP);$("appHead").innerHTML=a?appCard(a,true):"";
  if(APP===SYS)renderSys()}

// ---- system view
function bytes(n){if(n==null)return "—";return n>1e6?(n/1e6).toFixed(1)+" MB":(n/1e3).toFixed(0)+" KB"}
function renderSys(){const h=OV.health;const r=h.rows||{};const g=h.github;const c=h.cron;
  $("health").innerHTML='<dt>الخادم</dt><dd>✓ يعمل</dd><dt>قاعدة البيانات</dt><dd>'+bytes(h.dbBytes)+" · "+(r.devices||0)+" جهاز · "+(r.daily||0)+" يوم نشاط · "+(r.issues||0)+" خطأ</dd>"+
    "<dt>الفحص كل ساعة</dt><dd>"+(c?ago(c.at)+" · "+c.alerts+" تنبيه"+(c.pushed?" · أُرسل "+c.pushed:""):"لم يعمل بعد")+"</dd>"+
    "<dt>GitHub</dt><dd>"+(!g?"لم يُجلب بعد":!g.problem?"✓ محدّث "+ago(g.at):'<span class="warn">'+esc(g.errors[0]||"")+"</span>"+(g.okAt?'<br><span class="mut">البيانات المعروضة من آخر جلب ناجح '+ago(g.okAt)+"</span>":""))+"</dd>"+
    "<dt>مفتاح GitHub</dt><dd>"+(h.token?"✓ موجود"+(h.tokenSrc==="secret"?" (سرّ في المستودع)":" (…"+esc(h.tokenHint||"")+")"):"غير موجود (الحد 60 طلباً/ساعة مشتركة)")+
    (g&&g.rate&&g.rate.limit?' <span class="mut">· متبقٍ '+g.rate.remaining+" من "+g.rate.limit+"</span>":"")+"</dd>";
  renderGhTok(h);
  $("notif").innerHTML=(h.notify?'<p>✓ مفعّلة. التنبيهات العاجلة الجديدة تصل لجوالك عبر تطبيق ntfy مرة واحدة لكل تنبيه.</p>':
    '<p class="mut">غير مفعّلة. ثبّت تطبيق <b>ntfy</b> على جوالك، واشترك في اسم موضوع سري طويل، واكتب الاسم نفسه هنا.</p>')+
    (h.notifyFromSecret?"":'<label>اسم الموضوع في ntfy</label><input id="ntfyTopic" dir="ltr" maxlength="64" placeholder="'+(h.notify?"•••••• (محفوظ؛ اكتب اسماً جديداً للتغيير، أو اتركه فارغاً واحفظ للإيقاف)":"مثال: my-secret-topic-123")+'">'+
    '<div class="acts" style="margin-top:8px"><button onclick="saveTopic(this)">حفظ</button>')+(h.notify?'<button class="sec" onclick="testNotify(this)">إرسال إشعار تجريبي</button>':"")+(h.notifyFromSecret?"":"</div>");
  loadAudit();loadSec()}
const ACT={note:"ملاحظة على جهاز","lic-note":"ملاحظة على جهاز (تراخيص)",password:"تغيير كلمة المرور","2fa-on":"تفعيل التحقق بخطوتين","2fa-off":"إيقاف التحقق بخطوتين","2fa-recovery":"رموز احتياطية جديدة","session-end":"إنهاء جلسة","auth-reset":"إعادة ضبط الدخول",config:"تعديل التحكم",block:"حظر جهاز",unblock:"إلغاء حظر","issue-resolve":"خطأ تم حله","issue-reopen":"إعادة فتح خطأ","issue-delete":"حذف خطأ",login:"دخول","notify-config":"إعداد الإشعارات","github-token":"مفتاح GitHub","login-fail":"محاولة دخول خاطئة","logout-all":"خروج من كل الأجهزة"};
async function loadAudit(){const d=await api("/api/audit");$("audit").innerHTML=d.length?d.map(x=>'<tr><td class="ltr">'+fmt(x.t)+"</td><td>"+(x.action==="login-fail"||x.action==="2fa-off"||x.action==="auth-reset"?'<span class="pill r">':"<span>")+esc(ACT[x.action]||x.action)+"</span></td><td>"+esc(NAMES[x.app]||x.app||"")+'</td><td style="white-space:normal">'+esc(x.detail)+"</td></tr>").join(""):'<tr><td colspan="4" class="mut">لا يوجد شيء بعد</td></tr>'}
async function ghRefresh(b){b.disabled=true;const o=b.textContent;b.textContent="…";try{const r=await post("/api/github/refresh");b.textContent=r.ok&&!r.problem?"✓ تم":r.problem==="rate"?"⚠ حد GitHub مستهلك، التفاصيل بالأعلى":r.problem==="auth"?"⚠ المفتاح مرفوض":"⚠ لم يكتمل، التفاصيل بالأعلى"}finally{b.disabled=false;setTimeout(()=>b.textContent=o,4000);loadOverview()}}
function renderGhTok(h){const el=$("ghtok");if(!el)return;
  if(h.tokenSrc==="secret"){el.innerHTML='<p>✓ المفتاح موجود كسرّ في المستودع (DASH_GITHUB_TOKEN) ويُستخدم تلقائياً.</p>';return}
  el.innerHTML=(h.token?'<p>✓ محفوظ (ينتهي بـ <b class="ltr">'+esc(h.tokenHint||"")+"</b>"+(h.tokenAt?"، أُضيف "+ago(h.tokenAt):"")+'). يرفع الحد إلى 5000 طلب/ساعة خاصة باللوحة. لا يُعرض المفتاح نفسه أبداً.</p>':
    '<p class="mut">بدون مفتاح يسمح GitHub بـ 60 طلباً في الساعة فقط، مشتركة مع مواقع أخرى على خوادم Cloudflare، فتظهر أحياناً «بيانات غير محدّثة». المفتاح مجاني ويُنشأ مرة واحدة:</p>'+
    '<ol class="steps"><li>افتح <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">صفحة إنشاء مفتاح في GitHub</a> (Fine-grained token).</li>'+
    '<li><b>Token name</b>: <span class="ltr">apps-dashboard</span> · <b>Expiration</b>: أطول مدة متاحة (سنة).</li>'+
    '<li><b>Repository access</b>: اختر <b>Public repositories</b> (قراءة فقط). لا تضف أي صلاحية في <b>Permissions</b>.</li>'+
    '<li>اضغط <b>Generate token</b>، انسخ المفتاح (يبدأ بـ <span class="ltr">github_pat_</span>) والصقه هنا ثم «حفظ».</li></ol>')+
    (h.canSaveToken?'<input id="ghToken" type="password" dir="ltr" autocomplete="off" maxlength="300" placeholder="'+(h.token?"الصق مفتاحاً جديداً للتغيير":"github_pat_…")+'">'+
    '<div class="acts" style="margin-top:8px"><button onclick="saveGhTok(this)">حفظ</button>'+(h.token?'<button class="sec" onclick="delGhTok(this)">حذف المفتاح</button>':"")+'<span id="ghMsg" class="mut"></span></div>':
    '<p class="mut">الحفظ يعمل بعد النشر التالي (المفتاح AUTH_SECRET لم يُنشأ بعد).</p>')}
const GTERR={format:"⚠ هذا لا يشبه مفتاح GitHub (يبدأ بـ github_pat_)",bad:"⚠ GitHub رفض المفتاح (منتهٍ أو غير صحيح)",network:"⚠ تعذّر الوصول إلى GitHub، جرّب لاحقاً","not-ready":"⚠ AUTH_SECRET غير موجود بعد",secret:"⚠ المفتاح محدد كسرّ في المستودع"};
async function saveGhTok(b){const t=$("ghToken").value.trim();if(!t)return;b.disabled=true;$("ghMsg").textContent="…";const r=await post("/api/github/token",{token:t});b.disabled=false;
  $("ghMsg").textContent=r.ok?"✓ حُفظ، جاري جلب البيانات…":(GTERR[r.error]||"⚠ لم يُحفظ");if(r.ok){$("ghToken").value="";setTimeout(loadOverview,3000)}}
async function delGhTok(b){if(!confirm("حذف مفتاح GitHub؟ ستعود اللوحة إلى حد 60 طلباً/ساعة."))return;const r=await post("/api/github/token",{token:""});b.textContent=r.ok?"✓ حُذف":"⚠";if(r.ok)setTimeout(loadOverview,600)}
async function saveTopic(b){const t=$("ntfyTopic").value.trim();if(!t&&!confirm("إيقاف الإشعارات؟"))return;const r=await post("/api/notify/config",{topic:t});
  b.textContent=r.ok?"✓ تم الحفظ":"⚠ الاسم: حروف إنجليزية وأرقام و - و _ فقط (6 أحرف على الأقل)";if(r.ok)setTimeout(loadOverview,600)}
async function testNotify(b){const r=await post("/api/notify/test");b.textContent=r.ok?"✓ أُرسل، تفقّد جوالك":"⚠ لم يُرسل"}
// ---- security: 2FA, password, signed-in devices
let SEC=null;
const SERR={password:"كلمة المرور الحالية غير صحيحة",code:"رمز التحقق غير صحيح",short:"كلمة المرور الجديدة قصيرة",same:"كلمة المرور الجديدة هي نفسها الحالية",locked:"محاولات خاطئة كثيرة، انتظر قليلاً","not-ready":"المفتاح AUTH_SECRET لم يُنشأ بعد (يُنشأ تلقائياً مع النشر التالي)",expired:"انتهت مهلة الإعداد، ابدأ من جديد"};
const serr=r=>SERR[r&&r.error]||"⚠ لم ينجح";
async function loadSec(){const s=SEC=await api("/api/security");const L=s.limits;
  let h='<div class="stat">'+(s.twofa?'<span class="pill g">✓ التحقق بخطوتين مفعّل</span><span class="mut">رموز احتياطية متبقية: '+s.recoveryLeft+"</span>":'<span class="pill r">✗ التحقق بخطوتين غير مفعّل</span>')+"</div>"+
    '<div class="stat">'+(s.panelPassword?'<span class="pill g">✓ كلمة مرور خاصة باللوحة (مخزنة مشفّرة)</span>':s.weak?'<span class="pill w">⚠ كلمة المرور الحالية قصيرة، غيّرها</span>':'<span class="pill">كلمة المرور من أسرار GitHub</span>')+"</div>"+
    '<div class="stat"><span class="mut">محاولات خاطئة آخر 24 ساعة: <b>'+s.failed24h+"</b>"+(s.lockedNow?" · عناوين مقفلة الآن: "+s.lockedNow:"")+"</span></div>"+
    '<p class="mut" style="font-size:12px">بعد '+L.lockAfter+" محاولات خاطئة يُقفل العنوان 15 د، ثم ساعة، ثم 4 س، حتى 24 س. الجلسة "+L.sessionDays+" يوماً كحد أقصى، وتنتهي بعد "+L.idleDays+" أيام بدون استخدام. كل دخول جديد يصل إشعاره لجوالك (إذا كانت الإشعارات مفعّلة).</p>";
  if(!s.ready)h+='<p class="err">المفتاح AUTH_SECRET غير موجود بعد؛ التحقق بخطوتين وتغيير كلمة المرور يعملان بعد النشر التالي.</p>';
  h+='<div class="acts">'+(s.twofa?'<button class="sec" onclick="secForm(\\'rec\\')">رموز احتياطية جديدة</button><button class="sec" onclick="secForm(\\'off\\')">إيقاف التحقق بخطوتين</button>':'<button onclick="secForm(\\'on\\')"'+(s.ready?"":" disabled")+'>🔐 تفعيل التحقق بخطوتين</button>')+
    '<button class="sec" onclick="secForm(\\'pw\\')"'+(s.ready?"":" disabled")+'>تغيير كلمة المرور</button></div><div id="secForm"></div>';
  $("secBox").className="";$("secBox").innerHTML=h;
  $("sessBox").innerHTML=s.sessions.map(x=>'<div class="sess"><span>'+(x.current?"🟢":"⚪")+'</span><div class="tx"><b>'+esc(x.ua)+"</b> · "+esc(x.country||"?")+(x.mfa?' <span class="pill g">بخطوتين</span>':"")+(x.current?' <span class="pill">هذا الجهاز</span>':"")+
    '<div class="mut" style="font-size:12px">دخل '+fmt(x.created)+" · آخر استخدام "+ago(x.seen)+"</div></div>"+(x.current?"":'<button class="sec sm" data-id="'+esc(x.id)+'" onclick="endSess(this.dataset.id)">إنهاء</button>')+"</div>").join("")||'<span class="mut">لا يوجد</span>'}
function secForm(k){const pw='<label>كلمة المرور الحالية</label><input type="password" id="sPw" autocomplete="current-password">';
  const code=SEC.twofa?'<label>رمز التحقق من التطبيق (أو رمز احتياطي)</label><input id="sCode" inputmode="numeric" autocomplete="one-time-code" dir="ltr">':"";
  const f={on:pw+'<div class="acts" style="margin-top:8px"><button onclick="tfaStart(this)">متابعة</button></div>',
    pw:pw+code+'<label>كلمة المرور الجديدة ('+SEC.pwMin+' حرفاً على الأقل؛ الأفضل جملة طويلة)</label><input type="password" id="sNew" autocomplete="new-password"><label>أعد كتابتها</label><input type="password" id="sNew2" autocomplete="new-password">'+
      '<div class="acts" style="margin-top:8px"><button onclick="pwChange(this)">حفظ كلمة المرور</button></div>',
    off:pw+code+'<div class="acts" style="margin-top:8px"><button class="bad" onclick="tfaOff(this)">إيقاف التحقق بخطوتين</button></div>',
    rec:pw+code+'<div class="acts" style="margin-top:8px"><button onclick="tfaRec(this)">إنشاء رموز جديدة</button></div>'}[k];
  $("secForm").innerHTML='<div class="card" style="margin-top:10px;background:var(--card2)">'+f+'<span class="err" id="sErr"></span></div>';const i=$("sPw");if(i)i.focus()}
const sv=id=>($(id)||{}).value||"";
function showCodes(codes,title){$("dlgBody").innerHTML='<h2 style="margin:0 0 8px;font-size:17px">'+title+'</h2><p>احفظ هذه الرموز في مكان آمن (ورقة أو مدير كلمات المرور). كل رمز يُستخدم <b>مرة واحدة</b> للدخول إذا ضاع جوالك. لن تظهر مرة أخرى.</p><div class="codes">'+codes.map(esc).map(c=>"<span>"+c+"</span>").join("")+
  '</div><div class="acts"><button class="sec" id="cpRec">📋 نسخ</button></div>';$("cpRec").onclick=function(){copyText(codes.join("\\n"),this)};$("dlg").showModal()}
async function tfaStart(b){b.disabled=true;const r=await post("/api/security/2fa/start",{password:sv("sPw")});b.disabled=false;if(!r.qr){$("sErr").textContent=serr(r);return}
  $("secForm").innerHTML='<div class="card" style="margin-top:10px;background:var(--card2)"><p>1. افتح تطبيق المصادقة على جوالك (Google Authenticator أو Microsoft Authenticator أو 2FAS…) وامسح الرمز:</p><div class="qr">'+r.qr+'</div>'+
    '<p class="mut" style="font-size:12px">أو اكتب المفتاح يدوياً: <b class="ltr" style="direction:ltr;display:inline-block">'+esc(r.secret)+'</b></p><label>2. اكتب الرمز المكوّن من 6 أرقام الذي يظهر في التطبيق</label><input id="sCode" inputmode="numeric" autocomplete="one-time-code" dir="ltr" maxlength="7">'+
    '<div class="acts" style="margin-top:8px"><button onclick="tfaConfirm(this)">تفعيل</button></div><span class="err" id="sErr"></span></div>';$("sCode").focus()}
async function tfaConfirm(b){b.disabled=true;const r=await post("/api/security/2fa/confirm",{code:sv("sCode")});b.disabled=false;if(!r.ok){$("sErr").textContent=serr(r);return}
  showCodes(r.codes,"✓ تم تفعيل التحقق بخطوتين");loadSec()}
async function tfaOff(b){if(!confirm("إيقاف التحقق بخطوتين يجعل الدخول بكلمة المرور وحدها. متابعة؟"))return;b.disabled=true;const r=await post("/api/security/2fa/off",{password:sv("sPw"),code:sv("sCode")});b.disabled=false;if(!r.ok){$("sErr").textContent=serr(r);return}loadSec();loadAudit()}
async function tfaRec(b){b.disabled=true;const r=await post("/api/security/2fa/recovery",{password:sv("sPw"),code:sv("sCode")});b.disabled=false;if(!r.ok){$("sErr").textContent=serr(r);return}showCodes(r.codes,"رموز احتياطية جديدة");loadSec()}
async function pwChange(b){if(sv("sNew")!==sv("sNew2")){$("sErr").textContent="الكلمتان غير متطابقتين";return}
  b.disabled=true;const r=await post("/api/security/password",{password:sv("sPw"),code:sv("sCode"),next:sv("sNew")});b.disabled=false;if(!r.ok){$("sErr").textContent=serr(r);return}
  $("secForm").innerHTML='<p class="ok">✓ تم تغيير كلمة المرور، وأُنهيت الجلسات على الأجهزة الأخرى.</p>';loadSec();loadAudit()}
async function endSess(id){await post("/api/security/session/end",{id});loadSec()}
async function endOthers(){if(!confirm("إنهاء الدخول على كل الأجهزة الأخرى؟ هذا الجهاز يبقى مسجّلاً."))return;await post("/api/security/sessions/end-others");loadSec();loadAudit()}

// ---- statistics: tiles, charts, bars
function bars(el,rows,map){const m=Math.max(1,...rows.map(r=>r.n));$(el).innerHTML=rows.length?rows.map(r=>
  '<div class="bar"><span class="k" title="'+esc(r.k)+'">'+esc((map&&map[r.k])||r.k||"—")+'</span><span class="t"><i style="width:'+(r.n*100/m)+'%"></i></span><span class="n">'+r.n+'</span></div>').join(""):'<span class="mut">—</span>'}
// one series per chart (no legend needed, the card title names it), hover shows the day and value
const CH={};
function line(el,trend,key,pct){const W=600,H=170,P=26;const v=trend.map(t=>t[key]);const n=v.length;const has=v.filter(x=>x!=null);
  const mx=pct?100:Math.max(1,...has);const mn=pct?Math.max(0,Math.floor((Math.min(100,...has)-5)/10)*10):0;
  const x=i=>P+i*(W-2*P)/(n-1),y=k=>H-P-(k-mn)*(H-2*P)/((mx-mn)||1);
  let path="",on=false;v.forEach((k,i)=>{if(k==null){on=false;return}path+=(on?"L":"M")+x(i).toFixed(1)+","+y(k).toFixed(1);on=true});
  let s='<svg viewBox="0 0 '+W+" "+H+'" width="100%" style="direction:ltr;display:block">';
  s+='<line x1="'+P+'" x2="'+(W-P)+'" y1="'+(H-P)+'" y2="'+(H-P)+'" stroke="#1e2c48"/><line x1="'+P+'" x2="'+(W-P)+'" y1="'+y(mx)+'" y2="'+y(mx)+'" stroke="#1e2c48" stroke-dasharray="3 4"/>';
  if(!pct&&has.length)s+='<path fill="rgba(46,230,207,.10)" d="'+path+"L"+x(n-1)+","+(H-P)+"L"+x(0)+","+(H-P)+'Z"/>';
  s+='<path fill="none" stroke="#2ee6cf" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" d="'+path+'"/>';
  [0,Math.round(n/4),Math.round(n/2),Math.round(3*n/4),n-1].forEach(i=>s+='<text x="'+x(i)+'" y="'+(H-8)+'" text-anchor="middle">'+trend[i].day.slice(5)+"</text>");
  s+='<text x="'+(P-4)+'" y="'+(y(mx)+4)+'" text-anchor="end">'+mx+(pct?"%":"")+'</text><text x="'+(P-4)+'" y="'+(H-P)+'" text-anchor="end">'+mn+"</text>";
  s+='<line class="hx" y1="'+P+'" y2="'+(H-P)+'" stroke="#94a3b8" stroke-width="1" style="display:none"/><circle class="hd" r="4.5" fill="#2ee6cf" stroke="#0f1727" stroke-width="2" style="display:none"/>';
  s+='<rect x="0" y="0" width="'+W+'" height="'+H+'" fill="transparent"/></svg><div class="tip"></div>';
  const e=$(el);e.innerHTML=s;CH[el]={trend,key,pct,x,y,W,n};
  const svg=e.querySelector("svg"),tip=e.querySelector(".tip"),hx=e.querySelector(".hx"),hd=e.querySelector(".hd");
  svg.onmousemove=ev=>{const c=CH[el];const b=svg.getBoundingClientRect();const px=(ev.clientX-b.left)*c.W/b.width;let i=Math.round((px-P)*(c.n-1)/(c.W-2*P));i=Math.max(0,Math.min(c.n-1,i));
    const t=c.trend[i],k=t[c.key];hx.setAttribute("x1",c.x(i));hx.setAttribute("x2",c.x(i));hx.style.display="";
    if(k!=null){hd.setAttribute("cx",c.x(i));hd.setAttribute("cy",c.y(k));hd.style.display=""}else hd.style.display="none";
    tip.innerHTML=t.day+" · <b>"+(k==null?"—":k+(c.pct?"%":""))+"</b>"+(c.key==="ok"&&t.active?" ("+t.errDev+" من "+t.active+" بها أخطاء)":"");tip.style.display="block";
    const left=c.x(i)*b.width/c.W;tip.style.left=Math.min(Math.max(0,left-tip.offsetWidth/2),b.width-tip.offsetWidth)+"px"};
  svg.onmouseleave=()=>{tip.style.display="none";hx.style.display="none";hd.style.display="none"}}
async function loadStats(){const s=await api("/api/stats?app="+APP);const ret=s.retention.n?Math.round(s.retention.r*100/s.retention.n)+"%":"—";
  const okD=s.trend.filter(t=>t.ok!=null).slice(-7);const ok7=okD.length?(okD.reduce((a,t)=>a+t.ok,0)/okD.length).toFixed(1)+"%":"—";
  $("tiles").innerHTML=[["نشط اليوم",s.d1],["نشط هذا الأسبوع",s.d7,delta(s.w7,s.wPrev)],["نشط هذا الشهر",s.d30],["كل الأجهزة",s.total],["جدد آخر 7 أيام",s.new7],
    ["يعودون بعد أسبوع",ret,'<small class="mut">من الأجهزة الجديدة في آخر شهرين</small>'],["بلا أخطاء (7 أيام)",ok7],["أخطاء مسجلة",s.errors],["أخطاء مفتوحة",s.open]]
    .map(([l,n,x])=>'<div class="tile"><b>'+(n||0)+"</b><span>"+l+"</span>"+(x||"")+"</div>").join("");
  line("cAct",s.trend,"active");line("cNew",s.trend,"newDev");line("cRep",s.trend,"reports");line("cOk",s.trend,"ok",true);
  bars("versions",s.versions);bars("kinds",s.kinds,KIND);bars("countries",s.countries);bars("langs",s.langs);bars("models",s.models);bars("androids",s.androids);
  $("upd").textContent="آخر تحديث "+new Date().toLocaleTimeString("de-DE",{hour:"2-digit",minute:"2-digit"})}

// ---- remote control of one app
function flagRow(k,v){const d=document.createElement("div");d.className="flag";d.innerHTML='<input type="checkbox" '+(v?"checked":"")+'><input type="text" value="'+esc(k)+'" placeholder="اسم المفتاح" dir="ltr"><button class="sec" onclick="this.parentNode.remove();setDirty()">✕</button>';$("flags").appendChild(d)}
function addFlag(){flagRow("",true);setDirty()}
function setDirty(v=true){DIRTY=v;$("saved").className=v?"ok dirty":"ok";$("saved").textContent=v?"● تعديلات غير محفوظة (التحديث التلقائي لن يلمسها)":""}
async function loadCfg(){if(!APP||APP===SYS){$("ctl").style.display="none";return}$("ctl").style.display="";$("ctlApp").textContent=NAMES[APP]||APP;
  CFG=await api("/api/config?app="+APP);const m=CFG.message||{};$("mAr").value=m.ar||"";$("mEn").value=m.en||"";$("mDe").value=m.de||"";
  $("mLevel").value=m.level||"info";$("mBelow").value=m.belowBuild||0;$("minBuild").value=CFG.minBuild||0;$("flags").innerHTML="";
  Object.entries(CFG.flags||{}).forEach(([k,v])=>flagRow(k,v));setDirty(false)}
async function saveCfg(){const flags={};document.querySelectorAll("#flags .flag").forEach(r=>{const k=r.querySelector("input[type=text]").value.trim();if(k)flags[k]=r.querySelector("input[type=checkbox]").checked});
  const mb=+$("minBuild").value||0;const top=OV&&(OV.apps.find(a=>a.app===APP)||{}).build;
  if(mb&&top&&mb>top&&!confirm("أقل بناء مسموح ("+mb+") أعلى من أحدث نسخة عند المستخدمين ("+top+"). كل الأجهزة ستُجبر على التحديث. متابعة؟"))return;
  const old=CFG&&CFG.message||{};const txt=[$("mAr").value,$("mEn").value,$("mDe").value].join("|");
  const message={ar:$("mAr").value.trim(),en:$("mEn").value.trim(),de:$("mDe").value.trim(),level:$("mLevel").value,belowBuild:+$("mBelow").value||0,
    id:(old.ar+"|"+old.en+"|"+old.de)===txt&&old.id?old.id:String(Date.now())};
  CFG=await post("/api/config?app="+APP,{message,minBuild:mb,flags});
  setDirty(false);$("saved").textContent="✓ تم الحفظ — يصل للأجهزة عند فتح التطبيق";loadOverview()}
function clearMsg(){$("mAr").value=$("mEn").value=$("mDe").value="";saveCfg()}

// ---- devices: list, details dialog (activity, errors, note, block)
async function loadDevices(){if(APP===SYS)return;DEVS=await api("/api/devices?app="+APP+"&q="+encodeURIComponent($("q").value));
  $("devs").innerHTML=DEVS.map((x,i)=>'<tr class="click" onclick="devOpen('+i+')"><td class="nm" id="nm'+i+'">'+nameCell(x,i,"devNoteEdit")+'</td><td>'+esc(NAMES[x.app]||x.app)+'</td><td class="ltr">'+fmt(x.last_seen)+'</td><td class="ltr">'+esc(x.ver)+" ("+(x.build||0)+")</td><td>"+esc(KIND[x.kind]||x.kind||"—")+
    '</td><td class="ltr">'+esc(x.android)+"</td><td>"+esc(x.country)+"</td><td>"+esc(x.lang)+'</td><td class="ltr">'+(x.starts||0)+'</td><td class="ltr">'+(x.errors||0)+
    '</td><td class="ltr">'+fmt(x.first_seen)+"</td><td>"+(x.blocked?'<span class="pill b">محظور</span>':"")+"</td></tr>").join("")||'<tr><td colspan="12" class="mut">لا يوجد أجهزة</td></tr>'}
// the name you give a device ("جوالي", "تلفاز الصالة", "جوال أخي"): shown first, edited in place with ✎
function nameCell(x,i,fn){return (x.note?"<b>"+esc(x.note)+"</b>":'<span class="mut">بدون اسم</span>')+'<button class="ned" title="كتابة اسم / ملاحظة" onclick="event.stopPropagation();'+fn+'('+i+')">✎</button><small class="ltr" style="direction:ltr;text-align:right">'+esc(x.model||"")+"</small>"}
function inlineNote(cell,val,save){cell.innerHTML='<input class="nin" maxlength="120" placeholder="مثال: جوالي، تلفاز الصالة، جوال أخي">';const inp=cell.firstChild;inp.value=val||"";
  inp.onclick=e=>e.stopPropagation();let done=false;const fin=ok=>{if(done)return;done=true;ok?save(inp.value.trim()):save(null)};
  inp.onkeydown=e=>{if(e.key==="Enter")fin(true);if(e.key==="Escape")fin(false)};inp.onblur=()=>fin(true);inp.focus();inp.select()}
function devNoteEdit(i){const x=DEVS[i];inlineNote($("nm"+i),x.note,async v=>{if(v!==null&&v!==(x.note||"")){const r=await post("/api/note",{app:x.app,id:x.id,note:v});if(r.ok)x.note=r.note}$("nm"+i).innerHTML=nameCell(x,i,"devNoteEdit")})}
async function devOpen(i){const x=DEVS[i];if(!x)return;const d=await api("/api/device?app="+encodeURIComponent(x.app)+"&id="+encodeURIComponent(x.id));if(d.error)return;
  const v=d.device;const act=new Set(d.days),er=new Set(d.errDays);let cells="";for(let k=89;k>=0;k--){const day=new Date(Date.now()-k*864e5).toISOString().slice(0,10);
    cells+='<i class="'+(er.has(day)?"e":act.has(day)?"a":"")+'" title="'+day+'"></i>'}
  $("dlgBody").innerHTML='<h2 style="margin:0 0 10px;font-size:17px">'+(v.note?esc(v.note)+' <span class="mut" style="font-size:13px">':"")+esc(NAMES[v.app]||v.app)+" · "+esc(v.model||"جهاز")+(v.note?"</span>":"")+(v.blocked?' <span class="pill b">محظور</span>':"")+"</h2>"+
    '<dl class="kv"><dt>المعرّف</dt><dd>'+esc(v.id)+"</dd><dt>النسخة</dt><dd>"+esc(v.ver)+" ("+(v.build||0)+")</dd><dt>الجهاز</dt><dd>"+esc(KIND[v.kind]||v.kind||"—")+" · Android "+esc(v.android)+"</dd>"+
    "<dt>الدولة / اللغة</dt><dd>"+esc(v.country)+" · "+esc(v.lang)+"</dd><dt>أول ظهور</dt><dd>"+fmt(v.first_seen)+"</dd><dt>آخر ظهور</dt><dd>"+fmt(v.last_seen)+" ("+ago(v.last_seen)+")</dd>"+
    "<dt>مرات الفتح / الأخطاء</dt><dd>"+(v.starts||0)+" / "+(v.errors||0)+"</dd></dl>"+
    '<div class="mut">النشاط آخر 90 يوماً ('+act.size+' يوم نشط؛ الأحمر = يوم فيه أخطاء)</div><div class="days">'+cells+"</div>"+
    (d.issues.length?'<div class="mut">أخطاء أُرسلت من هذا الجهاز</div>'+d.issues.map(e=>'<div class="line"><span class="lv '+esc(e.level)+'">'+esc(e.level)+'</span><span style="direction:ltr">'+esc((e.tag?e.tag+": ":"")+(e.msg||"")).slice(0,160)+'</span><span class="pill">×'+e.count+"</span>"+(e.resolved?'<span class="pill g">محلول</span>':"")+"</div>").join(""):"")+
    '<label>اسم / ملاحظة على الجهاز (تظهر في القائمة وفي الأخطاء وتُستخدم في البحث)</label><input id="dNote" maxlength="120" placeholder="مثال: جوالي، تلفاز الصالة، جوال أخي" value="'+esc(v.note)+'">'+
    '<div class="acts" style="margin-top:10px"><button onclick="devNote('+i+')">حفظ الملاحظة</button><button class="'+(v.blocked?"sec":"bad")+'" onclick="devBlock('+i+","+(v.blocked?0:1)+')">'+(v.blocked?"إلغاء الحظر":"حظر هذا الجهاز")+"</button></div>";
  $("dlg").showModal()}
async function devNote(i){const x=DEVS[i];const r=await post("/api/note",{app:x.app,id:x.id,note:$("dNote").value.trim()});if(r.ok)x.note=r.note;$("dlg").close();loadDevices()}
async function devBlock(i,b){const x=DEVS[i];if(b&&!confirm("حظر هذا الجهاز؟ لن يعمل التطبيق عليه حتى تلغي الحظر."))return;
  await post("/api/block",{app:x.app,id:x.id,blocked:!!b});$("dlg").close();loadDevices();loadOverview()}

// ---- app errors: grouped per distinct error, details + copy for diagnosis
let ISS=new Map();const OPEN=new Set();
const LV={fatal:"انهيار",error:"خطأ",warn:"تحذير"};
function issText(x){return ["خطأ في تطبيق "+(NAMES[x.app]||x.app)+" — أرجو تحليل السبب واقتراح حل",
  "App: "+x.app+"   Version: "+(x.ver||"?")+" (build "+(x.build||0)+")",
  "Device: "+(x.note?x.note+" · ":"")+(x.kind||"?")+" · "+(x.model||"?")+" · Android "+(x.android||"?")+" · id "+(x.device||"?"),
  "Level: "+(x.level||"error")+"   Tag: "+(x.tag||"—")+"   Count: "+x.count,
  "First: "+new Date(x.first_seen).toISOString()+"   Last: "+new Date(x.last_seen).toISOString()+(x.at?"   Device time: "+x.at:""),
  "","Message:",x.msg||"—",
  ...(x.ctx?["","Context (last log lines before the error):",x.ctx]:[]),
  ...(x.stack?["","Stack trace:",x.stack]:[])].join("\\n")}
async function copyText(t,btn){try{await navigator.clipboard.writeText(t)}catch(e){const a=document.createElement("textarea");a.value=t;a.style.position="fixed";a.style.opacity="0";document.body.appendChild(a);a.select();document.execCommand("copy");a.remove()}
  const o=btn.textContent;btn.textContent="✓ تم النسخ";setTimeout(()=>btn.textContent=o,1800)}
async function loadIssues(){if(APP===SYS)return;const d=await api("/api/issues?app="+APP+"&resolved="+($("showRes").checked?1:0));ISS=new Map(d.map(x=>[x.app+"/"+x.hash,x]));
  $("issues").innerHTML=d.length?d.map(x=>{const k=x.app+"/"+x.hash;const op=OPEN.has(k);return '<div class="iss" data-k="'+esc(k)+'"><div class="ih" onclick="issToggle(this)">'+
    '<span class="lv '+esc(x.level)+'">'+esc(LV[x.level]||x.level)+"</span><b>"+esc(NAMES[x.app]||x.app)+"</b>"+(x.note?'<span class="pill">📱 '+esc(x.note)+"</span>":"")+'<span class="mut">'+esc(x.tag||"")+"</span>"+
    '<span class="m" title="'+esc(x.msg)+'">'+esc(x.msg||"—")+'</span><span class="pill">×'+x.count+'</span><span class="mut">'+fmt(x.last_seen)+"</span></div>"+
    '<div class="idt"'+(op?"":" hidden")+"><dl><dt>النسخة</dt><dd>"+esc(x.ver)+" ("+(x.build||0)+")</dd><dt>الجهاز</dt><dd>"+(x.note?esc(x.note)+" · ":"")+esc(KIND[x.kind]||x.kind||"—")+" · "+esc(x.model)+" · Android "+esc(x.android)+"</dd>"+
    "<dt>أول مرة</dt><dd>"+fmt(x.first_seen)+"</dd><dt>آخر مرة</dt><dd>"+fmt(x.last_seen)+"</dd><dt>عدد المرات</dt><dd>"+x.count+"</dd></dl>"+
    '<div class="mut">الرسالة</div><pre>'+esc(x.msg||"—")+"</pre>"+(x.ctx?'<div class="mut">ما حدث قبل الخطأ (آخر سطور السجل)</div><pre>'+esc(x.ctx)+"</pre>":"")+
    (x.stack?'<div class="mut">تتبع الخطأ (Stack trace)</div><pre>'+esc(x.stack)+"</pre>":"")+
    '<div class="acts"><button onclick="copyText(issText(ISS.get(K(this))),this)">📋 نسخ للتحليل</button>'+
    '<button class="sec" onclick="issResolve(K(this),'+(x.resolved?0:1)+')">'+(x.resolved?"إعادة فتح":"✓ تم الحل")+"</button>"+
    '<button class="sec" onclick="issDelete(K(this))">حذف</button></div></div></div>'}).join(""):'<span class="mut">لا توجد أخطاء '+($("showRes").checked?"محلولة":"مفتوحة")+" 🎉</span>"}
const K=el=>el.closest(".iss").dataset.k;
function issToggle(h){const d=h.nextElementSibling;d.hidden=!d.hidden;const k=h.parentNode.dataset.k;d.hidden?OPEN.delete(k):OPEN.add(k)}
async function issPost(path,k,extra){const x=ISS.get(k);if(!x)return;await post(path,{app:x.app,hash:x.hash,...extra});loadIssues();loadStats();loadOverview()}
function issResolve(k,r){issPost("/api/issues/resolve",k,{resolved:!!r})}
function issDelete(k){if(confirm("حذف هذا الخطأ من القائمة؟"))issPost("/api/issues/delete",k,{})}

// ---- refresh: manual button + automatic every 5 minutes with countdown.
// Only data is fetched again (no page reload): typed text, search and unsaved settings stay.
// The control form is not reloaded while it has unsaved changes; the countdown waits while typing or while the tab is hidden.
const EVERY=300;let LEFT=EVERY,AUTO=true,BUSY=false;
try{AUTO=localStorage.getItem("autoRefresh")!=="0"}catch(e){}
function setAuto(v){AUTO=v;LEFT=EVERY;try{localStorage.setItem("autoRefresh",v?"1":"0")}catch(e){}tick(true)}
function typing(){const a=document.activeElement;return !!a&&a.matches("textarea,select,input:not([type=checkbox])")}
function loaders(){return APP===SYS?[loadOverview()]:[loadOverview(),loadStats(),loadDevices(),loadIssues(),DIRTY?null:loadCfg(),APP?loadLic():null,APP?loadPay():null]}
async function refreshNow(){if(BUSY)return;BUSY=true;$("rf").classList.add("spin");
  try{await loadApps();await Promise.all(loaders())}
  catch(e){$("upd").textContent="⚠ تعذّر التحديث — سيُعاد المحاولة"}
  finally{BUSY=false;LEFT=EVERY;$("rf").classList.remove("spin");tick(true)}}
function tick(show){if(!AUTO){$("cd").textContent="";return}
  if(!show&&!document.hidden){LEFT--;if(LEFT<=0){if(typing()){LEFT=30}else{refreshNow();return}}}
  const m=Math.floor(LEFT/60),s=LEFT%60;$("cd").textContent="· تحديث خلال "+m+":"+String(s).padStart(2,"0")+(typing()&&LEFT<=30?" (بعد الانتهاء من الكتابة)":"")}
$("ctl").addEventListener("input",()=>setDirty());
addEventListener("beforeunload",e=>{if(DIRTY){e.preventDefault();e.returnValue=""}});
// ---- licences: settings, requests, codes, devices (see license.js)
let LIC=null,LDEVS=[];
const LST={off:"النظام مطفأ",trial:"تجربة",active:"مفعّل",grace:"مهلة",expired:"منتهٍ",blocked:"محظور"};
const LSRC={code:"كود",gift:"هدية",owner:"مالك",stripe:"بطاقة",crypto:"عملات مشفرة",manual:"يدوي"};
const LREQ={trial:"تمديد التجربة",transfer:"نقل إضافي"};
function lState(d){const n=Date.now();if(d.blocked)return "blocked";if(d.licEnd&&d.licEnd>d.trialEnd)return d.licEnd>n?"active":"expired";return d.trialEnd>n?"trial":"expired"}
async function loadLic(){if(!APP||APP===SYS)return;LIC=await api("/api/lic/overview?app="+APP);const c=LIC.counts,g=LIC.config;
  $("licWarn").innerHTML=LIC.keyReady?"":'<p class="err">مفتاح التوقيع LIC_PRIVATE_KEY غير موجود في الـ Worker: التطبيق لن يحصل على ترخيص حتى يُضاف.</p>';
  $("licTiles").innerHTML=[["أجهزة",c.devices],["في التجربة",c.trials],["تراخيص فعّالة",c.active],["تنتهي خلال 30 يوماً",c.endingIn30],["طلبات مفتوحة",c.requests],["أكواد متاحة / مستخدمة",c.codesFree+" / "+c.codesUsed]]
    .map(([l,v])=>'<div class="tile"><b>'+esc(v)+"</b><span>"+l+"</span></div>").join("");
  if(!typing()){$("lOn").checked=g.on;$("lTrial").value=g.trialDays;$("lGrace").value=g.graceDays;$("lMoves").value=g.transfersPerYear;$("lOff").value=g.offlineDays}
  $("licReq").innerHTML=LIC.requests.length?LIC.requests.map(r=>'<div class="line"><b class="ltr">'+esc(r.pub)+"</b><span>"+esc(LREQ[r.kind]||r.kind)+'</span><span class="mut">'+esc(r.msg||"")+'</span><span class="mut ltr">'+fmt(r.t)+"</span>"+
    (r.kind==="trial"?'<input id="rd'+r.id+'" type="number" value="7" min="1" max="365" style="width:70px"> يوم':"")+
    '<button onclick="licAnswer('+r.id+',1)">قبول</button><button class="sec" onclick="licAnswer('+r.id+',0)">رفض</button></div>').join(""):'<p class="mut">لا يوجد طلبات.</p>';
  const b=await api("/api/lic/codes?app="+APP);
  $("cBatches").innerHTML=b.batches.map(x=>"<tr><td>"+esc(x.batch)+'</td><td class="ltr">'+x.days+'</td><td class="ltr">'+x.n+'</td><td class="ltr">'+(x.used||0)+'</td><td class="ltr">'+fmtD(x.created)+"</td><td>"+
    '<button class="sec" onclick="licBatch(\\''+esc(x.batch).replace(/'/g,"")+"',"+(x.off?0:1)+')">'+(x.off?"تفعيل الباقي":"إيقاف الباقي")+"</button></td></tr>").join("")||'<tr><td colspan="6" class="mut">لا يوجد أكواد بعد</td></tr>';
  licDevices()}
async function licSave(){if($("lOn").checked&&!LIC.config.on&&!confirm("تشغيل نظام التراخيص؟ كل جهاز يبدأ تجربته من الآن، وبعدها يحتاج ترخيصاً."))return;
  await post("/api/lic/config?app="+APP,{on:$("lOn").checked,trialDays:+$("lTrial").value,graceDays:+$("lGrace").value,transfersPerYear:+$("lMoves").value,offlineDays:+$("lOff").value});
  $("lSaved").textContent="✓ تم الحفظ";setTimeout(()=>$("lSaved").textContent="",3000);loadLic()}
async function licAnswer(id,ok){const d=$("rd"+id);await post("/api/lic/answer?app="+APP,{id,ok:!!ok,days:d?+d.value:7});loadLic()}
async function licCodes(){const n=+$("cN").value;if(!confirm("إنشاء "+n+" كود، كل كود "+$("cDays").value+" يوم؟"))return;
  const r=await post("/api/lic/codes?app="+APP,{n,days:+$("cDays").value,batch:$("cBatch").value.trim(),price:Math.round((+$("cPrice").value||0)*100),cur:$("cCur").value});
  const o=$("cOut");o.style.display="";o.value=r.codes.join("\\n");o.select();loadLic()}
async function licBatch(batch,off){await post("/api/lic/codes/disable?app="+APP,{batch,disabled:!!off});loadLic()}
async function licDevices(){if(!APP||APP===SYS)return;const r=await api("/api/lic/devices?app="+APP+"&q="+encodeURIComponent($("lq").value));LDEVS=r.devices;
  $("licDevs").innerHTML=LDEVS.map((d,i)=>{const st=lState(d);return '<tr class="click" onclick="licOpen('+i+')"><td class="ltr">'+esc(d.pub)+'</td><td class="nm" id="ln'+i+'">'+lnameCell(d,i)+'</td><td><span class="pill '+(st==="active"?"g":st==="expired"||st==="blocked"?"b":"")+'">'+LST[st]+'</span></td><td class="ltr">'+
    fmtD(st==="active"||(d.licEnd&&d.licEnd>d.trialEnd)?d.licEnd:d.trialEnd)+"</td><td>"+esc(d.platform)+'</td><td class="ltr">'+esc(d.model)+'</td><td class="ltr">'+esc(d.ver)+'</td><td class="ltr">'+fmt(d.seen)+"</td></tr>"}).join("")||'<tr><td colspan="8" class="mut">لا يوجد أجهزة</td></tr>'}
function lnameCell(d,i){return (d.note?"<b>"+esc(d.note)+"</b>":'<span class="mut">—</span>')+'<button class="ned" title="كتابة اسم / ملاحظة" onclick="event.stopPropagation();licNoteEdit('+i+')">✎</button>'}
function licNoteEdit(i){const d=LDEVS[i];inlineNote($("ln"+i),d.note,async v=>{if(v!==null&&v!==(d.note||"")){const r=await post("/api/lic/note?app="+APP,{pub:d.pub,note:v});if(r.ok)d.note=r.note}$("ln"+i).innerHTML=lnameCell(d,i)})}
async function licOpen(i){const x=LDEVS[i];if(!x)return;const d=await api("/api/lic/device?app="+APP+"&pub="+encodeURIComponent(x.pub));if(d.error)return;const v=d.device;
  $("dlgBody").innerHTML='<h2 style="margin:0 0 10px;font-size:17px">'+(v.note?esc(v.note)+" · ":"")+'<span class="ltr" style="direction:ltr;display:inline-block">'+esc(v.pub)+"</span> · "+esc(v.model||"")+' <span class="pill">'+esc(LST[d.state]||d.state)+"</span></h2>"+
    '<label>اسم / ملاحظة على الجهاز</label><div class="acts"><input id="ldNote" maxlength="120" style="flex:1" placeholder="مثال: تلفاز الصالة، جوال أخي" value="'+esc(v.note)+'"><button class="sec" onclick="licNoteSave()">حفظ</button></div>'+
    '<dl class="kv"><dt>المنصة / النسخة</dt><dd>'+esc(v.platform)+" · "+esc(v.ver)+"</dd><dt>أول ظهور</dt><dd>"+fmt(v.first)+"</dd><dt>آخر ظهور</dt><dd>"+fmt(v.seen)+"</dd><dt>نهاية التجربة</dt><dd>"+fmt(v.trialEnd)+"</dd><dt>ينتهي</dt><dd>"+fmt(d.exp)+"</dd></dl>"+
    '<div class="tw"><table><thead><tr><th>الترخيص</th><th>المصدر</th><th>من</th><th>إلى</th><th>مفتاح النقل</th><th>نقل</th><th></th></tr></thead><tbody>'+
    (d.licenses.map(l=>'<tr><td class="ltr">'+esc(l.id)+"</td><td>"+esc(LSRC[l.source]||l.source)+(l.ref?" · "+esc(l.ref):"")+'</td><td class="ltr">'+fmtD(l.start)+'</td><td class="ltr">'+fmtD(l.end)+'</td><td class="ltr">'+esc(l.key)+'</td><td class="ltr">'+JSON.parse(l.moves||"[]").length+"</td><td>"+
      (l.revoked?'<span class="pill b">ملغى</span>':'<button class="bad" onclick="licRevoke(\\''+esc(l.id)+'\\')">إلغاء</button>')+"</td></tr>").join("")||'<tr><td colspan="7" class="mut">لا يوجد ترخيص</td></tr>')+"</tbody></table></div>"+
    '<div class="acts" style="margin-top:10px"><input id="ldDays" type="number" value="7" min="-365" max="3650" style="width:80px"> يوم '+
    '<button class="sec" onclick="licAct(\\'trial\\')">تمديد التجربة</button><button onclick="licAct(\\'grant\\')">ترخيص هدية</button><button class="sec" onclick="licAct(\\'owner\\')">ترخيص مالك دائم</button>'+
    '<button class="'+(v.blocked?"sec":"bad")+'" onclick="licAct(\\''+(v.blocked?"unblock":"block")+'\\')">'+(v.blocked?"إلغاء الحظر":"حظر")+"</button></div>"+
    '<div class="mut" style="margin-top:10px">السجل</div>'+d.events.map(e=>'<div class="line"><span class="mut ltr">'+fmt(e.t)+"</span><span>"+esc(e.kind)+'</span><span class="mut ltr">'+esc(e.detail||"")+"</span></div>").join("");
  window.LPUB=v.pub;$("dlg").showModal()}
async function licAct(a){const pub=window.LPUB,days=+$("ldDays").value;
  if(a==="trial")await post("/api/lic/trial?app="+APP,{pub,days});
  if(a==="grant")await post("/api/lic/grant?app="+APP,{pub,days});
  if(a==="owner"){if(!confirm("ترخيص دائم لهذا الجهاز؟"))return;await post("/api/lic/grant?app="+APP,{pub,source:"owner"})}
  if(a==="block"||a==="unblock"){if(a==="block"&&!confirm("حظر هذا الجهاز؟"))return;await post("/api/lic/block?app="+APP,{pub,blocked:a==="block"})}
  $("dlg").close();loadLic()}
async function licNoteSave(){await post("/api/lic/note?app="+APP,{pub:window.LPUB,note:$("ldNote").value.trim()});$("dlg").close();licDevices()}
async function licRevoke(id){if(!confirm("إلغاء هذا الترخيص؟"))return;await post("/api/lic/revoke?app="+APP,{id});$("dlg").close();loadLic()}
// ---- sales and finance (see pay.js)
let PAY=null;const PCURS=["EUR","USD","GBP","CHF","AED","SAR","QAR"];
const PST={open:"مفتوح",claimed:"بانتظار التأكيد",paid:"مدفوع",refunded:"مُعاد",failed:"فشل",canceled:"مرفوض"};
const PRAIL={card:"بطاقة",crypto:"عملات مشفرة",manual:"تحويل",codes:"أكواد"};
const money=(a,c)=>(a/100).toLocaleString("de-DE",{minimumFractionDigits:2,maximumFractionDigits:2})+" "+c;
const sums=l=>{const m={};for(const x of l||[])m[x.cur]=(m[x.cur]||0)+x.amount;return Object.entries(m).map(([c,a])=>money(a,c)).join(" + ")||"0"};
async function loadPay(){if(!APP||APP===SYS)return;PAY=await api("/api/pay/overview?app="+APP+"&state="+encodeURIComponent($("pState").value));const c=PAY.config,R=PAY.revenue;
  const w=[];if(!PAY.licOn)w.push("نظام التراخيص لهذا التطبيق مطفأ: الشراء ممكن لكن لا شيء يُقفل.");
  if(c.card&&!PAY.ready.stripe)w.push("البطاقات مفعّلة لكن سرّا STRIPE_SECRET_KEY و STRIPE_WEBHOOK_SECRET غير موجودين في الـ Worker: الزر لا يظهر للزبون.");
  if(c.crypto&&!PAY.ready.crypto)w.push("العملات المشفّرة مفعّلة لكن سرّا NOWPAY_API_KEY و NOWPAY_IPN_SECRET غير موجودين.");
  $("payWarn").innerHTML=w.map(x=>'<p class="err">'+esc(x)+"</p>").join("");
  const claimed=PAY.orders.filter(o=>o.state==="claimed").length;
  $("payTiles").innerHTML=[["هذا الشهر",sums(R.month)],["هذه السنة",sums(R.year)],["الإجمالي",sums(R.all)],["اشتراكات تتجدد",PAY.subs.renewing],["أُلغي تجديدها",PAY.subs.ending],["مبالغ مُعادة",sums(R.refunds)],["تحويلات بانتظارك",claimed]]
    .map(([l,v])=>'<div class="tile"><b style="font-size:20px"><bdi dir="ltr">'+esc(v)+"</bdi></b><span>"+l+"</span></div>").join("");
  const u=location.origin+"/buy?app="+APP;$("buyLink").href=u;$("buyLink").textContent=u;
  if(!typing()&&!window.PDIRTY){$("pCard").checked=c.card;$("pTax").checked=c.stripeTax;$("pCrypto").checked=c.crypto;$("pManual").checked=c.manual;$("pManualText").value=c.manualText||"";
    $("pName").value=c.name||"";$("pSeller").value=c.seller||"";$("pDonate").value=c.donate||"";$("pTerms").value=c.terms||"";$("pPrivacy").value=c.privacy||"";$("pImpressum").value=c.impressum||"";$("pSupport").value=c.support||"";
    $("plans").innerHTML=c.plans.map(planRow).join("")}
  $("orders").innerHTML=PAY.orders.map(o=>'<tr><td class="ltr">'+fmt(o.created)+'</td><td class="ltr">'+esc(o.pub||"—")+"</td><td>"+esc(o.plan)+(o.devices>1?" ×"+o.devices:"")+(o.parent?' <span class="pill">تجديد</span>':"")+'</td><td class="ltr">'+money(o.amount,o.cur)+"</td><td>"+esc(PRAIL[o.rail]||o.rail)+(o.sub?" ↻":"")+
    '</td><td><span class="pill '+(o.state==="paid"?"g":o.state==="claimed"?"":o.state==="refunded"||o.state==="failed"?"b":"")+'">'+esc(PST[o.state]||o.state)+'</span></td><td class="ltr">'+esc([o.email,o.note].filter(Boolean).join(" · "))+"</td><td>"+esc(o.country||"")+"</td><td>"+
    (o.state==="claimed"||o.state==="open"&&o.rail==="manual"?'<button onclick="payAct(\\'confirm\\',\\''+o.id+'\\')">تأكيد الدفع</button><button class="sec" onclick="payAct(\\'reject\\',\\''+o.id+'\\')">رفض</button>':"")+
    (o.state==="paid"&&o.rail!=="codes"?'<button class="sec" onclick="payAct(\\'refund\\',\\''+o.id+'\\')">إعادة المبلغ</button>':"")+"</td></tr>").join("")||'<tr><td colspan="9" class="mut">لا يوجد طلبات</td></tr>'}
function planRow(p){const v=k=>esc(k==null?"":k);return '<tr class="pl"><td><input class="p-id" value="'+v(p.id)+'" maxlength="12" style="width:70px" dir="ltr"></td>'+
  ["ar","en","de"].map(l=>'<td><input class="p-'+l+'" value="'+v(p.label&&p.label[l])+'" maxlength="40" style="width:90px"></td>').join("")+
  '<td><input class="p-days" type="number" min="1" max="3650" value="'+v(p.days)+'" style="width:70px"></td><td><input class="p-dev" type="number" min="1" max="20" value="'+v(p.devices||1)+'" style="width:55px"></td>'+
  '<td><input class="p-rec" type="checkbox"'+(p.recurring?" checked":"")+"></td>"+
  PCURS.map(c=>'<td><input class="p-'+c+'" type="number" min="0" step="0.01" value="'+(p.prices&&p.prices[c]?(p.prices[c]/100).toFixed(2):"")+'" style="width:72px"></td>').join("")+
  '<td><button class="bad" onclick="this.closest(\\'tr\\').remove();window.PDIRTY=1">✕</button></td></tr>'}
function planAdd(){$("plans").insertAdjacentHTML("beforeend",planRow({id:"",days:365,devices:1,recurring:false,prices:{}}));window.PDIRTY=1}
async function paySave(){const plans=[...document.querySelectorAll("#plans tr.pl")].map(r=>{const q=c=>r.querySelector(".p-"+c);const prices={};for(const c of PCURS){const x=parseFloat(q(c).value);if(x>0)prices[c]=Math.round(x*100)}
    return {id:q("id").value.trim(),label:{ar:q("ar").value.trim(),en:q("en").value.trim(),de:q("de").value.trim()},days:+q("days").value,devices:+q("dev").value,recurring:q("rec").checked,prices}});
  const r=await post("/api/pay/config?app="+APP,{plans,card:$("pCard").checked,stripeTax:$("pTax").checked,crypto:$("pCrypto").checked,manual:$("pManual").checked,manualText:$("pManualText").value,
    name:$("pName").value.trim(),seller:$("pSeller").value.trim(),donate:$("pDonate").value.trim(),terms:$("pTerms").value.trim(),privacy:$("pPrivacy").value.trim(),impressum:$("pImpressum").value.trim(),support:$("pSupport").value.trim()});
  window.PDIRTY=0;$("pSaved").textContent=r.ok?"✓ تم الحفظ (خطط ناقصة أو بسعر أقل من 0.50 تُحذف)":"✗ لم يُحفظ";setTimeout(()=>$("pSaved").textContent="",5000);loadPay()}
async function payAct(a,id){const t={confirm:"تأكيد وصول هذا الدفع؟ يبدأ الترخيص فوراً.",reject:"رفض هذا الطلب؟",refund:"تسجيل إعادة المبلغ؟ تُخصم أيام هذا الطلب من الترخيص. (دفعات Stripe: أعد المبلغ في Stripe نفسه، وهذا يحدث تلقائياً.)"}[a];
  if(!confirm(t))return;await post("/api/pay/"+a+"?app="+APP,{id});loadPay();loadLic()}
document.addEventListener("input",e=>{if(e.target.closest&&e.target.closest("#payCard"))window.PDIRTY=1});
async function loadAll(){show();await loadApps();await Promise.all(loaders());LEFT=EVERY;tick(true)}
$("auto").checked=AUTO;loadAll();setInterval(()=>tick(false),1000);
</script>` : `
<form class="login" method="post" action="/login">
  <h1 style="font-size:20px;margin:0 0 16px">🛰 مركز التحكم</h1>
  ${wrong ? '<p class="err">' + (o.twofa ? "كلمة المرور أو رمز التحقق غير صحيح" : "كلمة المرور غير صحيحة") + "</p>" : ""}
  ${wait ? '<p class="err">محاولات خاطئة كثيرة. هذا العنوان مقفل لمدة ' + (wait >= 120 ? Math.round(wait / 60) + " ساعة" : wait + " دقيقة") + ".</p>" : ""}
  <label>كلمة المرور</label><input type="password" name="password" required autofocus autocomplete="current-password">
  ${o.twofa ? '<label>رمز التحقق (6 أرقام من تطبيق المصادقة، أو رمز احتياطي)</label><input name="code" required inputmode="numeric" autocomplete="one-time-code" dir="ltr" maxlength="11">' : ""}
  <div style="margin-top:16px"><button type="submit" style="width:100%">دخول</button></div>
</form>`}
</body></html>`;

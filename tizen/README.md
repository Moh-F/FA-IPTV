# FA IPTV لشاشات Samsung (Tizen)

نسخة FA IPTV لتلفزيونات سامسونغ الذكية بنظام **Tizen 3.0 وما بعده** (موديلات 2017 فما فوق).
تلفزيونات سامسونغ لا تشغّل ملفات APK، لذلك هذه النسخة مبنية من جديد كتطبيق Tizen أصلي (ملف ‎`.wgt`‎) بـ HTML/JavaScript،
وتستخدم مشغّل سامسونغ الداخلي **AVPlay** (نفس محرك التلفاز: فك ترميز بالعتاد، HLS و TS و MP4 و 4K/HDR حسب الموديل).

> التطبيق لا يحتوي على أي قنوات أو محتوى. المستخدم يضيف اشتراكه الخاص (Xtream Codes أو M3U).

## الميزات
- **الحسابات:** Xtream Codes (تاريخ الانتهاء وعدد الاتصالات) وقوائم M3U/M3U8 من رابط، وروابط ‎`get.php`‎ تتحول تلقائياً إلى Xtream. عدة حسابات، و User-Agent خاص لكل حساب.
- **البث المباشر:** ثلاثة أعمدة (الفئات، القنوات، معاينة حيّة + الدليل). المعاينة تبدأ بعد توقف المؤشر لحظة، وتتحول لملء الشاشة بدون إعادة تحميل.
- **المشغّل المباشر:** شريط معلومات (البرنامج الآن والتالي)، تقليب بالأسهم و CH+/CH-، الأرقام للانتقال لقناة، قائمة قنوات شفافة فوق البث (يمين/يسار)، القناة السابقة، المفضلة، إعادة اتصال تلقائية.
- **دليل البرامج EPG:** من Xtream أو XMLTV (حتى المضغوط ‎`.gz`‎)، مع تعديل فرق التوقيت.
- **إعادة البث Catch-up:** Xtream timeshift وأنواع M3U المعروفة (default, append, shift, flussonic, xc).
- **أفلام ومسلسلات:** شبكة صور، تفاصيل، مواسم وحلقات، متابعة من حيث توقفت، الحلقة التالية بعدّ تنازلي، تخطي المقدمة (يتعلم من تقديمك)، لغة الصوت والترجمة محفوظة لكل مسلسل، السرعة، مقاس الصورة.
- **المفضلة:** عدة قوائم مفضلة، ترتيب ونقل وإعادة تسمية وإخفاء للقنوات والفئات (ضغطة مطوّلة على OK).
- **ملفات شخصية** (مين بيتفرج؟) مع رمز اختياري، و**ملف أطفال** يرى فقط ما يسمح به الأبوان. **قفل أبوين PIN**، وفئات الكبار تُقفل تلقائياً.
- **دليل البرامج كشبكة** (القنوات × الوقت) مع **تذكير** قبل البرنامج و**فتح القناة تلقائياً** عند بدايته.
- **شاشة توقف** بالساعة والتاريخ الهجري والطقس و**مواقيت الصلاة** (صفحة المسجد على mawaqit.net أو بالحساب)، ومظهر يتبع الشمس.
- **ترجمات من الإنترنت** (OpenSubtitles) مع حجم ومكان وخلفية الترجمة، **فحص القنوات المعطلة** والانتقال لمصدر بديل، **إحصائيات** وصف «لهذا الوقت» في الرئيسية.
- **بحث** يفهم العربية (همزات، تاء مربوطة، تشكيل).
- **فلتر اللغات** لإخفاء فئات اللغات التي لا تريدها.
- **المعايير الثابتة:** شاشة بداية بشريط تقدم حقيقي ونسبة مئوية، رقم الإصدار على وشاح مائل، عربي/إنجليزي/ألماني مع اتجاه RTL كامل، داكن/فاتح و 8 أنماط ألوان، 3 أحجام للخط، سجل أخطاء يحذف كلمات المرور وعناوين IP، إحصاء مجهول اختياري في لوحة المطوّر، رسائل وتحديث إجباري من اللوحة.
- **نفس البيانات:** المفاتيح والمعرّفات مطابقة لنسخة Android (المفضلة، المخفي، الأقفال…).
- **المزامنة مع تطبيق Android عبر GitHub:** الخوادم والملفات الشخصية وقوائم المفضلة والترتيب والأسماء والسجل ونقاط الاستئناف والإعدادات المشتركة، مشفّرة بعبارة المرور (نفس ملف ‎`fa-iptv-sync.bin`‎). استعادة بمفتاح الاستعادة من الهاتف، والرجوع إلى حالة محفوظة سابقة.
- **سماكة الخط وعرضه، ومؤشر التحديث في الخلفية** (الموضع والحجم واللون والشفافية) كما في Android.

## الريموت
| الزر | في القوائم | في المشغّل |
|---|---|---|
| OK | فتح/تشغيل | إظهار الأزرار وشريط المعلومات |
| ضغطة مطوّلة على OK | قائمة القناة / الفئة | — |
| أعلى/أسفل | تنقّل | مباشر: القناة السابقة/التالية |
| يمين/يسار | تنقّل | مباشر: قائمة القنوات الشفافة · أفلام: تقديم/ترجيع (الضغط المستمر أسرع) |
| 0-9 | — | الانتقال لرقم القناة |
| CH+/CH- | — | تقليب القنوات |
| ▶ ⏸ ⏪ ⏩ | — | تشغيل/إيقاف/تقديم |
| الأزرار الملونة | — | أصفر: الصوت · أزرق: الترجمة · في المباشر أيضاً أحمر: المفضلة · أخضر: الدليل |
| Return | خطوة للخلف | إغلاق ثم خروج |

## ما لا يمكن على Tizen (والبديل)
| في Android | على Tizen |
|---|---|
| تسجيل القنوات | غير مسموح لتطبيقات المتجر بالكتابة على USB. البديل: إعادة البث Catch-up. |
| صورة داخل صورة PiP | AVPlay يشغّل فيديو واحداً فقط. |
| مشغّل خارجي / محرك VLC | غير موجود على التلفاز. AVPlay يشغّل نفس الصيغ تقريباً بالعتاد. |
| الإدخال من الجوال (صفحة على الشبكة المنزلية) | تطبيقات Tizen لا تستطيع فتح خادم ويب. لوحة مفاتيح التلفاز تعمل، ويمكن توصيل لوحة مفاتيح USB/بلوتوث. |
| المزامنة في الشبكة المنزلية (اكتشاف الأجهزة) | تطبيقات الويب على Tizen لا تستطيع الإعلان عن نفسها في الشبكة. البديل: المزامنة عبر GitHub تعمل بالكامل مع تطبيق Android (نفس الملف ونفس التشفير). |

## التحديث الصامت (بدون إعادة تثبيت)
تيزن لا يسمح لتطبيق بتثبيت ملف ‎`.wgt`‎ جديد، لذلك الملف المثبّت يحتوي على مُحمِّل صغير (‎`shell/boot.js`‎). كل 12 ساعة يبحث ‎`js/ota.js`‎ عن أحدث إصدار ‎`tizen-v*`‎
على GitHub، وينزّل ملفه ‎`tizen-ota.json`‎ (كل الأكواد والتنسيق) في الخلفية ويحفظه. عند فتح التطبيق في المرة القادمة يشغّل المُحمِّل الكود الجديد بدل القديم،
وإذا بقي التلفاز على شاشة التوقف أكثر من 30 دقيقة ينتقل التطبيق للإصدار الجديد وحده. الإصدار الذي يفشل بالبدء 3 مرات يُترك ويعود الإصدار المثبّت.
- يشمل كل تغييرات ‎`js/`‎ و ‎`css/`‎. تغيير ‎`config.xml`‎ (صلاحيات) أو ‎`index.html`‎ أو المُحمِّل أو الصور يحتاج تثبيتاً جديداً: ارفع ‎`SHELL`‎ في ‎`shell/boot.js`‎ عندها، فلا تأخذ الأجهزة القديمة هذا الإصدار صامتاً.
- يعمل فقط بعد تثبيت إصدار 1.7.0 أو أحدث مرة واحدة بالطريقة العادية.
- الإعدادات ← حول: تشغيل/إيقاف "التحديث الصامت" و "التحقق الآن".

## النشر والتثبيت (آلي مثل نسخة Android)
بعد الإعداد لمرة واحدة، كل دمج في main يرفع رقم الإصدار في ‎`tizen/config.xml`‎ يُختبر ويُوقَّع ويُنشر تلقائياً كإصدار
‎`tizen-vX.Y.Z`‎ على GitHub (مسار **Tizen release**). هذا الإصدار لا يُعلَّم "Latest"، فتحديث Android الداخلي لا يتأثر.
والتثبيت على التلفاز أمر واحد من الكمبيوتر.

ما لا يمكن أتمتته: إنشاء شهادة Samsung (يحتاج تسجيل دخولك بحساب Samsung)، ووضع المطوّر على التلفاز (من الريموت)،
والتثبيت نفسه (التلفاز في شبكتك المنزلية ولا يصل إليه GitHub). النشر في متجر Samsung يمر بمراجعة Samsung في Seller Office.

### 1) مرة واحدة: Tizen Studio
نزّل [web-ide_Tizen_Studio_6.1_windows-64.exe](https://download.tizen.org/sdk/Installer/tizen-studio_6.1/web-ide_Tizen_Studio_6.1_windows-64.exe) (أو أحدث إصدار من [قائمة الملفات](https://download.tizen.org/sdk/Installer/)) وثبّته في ‎`C:\tizen-studio`‎.
ثم من **Package Manager** ← تبويب **Extension SDK** ← ثبّت **TV Extensions** و **Samsung Certificate Extension**.

### 2) مرة واحدة: وضع المطوّر على التلفاز
1. اعرف عنوان الكمبيوتر:
   ```powershell
   (Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.PrefixOrigin -eq 'Dhcp' }).IPAddress
   ```
2. على التلفاز افتح **Apps** واضغط ‎`1 2 3 4 5`‎ ← شغّل **Developer mode** ← اكتب عنوان الكمبيوتر ← أعد تشغيل التلفاز.
3. عنوان التلفاز من: الإعدادات ← عام ← الشبكة ← حالة الشبكة. ثم:
   ```powershell
   & C:\tizen-studio\tools\sdb.exe connect 192.168.1.50      # عنوان التلفاز
   ```

### 3) مرة واحدة: شهادة Samsung
في Tizen Studio: **Tools ← Certificate Manager ← +** ← **Samsung** ← **TV** ← اسم الملف الشخصي **`FA`**.
سجّل الدخول بحساب Samsung عندما يُطلب. في خطوة Distributor اختر **Public**، وتأكد أن DUID التلفاز ظاهر (يُضاف تلقائياً لأن التلفاز متصل).
الملفات تُحفظ في ‎`%USERPROFILE%\SamsungCertificate\FA`‎. احتفظ بنسخة منها في مكان آمن.

### 4) مرة واحدة: الشهادة في GitHub (لا يراها أحد غيرك)
```powershell
$c = "$env:USERPROFILE\SamsungCertificate\FA"
gh secret set TIZEN_AUTHOR_P12_B64      --repo Moh-F/FA-IPTV --body ([Convert]::ToBase64String([IO.File]::ReadAllBytes("$c\author.p12")))
gh secret set TIZEN_DISTRIBUTOR_P12_B64 --repo Moh-F/FA-IPTV --body ([Convert]::ToBase64String([IO.File]::ReadAllBytes("$c\distributor.p12")))
gh secret set TIZEN_AUTHOR_PASSWORD      --repo Moh-F/FA-IPTV     # يطلب كلمة مرور شهادة المؤلف
gh secret set TIZEN_DISTRIBUTOR_PASSWORD --repo Moh-F/FA-IPTV     # يطلب كلمة مرور شهادة الموزّع
gh workflow run tizen-release.yml --repo Moh-F/FA-IPTV            # بعد الدمج: ينشر النسخة المجرَّبة إن فشل النشر التلقائي
```

### كل مرة: التثبيت أو التحديث على التلفاز
```powershell
cd <مجلد المستودع>
powershell -ExecutionPolicy Bypass -File tizen\tools\install-tv.ps1 -TvIp 192.168.1.50
```
السكربت يرسل إذن التثبيت (‎`device-profile.xml`‎ من شهادتك) إلى التلفاز، ثم ينزّل أحدث إصدار ‎`tizen-v*`‎ ويثبّته فوق القديم (البيانات تبقى) ويشغّله. بدون إذن التثبيت يرفض تلفاز 2017 كل تطبيق بالخطأ 118.
تلفاز آخر: أضف DUID الخاص به إلى شهادة الموزّع في Certificate Manager، ثم أعد الخطوة 4 للملف ‎`distributor.p12`‎ فقط.

## للمطوّر
```powershell
node tizen\tools\build.js          # فحوص (ES5 لـ Tizen 3.0، النصوص، الإصدار) + dist\FA-IPTV-tizen-v<version>.wgt
node tizen\test\run.js             # اختبارات الوحدات (نفس حالات اختبارات Android)
node tizen\test\mock-server.js C:\path\video.mp4    # لوحة Xtream وهمية: http://localhost:8099  demo / demo
node tizen\test\e2e.js             # جولة بالريموت في Chromium مع لقطات شاشة في dist\screens
node tizen\tools\sign.js           # توقيع بشهادات Samsung (متغيرات TIZEN_* في رأس الملف) = ما يفعله CI عند النشر
```
- الإصدار في ‎`config.xml`‎ فقط؛ ‎`build.js`‎ يكتب ‎`js/version.js`‎.
- النصوص تأتي من ‎`app/src/main/res/values*/strings.xml`‎ (نفس نصوص Android) و ‎`tools/strings-extra.json`‎ للنصوص الخاصة بالتلفاز.
- الكود ES5 فقط (Tizen 3.0 = Chromium 47): لا ‎`let/const`‎ ولا دوال سهمية ولا CSS variables ولا grid. ‎`build.js`‎ يرفض غير ذلك.
- أيقونة التطبيق: ‎`node tizen\tools\icon.js`‎ يرسمها من نفس الشعار، عريضة 490×276 (تلفاز 2017 يمطّ الأيقونة الواحدة إلى 245×138 في شريط التطبيقات و250×250 في قائمة التطبيقات؛ 512×423 لصفحة المتجر فقط).

---

## English summary
FA IPTV for Samsung Smart TVs (Tizen 3.0+, 2017 models and later). Samsung TVs cannot run APKs, so this is a native Tizen web app
(`.wgt`) that plays through Samsung's AVPlay engine. It has the same data model as the Android app (accounts, favourites lists,
hidden/renamed/locked items, profiles, kids mode), live TV with preview, EPG (Xtream + XMLTV), catch-up, movies and series with
resume, search, ar/en/de with RTL, themes, and the dashboard telemetry. Not possible on Tizen: recording, PiP, external player / VLC,
the LAN phone-input page. Silent update: the package contains a small loader (`shell/boot.js`); `js/ota.js` downloads the newest
`tizen-ota.json` (all scripts + CSS) from the `tizen-v*` release every 12 hours and the loader runs it from the next start (falls back to the packaged code after 3 failed starts). Install: Tizen Studio + TV Extensions + a Samsung certificate, TV in
Developer mode. After the one-time setup every merge that raises the version is signed and released as `tizen-vX.Y.Z` by CI, and `tizen/tools/install-tv.ps1 -TvIp <ip>` installs it on the TV.

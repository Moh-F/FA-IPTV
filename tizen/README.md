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
- **بحث** يفهم العربية (همزات، تاء مربوطة، تشكيل).
- **فلتر اللغات** لإخفاء فئات اللغات التي لا تريدها.
- **المعايير الثابتة:** شاشة بداية بشريط تقدم حقيقي ونسبة مئوية، رقم الإصدار على وشاح مائل، عربي/إنجليزي/ألماني مع اتجاه RTL كامل، داكن/فاتح و 8 أنماط ألوان، 3 أحجام للخط، سجل أخطاء يحذف كلمات المرور وعناوين IP، إحصاء مجهول اختياري في لوحة المطوّر، رسائل وتحديث إجباري من اللوحة.
- **نفس البيانات:** المفاتيح والمعرّفات مطابقة لنسخة Android (المفضلة، المخفي، الأقفال…)، لتكون المزامنة بينهما ممكنة لاحقاً.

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
| تحديث ذاتي داخل التطبيق | Tizen لا يسمح بتثبيت ‎`.wgt`‎ من داخل تطبيق. التحديث يكون بتثبيت الملف الجديد (الأوامر بالأسفل)، أو من متجر Samsung لاحقاً. التطبيق يعرض رسالة عندما تطلب لوحة المطوّر إصداراً أحدث. |
| الإدخال من الجوال (صفحة على الشبكة المنزلية) | تطبيقات Tizen لا تستطيع فتح خادم ويب. لوحة مفاتيح التلفاز تعمل، ويمكن توصيل لوحة مفاتيح USB/بلوتوث. |
| المزامنة GitHub / الشبكة، الترجمات من OpenSubtitles، فحص القنوات المعطلة، شاشة التوقف بمواقيت الصلاة | ممكنة تقنياً، مؤجلة للمرحلة الثانية. |

## التثبيت على التلفاز (Windows PowerShell)
تحتاج مرة واحدة: Tizen Studio وشهادة Samsung مجانية. لا تحتاج متجر Samsung.

### 1) تثبيت Tizen Studio
نزّل **Tizen Studio with CLI** من ‎https://developer.tizen.org/development/tizen-studio/download‎ وثبّته في ‎`C:\tizen-studio`‎.
ثم افتح **Package Manager** ← تبويب **Extension SDK** ← ثبّت **TV Extensions** و **Samsung Certificate Extension**.

```powershell
$env:Path += ";C:\tizen-studio\tools;C:\tizen-studio\tools\ide\bin"
tizen version
```

### 2) وضع المطوّر على التلفاز
1. على التلفاز افتح **Apps** واضغط على الريموت ‎`1 2 3 4 5`‎.
2. شغّل **Developer mode** واكتب عنوان IP لجهاز الكمبيوتر. لمعرفته:
   ```powershell
   (Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.PrefixOrigin -eq 'Dhcp' }).IPAddress
   ```
3. أطفئ التلفاز وشغّله من جديد. اعرف عنوان التلفاز من: الإعدادات ← عام ← الشبكة ← حالة الشبكة.

```powershell
$TV = "192.168.1.50"          # ضع عنوان التلفاز هنا
sdb connect $TV
sdb devices                    # يجب أن يظهر التلفاز، مثلاً 192.168.1.50:26101  device  UE55...
```

### 3) شهادة Samsung (مرة واحدة)
في Tizen Studio: **Tools ← Certificate Manager ← +** ← **Samsung** ← **TV** ← اسم الملف الشخصي **`FA`**.
سجّل الدخول بحساب Samsung عندما يُطلب (في المتصفح، لا تكتب كلمة المرور في أي مكان آخر).
في خطوة Distributor اختر الصلاحية **Public**، وتأكد أن رقم التلفاز (DUID) ظاهر في القائمة (يُضاف تلقائياً لأن التلفاز متصل).
احتفظ بنسخة من المجلد ‎`C:\Users\<اسمك>\SamsungCertificate`‎ في مكان آمن؛ نفس الشهادة لازمة لكل تحديث.

### 4) تنزيل التطبيق وتوقيعه وتثبيته
الملف غير الموقّع يُبنى تلقائياً في GitHub Actions (مسار **Tizen** ← Artifacts ← ‎`FA-IPTV-tizen`‎)، أو محلياً بـ ‎`node tizen\tools\build.js`‎.

```powershell
cd $HOME\Downloads
Expand-Archive .\FA-IPTV-tizen.zip -DestinationPath .\fa-tizen -Force      # ملف الـ Artifact من GitHub
Copy-Item .\fa-tizen\FA-IPTV-tizen-v1.0.0.wgt .\fa-tizen\app.zip
Expand-Archive .\fa-tizen\app.zip -DestinationPath .\fa-tizen\app -Force

tizen package -t wgt -s FA -- .\fa-tizen\app                                # يوقّع بالشهادة FA
$DEV = (sdb devices | Select-String "device" | Select-Object -Last 1).ToString().Split()[0]
tizen install -n "FA IPTV.wgt" -s $DEV -- .\fa-tizen\app
tizen run -p FAIPTVtv01.FAIPTV -s $DEV
```

التطبيق يظهر بعدها في قائمة Apps على التلفاز. للتحديث: نفس خطوة 4 مع الملف الجديد (البيانات تبقى لأن الشهادة نفسها).

## للمطوّر
```powershell
node tizen\tools\build.js          # فحوص (ES5 لـ Tizen 3.0، النصوص، الإصدار) + dist\FA-IPTV-tizen-v<version>.wgt
node tizen\test\run.js             # اختبارات الوحدات (نفس حالات اختبارات Android)
node tizen\test\mock-server.js C:\path\video.mp4    # لوحة Xtream وهمية: http://localhost:8099  demo / demo
node tizen\test\e2e.js             # جولة بالريموت في Chromium مع لقطات شاشة في dist\screens
```
- الإصدار في ‎`config.xml`‎ فقط؛ ‎`build.js`‎ يكتب ‎`js/version.js`‎.
- النصوص تأتي من ‎`app/src/main/res/values*/strings.xml`‎ (نفس نصوص Android) و ‎`tools/strings-extra.json`‎ للنصوص الخاصة بالتلفاز.
- الكود ES5 فقط (Tizen 3.0 = Chromium 47): لا ‎`let/const`‎ ولا دوال سهمية ولا CSS variables ولا grid. ‎`build.js`‎ يرفض غير ذلك.
- أيقونة التطبيق: ‎`node tizen\tools\icon.js`‎ يرسمها من نفس الشعار مع رقم الإصدار.

---

## English summary
FA IPTV for Samsung Smart TVs (Tizen 3.0+, 2017 models and later). Samsung TVs cannot run APKs, so this is a native Tizen web app
(`.wgt`) that plays through Samsung's AVPlay engine. It has the same data model as the Android app (accounts, favourites lists,
hidden/renamed/locked items, profiles, kids mode), live TV with preview, EPG (Xtream + XMLTV), catch-up, movies and series with
resume, search, ar/en/de with RTL, themes, and the dashboard telemetry. Not possible on Tizen: recording, PiP, external player / VLC,
self-update from inside the app, the LAN phone-input page. Install: Tizen Studio + TV Extensions + a Samsung certificate, TV in
Developer mode, then `tizen package` / `tizen install` as shown above.

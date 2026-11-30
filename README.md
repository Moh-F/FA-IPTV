# FA IPTV

مشغّل IPTV احترافي للجوال والتابلت و Android TV و Google TV و Fire TV.
Kotlin + Jetpack Compose + Media3 ExoPlayer. يعمل باللمس وبالريموت.

> التطبيق لا يحتوي على أي قنوات أو محتوى. المستخدم يضيف اشتراكه الخاص (Xtream Codes أو M3U).

> **تلفزيونات Samsung (Tizen):** نسخة خاصة في المجلد [`tizen/`](tizen/README.md) مع خطوات التثبيت على التلفاز.

## الميزات
- **تسجيل الدخول:** Xtream Codes (مع تاريخ الانتهاء وعدد الاتصالات) وقوائم M3U/M3U8 من رابط أو ملف. روابط `get.php` تتحول تلقائياً إلى حساب Xtream.
- **البث المباشر:** فئات، مفضلة، آخر القنوات، تقليب القنوات بالأسهم أو CH+/CH-، دليل البرامج EPG (من Xtream أو XMLTV).
- **إعادة البث Catch-up:** Xtream timeshift وأنواع M3U المعروفة (default, append, shift, flussonic, xc).
- **أفلام ومسلسلات:** صور، تفاصيل، مواسم وحلقات، متابعة من حيث توقفت، الحلقة التالية تلقائياً.
- **المشغّل:** اختيار الصوت والترجمة والجودة، مقاس الصورة، السرعة، صورة داخل صورة PiP، فتح بمشغّل خارجي (VLC، MX…)، إعادة اتصال تلقائية.
- **التسجيل:** تسجيل القناة الآن أو جدولة برنامج من الدليل (ملفات .ts).
- **عدة حسابات + قفل أبوين PIN:** قفل أي فئة بضغطة مطوّلة، وفئات الكبار تُقفل تلقائياً.
- **بحث** في القنوات والأفلام والمسلسلات يفهم العربية (همزات، تاء مربوطة…).
- **الإدخال من الجوال:** صفحة على الشبكة المنزلية لإضافة الحساب من الجوال بدل الكتابة بالريموت، مع سجل الأخطاء المباشر.
- **المعايير الثابتة:** شاشة بداية بأيقونة وشريط تقدم ونسبة مئوية، رقم الإصدار على وشاح مائل في الأيقونة، تحديث داخلي عند الفتح، توقيع ثابت (التحديث فوق القديم بدون فقد بيانات)، عربي/إنجليزي/ألماني، فاتح/داكن.

## الجديد في 1.1
- **ملفات شخصية** (مين بيتفرج؟) مع رمز اختياري لكل ملف، و**ملف أطفال** يرى فقط الفئات والقنوات التي يختارها الأبوان (الإعدادات ← الملفات الشخصية ← تعديل ← المحتوى المسموح).
- **عدة قوائم مفضلة**: ضغطة مطوّلة على قناة ← إضافة إلى قائمة / نقل / تغيير الاسم / إخفاء. ضغطة مطوّلة على فئة ← نقل / تغيير الاسم / إخفاء / قفل.
- **المزامنة**: الإعدادات ← المزامنة ← نفس عبارة المرور على كل جهاز. الشبكة المنزلية تعمل تلقائياً. لـ GitHub أنشئ مستودعاً **خاصاً** (مثلاً `FA-IPTV-sync`) ورمز fine-grained بصلاحية Contents: Read and write لهذا المستودع فقط.
- **محرك VLC** للقنوات التي لا تعمل جيداً، وإزالة التشابك (Deinterlace).

## التحكم بالريموت
| الزر | في القوائم | في المشغّل |
|---|---|---|
| OK | فتح/تشغيل | إظهار الأزرار وشريط المعلومات |
| ضغطة مطوّلة أو Menu | قائمة القناة / الفئة | إظهار الأزرار |
| أعلى/أسفل | تنقّل | القناة السابقة/التالية (حتى مع ظهور الأزرار) |
| يمين/يسار | تنقّل | مباشر: قائمة القنوات الشفافة فوق البث · أفلام: ±10 ثوانٍ |
| الأرقام 0-9 | — | الانتقال مباشرة لرقم القناة |
| CH+/CH- | — | تقليب القنوات |
| رجوع | خطوة للخلف | إغلاق القائمة/الأزرار ثم خروج |

## خطوات النشر (مرة واحدة)

### 1) مفتاح التوقيع (على جهازك فقط)
```powershell
cd $HOME\Downloads
git clone https://github.com/Moh-F/FA-IPTV.git
cd FA-IPTV
powershell -ExecutionPolicy Bypass -File scripts\create_keystore.ps1 -App fa-iptv
```
النتيجة: مجلد `C:\Users\<اسمك>\app-keystores\fa-iptv` فيه `fa-iptv.p12` و`fa-iptv.p12.enc` (نسخة احتياطية مشفّرة، احفظها في مكانين) و`fa-iptv.p12.b64`.

### 2) الأسرار الأربعة في GitHub
```powershell
$d = "$HOME\app-keystores\fa-iptv"
Get-Content "$d\fa-iptv.p12.b64" -Raw | gh secret set KEYSTORE_B64 -R Moh-F/FA-IPTV
gh secret set KEYSTORE_PASSWORD -R Moh-F/FA-IPTV
gh secret set KEY_PASSWORD -R Moh-F/FA-IPTV
gh secret set KEY_ALIAS -R Moh-F/FA-IPTV -b "fa-iptv-release"
gh secret list -R Moh-F/FA-IPTV
```
`KEYSTORE_PASSWORD` و`KEY_PASSWORD` نفس كلمة المرور التي اخترتها في الخطوة 1. النتيجة: `gh secret list` يعرض الأسرار الأربعة.
(بدون gh: GitHub ← المستودع ← Settings ← Secrets and variables ← Actions ← New repository secret.)

### 3) إصدار جديد — تلقائي بالكامل
كل دمج في `main` يرفع `VERSION_NAME` في `gradle.properties` (مع ملاحظات `release_notes/*.md`) يُبنى ويُوقَّع
ويُنشر تلقائياً كإصدار `vX.Y.Z` خلال 6–8 دقائق، ثم يعرض التطبيق التحديث وحده. دمج بدون رقم جديد لا يصدر شيئاً.

شرط لمرة واحدة: قاعدة **Protect release tags** تسمح لـ GitHub Actions بإنشاء الوسوم:
Settings ← Rules ← Rulesets ← Protect release tags ← Bypass list ← **Add bypass** ← **GitHub Actions** (Always) ← Save changes.

الطرق اليدوية تبقى تعمل: وسم من الكمبيوتر (`git tag v1.2.0` ثم `git push origin v1.2.0`)، أو إصدار من صفحة
Releases ← Draft a new release، أو Actions ← Release ← Run workflow لإعادة بناء وسم موجود.

### لوحة التحكم المشتركة لكل التطبيقات (Cloudflare)
المجلد `dashboard/`: سيرفر صغير (Cloudflare Worker + قاعدة D1) يعدّ المستخدمين بشكل مجهول ويعرض لوحة تحكم
(نشطون يومياً/أسبوعياً/شهرياً، النسخ، الأجهزة، الدول، اللغات) ويسمح برسالة للمستخدمين وتحديث إجباري ومفاتيح ميزات وحظر جهاز.
ينشره سير العمل `Dashboard` تلقائياً عند كل تغيير في `dashboard/`. يحتاج 3 أسرار في المستودع:
`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `DASHBOARD_PASSWORD`. عنوان اللوحة يظهر في ملخص التشغيل،
ويوضع في `gradle.properties` كـ `DASH_URL`. التطبيقات الأخرى ترسل نفس الطلب `POST /v1/ping` مع اسمها في `app`.
تفاصيل الأخطاء: `POST /v1/report` مع نفس الحقول + `reports: [{t, l, tag, m, st, ctx}]` (نص منقّح على الجهاز)، وتظهر في
بطاقة «أخطاء التطبيقات» مجمّعة حسب الخطأ، مع زر «نسخ للتحليل». الصفحة تتحدّث كل 5 دقائق (البيانات فقط) أو بزر ⟳.

### 4) التثبيت على Fire TV
```powershell
adb connect <IP-الجهاز>:5555
Invoke-WebRequest https://github.com/Moh-F/FA-IPTV/releases/latest/download/FA-IPTV-v1.1.0-armeabi-v7a.apk -OutFile FA-IPTV.apk
adb install -r FA-IPTV.apk
```
النتيجة: `Success`. التحديثات اللاحقة تأتي من داخل التطبيق.
ملفات الإصدار: `armeabi-v7a` لأجهزة Fire TV ومعظم الشاشات، و`arm64-v8a` للجوالات وGoogle TV الحديثة، و`universal` يعمل على الكل (أكبر حجماً).

## البناء
CI يبني ويختبر كل push على `main` (ملف APK للتجربة في Actions ← Artifacts ← reports).
الإصدارات الموقّعة تُبنى فقط من tag يبدأ بـ `v`.

## الخصوصية
انظر [PRIVACY.md](PRIVACY.md).

# CLAUDE.md — FA IPTV

> ذاكرة المشروع لـ Claude. اقرأها كاملة قبل أي عمل، وحدّثها في نهاية كل مهمة (انظر «قاعدة التحديث» بالأسفل).
> آخر تحديث: 2026-12-11 · Android `v1.12.2` · Samsung TV `tizen-v1.8.3` · Dashboard (Cloudflare Worker) منشور
> 🗺️ **المرجع الشامل لكل التطبيقات:** `Moh-F/App-Template/docs/PROJECTS_OVERVIEW.md` (المصدر الوحيد). عند أي تغيير في هذا التطبيق (إصدار، ميزة، قرار، مشكلة مفتوحة) حدّث سطره هناك أيضاً بـ PR صغير على App-Template.

## قواعد العمل الثابتة (متفق عليها مع Moh)
- الرد دائماً بالعربية. الكود و commits و PRs بالإنجليزية، ونصوص الواجهة ar (أساسية، RTL) + en + de.
- يتبع مهارة `app-standards` (نسخة منها في `Moh-F/App-Template/.claude/skills/app-standards/`)، خصوصاً `references/07-working-agreement.md`.
- لا تطلب ولا تعرض أي مفتاح أو كلمة مرور. الخطوات التي لا يستطيعها Claude → أوامر PowerShell جاهزة مع شكل النجاح.
- لا يوجد Android SDK في بيئة Claude: CI هو المترجم. Tizen يُختبر محلياً بـ node + Chromium.
- قل بوضوح ما تم اختباره وما لم يُختبر. كل تغيير عبر PR، والإصدار برفع الرقم داخل الـ PR.
- أي ميزة جديدة تُنفَّذ في Android **و** Tizen معاً ما أمكن، بنفس المفاتيح والمعرّفات (البيانات متطابقة بين النسختين).

## ما هو التطبيق
مشغّل IPTV احترافي (Xtream Codes / M3U) للجوال والتابلت و Android TV و Google TV و Fire TV، ونسخة أصلية لتلفزيونات Samsung (Tizen 3.0+).
لا يحتوي أي محتوى؛ المستخدم يضيف اشتراكه. يعمل باللمس وبالريموت.

## التقنية والبنية
- **Android:** Kotlin + Jetpack Compose + Media3 ExoPlayer + libVLC (بديل تلقائي لكل قناة). `com.mohdev.faiptv` · `minSdk 24` · `targetSdk 35` · APKs لكل ABI (`armeabi-v7a` لـ Fire TV، `arm64-v8a`، `universal`).
  `app/src/main/java/com/mohdev/faiptv/{core,data,player,record,ui}` + `buildSrc/`. الإصدار في `gradle.properties` (`VERSION_NAME`).
- **Samsung TV:** `tizen/` HTML/JS (ES5، Chromium 47) + مشغّل AVPlay. `tizen/js/*`، loader في `tizen/shell/boot.js`، أدوات `tizen/tools/{build,sign,stage,install-tv.ps1}`، اختبارات `node tizen/test/run.js` (~770 اختبار) و `tizen/test/e2e.js`. الإصدار في `tizen/config.xml`.
- **Dashboard مشترك لكل التطبيقات:** `dashboard/` — Cloudflare Worker + D1 (`apps-dashboard`)، العنوان في `DASH_URL` بـ `gradle.properties`.
  `POST /v1/ping` (إحصاء مجهول + feature flags + رسالة/تحديث إجباري/حظر)، `POST /v1/report` (تقارير أخطاء منقّحة)، `sync.js` (خزنة المزامنة المشفّرة + relay لإعداد الجوال بـ QR)، `weather.js` (`GET /v1/weather` وكيل OpenWeatherMap لـ Mawaqit-byty، اختبارات `npm test` في `dashboard/test/`)، cron كل ساعة (GitHub releases/CI + تنبيهات ntfy).
- **Workflows:** `ci.yml` (tests + lint + debug/release R8)، `release.yml`، `tizen.yml`، `tizen-release.yml`، `dashboard.yml` (نشر الـ Worker عند تغيير `dashboard/`). Dependabot: PR واحد مجمّع شهرياً، minor/patch فقط.

## البناء والإصدار (تلقائي بالكامل)
- Android: كل دمج في `main` يرفع `VERSION_NAME` (+ `CHANGELOG.md` + `release_notes/{ar,en,de}.md`) → يُبنى ويوقّع ويُنشر `vX.Y.Z` خلال 6–8 د، والتطبيق يحدّث نفسه. دمج بدون رقم جديد لا يصدر شيئاً.
- Tizen: دمج يرفع `version` في `tizen/config.xml` (+ `tizen/CHANGELOG.md`) → `tizen-vX.Y.Z` (+ `tizen-ota.json` للتحديث الصامت). لا يُعلَّم latest.
- الأسرار موجودة: Android (`KEYSTORE_B64`, `KEYSTORE_PASSWORD`, `KEY_PASSWORD`, `KEY_ALIAS`)، Tizen (شهادات Samsung)، Dashboard (`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `DASHBOARD_PASSWORD`، اختياري `NTFY_TOPIC`, `DASH_GITHUB_TOKEN`, `OWM_API_KEY`).
- قاعدة Ruleset «Protect release tags» فيها bypass لـ GitHub Actions حتى يُنشئ الوسوم.

## ما تم إنجازه (مختصر زمني)
- **11-27 → 11-28 (1.0–1.4):** مشغّل Xtream/M3U، EPG، Catch-up، أفلام/مسلسلات، تسجيل، PIN، بحث عربي ذكي، ملفات شخصية + ملف أطفال، قوائم مفضلة متعددة، مزامنة مشفّرة (LAN + GitHub خاص)، محرك VLC، DNS ذكي، EPG شبكي، تذكيرات، AFR، إدخال QR للنصوص، إزالة صلاحيات أزعجت Play Protect.
- **11-28 → 11-29 (1.5–1.8):** لوحات ألوان + ثيم الشمس، إحصاءات، صفحة مباشر بثلاثة أعمدة ومعاينة، ذاكرة المؤشر، مشغّل VOD بنمط YouTube، حافظ شاشة بمواقيت الصلاة، ترجمات OpenSubtitles، تخطي المقدمة، فحص القنوات المعطلة، نسخ احتياطية بتاريخ؛ إصدار تلقائي بعد الدمج.
- **11-30 (1.9.x):** لوحة التحكم المشتركة لكل التطبيقات + إحصاء مجهول + تقارير أخطاء ومركز تحكم (#30–#34)؛ إصلاح وضوح الوضع الداكن. **نسخة Samsung Tizen 1.0** (#35).
- **12-01:** Tizen 1.0.1–1.3.0 (إصلاح الشاشة السوداء على Tizen 3.0، دليل شبكي، تذكيرات، ترجمات، مزامنة مع Android عبر GitHub)؛
  1.9.3–1.9.4 (وضوح الداكن، سرعة البدء والتقليب)؛ **1.10.0 / Tizen 1.4.0** حساب على كل الأجهزة (sync code + تشفير E2E عبر الـ Worker + إعداد من الجوال بـ QR)؛
  **1.11.0 / Tizen 1.7.0** تحديث صامت بالخلفية؛ Tizen 1.6.0 سرعة وتنقّل مثل Android؛ **1.11.1 / Tizen 1.7.1** اختيار ما يُزامَن لكل إعداد (☁ أزرق/رمادي مشطوب).
- **12-04:** Dependabot للـ actions (#43).
- **12-08 (1.12.0 / Tizen 1.8.0):** فحص الاتصال واختبار السرعة: `core/NetCheck.kt` + `ui/NetScreen.kt` و `tizen/js/netcheck.js` (قواعد مشتركة `NetMath` ↔ `NetCheck.M` باختبارات متطابقة). Ping (HTTP) للإنترنت ولكل سيرفر + حالة تسجيل Xtream والاتصالات المستخدمة، سرعة الإنترنت (Cloudflare، بديل OVH) وسرعة السيرفر (فيلم، وإلا قناة مباشرة)، شريط تنبيه فوري أعلى الشاشة، والسبب المحتمل عند فشل التشغيل.
- **12-08:** Tizen 1.7.2: أيقونة الـ launcher مربعة 512×512 (كانت 512×423 فتظهر ممطوطة)، الشعار بهامش آمن وبدون شريط الإصدار القديم (v1.0.0). تظهر بعد تثبيت 1.7.2 مرة بـ `install-tv.ps1`.
- **12-08:** Tizen 1.8.2: أيقونة عريضة 490×276؛ المربعة (1.7.2) بقيت ممطوطة بالعرض في شريط التطبيقات على UE50MU6170، وتجربة أيقونتين في `config.xml` لم تنجح (يأخذ الأولى فقط).
- **12-05:** Dashboard: `GET /v1/weather` (وكيل OpenWeatherMap لـ Mawaqit-byty، المفتاح سرّ في الـ Worker) + اختبارات الـ Worker تعمل في كل PR (بدون نشر).
- **12-08:** **1.12.1 / Tizen 1.8.1**: إصلاح علوق الريموت في إعدادات Tizen على صف فيه غيمة (`row._key` كان يحمل اسم الإعداد و`FA.F.Group` يستدعيه كدالة مفاتيح → TypeError؛ صار `_skey`)، والإعدادات التي لا تُزامن أبداً تظهر بجهاز عليه قفل (`deviceLock` / `PhonelinkLock`) بدل الغيمة المشطوبة.
- **12-11:** **1.12.2 / Tizen 1.8.3**: حفظ مكان المشاهدة بين الحلقات. «السابقة» على Tizen كانت تبدأ من 0 (`r.startAtMs = 0`) و«التالية» على Android كذلك (`copy(startAtMs = 0)`)؛ صار الاتجاهان يكملان من المكان المحفوظ (المنتهية >95% من البداية). حارس استكمال (`resumeArm`/`resumeCheck` في `screens-player.js`، `ResumeGuard` في `PlayerScreen.kt`): لا حفظ حتى يصل المشغّل للنقطة المحفوظة (يعيد seek حتى 3 مرات)، ولا حفظ لطلب لم يُحمَّل بعد في المحرك، ولا حفظ تحت 5 ث. الحفظ كل 10 ث + الإيقاف المؤقت + تبديل الحلقة + الرجوع + الخلفية. اختبار e2e جديد للحلقات و`ResumeGuardTest`.

## قرارات متفق عليها
- الواجهة العربية دائماً بأرقام غربية (0-9).
- الوضع الداكن: النص أثقل بدرجة (لا أقل من regular)، تباين WCAG AAA (≥ 7:1) لكل لوحة ألوان، وكل لون نص من الثيم (لا `LocalContentColor` الافتراضي).
- لا `Material Surface/Scaffold`؛ الشاشات على `Box` بخلفيات خاصة. ثيم النافذة داكن مع `forceDarkAllowed=false`.
- التحديث الافتراضي **صامت** (Android 12+ بدون سؤال؛ ≤11 و Fire OS يُنزَّل مسبقاً). لا تثبيت أثناء التشغيل أو التسجيل.
- المزامنة: sync code (80 bit)، AES-256-GCM + PBKDF2 60k، الخادم لا يرى نصاً واضحاً، دمج عنصراً بعنصر LWW، 60 يوماً من الحالات اليومية. إعدادات الجهاز (اللغة، التخطيط، المخرج، المشغّل الخارجي) لا تُزامن أبداً.
- أخطاء التطبيق تُنقّح على الجهاز (بدون كلمات مرور/بريد/IP) وتُرسل فقط إذا كانت الإحصاءات المجهولة مفعّلة.
- Tizen: لا `scale()` عند التركيز (Chromium 47 يكسر الزوايا)، Back في أي صفحة → الرئيسية، Back في الرئيسية → سؤال خروج. ترتيب الشريط الجانبي: Home, Search, Live, Movies, Series, Servers, Settings.
- علامات المزامنة بجانب الإعدادات: غيمة زرقاء = متزامن، غيمة رمادية مشطوبة = أوقفه المستخدم لهذا الجهاز (قابل للضغط)، جهاز عليه قفل = لا يُزامن أبداً (غير قابل للضغط).
- Tizen: لا تضع أي قيمة غير دالة في `el._key` أو `el._ok` أو `el._long` لعنصر داخل `FA.F.Group` (تُستدعى كمعالِجات).
- Tizen: أيقونة `config.xml` عريضة 490×276 (16:9) RGB بدون شريط إصدار (اختيار Moh). تلفاز 2017 يأخذ أول `<icon>` فقط ويمطّه إلى 245×138 (شريط التطبيقات، `FirstScreen`) و250×250 (قائمة التطبيقات، `Panel`) في `/opt/share/webappservice/apps_icon/` (تُرى بـ `sdb shell 0 vd_applist`)، فالشريط سليم والقائمة أضيق قليلاً. 512×423 لصفحة المتجر فقط.
- Dependabot: مجمّع شهرياً، بدون قفزات major (AGP/Kotlin).
- مكان المشاهدة أولوية: السابقة/التالية تكملان من المكان المحفوظ دائماً، ونقطة الاستكمال لا تُكتب فوقها قبل أن يصل المشغّل إليها.
- فحص الاتصال: التنبيه الفوري أعلى الشاشة فقط لانقطاع الشبكة/الإنترنت أو سيرفر لا يستجيب/يرفض الدخول (البطء يظهر في شاشة الفحص وسبب الخطأ فقط)، ومشاكل السيرفر لا تُعرض فوق الفيديو. فحص قصير للإنترنت والسيرفر النشط عند البدء وكل 5 د (لا أثناء التشغيل). اختبار سرعة السيرفر يستهلك اتصالاً من الاشتراك (Tizen يرفضه أثناء التشغيل).
- مفاتيح APIs الخارجية للصفحات الثابتة لا توضع في كود العميل أبداً: تمر عبر الـ Worker وتُحفظ كسرّ (مثال `OWM_API_KEY`)، مع cache وقائمة origins مسموحة (`WEATHER_ORIGINS`، الافتراضي `https://moh-f.github.io`).

## مفتوح / معروف
- حفظ مكان المشاهدة (1.12.2 / Tizen 1.8.3): Tizen جُرِّب في Chromium (e2e) فقط، Android بُني على CI فقط؛ إعادة الـ seek على AVPlay الحقيقي لم تُجرَّب.
- فحص الاتصال (1.12.0 / Tizen 1.8.0): Android بُني على CI فقط ولم يُجرَّب على جهاز؛ Tizen جُرِّب في Chromium (e2e) فقط. `webapis.network` (نوع الشبكة، IP) لم يُجرَّب على التلفاز. Ping هو زمن طلب HTTP (لا ICMP على Android/Tizen). اختبار السرعة على Tizen يتوقف عند 30 MB (ذاكرة التلفاز).
- `OWM_API_KEY` يضعه Moh بنفسه (سرّ في المستودع أو `wrangler secret put`)؛ بدونه `/v1/weather` يرد 503.
- مستودع `Moh-F/FA-IPTV-sync` (خاص) ما زال يُستخدم كناقل مزامنة اختياري (Advanced).
- ما لا يمكن على Tizen: التسجيل، PiP، VLC/مشغّل خارجي، خادم ويب LAN، اكتشاف الأجهزة بالشبكة.

## العلاقة بالتطبيقات الأخرى
- الـ Dashboard هنا يخدم كل التطبيقات (Mawaqit-Home, Mawaqit-Alathan, Device-Agent, App-Template client).
- `Moh-F/FA-IPTV-sync`: ملف `fa-iptv-sync.bin` المشفّر (مزامنة GitHub). الأجهزة: Samsung UE50MU6170، Fire TV (AFTMM)، Google TV Stick، Galaxy S24+.

## قاعدة التحديث (إلزامية)
في نهاية كل مهمة/PR: حدّث «آخر تحديث» والإصدارات، أضف سطراً في «ما تم إنجازه»، انقل أي قرار جديد إلى «قرارات متفق عليها»، وحدّث «مفتوح / معروف». التعديل ضمن نفس الـ PR.

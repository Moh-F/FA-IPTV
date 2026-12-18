// FA IPTV online subscription management: /m
//  - "My devices": manager account (name + password) with a list of devices; everything readable is encrypted
//    in this page with a key from the password, the server only sees ciphertext (see manage.js).
//  - Device editor: servers / M3U lists of one device, read and written in its end-to-end encrypted vault
//    (same format and keys as the apps: core/SyncCore.kt, tizen/js/sync.js). The device takes the change at its
//    next sync (about every 3 minutes, and when the app opens).
//  - Personal link /m#s=<id>.<key>: one person opens one device with the password the manager gave them.
//  - Direct: /m#c=<sync code> or the sync code typed in.
// No external scripts, no storage: closing the page forgets everything.

const HEADERS = {
  "content-type": "text/html; charset=utf-8", "cache-control": "no-store",
  "x-frame-options": "DENY", "referrer-policy": "no-referrer", "x-content-type-options": "nosniff",
  "content-security-policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
};

export function managePage() { return new Response(MANAGE, { headers: HEADERS }); }

export const MANAGE = String.raw`<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark"><meta name="robots" content="noindex"><title>FA IPTV</title>
<style>
:root{--bg:#f4f6fb;--card:#fff;--fg:#0f172a;--mut:#475569;--line:#cbd5e1;--acc:#0f766e;--accfg:#fff;--err:#b91c1c;--warn:#92400e;--chip:#e2e8f0}
@media (prefers-color-scheme:dark){:root{--bg:#0b1220;--card:#172033;--fg:#f8fafc;--mut:#cbd5e1;--line:#475569;--acc:#2dd4bf;--accfg:#04201c;--err:#fca5a5;--warn:#fcd34d;--chip:#24314a}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:17px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans Arabic",sans-serif}
main{max-width:640px;margin:0 auto;padding:16px 14px 48px}
header{display:flex;align-items:center;gap:10px;margin-bottom:12px}header h1{font-size:21px;margin:0;flex:1}
select.lang{padding:6px 8px;border-radius:8px;border:1px solid var(--line);background:var(--card);color:var(--fg);font:inherit;font-size:14px}
h2{font-size:19px;margin:18px 0 8px}p{color:var(--mut);margin:4px 0 12px}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px;margin:0 0 12px}
.tabs{display:flex;gap:6px;margin:0 0 12px}.tabs button{flex:1;padding:10px 6px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--fg);font:inherit;font-size:15px;font-weight:600;cursor:pointer}
.tabs button.on{background:var(--acc);color:var(--accfg);border-color:var(--acc)}
label{display:block;font-weight:600;margin:10px 0 4px;font-size:15px}
input,select.f{width:100%;padding:11px;border-radius:10px;border:1px solid var(--line);background:var(--bg);color:var(--fg);font:inherit}
input.ltr{direction:ltr;text-align:left}
.row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.row>*{flex:0 0 auto}.grow{flex:1 1 auto;min-width:0}
button{font:inherit;cursor:pointer}
.go{padding:11px 16px;border:0;border-radius:11px;background:var(--acc);color:var(--accfg);font-weight:700}
.sec{padding:9px 13px;border:1px solid var(--line);border-radius:10px;background:var(--card);color:var(--fg);font-weight:600;font-size:15px}
.del{color:var(--err)}.wide{width:100%;margin-top:14px}
button:disabled{opacity:.55;cursor:default}
.msg{margin:10px 0 0;font-weight:600;min-height:1em}.err{color:var(--err)}.ok{color:var(--acc)}.warn{color:var(--warn)}
.item{display:flex;gap:10px;align-items:flex-start;padding:12px 0;border-top:1px solid var(--line)}.item:first-child{border-top:0}
.item .t{font-weight:700;overflow-wrap:anywhere}.item .s{color:var(--mut);font-size:14px;overflow-wrap:anywhere}
.chip{display:inline-block;padding:1px 8px;border-radius:99px;background:var(--chip);font-size:12px;font-weight:700;margin-inline-end:6px;vertical-align:middle}
.chip.new{background:var(--acc);color:var(--accfg)}.chip.gone{background:var(--err);color:#fff}
.lock{font-size:13px;color:var(--mut);margin-top:12px}.code{direction:ltr;unicode-bidi:isolate;font-family:ui-monospace,Consolas,monospace}
.mask{position:relative}.mask input{letter-spacing:.06em}.mask .ghost{position:absolute;inset:0;padding:12px;pointer-events:none;white-space:pre;overflow:hidden;direction:ltr;text-align:left;letter-spacing:.06em;line-height:inherit}
.mask .ghost i{font-style:normal;visibility:hidden}.mask .ghost b{font-weight:inherit;color:var(--mut);opacity:.6}
.bar{position:sticky;bottom:0;background:var(--bg);padding:10px 0;border-top:1px solid var(--line);margin-top:10px}
[hidden]{display:none!important}
</style></head><body><main id="app"></main><script>
"use strict";
var T={
ar:{title:"FA IPTV · إدارة الاشتراكات",lang:"اللغة",
 start_hint:"أضف وعدّل قوائم الاشتراك (Xtream و M3U) لأي جهاز عليه FA IPTV، من أي مكان. كل شيء يُشفَّر في هذه الصفحة قبل الإرسال، والخادم لا يرى إلا نصاً مشفّراً.",
 tab_mgr:"أجهزتي (حساب مدير)",tab_code:"جهاز برمز المزامنة",
 user:"اسم الحساب",user_hint:"أحرف إنجليزية صغيرة وأرقام و . _ - (3 إلى 32)",pass:"كلمة السر",pass2:"كلمة السر مرة أخرى",login:"دخول",signup:"إنشاء حساب جديد",have:"عندي حساب",no_acc:"حساب جديد",
 pass_rule:"كلمة السر 10 أحرف على الأقل. لا يمكن استرجاعها: إذا نسيتها تضيع قائمة أجهزتك (الأجهزة نفسها لا تتأثر).",
 code:"رمز المزامنة",code_hint:"تجده على الجهاز: الإعدادات ← المزامنة ← رمز المزامنة.",open:"فتح",
 bad_login:"اسم الحساب أو كلمة السر غير صحيحة.",taken:"هذا الاسم مستخدم. اختر اسماً آخر.",wait:"محاولات كثيرة. انتظر 15 دقيقة ثم حاول مرة أخرى.",net:"تعذر الاتصال. تحقق من الإنترنت وحاول مرة أخرى.",mismatch:"كلمتا السر غير متطابقتين.",short:"كلمة السر قصيرة.",bad_user:"اسم الحساب غير صالح.",fill:"يرجى تعبئة الحقول المطلوبة.",
 working:"لحظة…",
 my_devices:"أجهزتي",logout:"خروج",add_device:"إضافة جهاز",no_devices:"لا توجد أجهزة بعد. أضف جهازاً برمز مزامنته.",
 dev_name:"اسم الجهاز أو الشخص",dev_note:"ملاحظة (اختياري، مثلاً البلد أو انتهاء الاشتراك)",save:"حفظ",cancel:"إلغاء",edit:"تعديل",remove:"حذف",
 servers:"الاشتراكات",link:"رابط شخصي",link_none:"بدون رابط شخصي",link_on:"رابط شخصي مفعّل",link_used:"آخر استخدام: {1}",link_never:"لم يُستخدم بعد",
 remove_q:"حذف «{1}» من أجهزتي؟ الجهاز نفسه واشتراكاته لا تتأثر.",
 link_title:"رابط شخصي لـ «{1}»",link_hint:"أعطِ هذا الرابط وكلمة سره لصاحب الجهاز فقط. به يستطيع إضافة وتعديل اشتراكات هذا الجهاز فقط، ولا يرى أجهزتك الأخرى.",
 link_pass:"كلمة سر الرابط (6 أحرف على الأقل)",link_make:"إنشاء الرابط",link_copy:"نسخ الرابط",copied:"✓ نُسخ",link_revoke:"إلغاء الرابط",link_revoke_q:"إلغاء الرابط الشخصي؟ لن يفتح بعد الآن.",link_new:"رابط جديد بكلمة سر جديدة",
 link_revoke_note:"إلغاء الرابط يمنع فتحه من جديد. من فتحه سابقاً قد يكون عرف رمز المزامنة؛ لمنع ذلك تماماً غيّر رمز المزامنة على الجهاز (الإعدادات ← المزامنة) ثم حدّثه هنا.",
 account:"الحساب",change_pass:"تغيير كلمة السر",new_pass:"كلمة السر الجديدة",delete_acc:"حذف الحساب",delete_acc_q:"حذف حسابك وكل الروابط الشخصية نهائياً؟ الأجهزة نفسها لا تتأثر.",done:"✓ تم",
 back:"رجوع",device:"الجهاز",last_change:"آخر تغيير من أي جهاز: {1}",no_vault:"لم يُعثر على بيانات لهذا الرمز. افتح FA IPTV على الجهاز مرة واحدة وهو متصل بالإنترنت (الإعدادات ← المزامنة ← المزامنة السحابية مفعّلة)، ثم حاول مرة أخرى.",bad_code:"رمز المزامنة غير صالح.",
 no_servers:"لا توجد اشتراكات على هذا الجهاز بعد.",add_xtream:"+ Xtream Codes",add_m3u:"+ قائمة M3U",
 type:"النوع",name:"الاسم (اختياري)",server:"عنوان السيرفر",username:"اسم المستخدم",password:"كلمة المرور",show:"إظهار",hide:"إخفاء",m3u:"رابط القائمة (M3U/M3U8)",epg:"رابط دليل البرامج EPG (اختياري)",ua:"User-Agent (اختياري)",
 owner:"الملف الشخصي",owner_all:"كل الملفات الشخصية",profile:"ملف بلا اسم",
 detected:"رابط Xtream: أُضيف كحساب Xtream.",del_q:"حذف «{1}» من هذا الجهاز؟",
 chip_new:"جديد",chip_edit:"معدَّل",chip_del:"سيُحذف",undo:"تراجع",
 pending:"تغييرات غير محفوظة: {1}",save_dev:"حفظ على الجهاز",saved:"✓ حُفظ. يأخذه الجهاز خلال 3 دقائق تقريباً، أو فوراً عند فتح التطبيق.",
 left_md:"متبقٍ {1} شهر و{2} يوم",left_d:"متبقٍ {1} يوم",left_today:"ينتهي اليوم",expired_on:"انتهى في {1}",st_bad:"الحساب غير فعّال: {1}",refresh:"تحديث",refreshed:"✓ حُدّث من الجهاز",
 expires:"ينتهي {1}",conns:"الاتصالات: {1}",unlimited:"بدون انتهاء",
 share_open:"افتح اشتراكات جهازك",share_hint:"اكتب كلمة السر التي أعطاك إياها صاحب الرابط.",share_gone:"هذا الرابط أُلغي أو غير صالح.",bad_pass:"كلمة السر غير صحيحة.",
 enc_note:"🔒 تُشفَّر البيانات في هذه الصفحة قبل الإرسال (AES-256-GCM). الخادم لا يرى اسماً ولا كلمة مرور ولا رابط اشتراك.",
 leave_q:"عندك تغييرات غير محفوظة. الخروج بدونها؟",
 code_used:"هذا الجهاز موجود في قائمتك باسم «{1}».",
 protect:"حماية السيرفرات على الجهاز",protect_hint:"عند التفعيل يحتاج الجهاز الرمز السري (رمز قفل الأبوين) لإضافة السيرفرات أو تعديلها أو حذفها، فلا يعبث بها أحد على الجهاز نفسه.",protect_on:"حماية السيرفرات بالرمز السري",pin_state_on:"على الجهاز رمز سري.",pin_state_off:"لا يوجد رمز سري على الجهاز بعد: اكتب واحداً.",pin_new:"رمز سري جديد للجهاز (4 أرقام على الأقل، اختياري إذا كان موجوداً)",pin_bad:"الرمز السري: 4 إلى 8 أرقام.",pin_need:"اكتب رمزاً سرياً للجهاز أولاً.",protect_none:"تظهر الحماية بعد أن يزامن الجهاز إعداداته مرة واحدة.",apply:"تطبيق",chip_prot:"الحماية",addcode:"الرمز المؤقت من الجهاز أو رمز المزامنة",addcode_hint:"على الجهاز: الإعدادات ← المزامنة ← «إضافة هذا الجهاز إلى أجهزتي» يعرض رمزاً من 8 أرقام (صالح 15 دقيقة). أو اكتب رمز المزامنة الكامل.",code_gone:"الرمز المؤقت غير صالح أو انتهى. اعرض رمزاً جديداً على الجهاز.",devnum:"رقم الجهاز",ago_now:"الآن",ago_min:"قبل {1} د",ago_h:"قبل {1} س",ago_d:"قبل {1} يوم"},
en:{title:"FA IPTV · Subscription manager",lang:"Language",
 start_hint:"Add and edit the subscriptions (Xtream and M3U) of any device with FA IPTV, from anywhere. Everything is encrypted in this page before it is sent; the server only ever sees ciphertext.",
 tab_mgr:"My devices (manager)",tab_code:"Device by sync code",
 user:"Account name",user_hint:"small letters, digits and . _ - (3 to 32)",pass:"Password",pass2:"Password again",login:"Sign in",signup:"Create account",have:"I have an account",no_acc:"New account",
 pass_rule:"At least 10 characters. It cannot be recovered: if you forget it, your device list is lost (the devices themselves keep everything).",
 code:"Sync code",code_hint:"On the device: Settings → Sync → your sync code.",open:"Open",
 bad_login:"Wrong account name or password.",taken:"This name is taken. Choose another one.",wait:"Too many attempts. Wait 15 minutes and try again.",net:"Could not connect. Check the internet and try again.",mismatch:"The passwords do not match.",short:"The password is too short.",bad_user:"This account name is not valid.",fill:"Please fill in the required fields.",
 working:"One moment…",
 my_devices:"My devices",logout:"Sign out",add_device:"Add device",no_devices:"No devices yet. Add one with its sync code.",
 dev_name:"Name of the device or person",dev_note:"Note (optional, e.g. country or subscription end)",save:"Save",cancel:"Cancel",edit:"Edit",remove:"Remove",
 servers:"Subscriptions",link:"Personal link",link_none:"No personal link",link_on:"Personal link active",link_used:"Last used: {1}",link_never:"Not used yet",
 remove_q:"Remove “{1}” from my devices? The device and its subscriptions stay as they are.",
 link_title:"Personal link for “{1}”",link_hint:"Give this link and its password only to the owner of the device. With it they can add and edit this device's subscriptions only; they do not see your other devices.",
 link_pass:"Password of the link (min. 6 characters)",link_make:"Create link",link_copy:"Copy link",copied:"✓ Copied",link_revoke:"Revoke link",link_revoke_q:"Revoke the personal link? It will not open any more.",link_new:"New link with a new password",
 link_revoke_note:"Revoking stops the link from opening. Whoever opened it before may know the sync code; to rule that out, change the sync code on the device (Settings → Sync) and update it here.",
 account:"Account",change_pass:"Change password",new_pass:"New password",delete_acc:"Delete account",delete_acc_q:"Delete your account and all personal links for good? The devices themselves are not affected.",done:"✓ Done",
 back:"Back",device:"Device",last_change:"Last change from any device: {1}",no_vault:"Nothing found for this code. Open FA IPTV on the device once while it is online (Settings → Sync → cloud sync on), then try again.",bad_code:"This sync code is not valid.",
 no_servers:"No subscriptions on this device yet.",add_xtream:"+ Xtream Codes",add_m3u:"+ M3U playlist",
 type:"Type",name:"Name (optional)",server:"Server address",username:"Username",password:"Password",show:"Show",hide:"Hide",m3u:"Playlist URL (M3U/M3U8)",epg:"EPG / XMLTV URL (optional)",ua:"User-Agent (optional)",
 owner:"Profile",owner_all:"All profiles",profile:"Unnamed profile",
 detected:"Xtream link: added as an Xtream account.",del_q:"Delete “{1}” from this device?",
 chip_new:"new",chip_edit:"changed",chip_del:"to delete",undo:"Undo",
 pending:"Unsaved changes: {1}",save_dev:"Save to the device",saved:"✓ Saved. The device takes it within about 3 minutes, or right away when the app opens.",
 left_md:"{1} months and {2} days left",left_d:"{1} days left",left_today:"Ends today",expired_on:"Expired on {1}",st_bad:"Account not active: {1}",refresh:"Refresh",refreshed:"✓ Updated from the device",
 expires:"Expires {1}",conns:"Connections: {1}",unlimited:"No expiry",
 share_open:"Open your device's subscriptions",share_hint:"Type the password you got with this link.",share_gone:"This link was revoked or is not valid.",bad_pass:"Wrong password.",
 enc_note:"🔒 Encrypted in this page before sending (AES-256-GCM). The server never sees a name, password or playlist link.",
 leave_q:"You have unsaved changes. Leave without them?",
 code_used:"This device is already in your list as “{1}”.",
 protect:"Server protection on the device",protect_hint:"When on, the device needs the PIN (the parental PIN) to add, edit or delete servers, so nobody changes them on the device itself.",protect_on:"Protect servers with the PIN",pin_state_on:"The device has a PIN.",pin_state_off:"The device has no PIN yet: type one.",pin_new:"New PIN for the device (min. 4 digits, optional if there is one)",pin_bad:"PIN: 4 to 8 digits.",pin_need:"Type a PIN for the device first.",protect_none:"Protection appears once the device has synced its settings.",apply:"Apply",chip_prot:"protection",addcode:"Temporary code from the device, or the sync code",addcode_hint:"On the device: Settings → Sync → “Add this device to My devices” shows an 8-digit code (15 minutes). Or type the full sync code.",code_gone:"This temporary code is not valid or has expired. Show a new one on the device.",devnum:"Device number",ago_now:"just now",ago_min:"{1} min ago",ago_h:"{1} h ago",ago_d:"{1} days ago"},
de:{title:"FA IPTV · Abo-Verwaltung",lang:"Sprache",
 start_hint:"Abos (Xtream und M3U) jedes Geräts mit FA IPTV hinzufügen und ändern, von überall. Alles wird in dieser Seite verschlüsselt, bevor es gesendet wird; der Server sieht nur verschlüsselte Daten.",
 tab_mgr:"Meine Geräte (Verwalter)",tab_code:"Gerät per Sync-Code",
 user:"Kontoname",user_hint:"Kleinbuchstaben, Ziffern und . _ - (3 bis 32)",pass:"Passwort",pass2:"Passwort wiederholen",login:"Anmelden",signup:"Konto anlegen",have:"Ich habe ein Konto",no_acc:"Neues Konto",
 pass_rule:"Mindestens 10 Zeichen. Es kann nicht wiederhergestellt werden: Wer es vergisst, verliert die Geräteliste (die Geräte selbst behalten alles).",
 code:"Sync-Code",code_hint:"Auf dem Gerät: Einstellungen → Synchronisierung → dein Sync-Code.",open:"Öffnen",
 bad_login:"Kontoname oder Passwort falsch.",taken:"Dieser Name ist vergeben. Bitte einen anderen wählen.",wait:"Zu viele Versuche. 15 Minuten warten und erneut versuchen.",net:"Keine Verbindung. Internet prüfen und erneut versuchen.",mismatch:"Die Passwörter stimmen nicht überein.",short:"Das Passwort ist zu kurz.",bad_user:"Dieser Kontoname ist ungültig.",fill:"Bitte die nötigen Felder ausfüllen.",
 working:"Einen Moment…",
 my_devices:"Meine Geräte",logout:"Abmelden",add_device:"Gerät hinzufügen",no_devices:"Noch keine Geräte. Füge eins mit seinem Sync-Code hinzu.",
 dev_name:"Name des Geräts oder der Person",dev_note:"Notiz (optional, z. B. Land oder Abo-Ende)",save:"Speichern",cancel:"Abbrechen",edit:"Bearbeiten",remove:"Entfernen",
 servers:"Abos",link:"Persönlicher Link",link_none:"Kein persönlicher Link",link_on:"Persönlicher Link aktiv",link_used:"Zuletzt benutzt: {1}",link_never:"Noch nicht benutzt",
 remove_q:"„{1}“ aus meinen Geräten entfernen? Das Gerät und seine Abos bleiben, wie sie sind.",
 link_title:"Persönlicher Link für „{1}“",link_hint:"Gib diesen Link und sein Passwort nur dem Besitzer des Geräts. Damit kann er nur die Abos dieses Geräts ändern und sieht deine anderen Geräte nicht.",
 link_pass:"Passwort des Links (mind. 6 Zeichen)",link_make:"Link erstellen",link_copy:"Link kopieren",copied:"✓ Kopiert",link_revoke:"Link widerrufen",link_revoke_q:"Persönlichen Link widerrufen? Er öffnet sich dann nicht mehr.",link_new:"Neuer Link mit neuem Passwort",
 link_revoke_note:"Widerrufen verhindert das erneute Öffnen. Wer ihn vorher geöffnet hat, kennt eventuell den Sync-Code; um das auszuschließen, den Sync-Code am Gerät ändern (Einstellungen → Synchronisierung) und hier aktualisieren.",
 account:"Konto",change_pass:"Passwort ändern",new_pass:"Neues Passwort",delete_acc:"Konto löschen",delete_acc_q:"Konto und alle persönlichen Links endgültig löschen? Die Geräte selbst sind nicht betroffen.",done:"✓ Erledigt",
 back:"Zurück",device:"Gerät",last_change:"Letzte Änderung von irgendeinem Gerät: {1}",no_vault:"Für diesen Code wurde nichts gefunden. FA IPTV auf dem Gerät einmal online öffnen (Einstellungen → Synchronisierung → Cloud-Sync an) und erneut versuchen.",bad_code:"Dieser Sync-Code ist ungültig.",
 no_servers:"Auf diesem Gerät sind noch keine Abos.",add_xtream:"+ Xtream Codes",add_m3u:"+ M3U-Playlist",
 type:"Typ",name:"Name (optional)",server:"Serveradresse",username:"Benutzername",password:"Passwort",show:"Zeigen",hide:"Verbergen",m3u:"Playlist-URL (M3U/M3U8)",epg:"EPG-/XMLTV-URL (optional)",ua:"User-Agent (optional)",
 owner:"Profil",owner_all:"Alle Profile",profile:"Profil ohne Namen",
 detected:"Xtream-Link: als Xtream-Konto hinzugefügt.",del_q:"„{1}“ von diesem Gerät löschen?",
 chip_new:"neu",chip_edit:"geändert",chip_del:"wird gelöscht",undo:"Rückgängig",
 pending:"Nicht gespeicherte Änderungen: {1}",save_dev:"Auf dem Gerät speichern",saved:"✓ Gespeichert. Das Gerät übernimmt es in etwa 3 Minuten oder sofort beim Öffnen der App.",
 left_md:"noch {1} Monate und {2} Tage",left_d:"noch {1} Tage",left_today:"Endet heute",expired_on:"Abgelaufen am {1}",st_bad:"Konto nicht aktiv: {1}",refresh:"Aktualisieren",refreshed:"✓ Vom Gerät aktualisiert",
 expires:"Läuft ab {1}",conns:"Verbindungen: {1}",unlimited:"Kein Ablauf",
 share_open:"Abos deines Geräts öffnen",share_hint:"Gib das Passwort ein, das du mit diesem Link bekommen hast.",share_gone:"Dieser Link wurde widerrufen oder ist ungültig.",bad_pass:"Falsches Passwort.",
 enc_note:"🔒 Wird in dieser Seite vor dem Senden verschlüsselt (AES-256-GCM). Der Server sieht nie einen Namen, ein Passwort oder einen Playlist-Link.",
 leave_q:"Es gibt nicht gespeicherte Änderungen. Ohne sie verlassen?",
 code_used:"Dieses Gerät ist schon als „{1}“ in deiner Liste.",
 protect:"Server-Schutz auf dem Gerät",protect_hint:"Eingeschaltet braucht das Gerät die PIN (Jugendschutz-PIN), um Server hinzuzufügen, zu ändern oder zu löschen; so ändert sie niemand am Gerät selbst.",protect_on:"Server mit der PIN schützen",pin_state_on:"Das Gerät hat eine PIN.",pin_state_off:"Das Gerät hat noch keine PIN: bitte eine eingeben.",pin_new:"Neue PIN für das Gerät (mind. 4 Ziffern, optional wenn vorhanden)",pin_bad:"PIN: 4 bis 8 Ziffern.",pin_need:"Bitte zuerst eine PIN für das Gerät eingeben.",protect_none:"Der Schutz erscheint, sobald das Gerät seine Einstellungen einmal synchronisiert hat.",apply:"Übernehmen",chip_prot:"Schutz",addcode:"Kurzer Code vom Gerät oder Sync-Code",addcode_hint:"Auf dem Gerät: Einstellungen → Synchronisierung → „Dieses Gerät zu Meine Geräte hinzufügen“ zeigt einen 8-stelligen Code (15 Minuten). Oder den ganzen Sync-Code eingeben.",code_gone:"Dieser kurze Code ist ungültig oder abgelaufen. Am Gerät einen neuen anzeigen.",devnum:"Gerätenummer",ago_now:"gerade eben",ago_min:"vor {1} Min.",ago_h:"vor {1} Std.",ago_d:"vor {1} Tagen"}};

// ---------------------------------------------------------------- basics
var lang=(function(){var n=(navigator.language||"en").slice(0,2);return T[n]?n:"en"})(),L=T[lang];
function t(k){var s=L[k]||T.en[k]||k;for(var i=1;i<arguments.length;i++)s=s.split("{"+i+"}").join(String(arguments[i]));return s}
function setLang(l){lang=T[l]?l:"en";L=T[lang];document.documentElement.lang=lang;document.documentElement.dir=lang==="ar"?"rtl":"ltr";document.title=t("title");render()}
function h(tag,attrs){var e=document.createElement(tag),i,k;attrs=attrs||{};
 for(k in attrs){var v=attrs[k];if(v==null||v===false)continue;if(k==="text")e.textContent=v;else if(k.slice(0,2)==="on")e.addEventListener(k.slice(2),v);else if(k==="cls")e.className=v;else e.setAttribute(k,v===true?"":v)}
 for(i=2;i<arguments.length;i++){var c=arguments[i];if(c==null||c===false)continue;if(c instanceof Array)c.forEach(function(x){if(x)e.appendChild(typeof x==="string"?document.createTextNode(x):x)});else e.appendChild(typeof c==="string"?document.createTextNode(c):c)}
 return e}
function field(label,attrs,hint){var i=h("input",attrs);return {el:h("div",null,h("label",{text:label}),i,hint?h("p",{text:hint,style:"margin:4px 0 0;font-size:14px"}):null),input:i}}
function msgEl(){return h("div",{cls:"msg"})}
function say(el,text,kind){el.textContent=text||"";el.className="msg"+(kind?" "+kind:"")}
function ago(ms){if(!ms)return "";var s=(Date.now()-ms)/1000;if(s<90)return t("ago_now");if(s<5400)return t("ago_min",Math.round(s/60));if(s<129600)return t("ago_h",Math.round(s/3600));return t("ago_d",Math.round(s/86400))}
function fmtDate(ms){try{return new Date(ms).toLocaleDateString(lang==="ar"?"ar-u-nu-latn":lang,{year:"numeric",month:"short",day:"numeric"})}catch(e){return new Date(ms).toISOString().slice(0,10)}}

// ---------------------------------------------------------------- crypto (same as the apps)
var te=new TextEncoder(),td=new TextDecoder(),S=crypto.subtle;
function rnd(n){return crypto.getRandomValues(new Uint8Array(n))}
function b64(u){var s="";for(var i=0;i<u.length;i++)s+=String.fromCharCode(u[i]);return btoa(s)}
function unb64(s){var b=atob(s),u=new Uint8Array(b.length);for(var i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u}
function b64u(u){return b64(u).split("+").join("-").split("/").join("_").replace(/=+$/,"")}
function unb64u(s){s=s.split("-").join("+").split("_").join("/");while(s.length%4)s+="=";return unb64(s)}
function hex(u){return Array.prototype.map.call(new Uint8Array(u),function(b){return ("0"+b.toString(16)).slice(-2)}).join("")}
function cat(a,b){var o=new Uint8Array(a.length+b.length);o.set(a,0);o.set(b,a.length);return o}
function pbkdf2(pass,salt,iter,bytes){return S.importKey("raw",te.encode(pass),"PBKDF2",false,["deriveBits"]).then(function(k){return S.deriveBits({name:"PBKDF2",hash:"SHA-256",salt:salt,iterations:iter},k,bytes*8)}).then(function(b){return new Uint8Array(b)})}
function seal(plain,key){var iv=rnd(12);return S.importKey("raw",key,"AES-GCM",false,["encrypt"]).then(function(k){return S.encrypt({name:"AES-GCM",iv:iv},k,plain)}).then(function(c){var o=new Uint8Array(13+c.byteLength);o[0]=1;o.set(iv,1);o.set(new Uint8Array(c),13);return b64(o)})}
function unseal(data,key){var u=unb64(data);if(u.length<30||u[0]!==1)return Promise.reject(new Error("format"));return S.importKey("raw",key,"AES-GCM",false,["decrypt"]).then(function(k){return S.decrypt({name:"AES-GCM",iv:u.subarray(1,13)},k,u.subarray(13))}).then(function(p){return new Uint8Array(p)})}
var sealJson=function(o,key){return seal(te.encode(JSON.stringify(o)),key)};
var openJson=function(d,key){return unseal(d,key).then(function(p){return JSON.parse(td.decode(p))})};
// sync code: Cloud.normCode / SyncCrypto.key / Cloud.vaultId of the apps
var ALPHA="23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
function normCode(s){var c=String(s||"").toUpperCase().replace(/[\s._-]/g,"");if(c.length===16&&c.split("").every(function(x){return ALPHA.indexOf(x)>=0}))return c.match(/.{4}/g).join("-");return String(s||"").trim()}
function syncKey(code){return pbkdf2(code,te.encode("fa-iptv-sync-v1"),60000,32)}
function vaultIdOf(key){return S.digest("SHA-256",cat(key,te.encode("|fa-iptv-vault-v1"))).then(hex)}
// temporary code "XXXX-XXXX" from a device (Cloud.linkIds of the apps): its relay message holds the sync code
// 8 digits since 1.16.0 / Tizen 1.13.0; 8 letters/digits from older versions
function isTemp(s){var c=String(s||"").toUpperCase().replace(/[\s._-]/g,"");return c.length===8&&(/^[0-9]{8}$/.test(c)||c.split("").every(function(x){return ALPHA.indexOf(x)>=0}))?c:""}
function fromTemp(c){return Promise.all([S.digest("SHA-256",te.encode("fa-link-v1:"+c)),S.digest("SHA-256",te.encode("fa-link-key-v1:"+c))]).then(function(r){
  return fetch("/v1/relay/"+hex(r[0])+"?_="+Date.now(),{cache:"no-store"}).then(function(x){if(x.status===204)throw new Error("gone");if(!x.ok){var er=new Error(String(x.status));er.status=x.status;throw er}return x.json()})
   .then(function(o){return openJson(o.data,new Uint8Array(r[1]))}).then(function(m){if(!m||m.t!=="manage"||!m.code)throw new Error("gone");return m})})}
/** What was typed: a temporary code (→ {code, dev, name} from the device) or the sync code itself. */
// ---------------------------------------------------------------- code fields: FA.CodeMask of the apps (tizen/js/cloud.js, core/CodeMask.kt)
// Only the allowed characters, upper case, dashes by themselves, and the rest of the shape faintly behind ("1234-____").
var DIG="0123456789";
var MASK={link:{chars:DIG,len:8,group:4,digits:true},sync:{chars:ALPHA,len:16,group:4},pin:{chars:DIG,len:8,group:0,digits:true},
 add:{chars:DIG+ALPHA,len:16,group:4,auto:true}};   // temporary code (8 digits) while only digits are typed, otherwise a sync code
function isSync(s){var c=String(s||"").toUpperCase().replace(/[\s._-]/g,"");return c.length===16&&mClean(MASK.sync,c)===c}
function mClean(m,s){s=String(s||"").toUpperCase();var o="";for(var i=0;i<s.length&&o.length<m.len;i++)if(m.chars.indexOf(s.charAt(i))>=0)o+=s.charAt(i);return o}
function mNow(m,raw){return m.auto?(/^[0-9]{0,8}$/.test(raw)?MASK.link:MASK.sync):m}
function mGroup(m,raw){return m.group&&raw?raw.match(new RegExp(".{1,"+m.group+"}","g")).join("-"):raw}
function mTemplate(m){return mGroup(m,new Array(m.len+1).join("_"))}
function codeField(label,m,attrs,hint){var f=field(label,attrs,hint),i=f.input;
 i.classList.add("ltr");if(m.group)i.classList.add("code");i.setAttribute("autocomplete","off");i.setAttribute("spellcheck","false");i.setAttribute("autocapitalize","characters");
 if(m.digits)i.setAttribute("inputmode","numeric");i.setAttribute("maxlength",String(mTemplate(m).length));i.removeAttribute("placeholder");
 var typed=h("i"),rest=h("b"),ghost=h("span",{cls:"ghost code","aria-hidden":"true"},typed,rest);
 function apply(){if(i._free&&!i.value){i._free=false;i.setAttribute("maxlength",String(mTemplate(m).length))}
  if(i._free){typed.textContent=rest.textContent="";return}
  var v=i.value,c=i.selectionStart==null?v.length:i.selectionStart,raw=mClean(m,v),n=mClean(m,v.slice(0,c)).length,cur=mNow(m,raw),f=mGroup(cur,raw);
  if(f!==v){i.value=f;if(document.activeElement===i){var p=cur.group&&n>0?n+Math.floor((n-1)/cur.group):n;try{i.setSelectionRange(p,p)}catch(e){}}}
  typed.textContent=f;rest.textContent=m.group?mTemplate(cur).slice(f.length):""}
 i.addEventListener("input",apply);i._mask=apply;
 /** a value that is no code (an own pass phrase of an older version): shown and kept as it is */
 i._setFree=function(v){i._free=true;i.removeAttribute("maxlength");i.value=v;apply()};
 if(m.group){var wrap=h("div",{cls:"mask"});i.parentNode.replaceChild(wrap,i);wrap.appendChild(i);wrap.appendChild(ghost)}
 apply();return f}
function resolveCode(typed){var tc=isTemp(typed);return tc?fromTemp(tc):Promise.resolve({code:normCode(typed)})}
// manager / personal link: 64 bytes from the password, first half = key, second half = proof for the server
var ITER=200000;
function split(bits){return {key:bits.slice(0,32),proof:b64u(bits.slice(32,64))}}

// ---------------------------------------------------------------- server
function api(path,body){return fetch(path,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)}).then(function(r){return r.text().then(function(x){var o=null;try{o=x?JSON.parse(x):null}catch(e){}if(!r.ok){var e=new Error((o&&o.error)||String(r.status));e.status=r.status;e.body=o;throw e}return o})})}
function vget(id){return fetch("/v1/vault/"+id+"?_="+Date.now(),{cache:"no-store"}).then(function(r){if(r.status===404)return null;if(!r.ok)throw new Error(String(r.status));return r.json()})}
function vput(id,rev,data){return fetch("/v1/vault/"+id,{method:"PUT",headers:{"content-type":"application/json"},body:JSON.stringify({rev:rev,data:data})}).then(function(r){return r.json().catch(function(){return null}).then(function(o){if(r.status===409){var e=new Error("409");e.status=409;e.body=o;throw e}if(!r.ok)throw new Error(String(r.status));return o})})}
function why(e){if(!e)return t("net");if(e.status===429)return t("wait");if(e.status===401)return t("bad_login");if(e.status===409&&e.message==="taken")return t("taken");if(e.message==="user")return t("bad_user");return t("net")}

// ---------------------------------------------------------------- accounts (Xtream.normalizeServer / fromM3uLink)
function normServer(s){s=String(s||"").trim().replace(/\/+$/,"");if(!s)return s;if(!/^https?:\/\//i.test(s))s="http://"+s;s=s.split("?")[0];
 ["/player_api.php","/get.php","/xmltv.php","/panel_api.php","/c"].forEach(function(x){if(s.toLowerCase().slice(-x.length)===x)s=s.slice(0,-x.length)});return s.replace(/\/+$/,"")}
function fromM3u(url){var i=url.indexOf("?");if(i<0)return null;var base=url.slice(0,i),q={};
 url.slice(i+1).split("&").forEach(function(p){var j=p.indexOf("=");if(j>0)try{q[p.slice(0,j).toLowerCase()]=decodeURIComponent(p.slice(j+1).replace(/\+/g," "))}catch(e){}});
 if(q.username==null||q.password==null||!/get\.php$/i.test(base))return null;return {server:normServer(url),user:q.username,pass:q.password}}
function uuid(){var b=rnd(16);b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;var x=hex(b);return x.slice(0,8)+"-"+x.slice(8,12)+"-"+x.slice(12,16)+"-"+x.slice(16,20)+"-"+x.slice(20)}

// ---------------------------------------------------------------- state
var st={view:"start",tab:"mgr",signup:false,mgr:null,dev:null,share:null};
// mgr = {user, auth, key, rev, list:{v, devices:[{id,name,code,note,share:{id,key}|null,at}]}, shares:{id:{created,used}}}
// dev = {code, key, vid, rev, at, doc, ops:{id: account|{del:true}}, from:"mgr"|"code"|"share", entry}
var app=document.getElementById("app");
function render(){app.textContent="";app.appendChild(header());
 var v=st.view==="mgr"?viewMgr():st.view==="dev"?viewDev():st.view==="share"?viewShare():viewStart();app.appendChild(v);
 app.appendChild(h("p",{cls:"lock",text:t("enc_note")}))}
function header(){var sel=h("select",{cls:"lang","aria-label":t("lang"),onchange:function(e){setLang(e.target.value)}});
 [["ar","العربية"],["en","English"],["de","Deutsch"]].forEach(function(x){var o=h("option",{value:x[0],text:x[1]});if(x[0]===lang)o.selected=true;sel.appendChild(o)});
 return h("header",null,h("h1",{text:t("title")}),sel)}
function busy(btn,on){if(btn){btn.disabled=on}}

// ---------------------------------------------------------------- start: manager sign in / up, or a sync code
function viewStart(){var w=h("div");w.appendChild(h("p",{text:t("start_hint")}));
 var tabs=h("div",{cls:"tabs"});[["mgr","tab_mgr"],["code","tab_code"]].forEach(function(x){tabs.appendChild(h("button",{cls:st.tab===x[0]?"on":"",text:t(x[1]),onclick:function(){st.tab=x[0];render()}}))});w.appendChild(tabs);
 var card=h("form",{cls:"card",autocomplete:"off",onsubmit:function(e){e.preventDefault()}}),m=msgEl();
 if(st.tab==="code"){var c=codeField(t("addcode"),MASK.add,{},t("addcode_hint"));
  var go=h("button",{cls:"go wide",text:t("open"),onclick:function(){var typed=c.input.value;if(!isTemp(typed)&&normCode(typed).length<8){say(m,t("bad_code"),"err");return}busy(go,true);say(m,t("working"));
   resolveCode(typed).then(function(r){return openDevice(r.code,"code",r.name?{name:r.name}:null)}).catch(function(e){busy(go,false);say(m,e&&e.message==="gone"?t("code_gone"):e&&e.message==="novault"?t("no_vault"):e&&e.message==="format"?t("bad_code"):why(e),"err")})}});
  card.appendChild(c.el);card.appendChild(go);card.appendChild(m);w.appendChild(card);return w}
 var u=field(t("user"),{cls:"ltr",autocapitalize:"off",autocomplete:"username",spellcheck:"false"},st.signup?t("user_hint"):null),p=field(t("pass"),{type:"password",autocomplete:st.signup?"new-password":"current-password"}),p2=st.signup?field(t("pass2"),{type:"password",autocomplete:"new-password"}):null;
 var btn=h("button",{cls:"go wide",text:st.signup?t("signup"):t("login"),onclick:function(){var user=u.input.value.trim().toLowerCase(),pw=p.input.value;
  if(!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(user)){say(m,t("bad_user"),"err");return}
  if(st.signup){if(pw.length<10){say(m,t("short"),"err");return}if(pw!==p2.input.value){say(m,t("mismatch"),"err");return}}else if(!pw){say(m,t("fill"),"err");return}
  busy(btn,true);say(m,t("working"));(st.signup?signup(user,pw):login(user,pw)).then(function(){st.view="mgr";st.signup=false;render()},function(e){busy(btn,false);say(m,why(e),"err")})}});
 card.appendChild(u.el);card.appendChild(p.el);if(p2){card.appendChild(p2.el);card.appendChild(h("p",{text:t("pass_rule"),style:"margin:8px 0 0;font-size:14px"}))}
 card.appendChild(btn);card.appendChild(m);
 card.appendChild(h("button",{cls:"sec wide",type:"button",text:st.signup?t("have"):t("no_acc"),onclick:function(){st.signup=!st.signup;render()}}));
 w.appendChild(card);return w}

function login(user,pw){return api("/v1/mgr/salt",{user:user}).then(function(r){return pbkdf2(pw,unb64u(r.salt),ITER,64)}).then(function(bits){var k=split(bits);
  return api("/v1/mgr/login",{user:user,auth:k.proof}).then(function(r){return openJson(r.data,k.key).then(function(list){st.mgr={user:user,auth:k.proof,key:k.key,rev:r.rev,list:list,shares:shareMap(r.shares)}})})})}
function signup(user,pw){var salt=b64u(rnd(16));return pbkdf2(pw,unb64u(salt),ITER,64).then(function(bits){var k=split(bits),list={v:1,devices:[]};
  return sealJson(list,k.key).then(function(data){return api("/v1/mgr/signup",{user:user,salt:salt,auth:k.proof,data:data})}).then(function(r){st.mgr={user:user,auth:k.proof,key:k.key,rev:r.rev,list:list,shares:{}}})})}
function shareMap(a){var o={};(a||[]).forEach(function(s){o[s.id]=s});return o}
/** Saves the manager's list after fn(list) changed it; on a conflict (another browser) reload and apply fn again. */
function saveList(fn,tries){var m=st.mgr;fn(m.list);return sealJson(m.list,m.key).then(function(data){return api("/v1/mgr/save",{user:m.user,auth:m.auth,rev:m.rev,data:data})}).then(function(r){m.rev=r.rev},function(e){
  if(e.status===409&&e.body&&(tries||0)<3)return openJson(e.body.data,m.key).then(function(cur){m.list=cur;m.rev=e.body.rev;return saveList(fn,(tries||0)+1)});throw e})}

// ---------------------------------------------------------------- manager: my devices
var openForm=null;// device id being edited / "new" / "link:<id>"
function viewMgr(){var m=st.mgr,w=h("div"),msg=msgEl();
 w.appendChild(h("div",{cls:"row"},h("h2",{cls:"grow",text:t("my_devices")+" · "+m.user}),h("button",{cls:"sec",text:t("logout"),onclick:function(){st.mgr=null;st.view="start";render()}})));
 var list=h("div",{cls:"card"});
 if(!m.list.devices.length)list.appendChild(h("p",{text:t("no_devices"),style:"margin:0"}));
 m.list.devices.forEach(function(d){list.appendChild(deviceRow(d,msg))});
 w.appendChild(list);
 if(openForm==="new")w.appendChild(deviceForm(null,msg));else w.appendChild(h("button",{cls:"go",text:"+ "+t("add_device"),onclick:function(){openForm="new";render()}}));
 w.appendChild(msg);
 w.appendChild(accountCard());
 return w}
function deviceRow(d,msg){var s=d.share&&st.mgr.shares[d.share.id],row=h("div",{cls:"item"});
 var info=h("div",{cls:"grow"},h("div",{cls:"t",text:d.name||d.code}),d.note?h("div",{cls:"s",text:d.note}):null,
  h("div",{cls:"s"},h("span",{cls:"code",text:d.dev||d.code.slice(0,4)+"-••••"}),"  ·  ",s?t("link_on")+" · "+(s.used?t("link_used",ago(s.used)):t("link_never")):t("link_none")));
 var btns=h("div",{cls:"row"},
  h("button",{cls:"go",text:t("servers"),onclick:function(e){var b=e.target;busy(b,true);say(msg,t("working"));openDevice(d.code,"mgr",d).catch(function(x){busy(b,false);say(msg,(d.name||"")+": "+(x&&x.message==="novault"?t("no_vault"):t("net")),"err")})}}),
  h("button",{cls:"sec",text:t("link"),onclick:function(){openForm=openForm==="link:"+d.id?null:"link:"+d.id;render()}}),
  h("button",{cls:"sec",text:t("edit"),onclick:function(){openForm=openForm===d.id?null:d.id;render()}}),
  h("button",{cls:"sec del",text:t("remove"),onclick:function(){if(!confirm(t("remove_q",d.name||d.code)))return;
   var sid=d.share&&d.share.id;saveList(function(l){l.devices=l.devices.filter(function(x){return x.id!==d.id})}).then(function(){if(sid)return dropShare(sid)}).then(render,function(e){say(msg,why(e),"err")})}}));
 info.appendChild(btns);row.appendChild(info);
 var wrap=h("div",null,row);
 if(openForm===d.id)wrap.appendChild(deviceForm(d,msg));
 if(openForm==="link:"+d.id)wrap.appendChild(linkCard(d));
 return wrap}
function deviceForm(d,msg){var f=h("form",{cls:"card",autocomplete:"off",onsubmit:function(e){e.preventDefault()}}),m=msgEl();
 var n=field(t("dev_name"),{value:d?d.name:""}),c=codeField(d?t("code"):t("addcode"),d?MASK.sync:MASK.add,{},d?t("code_hint"):t("addcode_hint")),no=field(t("dev_note"),{value:d?d.note||"":""});
 if(d){if(isSync(d.code)){c.input.value=d.code;c.input._mask()}else c.input._setFree(d.code)}
 var save=h("button",{cls:"go",text:t("save"),onclick:function(){var typed=c.input.value,name=n.input.value.trim(),code="",dev="";
  if(!isTemp(typed)&&normCode(typed).length<8){say(m,t("bad_code"),"err");return}
  busy(save,true);say(m,t("working"));
  resolveCode(typed).then(function(r){code=r.code;dev=r.dev||"";if(!name&&r.name)name=r.name;
   var dup=st.mgr.list.devices.filter(function(x){return x.code===code&&(!d||x.id!==d.id)})[0];if(dup){var e=new Error("dup");e.dup=dup;throw e}
   // check that the code has a vault (warn only: the device may simply not have synced yet)
   return syncKey(code).then(vaultIdOf).then(vget)}).then(function(v){var codeChanged=d&&d.code!==code,oldShare=codeChanged&&d.share?d.share.id:null;
   return saveList(function(l){if(d){l.devices.forEach(function(x){if(x.id===d.id){x.name=name;x.code=code;if(dev)x.dev=dev;x.note=no.input.value.trim();x.at=Date.now();if(codeChanged)x.share=null}})}
    else l.devices.push({id:uuid(),name:name,code:code,dev:dev,note:no.input.value.trim(),share:null,at:Date.now()})}).then(function(){return oldShare?dropShare(oldShare):null}).then(function(){openForm=null;render();if(!v)say(app.querySelector(".msg")||msg,t("no_vault"),"warn")})})
   .catch(function(e){busy(save,false);say(m,e&&e.message==="dup"?t("code_used",e.dup.name||e.dup.code):e&&e.message==="gone"?t("code_gone"):why(e),"err")})}});
 f.appendChild(n.el);f.appendChild(c.el);f.appendChild(no.el);
 f.appendChild(h("div",{cls:"row",style:"margin-top:14px"},save,h("button",{cls:"sec",type:"button",text:t("cancel"),onclick:function(){openForm=null;render()}})));f.appendChild(m);return f}
function linkUrl(s){return location.origin+"/m#s="+s.id+"."+s.key}
function dropShare(id){var m=st.mgr;return api("/v1/share/del",{user:m.user,auth:m.auth,id:id}).then(function(){delete m.shares[id]})}
function linkCard(d){var c=h("div",{cls:"card"}),m=msgEl();c.appendChild(h("h2",{text:t("link_title",d.name||d.code),style:"margin-top:0"}));c.appendChild(h("p",{text:t("link_hint")}));
 var live=d.share&&st.mgr.shares[d.share.id];
 if(live){var url=linkUrl(d.share),inp=h("input",{cls:"ltr",readonly:true,value:url,onfocus:function(e){e.target.select()}});c.appendChild(inp);
  c.appendChild(h("div",{cls:"row",style:"margin-top:10px"},
   h("button",{cls:"go",text:t("link_copy"),onclick:function(){(navigator.clipboard?navigator.clipboard.writeText(url):Promise.reject()).then(function(){say(m,t("copied"),"ok")},function(){inp.select();try{document.execCommand("copy");say(m,t("copied"),"ok")}catch(e){}})}}),
   h("button",{cls:"sec del",text:t("link_revoke"),onclick:function(){if(!confirm(t("link_revoke_q")))return;dropShare(d.share.id).then(function(){return saveList(function(l){l.devices.forEach(function(x){if(x.id===d.id)x.share=null})})}).then(render,function(e){say(m,why(e),"err")})}})));
  c.appendChild(h("p",{cls:"lock",text:t("link_revoke_note")}));c.appendChild(m);return c}
 var p=field(t("link_pass"),{type:"text",cls:"ltr",autocomplete:"off",spellcheck:"false"});c.appendChild(p.el);
 var make=h("button",{cls:"go wide",text:d.share?t("link_new"):t("link_make"),onclick:function(){var pw=p.input.value;if(pw.length<6){say(m,t("short"),"err");return}busy(make,true);say(m,t("working"));
  var s={id:b64u(rnd(16)),key:b64u(rnd(32))},mg=st.mgr;
  pbkdf2(pw,unb64u(s.key),ITER,64).then(function(bits){var k=split(bits);return sealJson({code:d.code,name:d.name||""},k.key).then(function(data){return api("/v1/share/new",{user:mg.user,auth:mg.auth,id:s.id,sauth:k.proof,data:data})})})
   .then(function(){mg.shares[s.id]={id:s.id,created:Date.now(),used:0};return saveList(function(l){l.devices.forEach(function(x){if(x.id===d.id)x.share=s})})}).then(render,function(e){busy(make,false);say(m,why(e),"err")})}});
 c.appendChild(make);c.appendChild(m);return c}
function accountCard(){var c=h("details",{cls:"card",style:"margin-top:18px"}),m=msgEl(),mg=st.mgr;c.appendChild(h("summary",{text:t("account"),style:"font-weight:700;cursor:pointer"}));
 var p=field(t("new_pass"),{type:"password",autocomplete:"new-password"}),p2=field(t("pass2"),{type:"password",autocomplete:"new-password"});
 var ch=h("button",{cls:"go",text:t("change_pass"),onclick:function(){var pw=p.input.value;if(pw.length<10){say(m,t("short"),"err");return}if(pw!==p2.input.value){say(m,t("mismatch"),"err");return}busy(ch,true);say(m,t("working"));
  var salt=b64u(rnd(16));pbkdf2(pw,unb64u(salt),ITER,64).then(function(bits){var k=split(bits);return sealJson(mg.list,k.key).then(function(data){return api("/v1/mgr/pass",{user:mg.user,auth:mg.auth,salt:salt,newAuth:k.proof,data:data})}).then(function(r){mg.auth=k.proof;mg.key=k.key;mg.rev=r.rev})})
   .then(function(){busy(ch,false);p.input.value=p2.input.value="";say(m,t("done"),"ok")},function(e){busy(ch,false);say(m,why(e),"err")})}});
 c.appendChild(p.el);c.appendChild(p2.el);c.appendChild(h("div",{style:"margin-top:12px"},ch));
 c.appendChild(h("button",{cls:"sec del wide",text:t("delete_acc"),onclick:function(){if(!confirm(t("delete_acc_q")))return;api("/v1/mgr/delete",{user:mg.user,auth:mg.auth}).then(function(){st.mgr=null;st.view="start";render()},function(e){say(m,why(e),"err")})}}));
 c.appendChild(m);return c}

// ---------------------------------------------------------------- personal link
function viewShare(){var w=h("div"),c=h("form",{cls:"card",autocomplete:"off",onsubmit:function(e){e.preventDefault()}}),m=msgEl();
 c.appendChild(h("h2",{text:t("share_open"),style:"margin-top:0"}));c.appendChild(h("p",{text:t("share_hint")}));
 var p=field(t("pass"),{type:"password",autocomplete:"current-password"});c.appendChild(p.el);
 var go=h("button",{cls:"go wide",text:t("open"),onclick:function(){var pw=p.input.value;if(!pw){say(m,t("fill"),"err");return}busy(go,true);say(m,t("working"));
  pbkdf2(pw,unb64u(st.share.key),ITER,64).then(function(bits){var k=split(bits);return api("/v1/share/open",{id:st.share.id,proof:k.proof}).then(function(r){return openJson(r.data,k.key)})})
   .then(function(o){return openDevice(o.code,"share",{name:o.name})}).catch(function(e){busy(go,false);say(m,e&&e.status===404?t("share_gone"):e&&e.status===401?t("bad_pass"):e&&e.status===429?t("wait"):e&&e.message==="novault"?t("no_vault"):t("net"),"err")})}});
 c.appendChild(go);c.appendChild(m);w.appendChild(c);return w}

// ---------------------------------------------------------------- device editor (the vault of one sync code)
function openDevice(code,from,entry){return syncKey(code).then(function(key){return vaultIdOf(key).then(function(vid){return vget(vid).then(function(v){if(!v)throw new Error("novault");
   return openJson(v.data,key).then(function(doc){st.dev={code:code,key:key,vid:vid,rev:v.rev,at:v.at,doc:doc,ops:{},set:null,from:from,entry:entry,edit:null};st.view="dev";render();scrollTo(0,0)})})})})}
function accounts(doc){return (doc.accounts||[]).filter(function(a){return a&&a.id})}
/** The device's accounts with our unsaved changes on top. */
function view(d){var out=accounts(d.doc).map(function(a){var op=d.ops[a.id];return op?(op.del?{a:a,state:"del"}:{a:op,state:"edit"}):{a:a,state:""}});
 Object.keys(d.ops).forEach(function(id){var op=d.ops[id];if(!op.del&&!accounts(d.doc).some(function(a){return a.id===id}))out.push({a:op,state:"new"})});return out}
/** Our changes applied to a (fresh) document, like Store.saveAccount / deleteAccount on the devices. */
function apply(doc,ops,now){var acc=accounts(doc).slice(),tomb=doc.tomb||{};
 Object.keys(ops).forEach(function(id){var op=ops[id],i=-1;acc.forEach(function(a,j){if(a.id===id)i=j});
  if(op.del){if(i>=0)acc.splice(i,1);tomb["acc:"+id]=now}
  else{var a=Object.assign({},i>=0?acc[i]:{},op,{updated:now});delete a.del;if(i>=0)acc[i]=a;else acc.push(a);delete tomb["acc:"+id]}});
 return Object.assign({},doc,{accounts:acc,tomb:tomb,at:Math.max(doc.at||0,now)})}
/** The device's shared settings (JSON text in the vault), or null when it has none yet. */
function settingsOf(doc){try{var o=JSON.parse(doc.settings||"");return o&&typeof o==="object"&&!(o instanceof Array)&&Object.keys(o).length?o:null}catch(e){return null}}
/** PIN hash exactly like Prefs.hash (Android) / Store.hash (TV): SHA-256 of "fa-iptv:" + PIN. */
function pinHash(pin){return S.digest("SHA-256",te.encode("fa-iptv:"+pin)).then(hex)}
function applySettings(doc,set,now){if(!set)return doc;var o=settingsOf(doc);if(!o)return doc;Object.keys(set).forEach(function(k){o[k]=set[k]});
 return Object.assign({},doc,{settings:JSON.stringify(o),settingsAt:Math.max(now,(doc.settingsAt||0)+1)})}
function pendingCount(d){return Object.keys(d.ops).length+(d.set?1:0)}
function saveDevice(tries){var d=st.dev,now=Date.now(),next=applySettings(apply(d.doc,d.ops,now),d.set,now);
 return sealJson(next,d.key).then(function(data){return vput(d.vid,d.rev,data)}).then(function(r){d.doc=next;d.rev=r.rev;d.at=r.at;d.ops={};d.set=null},function(e){
  // another device wrote in between: take its state and put our changes on top again
  if(e.status===409&&e.body&&e.body.data&&(tries||0)<3)return openJson(e.body.data,d.key).then(function(cur){d.doc=cur;d.rev=e.body.rev;return saveDevice((tries||0)+1)});throw e})}
/** Reads the device's vault again (servers, expiry and state as the device last saw them); changes not saved yet stay. */
function refreshBtn(m){var b=h("button",{cls:"sec",text:"⟳ "+t("refresh"),onclick:function(){var d=st.dev;busy(b,true);say(m,t("working"));
 vget(d.vid).then(function(v){if(!v)throw new Error("novault");return openJson(v.data,d.key).then(function(doc){d.doc=doc;d.rev=v.rev;d.at=v.at;render();var x=app.querySelector(".bar .msg");if(x)say(x,t("refreshed"),"ok")})}).then(null,function(){busy(b,false);say(m,t("net"),"err")})}});return b}
function viewDev(){var d=st.dev,w=h("div"),m=msgEl(),n=pendingCount(d);
 var title=d.entry&&d.entry.name?d.entry.name:t("device");
 w.appendChild(h("div",{cls:"row"},d.from!=="share"?h("button",{cls:"sec",text:(lang==="ar"?"→ ":"← ")+t("back"),onclick:function(){if(pendingCount(d)&&!confirm(t("leave_q")))return;st.dev=null;st.view=d.from==="mgr"?"mgr":"start";render()}}):null,h("h2",{cls:"grow",text:title+" · "+t("servers")}),refreshBtn(m)));
 if(d.at)w.appendChild(h("p",{text:t("last_change",ago(d.at))}));
 var list=h("div",{cls:"card"}),rows=view(d);
 if(!rows.length)list.appendChild(h("p",{text:t("no_servers"),style:"margin:0"}));
 rows.forEach(function(r){list.appendChild(accRow(r));if(d.edit===r.a.id)list.appendChild(accForm(r.a))});
 if(d.edit&&d.edit.indexOf("new:")===0)list.appendChild(accForm(null,d.edit.slice(4)));
 w.appendChild(list);
 w.appendChild(h("div",{cls:"row"},h("button",{cls:"sec",text:t("add_xtream"),onclick:function(){d.edit="new:XTREAM";render()}}),h("button",{cls:"sec",text:t("add_m3u"),onclick:function(){d.edit="new:M3U";render()}})));
 w.appendChild(protectCard(d));
 if(n){var save=h("button",{cls:"go",text:t("save_dev"),onclick:function(){busy(save,true);say(m,t("working"));saveDevice().then(function(){render();var x=app.querySelector(".bar .msg");if(x)say(x,t("saved"),"ok")},function(e){busy(save,false);say(m,t("net"),"err")})}});
  w.appendChild(h("div",{cls:"bar"},h("div",{cls:"row"},h("span",{cls:"grow warn",text:t("pending",n)}),save),m))}
 else w.appendChild(h("div",{cls:"bar"},m));
 return w}
function protectCard(d){var c=h("details",{cls:"card",style:"margin-top:14px"}),o=settingsOf(d.doc),m=msgEl();
 c.appendChild(h("summary",{style:"font-weight:700;cursor:pointer"},t("protect"),d.set?h("span",{cls:"chip new",style:"margin-inline-start:8px",text:t("chip_edit")}):null));
 c.appendChild(h("p",{text:t("protect_hint"),style:"margin-top:8px"}));
 if(!o){c.appendChild(h("p",{cls:"warn",text:t("protect_none")}));return c}
 var cur=Object.assign({},o,d.set||{}),hasPin=!!cur.pinHash;
 var box=h("input",{type:"checkbox",id:"prot",style:"width:22px;height:22px;flex:0 0 auto"});box.checked=!!cur.srvLock;
 c.appendChild(h("div",{cls:"row"},box,h("label",{for:"prot",text:t("protect_on"),style:"margin:0"})));
 c.appendChild(h("p",{cls:hasPin?"ok":"warn",text:hasPin?t("pin_state_on"):t("pin_state_off"),style:"margin:8px 0 0"}));
 var pin=codeField(t("pin_new"),MASK.pin,{});c.appendChild(pin.el);
 c.appendChild(h("div",{style:"margin-top:12px"},h("button",{cls:"go",text:t("apply"),onclick:function(){var p=pin.input.value.trim();
  if(p&&!/^[0-9]{4,8}$/.test(p)){say(m,t("pin_bad"),"err");return}
  if(box.checked&&!hasPin&&!p){say(m,t("pin_need"),"err");return}
  (p?pinHash(p):Promise.resolve(null)).then(function(ph){var set=Object.assign({},d.set||{});set.srvLock=box.checked;if(ph){set.pinHash=ph;set.pinLen=p.length}
   // nothing different from the device: no change to send
   if(set.srvLock===!!o.srvLock&&(!set.pinHash||set.pinHash===o.pinHash))d.set=null;else d.set=set;render()})}})));
 c.appendChild(m);if(d.set)c.open=true;return c}
function accRow(r){var a=r.a,d=st.dev,row=h("div",{cls:"item"});
 var sub=a.type==="M3U"?(String(a.m3uUrl||"").indexOf("file:")===0?a.m3uUrl:shortUrl(a.m3uUrl)):(a.server||"")+(a.username?" · "+a.username:"");
 var extra=[],bad=false;if(a.type!=="M3U"){var ex=expText(a.expires,a.status);if(ex){extra.push(ex.text);bad=ex.bad}}
 if(a.status&&!/^active$/i.test(a.status)){extra.push(t("st_bad",a.status));bad=true}
 if(a.maxConnections)extra.push(t("conns",a.maxConnections));
 var chip=r.state==="new"?h("span",{cls:"chip new",text:t("chip_new")}):r.state==="edit"?h("span",{cls:"chip new",text:t("chip_edit")}):r.state==="del"?h("span",{cls:"chip gone",text:t("chip_del")}):null;
 row.appendChild(h("div",{cls:"grow"},h("div",{cls:"t"},h("span",{cls:"chip",text:a.type==="M3U"?"M3U":"Xtream"}),chip,a.name||sub),h("div",{cls:"s code",text:sub}),extra.length?h("div",{cls:"s"+(bad?" err":""),text:extra.join(" · ")}):null,ownerName(a.owner)?h("div",{cls:"s",text:t("owner")+": "+ownerName(a.owner)}):null));
 var b=h("div",{cls:"row"});
 if(r.state){b.appendChild(h("button",{cls:"sec",text:t("undo"),onclick:function(){delete d.ops[a.id];if(d.edit===a.id)d.edit=null;render()}}))}
 if(r.state!=="del"){b.appendChild(h("button",{cls:"sec",text:t("edit"),onclick:function(){d.edit=d.edit===a.id?null:a.id;render()}}));
  b.appendChild(h("button",{cls:"sec del",text:t("remove"),onclick:function(){if(!confirm(t("del_q",a.name||sub)))return;if(r.state==="new")delete d.ops[a.id];else d.ops[a.id]={del:true};d.edit=null;render()}}))}
 row.appendChild(b);return row}
/** Whole calendar months and days from now until exp (UTC), null when over: the same rule as the apps (NetMath.left). */
function left(now,exp){if(!(exp>now))return null;function plus(m){var d=new Date(now),day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+m);
 var last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();d.setUTCDate(Math.min(day,last));return d.getTime()}
 var m=0;while(m<1200&&plus(m+1)<=exp)m++;return [m,Math.floor((exp-plus(m))/86400000)]}
/** Expiry date with months and days left (only what the device last read from the server). */
function expText(exp,status){if(!(exp>0))return status&&/^active$/i.test(status)?{text:t("unlimited"),bad:false}:null;var l=left(Date.now(),exp);
 if(!l)return {text:t("expired_on",fmtDate(exp)),bad:true};
 return {text:t("expires",fmtDate(exp))+" · "+(l[0]>0?t("left_md",l[0],l[1]):l[1]>0?t("left_d",l[1]):t("left_today")),bad:false}}
function shortUrl(u){u=String(u||"");var i=u.indexOf("?");return i>0?u.slice(0,i)+"?…":u}
function profiles(){return (st.dev.doc.profiles||[]).filter(function(p){return p&&p.id})}
function ownerName(id){if(!id)return "";var p=profiles().filter(function(x){return x.id===id})[0];return p?(p.name||t("profile")):""}
function accForm(a,newType){var d=st.dev,type=a?a.type||"XTREAM":newType,f=h("form",{cls:"card",autocomplete:"off",style:"margin:6px 0 12px",onsubmit:function(e){e.preventDefault()}}),m=msgEl();
 var name=field(t("name"),{value:a?a.name||"":""}),srv=field(t("server"),{cls:"ltr",inputmode:"url",placeholder:"http://example.com:8080",value:a?a.server||"":""}),
  usr=field(t("username"),{cls:"ltr",autocapitalize:"off",spellcheck:"false",value:a?a.username||"":""}),pw=field(t("password"),{cls:"ltr",type:"password",autocapitalize:"off",spellcheck:"false",value:a?a.password||"":""}),
  url=field(t("m3u"),{cls:"ltr",inputmode:"url",placeholder:"http://…/get.php?…",value:a?a.m3uUrl||"":""}),epg=field(t("epg"),{cls:"ltr",inputmode:"url",value:a?a.epgUrl||"":""}),ua=field(t("ua"),{cls:"ltr",value:a?a.userAgent||"":""});
 var file=a&&String(a.m3uUrl||"").indexOf("file:")===0;if(file)url.input.readOnly=true;
 var show=h("button",{cls:"sec",type:"button",text:t("show"),style:"margin-top:6px",onclick:function(){var on=pw.input.type==="password";pw.input.type=on?"text":"password";show.textContent=on?t("hide"):t("show")}});
 f.appendChild(h("div",{cls:"t",text:type==="M3U"?"M3U":"Xtream Codes"}));
 f.appendChild(name.el);
 if(type==="M3U"){f.appendChild(url.el);f.appendChild(epg.el)}else{f.appendChild(srv.el);f.appendChild(usr.el);f.appendChild(pw.el);f.appendChild(show)}
 f.appendChild(ua.el);
 var ps=profiles(),own=null;if(ps.length>1){own=h("select",{cls:"f"});own.appendChild(h("option",{value:"",text:t("owner_all")}));ps.forEach(function(p){var o=h("option",{value:p.id,text:p.name||t("profile")});if(a&&a.owner===p.id)o.selected=true;own.appendChild(o)});
  f.appendChild(h("div",null,h("label",{text:t("owner")}),own))}
 var ok=h("button",{cls:"go",text:t("save"),onclick:function(){var o=a?Object.assign({},a):{id:uuid(),type:type,server:"",username:"",password:"",m3uUrl:"",epgUrl:"",userAgent:"",expires:0,maxConnections:0,status:"",timezone:"",updated:0,owner:""},note="";
  o.name=name.input.value.trim();o.epgUrl=epg.input.value.trim();o.userAgent=ua.input.value.trim();if(own)o.owner=own.value;
  if(type==="M3U"){var u=url.input.value.trim();if(!u){say(m,t("fill"),"err");return}var x=file?null:fromM3u(u);
   if(x){o.type="XTREAM";o.server=x.server;o.username=x.user;o.password=x.pass;o.m3uUrl="";note=t("detected")}else{o.type="M3U";o.m3uUrl=u;o.server="";o.username="";o.password=""}}
  else{var s=normServer(srv.input.value);if(!s||!usr.input.value.trim()){say(m,t("fill"),"err");return}o.type="XTREAM";o.server=s;o.username=usr.input.value.trim();o.password=pw.input.value.trim();o.m3uUrl=""}
  if(!o.name)o.name=o.type==="XTREAM"?o.server.replace(/^https?:\/\//,"").split(":")[0]:"M3U";
  // a changed login: the old expiry / status are no longer known (the device fills them in at its next sign-in)
  if(a&&(a.server!==o.server||a.username!==o.username||a.password!==o.password)){o.expires=0;o.maxConnections=0;o.status=""}
  d.ops[o.id]=o;d.edit=null;render();if(note){var x2=app.querySelector(".bar .msg");if(x2)say(x2,note,"ok")}}});
 f.appendChild(h("div",{cls:"row",style:"margin-top:14px"},ok,h("button",{cls:"sec",type:"button",text:t("cancel"),onclick:function(){d.edit=null;render()}})));f.appendChild(m);return f}

// ---------------------------------------------------------------- entry: #s=<id>.<key> personal link, #c=<code> device
(function(){var hsh=location.hash.slice(1),mm=/^s=([A-Za-z0-9_-]{22,43})\.([A-Za-z0-9_-]{43})$/.exec(hsh);
 if(mm){st.share={id:mm[1],key:mm[2]};st.view="share"}
 else if(hsh.indexOf("c=")===0){st.tab="code"}
 // the code / link key stay in this page only: take them out of the address bar and the history
 if(hsh)history.replaceState(null,"",location.pathname);
 setLang(lang);
 if(hsh.indexOf("c=")===0){var c=normCode(decodeURIComponent(hsh.slice(2)));var i=app.querySelector("input.code");if(i){if(isSync(c)){i.value=c;i._mask()}else i._setFree(c)}}
 if(!window.crypto||!crypto.subtle){app.textContent="This browser is too old (no Web Crypto).";}
 // a new link pasted into the same tab: start over with it
 addEventListener("hashchange",function(){if(location.hash.length>1)location.reload()});
 addEventListener("beforeunload",function(e){if(st.dev&&pendingCount(st.dev)){e.preventDefault();e.returnValue=""}})})();
</script></body></html>`;

// Browser test of the page /m against the real Worker code (D1 = node:sqlite) and the TV app's own crypto and merge,
// so a vault written by the page is exactly what the apps read. Needs Playwright + Chromium:
//   node dashboard/test/manage.e2e.mjs
import http from "node:http";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { memD1 } from "./d1.js";
import worker from "../src/worker.js";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
global.window = undefined;
for (const m of ["util", "i18n", "log", "store", "inflate", "net", "crypto", "cloud", "sync"]) require("../../tizen/js/" + m + ".js");
const FA = global.FA;

// ---------------------------------------------------------------- server
const env = { DB: memD1(), ADMIN_PASSWORD: "x" };
const srv = http.createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const r = await worker.fetch(new Request("http://127.0.0.1:" + srv.address().port + req.url, {
    method: req.method, headers: req.headers, body: req.method === "GET" || req.method === "HEAD" ? undefined : body,
  }), env, { waitUntil() {} });
  res.writeHead(r.status, Object.fromEntries(r.headers));
  res.end(Buffer.from(await r.arrayBuffer()));
});
await new Promise((r) => srv.listen(0, "127.0.0.1", r));
const BASE = "http://127.0.0.1:" + srv.address().port;

// ---------------------------------------------------------------- a device with two servers, as the TV app writes it
const CODE = FA.Cloud.newCode();
const vid = FA.Cloud.vaultId(CODE);
const t0 = Date.now() - 3600_000;
const deviceDoc = {
  v: 1,
  accounts: [
    { id: "acc-1", name: "Old server", type: "XTREAM", server: "http://old.example:8080", username: "u1", password: "p1", m3uUrl: "", epgUrl: "", userAgent: "", expires: 1893456000000, maxConnections: 2, status: "Active", timezone: "", updated: t0, owner: "" },
    { id: "acc-2", name: "Kids list", type: "M3U", server: "", username: "", password: "", m3uUrl: "http://lists.example/kids.m3u", epgUrl: "", userAgent: "", expires: 0, maxConnections: 0, status: "", timezone: "", updated: t0, owner: "prof-2" },
  ],
  profiles: [{ id: "prof-1", name: "", color: 0, kids: false, pinHash: "", updated: t0 }, { id: "prof-2", name: "Kids", color: 1, kids: true, pinHash: "", updated: t0 }],
  pdata: { "prof-1": { favLists: [], recentLive: {}, resume: {}, locked: {}, custom: {}, allowed: {}, updated: t0 } },
  tomb: {}, at: t0, settings: "{\"lang\":\"ar\"}", settingsAt: t0,
};
const sealDoc = (d) => FA.Crypto.toBase64(FA.Crypto.encryptBytes(FA.Crypto.utf8(JSON.stringify(d)), FA.Crypto.key(CODE)));
const openDoc = (b64) => JSON.parse(FA.Crypto.fromUtf8(FA.Crypto.decryptBytes(FA.Crypto.fromBase64(b64), FA.Crypto.key(CODE))));
let put = await fetch(BASE + "/v1/vault/" + vid, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ rev: 0, data: sealDoc(deviceDoc) }) });
assert.equal(put.status, 200);
const vault = async () => (await (await fetch(BASE + "/v1/vault/" + vid)).json());

// ---------------------------------------------------------------- browser
const browser = await chromium.launch();
const ctx = await browser.newContext({ locale: "ar" });
ctx.setDefaultTimeout(10000);
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("dialog", (d) => d.accept());
const btn = (p, text) => p.locator("button", { hasText: text }).first();
const field = (p, label) => p.locator("div:has(> label:text-is('" + label + "')) input").first();

await page.goto(BASE + "/m");
assert.equal(await page.getAttribute("html", "dir"), "rtl");
// sign up a manager
await btn(page, "حساب جديد").click();
await field(page, "اسم الحساب").fill("Moh");
await field(page, "كلمة السر").fill("a long secret 1");
await field(page, "كلمة السر مرة أخرى").fill("a long secret 1");
await btn(page, "إنشاء حساب جديد").click();
await page.waitForSelector("text=لا توجد أجهزة بعد");
// add the device
await btn(page, "إضافة جهاز").click();
await field(page, "اسم الجهاز أو الشخص").fill("تلفاز أحمد");
// the device shows a temporary code and leaves its sync code in the relay (Sync.offerManage of the apps)
const TEMP = FA.Cloud.newLinkCode(), tids = FA.Cloud.linkIds(TEMP);
put = await fetch(BASE + "/v1/relay/" + tids.id, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ data: FA.Cloud.seal({ t: "manage", code: CODE, dev: "FA-3B9C-2D7E", name: "Samsung TV" }, tids.key) }) });
assert.equal(put.status, 200);
// code field: digits → the shape of the temporary code with the dash by itself; a letter → the sync code's shape
const addF = field(page, "الرمز المؤقت من الجهاز أو رمز المزامنة");
await addF.pressSequentially("1234");
assert.equal(await addF.inputValue(), "1234");
assert.equal(await page.locator(".mask .ghost b").first().textContent(), "-____", "the dash is shown before it is typed");
await addF.pressSequentially("5x6");
assert.equal(await addF.inputValue(), "1234-5X6", "a letter switches to the sync code shape");
assert.equal(await page.locator(".mask .ghost b").first().textContent(), "_-____-____");
await addF.fill("");
await addF.pressSequentially("12-34 5o678");
assert.equal(await addF.inputValue(), "1234-5678", "only allowed characters, 8 digits, dash");
assert.equal(await page.locator(".mask .ghost b").first().textContent(), "");
await addF.fill("0000-0000");
await btn(page, "حفظ").click();
await page.waitForSelector("text=الرمز المؤقت غير صالح أو انتهى");
await field(page, "الرمز المؤقت من الجهاز أو رمز المزامنة").fill(TEMP.toLowerCase());
await field(page, "ملاحظة (اختياري، مثلاً البلد أو انتهاء الاشتراك)").fill("ألمانيا");
await btn(page, "حفظ").click();
await page.waitForSelector("text=تلفاز أحمد");
await page.waitForSelector("text=FA-3B9C-2D7E");
await page.screenshot({ path: "/tmp/m-devices.png", fullPage: true });

// sign out and in again: the list comes back (encrypted on the server)
await btn(page, "خروج").click();
await field(page, "اسم الحساب").fill("moh");
await field(page, "كلمة السر").fill("wrong password");
await btn(page, "دخول").click();
await page.waitForSelector("text=اسم الحساب أو كلمة السر غير صحيحة");
await field(page, "كلمة السر").fill("a long secret 1");
await btn(page, "دخول").click();
await page.waitForSelector("text=تلفاز أحمد");
const row = await env.DB.prepare("SELECT data FROM mgr WHERE user = 'moh'").first();
assert.ok(!row.data.includes("أحمد") && !Buffer.from(row.data, "base64").toString("utf8").includes(CODE), "the server only has ciphertext");

// open the device's subscriptions
await btn(page, "الاشتراكات").click();
await page.waitForSelector("text=Old server");
assert.ok(await page.locator("text=الملف الشخصي: Kids").count(), "owner profile shown");
// expiry with months and days left (same rule as the apps), and the refresh button reads the vault again
const oldText = await page.locator(".item", { hasText: "Old server" }).textContent();
assert.match(oldText, /متبقٍ \d+ شهر و\d+ يوم/, "months and days left: " + oldText);
await btn(page, "تحديث").click();
await page.waitForSelector("text=✓ حُدّث من الجهاز");
// edit the Xtream server: new password
await page.locator(".item", { hasText: "Old server" }).locator("button", { hasText: "تعديل" }).click();
await field(page, "كلمة المرور").fill("p1-new");
await page.locator("form button", { hasText: "حفظ" }).click();
// delete the M3U list
await page.locator(".item", { hasText: "Kids list" }).locator("button", { hasText: "حذف" }).click();
// add an Xtream server from a full M3U link (detected like in the apps)
await btn(page, "+ قائمة M3U").click();
await field(page, "رابط القائمة (M3U/M3U8)").fill("http://new.example:80/get.php?username=ahmad&password=s%26cret&type=m3u_plus");
await page.locator("form button", { hasText: "حفظ" }).click();
await page.waitForSelector("text=تغييرات غير محفوظة: 3");
await page.screenshot({ path: "/tmp/m-editor.png", fullPage: true });

// meanwhile the device itself writes (another favourite list): the page must merge, not overwrite
const mid = await vault();
const devDoc = openDoc(mid.data);
devDoc.pdata["prof-1"].favLists.push({ id: "fav-1", name: "Sport", accountId: "acc-1", items: ["1"], updated: Date.now() });
devDoc.at = Date.now();
put = await fetch(BASE + "/v1/vault/" + vid, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ rev: mid.rev, data: sealDoc(devDoc) }) });
assert.equal(put.status, 200);

await btn(page, "حفظ على الجهاز").click();
await page.waitForSelector("text=✓ حُفظ");
const after = openDoc((await vault()).data);
const acc1 = after.accounts.find((a) => a.id === "acc-1");
assert.equal(acc1.password, "p1-new");
assert.equal(acc1.expires, 0, "changed login: expiry unknown until the device signs in");
assert.ok(acc1.updated > t0);
assert.ok(!after.accounts.some((a) => a.id === "acc-2"), "deleted");
assert.ok(after.tomb["acc:acc-2"] > t0, "tombstone so the devices delete it too");
const added = after.accounts.find((a) => a.server === "http://new.example:80");
assert.equal(added.type, "XTREAM");
assert.equal(added.username, "ahmad");
assert.equal(added.password, "s&cret");
assert.equal(after.pdata["prof-1"].favLists[0].name, "Sport", "the device's own change survived");
assert.equal(after.settings, deviceDoc.settings, "everything else untouched");

// the TV app merges it into its local copy (local = the old state): new server in, deleted one out
const merged = FA.Sync.merge(deviceDoc, after);
assert.deepEqual(merged.accounts.map((a) => a.id).sort(), ["acc-1", added.id].sort());
assert.equal(merged.accounts.find((a) => a.id === "acc-1").password, "p1-new");

// lock the servers on the device with a new PIN
await page.locator("summary", { hasText: "حماية السيرفرات على الجهاز" }).click();
await page.waitForSelector("text=لا يوجد رمز سري على الجهاز بعد");
await page.locator("#prot").check();
await btn(page, "تطبيق").click();
await page.waitForSelector("text=اكتب رمزاً سرياً للجهاز أولاً.");
await field(page, "رمز سري جديد للجهاز (4 أرقام على الأقل، اختياري إذا كان موجوداً)").fill("2468");
await btn(page, "تطبيق").click();
await page.waitForSelector("text=تغييرات غير محفوظة: 1");
await btn(page, "حفظ على الجهاز").click();
await page.waitForSelector("text=✓ حُفظ");
const locked = openDoc((await vault()).data);
const st = JSON.parse(locked.settings);
assert.equal(st.srvLock, true);
assert.equal(st.pinHash, FA.Store.hash("2468"), "same PIN hash as the apps");
assert.equal(st.pinLen, 4, "PIN length for the PIN pads");
assert.equal(st.lang, "ar", "other settings kept");
assert.ok(locked.settingsAt > deviceDoc.settingsAt, "newer than the device's, so the devices take it");
assert.deepEqual(FA.Sync.settingsPatch(locked.settings), { pinHash: FA.Store.hash("2468"), pinLen: 4, srvLock: true });
await page.screenshot({ path: "/tmp/m-protect.png", fullPage: true });

// personal link for this device
await btn(page, "→ رجوع").click();
await btn(page, "رابط شخصي").click();
await field(page, "كلمة سر الرابط (6 أحرف على الأقل)").fill("ahmad-123");
await btn(page, "إنشاء الرابط").click();
const link = await page.locator("input[readonly]").inputValue();
assert.match(link, /\/m#s=[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}$/);
await page.screenshot({ path: "/tmp/m-link.png", fullPage: true });

const ctx2 = await browser.newContext({ locale: "de" });
const p2 = await ctx2.newPage();
p2.on("pageerror", (e) => errors.push(String(e)));
p2.on("dialog", (d) => d.accept());
await p2.goto(link);
assert.equal(new URL(p2.url()).hash, "", "the link key leaves the address bar");
await field(p2, "Passwort").fill("nope");
await btn(p2, "Öffnen").click();
await p2.waitForSelector("text=Falsches Passwort.");
await field(p2, "Passwort").fill("ahmad-123");
await btn(p2, "Öffnen").click();
await p2.waitForSelector("text=new.example");
assert.equal(await p2.locator("text=Meine Geräte").count(), 0, "a link holder does not see the manager's list");
await p2.locator(".item", { hasText: "Old server" }).locator("button", { hasText: "Entfernen" }).click();
await btn(p2, "Auf dem Gerät speichern").click();
await p2.waitForSelector("text=✓ Gespeichert");
assert.ok(!openDoc((await vault()).data).accounts.some((a) => a.id === "acc-1"));

// revoke: the link no longer opens
await page.reload();
await field(page, "اسم الحساب").fill("moh");
await field(page, "كلمة السر").fill("a long secret 1");
await btn(page, "دخول").click();
await page.waitForSelector("text=آخر استخدام");
await btn(page, "رابط شخصي").click();
await btn(page, "إلغاء الرابط").click();
await page.waitForSelector("text=بدون رابط شخصي");
await p2.goto("about:blank");
await p2.goto(link);
await field(p2, "Passwort").fill("ahmad-123");
await btn(p2, "Öffnen").click();
await p2.waitForSelector("text=Dieser Link wurde widerrufen");

// direct: /m#c=<code>
const p3 = await (await browser.newContext({ locale: "en" })).newPage();
await p3.goto(BASE + "/m#c=" + CODE);
assert.equal(await field(p3, "Temporary code from the device, or the sync code").inputValue(), CODE);
await btn(p3, "Open").click();
await p3.waitForSelector("text=new.example");
// a code without vault
await p3.goto(BASE + "/m#c=" + FA.Cloud.newCode());
await btn(p3, "Open").click();
await p3.waitForSelector("text=Nothing found for this code");

// an own pass phrase from before the sync codes (the apps' QR encodes it)
const PHRASE = "Mein altes Passwort 7";
const pvid = FA.Cloud.vaultId(PHRASE);
const pdoc = Object.assign({}, deviceDoc, { accounts: [Object.assign({}, deviceDoc.accounts[0], { id: "acc-p", name: "Phrase server" })] });
put = await fetch(BASE + "/v1/vault/" + pvid, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ rev: 0, data: FA.Crypto.toBase64(FA.Crypto.encryptBytes(FA.Crypto.utf8(JSON.stringify(pdoc)), FA.Crypto.key(PHRASE))) }) });
assert.equal(put.status, 200);
await p3.goto("about:blank");
await p3.goto(BASE + "/m#c=" + encodeURIComponent(PHRASE));
assert.equal(await field(p3, "Temporary code from the device, or the sync code").inputValue(), PHRASE);
await btn(p3, "Open").click();
await p3.waitForSelector("text=Phrase server");

assert.deepEqual(errors, []);
await browser.close();
srv.close();
console.log("manage e2e: all passed");
process.exit(0);

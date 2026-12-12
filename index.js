// WynStore API - Cloudflare Worker + D1
// Static files (public/) dihidang oleh Cloudflare; Worker ni handle /api/* sahaja.

// RM 0.39 / 10 Robux = RM 0.039 / Robux (dibundar ke sen)
const STATUSES = ["Menunggu", "Diproses", "Limit", "Siap", "Ditolak"];
const DEFAULT_CFG = { open: "11:00", close: "23:00", closed: false, always: false };
const enc = new TextEncoder();

let inited = false;
async function init(db) {
  if (inited) return;
  await db.batch([
    db.prepare("CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)"),
    db.prepare("CREATE TABLE IF NOT EXISTS promos (code TEXT PRIMARY KEY, discount REAL NOT NULL, expires TEXT NOT NULL DEFAULT '')"),
    db.prepare("CREATE TABLE IF NOT EXISTS orders (id TEXT PRIMARY KEY, username TEXT, real_name TEXT, phone TEXT, robux INTEGER, total REAL, promo TEXT, status TEXT, receipt TEXT, ts INTEGER)"),
    db.prepare("CREATE TABLE IF NOT EXISTS reviews (id INTEGER PRIMARY KEY AUTOINCREMENT, stars INTEGER, text TEXT, ts INTEGER)"),
    db.prepare("CREATE TABLE IF NOT EXISTS proofs (id INTEGER PRIMARY KEY AUTOINCREMENT, caption TEXT, photo TEXT, ts INTEGER)"),
    db.prepare("INSERT OR IGNORE INTO kv (k,v) VALUES ('stock','0')"),
    db.prepare("INSERT OR IGNORE INTO kv (k,v) VALUES ('note','')"),
    db.prepare("INSERT OR IGNORE INTO kv (k,v) VALUES ('config',?)").bind(JSON.stringify(DEFAULT_CFG)),
  ]);
  // Column baru (error "duplicate column" diabaikan kalau dah wujud)
  try { await db.prepare("ALTER TABLE reviews ADD COLUMN photo TEXT").run(); } catch (e) {}
  try { await db.prepare("ALTER TABLE reviews ADD COLUMN name TEXT DEFAULT ''").run(); } catch (e) {}
  try { await db.prepare("ALTER TABLE orders ADD COLUMN renewed INTEGER DEFAULT 0").run(); } catch (e) {}
  try { await db.prepare("ALTER TABLE orders ADD COLUMN display TEXT DEFAULT ''").run(); } catch (e) {}
  try { await db.prepare("ALTER TABLE promos ADD COLUMN shown INTEGER DEFAULT 0").run(); } catch (e) {}
  inited = true;
}

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const fail = (error, status = 400) => json({ error }, status);

// Waktu Malaysia (UTC+8)
function myt() {
  const p = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kuala_Lumpur", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date());
  const g = (t) => p.find((x) => x.type === t).value;
  return { date: `${g("year")}-${g("month")}-${g("day")}`, min: +g("hour") * 60 + +g("minute") };
}
const toMin = (s) => { const [a, b] = String(s).split(":"); return +a * 60 + +b; };
const validTime = (s) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

async function getCfg(db) {
  const r = await db.prepare("SELECT v FROM kv WHERE k='config'").first();
  let c = {}; try { c = JSON.parse(r.v); } catch {}
  return { ...DEFAULT_CFG, ...c };
}
const getStock = async (db) => +(await db.prepare("SELECT v FROM kv WHERE k='stock'").first()).v || 0;
function isOpen(cfg) {
  if (cfg.closed) return false;
  if (cfg.always) return true; // Open 24 jam
  const m = myt().min;
  const o = toMin(cfg.open), c = toMin(cfg.close);
  if (o === c) return true; // sama = 24 jam
  return o < c ? (m >= o && m < c) : (m >= o || m < c); // support lepas tengah malam
}
const price = (n) => Math.round((n * 39) / 10) / 100;

async function checkPromo(db, code) {
  code = String(code || "").trim().toUpperCase().slice(0, 40);
  if (!code) return { error: "Masukkan kod promo" };
  const p = await db.prepare("SELECT * FROM promos WHERE code=?").bind(code).first();
  if (!p) return { error: "Kod tidak sah" };
  if (p.expires && myt().date > p.expires) return { error: "Kod sudah tamat" };
  return { code, discount: p.discount };
}

// ---------- Auth admin ----------
async function hmac(secret, msg) {
  const k = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const s = await crypto.subtle.sign("HMAC", k, enc.encode(msg));
  return [...new Uint8Array(s)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const same = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
async function makeToken(env) {
  const exp = Date.now() + 30 * 864e5;
  return exp + "." + (await hmac(env.ADMIN_PASSWORD, "admin:" + exp));
}
async function isAdmin(req, env) {
  if (!env.ADMIN_PASSWORD) return false;
  const t = (req.headers.get("authorization") || "").replace(/^Bearer /, "");
  const [exp, sig] = t.split(".");
  if (!exp || !sig || +exp < Date.now()) return false;
  return same(sig, await hmac(env.ADMIN_PASSWORD, "admin:" + exp));
}

// "daniel123" -> "da***" (nama penuh tak keluar dari server)
const maskName = (u) => { const a = Array.from(String(u || "").trim()); if (!a.length) return ""; return a.slice(0, a.length > 3 ? 2 : 1).join("") + "***"; };

const clean = (s, n) => String(s ?? "").trim().slice(0, n);
async function body(req) { try { return await req.json(); } catch { return {}; } }

// data:image/...;base64,... -> Response gambar
function dataUrlResponse(dataUrl, cache) {
  const [head, b64] = dataUrl.split(",");
  const bin = atob(b64), bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Response(bytes, { headers: { "content-type": head.slice(5, head.indexOf(";")), "cache-control": cache } });
}

// ---------- Roblox lookup (username -> id + avatar) ----------
// return: {id,name,displayName,img} | {notFound:true} | null (Roblox tak dapat dicapai)
async function robloxLookup(name) {
  name = String(name || "").trim().replace(/^@/, "");
  if (!/^[A-Za-z0-9_]{3,20}$/.test(name)) return { notFound: true };
  try {
    const r = await fetch("https://users.roblox.com/v1/usernames/users", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ usernames: [name], excludeBannedUsers: true }),
    });
    if (!r.ok) return null;
    const u = ((await r.json()).data || [])[0];
    if (!u) return { notFound: true };
    let img = "";
    try {
      const t = await fetch(`https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${u.id}&size=150x150&format=Png&isCircular=false`);
      img = ((await t.json()).data || [])[0]?.imageUrl || "";
    } catch (e) {}
    if (!img) img = `https://www.roblox.com/headshot-thumbnail/image?userId=${u.id}&width=150&height=150&format=png`;
    return { id: u.id, name: u.name, displayName: u.displayName, img };
  } catch (e) { return null; }
}

// ---------- Notification Telegram ----------
// Kalau ada gambar -> sendPhoto (caption = text). Kalau gagal -> sendMessage biasa.
async function tg(env, text, img, buttons) {
  if (!env.BOT_TOKEN || !env.CHAT_ID) return;
  const call = (method, payload) => fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: env.CHAT_ID, ...(buttons ? { reply_markup: { inline_keyboard: buttons } } : {}), ...payload }),
  });
  try {
    if (img) { const r = await call("sendPhoto", { photo: img, caption: text }); if (r.ok) return; }
    await call("sendMessage", { text });
  } catch (e) {}
}

// Nombor telefon Malaysia -> format wa.me (60xxxxxxxxx)
function waNumber(phone) {
  let d = String(phone || "").replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("0")) d = "60" + d.slice(1);
  else if (d.startsWith("1")) d = "60" + d;
  return d;
}

const LIMIT_MSG =
`Hello Customer👋🏻
Saya Wyn🥰 Admin dari Wynstore. Account roblox awak sedang limit. Jadi saya tak dapat nak proses robux awak.

Cara check limit robux :

*Garis 3 - setting - robux - transaction history*
🎀Tengok *robux transfer received*
🎀Limit acc baru *500 sehari / 1k sebulan*
🎀Limit acc lama *5k sehari / 10k sebulan*
🎀Naikkan *Get higher limit* dan *Secure email* . Cara ini hanya berlaku di acc lama sahaja.`;

const waLimitUrl = (phone) => `https://wa.me/${waNumber(phone)}?text=${encodeURIComponent(LIMIT_MSG)}`;

async function notifyTelegram(env, o) {
  const text =
    `🛒 Order baru WynStore\n` +
    `Roblox: ${o.username}\n` +
    (o.avatar ? `Display: ${o.avatar.displayName}\nProfil: https://www.roblox.com/users/${o.avatar.id}/profile\n` : "") +
    `Phone: ${o.phone}\n` +
    `Robux: ${o.robux}\n` +
    `Jumlah: RM ${o.total.toFixed(2)}` +
    (o.code ? `\nPromo: ${o.code}` : "");
  const buttons = [[{ text: "💬 WhatsApp: Akaun Limit", url: waLimitUrl(o.phone) }]];
  await tg(env, text, o.avatar && o.avatar.img, buttons);
}

async function notifyText(env, text, img) { await tg(env, text, img); }

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const path = url.pathname.replace(/\/+$/, "");
    const m = req.method;
    if (!path.startsWith("/api/")) return fail("Tak jumpa", 404);
    const db = env.DB;
    if (!db) return fail("Database D1 belum disambung (binding DB).", 500);
    try {
      await init(db);

      // ===== Public =====
      if (path === "/api/state" && m === "GET") {
        const cfg = await getCfg(db);
        return json({ open: isOpen(cfg), openTime: cfg.open, closeTime: cfg.close, always: !!cfg.always, stock: await getStock(db) });
      }

      if (path === "/api/avatar" && m === "GET") {
        const r = await robloxLookup(url.searchParams.get("u"));
        if (!r) return fail("Tak dapat semak Roblox sekarang.", 502);
        if (r.notFound) return json({ found: false });
        return json({ found: true, name: r.name, displayName: r.displayName, img: r.img });
      }

      // Semak order: no invois / no phone / username (info terhad sahaja)
      if (path === "/api/lookup" && m === "GET") {
        const q = clean(url.searchParams.get("q"), 40).replace(/^@/, "");
        if (q.length < 3) return fail("Masukkan sekurang-kurangnya 3 aksara.");
        const digits = q.replace(/\D/g, "");
        const last9 = digits.length >= 9 ? digits.slice(-9) : "";
        const r = await db.prepare(
          "SELECT id, status, robux, ts FROM orders WHERE id = ?1 COLLATE NOCASE OR username = ?1 COLLATE NOCASE " +
          "OR (?2 != '' AND SUBSTR(REPLACE(REPLACE(REPLACE(phone,'-',''),' ',''),'+',''),-9) = ?2) ORDER BY ts DESC LIMIT 5"
        ).bind(q, last9).all();
        return json(r.results);
      }

      // Kod promo yang admin tekan "Paparkan" (kod lain kekal tersembunyi tapi masih sah)
      if (path === "/api/promos" && m === "GET") {
        const r = await db.prepare("SELECT code, discount FROM promos WHERE shown = 1 AND (expires = '' OR expires >= ?) ORDER BY code").bind(myt().date).all();
        return json(r.results);
      }

      if (path === "/api/promo" && m === "POST") {
        const r = await checkPromo(db, (await body(req)).code);
        return r.error ? fail(r.error) : json(r);
      }

      if (path === "/api/order" && m === "POST") {
        const b = await body(req);
        let username = clean(b.username, 40).replace(/^@/, ""); const phone = clean(b.phone, 20);
        const robux = Math.floor(+b.robux);
        const receipt = String(b.receipt || "");
        if (!username || !phone) return fail("Sila lengkapkan maklumat.");
        if (!(Number.isInteger(+b.robux) && robux >= 10 && robux <= 1000000)) return fail("Minimum 10 Robux.");
        if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(receipt) || receipt.length > 700000) return fail("Resit tidak sah / terlalu besar.");
        const cfg = await getCfg(db);
        if (!isOpen(cfg)) return fail("Maaf, kedai sedang tutup.");

        // Semak username di Roblox (server-side). Tak jumpa = tolak; Roblox down = teruskan tanpa avatar.
        const avatar = await robloxLookup(username);
        if (avatar && avatar.notFound) return fail("Username Roblox tidak dijumpai. Sila semak ejaan.");
        if (avatar) username = avatar.name;

        let code = "", disc = 0;
        if (b.promo) {
          const p = await checkPromo(db, b.promo);
          if (p.error) return fail(p.error);
          code = p.code; disc = p.discount;
        }
        const total = Math.round(price(robux) * (1 - disc / 100) * 100) / 100;

        // tolak stok secara atomik
        const upd = await db.prepare("UPDATE kv SET v = CAST(CAST(v AS INTEGER) - ?1 AS TEXT) WHERE k='stock' AND CAST(v AS INTEGER) >= ?1").bind(robux).run();
        if (!upd.meta.changes) return fail("Stok tidak cukup.");
        const id = "o" + Date.now().toString(36) + crypto.randomUUID().slice(0, 6);
        try {
          await db.prepare("INSERT INTO orders (id,username,phone,robux,total,promo,status,receipt,ts) VALUES (?,?,?,?,?,?,?,?,?)")
            .bind(id, username, phone, robux, total, code, "Menunggu", receipt, Date.now()).run();
        } catch (e) {
          await db.prepare("UPDATE kv SET v = CAST(CAST(v AS INTEGER) + ?1 AS TEXT) WHERE k='stock'").bind(robux).run();
          throw e;
        }

        // Hantar notification ke Telegram
        await notifyTelegram(env, { username, phone, robux, total, code, avatar });

        return json({ id, total });
      }

      let mm;
      if ((mm = path.match(/^\/api\/order\/([\w-]+)$/)) && m === "GET") {
        const o = await db.prepare("SELECT status, robux FROM orders WHERE id=?").bind(mm[1]).first();
        return o ? json(o) : fail("Order tak jumpa", 404);
      }

      // Customer hantar username baru bila order status Limit
      if ((mm = path.match(/^\/api\/order\/([\w-]+)\/username$/)) && m === "POST") {
        let u = clean((await body(req)).username, 40).replace(/^@/, "");
        if (!u) return fail("Sila isi username.");
        const av = await robloxLookup(u);
        if (av && av.notFound) return fail("Username Roblox tidak dijumpai.");
        if (av) u = av.name;
        const o = await db.prepare("SELECT username, robux FROM orders WHERE id=?").bind(mm[1]).first();
        if (!o) return fail("Order tak jumpa", 404);
        const upd = await db.prepare("UPDATE orders SET username=?, status='Menunggu' WHERE id=? AND status='Limit'").bind(u, mm[1]).run();
        if (!upd.meta.changes) return fail("Order ini tidak perlu tukar username.");
        await notifyText(env, `🔁 Customer hantar semula (selepas Limit)\nUsername baru: ${u}\nUsername lama: ${o.username}\nRobux: ${o.robux}` + (av ? `\nProfil: https://www.roblox.com/users/${av.id}/profile` : ""), av && av.img);
        return json({ ok: true });
      }

      if (path === "/api/rating" && m === "GET") {
        const r = await db.prepare("SELECT COUNT(*) AS n, AVG(stars) AS a FROM reviews").first();
        return json({ count: r.n || 0, avg: r.a ? Math.round(r.a * 10) / 10 : 0 });
      }

      if (path === "/api/reviews" && m === "GET") {
        const r = await db.prepare("SELECT id, stars, text, name, ts, (photo IS NOT NULL AND photo != '') AS hasPhoto FROM reviews ORDER BY ts DESC LIMIT 100").all();
        return json(r.results);
      }
      if (path === "/api/reviews" && m === "POST") {
        const b = await body(req);
        const text = clean(b.text, 300);
        const stars = Math.min(5, Math.max(1, Math.floor(+b.stars) || 5));
        const photo = String(b.photo || "");
        if (!text) return fail("Tulis review dahulu.");
        if (photo && (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(photo) || photo.length > 300000)) return fail("Gambar tak sah / terlalu besar.");
        // nama auto dari order pembeli (username Roblox, di-mask)
        let name = "";
        const oid = String(b.order || "");
        if (/^[\w-]+$/.test(oid)) {
          const o = await db.prepare("SELECT username FROM orders WHERE id=?").bind(oid).first();
          if (o) name = maskName(o.username);
        }
        await db.prepare("INSERT INTO reviews (stars,text,ts,photo,name) VALUES (?,?,?,?,?)").bind(stars, text, Date.now(), photo, name).run();
        return json({ ok: true });
      }

      // Gambar review
      if ((mm = path.match(/^\/api\/review\/(\d+)\/photo$/)) && m === "GET") {
        const o = await db.prepare("SELECT photo FROM reviews WHERE id=?").bind(+mm[1]).first();
        if (!o || !o.photo) return fail("Tak jumpa", 404);
        return dataUrlResponse(o.photo, "public, max-age=86400");
      }

      // Bukti jualan (public)
      if (path === "/api/proofs" && m === "GET") {
        const r = await db.prepare("SELECT id, caption, ts FROM proofs ORDER BY ts DESC LIMIT 30").all();
        return json(r.results);
      }
      if ((mm = path.match(/^\/api\/proof\/(\d+)\/photo$/)) && m === "GET") {
        const o = await db.prepare("SELECT photo FROM proofs WHERE id=?").bind(+mm[1]).first();
        if (!o || !o.photo) return fail("Tak jumpa", 404);
        return dataUrlResponse(o.photo, "public, max-age=86400");
      }

      // ===== Admin =====
      if (path === "/api/admin/login" && m === "POST") {
        if (!env.ADMIN_PASSWORD) return fail("ADMIN_PASSWORD belum diset di Cloudflare.", 503);
        const pw = String((await body(req)).password || "");
        const ok = same(await hmac(env.ADMIN_PASSWORD, "login"), await hmac(pw, "login")) && pw.length > 0;
        if (!ok) return fail("Password salah.", 401);
        return json({ token: await makeToken(env) });
      }

      if (path.startsWith("/api/admin/")) {
        if (!(await isAdmin(req, env))) return fail("Tidak dibenarkan", 401);

        if (path === "/api/admin/data" && m === "GET") {
          const [cfg, stock, promos, orders, reviews, proofs, sales, noteRow] = await Promise.all([
            getCfg(db), getStock(db),
            db.prepare("SELECT code, discount, expires, shown FROM promos ORDER BY code").all(),
            db.prepare("SELECT id, username, phone, robux, total, promo, status, ts FROM orders ORDER BY ts DESC LIMIT 100").all(),
            db.prepare("SELECT id, stars, text, name, ts, (photo IS NOT NULL AND photo != '') AS hasPhoto FROM reviews ORDER BY ts DESC LIMIT 50").all(),
            db.prepare("SELECT id, caption, ts FROM proofs ORDER BY ts DESC LIMIT 50").all(),
            db.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(total),0) AS rm, COALESCE(SUM(robux),0) AS rb FROM orders WHERE status='Siap' AND COALESCE(renewed,0)=0").first(),
            db.prepare("SELECT v FROM kv WHERE k='note'").first(),
          ]);
          return json({ config: cfg, stock, promos: promos.results, orders: orders.results, reviews: reviews.results, proofs: proofs.results, sales, note: noteRow ? noteRow.v : "" });
        }

        if (path === "/api/admin/stock" && m === "POST") {
          const n = Math.floor(+(await body(req)).left);
          if (!(n >= 0)) return fail("Nombor tak sah");
          await db.prepare("UPDATE kv SET v=? WHERE k='stock'").bind(String(n)).run();
          return json({ ok: true });
        }

        // Renew rekod jualan: order tak dipadam, cuma tak dikira lagi dalam jumlah
        if (path === "/api/admin/sales/renew" && m === "POST") {
          await db.prepare("UPDATE orders SET renewed=1 WHERE status='Siap'").run();
          return json({ ok: true });
        }

        if (path === "/api/admin/note" && m === "POST") {
          const text = String((await body(req)).text ?? "").slice(0, 5000);
          await db.prepare("INSERT OR REPLACE INTO kv (k,v) VALUES ('note',?)").bind(text).run();
          return json({ ok: true });
        }

        if (path === "/api/admin/config" && m === "POST") {
          const b = await body(req);
          const cur = await getCfg(db);
          const cfg = {
            open: validTime(b.open) ? b.open : cur.open,
            close: validTime(b.close) ? b.close : cur.close,
            closed: !!b.closed,
            always: !!b.always,
          };
          await db.prepare("UPDATE kv SET v=? WHERE k='config'").bind(JSON.stringify(cfg)).run();
          return json({ ok: true });
        }

        if (path === "/api/admin/promo" && m === "POST") {
          const b = await body(req);
          const code = clean(b.code, 40).toUpperCase(), d = +b.discount;
          const exp = /^\d{4}-\d{2}-\d{2}$/.test(b.expires || "") ? b.expires : "";
          if (!code || !(d > 0 && d <= 100)) return fail("Kod / diskaun tak sah");
          await db.prepare("INSERT INTO promos (code,discount,expires) VALUES (?,?,?) ON CONFLICT(code) DO UPDATE SET discount=excluded.discount, expires=excluded.expires").bind(code, d, exp).run();
          return json({ ok: true });
        }

        if (path === "/api/admin/promo-show" && m === "POST") {
          const b = await body(req);
          await db.prepare("UPDATE promos SET shown=? WHERE code=?").bind(b.shown ? 1 : 0, clean(b.code, 40).toUpperCase()).run();
          return json({ ok: true });
        }

        if ((mm = path.match(/^\/api\/admin\/promo\/(.+)$/)) && m === "DELETE") {
          await db.prepare("DELETE FROM promos WHERE code=?").bind(decodeURIComponent(mm[1])).run();
          return json({ ok: true });
        }

        if (path === "/api/admin/proof" && m === "POST") {
          const b = await body(req);
          const caption = clean(b.caption, 200), photo = String(b.photo || "");
          if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(photo) || photo.length > 600000) return fail("Gambar tak sah / terlalu besar.");
          await db.prepare("INSERT INTO proofs (caption,photo,ts) VALUES (?,?,?)").bind(caption, photo, Date.now()).run();
          return json({ ok: true });
        }

        if ((mm = path.match(/^\/api\/admin\/proof\/(\d+)$/)) && m === "DELETE") {
          await db.prepare("DELETE FROM proofs WHERE id=?").bind(+mm[1]).run();
          return json({ ok: true });
        }

        if ((mm = path.match(/^\/api\/admin\/review\/(\d+)$/)) && m === "DELETE") {
          await db.prepare("DELETE FROM reviews WHERE id=?").bind(+mm[1]).run();
          return json({ ok: true });
        }

        if ((mm = path.match(/^\/api\/admin\/order\/([\w-]+)\/status$/)) && m === "POST") {
          const s = (await body(req)).status;
          if (!STATUSES.includes(s)) return fail("Status tak sah");
          // renewed reset bila status berubah (supaya order yang siap semula dikira balik)
          await db.prepare("UPDATE orders SET renewed = CASE WHEN status != ?1 THEN 0 ELSE COALESCE(renewed,0) END, status = ?1 WHERE id = ?2").bind(s, mm[1]).run();
          return json({ ok: true });
        }

        // Padam order + pulangkan stok (kecuali status Siap)
        if ((mm = path.match(/^\/api\/admin\/order\/([\w-]+)$/)) && m === "DELETE") {
          const o = await db.prepare("SELECT robux, status FROM orders WHERE id=?").bind(mm[1]).first();
          if (!o) return fail("Order tak jumpa", 404);
          const del = await db.prepare("DELETE FROM orders WHERE id=?").bind(mm[1]).run();
          if (del.meta.changes && o.status !== "Siap") {
            await db.prepare("UPDATE kv SET v = CAST(CAST(v AS INTEGER) + ?1 AS TEXT) WHERE k='stock'").bind(o.robux).run();
          }
          return json({ ok: true });
        }

        if ((mm = path.match(/^\/api\/admin\/receipt\/([\w-]+)$/)) && m === "GET") {
          const o = await db.prepare("SELECT receipt FROM orders WHERE id=?").bind(mm[1]).first();
          if (!o) return fail("Tak jumpa", 404);
          return dataUrlResponse(o.receipt, "private, max-age=3600");
        }
      }

      return fail("Tak jumpa", 404);
    } catch (e) {
      return fail("Ralat server: " + (e && e.message ? e.message : e), 500);
    }
  },
};

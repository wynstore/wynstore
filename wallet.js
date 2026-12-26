// WynStore Wallet - letak sebelah index.js
let siap = false;
const out = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const no = (e, s = 400) => out({ error: e }, s);
const rand = () => crypto.randomUUID().replace(/-/g, "");
const digits = (v) => String(v || "").replace(/\D/g, "");
const IMG = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const BAKI = "(SELECT COALESCE(SUM(amt),0) FROM wtop WHERE uid=?1 AND status='ok') - (SELECT COALESCE(SUM(b.amt),0) FROM wbuy b LEFT JOIN orders o ON o.id=b.oid WHERE b.uid=?1 AND COALESCE(o.status,'')!='Ditolak')";

async function hash(pin, salt) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const b = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(salt), iterations: 10000 }, k, 256);
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
async function init(db) {
  if (siap) return;
  await db.batch([
    db.prepare("CREATE TABLE IF NOT EXISTS wusers (id TEXT PRIMARY KEY, name TEXT, phone TEXT UNIQUE, rblx TEXT, salt TEXT, pin TEXT, tok TEXT, fails INTEGER DEFAULT 0, lock INTEGER DEFAULT 0)"),
    db.prepare("CREATE TABLE IF NOT EXISTS wtop (id TEXT PRIMARY KEY, uid TEXT, amt REAL, method TEXT, receipt TEXT, status TEXT, ts INTEGER)"),
    db.prepare("CREATE TABLE IF NOT EXISTS wbuy (oid TEXT PRIMARY KEY, uid TEXT, amt REAL, ts INTEGER)"),
  ]);
  siap = true;
}
// semak PIN, kunci 15 minit lepas 5 kali salah
async function checkPin(db, u, pin) {
  if (u.lock > Date.now()) return "Terlalu banyak cubaan. Cuba lagi 15 minit.";
  const r = await db.prepare("UPDATE wusers SET fails=fails+1 WHERE id=? AND fails<5").bind(u.id).run();
  if (r.meta.changes && (await hash(pin, u.salt)) === u.pin) {
    await db.prepare("UPDATE wusers SET fails=0 WHERE id=?").bind(u.id).run();
    return "";
  }
  await db.prepare("UPDATE wusers SET lock=?, fails=0 WHERE id=? AND fails>=5").bind(Date.now() + 9e5, u.id).run();
  return "No phone atau PIN salah.";
}

export async function wallet(req, env, path, h) {
  const db = env.DB, m = req.method;
  await init(db);
  let x;
  // Padam order yang belum Siap: pulangkan duit wallet (route asal tetap jalan lepas ni)
  if (m === "DELETE" && (x = path.match(/^\/api\/admin\/order\/([\w-]+)$/))) {
    if (await h.isAdmin(req, env)) await db.prepare("DELETE FROM wbuy WHERE oid=?1 AND EXISTS (SELECT 1 FROM orders WHERE id=?1 AND status!='Siap')").bind(x[1]).run();
    return null;
  }
  if (path.startsWith("/api/admin/wallet")) {
    if (!(await h.isAdmin(req, env))) return no("Tidak dibenarkan", 401);
    if (path === "/api/admin/wallet" && m === "GET") {
      const r = await db.prepare("SELECT t.id, t.amt, t.method, t.status, t.ts, u.name, u.phone, u.rblx FROM wtop t JOIN wusers u ON u.id=t.uid WHERE t.status!='no' ORDER BY (t.status='wait') DESC, t.ts DESC LIMIT 100").all();
      return out(r.results);
    }
    if ((x = path.match(/^\/api\/admin\/wallet\/receipt\/(\w+)$/))) {
      const r = await db.prepare("SELECT receipt FROM wtop WHERE id=?").bind(x[1]).first();
      return r ? out(r) : no("Tak jumpa", 404);
    }
    const b = await req.json().catch(() => ({}));
    if (path === "/api/admin/wallet/pin" && m === "POST") {
      if (!/^\d{4}$/.test(b.pin)) return no("PIN mesti 4 nombor.");
      const salt = rand();
      const r = await db.prepare("UPDATE wusers SET salt=?, pin=?, tok='', fails=0, lock=0 WHERE phone=?").bind(salt, await hash(b.pin, salt), digits(b.phone)).run();
      return r.meta.changes ? out({ ok: true }) : no("No phone tak jumpa.");
    }
    if ((x = path.match(/^\/api\/admin\/wallet\/(\w+)$/)) && m === "POST") {
      await db.prepare("UPDATE wtop SET status=? WHERE id=? AND status='wait'").bind(b.ok ? "ok" : "no", x[1]).run();
      return out({ ok: true });
    }
    return no("Tak jumpa", 404);
  }
  if (!path.startsWith("/api/wallet/")) return null;
  const b = m === "POST" ? await req.json().catch(() => ({})) : {};

  if (path === "/api/wallet/register" || path === "/api/wallet/login") {
    const phone = digits(b.phone), pin = String(b.pin || "");
    if (phone.length < 9 || !/^\d{4}$/.test(pin)) return no("Isi no phone dan PIN 4 nombor.");
    let u = await db.prepare("SELECT * FROM wusers WHERE phone=?").bind(phone).first();
    const tok = rand() + rand();
    if (path.endsWith("register")) {
      const name = String(b.name || "").trim().slice(0, 40);
      if (!name) return no("Isi nama.");
      if (u) return no("No phone ni dah berdaftar. Sila sign in.");
      const salt = rand();
      await db.prepare("INSERT INTO wusers (id,name,phone,rblx,salt,pin,tok) VALUES (?,?,?,'',?,?,?)").bind(rand(), name, phone, salt, await hash(pin, salt), tok).run();
    } else {
      if (!u) return no("No phone atau PIN salah.");
      const e = await checkPin(db, u, pin);
      if (e) return no(e);
      await db.prepare("UPDATE wusers SET tok=? WHERE id=?").bind(tok, u.id).run();
    }
    return out({ tok });
  }

  const t = req.headers.get("x-wallet") || "";
  const u = t && (await db.prepare("SELECT * FROM wusers WHERE tok=?").bind(t).first());
  if (!u) return no("Sila sign in wallet.", 401);
  const baki = async () => Math.round(((await db.prepare("SELECT " + BAKI + " AS n").bind(u.id).first()).n || 0) * 100) / 100;

  if (path === "/api/wallet/me") {
    const o = await db.prepare("SELECT b.oid AS id, b.amt, o.robux, o.status, b.ts FROM wbuy b LEFT JOIN orders o ON o.id=b.oid WHERE b.uid=? ORDER BY b.ts DESC LIMIT 20").bind(u.id).all();
    const p = await db.prepare("SELECT COUNT(*) AS n FROM wtop WHERE uid=? AND status='wait'").bind(u.id).first();
    return out({ name: u.name, phone: u.phone, rblx: u.rblx, baki: await baki(), wait: p.n, orders: o.results });
  }
  if (path === "/api/wallet/save" && m === "POST") {
    const name = String(b.name || "").trim().slice(0, 40), phone = digits(b.phone);
    if (!name || phone.length < 9) return no("Isi nama dan no phone.");
    try { await db.prepare("UPDATE wusers SET name=?, phone=?, rblx=? WHERE id=?").bind(name, phone, String(b.rblx || "").trim().slice(0, 40), u.id).run(); }
    catch (e) { return no("No phone tu dah digunakan."); }
    return out({ ok: true });
  }
  if (path === "/api/wallet/pin" && m === "POST") {
    if (!/^\d{4}$/.test(b.next)) return no("PIN baru mesti 4 nombor.");
    const e = await checkPin(db, u, String(b.old || ""));
    if (e) return no("PIN sekarang salah.");
    const salt = rand();
    await db.prepare("UPDATE wusers SET salt=?, pin=? WHERE id=?").bind(salt, await hash(b.next, salt), u.id).run();
    return out({ ok: true });
  }
  if (path === "/api/wallet/topup" && m === "POST") {
    const amt = Math.round(+b.amt * 100) / 100, receipt = String(b.receipt || "");
    if (!(amt >= 1 && amt <= 100)) return no("Minimum RM1, maksimum RM100.");
    if (!IMG.test(receipt) || receipt.length > 700000) return no("Resit tidak sah / terlalu besar.");
    const r = await db.prepare("INSERT INTO wtop SELECT ?1,?2,?3,?4,?5,'wait',?6 WHERE NOT EXISTS (SELECT 1 FROM wtop WHERE uid=?2 AND status='wait')").bind(rand(), u.id, amt, b.method === "link" ? "Link DuitNow" : "DuitNow QR", receipt, Date.now()).run();
    if (!r.meta.changes) return no("Tunggu top up tadi disahkan dulu.");
    await h.tg(env, "👛 Top up wallet\nNama: " + u.name + "\nPhone: " + u.phone + "\nJumlah: RM " + amt.toFixed(2) + "\nSemak di admin.");
    return out({ ok: true });
  }
  if (path === "/api/wallet/buy" && m === "POST") {
    const robux = Math.floor(+b.robux), phone = String(b.phone || "").trim().slice(0, 20);
    let username = String(b.username || "").trim().replace(/^@/, "").slice(0, 40);
    if (!username || !phone || !(robux >= 10 && robux <= 1000000)) return no("Sila lengkapkan maklumat.");
    if (!h.isOpen(await h.getCfg(db))) return no("Maaf, kedai sedang tutup.");
    const av = await h.robloxLookup(username);
    if (av && av.notFound) return no("Username Roblox tidak dijumpai.");
    if (av) username = av.name;
    let code = "", disc = 0;
    if (b.promo) {
      const p = await h.checkPromo(db, b.promo);
      if (p.error) return no(p.error);
      code = p.code; disc = p.discount;
    }
    const total = Math.round(h.priceFor(robux, await h.getPrice(db)) * (1 - disc / 100) * 100) / 100;
    const id = "o" + Date.now().toString(36) + rand().slice(0, 6);
    // tolak baki secara atomik
    const paid = await db.prepare("INSERT INTO wbuy SELECT ?2,?1,?3,?4 WHERE ROUND(" + BAKI + ",2) >= ?3").bind(u.id, id, total, Date.now()).run();
    if (!paid.meta.changes) return no("Baki tak cukup, sila Add Money.");
    const batal = () => db.prepare("DELETE FROM wbuy WHERE oid=?").bind(id).run();
    const stok = await db.prepare("UPDATE kv SET v = CAST(CAST(v AS INTEGER) - ?1 AS TEXT) WHERE k='stock' AND CAST(v AS INTEGER) >= ?1").bind(robux).run();
    if (!stok.meta.changes) { await batal(); return no("Stok tidak cukup."); }
    const resit = "data:image/svg+xml;base64," + btoa('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="80"><text x="20" y="48" font-size="20">Dibayar guna Wallet</text></svg>');
    try {
      await db.prepare("INSERT INTO orders (id,username,phone,robux,total,promo,status,receipt,ts,acc,acc_status,pay) VALUES (?,?,?,?,?,?,'Diproses',?,?,0,'','WALLET')").bind(id, username, phone, robux, total, code, resit, Date.now()).run();
    } catch (e) {
      await batal();
      await db.prepare("UPDATE kv SET v = CAST(CAST(v AS INTEGER) + ?1 AS TEXT) WHERE k='stock'").bind(robux).run();
      throw e;
    }
    await h.notifyTelegram(env, { username, phone, robux, total, code, avatar: av, acc: 0, pay: "WALLET" });
    return out({ id });
  }
  return no("Tak jumpa", 404);
}

export const WALLET_UI = String.raw`<style>
#wov{display:none;position:fixed;inset:0;z-index:58;overflow:auto;background:#fde9ef;color:#7a2a45;padding:96px 16px 40px}
#wov>div{max-width:490px;margin:auto}#wov input[type=file]{width:100%}
#wbt{height:44px;min-width:44px;padding:0 10px;display:flex;gap:4px;align-items:center;justify-content:center;white-space:nowrap;font-size:.85rem}
html body #hdr .nm{font-size:1.4rem;min-width:0;white-space:nowrap;overflow:hidden}
.wg{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.wf{width:100%;margin-top:8px}
</style><script>
(function(){
 var TK="wyn_wt",PK="wyn_wpin",me=null,tab="w",reg=false,amt=0,cara="";
 var IKON='<svg width="24" height="24" viewBox="0 0 24 24"><path d="M4 6l12-3 1 4" fill="#fff" stroke="#7a2a45" stroke-width="1.6"/><rect x="2" y="7" width="20" height="14" rx="3" fill="#e8628f" stroke="#7a2a45" stroke-width="1.6"/><rect x="14" y="11" width="8" height="6" rx="2" fill="#fff" stroke="#7a2a45" stroke-width="1.6"/></svg>';
 function g(k){try{return localStorage.getItem(k)||""}catch(e){return ""}}
 function s(k,v){try{localStorage.setItem(k,v)}catch(e){}}
 function T(a,b){return g("wyn_lang")==="en"?b:a}
 async function w(p,d){
  var r=await fetch("/api/wallet/"+p,{method:d?"POST":"GET",headers:{"content-type":"application/json","x-wallet":g(TK)},body:d?JSON.stringify(d):undefined});
  var j=await r.json().catch(function(){return {}});
  if(!r.ok){if(r.status===401){s(TK,"");me=null;label()}throw new Error(j.error||"Ralat")}
  return j}
 async function load(){if(g(TK)){try{me=await w("me")}catch(e){}}label()}
 function label(){var b=$("#wbt");if(b)b.innerHTML=IKON+(me?rm(me.baki):"");var p=$("#wpay");if(p)p.textContent=T("Bayar guna Wallet","Pay with Wallet")+(me?" ("+rm(me.baki)+")":"")}
 function ov(){var o=$("#wov");if(!o){o=document.createElement("div");o.id="wov";document.body.appendChild(o)}return o}
 function tutup(){ov().style.display="none";var h=$("#whm");if(h)h.remove();document.body.style.overflow=""}
 async function buka(){
  var x=$("#ovx");if(x)x.click();
  await load();ov().style.display="block";document.body.style.overflow="hidden";
  if(!$("#whm")&&$("#hb")){var h=document.createElement("button");h.id="whm";h.className="g";h.textContent="Home";h.onclick=tutup;$("#hb").before(h)}
  lukis()}
 function inp(id,ph,extra){return '<input id="'+id+'" placeholder="'+ph+'" '+(extra||"")+'>'}
 var PIN='type="password" inputmode="numeric" maxlength="4"';
 function msg(t){var e=$("#wm");if(e)e.textContent=t}
 function klik(id,f){var e=$("#"+id);if(e)e.onclick=async function(){e.disabled=true;try{await f()}catch(x){msg(x.message)}e.disabled=false}}
 function lukis(){
  var o=ov(),h="";
  if(!me){
   h='<div class="c"><h2>'+(reg?T("Daftar wallet","Register wallet"):"Sign in wallet")+'</h2>'+(reg?inp("wn",T("Nama","Name")):"")+inp("wp",T("No phone","Phone number"),'type="tel"')+inp("wi","PIN 4 digit",PIN)
    +'<div class="e" id="wm"></div><button class="wf" id="wgo">'+(reg?T("Daftar","Register"):"Sign in")+'</button><button class="g wf" id="wsw">'+(reg?"Sign in":T("Daftar akaun baru","Create account"))+'</button></div>';
  }else{
   h='<h2>Your Wallet Account</h2><div class="wg">'+[["p","Profile"],["w","Wallet"],["o","My Order"]].map(function(t){return '<button data-wt="'+t[0]+'" class="'+(tab===t[0]?"":"g")+'">'+t[1]+'</button>'}).join("")+'</div>';
   if(tab==="p")h+='<div class="c"><b>'+esc(me.name)+'</b><br>No. Phone : '+esc(me.phone)+'<br>Roblox Usn : '+esc(me.rblx||"-")+'</div>'
    +'<div class="c"><h2>'+T("Maklumat anda","Your details")+'</h2>'+inp("dn",T("Nama","Name"))+inp("dr","Roblox Usn")+inp("dp","No. Phone",'type="tel"')
    +(g(PK)?'<div class="r">'+inp("dw","PIN",'type="password" readonly')+'<button class="g" id="eye">👁️</button></div>':"")
    +'<select id="dl" class="wf"><option value="ms">Malay</option><option value="en">English</option></select><button class="wf" id="sv">Save</button></div>'
    +'<div class="c"><h2>'+T("Tukar PIN","Change Password")+'</h2>'+inp("po",T("PIN sekarang","Current password"),PIN)+inp("pn",T("PIN baru","New password"),PIN)+'<button class="wf" id="cp">'+T("Tukar PIN","Change Password")+'</button></div>'
    +'<div class="e" id="wm"></div><button class="g wf" id="lo">'+T("Log keluar","Log out")+'</button>';
   if(tab==="w")h+='<div class="c">'+T("Baki","Balance")+'<div class="tot">'+rm(me.baki)+'</div><div class="m">❗ '+T("Kredit kedai: Hanya digunakan untuk sebarang pesanan. Ia tidak pernah luput dan tidak boleh dikeluarkan.","Store credit: for orders only. It never expires and cannot be withdrawn.")+'</div></div>'
    +(me.wait?'<div class="c">⏳ '+T("Top up anda menunggu pengesahan admin.","Your top up is waiting for admin approval.")+'</div>':
    '<div class="c"><h2>'+T("Tambah nilai","Add money")+'</h2><div class="wg">'+[5,10,50].map(function(n){return '<button class="g" data-wa="'+n+'">RM'+n+'</button>'}).join("")+'</div>'+inp("wa",T("Jumlah lain (RM1 - RM100)","Other amount (RM1 - RM100)"),'type="number" min="1" max="100" step="0.01"')
    +'<div class="m">🔒 '+T("Pembayaran selamat di Touch N Go DuitNow QR atau Link DuitNow. Kami tidak pernah melihat log masuk bank atau butiran anda.","Secure payment via Touch N Go DuitNow QR or Link DuitNow. We never see your bank login or details.")+'</div><button class="wf" id="by">'+T("Bayar di sini","Pay here")+'</button>'
    +'<div id="pd" class="hide"><button class="g wf" id="mq">DuitNow QR<br><small>Bank, ShopeePay, Boost, TNG</small></button><button class="g wf" id="ml">Link DuitNow<br><small>'+T("Terus ke TNG","Straight to TNG")+'</small></button><div id="mb"></div><p>'+T("Upload resit","Upload receipt")+'</p><input id="rf" type="file" accept="image/*"><button class="wf" id="pr">Proceed</button></div><div class="e" id="wm"></div></div>');
   if(tab==="o")h+='<div class="c">'+(me.orders.map(function(x){return '<div class="row"><b>'+(x.robux||"-")+' Robux • '+rm(x.amt)+'</b><div class="m">'+esc(x.id.toUpperCase())+' • '+esc(x.status||"-")+(x.status==="Ditolak"?T(" (duit dipulangkan)"," (refunded)"):"")+'</div></div>'}).join("")||T("Belum ada order.","No orders yet."))+'</div>';
  }
  o.innerHTML="<div>"+h+"</div>";
  klik("wsw",function(){reg=!reg;lukis()});
  klik("wgo",async function(){
   var pin=$("#wi").value,r=await w(reg?"register":"login",{name:reg?$("#wn").value:"",phone:$("#wp").value,pin:pin});
   s(TK,r.tok);s(PK,pin);tab="p";await load();lukis()});
  o.querySelectorAll("[data-wt]").forEach(function(b){b.onclick=async function(){tab=b.dataset.wt;await load();lukis()}});
  if($("#dn")){$("#dn").value=me.name;$("#dr").value=me.rblx;$("#dp").value=me.phone;$("#dl").value=g("wyn_lang")==="en"?"en":"ms";if($("#dw"))$("#dw").value=g(PK)}
  klik("eye",function(){var e=$("#dw");e.type=e.type==="password"?"text":"password"});
  klik("sv",async function(){
   await w("save",{name:$("#dn").value,rblx:$("#dr").value,phone:$("#dp").value});
   var l=$("#dl").value;if(l!==(g("wyn_lang")||"ms")){s("wyn_lang",l);location.reload();return}
   await load();lukis();msg(T("Disimpan ✓","Saved ✓"))});
  klik("cp",async function(){var n=$("#pn").value;await w("pin",{old:$("#po").value,next:n});s(PK,n);lukis();msg(T("PIN ditukar ✓","Password changed ✓"))});
  klik("lo",function(){s(TK,"");s(PK,"");me=null;reg=false;label();tutup()});
  o.querySelectorAll("[data-wa]").forEach(function(b){b.onclick=function(){$("#wa").value=b.dataset.wa;$("#pd").classList.add("hide")}});
  if($("#wa"))$("#wa").oninput=function(){$("#pd").classList.add("hide")};
  klik("by",function(){amt=+$("#wa").value;cara="";if(!(amt>=1&&amt<=100))return msg("Minimum RM1, maksimum RM100.");msg("");$("#mb").innerHTML="";$("#pd").classList.remove("hide")});
  klik("mq",function(){cara="qr";var q=(st.qr||[])[1];
   $("#mb").innerHTML=q?'<img src="'+esc(q.src)+'" alt="QR" style="width:100%">':'<div class="e">QR tidak tersedia.</div>'});
  klik("ml",function(){cara="link";$("#mb").innerHTML='<p><a href="https://payment.tngdigital.com.my/sc/bDLoxknM96" target="_blank" rel="noopener"><b>Tekan untuk bayar '+rm(amt)+'</b></a></p>'});
  klik("pr",async function(){
   var f=$("#rf").files[0];if(!cara)return msg(T("Pilih cara bayaran.","Choose a payment method."));if(!f)return msg(T("Upload resit dulu.","Upload your receipt first."));
   await w("topup",{amt:amt,method:cara,receipt:await shrink(f)});await load();lukis();
   var p=document.createElement("div");p.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:99;display:flex;align-items:center;justify-content:center;padding:20px";
   p.innerHTML='<div class="c cute">Terima Kasih kerana menggunakan WalletWyn . Admin akan memeriksa dan meluluskan Wallet anda 🥰<button>Okay</button></div>';
   p.querySelector("button").onclick=function(){p.remove()};document.body.appendChild(p)});
 }
 function pasang(){
  if(isAdmin())return;
  if(!$("#wbt")&&$("#hb")){var b=document.createElement("button");b.id="wbt";b.className="g";b.onclick=function(){tab="w";buka()};$("#hb").before(b)}
  if(!$("#wpay")&&$("#qrl")){
   var p=document.createElement("button");p.id="wpay";p.className="wf";$("#qrl").before(p);
   var e=document.createElement("div");e.className="e";p.after(e);
   p.onclick=async function(){
    if(!me){buka();return}
    var u=$("#un").value.trim(),ph=$("#ph").value.trim(),n=+$("#amt").value;
    if(!confirm(T("Bayar ","Pay for ")+n+" Robux "+T("guna wallet?","with wallet?")))return;
    p.disabled=true;e.textContent="";
    try{
     var r=await w("buy",{username:u,phone:ph,robux:n,promo:$("#pc").value.trim()});
     s("wyn_o",r.id);try{var m=JSON.parse(g("wyn_inf")||"{}");m[r.id]={u:u,p:ph};s("wyn_inf",JSON.stringify(m))}catch(x){}
     addO(r.id);track(r.id);$("#nw").style.display="block";loadState();load()
    }catch(x){e.textContent=x.message}
    p.disabled=false};
  }
  label()}
 var sh=shop;shop=function(){sh();pasang()};
 pasang();load();
 addEventListener("hashchange",tutup);
 document.addEventListener("click",function(e){if(e.target.closest("#hm a"))tutup()},true);

 /* ADMIN */
 var lihat=false;
 async function aw(p,d){
  var r=await fetch("/api/admin/wallet"+p,{method:d?"POST":"GET",headers:{"content-type":"application/json",authorization:"Bearer "+tok()},body:d?JSON.stringify(d):undefined});
  var j=await r.json();if(!r.ok)throw new Error(j.error||"Ralat");return j}
 async function isi(){
  var L;try{L=await aw("")}catch(e){return}
  var a=$("#await"),b=$("#adone");if(!a||!b)return;
  function row(x){return '<div class="row"><b>'+esc(x.name)+' • '+rm(x.amt)+'</b><div class="m">'+esc(x.phone)+' • '+esc(x.rblx||"-")+' • '+esc(x.method)+' • '+new Date(x.ts).toLocaleString("ms-MY",{timeZone:"Asia/Kuala_Lumpur"})+'</div><button class="g" data-wr="'+x.id+'">Lihat resit</button><div></div>'+(x.status==="wait"?'<button data-wk="'+x.id+'" data-ok="1">Lulus</button> <button class="g" data-wk="'+x.id+'">Tolak</button>':"✓ Diluluskan")+'</div>'}
  a.innerHTML=L.filter(function(x){return x.status==="wait"}).map(row).join("")||'<div class="m">Tiada top up menunggu.</div>';
  b.innerHTML=L.filter(function(x){return x.status==="ok"}).map(row).join("")||'<div class="m">Belum ada.</div>';
  [a,b].forEach(function(box){
   box.querySelectorAll("[data-wr]").forEach(function(t){t.onclick=async function(){var r=await aw("/receipt/"+t.dataset.wr);t.nextElementSibling.innerHTML='<img src="'+r.receipt+'" alt="resit">'}});
   box.querySelectorAll("[data-wk]").forEach(function(t){t.onclick=async function(){
    if(!confirm(t.dataset.ok?"Dah semak duit masuk? Luluskan?":"Tolak top up ni?"))return;
    try{await aw("/"+t.dataset.wk,{ok:!!t.dataset.ok});isi()}catch(e){alert(e.message)}}});
  });
 }
 var dr=draw;
 draw=function(){
  dr();
  var bar=$("#xik"),od=$("#ords");if(!isAdmin()||!bar||!od)return;
  var c=document.createElement("div");c.className="c";c.innerHTML='<h2>🎀 Confirmed Wallet</h2><div id="await" style="max-height:420px;overflow:auto"></div>';od.closest(".c").after(c);
  var k=document.createElement("div");k.className="c";k.innerHTML='<h2>Wallet Customer</h2><div id="adone" style="max-height:360px;overflow:auto"></div><h2>Reset PIN</h2><input id="rp" type="tel" placeholder="No phone"><input id="rn" inputmode="numeric" maxlength="4" placeholder="PIN baru"><button id="rb" style="width:100%">Reset</button>';bar.after(k);
  var b=document.createElement("button");b.innerHTML="<i>"+IKON+"</i>Wallet Customer";bar.appendChild(b);
  function papar(){k.classList.toggle("xhide",!lihat);b.classList.toggle("on",lihat)}
  b.onclick=function(){var mahu=!lihat,lain=[].slice.call(bar.querySelectorAll("button.on")).filter(function(x){return x!==b})[0];if(lain)lain.click();lihat=mahu;papar()};
  bar.addEventListener("click",function(e){var x=e.target.closest("button");if(x&&x!==b){lihat=false;papar()}});
  $("#rb").onclick=async function(){try{await aw("/pin",{phone:$("#rp").value,pin:$("#rn").value});alert("PIN direset.")}catch(e){alert(e.message)}};
  papar();isi()};
 if(isAdmin()&&$("#ords"))draw();
})();
</script>`;

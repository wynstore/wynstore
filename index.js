import { wallet, WALLET_UI } from "./wallet.js";

// WynStore API - Cloudflare Worker + D1
// Laman web dihidang terus dari Worker ni. Gambar (logo/qr/banner) dari folder public/ via ASSETS.

// RM 0.39 / 10 Robux = RM 0.039 / Robux (dibundar ke sen)
const STATUSES = ["Menunggu", "Diproses", "Limit", "Siap", "Ditolak"];
const DEFAULT_CFG = { open: "11:00", close: "23:00", closed: false, always: false };
const enc = new TextEncoder();

// Laman web (index.html) disimpan dalam Worker ni sekali
const PAGE = "<!DOCTYPE html>\n<html lang=\"ms\"><head><meta charset=\"utf-8\"><title>WynStore</title>\n<meta name=\"description\" content=\"WynStore - kedai (Robux) Malaysia. Bayar guna QR DuitNow.\">\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1, viewport-fit=cover\">\n<meta property=\"og:type\" content=\"website\">\n<meta property=\"og:site_name\" content=\"WynStore\">\n<meta property=\"og:title\" content=\"WynStore 🎀 Kedai Robux Malaysia\">\n<meta property=\"og:description\" content=\"Fast process, trusted seller, safe &amp; legal. Bayar guna QR DuitNow.\">\n<meta property=\"og:url\" content=\"https://storewyn.wynstores0.workers.dev/\">\n<meta property=\"og:image\" content=\"https://storewyn.wynstores0.workers.dev/logo.jpg\">\n<meta property=\"og:image:type\" content=\"image/jpeg\">\n<meta name=\"twitter:card\" content=\"summary\">\n<meta name=\"twitter:image\" content=\"https://storewyn.wynstores0.workers.dev/logo.jpg\">\n<style>\n:root{--bg:#fbe9df;--card:#fff6f2;--ink:#5a3330;--pk:#e8628f;--pk2:#f9c6d4;--ln:#efc9c0;box-sizing:border-box;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}\n@media(prefers-color-scheme:dark){:root:not([data-theme=light]){--bg:#2b1a1c;--card:#3a2326;--ink:#fbe3dc;--pk:#f07ba2;--pk2:#5a2f3b;--ln:#5a3a3e}}\n:root[data-theme=dark]{--bg:#2b1a1c;--card:#3a2326;--ink:#fbe3dc;--pk:#f07ba2;--pk2:#5a2f3b;--ln:#5a3a3e}\n*{box-sizing:border-box}html{scroll-padding-top:env(safe-area-inset-top,0px)}\nbody{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,-apple-system,sans-serif;background-color:var(--bg)}\nmain{max-width:520px;margin:auto;padding:16px}\nh1{font-family:Georgia,serif;font-style:italic;text-align:center;color:var(--pk);margin:8px 0;font-size:2.2rem}\nh2{font-size:1.05rem;margin:0 0 8px}\n.c{background:var(--card);border:1px solid var(--ln);border-radius:18px;padding:14px;margin:12px 0}\ninput,textarea{width:100%;padding:10px;border-radius:12px;border:1px solid var(--ln);background:var(--bg);color:var(--ink);font:inherit;margin:4px 0}\nbutton{background:var(--pk);color:#fff;border:0;border-radius:12px;padding:10px 14px;font:inherit;font-weight:600;cursor:pointer}\nbutton.g{background:var(--pk2);color:var(--ink)}button:disabled{opacity:.5}\n.r{display:flex;gap:8px;align-items:center}.r>*{flex:1}.r>button{flex:0 0 auto}\n.b{display:inline-block;padding:2px 10px;border-radius:99px;background:var(--pk2);font-size:.85rem}\n.tot{font-size:1.4rem;font-weight:700;color:var(--pk)}.m{font-size:.85rem;opacity:.8}.e{color:#d33;font-size:.9rem}\nimg{max-width:100%;border-radius:12px}.row{border-top:1px dashed var(--ln);padding:8px 0}\na{color:var(--pk)}\ndetails.q{border-top:1px dashed var(--ln);padding:8px 0}details.q:first-of-type{border-top:0}details.q summary{cursor:pointer;font-weight:600;list-style-position:inside}details.q .m{margin-top:6px;padding-left:4px}\ninput.tm{display:block;width:100%;max-width:100%;min-width:0;height:38px;padding:4px 8px;font-size:.95rem;text-align:center;-webkit-appearance:none;appearance:none}\n </style>\n</head><body><main id=\"app\"></main>\n<script>\nconst $=s=>document.querySelector(s),app=$(\"#app\");\nconst esc=s=>String(s??\"\").replace(/[&<>\"']/g,c=>({\"&\":\"&amp;\",\"<\":\"&lt;\",\">\":\"&gt;\",'\"':\"&quot;\",\"'\":\"&#39;\"}[c]));\nconst rm=n=>\"RM \"+Number(n).toFixed(2);\nconst SS=s=>s===\"Menunggu\"?\"Diproses\":s;\nconst lbl=o=>(o.robux>0?o.robux+\" Robux\":\"\")+(o.acc?(o.robux>0?\" + \":\"\")+\"Account\":\"\");\nconst AM={Diproses:\"Admin sedang memproses.\",Siap:\"Account anda telah siap. Sila relog dan refresh.\",Ditolak:\"Maaf, Account anda tidak dapat diproses kerana anda telah menggunakan verify id. Sila chat admin untuk refund.\"};\nlet PPR=0.039;const price=n=>Math.round(n*PPR*100+1e-7)/100;\nconst stars=n=>\"★\".repeat(n)+\"☆\".repeat(5-n);\nconst isAdmin=()=>location.hash===\"#admin\";\nconst TK=\"wyn_admin\";\nconst tok=()=>{try{return localStorage.getItem(TK)||\"\"}catch(e){return \"\"}};\n\nasync function api(p,method,data){\n const h={\"content-type\":\"application/json\"},t=tok();if(t)h.authorization=\"Bearer \"+t;\n const r=await fetch(\"/api/\"+p,{method:method||\"GET\",headers:h,body:data?JSON.stringify(data):undefined});\n let j={};try{j=await r.json()}catch(e){}\n if(!r.ok)throw Object.assign(new Error(j.error||\"Ralat\"),{status:r.status});\n return j}\n\nconst fmt=s=>{const m=/^(\\d\\d):(\\d\\d)$/.exec(s||\"\");if(!m)return s||\"\";let h=+m[1];const ap=h>=12?\"pm\":\"am\";h=h%12||12;return m[2]===\"00\"?h+ap:h+\".\"+m[2]+ap};\nfunction zoom(src){const o=document.createElement(\"div\");o.style.cssText=\"position:fixed;inset:0;background:rgba(0,0,0,.88);z-index:99;display:flex;align-items:center;justify-content:center;padding:16px\";o.innerHTML='<img src=\"'+src+'\" style=\"max-width:100%;max-height:100%;object-fit:contain;border-radius:12px\">';o.onclick=()=>o.remove();document.body.appendChild(o)}\nlet st={open:false,openTime:\"\",closeTime:\"\",always:false,stock:0,acc:true},timers=[],accOn=false,accHook=null;\nconst every=(f,ms)=>{f();timers.push(setInterval(f,ms))};\nconst stopAll=()=>{timers.forEach(clearInterval);timers=[]};\n\nfunction live(){const o=$(\"#openb\");if(o)o.textContent=st.open?\"Store : Open\":\"Store : Closed\";const s=$(\"#stk\");if(s)s.textContent=st.stock;const t=$(\"#hrs\");if(t&&st.openTime)t.textContent=st.always?\"24 jam\":fmt(st.openTime)+\" - \"+fmt(st.closeTime);const h=$(\"#h24\");if(h)h.style.display=st.always?\"block\":\"none\";if(accHook)accHook()}\nasync function loadState(){try{st=await api(\"state\");live()}catch(e){}}\n\naddEventListener(\"hashchange\",route);\nfunction route(){stopAll();accHook=null;accOn=false;isAdmin()?admin():shop()}\n\n/* ---------- CUSTOMER ---------- */\nconst OL=()=>{try{return JSON.parse(localStorage.getItem(\"wyn_os\")||\"[]\")}catch(e){return []}};\nconst OS=a=>{try{localStorage.setItem(\"wyn_os\",JSON.stringify(a.slice(-5)))}catch(e){}};\nconst addO=id=>{const a=OL().filter(x=>x!==id);a.push(id);OS(a)};\nconst delO=id=>OS(OL().filter(x=>x!==id));\nconst tks={};\n\n/* Popup peringatan lepas waktu pembelian (waktu Malaysia) */\nlet nShown=0;\nconst NIGHT_END=7; // popup keluar dari 12 malam sampai sebelum jam 7 pagi\nconst isNight=()=>+new Intl.DateTimeFormat(\"en-GB\",{timeZone:\"Asia/Kuala_Lumpur\",hour:\"2-digit\",hourCycle:\"h23\"}).format(new Date())<NIGHT_END;\nfunction notice(){const o=document.createElement(\"div\");\n o.style.cssText=\"position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:99;display:flex;align-items:center;justify-content:center;padding:20px\";\n o.innerHTML='<div class=\"c cute\"><h2>Sekadar Pemberitahuan 💢</h2><div>Jika anda place order diatas waktu jam 12 malam, order anda akan diproses besok pagi.<br><br>Terima kasih dan selamat malam 🌚</div><button style=\"width:100%;margin-top:12px\">Faham</button></div>';\n o.querySelector(\"button\").onclick=()=>o.remove();document.body.appendChild(o)}\n\nfunction shop(){\napp.innerHTML=`<img src=\"/logo.jpg\" alt=\"WynStore\" style=\"display:block;width:150px;height:150px;object-fit:cover;border-radius:50%;margin:16px auto 4px;border:4px solid var(--bg)\"><h1>WynStore</h1><p style=\"text-align:center;margin:0\" class=\"m\"><b style=\"font-size:1.05rem\">🎀TOPUP ROBUX🎀</b><br>Pembayaran Ringgit Sahaja<br><br>Topup robux via <b>USERNAME</b> sahaja. Pembayaran melalui QR DUITNOW atau QR TOUCH N GO dan segala jenis pembayaran yang support DUITNOW🩷</p>\n<div class=\"c\"><div class=\"r\"><span class=\"b\" id=\"openb\"></span><span class=\"m\">Stock: <b id=\"stk\">${st.stock}</b> Robux</span></div><div style=\"margin-top:8px\">Open - Close : <b id=\"hrs\">${st.openTime?fmt(st.openTime)+\" - \"+fmt(st.closeTime):\"...\"}</b></div><div class=\"m\" id=\"h24\" style=\"display:none;margin-top:6px\">Store akan open 24 jam tapi sekiranya anda place order diatas jam 12 malam. Order anda akan diproses besok pagi.</div><div class=\"m\" style=\"margin-top:4px\">Sebarang pertanyaan : Wyn <a href=\"https://wa.me/601126270494\">01126270494</a></div></div>\n<div class=\"c\"><h2>🎀 Amount Robux</h2><div class=\"r\"><button class=\"g\" id=\"mn\">−</button><input id=\"amt\" type=\"number\" min=\"10\" step=\"1\" inputmode=\"numeric\" value=\"10\"><button id=\"pl\">+</button></div>\n<div class=\"m\">1 Robux - RM 0.039 / Min 10 robux<br>( Boleh custom ) Contoh : 11 , 125 , 189 , 1001</div><div class=\"e\" id=\"ae\"></div><div class=\"tot\" id=\"tot\"></div></div>\n<div class=\"c\"><h2>🎀 Code Promo</h2><div class=\"r\"><input id=\"pc\" placeholder=\"Code Promo\"><button id=\"pa\">APPLY</button></div><div id=\"pm\" class=\"m\"></div>\n<div id=\"pshow\" class=\"m\"></div></div>\n<div class=\"c\"><h2>🎀 Customer Information</h2><input id=\"un\" placeholder=\"Username @roblox\" autocapitalize=\"off\" autocomplete=\"off\"><div id=\"av\" class=\"m\"></div><input id=\"ph\" type=\"tel\" placeholder=\"Number phone\"></div>\n<div class=\"c\"><h2>🎀 Payment</h2><div class=\"m\">Tick satu untuk paparkan QR</div><div id=\"qrl\"></div><img alt=\"QR\" data-z=\"\" style=\"display:none;cursor:zoom-in;width:100%;max-width:340px;margin:10px auto 0\"><div class=\"m\" id=\"qrh\" style=\"display:none;text-align:center;margin-top:6px\">Tekan gambar untuk besarkan</div></div>\n<div class=\"c\"><h2>🎀 Receipt Payment</h2><input id=\"rc\" type=\"file\" accept=\"image/*\"><div class=\"m\">Wajib upload resit untuk elak penipuan.</div></div>\n<div class=\"c\"><h2>🎀 Warning dan Policy Return</h2><div class=\"m\">Sila baca sebelum membuat sebarang pembayaran 😊 Jika anda tidak membaca dan terus bayar itu tanda anda setuju dengan syarat kami.<br><br>• Sudah verfikasi wajah dan umur<br>• Semak transfer limit<br>• Acc select / kids harus ada parental control untuk terima robux anda.<br>• Jika anda beli lebih dari 500R, sila check limit Robux anda dahulu. Kami tidak akan dapat memproses jika akaun anda dalam keadaan limit.</div>\n<div class=\"m\" style=\"margin-top:10px\"><b>🎀 Policy Return</b><br>• Jika kesalahan username datang daripada anda, kami tidak bertanggungjawab atas pulangan wang.<br>• Jika kesalahan daripada pihak kami, kami akan memulangkan sepenuhnya.</div>\n<label class=\"r\" style=\"margin-top:8px\"><input type=\"checkbox\" id=\"wk\" style=\"flex:0 0 22px;width:22px\"><span>Saya sudah baca &amp; faham</span></label></div>\n<div class=\"e\" id=\"er\"></div><button id=\"go\" style=\"width:100%;font-size:1.1rem\">Place Order</button>\n<button id=\"nw\" class=\"g\" style=\"width:100%;font-size:1.1rem;margin-top:8px;display:none\">Create New Order</button>\n<div id=\"stt\"></div>\n<div class=\"c\"><h2>🎀 Check Your Order Here</h2><div class=\"m\">Masukkan no invois, no phone atau username anda.</div><div class=\"r\" style=\"margin-top:4px\"><input id=\"ck\" placeholder=\"No invois / No phone / Username\" autocapitalize=\"off\" autocomplete=\"off\"><button id=\"ckb\">Check</button></div><div id=\"ckr\"></div></div>\n<div class=\"c\" id=\"pfc\" style=\"display:none\"><h2>🎀 Bukti jualan</h2><div id=\"pf\" style=\"display:flex;gap:10px;overflow-x:auto;scroll-snap-type:x mandatory;-webkit-overflow-scrolling:touch;padding-bottom:8px\"></div><div class=\"m\" style=\"text-align:center\">← geser untuk lihat lagi →</div></div>\n<div class=\"c\"><h2>🎀 Rating &amp; review</h2><div class=\"r\"><input id=\"rt\" type=\"number\" min=\"1\" max=\"5\" value=\"5\"><span class=\"m\">Stars ⭐️ (1-5)</span></div><textarea id=\"rv\" rows=\"2\" placeholder=\"Tulis review\"></textarea><input id=\"rp\" type=\"file\" accept=\"image/*\"><div class=\"m\">Gambar review (pilihan)</div><div class=\"e\" id=\"re\"></div><button id=\"rs\">Hantar review</button><div id=\"rsum\" class=\"m\"></div><div id=\"rl\"></div></div>\n<div class=\"c\"><h2>🎀 Quick Question</h2>\n<details class=\"q\"><summary>Adakah anda perlukan kata laluan saya?</summary><div class=\"m\">Kami tidak memerlukan kata laluan anda. Proses kami hanya untuk pembelian via username sahaja.</div></details>\n<details class=\"q\"><summary>Kenapa Pengesahan 2 Langkah mesti dihidupkan?</summary><div class=\"m\">Ia melindungi akaun anda, dan penjual memerlukannya untuk menghantar. Roblox juga mengehadkan jumlah Robux yang boleh diterima setiap hari dan bulan.</div></details>\n<details class=\"q\"><summary>Akaun saya bawah 16 tahun. Boleh saya tambah nilai?</summary><div class=\"m\">Boleh, tetapi sesetengah akaun bawah 16 tahun perlu Kawalan Ibu Bapa dipautkan kepada ibu bapa sebelum boleh menerima Robux.</div></details>\n<details class=\"q\"><summary>Bagaimana jika Robux saya tidak sampai?</summary><div class=\"m\">Screenshot robux transfer anda dan sila laporkan ke admin dalam masa 24jam, anda akan dibayar balik jika ia tidak dapat dihantar.</div></details>\n<details class=\"q\"><summary>Bagaimana saya semak pesanan saya?</summary><div class=\"m\">Masukkan nombor invois, nama pengguna Roblox atau nombor WhatsApp anda.</div></details></div>\n<p class=\"m\" style=\"text-align:center\">Terima kasih kerana menyokong dan percaya WynStore! 🎀</p>`;\ndocument.querySelectorAll(\"[data-z]\").forEach(i=>i.onclick=()=>zoom(i.dataset.z));\nlive();\nevery(async()=>{await loadState();if(!nShown&&st.open&&st.always&&isNight()){nShown=1;notice()}},10000);\nconst A=$(\"#amt\"),tt=()=>{const n=+A.value;const ok=Number.isInteger(n)&&(n>=10||(accOn&&n===0));$(\"#ae\").textContent=ok?\"\":(accOn?\"Robux: 0 (account sahaja) atau minimum 10 (nombor bulat sahaja)\":\"Minimum 10 Robux (nombor bulat sahaja)\");return ok?n:-1};\nlet disc=0,code=\"\";\nconst total=()=>{const n=tt();const t=Math.round(((n>0?price(n)*(1-disc/100):0)+(accOn?1:0))*100)/100;$(\"#tot\").textContent=\"Jumlah: \"+rm(n<0?0:t);return t};\nconst accUI=()=>{const b=$(\"#acb\");if(!b)return;const cl=st.acc===false;b.disabled=cl;b.className=accOn&&!cl?\"\":\"g\";b.textContent=cl?\"🔒 Account : Closed\":(accOn?\"✓ \":\"\")+\"RM1 { ACC SELECT / KIDS - ACC NORMAL }\"};\naccHook=()=>{if(st.acc===false&&accOn){accOn=false;if(+A.value===0)A.value=10}accUI();total()};\naccUI();\nA.oninput=total;$(\"#mn\").onclick=()=>{const v=Math.floor(+A.value||0)-10;A.value=v<10?(accOn?0:10):v;total()};$(\"#pl\").onclick=()=>{A.value=Math.floor(+A.value||0)+10;total()};\n$(\"#pa\").onclick=async()=>{const k=$(\"#pc\").value.trim().toUpperCase(),m=$(\"#pm\");if(!k)return;\n try{const r=await api(\"promo\",\"POST\",{code:k});disc=+r.discount;code=r.code;m.className=\"m\";m.textContent=\"Kod digunakan: diskaun \"+disc+\"%\"}\n catch(e){disc=0;code=\"\";m.className=\"e\";m.textContent=e.message}total()};\ntotal();\nasync function loadPromos(){const b=$(\"#pshow\");if(!b)return;try{const L=await api(\"promos\");\n b.innerHTML=L.length?'🎟️ Kod promo:<div style=\"display:flex;flex-wrap:wrap;gap:6px;margin-top:6px\">'+L.map(x=>`<button class=\"g\" data-pc=\"${esc(x.code)}\" style=\"padding:6px 12px\">${esc(x.code)} • ${+x.discount}%</button>`).join(\"\")+\"</div>\":\"\";\n b.querySelectorAll(\"[data-pc]\").forEach(x=>x.onclick=()=>{$(\"#pc\").value=x.dataset.pc;$(\"#pa\").onclick()})}catch(e){}}\nevery(loadPromos,30000);\nlet avOK=null,avT=null,avQ=0;\n$(\"#un\").oninput=()=>{clearTimeout(avT);const v=$(\"#un\").value.trim().replace(/^@/,\"\"),box=$(\"#av\");avOK=null;const q=++avQ;\n if(v.length<3){box.innerHTML=\"\";return}\n box.textContent=\"Mencari akaun...\";\n avT=setTimeout(async()=>{try{const r=await api(\"avatar?u=\"+encodeURIComponent(v));if(q!==avQ)return;\n  if(r.found){avOK=true;box.innerHTML=`<div class=\"r\" style=\"gap:10px;justify-content:flex-start;margin-top:4px\"><img src=\"${esc(r.img)}\" alt=\"avatar\" style=\"width:64px;height:64px;flex:0 0 64px;border-radius:50%;object-fit:cover\"><div><b>${esc(r.displayName)}</b><br><span class=\"m\">@${esc(r.name)} ✓ Pastikan ini akaun anda</span></div></div>`}\n  else{avOK=false;box.innerHTML='<span class=\"e\">Username tidak dijumpai.</span>'}\n }catch(e){if(q!==avQ)return;avOK=null;box.innerHTML='<span class=\"m\">Tak dapat semak avatar sekarang.</span>'}},500)};\n$(\"#go\").onclick=async()=>{const er=$(\"#er\");er.textContent=\"\";const n=tt(),f=$(\"#rc\").files[0];\n const un=$(\"#un\").value.trim(),ph=$(\"#ph\").value.trim();\n if(!st.open)return er.textContent=\"Maaf, kedai sedang tutup.\";\n if(accOn&&st.acc===false)return er.textContent=\"Maaf, jualan Account sedang ditutup.\";\n if(n<0||!un||!ph)return er.textContent=\"Sila lengkapkan jumlah & maklumat.\";\n if(avOK===false)return er.textContent=\"Username Roblox tidak dijumpai. Sila semak ejaan.\";\n if(n>st.stock)return er.textContent=\"Stok tidak cukup.\";\n if(!f)return er.textContent=\"Sila upload resit bayaran.\";\n if(!$(\"#wk\").checked)return er.textContent=\"Sila tick warning dahulu.\";\n $(\"#go\").disabled=true;\n try{const receipt=await shrink(f);\n  const r=await api(\"order\",\"POST\",{username:un,phone:ph,robux:n,acc:accOn?1:0,promo:n>0?code:\"\",receipt});\n  try{localStorage.setItem(\"wyn_o\",r.id)}catch(e){}track(r.id);loadState();\n  addO(r.id);$(\"#nw\").style.display=\"block\";\n  scrollTo(0,$(\"#stt\").offsetTop)\n }catch(x){er.textContent=x.status?x.message:\"Gagal hantar order. Cuba lagi.\";$(\"#go\").disabled=false}};\n$(\"#nw\").onclick=()=>{$(\"#amt\").value=10;accOn=false;accUI();disc=0;code=\"\";$(\"#pc\").value=\"\";$(\"#pm\").textContent=\"\";total();\n $(\"#rc\").value=\"\";$(\"#wk\").checked=false;$(\"#er\").textContent=\"\";$(\"#go\").disabled=false;$(\"#nw\").style.display=\"none\";scrollTo({top:0,behavior:\"smooth\"})};\nconst CM={Menunggu:\"Sedang diproses admin (1 - 10 minit).\",Diproses:\"Sedang diproses admin (1 - 10 minit).\",Limit:\"Akaun anda limit. Sila hubungi admin atau hantar username lain.\",Siap:\"Robux telah berjaya dihantar 🎀\",Ditolak:\"Order ditolak. Sila chat admin.\"};\nconst doCheck=async()=>{const q=$(\"#ck\").value.trim(),box=$(\"#ckr\");\n if(q.length<3){box.innerHTML='<div class=\"e\">Masukkan sekurang-kurangnya 3 aksara.</div>';return}\n $(\"#ckb\").disabled=true;box.innerHTML='<div class=\"m\">Mencari...</div>';\n try{const L=(await api(\"lookup?q=\"+encodeURIComponent(q))).map(o=>({...o,status:SS(o.status)}));\n  box.innerHTML=L.length?L.map(o=>`<div class=\"row\"><b>${esc(o.id.toUpperCase())}</b> ${o.robux>0?`<span class=\"b\">${esc(o.status)}</span>`:\"\"}<div class=\"m\">${lbl(o)} • ${new Date(o.ts).toLocaleString(\"ms-MY\",{timeZone:\"Asia/Kuala_Lumpur\",dateStyle:\"medium\",timeStyle:\"short\"})}</div>${o.robux>0?`<div class=\"m\">${esc(CM[o.status]||\"\")}</div>`:\"\"}${o.acc?`<div class=\"m\" style=\"margin-top:4px\"><b>Account:</b> <span class=\"b\">${esc(o.acc_status||\"Diproses\")}</span> ${esc(AM[o.acc_status||\"Diproses\"]||\"\")}</div>`:\"\"}</div>`).join(\"\"):'<div class=\"e\" style=\"margin-top:6px\">Tiada order dijumpai. Semak semula no invois / no phone / username.</div>'\n }catch(e){box.innerHTML='<div class=\"e\">'+esc(e.status?e.message:\"Gagal semak. Cuba lagi.\")+'</div>'}\n $(\"#ckb\").disabled=false};\n$(\"#ckb\").onclick=doCheck;$(\"#ck\").onkeydown=e=>{if(e.key===\"Enter\")doCheck()};\n{const a=OL();let lo=\"\";try{lo=localStorage.getItem(\"wyn_o\")||\"\"}catch(e){}if(lo&&!a.includes(lo))a.push(lo);a.forEach(track)}\n$(\"#rs\").onclick=async()=>{const v=$(\"#rv\").value.trim(),re=$(\"#re\");re.textContent=\"\";if(!v)return;\n $(\"#rs\").disabled=true;\n try{const f=$(\"#rp\").files[0];const photo=f?await shrink(f):\"\";\n  let oid=\"\";try{oid=localStorage.getItem(\"wyn_o\")||\"\"}catch(x){}\n  await api(\"reviews\",\"POST\",{stars:+$(\"#rt\").value||5,text:v,photo,order:oid});\n  $(\"#rv\").value=\"\";$(\"#rp\").value=\"\";loadReviews()\n }catch(e){re.textContent=e.status?e.message:\"Gagal hantar review. Cuba lagi.\"}\n $(\"#rs\").disabled=false};\nasync function loadRating(){try{const r=await api(\"rating\"),z=$(\"#rsum\");if(z)z.textContent=r.count?(\"⭐ \"+r.avg+\" / 5 • \"+r.count+\" review\"):\"Belum ada review\"}catch(x){}}\nlet rvAll=false,rvL=[];\nfunction drawReviews(){const l=$(\"#rl\");if(!l)return;const V=rvAll?rvL:rvL.slice(0,3);\n l.innerHTML=V.map(r=>`<div class=\"row\"><b style=\"color:var(--pk)\">${stars(r.stars)}</b>${r.name?` <span class=\"m\">${esc(r.name)}</span>`:\"\"}<br>${esc(r.text)}${r.hasPhoto?`<br><img loading=\"lazy\" src=\"/api/review/${r.id}/photo\" alt=\"gambar review\" style=\"max-width:200px;margin-top:6px\">`:\"\"}</div>`).join(\"\")+(rvL.length>3?`<button class=\"g\" id=\"rvt\" style=\"width:100%;margin-top:8px\">${rvAll?\"Tutup ▲\":\"Lihat semua review (\"+rvL.length+\") ▼\"}</button>`:\"\");\n const t=$(\"#rvt\");if(t)t.onclick=()=>{rvAll=!rvAll;drawReviews()}}\nasync function loadReviews(){loadRating();try{rvL=await api(\"reviews\");drawReviews()}catch(e){}}\nevery(loadReviews,20000);\nasync function loadProofs(){try{const L=await api(\"proofs\"),p=$(\"#pf\");if(!p)return;$(\"#pfc\").style.display=L.length?\"\":\"none\";p.innerHTML=L.map(r=>`<a href=\"/api/proof/${r.id}/photo\" target=\"_blank\" style=\"flex:0 0 auto;scroll-snap-align:start;text-decoration:none;color:inherit\"><img loading=\"lazy\" src=\"/api/proof/${r.id}/photo\" alt=\"bukti jualan\" style=\"height:300px;width:auto;max-width:none;display:block\">${r.caption?`<div class=\"m\" style=\"max-width:220px\">${esc(r.caption)}</div>`:\"\"}</a>`).join(\"\")}catch(e){}}\nevery(loadProofs,60000);\n}\nfunction shrink(f,max,q){max=max||700;q=q||.6;return new Promise((ok,no)=>{const i=new Image;i.onload=()=>{const s=Math.min(1,max/Math.max(i.width,i.height)),c=document.createElement(\"canvas\");c.width=i.width*s;c.height=i.height*s;c.getContext(\"2d\").drawImage(i,0,0,c.width,c.height);ok(c.toDataURL(\"image/jpeg\",q))};i.onerror=no;i.src=URL.createObjectURL(f)})}\nfunction track(id){const box=$(\"#stt\");if(!box)return;\n let card=box.querySelector('[data-id=\"'+id+'\"]');\n if(!card){card=document.createElement(\"div\");card.className=\"c\";card.dataset.id=id;box.prepend(card)}\n if(tks[id])clearInterval(tks[id]);let lastS=\"\";\n const msg={Diproses:\"🎀 Terima kasih checkout dengan Wynstore. Order anda sedang diproses oleh admin. Proses mungkin mengambil masa 1 - 10 menit dan mengikut giliran.\",Siap:\"🎀 Proses penghantaran robux anda telah siap dan berjaya. Jangan lupa datang lagi dan rating review kita 🤭\",Limit:\"🎀 Maaf, Account roblox anda sedang limit, sila check kembali limit Robux harian anda. Jika masih limit dan ingin hantar ke account yang lain, sila isi username di bawah.\",Ditolak:\"🎀 Maaf, order anda ditolak. Sila chat admin untuk keterangan lebih lanjut.\"};\n const poll=async()=>{try{const o=await api(\"order/\"+id);o.status=SS(o.status);const as=o.acc_status||\"Diproses\",key=o.status+\"|\"+(o.acc?as:\"\");if(key===lastS)return;lastS=key;\n  const rbx=o.robux>0;\n  const amt=rbx&&(o.status===\"Siap\"||o.status===\"Ditolak\")?` <span class=\"m\">${o.robux} Robux</span>`:\"\";\n  const accSec=o.acc?`<div style=\"margin-top:12px;padding-top:10px;border-top:1px dashed var(--ln)\"><b>🎀 Account</b> <span class=\"b\">${esc(as)}</span><div style=\"margin-top:8px\">${AM[as]||\"\"}</div></div>`:\"\";\n  card.innerHTML=`<h2>🎀 Status order</h2>${rbx?`<span class=\"b\">${esc(o.status)}</span>${amt}`:\"\"}<div class=\"m\" style=\"margin-top:6px\">No invois: <b>${esc(id.toUpperCase())}</b></div>${rbx?`<div style=\"margin-top:8px\">${msg[o.status]||\"\"}</div>${o.status===\"Limit\"?`<input class=\"nu\" placeholder=\"Username Roblox (baru)\"><input class=\"np\" type=\"tel\" placeholder=\"No phone masa order\"><div class=\"e ne\"></div><button class=\"nb\" style=\"width:100%\">Hantar username</button>`:\"\"}`:\"\"}${accSec}`;\n  if(rbx&&o.status===\"Limit\")card.querySelector(\".nb\").onclick=async()=>{const nb=card.querySelector(\".nb\"),ne=card.querySelector(\".ne\"),u=card.querySelector(\".nu\").value.trim();ne.textContent=\"\";if(!u)return ne.textContent=\"Sila isi username.\";\n   nb.disabled=true;\n   try{await api(\"order/\"+id+\"/username\",\"POST\",{username:u,phone:card.querySelector(\".np\").value});lastS=\"\";poll()}catch(x){ne.textContent=x.message||\"Gagal. Cuba lagi.\";nb.disabled=false}}\n }catch(e){if(e.status===404){clearInterval(tks[id]);card.remove();delO(id);try{if(localStorage.getItem(\"wyn_o\")===id)localStorage.removeItem(\"wyn_o\")}catch(x){}}}};\n poll();tks[id]=setInterval(poll,8000);timers.push(tks[id])}\n\n/* ---------- ADMIN ---------- */\nlet D,sig=\"\";\nconst mkSig=()=>D.orders.map(o=>o.id+o.status).join()+\"|\"+(D.accOrders||[]).map(o=>o.id+o.acc_status).join();\nfunction login(){app.innerHTML=`<h1>Admin</h1><div class=\"c\"><h2>🎀 Login</h2><input id=\"pw\" type=\"password\" placeholder=\"Password\"><div class=\"e\" id=\"le\"></div><button id=\"lg\" style=\"width:100%\">Masuk</button></div>`;\n $(\"#lg\").onclick=async()=>{try{const r=await api(\"admin/login\",\"POST\",{password:$(\"#pw\").value});localStorage.setItem(TK,r.token);admin()}catch(e){$(\"#le\").textContent=e.message}}}\nfunction admin(){stopAll();if(!tok())return login();every(adm,15000)}\nasync function adm(){\n try{D=await api(\"admin/data\")}catch(e){if(e.status===401){try{localStorage.removeItem(TK)}catch(x){}stopAll();login()}return}\n if(!$(\"#ords\"))return draw();\n sal();\n const s=mkSig();if(s!==sig){sig=s;ords();acords()}}\nfunction sal(){const s=D&&D.sales;if(!s||!$(\"#slrm\"))return;$(\"#slrm\").textContent=rm(s.rm);$(\"#slm\").textContent=s.n+\" order siap • \"+s.rb+\" Robux\"+(s.an?\" • \"+s.an+\" account\":\"\")}\nasync function act(p,m,d){try{await api(p,m,d);D=await api(\"admin/data\");draw()}catch(e){alert(e.message)}}\nfunction draw(){const c=D.config,nk=$(\"#nt\")?$(\"#nt\").value:null,s1=$(\"#ords\")?$(\"#ords\").scrollTop:0,s2=$(\"#aords\")?$(\"#aords\").scrollTop:0;sig=mkSig();\n app.innerHTML=`<h1>Admin</h1><div class=\"r\"><button class=\"g\" id=\"lo\">Log keluar</button></div>\n<div style=\"display:flex;gap:10px;align-items:stretch\"><div class=\"c\" style=\"flex:1.2;margin:12px 0;min-width:0\"><h2>🎀 Stok Robux</h2><input id=\"sk\" type=\"number\" min=\"0\" value=\"${D.stock}\"><button id=\"sks\" style=\"width:100%;margin-top:4px\">Simpan</button></div>\n<div class=\"c\" style=\"flex:1;margin:12px 0;min-width:0\"><h2>🎀 Harga Robux</h2><input id=\"pr\" type=\"number\" step=\"0.001\" min=\"0.001\" value=\"${D.price}\"><button id=\"prs\" style=\"width:100%;margin-top:4px\">Simpan</button><div class=\"m\">RM / 1 Robux</div></div></div>\n<div class=\"c\" style=\"margin:12px 0\"><h2>🎀 Rekod jualan</h2><div class=\"tot\" id=\"slrm\"></div><div class=\"m\" id=\"slm\"></div><button class=\"g\" id=\"slr\" style=\"margin-top:8px;padding:6px 14px\">Renew</button></div>\n<div style=\"display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px;align-items:stretch\"><div class=\"c\" style=\"margin:12px 0;min-width:0\"><h2>🎀 Waktu operasi</h2><div class=\"m\">Buka</div><input class=\"tm\" id=\"o1\" type=\"time\" value=\"${esc(c.open)}\"><div class=\"m\">Tutup</div><input class=\"tm\" id=\"o2\" type=\"time\" value=\"${esc(c.close)}\"><label class=\"r\" style=\"margin:8px 0\"><input type=\"checkbox\" id=\"cl\" style=\"flex:0 0 22px;width:22px\" ${c.closed?\"checked\":\"\"}><span>Tutup kedai (paksa)</span></label><label class=\"r\" style=\"margin:8px 0\"><input type=\"checkbox\" id=\"al\" style=\"flex:0 0 22px;width:22px\" ${c.always?\"checked\":\"\"}><span>Open 24 jam</span></label><button id=\"cs\" style=\"width:100%\">Simpan</button><div class=\"m\" id=\"cm\" style=\"margin-top:6px\"></div></div>\n<div class=\"c\" style=\"margin:12px 0;min-width:0;display:flex;flex-direction:column\"><h2>🎀 Catatan</h2><textarea id=\"nt\" placeholder=\"Tulis catatan...\" style=\"flex:1;height:0;min-height:90px;resize:none\">${esc(D.note||\"\")}</textarea><button id=\"nts\" style=\"width:100%;margin-top:4px\">Simpan</button><div class=\"m\" id=\"ntm\" style=\"margin-top:6px\"></div></div></div>\n<div class=\"c\"><h2>🎀 Kod promo</h2>${D.promos.map(p=>`<div class=\"row r\"><span>${esc(p.code)} • ${p.discount}%${p.expires?\" • sampai \"+esc(p.expires):\"\"}${p.shown?\" • 👁 dipaparkan\":\"\"}</span><button class=\"${p.shown?\"g\":\"\"}\" data-ps=\"${esc(p.code)}\" data-sv=\"${p.shown?0:1}\">${p.shown?\"Sembunyi\":\"Paparkan\"}</button><button class=\"g\" data-pd=\"${esc(p.code)}\">Padam</button></div>`).join(\"\")}<input id=\"pn\" placeholder=\"Kod\"><div class=\"r\"><input id=\"pd\" type=\"number\" placeholder=\"Diskaun %\"><input id=\"pe\" type=\"date\"></div><button id=\"pad\">Tambah promo</button></div>\n<div class=\"c\"><h2>🎀 Confirmed order</h2><div id=\"ords\" style=\"max-height:420px;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain\"></div></div>\n<div class=\"c\"><h2>🎀 Bukti jualan</h2><div style=\"display:flex;gap:10px;overflow-x:auto;scroll-snap-type:x mandatory;-webkit-overflow-scrolling:touch;padding-bottom:8px\">${(D.proofs||[]).map(r=>`<div style=\"flex:0 0 auto;scroll-snap-align:start\"><img loading=\"lazy\" src=\"/api/proof/${r.id}/photo\" alt=\"bukti\" style=\"height:160px;width:auto;max-width:none;display:block\">${r.caption?`<div class=\"m\" style=\"max-width:140px\">${esc(r.caption)}</div>`:\"\"}<button class=\"g\" data-xd=\"${r.id}\" style=\"width:100%;margin-top:4px;padding:6px\">Padam</button></div>`).join(\"\")||'<div class=\"m\">Tiada bukti.</div>'}</div><input id=\"xc\" placeholder=\"Kapsyen (pilihan)\"><input id=\"xf\" type=\"file\" accept=\"image/*\" multiple><div class=\"e\" id=\"xe\"></div><button id=\"xa\">Tambah bukti</button></div>\n<div class=\"c\"><h2>🎀 Review</h2>${D.reviews.map(r=>`<div class=\"row r\"><span><b style=\"color:var(--pk)\">${stars(r.stars)}</b>${r.name?` <span class=\"m\">${esc(r.name)}</span>`:\"\"} ${esc(r.text)}${r.hasPhoto?`<br><img loading=\"lazy\" src=\"/api/review/${r.id}/photo\" alt=\"gambar review\" style=\"max-width:140px;margin-top:6px\">`:\"\"}</span><button class=\"g\" data-rd=\"${r.id}\">Padam</button></div>`).join(\"\")||'<div class=\"m\">Tiada review.</div>'}</div>`;\n if(nk!==null)$(\"#nt\").value=nk;\n $(\"#lo\").onclick=()=>{try{localStorage.removeItem(TK)}catch(e){}stopAll();login()};\n $(\"#sks\").onclick=()=>act(\"admin/stock\",\"POST\",{left:+$(\"#sk\").value});\n $(\"#prs\").onclick=()=>act(\"admin/price\",\"POST\",{price:+$(\"#pr\").value});\n const saveCfg=async()=>{const m=$(\"#cm\");if(!$(\"#o1\").value||!$(\"#o2\").value)return;m.className=\"m\";m.textContent=\"Menyimpan...\";\n  try{await api(\"admin/config\",\"POST\",{open:$(\"#o1\").value,close:$(\"#o2\").value,closed:$(\"#cl\").checked,always:$(\"#al\").checked});D=await api(\"admin/data\");const k=D.config;m.textContent=\"✓ Disimpan: \"+(k.always?\"Open 24 jam\":k.open+\" – \"+k.close)+(k.closed?\" (ditutup paksa)\":\"\")}\n  catch(e){m.className=\"e\";m.textContent=\"Gagal simpan: \"+e.message}};\n $(\"#cs\").onclick=saveCfg;[\"o1\",\"o2\",\"cl\"].forEach(i=>$(\"#\"+i).onchange=saveCfg);\n $(\"#slr\").onclick=()=>confirm(\"Renew rekod jualan jadi RM 0? Order tak dipadam.\")&&act(\"admin/sales/renew\",\"POST\");\n $(\"#nts\").onclick=async()=>{const m=$(\"#ntm\"),v=$(\"#nt\").value;m.className=\"m\";m.textContent=\"Menyimpan...\";\n  try{await api(\"admin/note\",\"POST\",{text:v});D.note=v;m.textContent=\"✓ Disimpan\"}catch(e){m.className=\"e\";m.textContent=\"Gagal simpan: \"+e.message}};\n $(\"#pad\").onclick=()=>act(\"admin/promo\",\"POST\",{code:$(\"#pn\").value,discount:+$(\"#pd\").value,expires:$(\"#pe\").value});\n document.querySelectorAll(\"[data-ps]\").forEach(b=>b.onclick=()=>act(\"admin/promo-show\",\"POST\",{code:b.dataset.ps,shown:+b.dataset.sv===1}));\n document.querySelectorAll(\"[data-pd]\").forEach(b=>b.onclick=()=>confirm(\"Padam kod \"+b.dataset.pd+\"?\")&&act(\"admin/promo/\"+encodeURIComponent(b.dataset.pd),\"DELETE\"));\n $(\"#xa\").onclick=async()=>{const fs=[...$(\"#xf\").files],e=$(\"#xe\"),b=$(\"#xa\"),cap=$(\"#xc\").value;e.textContent=\"\";if(!fs.length)return e.textContent=\"Pilih gambar dahulu.\";b.disabled=true;\n  let ok=0;\n  for(const f of fs){b.textContent=\"Upload \"+(ok+1)+\"/\"+fs.length+\"...\";\n   try{await api(\"admin/proof\",\"POST\",{caption:cap,photo:await shrink(f,900,.7)});ok++}catch(x){e.textContent=\"Gagal upload gambar \"+(ok+1)+\": \"+(x.message||\"\")+\". \"+ok+\" berjaya.\";break}}\n  try{D=await api(\"admin/data\")}catch(x){}\n  if(ok===fs.length)draw();else{b.disabled=false;b.textContent=\"Tambah bukti\"}};\n document.querySelectorAll(\"[data-xd]\").forEach(b=>b.onclick=()=>confirm(\"Padam bukti ni?\")&&act(\"admin/proof/\"+b.dataset.xd,\"DELETE\"));\n document.querySelectorAll(\"[data-rd]\").forEach(b=>b.onclick=()=>confirm(\"Padam review ni?\")&&act(\"admin/review/\"+b.dataset.rd,\"DELETE\"));\n ords();acords();sal();$(\"#ords\").scrollTop=s1}\nfunction ords(){\n const bt=(o,s)=>`<button class=\"${SS(o.status)===s?\"\":\"g\"}\" data-o=\"${o.id}\" data-s=\"${s}\">${s}</button>`;\n $(\"#ords\").innerHTML=D.orders.map(o=>`<div class=\"row\"><b>${esc(o.username)} • ${lbl(o).replace(\" Robux\",\" R\")} • ${rm(o.total)}</b>\n<div class=\"m\">${esc(o.phone)} • ${new Date(o.ts).toLocaleString(\"ms-MY\",{timeZone:\"Asia/Kuala_Lumpur\"})}${o.promo?\" • \"+esc(o.promo):\"\"}</div>\n<details data-r=\"${o.id}\"><summary class=\"m\">Lihat resit</summary><div></div></details>\n<div style=\"display:flex;gap:8px;margin-top:6px\">${bt(o,\"Diproses\")}${bt(o,\"Siap\")}</div>\n<div style=\"display:flex;gap:8px;margin-top:8px\">${bt(o,\"Limit\")}${bt(o,\"Ditolak\")}<button class=\"g\" data-od=\"${o.id}\">🗑 Padam</button></div></div>`).join(\"\")||'<div class=\"m\">Tiada order.</div>';\n document.querySelectorAll(\"[data-s]\").forEach(b=>b.onclick=()=>act(\"admin/order/\"+b.dataset.o+\"/status\",\"POST\",{status:b.dataset.s}));\n document.querySelectorAll(\"[data-od]\").forEach(b=>b.onclick=()=>confirm(\"Padam order ni? Stok dipulangkan kecuali status Siap.\")&&act(\"admin/order/\"+b.dataset.od,\"DELETE\"));\n document.querySelectorAll(\"details[data-r]\").forEach(d=>d.ontoggle=async()=>{if(!d.open||d.dataset.l)return;d.dataset.l=1;\n  try{const r=await fetch(\"/api/admin/receipt/\"+d.dataset.r,{headers:{authorization:\"Bearer \"+tok()}});d.querySelector(\"div\").innerHTML=`<img src=\"${URL.createObjectURL(await r.blob())}\" alt=\"resit\">`}catch(e){d.querySelector(\"div\").textContent=\"Gagal load resit\"}})}\n\nfunction acords(){return;const S=[\"Diproses\",\"Siap\",\"Ditolak\"],B=$(\"#aords\");\n B.innerHTML=(D.accOrders||[]).map(o=>{const a=o.acc_status||\"Diproses\";return `<div class=\"row\"><b>${esc(o.username)} • RM 1.00${o.robux>0?\" • + \"+o.robux+\" R\":\"\"}</b>\n<div class=\"m\">${esc(o.phone)} • ${new Date(o.ts).toLocaleString(\"ms-MY\",{timeZone:\"Asia/Kuala_Lumpur\"})}</div>\n<details data-r=\"${o.id}\"><summary class=\"m\">Lihat resit</summary><div></div></details>\n<div style=\"display:flex;flex-wrap:wrap;gap:8px;margin-top:6px\">${S.map(s=>`<button class=\"${a===s?\"\":\"g\"}\" data-ao=\"${o.id}\" data-as=\"${s}\">${s}</button>`).join(\"\")}${o.robux>0?\"\":`<button class=\"g\" data-ad=\"${o.id}\">🗑 Padam</button>`}</div></div>`}).join(\"\")||'<div class=\"m\">Tiada order account.</div>';\n B.querySelectorAll(\"[data-as]\").forEach(b=>b.onclick=()=>act(\"admin/order/\"+b.dataset.ao+\"/acc\",\"POST\",{status:b.dataset.as}));\n B.querySelectorAll(\"[data-ad]\").forEach(b=>b.onclick=()=>confirm(\"Padam order account ni?\")&&act(\"admin/order/\"+b.dataset.ad,\"DELETE\"));\n B.querySelectorAll(\"details[data-r]\").forEach(d=>d.ontoggle=async()=>{if(!d.open||d.dataset.l)return;d.dataset.l=1;\n  try{const r=await fetch(\"/api/admin/receipt/\"+d.dataset.r,{headers:{authorization:\"Bearer \"+tok()}});d.querySelector(\"div\").innerHTML=`<img src=\"${URL.createObjectURL(await r.blob())}\" alt=\"resit\">`}catch(e){d.querySelector(\"div\").textContent=\"Gagal load resit\"}})}\n\nroute();\n</script></body></html>\n";

const EXTRA = String.raw`<style>
.pk{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:14px}
.pk button{background:var(--bg);color:var(--ink);border:2px solid var(--ln);padding:14px 4px}
.pk button.on{border-color:var(--pk);background:var(--pk2)}
.hide{display:none!important}
.sm{padding:10px 12px}.sm h2{font-size:.95rem;margin-bottom:4px}
.sm input{padding:7px 10px;margin:3px 0;font-size:16px}.sm button{padding:7px 12px}
#app{padding-bottom:110px}
#stt>.c{display:none;padding:10px 12px;font-size:.85rem}
#stt h2{font-size:.95rem;margin-bottom:4px}#stt input{padding:7px 10px;font-size:16px}#stt button{padding:7px 12px}
.lim{white-space:pre-line;font-size:.75rem;line-height:1.4;margin-top:8px;padding-top:8px;border-top:1px dashed var(--ln)}
#bar{position:fixed;left:0;right:0;bottom:0;z-index:50;background:var(--card);border-top:1px solid var(--ln);padding:10px 16px calc(10px + env(safe-area-inset-bottom,0px))}
#bar>div{max-width:490px;margin:auto}
</style><script>
function step(){
 if(!$("#amt")||$("#bar"))return;
 const A=$("#amt"),row=A.parentNode,card=row.parentNode,box=id=>$(id).closest(".c");
 const info=box("#un"),warn=box("#wk"),promo=box("#pc"),pay=box("[data-z]"),rc=box("#rc"),check=box("#ck"),nw=$("#nw"),wk=$("#wk");
 const wa=$('a[href*="wa.me"]');if(wa)wa.parentNode.remove();
 $("#hrs").parentNode.remove();$("#h24").remove();
 info.classList.add("sm");promo.classList.add("sm");app.insertBefore(info,card);
 wk.checked=true;wk.parentNode.classList.add("hide");
 const pk=document.createElement("div");pk.className="pk";
 [10,50,100,300,500,1000].forEach(n=>{const b=document.createElement("button");b.dataset.n=n;
  b.innerHTML="<b>"+n+" Robux</b><br>"+rm(price(n));
  b.onclick=()=>{A.value=n;A.dispatchEvent(new Event("input"))};pk.appendChild(b)});
 card.insertBefore(pk,row);
 row.insertAdjacentHTML("beforebegin",'<h2>Nak custom robux ?</h2><div class="m" id="pinfo">1 Robux - RM 0.039 / Min 10 robux</div>');
 row.nextElementSibling.remove();
 /* page 1: buang borang review (kekal senarai review sahaja) */
 $("#rt").parentNode.remove();$("#rv").remove();$("#rp").nextElementSibling.remove();$("#rp").remove();$("#re").remove();$("#rs").remove();
 /* Quick Question pindah ke page 2 (bawah warning), Bukti jualan dibuang */
 const qq=$("details.q").closest(".c");$("#pfc").remove();
 const two=[warn,qq],form=[promo,pay,rc,$("#er"),$("#go")],help=document.createElement("div"),rate=document.createElement("div"),post=[check,help],all=form.concat($("#stt"),check,help,nw,rate),three=all.filter(e=>!post.includes(e));
 help.className="c";help.innerHTML='Website bug atau ada masalah dengan order ? Sila contact admin :<br><button class="g" id="hp" style="margin-top:6px;padding:6px 14px;font-size:1.2rem">📲</button><span id="hn" class="hide" style="margin-left:8px">Wyn : <a href="https://wa.me/601126270494">01126270494</a></span>';
 help.classList.add("sm");check.classList.add("sm");help.style.display="none";
 help.querySelector("#hp").onclick=()=>help.querySelector("#hn").classList.toggle("hide");
 rate.className="c sm";rate.style.display="none";
 rate.innerHTML='<h2>🎀 RATING</h2><input id="r3s" type="number" min="1" max="5" value="5" aria-label="Bintang 1-5"><textarea id="r3t" rows="2" placeholder="Tulis review" style="font-size:16px"></textarea><div class="m" id="r3m"></div><button id="r3b">Hantar review</button>';
 const q3=s=>rate.querySelector(s);
 q3("#r3b").onclick=async()=>{const v=q3("#r3t").value.trim(),m=q3("#r3m");if(!v)return m.textContent="Tulis review dahulu.";
  q3("#r3b").disabled=true;
  try{await api("reviews","POST",{stars:+q3("#r3s").value||5,text:v,photo:"",order:last()});q3("#r3t").value="";m.textContent="Terima kasih atas review anda 🎀"}
  catch(e){m.textContent=e.status?e.message:"Gagal hantar review. Cuba lagi."}
  q3("#r3b").disabled=false};
 const LIM='• UP LIMIT ROBUX\nGaris 3 - setting - robux\n\n🎀Limit acc baru 500 sehari / 1k sebulan\n{ Acc baru tak boleh tukar limit }\n🎀Limit acc lama 5k sehari / 10k sebulan\n{ Get higher limit - Secure email }\n\n• CHECK TRANSACTION ROBUX\nGaris 3 - setting - robux - transaction - transfer robux received\n\nCth : Received 390 > boleh topup 110\nCth : Received 930 > boleh topup 70\nCth : Received 2700 > boleh topup 2300\nCth : Received 8900 > boleh topup 1100';
 new MutationObserver(()=>{$("#stt").querySelectorAll(".nb").forEach(b=>{const c=b.parentNode;if(c.querySelector(".lim"))return;
  const d=document.createElement("div");d.className="lim";d.textContent=LIM;c.appendChild(d)})}).observe($("#stt"),{childList:true,subtree:true});
 const only=document.createElement("style");app.appendChild(only);
 const last=()=>{try{return localStorage.getItem("wyn_o")||""}catch(e){return ""}};
 const one=[...app.children].filter(e=>!two.includes(e)&&!three.includes(e)&&!post.includes(e));
 two.concat(all).forEach(e=>app.appendChild(e));
 post.forEach(e=>e.classList.add("hide")); /* Check order + Contact admin: keluar lepas place order sahaja */
 const back=document.createElement("button");back.className="g";back.textContent="⬅️ Kembali";
 app.prepend(back);
 const bar=document.createElement("div");bar.id="bar";
 bar.innerHTML='<div class="e" id="be"></div><div class="r"><div><div class="m" id="bn"></div><div class="tot" id="bt"></div></div><button id="nx" style="font-size:1.3rem">➡️</button></div>';
 app.appendChild(bar);
 let page=1;
 const show=p=>{page=p;[one,two,three].forEach((g,i)=>g.forEach(e=>e.classList.toggle("hide",i===1||p!==i+1)));
  back.classList.toggle("hide",p===1);$("#nx").classList.toggle("hide",p===3);$("#be").textContent="";scrollTo(0,0)};
 const sync=()=>{const n=+A.value;
  $("#bn").textContent=n+" Robux";$("#bt").textContent=$("#tot").textContent;$("#be").textContent="";
  pk.querySelectorAll("button").forEach(b=>b.classList.toggle("on",+b.dataset.n===n))};
 new MutationObserver(sync).observe($("#tot"),{childList:true});
 $("#nx").onclick=()=>{const n=+A.value,be=$("#be");
  if(page===1){
   if(!st.open)return be.textContent="Maaf, kedai sedang tutup.";
   if($("#ae").textContent)return be.textContent=$("#ae").textContent;
   if(n>st.stock)return be.textContent="Stok tidak cukup.";
   if(!$("#un").value.trim()||!$("#ph").value.trim())return be.textContent="Sila isi username dan no phone.";
   if($("#av .e"))return be.textContent="Username Roblox tidak dijumpai.";
  }
  show(3)};
 back.onclick=()=>show(1);
 nw.addEventListener("click",()=>{wk.checked=true;show(1)});
 const done=()=>{show(3);only.textContent='#stt>.c[data-id="'+last().replace(/[^\w-]/g,"")+'"]{display:block}';form.forEach(e=>e.classList.add("hide"));post.forEach(e=>e.classList.remove("hide"));back.classList.add("hide");bar.classList.add("hide");nw.style.display="block";rate.style.display=""};
 new MutationObserver(()=>{if(nw.style.display==="block"&&!form[0].classList.contains("hide")){try{localStorage.setItem("wyn_p3","1")}catch(e){}done()}}).observe(nw,{attributes:true,attributeFilter:["style"]});
 nw.addEventListener("click",()=>{only.textContent="";rate.style.display="none";post.forEach(e=>e.classList.add("hide"));try{localStorage.removeItem("wyn_p3")}catch(e){}bar.classList.remove("hide")});
 sync();show(1);
 let p3="";try{p3=localStorage.getItem("wyn_p3")}catch(e){}
 if(p3&&last())done();
}
const shopLama=shop;
shop=function(){shopLama();step()};
step();
/* ===== PATCH WynStore: pink plain, next/back, ringkasan order, status order, admin, header ===== */
(function(){
 /* 1. Latar soft pink plain (paksa tema cerah) */
 var sty=document.createElement("style");
 sty.textContent=":root{--bg:#fde9ef;--card:#fff7f9;--ln:#f4cfdb}"
  +"#ords [data-s]{flex:1;padding:12px 8px}"
  +"#ords [data-od]{padding:12px 14px}";
 document.head.appendChild(sty);
 document.documentElement.setAttribute("data-theme","light");

 /* simpan username + phone dalam peranti customer (untuk paparan status order) */
 var IK="wyn_inf";
 function gi(){try{return JSON.parse(localStorage.getItem(IK)||"{}")}catch(e){return {}}}
 function si(id,v){try{var m=gi();m[id]=Object.assign(m[id]||{},v);var k=Object.keys(m);while(k.length>20){delete m[k.shift()]}localStorage.setItem(IK,JSON.stringify(m))}catch(e){}}
 var api0=api;
 api=function(p,m,d){var r=api0.apply(this,arguments);
  try{
   if(m==="POST"&&d){
    var nm=String(d.username||"").replace(/^@/,"");
    if(p==="order"){r.then(function(x){if(x&&x.id)si(x.id,{u:nm,p:d.phone})},function(){})}
    var mm=/^order\/([\w-]+)\/username$/.exec(p);
    if(mm){r.then(function(){si(mm[1],{u:nm})},function(){})}
   }
  }catch(e){}
  return r};

 /* 4. Status order: No invoice, Username, No phone, Robux + ayat lama */
 var MSG={
  Diproses:"🎀 Terima kasih checkout dengan Wynstore. Order anda sedang diproses oleh admin. Proses mungkin mengambil masa 1 - 10 menit dan mengikut giliran.",
  Siap:"🎀 Proses penghantaran robux anda telah siap dan berjaya. Jangan lupa datang lagi dan rating review kita 🤭",
  Limit:"🎀 Maaf, Account roblox anda sedang limit, sila check kembali limit Robux harian anda. Jika masih limit dan ingin hantar ke account yang lain, sila isi username di bawah.",
  Ditolak:"🎀 Maaf, order anda ditolak. Sila chat admin untuk keterangan lebih lanjut."
 };
 function li(k,v){return '<div style="margin-top:2px">• '+k+' : <b>'+v+'</b></div>'}
 track=function(id){var box=$("#stt");if(!box)return;
  var card=box.querySelector('[data-id="'+id+'"]');
  if(!card){card=document.createElement("div");card.className="c";card.dataset.id=id;box.prepend(card)}
  if(tks[id])clearInterval(tks[id]);
  var lastS="";
  var poll=async function(){
   try{
    var o=await api("order/"+id);o.status=SS(o.status);
    var as=o.acc_status||"Diproses",key=o.status+"|"+(o.acc?as:"");
    if(key===lastS&&card.querySelector("[data-x]"))return;
    lastS=key;
    var rbx=o.robux>0,inf=gi()[id]||{};
    var rbL=(o.robux>0?o.robux:"")+(o.acc?(o.robux>0?" + ":"")+"Account":"");
    var accSec=o.acc?'<div style="margin-top:12px;padding-top:10px;border-top:1px dashed var(--ln)"><b>🎀 Account</b> <span class="b">'+esc(as)+'</span><div style="margin-top:8px">'+(AM[as]||"")+'</div>'+'</div>':"";
    card.innerHTML='<h2>🎀 Status order</h2><span data-x="1"></span>'
     +(rbx?'<span class="b">'+esc(o.status)+'</span>':"")
     +'<div style="margin-top:8px">'
     +li("No invoice",esc(id.toUpperCase()))
     +li("Username",esc(inf.u||"-"))
     +li("No phone",esc(inf.p||"-"))
     +li("Robux",esc(rbL||"-"))
     +'</div>'
     +(rbx?'<div style="margin-top:8px">'+(MSG[o.status]||"")+'</div>'
      +(o.status==="Limit"?'<input class="nu" placeholder="Username Roblox (baru)"><input class="np" type="tel" placeholder="No phone masa order"><div class="e ne"></div><button class="nb" style="width:100%">Hantar username</button>':""):"")
     +accSec;
    if(rbx&&o.status==="Limit"){
     card.querySelector(".nb").onclick=async function(){
      var nb=card.querySelector(".nb"),ne=card.querySelector(".ne"),u=card.querySelector(".nu").value.trim();
      ne.textContent="";if(!u){ne.textContent="Sila isi username.";return}
      var ph=card.querySelector(".np").value.trim();if(!ph){ne.textContent="Sila isi no phone.";return}
      nb.disabled=true;
      try{await api("order/"+id+"/username","POST",{username:u,phone:ph});lastS="";poll()}
      catch(x){ne.textContent=x.message||"Gagal. Cuba lagi.";nb.disabled=false}
     };
    }
   }catch(e){
    if(e.status===404){clearInterval(tks[id]);card.remove();delO(id);
     try{if(localStorage.getItem("wyn_o")===id)localStorage.removeItem("wyn_o")}catch(x){}}
   }
  };
  poll();tks[id]=setInterval(poll,8000);timers.push(tks[id]);
 };

 /* 5. Admin (order masuk): No invoice, Username, No phone, Robux */
 ords=function(){
  var box=$("#ords");if(!box)return;
  var bt=function(o,s){return '<button class="'+(SS(o.status)===s?"":"g")+'" data-o="'+o.id+'" data-s="'+s+'">'+s+'</button>'};
  var ln=function(k,v){return '<div style="font-size:1rem;margin:2px 0">• '+k+' : <b>'+v+'</b></div>'};
  box.innerHTML=D.orders.map(function(o){
   return '<div class="row">'
    +ln("No invoice",esc(o.id.toUpperCase()))
    +ln("Username",esc(o.username))
    +ln("No phone",esc(o.phone))
    +ln("Robux",esc(o.robux+(o.acc?" + Account":"")))
    +ln("Pembayaran",esc(o.pay||"-"))
    +'<div class="m" style="margin-top:4px">'+rm(o.total)+' • '+new Date(o.ts).toLocaleString("ms-MY",{timeZone:"Asia/Kuala_Lumpur"})+(o.promo?' • '+esc(o.promo):"")+'</div>'
    +'<details data-r="'+o.id+'"><summary class="m">Lihat resit</summary><div></div></details>'
    +'<div style="display:flex;gap:8px;margin-top:6px">'+bt(o,"Diproses")+bt(o,"Siap")+'</div>'
    +'<div style="display:flex;gap:8px;margin-top:8px">'+bt(o,"Limit")+bt(o,"Ditolak")+'<button class="g" data-od="'+o.id+'">🗑 Padam</button></div></div>';
  }).join("")||'<div class="m">Tiada order.</div>';
  document.querySelectorAll("[data-s]").forEach(function(b){b.onclick=function(){act("admin/order/"+b.dataset.o+"/status","POST",{status:b.dataset.s})}});
  document.querySelectorAll("[data-od]").forEach(function(b){b.onclick=function(){if(confirm("Padam order ni? Stok dipulangkan kecuali status Siap."))act("admin/order/"+b.dataset.od,"DELETE")}});
  document.querySelectorAll("details[data-r]").forEach(function(d){d.ontoggle=async function(){
   if(!d.open||d.dataset.l)return;d.dataset.l=1;
   try{var r=await fetch("/api/admin/receipt/"+d.dataset.r,{headers:{authorization:"Bearer "+tok()}});
    d.querySelector("div").innerHTML='<img src="'+URL.createObjectURL(await r.blob())+'" alt="resit">'}
   catch(e){d.querySelector("div").textContent="Gagal load resit"}}});
 };

 /* 3. Ringkasan atas Code Promo */
 function mkSum(){
  var pc=$("#pc");if(!pc||$("#xsum"))return;
  var promo=pc.closest(".c");
  var sum=document.createElement("div");sum.className="c sm";sum.id="xsum";
  sum.innerHTML='<h2>🎀 Maklumat order</h2><div id="xsb"></div>';
  promo.parentNode.insertBefore(sum,promo);
  var up=function(){
   var u=($("#un")?$("#un").value:"").trim().replace(/^@/,""),p=($("#ph")?$("#ph").value:"").trim(),n=+($("#amt")?$("#amt").value:0);
   $("#xsb").innerHTML=li("No invoice","Dijana selepas place order")+li("Username",esc(u||"-"))+li("No phone",esc(p||"-"))+li("Robux",n>0?n:"-");
  };
  var sync=function(){sum.classList.toggle("hide",promo.classList.contains("hide"));up()};
  new MutationObserver(sync).observe(promo,{attributes:true,attributeFilter:["class"]});
  ["un","ph","amt"].forEach(function(i){var e=$("#"+i);if(e)e.addEventListener("input",up)});
  var t=$("#tot");if(t)new MutationObserver(up).observe(t,{childList:true});
  sync();
 }

 /* Header atas (logo kecil + nama + menu garis 3) + logo besar tak bulat */
 var hs=document.createElement("style");
 hs.textContent="#app>img[alt=WynStore]{width:100%!important;height:auto!important;border-radius:24px!important;border:0!important;margin:10px 0 6px!important;object-fit:cover!important}"
  +"#hdr{position:sticky;top:8px;z-index:60;margin:4px 0 8px}"
  +"#hdr .bar{display:flex;align-items:center;gap:10px;background:var(--card);border:1px solid var(--ln);border-radius:99px;padding:8px 10px 8px 8px;box-shadow:0 4px 14px rgba(232,98,143,.18)}"
  +"#hdr .bar img{width:44px;height:44px;border-radius:50%;object-fit:cover}"
  +"#hdr .nm{flex:1;font-weight:800;font-size:1.25rem;color:var(--pk)}"
  +"#hdr .bg{width:44px;height:44px;border-radius:50%;padding:0;font-size:1.3rem;background:var(--pk2);color:var(--ink)}"
  +"#hdr .mn{display:none;margin-top:8px;background:var(--card);border:1px solid var(--ln);border-radius:18px;padding:6px 14px}"
  +"#hdr .mn.on{display:block}"
  +"#hdr .mn a{display:block;padding:10px 0;text-decoration:none;color:var(--ink);font-weight:600;border-top:1px dashed var(--ln)}"
  +"#hdr .mn a:first-child{border-top:0}"
 +"#hdr .mt{font-weight:800;color:var(--pk);padding:6px 0 4px}"
 +"#hdr .mn a:nth-child(2){border-top:0}"
 +"#ov{display:none;position:fixed;inset:0;z-index:55;background:var(--bg);overflow:auto;-webkit-overflow-scrolling:touch}"
 +"#ov.on{display:block}"
 +"#ov .in{max-width:490px;margin:auto;padding:96px 16px 40px}"
 +"#ov h1{font-size:2rem;font-weight:800;color:var(--pk);margin:8px 0 6px}"
 +"#ov .sub{color:var(--ink);opacity:.8;margin-bottom:18px}"
 +"#ov .c.hide{display:block!important}"
 +"#ckc{border:2px dashed var(--ln);border-radius:28px;padding:20px 16px}"
 +"#ckc .fl{font-weight:700;margin:2px 0 8px}"
 +"#ckc .rd{display:flex;align-items:center;gap:12px;border:2px solid var(--ln);background:#fff;border-radius:99px;padding:12px 16px;margin:8px 0;cursor:pointer}"
 +"#ckc .rd.on{border-color:var(--pk);background:var(--pk2)}"
 +"#ckc .rd input{width:20px;height:20px;flex:0 0 20px;margin:0;accent-color:var(--pk)}"
 +"#ckc #ck{width:100%;border:2px solid var(--pk);border-radius:99px;padding:13px 16px;font-size:16px;background:#fff}"
 +"#ckc .sbtn{width:100%;margin-top:16px;border-radius:99px;padding:14px;font-size:1.05rem}"
 +"#ckc #ckr{margin-top:12px}";
 document.head.appendChild(hs);
 function mkHdr(){
  if($("#hdr")||isAdmin())return;
  var h=document.createElement("div");h.id="hdr";
  h.innerHTML='<div class="bar"><img src="/logo.jpg" alt=""><span class="nm">WynStore</span><button class="bg" id="hb" aria-label="Menu">☰</button></div>'
   +'<div class="mn" id="hm"><div class="mt">Menu</div><a href="#" data-v="ck">🔎 Check Order</a><a href="#" data-v="wa">💬 Whatsapp Admin</a><a href="#" data-v="wn">⚠️ Noted &amp; Warning</a><a href="#" data-v="qq">❓ Quick Question</a></div>';
  app.prepend(h);
  var m=$("#hm");
  $("#hb").onclick=function(){m.classList.toggle("on")};

  /* kad Check Order: bentuk baru (Search by + input + Search), hanya keluar bila tekan menu */
  var ck=$("#ck"),ckb=$("#ckb"),ckr=$("#ckr"),ckc=ck.closest(".c");
  ckc.id="ckc";ckc.classList.remove("sm");ckc.innerHTML="";
  var sb=document.createElement("div");
  sb.innerHTML='<div class="fl">Search by</div>'
   +'<label class="rd"><input type="radio" name="sb" value="inv"><span>Invoice number</span></label>'
   +'<label class="rd on"><input type="radio" name="sb" value="usr" checked><span>Roblox username</span></label>'
   +'<label class="rd"><input type="radio" name="sb" value="tel"><span>WhatsApp number</span></label>'
   +'<div class="fl" id="ckl" style="margin-top:14px">Roblox username</div>';
  ckc.appendChild(sb);ckc.appendChild(ck);ckc.appendChild(ckb);ckc.appendChild(ckr);
  ckb.textContent="Search";ckb.className="sbtn";
  var LB={inv:["Invoice number","cth: wyn-xxxx","text"],usr:["Roblox username","Username Roblox anda","text"],tel:["WhatsApp number","cth: 0112XXXXXXX","tel"]};
  sb.addEventListener("change",function(e){
   var v=e.target.value,x=LB[v];if(!x)return;
   sb.querySelectorAll(".rd").forEach(function(l){l.classList.toggle("on",l.querySelector("input").checked)});
   $("#ckl").textContent=x[0];ck.placeholder=x[1];ck.setAttribute("inputmode",x[2]==="tel"?"tel":"text");ck.value="";ckr.innerHTML="";
  });
  ck.placeholder=LB.usr[1];
  ckc.remove();

  /* paparan penuh (overlay) untuk item menu */
  var ov=document.createElement("div");ov.id="ov";
  ov.innerHTML='<div class="in"><button class="g" id="ovx" style="float:right;padding:6px 14px">✕ Tutup</button><h1 id="ovt"></h1><div class="sub" id="ovs"></div><div id="ovb"></div></div>';
  document.body.appendChild(ov);
  var ovb=$("#ovb");
  function closeOv(){ov.classList.remove("on");if(ckc.parentNode===ovb)ckc.remove();ovb.innerHTML="";document.body.style.overflow=""}
  function openOv(t,sub,node){
   ovb.innerHTML="";ovb.appendChild(node);
   $("#ovt").textContent=t;$("#ovs").textContent=sub||"";
   ov.classList.add("on");ov.scrollTop=0;document.body.style.overflow="hidden";
  }
  m.addEventListener("click",function(e){
   var a=e.target.closest("a");if(!a)return;
   var v=a.getAttribute("data-v");if(!v){m.classList.remove("on");return}
   e.preventDefault();m.classList.remove("on");
   if(v==="po"){
    closeOv();var nw=$("#nw");
    if(nw&&nw.style.display==="block")nw.click();
    scrollTo(0,0);
   }else if(v==="ck"){
    openOv("Track an order","Tak perlu login. Cari guna salah satu daripada ini.",ckc);
   }else if(v==="wa"){
    var wd=document.createElement("div");wd.className="c";
    wd.innerHTML='<h2>Robux tak masuk atau account roblox limit ?</h2><div class="m">Sila chat admin untuk pertanyaan. Admin akan balas secepat yang mungkin. Terima kasih</div><div class="m" style="margin-top:12px"><b>Admin Wyn :</b> <a href="https://wa.me/601126270494" target="_blank" rel="noopener">01126270494</a></div>';
    openOv("Whatsapp Admin","",wd);
   }else if(v==="wn"){
    var w=$("#wk").closest(".c").cloneNode(true),lb=w.querySelector("label");if(lb)lb.remove();
    w.removeAttribute("id");w.classList.remove("hide");w.querySelectorAll("[id]").forEach(function(x){x.removeAttribute("id")});
    openOv("Noted &amp; Warning".replace("&amp;","&"),"Sila baca sebelum membuat sebarang pembayaran.",w);
   }else if(v==="qq"){
    var q=$("details.q").closest(".c").cloneNode(true);
    q.classList.remove("hide");q.querySelectorAll("[id]").forEach(function(x){x.removeAttribute("id")});
    openOv("Quick Question","Soalan yang selalu ditanya.",q);
   }
  });
  ov.addEventListener("click",function(e){if(e.target===ov||e.target.id==="ovx")closeOv()});
 }

 /* 2. Butang jadi tulisan: next / back */
 function fixUI(){
  var nx=$("#nx");if(nx){nx.textContent="next";nx.style.fontSize="1.05rem"}
  var bk=[].slice.call(app.children).filter(function(e){return e.tagName==="BUTTON"&&!e.id})[0];
  if(bk)bk.textContent="back";
  mkSum();
  mkHdr();
 }
 var shopB=shop;
 shop=function(){shopB();fixUI()};
 fixUI();

 /* Harga Robux dari server (admin boleh ubah) */
 var live0=live;
 live=function(){
  try{
   if(st&&st.price>0){
    var ch=st.price!==PPR;PPR=st.price;
    var pi=$("#pinfo");if(pi)pi.textContent="1 Robux - RM "+(+PPR.toFixed(4))+" / Min 10 robux";
    if(ch){
     document.querySelectorAll(".pk button[data-n]").forEach(function(b){b.innerHTML="<b>"+b.dataset.n+" Robux</b><br>"+rm(price(+b.dataset.n))});
     var am=$("#amt");if(am)am.dispatchEvent(new Event("input"));
    }
   }
  }catch(e){}
  live0();
 };

 /* kad status yang dah dilukis oleh kod lama masa page load: lukis semula guna format baru */
 if($("#stt")){
  var ids=OL(),lo="";try{lo=localStorage.getItem("wyn_o")||""}catch(e){}
  if(lo&&ids.indexOf(lo)<0)ids.push(lo);
  ids.forEach(function(i){track(i)});
 }
})();

/* ===== PATCH 2: banner penuh, teks intro, custom robux ===== */
(function(){
 var s=document.createElement("style");
 s.textContent="body{overflow-x:hidden}"
  +".hero{position:relative;width:100vw;margin-left:calc(50% - 50vw);margin-top:6px}"
  +".hero>img{display:block;width:100%!important;height:46vw!important;max-height:380px;object-fit:cover;object-position:center top;border-radius:0!important;margin:0!important;border:0!important}"
  +".hero::after{content:'';position:absolute;left:0;right:0;bottom:0;height:60%;pointer-events:none;background:linear-gradient(to bottom,rgba(253,233,239,0),var(--bg));-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);-webkit-mask-image:linear-gradient(to bottom,transparent,#000 65%);mask-image:linear-gradient(to bottom,transparent,#000 65%)}"
  +".cst{border:2px dashed var(--ln);border-radius:24px;padding:14px;margin:14px 0 8px;background:var(--bg);text-align:center}"
  +".cst h2{color:var(--pk);font-size:1rem;margin:0 0 10px}"
  +".cst .r{gap:10px;justify-content:center}"
  +".cst #mn,.cst #pl{flex:0 0 48px;width:48px;height:48px;padding:0;border-radius:50%;font-size:1.5rem;line-height:1}"
  +".cst #amt{flex:1;min-width:0;height:48px;margin:0;text-align:center;font-size:1.3rem;font-weight:800;color:var(--pk);background:#fff;border:2px solid var(--pk);border-radius:99px;-moz-appearance:textfield}"
  +"#amt::-webkit-outer-spin-button,#amt::-webkit-inner-spin-button{-webkit-appearance:none;margin:0}";
 document.head.appendChild(s);

 function fixUI2(){
  if(isAdmin()||!$("#amt"))return;

  /* buang tajuk WynStore besar, tukar ayat intro */
  var h1=app.querySelector(":scope>h1");if(h1)h1.remove();
  var p=app.querySelector(":scope>p");
  if(p&&!p.dataset.n){p.dataset.n=1;p.className="m";p.style.cssText="text-align:center;margin:8px 0";
   p.innerHTML="WynStore merupakan website digital topup robux. Kita hanya menyediakan khidmat via <b>username</b> sahaja. Pembayaran yang mudah dengan menggunakan qr duitnow atau qr touch n go. Selamat Shopping 🥳"}

  /* banner penuh, separuh atas, bawah blur */
  var im=app.querySelector(":scope>img[alt=WynStore]");
  if(im){im.src="/banner.jpg";var w=document.createElement("div");w.className="hero";im.replaceWith(w);w.appendChild(im)}

  /* custom robux: buang ayat harga, cantikkan */
  var pi=$("#pinfo");if(pi)pi.remove();
  var h=[].slice.call(app.querySelectorAll("h2")).filter(function(x){return /custom robux|Custom nilai/i.test(x.textContent)})[0];
  if(h&&!h.closest(".cst")){
   h.textContent="Custom nilai robux dibawah";
   var row=$("#amt").parentNode,b=document.createElement("div");b.className="cst";
   h.parentNode.insertBefore(b,h);b.appendChild(h);b.appendChild(row)}
 }
 var sh2=shop;shop=function(){sh2();fixUI2()};
 fixUI2();
})();

/* ===== PATCH 3: banner full atas, header duduk atas gambar ===== */
(function(){
 var s=document.createElement("style");
 s.textContent=
  /* buang padding atas supaya gambar boleh sampai tepi skrin */
  ":root{padding-top:0!important}"
  +"#app{padding-top:0!important}"
  +".hero{position:relative;width:100vw;margin:0 0 -40px calc(50% - 50vw)!important;z-index:0}"
  +".hero>img{width:100%!important;height:calc(62vw + env(safe-area-inset-top,0px))!important;max-height:460px;object-fit:cover;object-position:center top;display:block;border-radius:0!important;margin:0!important}"
  +".hero::after{height:55%!important;background:linear-gradient(to bottom,rgba(253,233,239,0),var(--bg))!important}"
  /* header terapung atas gambar */
  +"#hdr{position:fixed!important;left:0;right:0;top:calc(env(safe-area-inset-top,0px) + 8px)!important;margin:0 auto!important;width:calc(100% - 32px);max-width:488px;z-index:60}"
  +"#hdr .bar{box-shadow:0 6px 18px rgba(232,98,143,.25)}"
  /* ruang bawah gambar sebelum teks intro */
  +".hero+p{position:relative;z-index:1;padding-top:6px}";
 document.head.appendChild(s);

 function fixUI3(){
  if(isAdmin())return;
  /* pastikan hero jadi anak pertama #app, header tak ambil ruang (sebab fixed) */
  var hero=app.querySelector(":scope>.hero");
  if(hero&&app.firstElementChild!==hero)app.prepend(hero);
 }
 var sh3=shop;shop=function(){sh3();fixUI3()};
 fixUI3();
})();

/* ===== PATCH 4: nama cantik, buang intro, UI cantik, robux kecil, bahasa Malay/English ===== */
(function(){
 var FOOT_MS="Terima kasih kerana menyokong dan beli dengan WynStore. Kami amat hargai pembelian anda sepenuhnya. Jangan lupa berikan rating yang jujur supaya kami boleh perbaiki dengan lebih baik🎀";
 var LIM_EN="• INCREASE ROBUX LIMIT\nThree-line menu - Settings - Robux\n\n🎀New account limit: 500 per day / 1k per month\n{ New accounts can't change the limit }\n🎀Old account limit: 5k per day / 10k per month\n{ Get higher limit - Secure email }\n\n• CHECK ROBUX TRANSACTIONS\nThree-line menu - Settings - Robux - Transactions - Transfer Robux received\n\nEx: Received 390 > can top up 110\nEx: Received 930 > can top up 70\nEx: Received 2700 > can top up 2300\nEx: Received 8900 > can top up 1100";

 /* ---------- CSS ---------- */
 var s=document.createElement("style");
 s.textContent=
  "html body{background:linear-gradient(180deg,var(--bg) 0%,#fff3f7 45%,var(--bg) 100%);min-height:100vh}"
  +"html body .c{border-radius:24px;box-shadow:0 8px 22px rgba(232,98,143,.10);background:var(--card);border:1px solid var(--ln)}"
  +"html body .c h2{font-weight:800;letter-spacing:.2px}"
  +"html body button{border-radius:14px;transition:transform .12s}"
  +"html body button:active{transform:scale(.97)}"
  +"html body button:not(.g){background:linear-gradient(135deg,#f58bb0,#e8628f);box-shadow:0 4px 12px rgba(232,98,143,.28)}"
  +"html body button.g{background:var(--pk2);box-shadow:none}"
  +"html body input:not([type=checkbox]):not([type=radio]):not([type=file]),html body textarea{background:#fff;border:1.5px solid var(--ln);border-radius:14px}"
  +"html body input:focus,html body textarea:focus{outline:0;border-color:var(--pk);box-shadow:0 0 0 3px rgba(232,98,143,.18)}"
  +"html body input[type=file]{border:1.5px dashed var(--pk);background:#fff;padding:12px;border-radius:14px}"
  +"html body .b{background:linear-gradient(135deg,#fde0ea,#f9c6d4);font-weight:700}"
  +"html body details.q summary{font-weight:700}"
  +"html body #bar{background:rgba(255,247,249,.92);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);border-radius:22px 22px 0 0;box-shadow:0 -8px 24px rgba(232,98,143,.14);border-top:0}"
  +"html body #nx{border-radius:99px;padding:12px 28px}"
  /* nama header */
  +"html body #hdr .nm{font-weight:400;font-size:1.6rem;line-height:1;letter-spacing:.5px;text-shadow:0 1px 0 #fff,0 3px 8px rgba(232,98,143,.25)}"
  /* menu bahasa */
  +"html body #hdr .mn .lg{display:flex;align-items:center;gap:8px;padding:10px 0;border-top:1px dashed var(--ln);font-weight:600;cursor:pointer}"
  +"html body #hdr .mn .lg span{padding:4px 12px;border-radius:99px;opacity:.6}"
  +"html body #hdr .mn .lg span.on{background:var(--pk2);color:var(--pk);opacity:1;font-weight:800}"
  +"html body #hdr .mn .lg i{font-style:normal;opacity:.5}"
  /* kad selepas banner (intro dah dibuang) */
  +"html body .hero+*{position:relative;z-index:1}"
  /* page robux lebih kecil */
  +"html body .rb{padding:10px 12px}"
  +"html body .rb>h2{font-size:.95rem;margin-bottom:6px}"
  +"html body .rb .tot{font-size:1.1rem}"
  +"html body .pk{gap:8px;margin-bottom:8px}"
  +"html body .pk button{padding:8px 4px;font-size:.9rem;line-height:1.25;border-radius:16px;background:#fff;color:var(--ink);border:2px solid var(--ln);box-shadow:none}"
  +"html body .pk button.on{border-color:var(--pk);background:var(--pk2);box-shadow:0 4px 12px rgba(232,98,143,.22)}"
  +"html body .cst{padding:10px;margin:8px 0 4px;border-radius:20px}"
  +"html body .cst h2{font-size:.9rem;margin:0 0 8px}"
  +"html body .cst #mn,html body .cst #pl{flex:0 0 40px;width:40px;height:40px;font-size:1.25rem}"
  +"html body .cst #amt{height:40px;font-size:1.1rem}"
  +"html body .ft{text-align:center;font-size:.85rem;line-height:1.5;padding:0 8px}";
 document.head.appendChild(s);

 /* ---------- Bahasa ---------- */
 var lang="";try{lang=localStorage.getItem("wyn_lang")||""}catch(e){}
 if(!lang){var nl=(navigator.language||"ms").toLowerCase();lang=/^(ms|id|en)/.test(nl)?"ms":"en"}
 var store=new WeakMap();
 var EN={
  "Noted & Warning":"Notes & Warnings",
  "Quick Question":"FAQ",
  "Whatsapp Admin":"WhatsApp Admin",
  "✕ Tutup":"✕ Close",
  "Tak perlu login. Cari guna salah satu daripada ini.":"No login needed. Search using any of these.",
  "Sila baca sebelum membuat sebarang pembayaran.":"Please read before making any payment.",
  "Soalan yang selalu ditanya.":"Frequently asked questions.",
  "Mencari...":"Searching...",
  "Masukkan sekurang-kurangnya 3 aksara.":"Enter at least 3 characters.",
  "Tiada order dijumpai. Semak semula no invois / no phone / username.":"No orders found. Please recheck the invoice no. / phone no. / username.",
  "Gagal semak. Cuba lagi.":"Check failed. Please try again.",
  "Sedang diproses admin (1 - 10 minit).":"Being processed by admin (1 - 10 minutes).",
  "Akaun anda limit. Sila hubungi admin atau hantar username lain.":"Your account is limited. Please contact admin or send another username.",
  "Robux telah berjaya dihantar 🎀":"Robux has been sent successfully 🎀",
  "Order ditolak. Sila chat admin.":"Order rejected. Please chat with admin.",
  "Robux tak masuk atau account roblox limit ?":"Robux not received or Roblox account limited?",
  "Sila chat admin untuk pertanyaan. Admin akan balas secepat yang mungkin. Terima kasih":"Please chat with admin for any enquiries. Admin will reply as soon as possible. Thank you",
  "Diproses":"Processing","Siap":"Done","Ditolak":"Rejected",
  "Custom nilai robux dibawah":"Custom robux amount below",
  "Minimum 10 Robux (nombor bulat sahaja)":"Minimum 10 Robux (whole numbers only)",
  "Mencari akaun...":"Searching account...",
  "Username tidak dijumpai.":"Username not found.",
  "Tak dapat semak avatar sekarang.":"Can't check avatar right now.",
  "🎀 Maklumat order":"🎀 Order info",
  "• No invoice :":"• Invoice no. :",
  "• No phone :":"• Phone no. :",
  "Dijana selepas place order":"Generated after placing order",
  "🎀 Code Promo":"🎀 Promo Code",
  "🎟️ Kod promo:":"🎟️ Promo codes:",
  "Kod tidak sah":"Invalid code",
  "Kod sudah tamat":"Code has expired",
  "Masukkan kod promo":"Enter a promo code",
  "Tekan gambar untuk besarkan":"Tap image to enlarge",
  "Tick satu untuk paparkan QR":"Tick one to show the QR",
  "Sila pilih pembayaran QR dahulu.":"Please choose a QR payment first.",
  "Wajib upload resit untuk elak penipuan.":"Receipt upload is required to prevent fraud.",
  "Maaf, kedai sedang tutup.":"Sorry, the store is currently closed.",
  "Sila lengkapkan jumlah & maklumat.":"Please complete the amount & details.",
  "Username Roblox tidak dijumpai. Sila semak ejaan.":"Roblox username not found. Please check the spelling.",
  "Username Roblox tidak dijumpai.":"Roblox username not found.",
  "Stok tidak cukup.":"Not enough stock.",
  "Sila upload resit bayaran.":"Please upload your payment receipt.",
  "Sila tick warning dahulu.":"Please tick the warning first.",
  "Gagal hantar order. Cuba lagi.":"Failed to place order. Please try again.",
  "Sila isi username dan no phone.":"Please fill in your username and phone number.",
  "Resit tidak sah / terlalu besar.":"Invalid receipt / file too large.",
  "🎀 Status order":"🎀 Order status",
  "🎀 Terima kasih checkout dengan Wynstore. Order anda sedang diproses oleh admin. Proses mungkin mengambil masa 1 - 10 menit dan mengikut giliran.":"🎀 Thank you for checking out with WynStore. Your order is being processed by admin. This may take 1 - 10 minutes and follows the queue.",
  "🎀 Proses penghantaran robux anda telah siap dan berjaya. Jangan lupa datang lagi dan rating review kita 🤭":"🎀 Your Robux delivery is complete and successful. Don't forget to come again and rate and review us 🤭",
  "🎀 Maaf, Account roblox anda sedang limit, sila check kembali limit Robux harian anda. Jika masih limit dan ingin hantar ke account yang lain, sila isi username di bawah.":"🎀 Sorry, your Roblox account is currently limited. Please check your daily Robux limit again. If it is still limited and you want to send to another account, please enter the username below.",
  "🎀 Maaf, order anda ditolak. Sila chat admin untuk keterangan lebih lanjut.":"🎀 Sorry, your order was rejected. Please chat with admin for more details.",
  "Hantar username":"Submit username",
  "Sila isi username.":"Please enter a username.",
  "Terlalu banyak cubaan. Sila chat admin.":"Too many attempts. Please chat with admin.",
  "Sila isi no phone.":"Please enter your phone number.",
  "No phone tak sepadan dengan order ini.":"Phone number doesn't match this order.",
  "Gagal. Cuba lagi.":"Failed. Please try again.",
  "Order ini tidak perlu tukar username.":"This order doesn't need a username change.",
  "Website bug atau ada masalah dengan order ? Sila contact admin :":"Website bug or a problem with your order? Please contact admin:",
  "Hantar review":"Submit review",
  "Tulis review dahulu.":"Write a review first.",
  "Terima kasih atas review anda 🎀":"Thank you for your review 🎀",
  "Gagal hantar review. Cuba lagi.":"Failed to submit review. Please try again.",
  "🎀 Rating & review":"🎀 Rating & reviews",
  "Belum ada review":"No reviews yet",
  "Tutup ▲":"Close ▲",
  "Sekadar Pemberitahuan 💢":"Just a Reminder 💢",
  "Jika anda place order diatas waktu jam 12 malam, order anda akan diproses besok pagi.":"If you place an order after 12 midnight, it will be processed tomorrow morning.",
  "Terima kasih dan selamat malam 🌚":"Thank you and good night 🌚",
  "Faham":"Got it",
  "Terima kasih kerana menyokong dan beli dengan WynStore. Kami amat hargai pembelian anda sepenuhnya. Jangan lupa berikan rating yang jujur supaya kami boleh perbaiki dengan lebih baik🎀":"Thank you for supporting and buying from WynStore. We truly appreciate your purchase. Please leave an honest rating so we can improve even better🎀",
  "🎀 Warning dan Policy Return":"🎀 Warning & Return Policy",
  "Sila baca sebelum membuat sebarang pembayaran 😊 Jika anda tidak membaca dan terus bayar itu tanda anda setuju dengan syarat kami.":"Please read before making any payment 😊 If you pay without reading, it means you agree to our terms.",
  "• Sudah verfikasi wajah dan umur":"• Face and age verification completed",
  "• Semak transfer limit":"• Check your transfer limit",
  "• Acc select / kids harus ada parental control untuk terima robux anda.":"• Select / kids accounts must have parental control to receive your Robux.",
  "• Jika anda beli lebih dari 500R, sila check limit Robux anda dahulu. Kami tidak akan dapat memproses jika akaun anda dalam keadaan limit.":"• If you buy more than 500R, please check your Robux limit first. We cannot process the order if your account is limited.",
  "🎀 Policy Return":"🎀 Return Policy",
  "• Jika kesalahan username datang daripada anda, kami tidak bertanggungjawab atas pulangan wang.":"• If the username mistake is yours, we are not responsible for refunds.",
  "• Jika kesalahan daripada pihak kami, kami akan memulangkan sepenuhnya.":"• If the mistake is on our side, we will refund in full.",
  "Adakah anda perlukan kata laluan saya?":"Do you need my password?",
  "Kami tidak memerlukan kata laluan anda. Proses kami hanya untuk pembelian via username sahaja.":"We do not need your password. Our process is only for purchases via username.",
  "Kenapa Pengesahan 2 Langkah mesti dihidupkan?":"Why must 2-Step Verification be turned on?",
  "Ia melindungi akaun anda, dan penjual memerlukannya untuk menghantar. Roblox juga mengehadkan jumlah Robux yang boleh diterima setiap hari dan bulan.":"It protects your account, and the seller needs it to send. Roblox also limits the amount of Robux you can receive each day and month.",
  "Akaun saya bawah 16 tahun. Boleh saya tambah nilai?":"My account is under 16. Can I add funds?",
  "Boleh, tetapi sesetengah akaun bawah 16 tahun perlu Kawalan Ibu Bapa dipautkan kepada ibu bapa sebelum boleh menerima Robux.":"Yes, but some accounts under 16 need Parental Controls linked to a parent before they can receive Robux.",
  "Bagaimana jika Robux saya tidak sampai?":"What if my Robux doesn't arrive?",
  "Screenshot robux transfer anda dan sila laporkan ke admin dalam masa 24jam, anda akan dibayar balik jika ia tidak dapat dihantar.":"Screenshot your Robux transfer and report it to admin within 24 hours. You will be refunded if it cannot be delivered.",
  "Bagaimana saya semak pesanan saya?":"How do I check my order?",
  "Masukkan nombor invois, nama pengguna Roblox atau nombor WhatsApp anda.":"Enter your invoice number, Roblox username or WhatsApp number."
 };
 var RX=[
  [/^Jumlah: (.*)$/,"Total: $1"],
  [/^Kod digunakan: diskaun (.*)%$/,"Code applied: $1% off"],
  [/^(@\S+) ✓ Pastikan ini akaun anda$/,"$1 ✓ Make sure this is your account"],
  [/^⭐ (.+) \/ 5 • (\d+) review$/,"⭐ $1 / 5 • $2 reviews"],
  [/^Lihat semua review \((\d+)\) ▼$/,"See all reviews ($1) ▼"]
 ];
 var PH={
  "Number phone":"Phone number",
  "Code Promo":"Promo code",
  "Username Roblox (baru)":"New Roblox username",
  "No phone masa order":"Phone number used for the order",
  "Tulis review":"Write a review",
  "Username Roblox anda":"Your Roblox username",
  "cth: wyn-xxxx":"e.g. wyn-xxxx",
  "cth: 0112XXXXXXX":"e.g. 0112XXXXXXX"
 };
 function toEn(src){
  var t=src.trim();if(!t)return src;
  var r=EN[t];
  if(r===undefined){for(var i=0;i<RX.length;i++){if(RX[i][0].test(t)){r=t.replace(RX[i][0],RX[i][1]);break}}}
  if(r===undefined)return src;
  return src.replace(t,function(){return r});
 }
 function nodeTr(n){
  if(n.nodeType!==3||isAdmin())return;
  var p=n.parentNode;if(!p||/^(SCRIPT|STYLE|TEXTAREA)$/.test(p.nodeName))return;
  if(p.closest&&p.closest("#hdr .nm"))return;
  var rec=store.get(n);
  if(lang==="en"){
   if(rec&&n.nodeValue===rec.en)return;
   var src=n.nodeValue;
   var out=(p.classList&&p.classList.contains("lim")&&src.trim())?LIM_EN:toEn(src);
   if(out!==src){store.set(n,{ms:src,en:out});n.nodeValue=out}
  }else if(rec&&n.nodeValue===rec.en){n.nodeValue=rec.ms;store.delete(n)}
 }
 function attrTr(el){
  if(isAdmin())return;
  var v=el.getAttribute("placeholder");if(v===null)return;
  var rec=el._ph;
  if(lang==="en"){
   if(rec&&v===rec.en)return;
   var o=PH[v];if(o){el._ph={ms:v,en:o};el.setAttribute("placeholder",o)}
  }else if(rec&&v===rec.en){el.setAttribute("placeholder",rec.ms);el._ph=null}
 }
 function walk(n){
  if(n.nodeType===3){nodeTr(n);return}
  if(n.nodeType!==1)return;
  if(n.hasAttribute("placeholder"))attrTr(n);
  var w=document.createTreeWalker(n,NodeFilter.SHOW_TEXT,null),t;
  while((t=w.nextNode()))nodeTr(t);
  n.querySelectorAll("[placeholder]").forEach(attrTr);
 }
 var mo=new MutationObserver(function(list){
  list.forEach(function(m){
   if(m.type==="childList")m.addedNodes.forEach(function(x){walk(x)});
   else if(m.type==="characterData")nodeTr(m.target);
   else if(m.type==="attributes")attrTr(m.target);
  });
 });
 function mark(){document.querySelectorAll("#hm .lg span").forEach(function(x){x.classList.toggle("on",x.dataset.l===lang)})}
 function setLang(l){
  lang=l;try{localStorage.setItem("wyn_lang",l)}catch(e){}
  document.documentElement.lang=l==="en"?"en":"ms";
  var o=$("#ov"),x=$("#ovx");if(o&&x&&o.classList.contains("on"))x.click();
  walk(document.body);
  var a=$("#amt");if(a)a.dispatchEvent(new Event("input"));
  mark();
 }
 function mkLang(){
  var m=$("#hm");if(!m||m.querySelector(".lg"))return;
  var d=document.createElement("div");d.className="lg";
  d.innerHTML='<span data-l="ms">Malay</span><i>/</i><span data-l="en">English</span>';
  d.onclick=function(e){var t=e.target.closest("[data-l]");setLang(t?t.dataset.l:(lang==="ms"?"en":"ms"))};
  m.appendChild(d);mark();
 }

 /* ---------- Ubah laman ---------- */
 function fixUI4(){
  if(isAdmin()||!$("#amt"))return;
  /* buang teks intro, tukar ayat penutup */
  [].slice.call(app.querySelectorAll(":scope>p")).forEach(function(p){
   var t=p.textContent;
   if(p.dataset.n||/TOPUP ROBUX|merupakan website/i.test(t))p.remove();
   else if(/Terima kasih kerana menyokong/.test(t)){p.textContent=FOOT_MS;p.className="m ft"}
  });
  /* nama header */
  var nm=$("#hdr .nm");if(nm)nm.textContent="𝓦𝔂𝓷 𝓢𝓽𝓸𝓻𝓮";
  /* Customer information: buang tajuk */
  var ih=$("#un").closest(".c").querySelector("h2");if(ih)ih.remove();
  /* Amount Robux -> Robux Via Username */
  var ac=$("#amt").closest(".c");ac.classList.add("rb");
  var h2=[].slice.call(ac.querySelectorAll("h2")).filter(function(x){return /Amount Robux/.test(x.textContent)})[0];
  if(h2)h2.textContent="🎀 Robux Via Username";
  /* menu: buang emoji, tambah bahasa */
  var mp={ck:"Check Order",wa:"Whatsapp Admin",wn:"Noted & Warning",qq:"Quick Question"};
  document.querySelectorAll("#hm a[data-v]").forEach(function(a){
   var t=mp[a.getAttribute("data-v")];
   if(t&&!a.dataset.k){a.dataset.k=1;a.textContent=t}
  });
  mkLang();
 }
 var sh4=shop;shop=function(){sh4();fixUI4()};
 fixUI4();
 mo.observe(document.body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:["placeholder"]});
 document.documentElement.lang=lang==="en"?"en":"ms";
 if(lang==="en")walk(document.body);
})();

/* ===== PATCH 5: page bayaran - back bawah header, maklumat order kecil ===== */
(function(){
 var s=document.createElement("style");
 s.textContent=
  "html body #xsum{padding:8px 12px;margin:0 0 10px;border-radius:18px}"
  +"html body #xsum h2{font-size:.85rem;margin:0 0 4px}"
  +"html body #xsb{display:grid;grid-template-columns:1fr 1fr;gap:0 10px;font-size:.8rem;line-height:1.45}"
  +"html body #xsb>div{margin:0!important}"
  +"html body #xsb>div:first-child{grid-column:1/-1}"
  +"html body #app>button.bk{padding:6px 16px;font-size:.9rem;margin:0 0 10px}";
 document.head.appendChild(s);

 function fixUI5(){
  if(isAdmin()||!$("#amt"))return;
  var bk=[].slice.call(app.children).filter(function(e){return e.tagName==="BUTTON"&&!e.id})[0];
  if(bk)bk.classList.add("bk");
  var hero=app.querySelector(":scope>.hero"),img=hero&&hero.querySelector("img");
  function sp(){
   var p1=!img||!img.classList.contains("hide");
   if(hero)hero.style.display=p1?"":"none";
   app.style.setProperty("padding-top",p1?"0px":"calc(env(safe-area-inset-top,0px) + 78px)","important");
  }
  if(img)new MutationObserver(sp).observe(img,{attributes:true,attributeFilter:["class"]});
  sp();
 }
 var sh5=shop;shop=function(){sh5();fixUI5()};
 fixUI5();
})();

/* ===== PATCH 6: kad Store Open/Close tak tertutup, buang maklumat order di page bayaran ===== */
(function(){
 var s=document.createElement("style");
 s.textContent=
  "html body .hero{margin-bottom:12px!important}"
  +"html body .hero+*{position:relative;z-index:2}"
  +"html body #xsum{display:none!important}";
 document.head.appendChild(s);
})();

/* ===== PATCH 7: Leaderboard Top Buyer ===== */
(function(){
 var s=document.createElement("style");
 s.textContent="html body .lb{display:flex;align-items:center;gap:12px;padding:10px 0;border-top:1px dashed var(--ln)}"
  +"html body .lb:first-child{border-top:0}"
  +"html body .lb .rk{flex:0 0 34px;text-align:center;font-weight:800;font-size:1.15rem;color:var(--pk)}"
  +"html body .lb img{width:52px;height:52px;flex:0 0 52px;border-radius:50%;object-fit:cover;background:var(--pk2);margin:0}"
  +"html body .lb .nm2{flex:1;min-width:0;font-weight:700;overflow:hidden;text-overflow:ellipsis}"
  +"html body .lb .nm2 a{text-decoration:none;color:var(--ink)}"
  +"html body .lb .rb2{font-weight:800;color:var(--pk);white-space:nowrap}";
 document.head.appendChild(s);

 async function openLb(){
  var all=document.querySelectorAll("#ov"),ov=all[all.length-1];if(!ov)return;
  var b=ov.querySelector("#ovb");b.innerHTML="";
  var c=document.createElement("div");c.className="c";c.innerHTML='<div class="m">Loading...</div>';b.appendChild(c);
  ov.querySelector("#ovt").textContent="Leaderboard Top Buyer";
  ov.querySelector("#ovs").textContent="Top buyer WynStore 🎀";
  ov.classList.add("on");ov.scrollTop=0;document.body.style.overflow="hidden";
  try{
   var L=await api("leaderboard");
   c.innerHTML=L.length?L.map(function(x,i){
    var rk=i<3?["🥇","🥈","🥉"][i]:(i+1);
    var nm=x.id?'<a href="https://www.roblox.com/users/'+x.id+'/profile" target="_blank" rel="noopener">@'+esc(x.name)+'</a>':'@'+esc(x.name);
    return '<div class="lb"><div class="rk">'+rk+'</div><img src="'+esc(x.img)+'" alt="">'
     +'<div class="nm2">'+nm+'</div><div class="rb2">'+Number(x.total).toLocaleString("en-US")+' Robux</div></div>';
   }).join(""):'<div class="m">-</div>';
  }catch(e){c.innerHTML='<div class="e">⚠️</div>'}
 }

 function fixUI7(){
  if(isAdmin())return;
  var m=$("#hm");if(!m||m.querySelector('a[data-v="lb"]'))return;
  var a=document.createElement("a");a.href="#";a.setAttribute("data-v","lb");a.dataset.k=1;a.textContent="Leaderboard Top Buyer";
  var lg=m.querySelector(".lg");lg?m.insertBefore(a,lg):m.appendChild(a);
  m.addEventListener("click",function(e){if(e.target.closest('a[data-v="lb"]'))openLb()});
 }
 var sh7=shop;shop=function(){sh7();fixUI7()};
 fixUI7();
})();

/* ===== PATCH 8: Spin Wheel Lucky Draw, Chat Admin, panel admin ===== */
(function(){
 var s=document.createElement("style");
 s.textContent=
  "html body .wh{position:relative;width:min(300px,100%);margin:14px auto 8px}"
  +"html body .wp{position:absolute;top:-12px;left:50%;transform:translateX(-50%);font-size:2rem;line-height:1;color:var(--pk);z-index:2;text-shadow:0 2px 4px rgba(0,0,0,.25)}"
  +"html body .ww{transition:transform 4.6s cubic-bezier(.12,.6,.1,1)}"
  +"html body .ww canvas{display:block;width:100%;height:auto;max-width:none;border-radius:50%;margin:0;box-shadow:0 8px 22px rgba(232,98,143,.3)}"
  +"html body .wres{margin-top:12px;padding:12px;border-radius:18px;background:var(--pk2);text-align:center;font-weight:700}"
  +"html body #cbtn{position:fixed;right:0;top:58%;z-index:56;width:46px;height:46px;padding:0;font-size:1.35rem;border-radius:23px 0 0 23px}"
  +"html body #cbtn .cdot{display:none;position:absolute;top:5px;left:7px;width:11px;height:11px;border-radius:50%;background:#e22;border:2px solid #fff}"
  +"html body #cbtn.nw .cdot{display:block}"
  +"html body #cbox{display:none;position:fixed;right:10px;bottom:12px;z-index:70;width:min(340px,calc(100vw - 20px));height:420px;max-height:80vh;flex-direction:column;gap:8px;padding:12px;background:var(--card);border:1px solid var(--ln);border-radius:22px;box-shadow:0 12px 32px rgba(232,98,143,.3)}"
  +"html body #cbox .chd{display:flex;align-items:center;justify-content:space-between}"
  +"html body #cbox input{margin:0;padding:8px 12px;font-size:16px}"
  +"html body #cbox .cm{flex:1;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:6px;padding:4px 2px}"
  +"html body #cbox .cb{max-width:82%;padding:8px 12px;border-radius:16px;font-size:.92rem;line-height:1.35;word-break:break-word;white-space:pre-wrap}"
  +"html body #cbox .cb.me{align-self:flex-end;background:linear-gradient(135deg,#f58bb0,#e8628f);color:#fff;border-bottom-right-radius:4px}"
  +"html body #cbox .cb.ad{align-self:flex-start;background:#fff;border:1px solid var(--ln);border-bottom-left-radius:4px}"
  +"html body #cbox .cb .ct{font-size:.68rem;opacity:.7;margin-top:2px}"
  +"html body #cbox .cin{display:flex;gap:8px}"
  +"html body #cbox .cin input{flex:1;min-width:0}"
  +"html body .xb{max-width:80%;padding:6px 10px;border-radius:14px;margin:4px 0;font-size:.9rem;word-break:break-word;white-space:pre-wrap}"
  +"html body .xb.cu{background:#fff;border:1px solid var(--ln);margin-right:auto}"
  +"html body .xb.ad{background:var(--pk2);margin-left:auto}";
 document.head.appendChild(s);

 var tmx=function(t){return new Date(t).toLocaleString("ms-MY",{timeZone:"Asia/Kuala_Lumpur",dateStyle:"short",timeStyle:"short"})};

 /* ---------- SPIN WHEEL (customer) ---------- */
 function wheel(cv,P){
  var x=cv.getContext("2d"),W=cv.width,R=W/2,n=P.length,sg=2*Math.PI/n,cl=["#f58bb0","#fde0ea"];
  x.clearRect(0,0,W,W);
  for(var i=0;i<n;i++){
   var a0=-Math.PI/2+i*sg;
   x.beginPath();x.moveTo(R,R);x.arc(R,R,R-6,a0,a0+sg);x.closePath();
   x.fillStyle=(n%2&&i===n-1)?"#f9c6d4":cl[i%2];x.fill();
   x.strokeStyle="#fff";x.lineWidth=4;x.stroke();
   x.save();x.translate(R,R);x.rotate(a0+sg/2);x.textAlign="right";x.fillStyle="#5a3330";
   x.font="bold 26px system-ui,sans-serif";
   var t=String(P[i]);if(t.length>14)t=t.slice(0,13)+"…";
   x.fillText(t,R-34,9);x.restore();
  }
  x.beginPath();x.arc(R,R,26,0,2*Math.PI);x.fillStyle="#fff";x.fill();x.strokeStyle="#e8628f";x.lineWidth=6;x.stroke();
 }
 async function openSpin(){
  var all=document.querySelectorAll("#ov"),ov=all[all.length-1];if(!ov)return;
  var b=ov.querySelector("#ovb");b.innerHTML="";
  var c=document.createElement("div");c.className="c";c.innerHTML='<div class="m">Loading...</div>';b.appendChild(c);
  ov.querySelector("#ovt").textContent="Spin Wheel Lucky Draw";
  ov.querySelector("#ovs").textContent="Spin terhad setiap hari. Siapa cepat dia dapat 🎀";
  ov.classList.add("on");ov.scrollTop=0;document.body.style.overflow="hidden";
  var oid="";try{oid=localStorage.getItem("wyn_o")||""}catch(e){}
  var load=function(){return api("spin?order="+encodeURIComponent(oid))};
  var I;try{I=await load()}catch(e){c.innerHTML='<div class="e">⚠️</div>';return}
  var P=I.prizes,rot=0,busy=false;
  c.innerHTML='<div class="wh"><div class="wp">▼</div><div class="ww"><canvas width="600" height="600"></canvas></div></div>'
   +'<div class="m wl" style="text-align:center"></div>'
   +'<input class="wu" readonly placeholder="Order 100 Robux ke atas" autocapitalize="off" autocomplete="off" style="margin-top:8px">'
   +'<div class="e we"></div>'
   +'<button class="wb" style="width:100%;margin-top:4px;font-size:1.1rem">SPIN 1x 🎡</button>'
   +'<button class="wa g" style="width:100%;margin-top:8px;font-size:1.05rem;display:none"></button>'
   +'<div class="wr"></div>'
   +'<div class="m" style="margin-top:12px"><b>Hadiah :</b><br>'+P.map(esc).join(" • ")+'</div>';
  var q=function(k){return c.querySelector(k)},cv=q("canvas"),ww=q(".ww");
  wheel(cv,P);
  function lab(){
   var l=q(".wl");
   if(I.limit<=0)l.innerHTML="Spin Wheel sedang ditutup.";
   else if(I.left<=0)l.innerHTML="Spin hari ni dah habis. Cuba lagi esok 🎀";
   else if(!I.can)l.innerHTML="Setiap 100 Robux dapat 1 spin 🎀";
   else l.innerHTML="Spin anda : <b>"+I.mine+"</b>"+(I.unlimited?"":"<br>Baki spin hari ni : <b>"+I.left+"</b> / "+I.limit);
   if(I.can)q(".wu").value=I.username;
   q(".wb").disabled=q(".wa").disabled=busy||!I.can||I.left<=0||I.limit<=0;
   var na=I.can?Math.min(I.mine,I.left):0;
   q(".wa").style.display=na>1?"":"none";q(".wa").textContent="SPIN SEMUA ("+na+"x) 🎡";
  }
  lab();
  function hasil(u,L){
   var free=false,lain=false,kira={};
   L.forEach(function(p){kira[p]=(kira[p]||0)+1;if(/cuba lagi|zonk/i.test(p))return;if(/robux/i.test(p)&&!/diskaun/i.test(p))free=true;else lain=true});
   var senarai=Object.keys(kira).map(function(p){return '<span style="color:var(--pk)">'+esc(p)+'</span>'+(L.length>1?" x"+kira[p]:"")}).join("<br>");
   var nota=[];
   if(free)nota.push("Admin akan semak dan menghantar Free Robux kepada anda selama 24 jam .");
   if(lain)nota.push("Screenshot skrin ni dan chat admin untuk tuntut hadiah 🎀");
   if(!nota.length)nota.push("Sila cuba lagi dan selamat berjaya 🎉");
   q(".wr").innerHTML='<div class="wres">'+(free||lain?"Tahniah":"Maaf")+' , '+esc(u)+'<br>Anda mendapatkan : '+(L.length>1?"<br>":"")+senarai+'<div style="margin-top:6px;font-weight:400">'+nota.join("<br>")+'</div></div>';
  }
  async function spin(n){
   var e=q(".we"),u=q(".wu").value.trim().replace(/^@/,"");
   e.textContent="";q(".wr").innerHTML="";
   if(!u){e.textContent="Masukkan username Roblox anda.";return}
   busy=true;lab();
   var L=[],r;
   while(L.length<n){
    var x;
    try{x=await api("spin","POST",{order:oid})}
    catch(err){e.textContent=err.status?err.message:"Gagal. Cuba lagi.";break}
    r=x;L.push(r.prize);
    if(n>1)q(".wr").innerHTML='<div class="wres">Spinning... '+L.length+' / '+n+'</div>';
   }
   if(!r){busy=false;try{I=await load()}catch(y){}lab();return}
   if(JSON.stringify(r.prizes)!==JSON.stringify(P)){P=r.prizes;wheel(cv,P)}
   var sg=360/P.length,ctr=(r.index+.5)*sg+(Math.random()-.5)*sg*.6;
   rot+=360*6+((((-ctr-rot)%360)+360)%360);
   ww.style.transform="rotate("+rot+"deg)";
   setTimeout(function(){busy=false;I.left=r.left;I.mine=r.mine;I.can=r.mine>0;lab();hasil(u,L)},4800);
  }
  q(".wb").onclick=function(){spin(1)};
  q(".wa").onclick=function(){spin(Math.min(I.mine,I.left))};
 }
 function fixUI8(){
  if(isAdmin())return;
  var m=$("#hm");if(!m||m.querySelector('a[data-v="sp"]'))return;
  var a=document.createElement("a");a.href="#";a.setAttribute("data-v","sp");a.dataset.k=1;a.textContent="Spin Wheel Lucky Draw";
  var lb=m.querySelector('a[data-v="lb"]'),lg=m.querySelector(".lg");
  if(lb)lb.after(a);else if(lg)m.insertBefore(a,lg);else m.appendChild(a);
  m.addEventListener("click",function(e){if(e.target.closest('a[data-v="sp"]'))openSpin()});
 }
 var sh8=shop;shop=function(){sh8();fixUI8()};
 fixUI8();

 /* ---------- CHAT (customer) ---------- */
 var CK="wyn_cid",NK="wyn_cname",SK="wyn_cseen",ON="wyn_con",_c="",lastId=0,cOpen=false,btn=null,box=null,msgs=[],tick=0;
 function gv(k){try{return localStorage.getItem(k)||""}catch(e){return ""}}
 function sv(k,v){try{localStorage.setItem(k,v)}catch(e){}}
 function myCid(){
  if(_c)return _c;
  _c=gv(CK);
  if(!/^[a-f0-9]{32}$/.test(_c)){var a=new Uint8Array(16);crypto.getRandomValues(a);_c="";for(var i=0;i<16;i++)_c+=("0"+a[i].toString(16)).slice(-2);sv(CK,_c)}
  return _c;
 }
 function tm(t){return new Date(t).toLocaleTimeString("ms-MY",{timeZone:"Asia/Kuala_Lumpur",hour:"2-digit",minute:"2-digit"})}
 function dot(on){if(btn)btn.classList.toggle("nw",!!on)}
 function qb(k){return box.querySelector(k)}
 function render(){
  var el=qb(".cm"),nb=el.scrollTop+el.clientHeight>=el.scrollHeight-40;
  el.innerHTML=msgs.length?msgs.map(function(x){return '<div class="cb '+(x.who==="c"?"me":"ad")+'">'+esc(x.text)+'<div class="ct">'+tm(x.ts)+'</div></div>'}).join(""):'<div class="m" style="text-align:center;margin-top:20px">Hi 👋 Tinggalkan mesej dan admin akan balas secepat mungkin 🎀</div>';
  if(nb||!el.dataset.d){el.scrollTop=el.scrollHeight;el.dataset.d=1}
 }
 async function poll(){
  try{
   var L=await api("chat?cid="+myCid()+"&after="+lastId);
   if(L.length){
    L.forEach(function(x){msgs.push(x);if(x.id>lastId)lastId=x.id});
    if(cOpen){render();sv(SK,String(lastId))}
    else if(L.some(function(x){return x.who==="a"&&x.id>(+gv(SK)||0)}))dot(true);
   }
  }catch(e){}
 }
 async function send(){
  var i=qb(".ctx"),t=i.value.trim();if(!t)return;
  var e=qb(".ce");e.textContent="";qb(".cs").disabled=true;
  try{
   var nm=qb(".cn").value.trim();
   await api("chat","POST",{cid:myCid(),text:t,name:nm});
   i.value="";sv(NK,nm);sv(ON,"1");await poll();render();sv(SK,String(lastId));
  }catch(x){e.textContent=x.status?x.message:"Gagal hantar. Cuba lagi."}
  qb(".cs").disabled=false;
 }
 function vv(){
  if(!window.visualViewport||!box)return;
  var v=window.visualViewport;
  box.style.bottom=(Math.max(0,innerHeight-v.height-v.offsetTop)+12)+"px";
  box.style.maxHeight=Math.max(220,v.height-90)+"px";
 }
 function openC(o){
  cOpen=o;box.style.display=o?"flex":"none";
  if(o){
   dot(false);
   var n=gv(NK);if(n&&!qb(".cn").value)qb(".cn").value=n;
   vv();
   poll().then(function(){render();sv(SK,String(lastId))});
  }
 }
 function mkChat(){
  if(btn)return;
  btn=document.createElement("button");btn.id="cbtn";btn.setAttribute("aria-label","Chat admin");btn.innerHTML='💬<span class="cdot"></span>';
  box=document.createElement("div");box.id="cbox";
  box.innerHTML='<div class="chd"><b>Chat Admin 🎀</b><button class="g cx" style="padding:4px 12px">✕</button></div>'
   +'<input class="cn" placeholder="Nama / username Roblox (pilihan)" maxlength="40" autocomplete="off">'
   +'<div class="cm"></div><div class="e ce"></div>'
   +'<div class="cin"><input class="ctx" placeholder="Tulis mesej..." maxlength="500" autocomplete="off"><button class="cs">Hantar</button></div>';
  document.body.appendChild(btn);document.body.appendChild(box);
  btn.onclick=function(){openC(!cOpen)};
  qb(".cx").onclick=function(){openC(false)};
  qb(".cs").onclick=send;
  qb(".ctx").onkeydown=function(e){if(e.key==="Enter"){e.preventDefault();send()}};
  if(window.visualViewport){window.visualViewport.addEventListener("resize",vv);window.visualViewport.addEventListener("scroll",vv)}
  setInterval(function(){
   if(isAdmin())return;
   tick++;
   if(cOpen||(gv(ON)==="1"&&tick%4===0))poll();
  },5000);
  if(gv(ON)==="1")poll();
 }
 function boot(){
  var a=isAdmin();
  if(!btn&&!a)mkChat();
  if(btn){btn.style.display=a?"none":"";if(a){cOpen=false;box.style.display="none"}}
 }
 addEventListener("hashchange",boot);
 boot();

 /* ---------- PANEL ADMIN: Spin Wheel + Chat Customer ---------- */
 var SPH='<div class="c" id="xspin"><h2>🎀 Spin Wheel</h2><div class="m">Limit spin sehari (semua orang kongsi, siapa cepat dia dapat). 0 = tutup spin.</div><input id="xsl" type="number" min="0" max="1000"><button class="g" id="xsu" style="width:100%">Unlimited : OFF</button><div class="m" style="margin-top:6px">Hadiah: satu baris satu hadiah, format <b>Nama | peluang</b> (peluang besar = senang keluar). Min 2, max 12.</div><textarea id="xsp" rows="7" style="font-size:16px"></textarea><button id="xss" style="width:100%;margin-top:4px">Simpan</button><div class="m" id="xsm" style="margin-top:6px"></div><div style="margin-top:12px"><b>Spin hari ni</b> <span class="m" id="xsc"></span></div><div id="xsr"></div><button class="g" id="xsx" style="margin-top:8px;padding:6px 14px">Reset spin hari ni</button></div>';
 var CHH='<div class="c" id="xchat"><h2>💬 Chat Customer</h2><div id="xcl" style="max-height:240px;overflow-y:auto"></div><div id="xth" style="display:none;margin-top:10px;padding-top:10px;border-top:1px dashed var(--ln)"><div class="m" id="xtn"></div><div id="xtm" style="max-height:280px;overflow-y:auto;padding:4px 0"></div><div class="r" style="margin-top:6px"><input id="xti" placeholder="Balas..." style="font-size:16px"><button id="xts">Hantar</button></div><div class="r" style="margin-top:6px"><button class="g" id="xtc">Tutup</button><button class="g" id="xtd">Padam chat</button></div></div></div>';
 var openCid="",nmap={},chT=0;

 async function loadSpin(){
  var R;try{R=await api("admin/spin")}catch(e){return}
  var l=$("#xsl");if(!l)return;
  if(!l.dataset.f){l.value=R.limit;$("#xsp").value=R.prizes.map(function(p){return p.n+" | "+p.w}).join("\n");l.dataset.f="1"}
  $("#xsc").textContent=R.used+" / "+(R.unlimited?"Unlimited":R.limit);
  var ub=$("#xsu");ub.dataset.on=R.unlimited?"1":"";ub.textContent="Unlimited : "+(R.unlimited?"ON ✓":"OFF");ub.className=R.unlimited?"":"g";l.disabled=!!R.unlimited;
  $("#xsr").innerHTML=R.spins.length?R.spins.map(function(x){return '<div class="row" data-sid="'+x.id+'" data-dn="'+(x.done?1:0)+'"><b>'+esc(x.username)+'</b> • '+esc(x.prize)+' <span class="m">'+tmx(x.ts)+'</span></div>'}).join(""):'<div class="m">Belum ada spin hari ni.</div>';
 }
 async function pollChats(){
  var cl=$("#xcl");if(!cl)return;
  try{
   var L=await api("admin/chats");
   L.forEach(function(x){nmap[x.cid]=x.name||"Customer"});
   cl.innerHTML=L.length?L.map(function(x){return '<div class="row" data-cid="'+x.cid+'" style="cursor:pointer"><b>'+esc(x.name||"Customer")+'</b> '+(x.who==="c"?'<span class="b" style="background:#ffd6d6">🔴 tunggu balas</span>':"")+'<div class="m">'+esc(String(x.text).slice(0,60))+' • '+tmx(x.ts)+'</div></div>'}).join(""):'<div class="m">Tiada chat.</div>';
   cl.querySelectorAll("[data-cid]").forEach(function(r){r.onclick=function(){openCid=r.dataset.cid;$("#xth").style.display="block";$("#xtn").textContent="Chat dengan : "+(nmap[openCid]||"Customer");$("#xtm").dataset.d="";loadTh()}});
  }catch(e){}
  if(openCid)loadTh();
 }
 async function loadTh(){
  var cid=openCid;if(!cid||!$("#xtm"))return;
  try{
   var L=await api("admin/chat/"+cid);if(cid!==openCid)return;
   var el=$("#xtm"),nb=el.scrollTop+el.clientHeight>=el.scrollHeight-40;
   el.innerHTML=L.map(function(x){return '<div class="xb '+(x.who==="c"?"cu":"ad")+'">'+esc(x.text)+'<div class="m" style="font-size:.7rem">'+tmx(x.ts)+'</div></div>'}).join("")||'<div class="m">Tiada mesej.</div>';
   if(nb||!el.dataset.d){el.scrollTop=el.scrollHeight;el.dataset.d="1"}
  }catch(e){}
 }
 function bindAdmin(){
  $("#xss").onclick=async function(){
   var m=$("#xsm");m.className="m";m.textContent="Menyimpan...";
   try{await api("admin/spin","POST",{limit:+$("#xsl").value,prizes:$("#xsp").value});m.textContent="✓ Disimpan";$("#xsl").dataset.f="";loadSpin()}
   catch(e){m.className="e";m.textContent=e.message}
  };
  $("#xsu").onclick=async function(){
   var b=$("#xsu");b.disabled=true;
   try{await api("admin/spin/unlimited","POST",{on:!b.dataset.on});await loadSpin()}catch(e){alert(e.message)}
   b.disabled=false;
  };
  $("#xsx").onclick=async function(){
   if(!confirm("Reset spin hari ni? Semua orang boleh spin balik."))return;
   try{await api("admin/spin/reset","POST");loadSpin()}catch(e){alert(e.message)}
  };
  $("#xts").onclick=async function(){
   var i=$("#xti"),t=i.value.trim();if(!t||!openCid)return;
   $("#xts").disabled=true;
   try{await api("admin/chat/"+openCid,"POST",{text:t});i.value="";await loadTh();pollChats()}catch(e){alert(e.message)}
   $("#xts").disabled=false;
  };
  $("#xti").onkeydown=function(e){if(e.key==="Enter"){e.preventDefault();$("#xts").click()}};
  $("#xtc").onclick=function(){openCid="";$("#xth").style.display="none"};
  $("#xtd").onclick=async function(){
   if(!openCid||!confirm("Padam semua chat dengan customer ni?"))return;
   try{await api("admin/chat/"+openCid,"DELETE");openCid="";$("#xth").style.display="none";pollChats()}catch(e){alert(e.message)}
  };
 }
 var draw0=draw;
 draw=function(){
  draw0();
  if(!isAdmin()||!$("#ords"))return;
  var d=document.createElement("div");d.innerHTML=SPH+CHH;
  while(d.firstChild)app.appendChild(d.firstChild);
  openCid=openCid||"";
  bindAdmin();loadSpin();pollChats();
  clearInterval(chT);
  chT=setInterval(function(){if(!isAdmin()||!$("#xcl")){clearInterval(chT);return}pollChats()},8000);
  timers.push(chT);
 };
})();
/* ===== PATCH 9: username spin, popup Robux, Sijil Kedai ===== */
(function(){
 /* admin: kotak username + butang Salin. */
 function fix(){
  document.querySelectorAll("#xsr .row:not([data-c])").forEach(function(r){
   var b=r.querySelector("b");if(!b)return;r.dataset.c=1;
   var d=document.createElement("div");d.className="r";
   var i=document.createElement("input");i.value=b.textContent;i.readOnly=true;i.style.fontSize="16px";
   var t=document.createElement("button");t.textContent="Salin";
   t.onclick=function(){i.select();
    navigator.clipboard.writeText(i.value).then(function(){t.textContent="✓ Disalin"},function(){t.textContent="Tekan lama nak copy"})};
   var dn=document.createElement("button"),dd=r.dataset.dn==="1";
   dn.textContent=dd?"✓ DONE":"DONE";dn.className=dd?"g":"";dn.disabled=dd;
   dn.onclick=async function(){
    if(!confirm("Tandakan spin ni dah siap dihantar?"))return;
    dn.disabled=true;
    try{await api("admin/spin/"+r.dataset.sid+"/done","POST");dn.textContent="✓ DONE";dn.className="g"}
    catch(e){alert(e.message);dn.disabled=false}
   };
   d.appendChild(i);d.appendChild(t);d.appendChild(dn);r.appendChild(d);
  });
 }
 new MutationObserver(fix).observe(document.body,{childList:true,subtree:true});

 /* menu: Sijil Kedai */
 function menu(){
  if(isAdmin())return;
  var m=$("#hm");if(!m||m.querySelector('a[data-v="sj"]'))return;
  var a=document.createElement("a");a.href="#";a.setAttribute("data-v","sj");a.textContent="Sijil Kedai";
  m.insertBefore(a,m.querySelector(".lg"));
  a.addEventListener("click",function(){
   var all=document.querySelectorAll("#ov"),ov=all[all.length-1];if(!ov)return;
   var c=document.createElement("div");c.className="c";
   c.innerHTML='<img src="/sijil.jpg" alt="Sijil Wyn Store" style="display:block;width:100%"><div class="m" style="text-align:center">Tekan gambar untuk besarkan</div>';
   c.querySelector("img").onclick=function(){zoom("/sijil.jpg")};
   var b=ov.querySelector("#ovb");b.innerHTML="";b.appendChild(c);
   ov.querySelector("#ovt").textContent="Sijil Kedai";
   ov.querySelector("#ovs").textContent="";
   ov.classList.add("on");ov.scrollTop=0;document.body.style.overflow="hidden";
  });
 }
 var sh9=shop;shop=function(){sh9();menu()};
 menu();
})();
/* ===== PATCH 10: admin - buang Bukti jualan, susun Chat > Spin > Review (scroll) ===== */
(function(){
 var draw9=draw;
 draw=function(){
  var old=$("#xrv"),pos=old?old.scrollTop:0;
  draw9();
  var xa=$("#xa"),chat=$("#xchat"),spin=$("#xspin");
  if(!xa||!chat||!spin)return;
  var bukti=xa.closest(".c");
  var rv=[].slice.call(app.children).filter(function(e){var h=e.querySelector(":scope>h2");return h&&h.textContent.trim()==="🎀 Review"})[0];
  app.insertBefore(chat,bukti);
  app.insertBefore(spin,bukti);
  bukti.remove();
  if(!rv)return;
  spin.after(rv);
  var box=document.createElement("div");box.id="xrv";
  box.style.cssText="max-height:360px;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain";
  [].slice.call(rv.children).forEach(function(e){if(e.tagName!=="H2")box.appendChild(e)});
  rv.appendChild(box);box.scrollTop=pos;
 };
})();
/* ===== PATCH 11: lepas place order, Spin Wheel keluar automatik ===== */
(function(){
 var api11=api;
 api=function(p,m,d){
  var r=api11.apply(this,arguments);
  if(p==="order"&&m==="POST")r.then(function(x){
   setTimeout(async function(){
    try{
     var i=await api("spin?order="+encodeURIComponent(x.id));
     var a=$('#hm a[data-v="sp"]');
     if(a&&i.can&&i.left>0&&i.limit>0)a.click();
    }catch(e){}
   },1200);
  },function(){});
  return r;
 };
})();
/* ===== PATCH 12: popup Reward Spin dah siap ===== */
(function(){
 var SK="wyn_sd",showing=false;
 function seen(){try{return JSON.parse(localStorage.getItem(SK)||"[]")}catch(e){return []}}
 function mark(a){try{localStorage.setItem(SK,JSON.stringify(a.slice(-50)))}catch(e){}}
 async function chk(){
  if(isAdmin()||showing)return;
  var ids=OL().slice(),lo="";
  try{lo=localStorage.getItem("wyn_o")||""}catch(e){}
  if(lo&&ids.indexOf(lo)<0)ids.push(lo);
  if(!ids.length)return;
  var L;try{L=await api("spin/done?orders="+encodeURIComponent(ids.join(",")))}catch(e){return}
  var s=seen(),n=L.filter(function(x){return s.indexOf(x.id)<0});
  if(!n.length)return;
  showing=true;
  var o=document.createElement("div");
  o.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:99;display:flex;align-items:center;justify-content:center;padding:20px";
  o.innerHTML='<div class="c cute"><h2>Reward Spin 🎡</h2><div>Reward Spin anda sudah siap dihantar. Terima kasih 🎀</div><div class="hr">♥</div><div>Hadiah : <b style="color:#d9366f">'+esc(n[0].prize)+'</b></div><button>Okay</button></div>';
  o.querySelector("button").onclick=function(){mark(s.concat(n.map(function(x){return x.id})));o.remove();showing=false};
  document.body.appendChild(o);
 }
 setTimeout(chk,1500);setInterval(chk,20000);
})();
/* ===== PATCH 13: susun menu, buang Whatsapp Admin ===== */
(function(){
 var ORD=["lb","sp","ck","wn","qq","sj"];
 function fix(){
  if(isAdmin())return;
  var m=$("#hm");if(!m)return;
  var wa=m.querySelector('a[data-v="wa"]');if(wa)wa.remove();
  var items=ORD.map(function(v){return m.querySelector('a[data-v="'+v+'"]')}).filter(Boolean);
  var cur=[].slice.call(m.querySelectorAll("a[data-v]"));
  if(cur.length===items.length&&cur.every(function(a,i){return a===items[i]}))return;
  var lg=m.querySelector(".lg");
  items.forEach(function(a){lg?m.insertBefore(a,lg):m.appendChild(a)});
 }
 var sh13=shop;shop=function(){sh13();fix()};
 fix();
 setInterval(fix,500);
})();
/* ===== PATCH 14: tema comel (reben, rama-rama, popup cantik) ===== */
(function(){
 var f=document.createElement("link");f.rel="stylesheet";
 f.href="https://fonts.googleapis.com/css2?family=Dancing+Script:wght@700&family=Baloo+2:wght@800&display=swap";
 document.head.appendChild(f);
 var uri=function(w,h,b){return 'url("data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'">'+b+'</svg>')+'")'};
 /* lukisan sendiri: rama-rama, sparkle, reben */
 var fly='<g fill="#f7b5cb" fill-opacity=".45" stroke="#fff" stroke-width="2"><path d="M30 30C18 6 2 8 6 22s14 14 24 8zM30 30C42 6 58 8 54 22s-14 14-24 8zM30 31C16 32 14 50 22 50s9-10 8-19zM30 31c14 1 16 19 8 19s-9-10-8-19z"/></g>';
 var star=function(x,y,r){return '<path fill="#fff" d="M'+x+' '+(y-r)+'q'+r*.18+' '+r*.82+' '+r+' '+r+'q-'+r*.82+' '+r*.18+' -'+r+' '+r+'q-'+r*.18+' -'+r*.82+' -'+r+' -'+r+'q'+r*.82+' -'+r*.18+' '+r+' -'+r+'z"/>'};
 var bg=uri(390,520,'<g transform="translate(0,60) rotate(-18 30 30)">'+fly+'</g><g transform="translate(334,250) rotate(20 30 30)">'+fly+'</g><g transform="translate(6,390) scale(.7)">'+fly+'</g>'+star(30,30,12)+star(362,150,10)+star(20,290,9)+star(370,440,13));
 var bow=uri(120,80,'<g fill="#f8a9c4" stroke="#d9648c" stroke-width="3" stroke-linejoin="round"><path d="M52 34L38 74l12-6 6 10 8-42zM68 34l14 40-12-6-6 10-8-42z"/><path d="M58 32C40 4 6 4 8 28s32 22 50 10zM62 32C80 4 114 4 112 28S80 50 62 38z"/><rect x="50" y="24" width="20" height="22" rx="8"/></g>');

 var s=document.createElement("style");
 s.textContent=
  "html body{background:"+bg+" repeat,linear-gradient(180deg,#fbd9e5,#fdeaf1 50%,#fbd9e5)}"
  +"html body .c{border:2px solid #f5bfd1;border-radius:26px;background:#fff0f5;box-shadow:inset 0 0 0 3px #fff8fa,0 8px 20px rgba(232,98,143,.16);color:#7a2a45}"
  +"html body .c h2{color:#8a2a4a}"
  +"html body #hdr .bar{border:3px solid #fff;background:#ffe9f1;box-shadow:0 0 0 2px #f5bfd1,0 8px 18px rgba(232,98,143,.28)}"
  +"html body #hdr .nm{font:700 1.9rem/1.1 'Dancing Script',cursive;color:#e8628f;letter-spacing:0;text-shadow:0 2px 0 #fff,0 3px 8px rgba(232,98,143,.3)}"
  +"html body #hdr .bg{border:2px solid #fff;box-shadow:0 3px 10px rgba(232,98,143,.3);color:#7a2a45}"
  +"html body #go,html body #app .wb,html body #nx{border-radius:99px;border:3px solid #fff;box-shadow:0 0 0 2px #f08fb0,0 6px 14px rgba(232,98,143,.3)}"
  +"html body #nw{border-radius:99px;border:3px solid #fff;background:#fbbfd2;color:#7a2a45;box-shadow:0 0 0 2px #f5a9c2}"
  /* popup */
  +"html body .c.cute{position:relative;width:100%;max-width:360px;margin:30px 0 0;padding:44px 18px 18px;border:4px solid #fff;border-radius:34px;box-shadow:0 0 0 3px #f5a9c2,0 16px 40px rgba(160,40,80,.35);text-align:center;font-size:1.05rem}"
  +"html body .c.cute::before{content:'';position:absolute;top:-38px;left:50%;width:120px;height:80px;margin-left:-60px;background:"+bow+" center/contain no-repeat}"
  +"html body .c.cute::after,html body .c.cute h2::after{content:'✦';position:absolute;top:12px;left:22px;font-size:1.4rem;color:#f08fb0;text-shadow:none;pointer-events:none}"
  +"html body .c.cute h2::after{left:auto;right:22px}"
  +"html body #app .ft{margin:12px 0;padding:14px;border:2px solid #f5bfd1;border-radius:26px;background:#fff0f5;box-shadow:inset 0 0 0 3px #fff8fa,0 8px 20px rgba(232,98,143,.16);color:#7a2a45;opacity:1}"
  +"html body .c.cute h2{font:800 2rem/1.15 'Baloo 2',system-ui,sans-serif;color:#f57fa8!important;margin:0 0 8px;text-shadow:-2px 0 #fff,2px 0 #fff,0 -2px #fff,0 2px #fff,0 4px 0 #d9487a}"
  +"html body .c.cute .hr{display:flex;align-items:center;gap:10px;margin:10px 0;color:#f57fa8}"
  +"html body .c.cute .hr::before,html body .c.cute .hr::after{content:'';flex:1;height:2px;background:#f5bfd1}"
  +"html body .c.cute button{width:100%;margin-top:14px;padding:13px;font-size:1.25rem;border-radius:99px;border:3px solid #fff;box-shadow:0 0 0 2px #e8628f,0 6px 14px rgba(232,98,143,.35)}"
  +"html body .c.cute button::before{content:'✦';margin-right:22px}html body .c.cute button::after{content:'✦';margin-left:22px}";
 document.head.appendChild(s);

 function nama(){var n=$("#hdr .nm");if(n&&!isAdmin())n.textContent="Wyn Store 🎀"}
 var sh14=shop;shop=function(){sh14();nama()};
 nama();
})();
/* ===== PATCH 15: tema comel untuk semua bahagian ===== */
(function(){
 var s=document.createElement("style");
 var kad="border:2px solid #f5bfd1;background:#fff0f5;box-shadow:inset 0 0 0 3px #fff8fa,0 8px 20px rgba(232,98,143,.16)";
 s.textContent=
  "html body h1,html body #ov h1{font:800 2rem/1.2 'Baloo 2',system-ui,sans-serif;font-style:normal;color:#f57fa8;text-shadow:-2px 0 #fff,2px 0 #fff,0 -2px #fff,0 2px #fff,0 4px 0 #d9487a}"
  +"html body #ov h1::after{content:' 🎀';text-shadow:none}"
  +"html body #ov.on{background:linear-gradient(180deg,#fbd9e5,#fdeaf1 50%,#fbd9e5)}"
  +"html body #hdr .mn{"+kad+";border-radius:26px}"
  +"html body #hdr .mn a::before{content:'🎀 '}"
  +"html body #app .pk button{border:3px solid #fff;box-shadow:0 0 0 2px #f5bfd1;background:#fff0f5;border-radius:22px;color:#7a2a45}"
  +"html body #app .pk button.on{background:#fbbfd2;box-shadow:0 0 0 3px #e8628f,0 6px 14px rgba(232,98,143,.3)}"
  +"html body .cst{border:2px dashed #f08fb0;background:#ffe6ef}"
  +"html body input:not([type=checkbox]):not([type=radio]):not([type=file]),html body textarea{border:2px solid #f5bfd1;border-radius:20px}"
  +"html body #app button:not([data-n]),html body #ov button{border-radius:99px}"
  +"html body #bar{border-top:3px solid #fff;box-shadow:0 0 0 2px #f5bfd1,0 -8px 24px rgba(232,98,143,.2);background:#ffe9f1}"
  +"html body #cbtn{border-radius:99px 0 0 99px;border:3px solid #fff;box-shadow:0 0 0 2px #f08fb0}"
  +"html body #cbox{"+kad+";border-radius:30px}"
  +"html body .wres{border:3px solid #fff;box-shadow:0 0 0 2px #f5a9c2;border-radius:26px;background:#ffe3ed}"
  +"html body .lb{border-top-color:#f5bfd1}";
 document.head.appendChild(s);
})();
/* ===== PATCH 16: admin - butang ikon di atas, tekan baru keluar ===== */
(function(){
 var s=document.createElement("style");
 s.textContent="html body #xik{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:12px 0}"
  +"html body #app #xik button{position:relative;padding:10px 4px;border-radius:22px;border:3px solid #fff;background:#fff0f5;color:#7a2a45;box-shadow:0 0 0 2px #f5bfd1;font-size:.75rem;line-height:1.3}"
  +"html body #app #xik button.on{background:#fbbfd2;box-shadow:0 0 0 3px #e8628f}"
  +"html body #xik i{display:block;font-style:normal;font-size:1.6rem}"
  +"html body #xik em{display:none;position:absolute;top:-8px;right:-6px;min-width:24px;height:24px;padding:0 6px;border-radius:99px;background:#e5294f;border:2px solid #fff;color:#fff;font-style:normal;font-size:.8rem;line-height:20px}"
  +"html body .xhide{display:none!important}"
  +"html body #nt{height:140px!important}"
  +"html body #app #xik button[data-k=ok]{grid-column:auto}"
  +"html body .kg{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:6px}"
  +"html body #app .kg button{padding:12px 0;font-size:1.2rem}"
  +"html body #kd{text-align:right;font-size:1.6rem;font-weight:800;min-height:52px}"
  +"html body #xsiap [data-s]{flex:1;padding:12px 8px}html body #xsiap [data-od]{padding:12px 14px}"
  +"html body #xsiap{max-height:420px;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain}";
 document.head.appendChild(s);
 var buka="";
 var L=[["qr","💳","QR Payment","#xqr"],["ok","✅","Order siap","#xsiap"],["wk","⏰","Waktu operasi","#o1"],["nt","📝","Catatan","#nt"],["pm","🎟️","Kod promo","#pn"],["sp","🎡","Spin Wheel","#xsl"],["ch","💬","Chat customer","#xcl"],["rv","⭐","Review","#xrv"],["kl","🧮","Kalkulator","#xcalc"]];
 function mkQr(){
  var c=document.createElement("div");c.className="c";
  c.innerHTML='<h2>💳 QR Payment</h2><div id="xqr"><div class="m">Tekan gambar QR untuk paparkan atau sorok di website.</div><div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:8px;text-align:center">'
   +(D.qr||[]).map(function(q,i){return '<div><img data-qt="'+(i+1)+'" src="'+q.src+'" alt="QR '+(i+1)+'" style="cursor:pointer;width:100%;border:4px solid '+(q.on?"#e8628f":"transparent")+';opacity:'+(q.on?1:.35)+'"><div class="m">'+["Touch \'n Go","DuitNow","Bank","Boost Bank","ShopeePay"][i]+'</div><b>'+(q.on?"✓ Dipaparkan":"Disorok")+'</b><button class="g" data-qu="'+(i+1)+'" style="width:100%;margin-top:6px;padding:6px">Tukar gambar</button><button class="'+(q.mt?"":"g")+'" data-qm="'+(i+1)+'" style="width:100%;margin-top:6px;padding:6px">Maintenance : '+(q.mt?"ON":"OFF")+'</button><input type="file" accept="image/*" data-qf="'+(i+1)+'" style="display:none"></div>'}).join("")
   +'</div></div>';
  app.appendChild(c);
  var lw=document.createElement("div");lw.style.marginTop="14px";
  lw.innerHTML='<b>🔗 LINK DUITNOW TNG</b><div class="m">Paste link bayaran. Kosongkan untuk sorok pilihan ni.</div><input id="xlk" type="url" placeholder="https://..."><button style="width:100%">Simpan link</button>';
  c.querySelector("#xqr").appendChild(lw);
  lw.querySelector("input").value=D.link||"";
  lw.querySelector("button").onclick=function(){act("admin/link","POST",{link:lw.querySelector("input").value})};
  c.querySelectorAll("[data-qt]").forEach(function(e){e.onclick=function(){var n=+e.dataset.qt;act("admin/qr","POST",{n:n,on:!D.qr[n-1].on})}});
  c.querySelectorAll("[data-qm]").forEach(function(b){b.onclick=function(){var n=+b.dataset.qm;act("admin/qr","POST",{n:n,mt:!D.qr[n-1].mt})}});
  c.querySelectorAll("[data-qu]").forEach(function(b){b.onclick=function(){c.querySelector('[data-qf="'+b.dataset.qu+'"]').click()}});
  c.querySelectorAll("[data-qf]").forEach(function(f){f.onchange=async function(){
   if(!f.files[0]||!confirm("Tukar QR ni? Pastikan ini QR anda sendiri."))return;
   try{await act("admin/qr","POST",{n:+f.dataset.qf,photo:await shrink(f.files[0],900,.9)})}catch(e){alert("Gagal upload gambar.")}
  }});
 }
 var ks="";
 /* kira tanpa eval: darab/bahagi dulu, baru tambah/tolak */
 function kira(t){
  var a=t.match(/\d*\.?\d+|[-+×÷]/g);if(!a||a.join("")!==t||!/\d$/.test(t))return null;
  var sign=1;if(a[0]==="-"){a.shift();sign=-1}
  var tot=0,cur=sign*parseFloat(a[0]),op="+";
  for(var i=1;i<a.length;i+=2){var o=a[i],n=parseFloat(a[i+1]);if(isNaN(n))return null;
   if(o==="×")cur*=n;else if(o==="÷")cur/=n;else{tot+=cur;cur=o==="+"?n:-n}}
  tot+=cur;return isFinite(tot)?String(Math.round(tot*10000)/10000):null;
 }
 function mkCalc(){
  var c=document.createElement("div");c.className="c";
  c.innerHTML='<h2>🧮 Kalkulator</h2><div id="xcalc"><input id="kd" readonly aria-label="Kiraan"><div class="kg">'
   +["C","⌫","÷","×","7","8","9","-","4","5","6","+","1","2","3","=","0","00","."].map(function(k){return '<button class="'+(/^[\d.]+$/.test(k)?"g":"")+'" data-kk="'+k+'">'+k+'</button>'}).join("")
   +'</div></div>';
  app.appendChild(c);
  var d=c.querySelector("#kd");d.value=ks;
  c.querySelector(".kg").onclick=function(e){
   var b=e.target.closest("[data-kk]");if(!b)return;var k=b.dataset.kk;
   if(k==="C")ks="";else if(k==="⌫")ks=ks.slice(0,-1);
   else if(k==="="){var r=kira(ks);if(r!==null)ks=r}
   else if(/[+×÷-]/.test(k)){if(ks)ks=ks.replace(/[-+×÷]$/,"")+k}
   else ks+=k;
   d.value=ks;
  };
 }
 /* order Siap dipindahkan dari senarai bawah ke dalam butang "Order siap" */
 var ords16=ords;
 ords=function(){
  ords16();
  var box=$("#ords"),done=$("#xsiap");if(!box||!done)return;
  var pos=done.scrollTop;done.innerHTML="";
  [].slice.call(box.querySelectorAll(":scope>.row")).forEach(function(r,i){if(D.orders[i]&&D.orders[i].status==="Siap")done.appendChild(r)});
  var n=done.children.length;
  if(!n)done.innerHTML='<div class="m">Belum ada order siap.</div>';
  if(!box.children.length)box.innerHTML='<div class="m">Tiada order yang perlu diproses 🎀</div>';
  done.scrollTop=pos;
  var t=$("#xjum");if(t)t.textContent=" ("+n+")";
 };
 var draw16=draw;
 draw=function(){
  draw16();
  if(!isAdmin()||!$("#ords"))return;
  var kc=document.createElement("div");kc.className="c";
  kc.innerHTML='<h2>✅ Order siap</h2><div id="xsiap"></div>';app.appendChild(kc);
  mkCalc();
  mkQr();
  var bar=document.createElement("div");bar.id="xik";
  var kad={};
  L.forEach(function(x){var e=$(x[3]);if(!e)return;kad[x[0]]=e.closest(".c")});
  var grid=kad.wk&&kad.wk.parentNode;
  var atas=$("#lo").parentNode;
  atas.after(bar);
  var last=bar;
  L.forEach(function(x){
   var c=kad[x[0]];if(!c)return;
   var b=document.createElement("button");b.dataset.k=x[0];
   b.innerHTML="<i>"+x[1]+"</i>"+x[2]+(x[0]==="ok"?'<span id="xjum"></span>':"")+"<em></em>";
   bar.appendChild(b);
   c.style.margin="12px 0";last.after(c);last=c;
   b.onclick=function(){buka=buka===x[0]?"":x[0];papar()};
  });
  if(grid&&grid!==app&&!grid.children.length)grid.remove();
  function papar(){
   L.forEach(function(x){if(kad[x[0]])kad[x[0]].classList.toggle("xhide",buka!==x[0])});
   bar.querySelectorAll("button").forEach(function(b){b.classList.toggle("on",b.dataset.k===buka)});
  }
  papar();
  ords();
  /* nombor merah: berapa customer tunggu balas */
  var cl=$("#xcl"),em=bar.querySelector('[data-k="ch"] em');
  if(cl&&em)new MutationObserver(function(){var n=cl.querySelectorAll(".b").length;em.textContent=n;em.style.display=n?"block":"none"}).observe(cl,{childList:true});
 };
 /* kalau page admin dah dilukis sebelum patch ni siap, lukis semula */
 if(isAdmin()&&$("#ords"))draw();
})();
/* ===== PATCH 18: website - customer tick QR, baru QR keluar ===== */
(function(){
 var NM=["QR TOUCH N GO","QR DUITNOW","QR BANK","QR BOOST BANK","QR SHOPEEPAY","LINK DUITNOW TNG"],pilih=-1;
 var c=document.createElement("style");
 c.textContent="html body .qo{display:flex;align-items:center;gap:10px;padding:10px 14px;margin-top:8px;border:2px solid #f5bfd1;border-radius:99px;background:#fff;font-weight:700;cursor:pointer}"
  +"html body .qo.on{border-color:#e8628f;background:#fde0ea}"
  +"html body .qo input{width:20px;height:20px;flex:0 0 20px;margin:0;accent-color:#e8628f}";
 document.head.appendChild(c);
 function pakai(){
  var L=$("#qrl");if(!L||!st.qr||isAdmin())return;
  var sig=JSON.stringify(st.qr)+pilih+(st.link||"")+($("#tot")||{}).textContent;
  if(pilih===5&&!st.link)pilih=-1;
  if(L.dataset.s===sig)return;L.dataset.s=sig;
  if(pilih>=0&&pilih<5&&(!st.qr[pilih].on||st.qr[pilih].mt))pilih=-1;
  L.innerHTML="";
  st.qr.concat(st.link?[{on:true}]:[]).forEach(function(q,i){
   if(!q.on)return;
   var l=document.createElement("label");l.className="qo"+(pilih===i?" on":"");
   l.innerHTML='<input type="checkbox"'+(pilih===i?" checked":"")+(q.mt?" disabled":"")+'><span>'+NM[i]+'</span>'+(q.mt?'<span class="m">🛠️ Maintenance</span>':"");
   l.querySelector("input").onchange=function(){pilih=this.checked?i:-1;pakai()};
   L.appendChild(l);
  });
  if(pilih===5){
   var a=document.createElement("a");a.href=st.link;a.target="_blank";a.rel="noopener";
   a.textContent="Tekan untuk bayar ("+$("#tot").textContent+")";
   a.style.cssText="display:block;margin-top:12px;padding:14px;border-radius:99px;background:#e8628f;color:#fff;font-weight:800;text-align:center;text-decoration:none";
   L.appendChild(a);
  }
  var im=L.parentNode.querySelector("img[data-z]"),q=st.qr[pilih];
  if(q){im.src=q.src;im.dataset.z=q.src;im.alt=NM[pilih]}
  im.style.display=q?"block":"none";$("#qrh").style.display=q?"":"none";
  if(!st.link&&!st.qr.some(function(x){return x.on&&!x.mt}))L.innerHTML+='<div class="e">QR tidak tersedia buat masa ini. Jangan buat bayaran dulu.</div>';
 }
 var api18=api;
 api=function(p,m,d){
  if(p==="order"&&m==="POST"){
   if(pilih<0)return Promise.reject(Object.assign(new Error("Sila pilih pembayaran QR dahulu."),{status:400}));
   d.pay=pilih;
  }
  return api18.apply(this,arguments);
 };
 var live18=live;live=function(){live18();pakai()};
 var sh18=shop;shop=function(){pilih=-1;sh18();pakai()};
 pakai();
})();
/* ===== PATCH 19: tick Bawah 16 / Acc Select & Kids, atas review ===== */
(function(){
 function pasang(){
  var rs=$("#rsum");
  if(isAdmin()||!rs||$("#xkid"))return;
  var rv=rs.closest(".c");
  var k=document.createElement("div");k.className="c sm";k.id="xkid";
  k.innerHTML='<h2>🎀 Bawah 16+ / Acc Select &amp; Kids ?</h2>'
   +'<label class="r" style="cursor:pointer"><input type="checkbox" id="xkc" style="flex:0 0 22px;width:22px;height:22px;accent-color:#e8628f"><span>Tick : Sila tick disini</span></label>'
   +'<div class="m hide" id="xkn" style="margin-top:8px">Akaun anda perlu Parental Control yang dipautkan kepada ibu bapa / penjaga anda sendiri. Minta kebenaran mereka sebelum membeli 🎀</div>';
  rv.parentNode.insertBefore(k,rv);
  k.querySelector("#xkc").onchange=function(){$("#xkn").classList.toggle("hide",!this.checked)};
  var ikut=function(){k.classList.toggle("hide",rv.classList.contains("hide"))};
  new MutationObserver(ikut).observe(rv,{attributes:true,attributeFilter:["class"]});
  ikut();
 }
 var sh19=shop;shop=function(){sh19();pasang()};
 pasang();
})();
/* ===== PATCH 20: kad robux kecil + noted boleh edit di admin ===== */
(function(){
 var s=document.createElement("style");
 s.textContent=
  "html body #app .rb{padding:8px 10px}"
  +"html body #app .rb>h2{font-size:.85rem;margin-bottom:6px}"
  +"html body #app .rb .pk{gap:6px;margin-bottom:6px}"
  +"html body #app .rb .pk button{padding:4px;font-size:.78rem;line-height:1.2;border-radius:16px}"
  +"html body #app .rb .cst{padding:6px 8px;margin:4px 0}"
  +"html body #app .rb .cst h2{font-size:.78rem;margin-bottom:4px}"
  +"html body #app .rb .cst #mn,html body #app .rb .cst #pl{flex:0 0 32px;width:32px;height:32px;font-size:1.05rem}"
  +"html body #app .rb .cst #amt{height:32px;font-size:1rem}"
  +"html body #app .rb .tot{font-size:.95rem}"
  +"html body #xnote{padding:8px 12px;font-size:.8rem;white-space:pre-line}";
 document.head.appendChild(s);
 function papar(){
  var rs=$("#rsum");if(isAdmin()||!rs)return;
  var rv=rs.closest(".c"),n=$("#xnote");
  if(!n){
   n=document.createElement("div");n.className="c";n.id="xnote";
   rv.parentNode.insertBefore(n,rv);
   new MutationObserver(papar).observe(rv,{attributes:true,attributeFilter:["class"]});
  }
  var t=st.pubnote||"";
  if(n.textContent!==t)n.textContent=t;
  n.classList.toggle("hide",!t||rv.classList.contains("hide"));
 }
 var live20=live;live=function(){live20();papar()};
 var sh20=shop;shop=function(){sh20();papar()};
 papar();
 var draw20=draw;
 draw=function(){
  draw20();
  if(!isAdmin()||!$("#xik"))return;
  var c=document.createElement("div");c.className="c";
  c.innerHTML='<h2>📌 Noted di website</h2><textarea id="xpn" rows="3" maxlength="500" style="font-size:16px" placeholder="Kosongkan untuk sorok"></textarea><button id="xps" style="width:100%">Simpan</button><div class="m" id="xpm"></div>';
  $("#xik").after(c);
  var t=c.querySelector("#xpn"),b=c.querySelector("#xps"),m=c.querySelector("#xpm");
  b.disabled=true;
  api("state").then(function(x){t.value=x.pubnote||"";b.disabled=false},function(){m.textContent="Gagal load noted. Refresh page."});
  b.onclick=async function(){
   try{await api("admin/pubnote","POST",{text:t.value});m.textContent="✓ Disimpan"}
   catch(e){m.textContent="Gagal simpan: "+e.message}
  };
 };
})();
/* ===== PATCH 21: admin open/close kotak Bawah 16+ ===== */
(function(){
 function papar(){var k=$("#xkid");if(k)k.style.display=st.kid===false?"none":""}
 var live21=live;live=function(){live21();papar()};
 var sh21=shop;shop=function(){sh21();papar()};
 papar();
 var draw21=draw;
 draw=function(){
  draw21();
  var bar=$("#xik");if(!isAdmin()||!bar)return;
  var b=document.createElement("button"),open=true;
  b.dataset.k="kid";b.disabled=true;
  function label(){b.innerHTML="<i>🧒</i>Bawah 16+<br><b>"+(open?"✅ Open":"🔒 Close")+"</b>"}
  label();bar.appendChild(b);
  api("state").then(function(x){open=x.kid!==false;b.disabled=false;label()},function(){b.innerHTML="<i>🧒</i>Gagal load"});
  b.onclick=async function(){
   b.disabled=true;
   try{await api("admin/kidbox","POST",{open:!open});open=!open;label()}
   catch(e){alert(e.message)}
   b.disabled=false;
  };
 };
})();
/* ===== PATCH 22: satukan stok + harga (kotak kecil), rekod jualan jadi ikon ===== */
(function(){
 var s=document.createElement("style");
 s.textContent="html body #app .xsk{padding:8px 12px;max-width:300px;margin-left:auto!important;margin-right:auto!important}"
  +"html body #app .xsk h2{font-size:.85rem;margin:0 0 2px}"
  +"html body #app .xsk input{padding:4px 10px;margin:2px 0;font-size:16px}"
  +"html body #app .xsk button{padding:4px 10px;font-size:.85rem}"
  +"html body #app .xsk .m{font-size:.75rem}";
 document.head.appendChild(s);
 var tunjuk=false;
 var draw22=draw;
 draw=function(){
  draw22();
  var bar=$("#xik"),sk=$("#sk"),pr=$("#pr"),sl=$("#slrm");
  if(!isAdmin()||!bar||!sk||!pr||!sl)return;
  var a=sk.closest(".c"),b=pr.closest(".c");
  a.classList.add("xsk");
  if(a!==b){
   b.querySelector("h2").style.marginTop="8px";
   while(b.firstChild)a.appendChild(b.firstChild);
   b.remove();
  }
  var kad=sl.closest(".c");
  kad.style.margin="12px 0";
  bar.after(kad);
  var t=document.createElement("button");t.dataset.k="jl";
  t.innerHTML="<i>💰</i>Rekod jualan";
  bar.appendChild(t);
  function papar(){kad.classList.toggle("xhide",!tunjuk);t.classList.toggle("on",tunjuk)}
  t.onclick=function(){
   var buka=!tunjuk,lain=bar.querySelector('button.on:not([data-k="jl"])');
   if(lain)lain.click();
   tunjuk=buka;papar();
  };
  bar.addEventListener("click",function(e){
   var x=e.target.closest("button");
   if(x&&x.dataset.k!=="jl"&&x.dataset.k!=="kid"){tunjuk=false;papar()}
  });
  papar();
 };
})();
/* ===== PATCH 23: admin - noted masuk ikon Bawah 16+, stok & harga masuk ikon Rekod jualan ===== */
(function(){
 var buka=false;
 var draw23=draw;
 draw=function(){
  draw23();
  var bar=$("#xik");if(!isAdmin()||!bar)return;
  var sk=$("#sk"),sl=$("#slrm");
  if(sk&&sl){
   var lama=sk.closest(".c"),jual=sl.closest(".c");
   if(lama!==jual){
    var d=document.createElement("div");d.className="xsk";
    d.style.cssText="margin-top:12px!important;padding:8px 0 0!important;max-width:none;border-top:1px dashed var(--ln)";
    while(lama.firstChild)d.appendChild(lama.firstChild);
    lama.remove();jual.appendChild(d);
   }
  }
  var kid=bar.querySelector('[data-k="kid"]'),xpn=$("#xpn");
  if(!kid||!xpn)return;
  var kad=xpn.closest(".c"),tukar=kid.onclick;
  var t=document.createElement("button");t.style.cssText="width:100%;margin-bottom:12px";
  kad.prepend(t);
  function teks(){var b=kid.querySelector("b");t.textContent="Kotak Bawah 16+ : "+(b?b.textContent:"...")+" (tekan untuk tukar)";t.disabled=kid.disabled}
  new MutationObserver(teks).observe(kid,{childList:true,attributes:true,attributeFilter:["disabled"]});
  t.onclick=function(){tukar()};
  function papar(){kad.classList.toggle("xhide",!buka);kid.classList.toggle("on",buka)}
  kid.onclick=function(){
   var mahu=!buka,lain=bar.querySelector('button.on:not([data-k="kid"])');
   if(lain)lain.click();
   buka=mahu;papar();
  };
  bar.addEventListener("click",function(e){
   var x=e.target.closest("button");
   if(x&&x.dataset.k!=="kid"){buka=false;papar()}
  });
  teks();papar();
 };
 if(isAdmin()&&$("#ords"))draw();
})();
</script>`;

let inited = false;
async function init(db) {
  if (inited) return;
  await db.batch([
    db.prepare("CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)"),
    db.prepare("CREATE TABLE IF NOT EXISTS promos (code TEXT PRIMARY KEY, discount REAL NOT NULL, expires TEXT NOT NULL DEFAULT '')"),
    db.prepare("CREATE TABLE IF NOT EXISTS orders (id TEXT PRIMARY KEY, username TEXT, real_name TEXT, phone TEXT, robux INTEGER, total REAL, promo TEXT, status TEXT, receipt TEXT, ts INTEGER)"),
    db.prepare("CREATE TABLE IF NOT EXISTS reviews (id INTEGER PRIMARY KEY AUTOINCREMENT, stars INTEGER, text TEXT, ts INTEGER)"),
    db.prepare("CREATE TABLE IF NOT EXISTS proofs (id INTEGER PRIMARY KEY AUTOINCREMENT, caption TEXT, photo TEXT, ts INTEGER)"),
    db.prepare("CREATE TABLE IF NOT EXISTS spins (id INTEGER PRIMARY KEY AUTOINCREMENT, day TEXT, uname TEXT, username TEXT, prize TEXT, ts INTEGER)"),
    db.prepare("CREATE TABLE IF NOT EXISTS chat (id INTEGER PRIMARY KEY AUTOINCREMENT, cid TEXT, who TEXT, name TEXT, text TEXT, ts INTEGER)"),
    db.prepare("CREATE INDEX IF NOT EXISTS chat_cid ON chat(cid, id)"),
    db.prepare("INSERT OR IGNORE INTO kv (k,v) VALUES ('stock','0')"),
    db.prepare("INSERT OR IGNORE INTO kv (k,v) VALUES ('note','')"),
    db.prepare("INSERT OR IGNORE INTO kv (k,v) VALUES ('acc_open','1')"),
    db.prepare("INSERT OR IGNORE INTO kv (k,v) VALUES ('config',?)").bind(JSON.stringify(DEFAULT_CFG)),
  ]);
  // Column baru (error "duplicate column" diabaikan kalau dah wujud)
  try { await db.prepare("ALTER TABLE reviews ADD COLUMN photo TEXT").run(); } catch (e) {}
  try { await db.prepare("ALTER TABLE reviews ADD COLUMN name TEXT DEFAULT ''").run(); } catch (e) {}
  try { await db.prepare("ALTER TABLE orders ADD COLUMN renewed INTEGER DEFAULT 0").run(); } catch (e) {}
  try { await db.prepare("ALTER TABLE orders ADD COLUMN display TEXT DEFAULT ''").run(); } catch (e) {}
  try { await db.prepare("ALTER TABLE promos ADD COLUMN shown INTEGER DEFAULT 0").run(); } catch (e) {}
  try { await db.prepare("ALTER TABLE orders ADD COLUMN acc INTEGER DEFAULT 0").run(); } catch (e) {}
  try { await db.prepare("ALTER TABLE orders ADD COLUMN acc_status TEXT DEFAULT ''").run(); } catch (e) {}
  try { await db.prepare("ALTER TABLE orders ADD COLUMN acc_renewed INTEGER DEFAULT 0").run(); } catch (e) {}
  try { await db.prepare("ALTER TABLE spins ADD COLUMN order_ref TEXT").run(); } catch (e) {}
  try { await db.prepare("ALTER TABLE spins ADD COLUMN done INTEGER DEFAULT 0").run(); } catch (e) {}
  try { await db.prepare("ALTER TABLE orders ADD COLUMN pay TEXT DEFAULT ''").run(); } catch (e) {}
  await db.prepare("DROP INDEX IF EXISTS spins_day_u").run();
  await db.prepare("CREATE UNIQUE INDEX IF NOT EXISTS spins_ref ON spins(order_ref)").run();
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
const getAccOpen = async (db) => { const r = await db.prepare("SELECT v FROM kv WHERE k='acc_open'").first(); return !r || r.v !== "0"; };
function isOpen(cfg) {
  if (cfg.closed) return false;
  if (cfg.always) return true; // Open 24 jam
  const m = myt().min;
  const o = toMin(cfg.open), c = toMin(cfg.close);
  if (o === c) return true; // sama = 24 jam
  return o < c ? (m >= o && m < c) : (m >= o || m < c); // support lepas tengah malam
}
const getKv = async (db, k) => ((await db.prepare("SELECT v FROM kv WHERE k=?").bind(k).first()) || {}).v;
const setKv = (db, k, v) => db.prepare("INSERT OR REPLACE INTO kv (k,v) VALUES (?,?)").bind(k, String(v)).run();
// link TNG default, boleh tukar / kosongkan di admin
const TNG_LINK = "https://payment.tngdigital.com.my/sc/bDLoxknM96";
const QR_FILES = ["/qr-tng.jpg", "/qr-duitnow.jpg", "/qr-bank.jpg", "/qr-boost.jpg", "/qr-shopee.jpg"];
async function getQr(db) {
  return Promise.all(QR_FILES.map(async (file, i) => {
    const n = i + 1, v = await getKv(db, "q5v" + n), on = await getKv(db, "q5on" + n);
    return { on: on !== "0", mt: (await getKv(db, "q5mt" + n)) === "1", src: v ? `/api/qr/${n}?v=${v}` : file };
  }));
}
const priceFor = (n, pr) => Math.round(n * pr * 100 + 1e-7) / 100;
const getPrice = async (db) => { const r = await db.prepare("SELECT v FROM kv WHERE k='price'").first(); const p = r ? +r.v : 0.039; return p > 0 ? p : 0.039; };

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

// ---------- Roblox lookup ramai (untuk leaderboard) ----------
// return: { "username_kecil": {id, name, img} }
async function robloxProfiles(names) {
  const out = {};
  const list = [...new Set(names.map((n) => String(n || "").trim()).filter((n) => /^[A-Za-z0-9_]{3,20}$/.test(n)))];
  if (!list.length) return out;
  try {
    const r = await fetch("https://users.roblox.com/v1/usernames/users", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ usernames: list, excludeBannedUsers: true }),
    });
    if (!r.ok) return out;
    const users = (await r.json()).data || [];
    if (!users.length) return out;
    const imgs = {};
    try {
      const t = await fetch(`https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${users.map((u) => u.id).join(",")}&size=150x150&format=Png&isCircular=false`);
      for (const d of (await t.json()).data || []) imgs[d.targetId] = d.imageUrl || "";
    } catch (e) {}
    for (const u of users) out[u.requestedUsername.toLowerCase()] = { id: u.id, name: u.name, img: imgs[u.id] || "" };
  } catch (e) {}
  return out;
}

// ---------- Spin Wheel ----------
// Hadiah default ni cuma contoh. Ubah di admin (bahagian Spin Wheel) sebelum guna.
const SPIN_DEF = { limit: 5, prizes: [
  { n: "Diskaun 5%", w: 20 }, { n: "Cuba lagi", w: 35 }, { n: "5 Robux", w: 5 },
  { n: "Diskaun 10%", w: 10 }, { n: "Zonk", w: 29 }, { n: "10 Robux", w: 1 },
] };
async function getSpin(db) {
  let c = {};
  try { const r = await db.prepare("SELECT v FROM kv WHERE k='spin'").first(); if (r) c = JSON.parse(r.v); } catch (e) {}
  const prizes = Array.isArray(c.prizes) && c.prizes.length >= 2 ? c.prizes : SPIN_DEF.prizes;
  const limit = c.limit != null && Number.isFinite(+c.limit) ? Math.max(0, Math.floor(+c.limit)) : SPIN_DEF.limit;
  const unlimited = !!c.unlimited;
  return { limit: unlimited ? 999999 : limit, saved: limit, unlimited, prizes };
}
// "Nama | peluang" satu baris satu hadiah
function parsePrizes(t) {
  return String(t || "").split("\n").map((l) => {
    const [n, w] = l.split("|");
    return { n: clean(n, 30), w: Math.min(1000, Math.max(0.1, +String(w || "1").trim() || 1)) };
  }).filter((p) => p.n).slice(0, 12);
}
function pickPrize(prizes) {
  const tot = prizes.reduce((a, p) => a + p.w, 0);
  const r = (crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296) * tot;
  let acc = 0;
  for (let i = 0; i < prizes.length; i++) { acc += prizes[i].w; if (r < acc) return i; }
  return prizes.length - 1;
}

// Order yang layak spin: wujud, tak Ditolak, dalam 24 jam. Setiap 100 Robux = 1 spin.
// order_ref: spin pertama = id, seterusnya id#2, id#3 ...
async function spinOrder(db, id) {
  id = String(id || "");
  if (!/^[\w-]{1,40}$/.test(id)) return null;
  const o = await db.prepare("SELECT id, username, robux FROM orders WHERE id=? AND status!='Ditolak' AND robux>=100 AND ts>?")
    .bind(id, Date.now() - 864e5).first();
  if (!o) return null;
  const used = (await db.prepare("SELECT COUNT(*) AS n FROM spins WHERE order_ref=?1 OR substr(order_ref,1,length(?1)+1)=?1||'#'").bind(id).first()).n || 0;
  const mine = Math.floor(o.robux / 100) - used;
  if (mine <= 0) return null;
  return { id: o.id, username: o.username, mine, ref: used ? o.id + "#" + (used + 1) : o.id };
}

// ---------- Chat ----------
const CID_RE = /^[a-f0-9]{32}$/;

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
    (o.acc ? (o.robux > 0 ? `👶 Beli: Robux + ACCOUNT (Parental)\n` : `👶 Beli: ACCOUNT (Parental) sahaja\n`) : "") +
    `Roblox: ${o.username}\n` +
    (o.avatar ? `Display: ${o.avatar.displayName}\nProfil: https://www.roblox.com/users/${o.avatar.id}/profile\n` : "") +
    `Phone: ${o.phone}\n` +
    (o.robux > 0 ? `Robux: ${o.robux}\n` : "") +
    `Jumlah: RM ${o.total.toFixed(2)}` +
    (o.pay ? `\nPembayaran: ${o.pay}` : "") +
    (o.code ? `\nPromo: ${o.code}` : "");
  const buttons = o.robux > 0 ? [[{ text: "💬 WhatsApp: Akaun Limit", url: waLimitUrl(o.phone) }]] : undefined;
  await tg(env, text, o.avatar && o.avatar.img, buttons);
}

async function notifyText(env, text, img) { await tg(env, text, img); }

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const path = url.pathname.replace(/\/+$/, "");
    const m = req.method;
    if (!path.startsWith("/api/")) {
      if (url.pathname === "/" || url.pathname === "/index.html") {
        return new Response(PAGE.replace("</body>", () => EXTRA + WALLET_UI + "</body>"), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" } });
      }
      return env.ASSETS ? env.ASSETS.fetch(req) : fail("Tak jumpa", 404);
    }
    const db = env.DB;
    if (!db) return fail("Database D1 belum disambung (binding DB).", 500);
    try {
      await init(db);
      const wr = await wallet(req, env, path, { isAdmin, tg, getCfg, isOpen, getPrice, priceFor, checkPromo, robloxLookup, notifyTelegram });
      if (wr) return wr;

      // ===== Public =====
      if (path === "/api/state" && m === "GET") {
        const cfg = await getCfg(db);
        return json({ pubnote: (await getKv(db, "pubnote")) || "", kid: (await getKv(db, "kidbox")) !== "0", open: isOpen(cfg), openTime: cfg.open, closeTime: cfg.close, always: !!cfg.always, stock: await getStock(db), price: await getPrice(db), acc: await getAccOpen(db), qr: await getQr(db), link: (await getKv(db, "tnglink")) ?? TNG_LINK });
      }

      let qm;
      if ((qm = path.match(/^\/api\/qr\/([1-5])$/)) && m === "GET") {
        const img = await getKv(db, "q5img" + qm[1]);
        return img ? dataUrlResponse(img, "public, max-age=86400") : fail("Tak jumpa", 404);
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
          "SELECT id, status, robux, acc, acc_status, ts FROM orders WHERE id = ?1 COLLATE NOCASE OR username = ?1 COLLATE NOCASE " +
          "OR (?2 != '' AND SUBSTR(REPLACE(REPLACE(REPLACE(phone,'-',''),' ',''),'+',''),-9) = ?2) ORDER BY ts DESC LIMIT 5"
        ).bind(q, last9).all();
        return json(r.results);
      }

      // Leaderboard Top Buyer: order Siap sahaja (order dipadam dah hilang, Ditolak tak dikira)
      if (path === "/api/leaderboard" && m === "GET") {
        const ck = new Request(url.origin + "/api/leaderboard");
        const hit = await caches.default.match(ck);
        if (hit) return hit;
        const r = await db.prepare(
          "SELECT MIN(username) AS username, SUM(robux) AS total FROM orders WHERE status='Siap' AND robux > 0 GROUP BY LOWER(username) ORDER BY total DESC LIMIT 10"
        ).all();
        const prof = await robloxProfiles(r.results.map((x) => x.username));
        const data = r.results.map((x) => {
          const p = prof[String(x.username).toLowerCase()] || {};
          return { name: p.name || x.username, total: x.total, id: p.id || 0, img: p.img || "" };
        });
        const res = new Response(JSON.stringify(data), { headers: { "content-type": "application/json", "cache-control": "public, max-age=60" } });
        ctx.waitUntil(caches.default.put(ck, res.clone()));
        return res;
      }

      // ===== Spin Wheel (public) =====
      if (path === "/api/spin" && m === "GET") {
        const cfg = await getSpin(db);
        const used = (await db.prepare("SELECT COUNT(*) AS n FROM spins WHERE day=?").bind(myt().date).first()).n || 0;
        const o = await spinOrder(db, url.searchParams.get("order"));
        return json({ unlimited: cfg.unlimited, can: !!o, mine: o ? o.mine : 0, username: o ? o.username : "", limit: cfg.limit, left: Math.max(0, cfg.limit - used), prizes: cfg.prizes.map((p) => p.n) });
      }

      if (path === "/api/spin" && m === "POST") {
        const b = await body(req);
        const need = "Tiada baki spin. Setiap 100 Robux dapat 1 spin 🎀";
        const o = await spinOrder(db, b.order);
        if (!o) return fail(need);
        const cfg = await getSpin(db), day = myt().date;
        if (cfg.limit <= 0) return fail("Spin Wheel sedang ditutup.");
        const full = "Maaf, spin hari ni dah habis. Cuba lagi esok 🎀";
        const cnt = async () => (await db.prepare("SELECT COUNT(*) AS n FROM spins WHERE day=?").bind(day).first()).n || 0;
        if ((await cnt()) >= cfg.limit) return fail(full);
        const uname = o.username;
        const idx = pickPrize(cfg.prizes), prize = cfg.prizes[idx];
        try {
          // masukkan hanya kalau baki masih ada (atomik, siapa cepat dia dapat)
          const ins = await db.prepare("INSERT INTO spins (day,uname,username,prize,ts,order_ref) SELECT ?1,?2,?3,?4,?5,?7 WHERE (SELECT COUNT(*) FROM spins WHERE day=?1) < ?6")
            .bind(day, uname.toLowerCase(), uname, prize.n, Date.now(), cfg.limit, o.ref).run();
          if (!ins.meta.changes) return fail(full);
        } catch (e) {
          if (/UNIQUE/i.test(String(e && e.message))) return fail(need);
          throw e;
        }
        const left = Math.max(0, cfg.limit - (await cnt()));
        if (!/cuba lagi|zonk/i.test(prize.n)) {
          const av = await robloxLookup(uname);
          await tg(env, `🎡 Spin Wheel\nRoblox: ${uname}\nHadiah: ${prize.n}\nBaki spin hari ni: ${cfg.unlimited ? "Unlimited" : left}`, av && av.img);
        }
        return json({ index: idx, prize: prize.n, left, mine: o.mine - 1, prizes: cfg.prizes.map((p) => p.n) });
      }

      if (path === "/api/spin/done" && m === "GET") {
        const ids = String(url.searchParams.get("orders") || "").split(",").filter((x) => /^[\w-]{1,40}$/.test(x)).slice(0, 10);
        if (!ids.length) return json([]);
        const r = await db.prepare(`SELECT id, prize FROM spins WHERE done=1 AND substr(order_ref,1,instr(order_ref||'#','#')-1) IN (${ids.map(() => "?").join(",")})`).bind(...ids).all();
        return json(r.results);
      }

      // ===== Chat customer <-> admin (public) =====
      if (path === "/api/chat" && m === "GET") {
        const cid = String(url.searchParams.get("cid") || "");
        if (!CID_RE.test(cid)) return fail("ID chat tak sah.");
        const after = Math.max(0, Math.floor(+url.searchParams.get("after") || 0));
        const r = await db.prepare("SELECT id, who, text, ts FROM chat WHERE cid=? AND id>? ORDER BY id LIMIT 200").bind(cid, after).all();
        return json(r.results);
      }

      if (path === "/api/chat" && m === "POST") {
        const b = await body(req);
        const cid = String(b.cid || ""), text = clean(b.text, 500), name = clean(b.name, 40);
        if (!CID_RE.test(cid)) return fail("ID chat tak sah.");
        if (!text) return fail("Tulis mesej dahulu.");
        const st2 = await db.prepare("SELECT COUNT(*) AS n, MAX(ts) AS t FROM chat WHERE cid=? AND who='c'").bind(cid).first();
        if (st2 && st2.t && Date.now() - st2.t < 2000) return fail("Terlalu laju, tunggu sekejap.");
        if (st2 && st2.n >= 300) return fail("Chat dah penuh. Sila hubungi admin melalui WhatsApp.");
        await db.prepare("INSERT INTO chat (cid,who,name,text,ts) VALUES (?,?,?,?,?)").bind(cid, "c", name, text, Date.now()).run();
        if (Math.random() < 0.05) await db.prepare("DELETE FROM chat WHERE ts < ?").bind(Date.now() - 7 * 864e5).run();
        // notify Telegram (tak spam: sekali setiap 2 minit untuk chat yang sama)
        if (!st2 || !st2.t || Date.now() - st2.t > 120000) {
          await tg(env, `💬 Chat customer\nNama: ${name || "Customer"}\nMesej: ${text}\n\nBalas di halaman admin (bahagian Chat Customer).`);
        }
        return json({ ok: true });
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
        const acc = 0;
        const pay = ["QR TOUCH N GO", "QR DUITNOW", "QR BANK", "QR BOOST BANK", "QR SHOPEEPAY", "LINK DUITNOW TNG"][b.pay] || "";
        const receipt = String(b.receipt || "");
        if (!username || !phone) return fail("Sila lengkapkan maklumat.");
        if (!(Number.isInteger(+b.robux) && ((robux >= 10 && robux <= 1000000) || (acc && robux === 0)))) return fail(acc ? "Robux: 0 (account sahaja) atau minimum 10." : "Minimum 10 Robux.");
        if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(receipt) || receipt.length > 700000) return fail("Resit tidak sah / terlalu besar.");
        const cfg = await getCfg(db);
        if (!isOpen(cfg)) return fail("Maaf, kedai sedang tutup.");
        if (acc && !(await getAccOpen(db))) return fail("Maaf, jualan Account sedang ditutup.");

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
        // diskaun promo untuk robux sahaja; Account tetap RM1
        const total = Math.round((priceFor(robux, await getPrice(db)) * (1 - disc / 100) + acc) * 100) / 100;

        // tolak stok secara atomik
        if (robux > 0) {
          const upd = await db.prepare("UPDATE kv SET v = CAST(CAST(v AS INTEGER) - ?1 AS TEXT) WHERE k='stock' AND CAST(v AS INTEGER) >= ?1").bind(robux).run();
          if (!upd.meta.changes) return fail("Stok tidak cukup.");
        }
        const id = "o" + Date.now().toString(36) + crypto.randomUUID().slice(0, 6);
        try {
          await db.prepare("INSERT INTO orders (id,username,phone,robux,total,promo,status,receipt,ts,acc,acc_status,pay) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)")
            .bind(id, username, phone, robux, total, code, "Diproses", receipt, Date.now(), acc, acc ? "Diproses" : "", pay).run();
        } catch (e) {
          await db.prepare("UPDATE kv SET v = CAST(CAST(v AS INTEGER) + ?1 AS TEXT) WHERE k='stock'").bind(robux).run();
          throw e;
        }

        // Hantar notification ke Telegram
        await notifyTelegram(env, { username, phone, robux, total, code, avatar, acc, pay });

        return json({ id, total });
      }

      let mm;
      if ((mm = path.match(/^\/api\/order\/([\w-]+)$/)) && m === "GET") {
        const o = await db.prepare("SELECT status, robux, acc, acc_status FROM orders WHERE id=?").bind(mm[1]).first();
        return o ? json(o) : fail("Order tak jumpa", 404);
      }

      // Customer hantar username baru bila order status Limit
      if ((mm = path.match(/^\/api\/order\/([\w-]+)\/username$/)) && m === "POST") {
        const b = await body(req);
        let u = clean(b.username, 40).replace(/^@/, "");
        if (!u) return fail("Sila isi username.");
        const av = await robloxLookup(u);
        if (av && av.notFound) return fail("Username Roblox tidak dijumpai.");
        if (av) u = av.name;
        const o = await db.prepare("SELECT username, robux, phone FROM orders WHERE id=?").bind(mm[1]).first();
        if (!o) return fail("Order tak jumpa", 404);
        // hanya pembeli (tahu no phone order) boleh tukar username
        const key = "try_" + mm[1];
        const tries = +((await db.prepare("SELECT v FROM kv WHERE k=?").bind(key).first()) || { v: 0 }).v;
        if (tries >= 5) return fail("Terlalu banyak cubaan. Sila chat admin.");
        if (waNumber(b.phone) !== waNumber(o.phone)) {
          await db.prepare("INSERT OR REPLACE INTO kv (k,v) VALUES (?,?)").bind(key, String(tries + 1)).run();
          return fail("No phone tak sepadan dengan order ini.");
        }
        const upd = await db.prepare("UPDATE orders SET username=?, status='Diproses' WHERE id=? AND status='Limit'").bind(u, mm[1]).run();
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
            db.prepare("SELECT id, username, phone, robux, acc, total, promo, status, ts, pay FROM orders WHERE robux > 0 ORDER BY ts DESC LIMIT 100").all(),
            db.prepare("SELECT id, stars, text, name, ts, (photo IS NOT NULL AND photo != '') AS hasPhoto FROM reviews ORDER BY ts DESC LIMIT 50").all(),
            db.prepare("SELECT id, caption, ts FROM proofs ORDER BY ts DESC LIMIT 50").all(),
            db.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(total - COALESCE(acc,0)),0) AS rm, COALESCE(SUM(robux),0) AS rb FROM orders WHERE robux > 0 AND status='Siap' AND COALESCE(renewed,0)=0").first(),
            db.prepare("SELECT v FROM kv WHERE k='note'").first(),
          ]);
          // Account: order berasingan, status sendiri (acc_status), RM1 seunit
          const accOrders = await db.prepare("SELECT id, username, phone, robux, total, acc_status, ts FROM orders WHERE acc = 1 ORDER BY ts DESC LIMIT 100").all();
          const an = (await db.prepare("SELECT COUNT(*) AS an FROM orders WHERE acc = 1 AND acc_status='Siap' AND COALESCE(acc_renewed,0)=0").first()).an || 0;
          sales.rm = Math.round((sales.rm + an) * 100) / 100; sales.an = an;
          return json({ config: cfg, stock, price: await getPrice(db), promos: promos.results, orders: orders.results, accOrders: accOrders.results, accOpen: await getAccOpen(db), qr: await getQr(db), link: (await getKv(db, "tnglink")) ?? TNG_LINK, reviews: reviews.results, proofs: proofs.results, sales, note: noteRow ? noteRow.v : "" });
        }

        // ----- Spin Wheel (admin) -----
        if (path === "/api/admin/spin" && m === "GET") {
          const cfg = await getSpin(db);
          const spins = await db.prepare("SELECT id, username, prize, ts, done FROM spins WHERE day=? ORDER BY id DESC LIMIT 50").bind(myt().date).all();
          const used = (await db.prepare("SELECT COUNT(*) AS n FROM spins WHERE day=?").bind(myt().date).first()).n || 0;
          return json({ limit: cfg.saved, unlimited: cfg.unlimited, prizes: cfg.prizes, spins: spins.results, used });
        }

        if (path === "/api/admin/spin" && m === "POST") {
          const b = await body(req);
          const limit = Math.floor(+b.limit);
          if (!(limit >= 0 && limit <= 1000)) return fail("Limit tak sah (0 - 1000).");
          const prizes = parsePrizes(b.prizes);
          if (prizes.length < 2) return fail("Letak sekurang-kurangnya 2 hadiah.");
          await db.prepare("INSERT OR REPLACE INTO kv (k,v) VALUES ('spin',?)").bind(JSON.stringify({ limit, prizes, unlimited: (await getSpin(db)).unlimited })).run();
          return json({ ok: true });
        }

        if (path === "/api/admin/spin/unlimited" && m === "POST") {
          const cur = await getSpin(db), on = !!(await body(req)).on;
          await db.prepare("INSERT OR REPLACE INTO kv (k,v) VALUES ('spin',?)").bind(JSON.stringify({ limit: cur.saved, prizes: cur.prizes, unlimited: on })).run();
          return json({ ok: true });
        }

        if (path === "/api/admin/spin/reset" && m === "POST") {
          await db.prepare("DELETE FROM spins WHERE day=?").bind(myt().date).run();
          return json({ ok: true });
        }

        {
          const mm = path.match(/^\/api\/admin\/spin\/(\d+)\/done$/);
          if (mm && m === "POST") {
            await db.prepare("UPDATE spins SET done=1 WHERE id=?").bind(+mm[1]).run();
            return json({ ok: true });
          }
        }

        // ----- Chat (admin) -----
        if (path === "/api/admin/chats" && m === "GET") {
          const r = await db.prepare(
            "SELECT c.cid, c.who, c.text, c.ts, (SELECT name FROM chat n WHERE n.cid=c.cid AND n.who='c' AND n.name != '' ORDER BY n.id DESC LIMIT 1) AS name " +
            "FROM chat c WHERE c.id IN (SELECT MAX(id) FROM chat GROUP BY cid) ORDER BY c.id DESC LIMIT 50"
          ).all();
          return json(r.results);
        }

        if ((mm = path.match(/^\/api\/admin\/chat\/([a-f0-9]{32})$/))) {
          if (m === "GET") {
            const r = await db.prepare("SELECT id, who, text, ts FROM chat WHERE cid=? ORDER BY id LIMIT 300").bind(mm[1]).all();
            return json(r.results);
          }
          if (m === "POST") {
            const text = clean((await body(req)).text, 500);
            if (!text) return fail("Tulis mesej dahulu.");
            await db.prepare("INSERT INTO chat (cid,who,name,text,ts) VALUES (?,?,?,?,?)").bind(mm[1], "a", "", text, Date.now()).run();
            return json({ ok: true });
          }
          if (m === "DELETE") {
            await db.prepare("DELETE FROM chat WHERE cid=?").bind(mm[1]).run();
            return json({ ok: true });
          }
        }

        if (path === "/api/admin/pubnote" && m === "POST") {
          await setKv(db, "pubnote", clean((await body(req)).text, 500));
          return json({ ok: true });
        }

        if (path === "/api/admin/kidbox" && m === "POST") {
          await setKv(db, "kidbox", (await body(req)).open ? "1" : "0");
          return json({ ok: true });
        }

        if (path === "/api/admin/link" && m === "POST") {
          const link = String((await body(req)).link || "").trim();
          if (link && !/^https:\/\/[^\s"'<>]{4,400}$/.test(link)) return fail("Link mesti bermula dengan https://");
          await setKv(db, "tnglink", link);
          return json({ ok: true });
        }

        if (path === "/api/admin/qr" && m === "POST") {
          const b = await body(req);
          if (![1, 2, 3, 4, 5].includes(b.n)) return fail("QR tak sah");
          if (b.photo !== undefined) {
            const photo = String(b.photo);
            if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(photo) || photo.length > 600000) return fail("Gambar tak sah / terlalu besar.");
            await setKv(db, "q5img" + b.n, photo);
            await setKv(db, "q5v" + b.n, Date.now());
          }
          if (b.on !== undefined) await setKv(db, "q5on" + b.n, b.on ? "1" : "0");
          if (b.mt !== undefined) await setKv(db, "q5mt" + b.n, b.mt ? "1" : "0");
          return json({ ok: true });
        }

        if (path === "/api/admin/price" && m === "POST") {
          const p = Math.round(+(await body(req)).price * 10000) / 10000;
          if (!(p > 0 && p <= 1)) return fail("Harga tak sah (contoh 0.039)");
          await db.prepare("INSERT OR REPLACE INTO kv (k,v) VALUES ('price',?)").bind(String(p)).run();
          return json({ ok: true });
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
          await db.prepare("UPDATE orders SET acc_renewed=1 WHERE acc_status='Siap'").run();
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

        // Buka / tutup jualan Account
        if (path === "/api/admin/account" && m === "POST") {
          const open = !!(await body(req)).open;
          await db.prepare("INSERT OR REPLACE INTO kv (k,v) VALUES ('acc_open',?)").bind(open ? "1" : "0").run();
          return json({ ok: true });
        }

        // Status order Account (berasingan dari status Robux)
        if ((mm = path.match(/^\/api\/admin\/order\/([\w-]+)\/acc$/)) && m === "POST") {
          const s = (await body(req)).status;
          if (!["Diproses", "Siap", "Ditolak"].includes(s)) return fail("Status tak sah");
          await db.prepare("UPDATE orders SET acc_renewed = CASE WHEN COALESCE(acc_status,'') != ?1 THEN 0 ELSE COALESCE(acc_renewed,0) END, acc_status = ?1 WHERE id = ?2 AND acc = 1").bind(s, mm[1]).run();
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

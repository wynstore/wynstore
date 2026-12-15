const $=s=>document.querySelector(s),app=$("#app");
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const rm=n=>"RM "+Number(n).toFixed(2);
const SS=s=>s==="Menunggu"?"Diproses":s;
const price=n=>Math.round(n*39/10)/100;
const stars=n=>"★".repeat(n)+"☆".repeat(5-n);
const isAdmin=()=>location.hash==="#admin";
const TK="wyn_admin";
const tok=()=>{try{return localStorage.getItem(TK)||""}catch(e){return ""}};

async function api(p,method,data){
 const h={"content-type":"application/json"},t=tok();if(t)h.authorization="Bearer "+t;
 const r=await fetch("/api/"+p,{method:method||"GET",headers:h,body:data?JSON.stringify(data):undefined});
 let j={};try{j=await r.json()}catch(e){}
 if(!r.ok)throw Object.assign(new Error(j.error||"Ralat"),{status:r.status});
 return j}

const fmt=s=>{const m=/^(\d\d):(\d\d)$/.exec(s||"");if(!m)return s||"";let h=+m[1];const ap=h>=12?"pm":"am";h=h%12||12;return m[2]==="00"?h+ap:h+"."+m[2]+ap};
function zoom(src){const o=document.createElement("div");o.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.88);z-index:99;display:flex;align-items:center;justify-content:center;padding:16px";o.innerHTML='<img src="'+src+'" style="max-width:100%;max-height:100%;object-fit:contain;border-radius:12px">';o.onclick=()=>o.remove();document.body.appendChild(o)}
let st={open:false,openTime:"",closeTime:"",always:false,stock:0},timers=[];
const every=(f,ms)=>{f();timers.push(setInterval(f,ms))};
const stopAll=()=>{timers.forEach(clearInterval);timers=[]};

function live(){const o=$("#openb");if(o)o.textContent=st.open?"Store : Open":"Store : Closed";const s=$("#stk");if(s)s.textContent=st.stock;const t=$("#hrs");if(t&&st.openTime)t.textContent=st.always?"24 jam":fmt(st.openTime)+" - "+fmt(st.closeTime);const h=$("#h24");if(h)h.style.display=st.always?"block":"none"}
async function loadState(){try{st=await api("state");live()}catch(e){}}

addEventListener("hashchange",route);
function route(){stopAll();isAdmin()?admin():shop()}

/* ---------- CUSTOMER ---------- */
const OL=()=>{try{return JSON.parse(localStorage.getItem("wyn_os")||"[]")}catch(e){return []}};
const OS=a=>{try{localStorage.setItem("wyn_os",JSON.stringify(a.slice(-5)))}catch(e){}};
const addO=id=>{const a=OL().filter(x=>x!==id);a.push(id);OS(a)};
const delO=id=>OS(OL().filter(x=>x!==id));
const tks={};

/* Popup peringatan lepas waktu pembelian (waktu Malaysia) */
let nShown=0;
const NIGHT_END=7; // popup keluar dari 12 malam sampai sebelum jam 7 pagi
const isNight=()=>+new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Kuala_Lumpur",hour:"2-digit",hourCycle:"h23"}).format(new Date())<NIGHT_END;
function notice(){const o=document.createElement("div");
 o.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:99;display:flex;align-items:center;justify-content:center;padding:20px";
 o.innerHTML='<div class="c" style="max-width:380px;text-align:center;margin:0"><h2 style="font-size:1.2rem;color:var(--pk)">PERINGATAN 💢</h2><div>Sekarang sudah melebihi waktu pembelian, jika anda tetap order, order akan diproses besok pagi.<br><br>Terima kasih dan selamat malam🩷🥰</div><button style="width:100%;margin-top:12px">Faham</button></div>';
 o.querySelector("button").onclick=()=>o.remove();document.body.appendChild(o)}

function shop(){
app.innerHTML=`<img src="/logo.jpg" alt="WynStore" style="display:block;width:150px;height:150px;object-fit:cover;border-radius:50%;margin:16px auto 4px;border:4px solid var(--bg)"><h1>WynStore</h1><p style="text-align:center;margin:0" class="m"><b style="font-size:1.05rem">🎀TOPUP ROBUX🎀</b><br>Pembayaran Ringgit Sahaja<br><br>Topup robux via <b>USERNAME</b> sahaja. Pembayaran melalui QR DUITNOW atau QR TOUCH N GO dan segala jenis pembayaran yang support DUITNOW🩷</p>
<div class="c"><div class="r"><span class="b" id="openb"></span><span class="m">Stock: <b id="stk">${st.stock}</b> Robux</span></div><div style="margin-top:8px">Open - Close : <b id="hrs">${st.openTime?fmt(st.openTime)+" - "+fmt(st.closeTime):"..."}</b></div><div class="m" id="h24" style="display:none;margin-top:6px">Store akan open 24 jam tapi sekiranya anda place order diatas jam 12 malam. Order anda akan diproses besok pagi.</div><div class="m" style="margin-top:4px">Sebarang pertanyaan : Wyn <a href="https://wa.me/601126270494">01126270494</a></div></div>
<div class="c"><h2>🎀 Amount Robux</h2><div class="r"><button class="g" id="mn">−</button><input id="amt" type="number" min="10" step="1" inputmode="numeric" value="10"><button id="pl">+</button></div>
<div class="m">1 Robux - RM 0.039 / Min 10 robux<br>( Boleh custom ) Contoh : 11 , 125 , 189 , 1001</div><div class="e" id="ae"></div>
<h2 style="margin-top:12px">🎀 Code Promo</h2><div class="r"><input id="pc" placeholder="Code Promo"><button id="pa">APPLY</button></div><div id="pm" class="m"></div>
<div id="pshow" class="m"></div>
<div class="tot" id="tot"></div></div>
<div class="c"><h2>🎀 Customer Information</h2><input id="un" placeholder="Username @roblox" autocapitalize="off" autocomplete="off"><div id="av" class="m"></div><input id="ph" type="tel" placeholder="Number phone"></div>
<div class="c"><h2>🎀 Payment</h2><div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;text-align:center"><div><img src="/qr.jpg" alt="QR DuitNow" data-z="/qr.jpg" style="cursor:zoom-in"><div class="m">DuitNow</div></div><div><img src="/qr2.jpg" alt="QR Touch n Go" data-z="/qr2.jpg" style="cursor:zoom-in"><div class="m">Touch 'n Go</div></div></div><div class="m" style="text-align:center;margin-top:6px">Tekan gambar untuk besarkan</div></div>
<div class="c"><h2>🎀 Receipt Payment</h2><input id="rc" type="file" accept="image/*"><div class="m">Wajib upload resit untuk elak penipuan.</div></div>
<div class="c"><h2>🎀 Warning dan Policy Return</h2><div class="m">Sila baca sebelum membuat sebarang pembayaran 😊 Jika anda tidak membaca dan terus bayar itu tanda anda setuju dengan syarat kami.<br><br>• Sudah verfikasi wajah dan umur<br>• Semak transfer limit<br>• Acc select / kids harus ada parental control untuk terima robux anda.<br>• Jika anda beli lebih dari 500R, sila check limit Robux anda dahulu. Kami tidak akan dapat memproses jika akaun anda dalam keadaan limit.</div>
<div class="m" style="margin-top:10px"><b>🎀 Policy Return</b><br>• Jika kesalahan username datang daripada anda, kami tidak bertanggungjawab atas pulangan wang.<br>• Jika kesalahan daripada pihak kami, kami akan memulangkan sepenuhnya.</div>
<label class="r" style="margin-top:8px"><input type="checkbox" id="wk" style="flex:0 0 22px;width:22px"><span>Saya sudah baca &amp; faham</span></label></div>
<div class="e" id="er"></div><button id="go" style="width:100%;font-size:1.1rem">Place Order</button>
<button id="nw" class="g" style="width:100%;font-size:1.1rem;margin-top:8px;display:none">Create New Order</button>
<div id="stt"></div>
<div class="c"><h2>🎀 Check Your Order Here</h2><div class="m">Masukkan no invois, no phone atau username anda.</div><div class="r" style="margin-top:4px"><input id="ck" placeholder="No invois / No phone / Username" autocapitalize="off" autocomplete="off"><button id="ckb">Check</button></div><div id="ckr"></div></div>
<div class="c" id="pfc" style="display:none"><h2>🎀 Bukti jualan</h2><div id="pf" style="display:flex;gap:10px;overflow-x:auto;scroll-snap-type:x mandatory;-webkit-overflow-scrolling:touch;padding-bottom:8px"></div><div class="m" style="text-align:center">← geser untuk lihat lagi →</div></div>
<div class="c"><h2>🎀 Rating &amp; review</h2><div class="r"><input id="rt" type="number" min="1" max="5" value="5"><span class="m">Stars ⭐️ (1-5)</span></div><textarea id="rv" rows="2" placeholder="Tulis review"></textarea><input id="rp" type="file" accept="image/*"><div class="m">Gambar review (pilihan)</div><div class="e" id="re"></div><button id="rs">Hantar review</button><div id="rsum" class="m"></div><div id="rl"></div></div>
<div class="c"><h2>🎀 Quick Question</h2>
<details class="q"><summary>Adakah anda perlukan kata laluan saya?</summary><div class="m">Kami tidak memerlukan kata laluan anda. Proses kami hanya untuk pembelian via username sahaja.</div></details>
<details class="q"><summary>Kenapa Pengesahan 2 Langkah mesti dihidupkan?</summary><div class="m">Ia melindungi akaun anda, dan penjual memerlukannya untuk menghantar. Roblox juga mengehadkan jumlah Robux yang boleh diterima setiap hari dan bulan.</div></details>
<details class="q"><summary>Akaun saya bawah 16 tahun. Boleh saya tambah nilai?</summary><div class="m">Boleh, tetapi sesetengah akaun bawah 16 tahun perlu Kawalan Ibu Bapa dipautkan kepada ibu bapa sebelum boleh menerima Robux.</div></details>
<details class="q"><summary>Bagaimana jika Robux saya tidak sampai?</summary><div class="m">Screenshot robux transfer anda dan sila laporkan ke admin dalam masa 24jam, anda akan dibayar balik jika ia tidak dapat dihantar.</div></details>
<details class="q"><summary>Bagaimana saya semak pesanan saya?</summary><div class="m">Masukkan nombor invois, nama pengguna Roblox atau nombor WhatsApp anda.</div></details></div>
<p class="m" style="text-align:center">Terima kasih kerana menyokong dan percaya WynStore! 🎀</p>`;
document.querySelectorAll("[data-z]").forEach(i=>i.onclick=()=>zoom(i.dataset.z));
live();
every(async()=>{await loadState();if(!nShown&&st.open&&st.always&&isNight()){nShown=1;notice()}},10000);
const A=$("#amt"),tt=()=>{const n=+A.value;const ok=Number.isInteger(n)&&n>=10;$("#ae").textContent=ok?"":"Minimum 10 Robux (nombor bulat sahaja)";return ok?n:0};
let disc=0,code="";
const total=()=>{const n=tt();const p=price(n)*(1-disc/100);$("#tot").textContent="Jumlah: "+rm(n?Math.round(p*100)/100:0);return Math.round(p*100)/100};
A.oninput=total;$("#mn").onclick=()=>{A.value=Math.max(10,Math.floor(+A.value||0)-10);total()};$("#pl").onclick=()=>{A.value=Math.floor(+A.value||0)+10;total()};
$("#pa").onclick=async()=>{const k=$("#pc").value.trim().toUpperCase(),m=$("#pm");if(!k)return;
 try{const r=await api("promo","POST",{code:k});disc=+r.discount;code=r.code;m.className="m";m.textContent="Kod digunakan: diskaun "+disc+"%"}
 catch(e){disc=0;code="";m.className="e";m.textContent=e.message}total()};
total();
async function loadPromos(){const b=$("#pshow");if(!b)return;try{const L=await api("promos");
 b.innerHTML=L.length?'🎟️ Kod promo:<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px">'+L.map(x=>`<button class="g" data-pc="${esc(x.code)}" style="padding:6px 12px">${esc(x.code)} • ${+x.discount}%</button>`).join("")+"</div>":"";
 b.querySelectorAll("[data-pc]").forEach(x=>x.onclick=()=>{$("#pc").value=x.dataset.pc;$("#pa").onclick()})}catch(e){}}
every(loadPromos,30000);
let avOK=null,avT=null,avQ=0;
$("#un").oninput=()=>{clearTimeout(avT);const v=$("#un").value.trim().replace(/^@/,""),box=$("#av");avOK=null;const q=++avQ;
 if(v.length<3){box.innerHTML="";return}
 box.textContent="Mencari akaun...";
 avT=setTimeout(async()=>{try{const r=await api("avatar?u="+encodeURIComponent(v));if(q!==avQ)return;
  if(r.found){avOK=true;box.innerHTML=`<div class="r" style="gap:10px;justify-content:flex-start;margin-top:4px"><img src="${esc(r.img)}" alt="avatar" style="width:64px;height:64px;flex:0 0 64px;border-radius:50%;object-fit:cover"><div><b>${esc(r.displayName)}</b><br><span class="m">@${esc(r.name)} ✓ Pastikan ini akaun anda</span></div></div>`}
  else{avOK=false;box.innerHTML='<span class="e">Username tidak dijumpai.</span>'}
 }catch(e){if(q!==avQ)return;avOK=null;box.innerHTML='<span class="m">Tak dapat semak avatar sekarang.</span>'}},500)};
$("#go").onclick=async()=>{const er=$("#er");er.textContent="";const n=tt(),f=$("#rc").files[0];
 const un=$("#un").value.trim(),ph=$("#ph").value.trim();
 if(!st.open)return er.textContent="Maaf, kedai sedang tutup.";
 if(!n||!un||!ph)return er.textContent="Sila lengkapkan jumlah & maklumat.";
 if(avOK===false)return er.textContent="Username Roblox tidak dijumpai. Sila semak ejaan.";
 if(n>st.stock)return er.textContent="Stok tidak cukup.";
 if(!f)return er.textContent="Sila upload resit bayaran.";
 if(!$("#wk").checked)return er.textContent="Sila tick warning dahulu.";
 $("#go").disabled=true;
 try{const receipt=await shrink(f);
  const r=await api("order","POST",{username:un,phone:ph,robux:n,promo:code,receipt});
  try{localStorage.setItem("wyn_o",r.id)}catch(e){}track(r.id);loadState();
  addO(r.id);$("#nw").style.display="block";
  scrollTo(0,$("#stt").offsetTop)
 }catch(x){er.textContent=x.status?x.message:"Gagal hantar order. Cuba lagi.";$("#go").disabled=false}};
$("#nw").onclick=()=>{$("#amt").value=10;disc=0;code="";$("#pc").value="";$("#pm").textContent="";total();
 $("#rc").value="";$("#wk").checked=false;$("#er").textContent="";$("#go").disabled=false;$("#nw").style.display="none";scrollTo({top:0,behavior:"smooth"})};
const CM={Menunggu:"Sedang diproses admin (1 - 10 minit).",Diproses:"Sedang diproses admin (1 - 10 minit).",Limit:"Akaun anda limit. Sila hubungi admin atau hantar username lain.",Siap:"Robux telah berjaya dihantar 🎀",Ditolak:"Order ditolak. Sila chat admin."};
const doCheck=async()=>{const q=$("#ck").value.trim(),box=$("#ckr");
 if(q.length<3){box.innerHTML='<div class="e">Masukkan sekurang-kurangnya 3 aksara.</div>';return}
 $("#ckb").disabled=true;box.innerHTML='<div class="m">Mencari...</div>';
 try{const L=(await api("lookup?q="+encodeURIComponent(q))).map(o=>({...o,status:SS(o.status)}));
  box.innerHTML=L.length?L.map(o=>`<div class="row"><b>${esc(o.id.toUpperCase())}</b> <span class="b">${esc(o.status)}</span><div class="m">${o.robux} Robux • ${new Date(o.ts).toLocaleString("ms-MY",{timeZone:"Asia/Kuala_Lumpur",dateStyle:"medium",timeStyle:"short"})}</div><div class="m">${esc(CM[o.status]||"")}</div></div>`).join(""):'<div class="e" style="margin-top:6px">Tiada order dijumpai. Semak semula no invois / no phone / username.</div>'
 }catch(e){box.innerHTML='<div class="e">'+esc(e.status?e.message:"Gagal semak. Cuba lagi.")+'</div>'}
 $("#ckb").disabled=false};
$("#ckb").onclick=doCheck;$("#ck").onkeydown=e=>{if(e.key==="Enter")doCheck()};
{const a=OL();let lo="";try{lo=localStorage.getItem("wyn_o")||""}catch(e){}if(lo&&!a.includes(lo))a.push(lo);a.forEach(track)}
$("#rs").onclick=async()=>{const v=$("#rv").value.trim(),re=$("#re");re.textContent="";if(!v)return;
 $("#rs").disabled=true;
 try{const f=$("#rp").files[0];const photo=f?await shrink(f):"";
  let oid="";try{oid=localStorage.getItem("wyn_o")||""}catch(x){}
  await api("reviews","POST",{stars:+$("#rt").value||5,text:v,photo,order:oid});
  $("#rv").value="";$("#rp").value="";loadReviews()
 }catch(e){re.textContent=e.status?e.message:"Gagal hantar review. Cuba lagi."}
 $("#rs").disabled=false};
async function loadRating(){try{const r=await api("rating"),z=$("#rsum");if(z)z.textContent=r.count?("⭐ "+r.avg+" / 5 • "+r.count+" review"):"Belum ada review"}catch(x){}}
let rvAll=false,rvL=[];
function drawReviews(){const l=$("#rl");if(!l)return;const V=rvAll?rvL:rvL.slice(0,3);
 l.innerHTML=V.map(r=>`<div class="row"><b style="color:var(--pk)">${stars(r.stars)}</b>${r.name?` <span class="m">${esc(r.name)}</span>`:""}<br>${esc(r.text)}${r.hasPhoto?`<br><img loading="lazy" src="/api/review/${r.id}/photo" alt="gambar review" style="max-width:200px;margin-top:6px">`:""}</div>`).join("")+(rvL.length>3?`<button class="g" id="rvt" style="width:100%;margin-top:8px">${rvAll?"Tutup ▲":"Lihat semua review ("+rvL.length+") ▼"}</button>`:"");
 const t=$("#rvt");if(t)t.onclick=()=>{rvAll=!rvAll;drawReviews()}}
async function loadReviews(){loadRating();try{rvL=await api("reviews");drawReviews()}catch(e){}}
every(loadReviews,20000);
async function loadProofs(){try{const L=await api("proofs"),p=$("#pf");if(!p)return;$("#pfc").style.display=L.length?"":"none";p.innerHTML=L.map(r=>`<a href="/api/proof/${r.id}/photo" target="_blank" style="flex:0 0 auto;scroll-snap-align:start;text-decoration:none;color:inherit"><img loading="lazy" src="/api/proof/${r.id}/photo" alt="bukti jualan" style="height:300px;width:auto;max-width:none;display:block">${r.caption?`<div class="m" style="max-width:220px">${esc(r.caption)}</div>`:""}</a>`).join("")}catch(e){}}
every(loadProofs,60000);
}
function shrink(f,max,q){max=max||700;q=q||.6;return new Promise((ok,no)=>{const i=new Image;i.onload=()=>{const s=Math.min(1,max/Math.max(i.width,i.height)),c=document.createElement("canvas");c.width=i.width*s;c.height=i.height*s;c.getContext("2d").drawImage(i,0,0,c.width,c.height);ok(c.toDataURL("image/jpeg",q))};i.onerror=no;i.src=URL.createObjectURL(f)})}
function track(id){const box=$("#stt");if(!box)return;
 let card=box.querySelector('[data-id="'+id+'"]');
 if(!card){card=document.createElement("div");card.className="c";card.dataset.id=id;box.prepend(card)}
 if(tks[id])clearInterval(tks[id]);let lastS="";
 const msg={Diproses:"🎀 Terima kasih checkout dengan Wynstore. Order anda sedang diproses oleh admin. Proses mungkin mengambil masa 1 - 10 menit dan mengikut giliran.",Siap:"🎀 Proses penghantaran robux anda telah siap dan berjaya. Jangan lupa datang lagi dan rating review kita 🤭",Limit:"🎀 Maaf, Account roblox anda sedang limit, sila check kembali limit Robux harian anda. Jika masih limit dan ingin hantar ke account yang lain, sila isi username di bawah.",Ditolak:"🎀 Maaf, order anda ditolak. Sila chat admin untuk keterangan lebih lanjut."};
 const poll=async()=>{try{const o=await api("order/"+id);o.status=SS(o.status);if(o.status===lastS)return;lastS=o.status;
  const amt=(o.status==="Siap"||o.status==="Ditolak")?` <span class="m">${o.robux} Robux</span>`:"";
  card.innerHTML=`<h2>🎀 Status order</h2><span class="b">${esc(o.status)}</span>${amt}<div class="m" style="margin-top:6px">No invois: <b>${esc(id.toUpperCase())}</b></div><div style="margin-top:8px">${msg[o.status]||""}</div>${o.status==="Limit"?`<input class="nu" placeholder="Username Roblox (baru)"><div class="e ne"></div><button class="nb" style="width:100%">Hantar username</button>`:""}`;
  if(o.status==="Limit")card.querySelector(".nb").onclick=async()=>{const nb=card.querySelector(".nb"),ne=card.querySelector(".ne"),u=card.querySelector(".nu").value.trim();ne.textContent="";if(!u)return ne.textContent="Sila isi username.";
   nb.disabled=true;
   try{await api("order/"+id+"/username","POST",{username:u});lastS="";poll()}catch(x){ne.textContent=x.message||"Gagal. Cuba lagi.";nb.disabled=false}}
 }catch(e){if(e.status===404){clearInterval(tks[id]);card.remove();delO(id);try{if(localStorage.getItem("wyn_o")===id)localStorage.removeItem("wyn_o")}catch(x){}}}};
 poll();tks[id]=setInterval(poll,8000);timers.push(tks[id])}

/* ---------- ADMIN ---------- */
let D,sig="";
function login(){app.innerHTML=`<h1>Admin</h1><div class="c"><h2>🎀 Login</h2><input id="pw" type="password" placeholder="Password"><div class="e" id="le"></div><button id="lg" style="width:100%">Masuk</button></div>`;
 $("#lg").onclick=async()=>{try{const r=await api("admin/login","POST",{password:$("#pw").value});localStorage.setItem(TK,r.token);admin()}catch(e){$("#le").textContent=e.message}}}
function admin(){stopAll();if(!tok())return login();every(adm,15000)}
async function adm(){
 try{D=await api("admin/data")}catch(e){if(e.status===401){try{localStorage.removeItem(TK)}catch(x){}stopAll();login()}return}
 if(!$("#ords"))return draw();
 sal();
 const s=D.orders.map(o=>o.id+o.status).join();if(s!==sig){sig=s;ords()}}
function sal(){const s=D&&D.sales;if(!s||!$("#slrm"))return;$("#slrm").textContent=rm(s.rm);$("#slm").textContent=s.n+" order siap • "+s.rb+" Robux"}
async function act(p,m,d){try{await api(p,m,d);D=await api("admin/data");draw()}catch(e){alert(e.message)}}
function draw(){const c=D.config,nk=$("#nt")?$("#nt").value:null;sig=D.orders.map(o=>o.id+o.status).join();
 app.innerHTML=`<h1>Admin</h1><div class="r"><button class="g" id="lo">Log keluar</button></div>
<div style="display:flex;gap:10px;align-items:stretch"><div class="c" style="flex:1.2;margin:12px 0;min-width:0"><h2>🎀 Stok Robux</h2><input id="sk" type="number" min="0" value="${D.stock}"><button id="sks" style="width:100%;margin-top:4px">Simpan</button></div>
<div class="c" style="flex:1;margin:12px 0;min-width:0"><h2>🎀 Rekod jualan</h2><div class="tot" id="slrm"></div><div class="m" id="slm"></div><button class="g" id="slr" style="margin-top:8px;padding:6px 14px">Renew</button></div></div>
<div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px;align-items:stretch"><div class="c" style="margin:12px 0;min-width:0"><h2>🎀 Waktu operasi</h2><div class="m">Buka</div><input class="tm" id="o1" type="time" value="${esc(c.open)}"><div class="m">Tutup</div><input class="tm" id="o2" type="time" value="${esc(c.close)}"><label class="r" style="margin:8px 0"><input type="checkbox" id="cl" style="flex:0 0 22px;width:22px" ${c.closed?"checked":""}><span>Tutup kedai (paksa)</span></label><label class="r" style="margin:8px 0"><input type="checkbox" id="al" style="flex:0 0 22px;width:22px" ${c.always?"checked":""}><span>Open 24 jam</span></label><button id="cs" style="width:100%">Simpan</button><div class="m" id="cm" style="margin-top:6px"></div></div>
<div class="c" style="margin:12px 0;min-width:0;display:flex;flex-direction:column"><h2>🎀 Catatan</h2><textarea id="nt" placeholder="Tulis catatan..." style="flex:1;height:0;min-height:90px;resize:none">${esc(D.note||"")}</textarea><button id="nts" style="width:100%;margin-top:4px">Simpan</button><div class="m" id="ntm" style="margin-top:6px"></div></div></div>
<div class="c"><h2>🎀 Kod promo</h2>${D.promos.map(p=>`<div class="row r"><span>${esc(p.code)} • ${p.discount}%${p.expires?" • sampai "+esc(p.expires):""}${p.shown?" • 👁 dipaparkan":""}</span><button class="${p.shown?"g":""}" data-ps="${esc(p.code)}" data-sv="${p.shown?0:1}">${p.shown?"Sembunyi":"Paparkan"}</button><button class="g" data-pd="${esc(p.code)}">Padam</button></div>`).join("")}<input id="pn" placeholder="Kod"><div class="r"><input id="pd" type="number" placeholder="Diskaun %"><input id="pe" type="date"></div><button id="pad">Tambah promo</button></div>
<div class="c"><h2>🎀 Confirmed order</h2><div id="ords"></div></div>
<div class="c"><h2>🎀 Bukti jualan</h2><div style="display:flex;gap:10px;overflow-x:auto;scroll-snap-type:x mandatory;-webkit-overflow-scrolling:touch;padding-bottom:8px">${(D.proofs||[]).map(r=>`<div style="flex:0 0 auto;scroll-snap-align:start"><img loading="lazy" src="/api/proof/${r.id}/photo" alt="bukti" style="height:160px;width:auto;max-width:none;display:block">${r.caption?`<div class="m" style="max-width:140px">${esc(r.caption)}</div>`:""}<button class="g" data-xd="${r.id}" style="width:100%;margin-top:4px;padding:6px">Padam</button></div>`).join("")||'<div class="m">Tiada bukti.</div>'}</div><input id="xc" placeholder="Kapsyen (pilihan)"><input id="xf" type="file" accept="image/*" multiple><div class="e" id="xe"></div><button id="xa">Tambah bukti</button></div>
<div class="c"><h2>🎀 Review</h2>${D.reviews.map(r=>`<div class="row r"><span><b style="color:var(--pk)">${stars(r.stars)}</b>${r.name?` <span class="m">${esc(r.name)}</span>`:""} ${esc(r.text)}${r.hasPhoto?`<br><img loading="lazy" src="/api/review/${r.id}/photo" alt="gambar review" style="max-width:140px;margin-top:6px">`:""}</span><button class="g" data-rd="${r.id}">Padam</button></div>`).join("")||'<div class="m">Tiada review.</div>'}</div>`;
 if(nk!==null)$("#nt").value=nk;
 $("#lo").onclick=()=>{try{localStorage.removeItem(TK)}catch(e){}stopAll();login()};
 $("#sks").onclick=()=>act("admin/stock","POST",{left:+$("#sk").value});
 const saveCfg=async()=>{const m=$("#cm");if(!$("#o1").value||!$("#o2").value)return;m.className="m";m.textContent="Menyimpan...";
  try{await api("admin/config","POST",{open:$("#o1").value,close:$("#o2").value,closed:$("#cl").checked,always:$("#al").checked});D=await api("admin/data");const k=D.config;m.textContent="✓ Disimpan: "+(k.always?"Open 24 jam":k.open+" – "+k.close)+(k.closed?" (ditutup paksa)":"")}
  catch(e){m.className="e";m.textContent="Gagal simpan: "+e.message}};
 $("#cs").onclick=saveCfg;["o1","o2","cl"].forEach(i=>$("#"+i).onchange=saveCfg);
 $("#slr").onclick=()=>confirm("Renew rekod jualan jadi RM 0? Order tak dipadam.")&&act("admin/sales/renew","POST");
 $("#nts").onclick=async()=>{const m=$("#ntm"),v=$("#nt").value;m.className="m";m.textContent="Menyimpan...";
  try{await api("admin/note","POST",{text:v});D.note=v;m.textContent="✓ Disimpan"}catch(e){m.className="e";m.textContent="Gagal simpan: "+e.message}};
 $("#pad").onclick=()=>act("admin/promo","POST",{code:$("#pn").value,discount:+$("#pd").value,expires:$("#pe").value});
 document.querySelectorAll("[data-ps]").forEach(b=>b.onclick=()=>act("admin/promo-show","POST",{code:b.dataset.ps,shown:+b.dataset.sv===1}));
 document.querySelectorAll("[data-pd]").forEach(b=>b.onclick=()=>confirm("Padam kod "+b.dataset.pd+"?")&&act("admin/promo/"+encodeURIComponent(b.dataset.pd),"DELETE"));
 $("#xa").onclick=async()=>{const fs=[...$("#xf").files],e=$("#xe"),b=$("#xa"),cap=$("#xc").value;e.textContent="";if(!fs.length)return e.textContent="Pilih gambar dahulu.";b.disabled=true;
  let ok=0;
  for(const f of fs){b.textContent="Upload "+(ok+1)+"/"+fs.length+"...";
   try{await api("admin/proof","POST",{caption:cap,photo:await shrink(f,900,.7)});ok++}catch(x){e.textContent="Gagal upload gambar "+(ok+1)+": "+(x.message||"")+". "+ok+" berjaya.";break}}
  try{D=await api("admin/data")}catch(x){}
  if(ok===fs.length)draw();else{b.disabled=false;b.textContent="Tambah bukti"}};
 document.querySelectorAll("[data-xd]").forEach(b=>b.onclick=()=>confirm("Padam bukti ni?")&&act("admin/proof/"+b.dataset.xd,"DELETE"));
 document.querySelectorAll("[data-rd]").forEach(b=>b.onclick=()=>confirm("Padam review ni?")&&act("admin/review/"+b.dataset.rd,"DELETE"));
 ords();sal()}
function ords(){
 const bt=(o,s)=>`<button class="${SS(o.status)===s?"":"g"}" data-o="${o.id}" data-s="${s}">${s}</button>`;
 $("#ords").innerHTML=D.orders.map(o=>`<div class="row"><b>${esc(o.username)} • ${o.robux} R • ${rm(o.total)}</b>
<div class="m">${esc(o.phone)} • ${new Date(o.ts).toLocaleString("ms-MY",{timeZone:"Asia/Kuala_Lumpur"})}${o.promo?" • "+esc(o.promo):""}</div>
<details data-r="${o.id}"><summary class="m">Lihat resit</summary><div></div></details>
<div style="display:flex;gap:8px;margin-top:6px">${bt(o,"Diproses")}${bt(o,"Siap")}</div>
<div style="display:flex;gap:8px;margin-top:8px">${bt(o,"Limit")}${bt(o,"Ditolak")}<button class="g" data-od="${o.id}">🗑 Padam</button></div></div>`).join("")||'<div class="m">Tiada order.</div>';
 document.querySelectorAll("[data-s]").forEach(b=>b.onclick=()=>act("admin/order/"+b.dataset.o+"/status","POST",{status:b.dataset.s}));
 document.querySelectorAll("[data-od]").forEach(b=>b.onclick=()=>confirm("Padam order ni? Stok dipulangkan kecuali status Siap.")&&act("admin/order/"+b.dataset.od,"DELETE"));
 document.querySelectorAll("details[data-r]").forEach(d=>d.ontoggle=async()=>{if(!d.open||d.dataset.l)return;d.dataset.l=1;
  try{const r=await fetch("/api/admin/receipt/"+d.dataset.r,{headers:{authorization:"Bearer "+tok()}});d.querySelector("div").innerHTML=`<img src="${URL.createObjectURL(await r.blob())}" alt="resit">`}catch(e){d.querySelector("div").textContent="Gagal load resit"}})}

route();

/* La 'Skina · menu (sin scripts en línea: compatible con CSP estricta) */
(function(){
  const {api,$,$$,esc,money,optText,toast,sheet,closeSheet}=SK;
  const qs=new URLSearchParams(location.search);
  const MESA=(qs.get("mesa")||((location.hash.match(/^#mesa-([\w-]+)/)||[])[1])||"").slice(0,12);
  const ORDER_KEY="laskina_mi_pedido";
  const CART_KEY="laskina_carrito";
  let products=[],cart=[],activeCat=null,poll=null;
  try{cart=JSON.parse(sessionStorage.getItem(CART_KEY))||[]}catch(e){cart=[]}
  const saveCart=()=>{try{sessionStorage.setItem(CART_KEY,JSON.stringify(cart))}catch(e){}};
  if(MESA)$("#mesaTag").textContent="Mesa "+MESA;

  const cartCount=()=>cart.reduce((s,l)=>s+l.qty,0);
  const unitOf=l=>{const p=products.find(x=>x.id===l.product_id);return p&&p.price!=null?SK.priceFor(p,l.options,true).unit:0};
  const lineTotal=l=>unitOf(l)*l.qty;
  const cartTotal=()=>cart.reduce((s,l)=>s+lineTotal(l),0);

  async function start(){
    await api.init();
    const mine=readMine();
    if(mine){ const st=await api.orders.status(mine.id,mine.token).catch(()=>null);
      if(st&&st.status!=="entregado"&&st.status!=="cancelado"){ showStatus(mine,st); return; } }
    await loadMenu();
  }
  function readMine(){try{return JSON.parse(localStorage.getItem(ORDER_KEY))}catch(e){return null}}

  async function loadMenu(){
    clearInterval(poll);
    products=await api.products.list();
    cart=cart.filter(l=>{const p=products.find(x=>x.id===l.product_id);if(!p||p.price==null||p.sold_out)return false;try{SK.priceFor(p,l.options);return true}catch(e){return false}});saveCart();
    renderMenu();
  }

  function renderMenu(){
    const cats=[...new Set(products.map(p=>p.category))];
    activeCat=activeCat||cats[0];
    $("#app").innerHTML=`
      <div class="hero"><div><h1>Haz tu pedido</h1><p>Elige, envía y te avisamos cuando esté listo. Pagas en caja.</p></div></div>
      <nav class="cats" id="cats">${cats.map(c=>`<button class="chip${c===activeCat?" on":""}" data-cat="${esc(c)}">${esc(c)}</button>`).join("")}</nav>
      ${cats.map(c=>`<section class="sec" id="cat-${slug(c)}"><h2>${esc(c)}</h2>${products.filter(p=>p.category===c).map(prodRow).join("")}</section>`).join("")}
      <div class="spacer"></div>
      <div class="bar" id="bar"></div>`;
    $$("#cats .chip").forEach(b=>b.onclick=()=>{activeCat=b.dataset.cat;$$("#cats .chip").forEach(x=>x.classList.toggle("on",x===b));document.getElementById("cat-"+slug(activeCat)).scrollIntoView({behavior:"smooth"})});
    $$(".prod[data-id]").forEach(b=>b.onclick=()=>openProduct(+b.dataset.id));
    renderBar();
  }
  const slug=s=>s.normalize("NFD").replace(/[^\w]+/g,"-").toLowerCase();
  function prodRow(p){
    const n=cart.filter(l=>l.product_id===p.id).reduce((s,l)=>s+l.qty,0);
    const ph=p.image?`<div class="ph"><img src="${esc(p.image)}" alt="" loading="lazy" decoding="async">${p.price==null?"":'<span class="add" aria-hidden="true">+</span>'}</div>`:(p.price==null?"":'<span class="add" aria-hidden="true">+</span>');
    const bd=p.badge?`<span class="ptag">${esc(p.badge)}</span>`:"";
    if(p.price==null||p.sold_out) return `<div class="prod off"><div class="info"><div class="name">${esc(p.name)}</div><div class="desc">${esc(p.description)}</div><div class="price">${p.sold_out?"Agotado por hoy":"Pregunta el precio en caja"}</div></div>${p.image?`<div class="ph"><img src="${esc(p.image)}" alt="" loading="lazy" decoding="async"></div>`:""}</div>`;
    return `<button class="prod" data-id="${p.id}"><div class="info">${bd}<div class="name">${esc(p.name)}</div>${p.description?`<div class="desc">${esc(p.description)}</div>`:""}<div class="price num">${money(p.price)}</div>${n?`<div class="incart">${n} en tu pedido</div>`:""}</div>${ph}</button>`;
  }
  function renderBar(){
    const n=cartCount(),bar=$("#bar"); if(!bar)return;
    bar.innerHTML=n?`<button class="btn primary lg" id="openCart"><span>Ver pedido · ${n}</span><span class="num">${money(cartTotal())}</span></button>`:"";
    if(n)$("#openCart").onclick=openCart;
  }

  function openProduct(id){
    const p=products.find(x=>x.id===id); if(!p)return;
    const sel=SK.defaultSel(p); let qty=1;
    const s=sheet(`
      ${p.image?`<div class="shero"><img id="pimg" src="${esc(SK.imgFor(p,sel))}" alt="${esc(p.name)}"><button class="x" aria-label="Cerrar" id="cx">×</button></div>`:""}
      <div class="sheet-head"><div class="grow"><h2>${esc(p.name)}</h2><p class="muted" style="margin-top:4px;font-size:14px">${esc(p.description)}</p></div>${p.image?"":'<button class="x" aria-label="Cerrar" id="cx">×</button>'}</div>
      ${SK.optionsHTML(p,sel)}
      <p class="err" id="perr" hidden></p>
      <label class="f" style="margin-top:16px">Indicaciones (opcional)<input class="in" id="pnote" maxlength="140" placeholder="Ej. sin cebolla"></label>
      <div class="row" style="margin-top:18px;justify-content:space-between"><div class="qty"><button id="qm" aria-label="Menos">−</button><span id="qv">1</span><button id="qp" aria-label="Más">+</button></div>
      <button class="btn primary lg" id="addBtn" style="flex:1;margin-left:12px">Agregar · <span class="num" id="addTot">${money(p.price)}</span></button></div>`);
    $("#cx",s).onclick=closeSheet;
    const upd=()=>{$("#qv",s).textContent=qty;$("#addTot",s).textContent=money(SK.priceFor(p,sel,true).unit*qty);$("#perr",s).hidden=true};
    SK.bindOptions(s,p,sel,()=>{const im=$("#pimg",s),src=SK.imgFor(p,sel);if(im&&src&&im.getAttribute("src")!==src)im.src=src;upd()});
    $("#qm",s).onclick=()=>{qty=Math.max(1,qty-1);upd()};
    $("#qp",s).onclick=()=>{qty=Math.min(20,qty+1);upd()};
    $("#addBtn",s).onclick=()=>{
      const note=$("#pnote",s).value.trim();
      let r;try{r=SK.priceFor(p,sel)}catch(e){const er=$("#perr",s);er.hidden=false;er.textContent=e.message;return}
      const same=cart.find(l=>l.product_id===p.id&&JSON.stringify(l.options)===JSON.stringify(r.options)&&l.note===note);
      if(same)same.qty=Math.min(20,same.qty+qty);else cart.push({product_id:p.id,qty,options:r.options,note});
      saveCart();closeSheet();renderMenu();toast("Agregado a tu pedido");
    };
  }

  function openCart(){
    const prof=(()=>{try{return JSON.parse(localStorage.getItem("laskina_cliente"))||{}}catch(e){return{}}})();
    let modo=MESA?"aqui":({aqui:1,llevar:1,domicilio:1}[prof.modo]?prof.modo:(prof.modo==="recoger"?"llevar":"aqui"));
    const s=sheet(`
      <div class="sheet-head"><div class="grow"><h2>Tu pedido</h2></div><button class="x" aria-label="Cerrar" id="cx">×</button></div>
      <div id="lines"></div>
      <div class="totalrow"><span>Total</span><span class="num" id="ctot"></span></div>
      <p class="muted" style="font-size:13px;margin-bottom:16px"><span id="payHint">Pagas en caja al recoger o al final.</span></p>
      <div class="stack">
        <label class="f">Tu nombre<input class="in" id="cname" maxlength="40" autocomplete="given-name" value="${esc(prof.nombre||"")}" placeholder="Para llamarte cuando esté listo"></label>
        <div class="seg" id="cmodo"><button data-m="aqui">Comer aquí</button><button data-m="llevar">Para llevar</button><button data-m="domicilio">Servicio a domicilio</button></div>
        <p class="muted" id="modoHint" style="font-size:13px;margin-top:-4px"></p>
        <div class="stack" id="domF" hidden><label class="f">Dirección de entrega<input class="in" id="cdir" maxlength="140" autocomplete="street-address" value="${esc(prof.dir||"")}" placeholder="Calle, número, colonia y referencia"></label><label class="f">Teléfono<input class="in" id="ctel" maxlength="15" type="tel" inputmode="tel" autocomplete="tel" value="${esc(prof.tel||"")}" placeholder="Para avisarte cuando vamos"></label></div>
        <label class="f" id="mesaF">Mesa (opcional)<input class="in" id="cmesa" maxlength="12" value="${esc(MESA)}" inputmode="numeric"></label>
        <label class="f">Notas para cocina (opcional)<input class="in" id="cnotas" maxlength="240"></label>
        <p class="err" id="cerr" hidden></p>
        <button class="btn primary lg block" id="send">Enviar pedido</button>
      </div>`);
    $("#cx",s).onclick=closeSheet;
    const setModo=m=>{modo=m;s.querySelectorAll("#cmodo button").forEach(b=>b.classList.toggle("on",b.dataset.m===m));$("#mesaF",s).hidden=m!=="aqui";$("#domF",s).hidden=m!=="domicilio";$("#payHint",s).textContent=m==="domicilio"?"Pagas al recibir tu pedido.":"Pagas en caja al recoger o al final.";$("#modoHint",s).textContent={aqui:"Te lo llevamos o te llamamos por tu nombre.",llevar:"Lo preparamos para llevar; espéralo en el local.",domicilio:"Te lo llevamos a tu casa. Escribe tu dirección y teléfono."}[m]};
    s.querySelectorAll("#cmodo button").forEach(b=>b.onclick=()=>setModo(b.dataset.m));setModo(modo);
    const draw=()=>{
      if(!cart.length){closeSheet();renderMenu();return}
      $("#lines",s).innerHTML=cart.map((l,i)=>{const p=products.find(x=>x.id===l.product_id);const sub=[optText(l.options),l.note].filter(Boolean).join(" · ");
        const th=SK.imgFor(p,l.options);return `<div class="line">${th?`<img class="th" src="${esc(th)}" alt="">`:""}<div class="grow"><div style="font-weight:800">${esc(p.name)}</div>${sub?`<div class="sub">${esc(sub)}</div>`:""}<div class="sub num">${money(unitOf(l))} c/u</div></div>
        <div style="display:grid;gap:6px;justify-items:end"><div class="qty"><button data-dec="${i}">−</button><span>${l.qty}</span><button data-inc="${i}">+</button></div><span class="num" style="font-weight:800">${money(lineTotal(l))}</span></div></div>`}).join("");
      $("#ctot",s).textContent=money(cartTotal());
      s.querySelectorAll("[data-dec]").forEach(b=>b.onclick=()=>{const l=cart[+b.dataset.dec];l.qty--;if(l.qty<1)cart.splice(+b.dataset.dec,1);saveCart();draw()});
      s.querySelectorAll("[data-inc]").forEach(b=>b.onclick=()=>{const l=cart[+b.dataset.inc];l.qty=Math.min(20,l.qty+1);saveCart();draw()});
    };
    draw();
    $("#send",s).onclick=async()=>{
      const nombre=$("#cname",s).value.trim(),err=$("#cerr",s);err.hidden=true;
      if(!nombre){err.hidden=false;err.textContent="Escribe tu nombre para llamarte.";$("#cname",s).focus();return}
      const dir=$("#cdir",s).value.trim(),tel=$("#ctel",s).value.trim();
      if(modo==="domicilio"&&!dir){err.hidden=false;err.textContent="Escribe la dirección de entrega.";$("#cdir",s).focus();return}
      if(modo==="domicilio"&&tel.replace(/\D/g,"").length<8){err.hidden=false;err.textContent="Escribe un teléfono para contactarte.";$("#ctel",s).focus();return}
      const nota=$("#cnotas",s).value.trim();
      const notas=modo==="domicilio"?["Domicilio: "+dir,"Tel: "+tel,nota].filter(Boolean).join(" · ").slice(0,240):nota;
      const btn=$("#send",s);btn.disabled=true;btn.textContent="Enviando…";
      try{
        const r=await api.orders.create({items:cart,nombre,modo,mesa:modo==="aqui"?$("#cmesa",s).value.trim():"",notas,canal:"qr"});
        try{localStorage.setItem("laskina_cliente",JSON.stringify({nombre,modo,dir:modo==="domicilio"?dir:(prof.dir||""),tel:modo==="domicilio"?tel:(prof.tel||"")}));localStorage.setItem(ORDER_KEY,JSON.stringify({id:r.id,token:r.token,folio:r.folio}))}catch(e){}
        cart=[];saveCart();closeSheet();
        showStatus({id:r.id,token:r.token,folio:r.folio},{folio:r.folio,status:"nuevo",total:r.total});
      }catch(x){err.hidden=false;err.textContent=x.message||"No se pudo enviar. Intenta de nuevo.";btn.disabled=false;btn.textContent="Enviar pedido"}
    };
  }

  function showStatus(mine,st){
    const draw=st=>{
      const s=st.status;
      const idx={nuevo:1,preparado:2,entregado:3,cancelado:0}[s]||1;
      const msg={nuevo:"Tu pedido está en cocina.",preparado:"¡Tu pedido está listo!",entregado:"Pedido entregado. ¡Buen provecho!",cancelado:"Este pedido se canceló. Pregunta en caja."}[s];
      $("#app").innerHTML=`<div class="status">
        <p class="muted" style="font-weight:800;letter-spacing:.08em;text-transform:uppercase;font-size:12px">Tu folio</p>
        <div class="folio num">#${st.folio}</div>
        <h1>${msg}</h1>
        ${s!=="cancelado"?`<div class="steps"><div class="on">Recibido</div><div class="${idx>=1?"on":""}">En cocina</div><div class="${idx>=2?"on":""}">Listo</div></div>`:""}
        <div class="note">Total: <b class="num" style="color:var(--ink)">${money(st.total)}</b> · pagas en caja. Esta pantalla se actualiza sola.</div>
        <button class="btn lg" id="again" style="margin-top:8px">Hacer otro pedido</button>
      </div>`;
      $("#again").onclick=()=>{clearInterval(poll);if(s==="entregado"||s==="cancelado")localStorage.removeItem(ORDER_KEY);loadMenu()};
    };
    draw(st);
    clearInterval(poll);
    let last=st.status;
    poll=setInterval(async()=>{const n=await api.orders.status(mine.id,mine.token).catch(()=>null);if(n&&n.status!==last){last=n.status;draw(n);if(n.status==="preparado"&&navigator.vibrate)navigator.vibrate([200,100,200]);}},6000);
  }

  start().catch(e=>{$("#app").innerHTML=`<p class="empty">${esc(e.message)}</p>`});
})();

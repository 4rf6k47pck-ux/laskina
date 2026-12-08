/* La 'Skina · caja (sin scripts en línea: compatible con CSP estricta) */
(function(){
  const {api,$,$$,esc,money,hm,dayKey,prettyDay,minsAgo,optText,toast,sheet,closeSheet,ask,beep}=SK;
  const METH={efectivo:"Efectivo",tarjeta:"Tarjeta",transferencia:"Transferencia"};
  const ST={nuevo:"En cocina",preparado:"Listo",entregado:"Entregado",cancelado:"Cancelado"};
  const EXP_CATS=["Insumos","Gas","Servicios","Sueldos","Renta","Limpieza","Otros"];
  let view="pedidos",orders=[],products=[],seen=null,soundOn=false;
  let ticket=[],tk={nombre:"",modo:"aqui",mesa:"",notas:""},posCat=null,posQ="";

  const num=v=>{const n=parseFloat(String(v).replace(/[^0-9.]/g,""));return isFinite(n)?n:0};
  const where=o=>SK.MODES[SK.MODE_OF(o.mode)].label+(SK.MODE_OF(o.mode)==="aqui"&&o.table_label?" · Mesa "+esc(o.table_label):"");
  const itemsShort=o=>o.items.map(i=>i.qty+"× "+i.name).join(", ");
  const n0=v=>(+v||0);

  async function start(){
    await api.init();
    if(api.demo){const t=document.createElement("span");t.className="demo-tag";t.textContent=api.cloud?"Prueba en línea":"Demo";$(".top .title").after(t)}
    await SK.requireStaff(["caja"],$("#app"));
    // [8.5] Caja ve dinero y datos del negocio: se cierra sola tras inactividad
    if(!api.demo)SK.idleGuard(SK.CFG.cajaInactividadMin==null?240:+SK.CFG.cajaInactividadMin,async()=>{try{await api.auth.signOut()}catch(e){}location.reload()});
    $("#tabs").hidden=false;
    $("#out").onclick=async()=>{await api.auth.signOut();location.reload()};
    $("#sound").onclick=()=>{soundOn=!soundOn;$("#sound").textContent=soundOn?"Sonido activado":"Activar sonido";$("#sound").classList.toggle("dark",soundOn);if(soundOn)beep()};
    $$("#tabs button").forEach(b=>b.onclick=()=>go(b.dataset.v));
    products=await api.products.list(true);
    await loadOrders();
    api.orders.subscribe(async()=>{await loadOrders();if(view==="pedidos")render()});
    setInterval(()=>{$("#clock").textContent=hm(Date.now());if(view==="pedidos")render()},30000);
    $("#clock").textContent=hm(Date.now());
    render();
  }
  function go(v){view=v;$$("#tabs button").forEach(b=>b.classList.toggle("on",b.dataset.v===v));window.scrollTo(0,0);render()}
  async function loadOrders(){
    try{orders=await api.orders.list({from:dayKey(Date.now()-86400000)});$("#live").classList.remove("off")}
    catch(e){$("#live").classList.add("off");toast(e.message,"bad");return}
    const ids=new Set(orders.filter(o=>o.status==="nuevo").map(o=>o.id));
    if(seen&&[...ids].some(id=>!seen.has(id))&&soundOn)beep();
    seen=ids;
    const open=orders.filter(o=>o.status==="nuevo"||o.status==="preparado").length;
    $("#cntPed").hidden=!open;$("#cntPed").textContent=open;
  }
  const render=()=>({pedidos:vPedidos,nuevo:vNuevo,productos:vProductos,inventario:vInventario,gastos:vGastos,corte:vCorte,historial:vHistorial,actividad:vActividad})[view]();

  // ======================= PEDIDOS =======================
  function vPedidos(){
    const today=dayKey(),td=orders.filter(o=>o.business_day===today&&o.status!=="cancelado");
    const sales=td.filter(o=>o.paid).reduce((s,o)=>s+n0(o.total),0);
    const live=orders.filter(o=>o.status!=="cancelado");
    const unpaid=live.filter(o=>!o.paid);
    const cocina=orders.filter(o=>o.status==="nuevo").sort((a,b)=>a.id-b.id);
    const listos=orders.filter(o=>o.status==="preparado").sort((a,b)=>a.id-b.id);
    const porCobrar=orders.filter(o=>o.status==="entregado"&&!o.paid).sort((a,b)=>a.id-b.id);
    $("#app").innerHTML=`<div class="view">
      <div class="kpis">
        <div class="kpi"><span>Ventas cobradas hoy</span><b class="num">${money(sales)}</b></div>
        <div class="kpi"><span>Pedidos hoy</span><b class="num">${td.length}</b></div>
        <div class="kpi"><span>Por cobrar</span><b class="num">${money(unpaid.reduce((s,o)=>s+n0(o.total),0))}</b></div>
        <div class="kpi"><span>En cocina</span><b class="num">${cocina.length}</b></div>
      </div>
      <div class="cols">
        ${col("En cocina",cocina,"Los pedidos del menú QR y de caja llegan aquí y a cocina al mismo tiempo.")}
        ${col("Listos para entregar",listos,"Cuando cocina marca un pedido como listo, aparece aquí.")}
        ${col("Entregados sin cobrar",porCobrar,"Nada pendiente de cobro.")}
      </div></div>`;
    $$(".oc").forEach(c=>c.onclick=e=>{if(e.target.closest("button"))return;detail(+c.dataset.id)});
    $$("[data-cobrar]").forEach(b=>b.onclick=()=>cobrar(+b.dataset.cobrar));
    $$("[data-entregar]").forEach(b=>b.onclick=()=>entregar(+b.dataset.entregar));
  }
  function col(title,list,emptyMsg){
    return `<section class="col"><h2>${title} <span class="n">${list.length}</span></h2>${list.length?list.map(oc).join(""):`<div class="colempty">${emptyMsg}</div>`}</section>`;
  }
  function oc(o){
    const m=minsAgo(o.created_at);
    return `<article class="oc mb-${SK.MODE_OF(o.mode)}" data-id="${o.id}">
      <div class="r1"><span class="f num">#${o.folio}</span><span class="nm">${esc(o.customer_name||"Mostrador")}</span><span class="tot num">${money(o.total)}</span></div>
      <div class="meta">${SK.modeChip(o)} ${o.channel==="qr"?"QR":"Caja"} · ${hm(o.created_at)} (${m} min)</div>
      <div class="meta">${esc(itemsShort(o))}</div>
      <div class="acts">${o.paid?`<span class="badge ok">Pagado · ${METH[o.payment_method]||""}</span>`:`<button class="btn sm" data-cobrar="${o.id}">Cobrar</button>`}${o.status==="preparado"?`<button class="btn sm primary" data-entregar="${o.id}">Entregar</button>`:""}</div>
    </article>`;
  }
  const byId=id=>orders.find(o=>o.id===id);

  function detail(id){
    const o=byId(id);if(!o)return;
    const s=sheet(`
      <div class="sheet-head"><div class="grow"><h2>#${o.folio} · ${esc(o.customer_name||"Mostrador")}</h2><p class="muted" style="font-size:13px;margin-top:6px">${SK.modeChip(o)} ${o.channel==="qr"?"Menú QR":"Caja"} · ${hm(o.created_at)} · <b>${ST[o.status]}</b></p></div><button class="x" id="cx">×</button></div>
      <ul class="dl">${o.items.map(i=>`<li><span class="num" style="font-weight:800">${i.qty}×</span><span class="grow"><b>${esc(i.name)}</b>${optText(i.options)?`<span class="sub">${esc(optText(i.options))}</span>`:""}${i.note?`<span class="sub">→ ${esc(i.note)}</span>`:""}</span><span class="num">${money(i.unit_price*i.qty)}</span></li>`).join("")}</ul>
      ${o.notes?`<p style="margin-top:10px;font-size:14px"><b>Nota:</b> ${esc(o.notes)}</p>`:""}
      <div class="sum" style="margin:14px 0"><span>Total</span><span class="num">${money(o.total)}</span></div>
      <p class="muted" style="font-size:13px;margin-bottom:14px">${o.paid?`Pagado con ${METH[o.payment_method]||""} a las ${hm(o.paid_at)}${o.cash_received?` · recibió ${money(o.cash_received)}`:""}`:"Sin cobrar"}${o.cancel_reason?` · Cancelado: ${esc(o.cancel_reason)}`:""}</p>
      <div class="row" style="flex-wrap:wrap">
        ${!o.paid&&o.status!=="cancelado"?`<button class="btn primary" id="dCobrar">Cobrar</button>`:""}
        ${o.status==="nuevo"?`<button class="btn" id="dListo">Marcar listo</button>`:""}
        ${o.status==="preparado"?`<button class="btn" id="dEntregar">Entregar</button>`:""}
        ${o.status==="entregado"?`<button class="btn" id="dReabrir">Regresar a listos</button>`:""}
        <span class="grow" style="flex:1"></span>
        ${o.status!=="cancelado"&&o.status!=="entregado"?`<button class="btn ghost danger" id="dCancel">Cancelar pedido</button>`:""}
      </div>`);
    $("#cx",s).onclick=closeSheet;
    const b=(sel,fn)=>{const e=$(sel,s);if(e)e.onclick=fn};
    b("#dCobrar",()=>cobrar(id));
    b("#dListo",async()=>{await act(()=>api.orders.markPrepared(id,true));closeSheet()});
    b("#dEntregar",()=>{closeSheet();entregar(id)});
    b("#dReabrir",async()=>{await act(()=>api.orders.update(id,{status:"preparado",delivered_at:null}));closeSheet()});
    b("#dCancel",async()=>{const r=await ask("¿Cancelar el pedido #"+o.folio+"?",{input:"Motivo (opcional)",ok:"Cancelar pedido",danger:true});if(r===null)return;await act(()=>api.orders.update(id,{status:"cancelado",cancel_reason:r.slice(0,140)}));closeSheet();toast("Pedido cancelado")});
  }
  async function act(fn){try{await fn();await loadOrders();render()}catch(e){toast(e.message,"bad")}}
  async function entregar(id){
    const o=byId(id);
    await act(()=>api.orders.update(id,{status:"entregado",delivered_at:new Date().toISOString()}));
    toast(o&&!o.paid?"Entregado · queda pendiente de cobro":"Pedido entregado");
  }

  function cobrar(id,after){
    const o=byId(id);if(!o)return;
    let m="efectivo";
    const total=n0(o.total);
    const quick=[...new Set([total,Math.ceil(total/50)*50,Math.ceil(total/100)*100,Math.ceil(total/200)*200,500])].filter(v=>v>=total).slice(0,4);
    const s=sheet(`
      <div class="sheet-head"><div class="grow"><h2>Cobrar #${o.folio}</h2><p class="muted" style="font-size:13px;margin-top:4px">${esc(o.customer_name||"Mostrador")}</p></div><button class="x" id="cx">×</button></div>
      <div class="sum" style="margin-bottom:14px"><span>Total</span><span class="num">${money(total)}</span></div>
      <div class="stack">
        <div class="seg" id="meth">${Object.entries(METH).map(([k,v])=>`<button data-m="${k}">${v}</button>`).join("")}</div>
        <div id="cashBox" class="stack">
          <label class="f">Recibido<input class="in num" id="rec" inputmode="decimal" placeholder="${money(total)}" autofocus></label>
          <div class="quick">${quick.map(v=>`<button class="btn sm" data-q="${v}">${money(v)}</button>`).join("")}</div>
          <div class="change" id="chg"></div>
        </div>
        <button class="btn primary lg block" id="ok">Confirmar cobro</button>
        ${o.status==="preparado"?`<button class="btn lg block" id="okE">Cobrar y entregar</button>`:""}
      </div>`);
    $("#cx",s).onclick=closeSheet;
    const setM=k=>{m=k;s.querySelectorAll("#meth button").forEach(b=>b.classList.toggle("on",b.dataset.m===k));$("#cashBox",s).hidden=k!=="efectivo";calc()};
    const calc=()=>{const r=num($("#rec",s).value);const c=$("#chg",s);if(m!=="efectivo"||!$("#rec",s).value){c.textContent="";return}c.textContent=r>=total?"Cambio: "+money(r-total):"Faltan "+money(total-r);c.style.color=r>=total?"var(--ink)":"var(--danger)"};
    s.querySelectorAll("#meth button").forEach(b=>b.onclick=()=>setM(b.dataset.m));
    s.querySelectorAll("[data-q]").forEach(b=>b.onclick=()=>{$("#rec",s).value=b.dataset.q;calc()});
    $("#rec",s).oninput=calc;setM("efectivo");
    const confirm=async deliver=>{
      const r=num($("#rec",s).value);
      if(m==="efectivo"&&$("#rec",s).value&&r<total){toast("El monto recibido es menor al total","bad");return}
      const patch={paid:true,payment_method:m,paid_at:new Date().toISOString(),cash_received:m==="efectivo"&&r?r:null};
      if(deliver){patch.status="entregado";patch.delivered_at=new Date().toISOString()}
      closeSheet();await act(()=>api.orders.update(id,patch));
      toast(m==="efectivo"&&r>total?"Cobrado · cambio "+money(r-total):"Cobrado");
      if(after)after();
    };
    $("#ok",s).onclick=()=>confirm(false);
    const e=$("#okE",s);if(e)e.onclick=()=>confirm(true);
  }

  // ======================= NUEVO PEDIDO (mostrador) =======================
  function vNuevo(){
    const act=products.filter(p=>p.active);
    const cats=[...new Set(act.map(p=>p.category))];
    posCat=posCat||cats[0];
    $("#app").innerHTML=`<div class="view"><div class="pos">
      <section>
        <div class="row" style="flex-wrap:wrap"><div class="chips" id="pcats">${cats.map(c=>`<button class="chip${c===posCat&&!posQ?" on":""}" data-c="${esc(c)}">${esc(c)}</button>`).join("")}</div></div>
        <input class="in" id="pq" type="search" placeholder="Buscar producto…" value="${esc(posQ)}" style="margin-top:12px;max-width:360px">
        <div class="pgrid" id="pgrid"></div>
      </section>
      <aside class="ticket"><div class="pad" style="padding-bottom:6px"><h2>Ticket</h2></div><div class="tl" id="tl"></div>
        <div class="tf">
          <div class="grid2"><label class="f">Cliente<input class="in" id="tName" maxlength="40" placeholder="Opcional" value="${esc(tk.nombre)}"></label><label class="f">Mesa<input class="in" id="tMesa" maxlength="12" value="${esc(tk.mesa)}"></label></div>
          <div class="seg" id="tModo"><button data-m="aqui"><span class="sw" style="background:var(--m-aqui)"></span>Aquí</button><button data-m="llevar"><span class="sw" style="background:var(--m-llevar)"></span>Llevar</button><button data-m="domicilio"><span class="sw" style="background:var(--m-domicilio)"></span>Domicilio</button></div>
          <label class="f">Nota para cocina<input class="in" id="tNotas" maxlength="240" value="${esc(tk.notas)}"></label>
          <div class="sum"><span>Total</span><span class="num" id="tTot"></span></div>
          <div class="grid2"><button class="btn lg" id="tSend">Enviar a cocina</button><button class="btn primary lg" id="tPay">Enviar y cobrar</button></div>
        </div></aside></div></div>`;
    const grid=()=>{
      const q=posQ.trim().toLowerCase();
      const list=act.filter(p=>q?(p.name+" "+p.category).toLowerCase().includes(q):p.category===posCat);
      const im=p=>p.image?`<img src="${esc(p.image)}" alt="" loading="lazy">`:"";
      $("#pgrid").innerHTML=list.map(p=>p.price==null||p.sold_out?`<div class="pbtn off">${im(p)}<b>${esc(p.name)}</b><span>${p.sold_out?"Agotado":"Sin precio"}</span></div>`:`<button class="pbtn" data-p="${p.id}">${im(p)}<b>${esc(p.name)}</b><span class="num">${money(p.price)}</span></button>`).join("")||`<p class="muted">Sin resultados.</p>`;
      $$("#pgrid [data-p]").forEach(b=>b.onclick=()=>addPos(+b.dataset.p));
    };
    $$("#pcats .chip").forEach(b=>b.onclick=()=>{posCat=b.dataset.c;posQ="";$("#pq").value="";$$("#pcats .chip").forEach(x=>x.classList.toggle("on",x===b));grid()});
    $("#pq").oninput=e=>{posQ=e.target.value;$$("#pcats .chip").forEach(x=>x.classList.toggle("on",!posQ&&x.dataset.c===posCat));grid()};
    const sync=()=>{tk.nombre=$("#tName").value;tk.mesa=$("#tMesa").value;tk.notas=$("#tNotas").value};
    ["#tName","#tMesa","#tNotas"].forEach(s=>$(s).oninput=sync);
    const setM=m=>{tk.modo=m;$$("#tModo button").forEach(b=>b.classList.toggle("on",b.dataset.m===m));$("#tNotas").placeholder=m==="domicilio"?"Dirección y teléfono del cliente":""};
    $$("#tModo button").forEach(b=>b.onclick=()=>setM(b.dataset.m));setM(tk.modo);
    $("#tSend").onclick=()=>sendPos(false);$("#tPay").onclick=()=>sendPos(true);
    grid();drawTicket();
  }
  function addPos(id){
    const p=products.find(x=>x.id===id);
    const push=(opts,note)=>{const same=ticket.find(l=>l.product_id===id&&JSON.stringify(l.options)===JSON.stringify(opts)&&l.note===note);if(same)same.qty++;else ticket.push({product_id:id,qty:1,options:opts,note});drawTicket()};
    if(!SK.normOpts(p).length){push({}, "");return}
    const sel=SK.defaultSel(p);
    const s=sheet(`<div class="sheet-head"><div class="grow"><h2>${esc(p.name)}</h2></div><button class="x" id="cx">×</button></div>
      ${SK.optionsHTML(p,sel)}
      <label class="f" style="margin-top:14px">Indicación<input class="in" id="pn" maxlength="140"></label>
      <p class="err" id="pe" hidden></p>
      <button class="btn primary lg block" id="pa" style="margin-top:14px">Agregar · <span class="num" id="pt">${money(SK.priceFor(p,sel,true).unit)}</span></button>`);
    $("#cx",s).onclick=closeSheet;
    SK.bindOptions(s,p,sel,()=>{$("#pt",s).textContent=money(SK.priceFor(p,sel,true).unit);$("#pe",s).hidden=true});
    $("#pa",s).onclick=()=>{let r;try{r=SK.priceFor(p,sel)}catch(e){$("#pe",s).hidden=false;$("#pe",s).textContent=e.message;return}push(r.options,$("#pn",s).value.trim());closeSheet()};
  }
  function drawTicket(){
    const tl=$("#tl");if(!tl)return;
    const price=l=>{const p=products.find(x=>x.id===l.product_id);return p?SK.priceFor(p,l.options,true).unit:0};
    tl.innerHTML=ticket.length?ticket.map((l,i)=>{const p=products.find(x=>x.id===l.product_id);const sub=[optText(l.options),l.note].filter(Boolean).join(" · ");
      return `<div class="tline"><div class="grow"><b>${esc(p.name)}</b>${sub?`<div class="sub">${esc(sub)}</div>`:""}</div><div class="qty"><button data-m="${i}">−</button><span>${l.qty}</span><button data-p="${i}">+</button></div><span class="num" style="width:64px;text-align:right;font-weight:800">${money(price(l)*l.qty)}</span></div>`}).join(""):`<p class="muted" style="padding:16px 0;font-size:14px">Toca un producto para agregarlo.</p>`;
    $$("#tl [data-m]").forEach(b=>b.onclick=()=>{const l=ticket[+b.dataset.m];if(--l.qty<1)ticket.splice(+b.dataset.m,1);drawTicket()});
    $$("#tl [data-p]").forEach(b=>b.onclick=()=>{ticket[+b.dataset.p].qty++;drawTicket()});
    $("#tTot").textContent=money(ticket.reduce((s,l)=>s+price(l)*l.qty,0));
    $("#tSend").disabled=$("#tPay").disabled=!ticket.length;
  }
  async function sendPos(pay){
    if(!ticket.length)return;
    $("#tSend").disabled=$("#tPay").disabled=true;
    try{
      const r=await api.orders.create({items:ticket,nombre:tk.nombre.trim(),modo:tk.modo,mesa:tk.modo==="aqui"?tk.mesa.trim():"",notas:tk.notas.trim(),canal:"mostrador"});
      ticket=[];tk={nombre:"",modo:"aqui",mesa:"",notas:""};
      await loadOrders();toast("Pedido #"+r.folio+" enviado a cocina");
      vNuevo();
      if(pay)cobrar(r.id);
    }catch(e){toast(e.message,"bad");$("#tSend").disabled=$("#tPay").disabled=false}
  }

  // ======================= PRODUCTOS (editor del menú) =======================
  let prodFilter="";
  const BADGES=["Nuevo","Recomendado","Del día","Picante","Vegetariano","Temporada"];
  const ordered=()=>products.slice().sort((a,b)=>n0(a.sort)-n0(b.sort)||a.id-b.id);
  const catOrder=()=>[...new Set(ordered().map(p=>p.category))];
  // Reasigna "sort" según el orden de categorías y productos; guarda solo lo que cambió
  async function persistOrder(list,extra){
    const changed=[];
    list.forEach((p,i)=>{const ch={id:p.id};let dirty=false;if(n0(p.sort)!==i){ch.sort=i;dirty=true}
      if(extra&&extra[p.id]){Object.assign(ch,extra[p.id]);dirty=true}
      if(dirty)changed.push(ch)});
    if(!changed.length)return;
    await api.products.saveMany(changed);
    changed.forEach(c=>Object.assign(products.find(p=>p.id===c.id),c));
  }
  const optSummary=p=>SK.normOpts(p).map(g=>g.name+(g.type==="multi"?" (extras)":"")).join(" · ");

  async function vProductos(){
    products=await api.products.list(true);
    const missing=products.filter(p=>p.price==null).length, out=products.filter(p=>p.sold_out).length;
    $("#app").innerHTML=`<div class="view">
      <div class="vh"><h1>Productos</h1><span class="grow"></span><input class="in" id="pf" type="search" placeholder="Buscar…" style="max-width:220px" value="${esc(prodFilter==="__sin"||prodFilter==="__out"?"":prodFilter)}"><button class="btn" id="pcats">Categorías</button><button class="btn primary" id="pnew">Nuevo producto</button></div>
      ${missing||out?`<p class="card pad" style="margin-bottom:14px;font-size:14px;display:flex;gap:10px;flex-wrap:wrap;align-items:center">${missing?`<span><b>${missing} sin precio</b> <span class="muted">(no se pueden pedir)</span></span><button class="btn sm" id="onlyMissing">Ver</button>`:""}${out?`<span><b>${out} agotado${out>1?"s":""} hoy</b></span><button class="btn sm" id="onlyOut">Ver</button>`:""}${prodFilter?`<button class="btn sm ghost" id="showAll">Ver todo</button>`:""}</p>`:""}
      <div id="plist"></div></div>`;
    const draw=()=>{
      const q=prodFilter.toLowerCase(),filt=q==="__sin"?p=>p.price==null:q==="__out"?p=>p.sold_out:p=>(p.name+" "+p.category+" "+(p.badge||"")).toLowerCase().includes(q);
      const all=ordered(),cats=catOrder();
      $("#plist").innerHTML=cats.map(c=>{
        const rows=all.filter(p=>p.category===c&&filt(p)); if(!rows.length)return "";
        const inCat=all.filter(p=>p.category===c);
        return `<div class="card pcat"><div class="pcat-h"><h2>${esc(c)}</h2><span class="muted">${inCat.length}</span></div><div class="tscroll"><table class="t ptable"><thead><tr><th></th><th>Producto</th><th class="r">Precio</th><th>Agotado hoy</th><th>Visible</th><th>Orden</th><th></th></tr></thead><tbody>
        ${rows.map(p=>{const k=inCat.indexOf(p);return `<tr class="${p.active?"":"dim"}"><td style="width:56px">${p.image?`<img class="pth" src="${esc(p.image)}" alt="" loading="lazy">`:`<span class="pth"></span>`}</td>
          <td><b>${esc(p.name)}</b>${p.badge?` <span class="ptag">${esc(p.badge)}</span>`:""}${optSummary(p)?`<div class="muted" style="font-size:12px">${esc(optSummary(p))}</div>`:""}</td>
          <td class="r"><input class="in pin num" data-price="${p.id}" inputmode="decimal" value="${p.price==null?"":p.price}" placeholder="Sin precio" aria-label="Precio de ${esc(p.name)}"></td>
          <td><label class="switch warnsw"><input type="checkbox" data-out="${p.id}"${p.sold_out?" checked":""} aria-label="Agotado"><span></span></label></td>
          <td><label class="switch"><input type="checkbox" data-act="${p.id}"${p.active?" checked":""} aria-label="Visible"><span></span></label></td>
          <td class="nowrap"><button class="btn sm ghost ico" data-up="${p.id}"${k===0?" disabled":""} aria-label="Subir">↑</button><button class="btn sm ghost ico" data-down="${p.id}"${k===inCat.length-1?" disabled":""} aria-label="Bajar">↓</button></td>
          <td class="r"><button class="btn sm" data-edit="${p.id}">Editar</button></td></tr>`}).join("")}
        </tbody></table></div></div>`}).join("")||`<p class="empty">Sin productos.</p>`;
      $$("[data-price]").forEach(i=>i.onchange=async()=>{const p=products.find(x=>x.id===+i.dataset.price);const v=i.value.trim()===""?null:num(i.value);try{await api.products.save(Object.assign({},p,{price:v}));p.price=v;toast("Precio guardado")}catch(e){toast(e.message,"bad")}});
      $$("[data-act]").forEach(i=>i.onchange=async()=>{const p=products.find(x=>x.id===+i.dataset.act);try{await api.products.saveMany([{id:p.id,active:i.checked}]);p.active=i.checked;i.closest("tr").classList.toggle("dim",!i.checked);toast(i.checked?"Visible en el menú":"Oculto del menú")}catch(e){toast(e.message,"bad");i.checked=!i.checked}});
      $$("[data-out]").forEach(i=>i.onchange=async()=>{const p=products.find(x=>x.id===+i.dataset.out);try{await api.products.saveMany([{id:p.id,sold_out:i.checked}]);p.sold_out=i.checked;toast(i.checked?"Marcado como agotado":"Disponible otra vez")}catch(e){toast(e.message,"bad");i.checked=!i.checked}});
      const move=async(id,dir)=>{const all=ordered(),p=all.find(x=>x.id===id),inCat=all.filter(x=>x.category===p.category),k=inCat.indexOf(p),o=inCat[k+dir];if(!o)return;
        const a=all.indexOf(p),b=all.indexOf(o);all[a]=o;all[b]=p;
        try{await persistOrder(all);draw()}catch(e){toast(e.message,"bad")}};
      $$("[data-up]").forEach(b=>b.onclick=()=>move(+b.dataset.up,-1));
      $$("[data-down]").forEach(b=>b.onclick=()=>move(+b.dataset.down,1));
      $$("[data-edit]").forEach(b=>b.onclick=()=>editProduct(products.find(x=>x.id===+b.dataset.edit)));
    };
    $("#pf").oninput=e=>{prodFilter=e.target.value;draw()};
    const om=$("#onlyMissing");if(om)om.onclick=()=>{prodFilter="__sin";vProductos()};
    const oo=$("#onlyOut");if(oo)oo.onclick=()=>{prodFilter="__out";vProductos()};
    const sa=$("#showAll");if(sa)sa.onclick=()=>{prodFilter="";vProductos()};
    $("#pnew").onclick=()=>editProduct(null);
    $("#pcats").onclick=editCategories;
    draw();
  }

  // ---------- categorías: renombrar y ordenar ----------
  function editCategories(){
    let cats=catOrder().map(c=>({orig:c,name:c}));
    const s=sheet(`<div class="sheet-head"><div class="grow"><h2>Categorías</h2><p class="muted" style="margin-top:4px;font-size:14px">Cambia el nombre o el orden en que aparecen en el menú. Para una categoría nueva, escríbela al crear o editar un producto.</p></div><button class="x" id="cx">×</button></div>
      <div id="clist" class="stack" style="gap:8px"></div>
      <div class="row" style="margin-top:16px;justify-content:flex-end"><button class="btn" id="cno">Cancelar</button><button class="btn primary" id="cok">Guardar</button></div>`);
    const draw=()=>{$("#clist",s).innerHTML=cats.map((c,i)=>`<div class="row" style="gap:6px"><input class="in" data-cn="${i}" value="${esc(c.name)}" maxlength="40" style="flex:1"><span class="muted num" style="font-size:12px;width:28px;text-align:center">${products.filter(p=>p.category===c.orig).length}</span><button class="btn sm ghost ico" data-cu="${i}"${i?"":" disabled"} aria-label="Subir">↑</button><button class="btn sm ghost ico" data-cd="${i}"${i===cats.length-1?" disabled":""} aria-label="Bajar">↓</button></div>`).join("");
      $$("[data-cn]",s).forEach(x=>x.oninput=()=>cats[+x.dataset.cn].name=x.value);
      $$("[data-cu]",s).forEach(b=>b.onclick=()=>{const i=+b.dataset.cu;[cats[i-1],cats[i]]=[cats[i],cats[i-1]];draw()});
      $$("[data-cd]",s).forEach(b=>b.onclick=()=>{const i=+b.dataset.cd;[cats[i+1],cats[i]]=[cats[i],cats[i+1]];draw()});};
    draw();
    $("#cx",s).onclick=$("#cno",s).onclick=closeSheet;
    $("#cok",s).onclick=async()=>{
      if(cats.some(c=>!c.name.trim())){toast("Ninguna categoría puede quedar sin nombre","bad");return}
      const btn=$("#cok",s);btn.disabled=true;btn.textContent="Guardando…";
      const all=ordered(),list=[],extra={};
      cats.forEach(c=>all.filter(p=>p.category===c.orig).forEach(p=>{list.push(p);const nn=c.name.trim();if(nn!==p.category)extra[p.id]={category:nn}}));
      try{await persistOrder(list,extra);closeSheet();toast("Categorías guardadas");vProductos()}catch(e){toast(e.message,"bad");btn.disabled=false;btn.textContent="Guardar"}
    };
  }

  // ---------- subir foto ----------
  function pickPhoto(){
    return new Promise(res=>{const i=document.createElement("input");i.type="file";i.accept="image/*";i.onchange=()=>res(i.files&&i.files[0]||null);i.click()});
  }
  async function uploadPhoto(btn){
    const file=await pickPhoto(); if(!file)return null;
    const t=btn.textContent;btn.disabled=true;btn.textContent="Subiendo…";
    try{const blob=await SK.resizeImage(file,1000,.82);return await api.products.uploadImage(blob)}
    catch(e){toast(e.message,"bad");return null}
    finally{btn.disabled=false;btn.textContent=t}
  }

  // ---------- editor de platillo ----------
  function editProduct(p){
    const isNew=!p;
    const d=JSON.parse(JSON.stringify(p||{name:"",description:"",category:prodFilter&&!prodFilter.startsWith("__")?"":(catOrder()[0]||""),price:null,options:[],active:true,image:"",badge:"",sold_out:false}));
    d.options=SK.normOpts(d); d.image_options={};
    const cats=catOrder();
    const s=sheet(`<div class="sheet-head"><div class="grow"><h2>${isNew?"Nuevo producto":"Editar producto"}</h2></div><button class="x" id="cx">×</button></div>
      <form class="stack" id="pfm" autocomplete="off">
        <div class="ped-top">
          <div class="ped-photo"><img class="imgprev" id="iprev" alt=""${d.image?"":" hidden"}><div class="imgempty" id="iempty"${d.image?" hidden":""}>Sin foto</div>
            <div class="row" style="gap:6px;margin-top:8px"><button type="button" class="btn sm" id="iup">Subir foto</button><button type="button" class="btn sm ghost" id="irm"${d.image?"":" hidden"}>Quitar</button></div>
            <details class="iurl"><summary>Usar enlace o archivo de /fotos</summary><input class="in" id="iurl" value="${esc(d.image&&!d.image.startsWith("data:")?d.image:"")}" placeholder="fotos/torta-cubana.jpg"></details></div>
          <div class="stack" style="flex:1;min-width:0">
            <label class="f">Nombre<input class="in" name="name" required maxlength="80" value="${esc(d.name)}"></label>
            <div class="grid2"><label class="f">Categoría<input class="in" name="category" list="catl" required maxlength="40" value="${esc(d.category)}"><datalist id="catl">${cats.map(c=>`<option value="${esc(c)}">`).join("")}</datalist></label>
            <label class="f">Precio base<input class="in num" name="price" inputmode="decimal" value="${d.price==null?"":d.price}" placeholder="Sin precio"></label></div>
            <label class="f">Etiqueta (opcional)<input class="in" name="badge" list="bdl" maxlength="20" value="${esc(d.badge||"")}" placeholder="Ej. Nuevo, Recomendado"><datalist id="bdl">${BADGES.map(b=>`<option value="${esc(b)}">`).join("")}</datalist></label>
          </div>
        </div>
        <label class="f">Descripción<textarea class="in" name="description" maxlength="300" rows="2">${esc(d.description||"")}</textarea></label>
        <div class="ped-sec"><div class="ped-sec-h"><h3>Opciones y extras</h3><span class="muted">El cliente elige al pedir. Los extras con costo se suman al precio.</span></div>
          <div id="grps" class="stack" style="gap:10px"></div>
          <div class="row" style="gap:8px;flex-wrap:wrap;margin-top:10px"><button type="button" class="btn sm" id="addSingle">+ Opción a elegir (una)</button><button type="button" class="btn sm" id="addMulti">+ Extras (varios, con costo)</button></div>
        </div>
        <div class="row" style="gap:22px;flex-wrap:wrap">
          <label class="row" style="font-weight:700"><span class="switch"><input type="checkbox" name="active"${d.active!==false?" checked":""}><span></span></span> Visible en el menú</label>
          <label class="row" style="font-weight:700"><span class="switch warnsw"><input type="checkbox" name="sold_out"${d.sold_out?" checked":""}><span></span></span> Agotado por hoy</label>
        </div>
        <p class="err" id="perr" hidden></p>
        <div class="row" style="gap:8px;flex-wrap:wrap">${isNew?"":`<button type="button" class="btn ghost danger" id="pdel">Eliminar</button><button type="button" class="btn ghost" id="pdup">Duplicar</button>`}<span style="flex:1"></span><button type="button" class="btn" id="pno">Cancelar</button><button class="btn primary" type="submit" id="psave">Guardar</button></div>
      </form>`,{wide:true});
    const f=$("#pfm",s);
    const setImg=v=>{d.image=v||"";const im=$("#iprev",s);im.hidden=!d.image;if(d.image)im.src=d.image;$("#iempty",s).hidden=!!d.image;$("#irm",s).hidden=!d.image};
    setImg(d.image);
    $("#iup",s).onclick=async e=>{const u=await uploadPhoto(e.currentTarget);if(u){setImg(u);$("#iurl",s).value=u.startsWith("data:")?"":u}};
    $("#irm",s).onclick=()=>{setImg("");$("#iurl",s).value=""};
    $("#iurl",s).oninput=e=>setImg(e.target.value.trim());

    const G=$("#grps",s);
    const drawGroups=()=>{
      G.innerHTML=d.options.map((g,gi)=>{const multi=g.type==="multi";return `<div class="grp" data-gi="${gi}">
        <div class="grp-h"><input class="in" data-k="gname" value="${esc(g.name)}" maxlength="40" placeholder="${multi?"Ej. Extras":"Ej. Tamaño"}" aria-label="Nombre del grupo">
          <select class="in" data-k="type" aria-label="Tipo"><option value="single"${multi?"":" selected"}>Elige una</option><option value="multi"${multi?" selected":""}>Varias (extras)</option></select>
          <span class="row nowrap" style="gap:2px"><button type="button" class="btn sm ghost ico" data-a="gup"${gi?"":" disabled"} aria-label="Subir">↑</button><button type="button" class="btn sm ghost ico" data-a="gdown"${gi===d.options.length-1?" disabled":""} aria-label="Bajar">↓</button><button type="button" class="btn sm ghost ico" data-a="gdel" aria-label="Quitar grupo">✕</button></span></div>
        <div class="grp-o"><label class="row" style="gap:6px;font-weight:700;font-size:13px"><input type="checkbox" data-k="required"${g.required?" checked":""}> ${multi?"Obligatorio elegir al menos uno":"Obligatorio"}</label>
          ${multi?`<label class="row" style="gap:6px;font-weight:700;font-size:13px">Máximo <input class="in num" data-k="max" inputmode="numeric" value="${g.max||""}" placeholder="sin límite" style="width:96px;min-height:34px;padding:5px 8px"></label>`:""}</div>
        <div class="chs">${g.choices.map((c,ci)=>`<div class="ch" data-ci="${ci}">
          ${multi?"":`<button type="button" class="chimg" data-a="cimg" title="Foto de esta opción (opcional)">${c.image?`<img src="${esc(c.image)}" alt="">`:"Foto"}</button>`}
          <input class="in" data-k="cname" value="${esc(c.name)}" maxlength="50" placeholder="Opción" aria-label="Nombre de la opción" style="flex:1;min-width:0">
          <label class="cprice"><span>+$</span><input class="in num" data-k="cprice" inputmode="decimal" value="${c.price||""}" placeholder="0" aria-label="Costo extra"></label>
          ${!multi&&c.image?`<button type="button" class="btn sm ghost ico" data-a="cimgrm" title="Quitar foto" aria-label="Quitar foto">⌫</button>`:""}
          <button type="button" class="btn sm ghost ico" data-a="cdel" aria-label="Quitar opción">✕</button></div>`).join("")}</div>
        <button type="button" class="btn sm ghost" data-a="cadd">+ Agregar opción</button>
      </div>`}).join("")||`<p class="muted" style="font-size:13px">Sin opciones. El producto se agrega directo al pedido.</p>`;
    };
    const at=el=>{const g=el.closest("[data-gi]"),c=el.closest("[data-ci]");return {gi:g?+g.dataset.gi:-1,ci:c?+c.dataset.ci:-1}};
    G.addEventListener("input",e=>{const k=e.target.dataset.k;if(!k)return;const {gi,ci}=at(e.target),g=d.options[gi];
      if(k==="gname")g.name=e.target.value;
      else if(k==="max")g.max=parseInt(e.target.value,10)>0?parseInt(e.target.value,10):null;
      else if(k==="cname")g.choices[ci].name=e.target.value;
      else if(k==="cprice")g.choices[ci].price=num(e.target.value);});
    G.addEventListener("change",e=>{const k=e.target.dataset.k;if(!k)return;const {gi}=at(e.target),g=d.options[gi];
      if(k==="type"){g.type=e.target.value;if(g.type==="multi"){g.required=false;g.choices.forEach(c=>c.image="")}else{g.required=true;g.max=null}drawGroups()}
      else if(k==="required")g.required=e.target.checked;});
    G.addEventListener("click",async e=>{const b=e.target.closest("[data-a]");if(!b)return;const {gi,ci}=at(b),g=d.options[gi],a=b.dataset.a;
      if(a==="gup"){[d.options[gi-1],d.options[gi]]=[d.options[gi],d.options[gi-1]]}
      else if(a==="gdown"){[d.options[gi+1],d.options[gi]]=[d.options[gi],d.options[gi+1]]}
      else if(a==="gdel"){if(!(await confirmInline(b,"¿Quitar el grupo “"+(g.name||"sin nombre")+"”?")))return;d.options.splice(gi,1)}
      else if(a==="cadd"){g.choices.push({name:"",price:0,image:""});drawGroups();const ins=$$(`[data-gi="${gi}"] [data-k="cname"]`,G);ins[ins.length-1].focus();return}
      else if(a==="cdel"){g.choices.splice(ci,1)}
      else if(a==="cimgrm"){g.choices[ci].image=""}
      else if(a==="cimg"){const u=await uploadPhoto(b);if(!u)return;g.choices[ci].image=u}
      drawGroups()});
    // confirmación ligera dentro del mismo editor (no cierra la hoja)
    const confirmInline=(b,msg)=>new Promise(res=>{const bar=SK.el(`<div class="inlineask"><span>${esc(msg)}</span><button type="button" class="btn sm" data-n>No</button><button type="button" class="btn sm dark" data-y>Quitar</button></div>`);
      const host=b.closest(".grp");host.prepend(bar);$("[data-n]",bar).onclick=()=>{bar.remove();res(false)};$("[data-y]",bar).onclick=()=>{bar.remove();res(true)}});
    const addGroup=type=>{d.options.push({name:"",type,required:type!=="multi",max:null,choices:[{name:"",price:0,image:""}]});drawGroups();const ins=$$('[data-k="gname"]',G);ins[ins.length-1].focus()};
    $("#addSingle",s).onclick=()=>addGroup("single");
    $("#addMulti",s).onclick=()=>addGroup("multi");
    drawGroups();

    const collect=()=>{
      const err=m=>{const e=$("#perr",s);e.hidden=false;e.textContent=m;throw new Error(m)};
      $("#perr",s).hidden=true;
      const groups=[],gnames=new Set();
      d.options.forEach(g=>{const name=g.name.trim(),choices=g.choices.map(c=>({name:c.name.trim(),price:+c.price||0,image:c.image||""})).filter(c=>c.name);
        if(!name&&!choices.length)return;
        if(!name)err("Ponle nombre a cada grupo de opciones.");
        if(!choices.length)err("El grupo “"+name+"” no tiene opciones.");
        if(gnames.has(name.toLowerCase()))err("Hay dos grupos llamados “"+name+"”.");gnames.add(name.toLowerCase());
        const cn=new Set();choices.forEach(c=>{if(cn.has(c.name.toLowerCase()))err("“"+c.name+"” está repetida en “"+name+"”.");cn.add(c.name.toLowerCase())});
        groups.push({name,type:g.type==="multi"?"multi":"single",required:!!g.required,max:g.type==="multi"&&g.max>0?g.max:null,choices})});
      const name=f.name.value.trim(),category=f.category.value.trim();
      if(!name)err("Escribe el nombre del producto.");
      if(!category)err("Elige o escribe una categoría.");
      return Object.assign({},isNew?{}:p,{name,category,price:f.price.value.trim()===""?null:num(f.price.value),description:f.description.value.trim(),badge:f.badge.value.trim(),image:d.image,image_options:{},options:groups,active:f.active.checked,sold_out:f.sold_out.checked});
    };
    const save=async(row,msg)=>{const btn=$("#psave",s);btn.disabled=true;btn.textContent="Guardando…";
      try{await api.products.save(row);closeSheet();toast(msg||"Producto guardado");vProductos()}catch(x){toast(x.message,"bad");btn.disabled=false;btn.textContent="Guardar"}};
    f.onsubmit=e=>{e.preventDefault();let row;try{row=collect()}catch(x){return}
      if(isNew){row.sort=products.reduce((m,x)=>Math.max(m,n0(x.sort)),0)+1}
      save(row)};
    $("#cx",s).onclick=$("#pno",s).onclick=closeSheet;
    const dup=$("#pdup",s);if(dup)dup.onclick=async()=>{let row;try{row=collect()}catch(x){return}
      const copy=Object.assign({},row,{name:row.name+" (copia)",sort:products.reduce((m,x)=>Math.max(m,n0(x.sort)),0)+1});delete copy.id;delete copy.created_at;delete copy.updated_at;
      dup.disabled=true;
      try{const made=await api.products.save(copy);products=await api.products.list(true);
        const all=ordered().filter(x=>x.id!==made.id),k=all.findIndex(x=>x.id===p.id);all.splice(k+1,0,products.find(x=>x.id===made.id));
        await persistOrder(all);closeSheet();toast("Copia creada · edítala para ajustar");vProductos();editProduct(products.find(x=>x.id===made.id))}
      catch(x){toast(x.message,"bad");dup.disabled=false}};
    const del=$("#pdel",s);if(del)del.onclick=async()=>{if(!await ask("¿Eliminar “"+p.name+"”?",{detail:"Se borra del menú para siempre. Si solo se acabó hoy, usa “Agotado por hoy”; si no lo vendes por ahora, desactiva “Visible”.",ok:"Eliminar",danger:true}))return;try{await api.products.remove(p.id);toast("Producto eliminado");vProductos()}catch(x){toast(x.message,"bad")}};
  }

  // ======================= INVENTARIO =======================
  const UNITS=[["pza","Pieza"],["kg","Kilo (kg)"],["g","Gramo (g)"],["L","Litro (L)"],["ml","Mililitro (ml)"],["paquete","Paquete"],["caja","Caja"]];
  const UNIT_STEP={kg:0.5,L:0.5,g:100,ml:100};
  const stepOf=u=>UNIT_STEP[u]||1;
  const qfmt=v=>{const n=Math.round((+v||0)*1000)/1000;return n.toLocaleString("es-MX",{maximumFractionDigits:3})};
  const r3=v=>Math.round(v*1000)/1000;
  const qnum=v=>{const t=String(v).trim();return num(/^[1-9]\d{0,2}(,\d{3})+(\.\d*)?$/.test(t)?t:t.replace(",","."))};
  async function vInventario(){
    const T=api.table("inventory");let rows=[];
    try{rows=(await T.list()).sort((a,b)=>a.name.localeCompare(b.name))}catch(e){toast(e.message,"bad")}
    const low=rows.filter(r=>n0(r.qty)<=n0(r.min_qty)&&n0(r.min_qty)>0);
    $("#app").innerHTML=`<div class="view">
      <div class="vh"><h1>Inventario</h1>${low.length?`<span class="badge warn">${low.length} por surtir</span>`:""}<span class="grow"></span><button class="btn primary" id="inew">Agregar insumo</button></div>
      <div class="card"><table class="t"><thead><tr><th>Insumo</th><th>Existencia</th><th>Unidad</th><th>Mínimo</th><th></th></tr></thead><tbody>
      ${rows.map(r=>{const isLow=n0(r.min_qty)>0&&n0(r.qty)<=n0(r.min_qty);return `<tr><td><b>${esc(r.name)}</b>${isLow?` <span class="badge warn">Surtir</span>`:""}</td>
        <td><div class="row" style="gap:6px"><button class="btn sm" data-dec="${r.id}" title="−${stepOf(r.unit)} ${esc(r.unit)}">−</button><input class="in pin num" style="width:84px;text-align:center" data-qty="${r.id}" value="${qfmt(r.qty)}" inputmode="decimal"><button class="btn sm" data-inc="${r.id}" title="+${stepOf(r.unit)} ${esc(r.unit)}">+</button></div></td>
        <td class="muted">${esc(r.unit)}</td><td class="num">${qfmt(r.min_qty)} ${esc(r.unit)}</td><td class="r"><button class="btn sm ghost" data-ied="${r.id}">Editar</button></td></tr>`}).join("")||`<tr><td colspan="5" class="empty">Agrega tus insumos (pan, carnes, quesos, desechables…) y su mínimo para saber cuándo surtir.</td></tr>`}
      </tbody></table></div></div>`;
    const setQty=async(id,q)=>{const r=rows.find(x=>x.id===id);try{await T.save(Object.assign({},r,{qty:Math.max(0,r3(q))}));vInventario()}catch(e){toast(e.message,"bad")}};
    $$("[data-dec]").forEach(b=>b.onclick=()=>{const r=rows.find(x=>x.id===+b.dataset.dec);setQty(r.id,n0(r.qty)-stepOf(r.unit))});
    $$("[data-inc]").forEach(b=>b.onclick=()=>{const r=rows.find(x=>x.id===+b.dataset.inc);setQty(r.id,n0(r.qty)+stepOf(r.unit))});
    $$("[data-qty]").forEach(i=>i.onchange=()=>setQty(+i.dataset.qty,qnum(i.value)));
    const edit=r=>{const isNew=!r;r=r||{name:"",unit:"pza",qty:0,min_qty:0};
      const s=sheet(`<div class="sheet-head"><div class="grow"><h2>${isNew?"Agregar insumo":"Editar insumo"}</h2></div><button class="x" id="cx">×</button></div>
        <form class="stack" id="ifm"><label class="f">Nombre<input class="in" name="name" required value="${esc(r.name)}"></label>
        <div class="grid2"><label class="f">Unidad<select class="in" name="unit">${(UNITS.some(u=>u[0]===r.unit)?UNITS:UNITS.concat([[r.unit,r.unit]])).map(u=>`<option value="${esc(u[0])}"${u[0]===r.unit?" selected":""}>${esc(u[1])}</option>`).join("")}</select></label>
        <label class="f">Existencia<input class="in num" name="qty" inputmode="decimal" value="${n0(r.qty)}" placeholder="Ej. 2.5"></label></div>
        <label class="f">Mínimo (avisa cuando llegue a esta cantidad)<input class="in num" name="min_qty" inputmode="decimal" value="${n0(r.min_qty)}"></label>
        <div class="row">${isNew?"":`<button type="button" class="btn ghost danger" id="idel">Eliminar</button>`}<span style="flex:1"></span><button class="btn primary">Guardar</button></div></form>`);
      $("#cx",s).onclick=closeSheet;const f=$("#ifm",s);
      f.onsubmit=async e=>{e.preventDefault();try{await T.save(Object.assign({},isNew?{}:r,{name:f.name.value.trim(),unit:f.unit.value.trim()||"pza",qty:r3(qnum(f.qty.value)),min_qty:r3(qnum(f.min_qty.value))}));closeSheet();vInventario()}catch(x){toast(x.message,"bad")}};
      const d=$("#idel",s);if(d)d.onclick=async()=>{if(!await ask("¿Eliminar "+r.name+"?",{ok:"Eliminar",danger:true}))return;await T.remove(r.id);closeSheet();vInventario()};
    };
    $("#inew").onclick=()=>edit(null);
    $$("[data-ied]").forEach(b=>b.onclick=()=>edit(rows.find(x=>x.id===+b.dataset.ied)));
  }

  // ======================= GASTOS =======================
  let gMonth=dayKey().slice(0,7);
  async function vGastos(){
    const T=api.table("expenses");
    const from=gMonth+"-01",to=gMonth+"-31";
    let rows=[];try{rows=await T.list({from,to})}catch(e){toast(e.message,"bad")}
    rows.sort((a,b)=>b.day.localeCompare(a.day)||b.id-a.id);
    const total=rows.reduce((s,r)=>s+n0(r.amount),0);
    const byCat={};rows.forEach(r=>byCat[r.category]=(byCat[r.category]||0)+n0(r.amount));
    $("#app").innerHTML=`<div class="view">
      <div class="vh"><h1>Gastos</h1><span class="grow"></span><label class="f" style="min-width:160px">Mes<input class="in" type="month" id="gm" value="${gMonth}"></label></div>
      <form class="card pad tbar" id="gf">
        <label class="f" style="flex:2;min-width:180px">Concepto<input class="in" name="concept" required maxlength="80" placeholder="Ej. Pan del día"></label>
        <label class="f">Categoría<select class="in" name="category">${EXP_CATS.map(c=>`<option>${c}</option>`).join("")}</select></label>
        <label class="f" style="min-width:110px">Monto<input class="in num" name="amount" required inputmode="decimal" placeholder="$0"></label>
        <label class="f">Pago<select class="in" name="method">${Object.entries(METH).map(([k,v])=>`<option value="${k}">${v}</option>`).join("")}</select></label>
        <label class="f">Fecha<input class="in" type="date" name="day" value="${dayKey()}"></label>
        <button class="btn primary" style="min-height:40px">Agregar</button>
      </form>
      <div class="kpis" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr))"><div class="kpi"><span>Total del mes</span><b class="num">${money(total)}</b></div>${Object.entries(byCat).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([c,v])=>`<div class="kpi"><span>${esc(c)}</span><b class="num">${money(v)}</b></div>`).join("")}</div>
      <div class="card"><table class="t"><thead><tr><th>Fecha</th><th>Concepto</th><th>Categoría</th><th>Pago</th><th class="r">Monto</th><th></th></tr></thead><tbody>
      ${rows.map(r=>`<tr><td class="num">${r.day.slice(8)}/${r.day.slice(5,7)}</td><td>${esc(r.concept)}</td><td class="muted">${esc(r.category)}</td><td class="muted">${esc(METH[r.method]||r.method)}</td><td class="r num"><b>${money(r.amount)}</b></td><td class="r"><button class="btn sm ghost danger" data-gdel="${r.id}">Quitar</button></td></tr>`).join("")||`<tr><td colspan="6" class="empty">Sin gastos registrados este mes.</td></tr>`}
      </tbody></table></div></div>`;
    $("#gm").onchange=e=>{gMonth=e.target.value||gMonth;vGastos()};
    $("#gf").onsubmit=async e=>{e.preventDefault();const f=e.target;const amount=num(f.amount.value);if(!amount){toast("Escribe el monto","bad");return}
      try{await T.save({concept:f.concept.value.trim(),category:f.category.value,amount,method:f.method.value,day:f.day.value||dayKey()});toast("Gasto registrado");vGastos()}catch(x){toast(x.message,"bad")}};
    $$("[data-gdel]").forEach(b=>b.onclick=async()=>{if(!await ask("¿Quitar este gasto?",{ok:"Quitar",danger:true}))return;await T.remove(+b.dataset.gdel);vGastos()});
  }

  // ======================= CORTE DE CAJA =======================
  let cDay=dayKey();
  async function vCorte(){
    const C=api.table("cash_closes"),E=api.table("expenses");
    let dayOrders=[],exps=[],closes=[];
    try{[dayOrders,exps,closes]=await Promise.all([api.orders.list({day:cDay}),E.list({from:cDay,to:cDay}),C.list()])}catch(e){toast(e.message,"bad")}
    const valid=dayOrders.filter(o=>o.status!=="cancelado");
    const paid=valid.filter(o=>o.paid);
    const by=m=>paid.filter(o=>o.payment_method===m).reduce((s,o)=>s+n0(o.total),0);
    const cash=by("efectivo"),card=by("tarjeta"),tr=by("transferencia");
    const unpaid=valid.filter(o=>!o.paid);
    const expCash=exps.filter(x=>x.method==="efectivo").reduce((s,x)=>s+n0(x.amount),0);
    const expAll=exps.reduce((s,x)=>s+n0(x.amount),0);
    const prev=closes.find(c=>c.day===cDay);
    $("#app").innerHTML=`<div class="view">
      <div class="vh"><h1>Corte de caja</h1><span class="muted" style="text-transform:capitalize">${prettyDay(cDay)}</span><span class="grow"></span><label class="f">Día<input class="in" type="date" id="cd" value="${cDay}"></label><button class="btn" id="cprint"${SK.framed?" hidden":""}>Imprimir</button></div>
      ${unpaid.length?`<p class="card pad" style="margin-bottom:14px;font-size:14px;border-color:#F1C9C5"><b class="low">${unpaid.length} pedidos sin cobrar (${money(unpaid.reduce((s,o)=>s+n0(o.total),0))}).</b> <span class="muted">Cóbralos o cancélalos antes de cerrar.</span></p>`:""}
      <div class="cut">
        <div class="card pad"><h2 style="margin-bottom:6px">Ventas del día</h2><div class="lines">
          <div><span>Pedidos</span><b class="num">${valid.length}</b></div>
          <div><span>Efectivo</span><span class="num">${money(cash)}</span></div>
          <div><span>Tarjeta</span><span class="num">${money(card)}</span></div>
          <div><span>Transferencia</span><span class="num">${money(tr)}</span></div>
          <div class="tot"><span>Total cobrado</span><span class="num">${money(cash+card+tr)}</span></div>
          <div><span>Gastos del día (todos)</span><span class="num">${money(expAll)}</span></div>
          <div><span>Gastos pagados en efectivo</span><span class="num">−${money(expCash)}</span></div>
        </div></div>
        <form class="card pad stack" id="cf"><h2>Efectivo en caja</h2>
          <label class="f">Fondo inicial<input class="in num" name="start" inputmode="decimal" value="${prev?n0(prev.cash_start):""}" placeholder="$0"></label>
          <div class="lines"><div class="tot"><span>Efectivo esperado</span><span class="num" id="exp"></span></div></div>
          <label class="f">Efectivo contado<input class="in num" name="counted" inputmode="decimal" value="${prev?n0(prev.cash_counted):""}" placeholder="$0" required></label>
          <div class="lines"><div class="tot"><span>Diferencia</span><span class="num" id="dif"></span></div></div>
          <label class="f">Notas<input class="in" name="notes" maxlength="200" value="${prev?esc(prev.notes):""}"></label>
          <button class="btn primary lg">${prev?"Actualizar corte":"Guardar corte"}</button>
          ${prev?`<p class="muted" style="font-size:12px">Corte guardado a las ${hm(prev.created_at)}.</p>`:""}
        </form>
      </div>
      <h2 style="margin:24px 0 10px">Cortes anteriores</h2>
      <div class="card"><table class="t"><thead><tr><th>Día</th><th class="r">Pedidos</th><th class="r">Cobrado</th><th class="r">Esperado</th><th class="r">Contado</th><th class="r">Diferencia</th></tr></thead><tbody>
        ${closes.slice().sort((a,b)=>b.day.localeCompare(a.day)).slice(0,30).map(c=>`<tr><td class="num">${c.day}</td><td class="r num">${c.orders_count}</td><td class="r num">${money(n0(c.sales_cash)+n0(c.sales_card)+n0(c.sales_transfer))}</td><td class="r num">${money(c.cash_expected)}</td><td class="r num">${money(c.cash_counted)}</td><td class="r num ${n0(c.difference)<0?"low":""}">${money(c.difference)}</td></tr>`).join("")||`<tr><td colspan="6" class="empty">Aún no hay cortes guardados.</td></tr>`}
      </tbody></table></div></div>`;
    const f=$("#cf");
    const calc=()=>{const e=num(f.start.value)+cash-expCash;$("#exp").textContent=money(e);if(f.counted.value===""){$("#dif").textContent="—";$("#dif").className="num";return e}const d=num(f.counted.value)-e;$("#dif").textContent=(d>0?"+":"")+money(d);$("#dif").className="num"+(d<0?" low":"");return e};
    f.start.oninput=f.counted.oninput=calc;calc();
    $("#cprint").onclick=()=>window.print();
    $("#cd").onchange=e=>{cDay=e.target.value||dayKey();vCorte()};
    f.onsubmit=async e=>{e.preventDefault();const expd=calc();const counted=num(f.counted.value);
      const row={day:cDay,orders_count:valid.length,sales_cash:cash,sales_card:card,sales_transfer:tr,expenses_cash:expCash,cash_start:num(f.start.value),cash_expected:expd,cash_counted:counted,difference:counted-expd,notes:f.notes.value.trim()};
      if(prev)row.id=prev.id;
      try{await C.save(row);toast("Corte guardado");vCorte()}catch(x){toast(x.message,"bad")}};
  }

  // ======================= HISTORIAL =======================
  let hFrom=dayKey(),hTo=dayKey(),hSt="";
  async function vHistorial(){
    let rows=[];try{rows=await api.orders.list({from:hFrom,to:hTo})}catch(e){toast(e.message,"bad")}
    if(hSt)rows=rows.filter(o=>hSt==="pend"?!o.paid&&o.status!=="cancelado":o.status===hSt);
    rows.sort((a,b)=>b.id-a.id);
    const tot=rows.filter(o=>o.status!=="cancelado").reduce((s,o)=>s+n0(o.total),0);
    $("#app").innerHTML=`<div class="view">
      <div class="vh"><h1>Historial</h1><span class="grow"></span>
        <label class="f">Desde<input class="in" type="date" id="hf" value="${hFrom}"></label><label class="f">Hasta<input class="in" type="date" id="ht" value="${hTo}"></label>
        <label class="f">Estado<select class="in" id="hs"><option value="">Todos</option><option value="pend">Sin cobrar</option>${Object.entries(ST).map(([k,v])=>`<option value="${k}"${hSt===k?" selected":""}>${v}</option>`).join("")}</select></label>
        <button class="btn" id="csv" style="align-self:end"${SK.framed?" hidden":""}>Descargar CSV</button></div>
      <p class="muted" style="margin-bottom:10px;font-size:14px">${rows.length} pedidos · ${money(tot)} (sin cancelados)</p>
      <div class="card"><table class="t"><thead><tr><th>Folio</th><th>Fecha</th><th>Cliente</th><th>Modalidad</th><th>Canal</th><th>Estado</th><th>Pago</th><th class="r">Total</th></tr></thead><tbody>
        ${rows.map(o=>`<tr data-h="${o.id}" style="cursor:pointer"><td class="num"><b>#${o.folio}</b></td><td class="num muted">${o.business_day.slice(5)} ${hm(o.created_at)}</td><td>${esc(o.customer_name||"Mostrador")}</td><td>${SK.modeChip(o)}</td><td class="muted">${o.channel==="qr"?"QR":"Caja"}</td><td>${o.status==="cancelado"?`<span class="badge">Cancelado</span>`:esc(ST[o.status])}</td><td>${o.paid?esc(METH[o.payment_method]||""):(o.status==="cancelado"?"—":`<span class="badge warn">Sin cobrar</span>`)}</td><td class="r num"><b>${money(o.total)}</b></td></tr>`).join("")||`<tr><td colspan="8" class="empty">Sin pedidos en estas fechas.</td></tr>`}
      </tbody></table></div>
      ${api.demo?`<div class="card pad" style="margin-top:24px;display:flex;gap:12px;align-items:center;flex-wrap:wrap"><div style="flex:1;min-width:220px"><b>Datos de prueba</b><p class="muted" style="font-size:13px">Borra pedidos, inventario, gastos y cortes${api.cloud?" en todos tus dispositivos":" de este navegador"}. El menú y los precios se quedan.</p></div><button class="btn danger" id="resetAll">Borrar datos de prueba</button></div>`:""}
      </div>`;
    if(hSt==="pend")$("#hs").value="pend";
    const ra=$("#resetAll");if(ra)ra.onclick=async()=>{if(!await ask("¿Borrar todos los datos de prueba?",{detail:"Se borran pedidos, inventario, gastos y cortes. El menú se queda.",ok:"Borrar",danger:true}))return;try{await api.reset();await loadOrders();toast("Datos de prueba borrados");vHistorial()}catch(e){toast(e.message,"bad")}};
    $("#hf").onchange=e=>{hFrom=e.target.value;vHistorial()};$("#ht").onchange=e=>{hTo=e.target.value;vHistorial()};$("#hs").onchange=e=>{hSt=e.target.value;vHistorial()};
    $$("[data-h]").forEach(r=>r.onclick=async()=>{if(!byId(+r.dataset.h)){orders=orders.concat(rows.filter(o=>o.id===+r.dataset.h))}detail(+r.dataset.h)});
    $("#csv").onclick=()=>{
      const head=["folio","fecha","hora","cliente","canal","modalidad","mesa","productos","total","estado","pagado","metodo"];
      const q=SK.csvCell;
      const lines=[head.join(",")].concat(rows.map(o=>[o.folio,o.business_day,hm(o.created_at),o.customer_name,o.channel,o.mode,o.table_label,itemsShort(o),o.total,o.status,o.paid?"si":"no",o.payment_method||""].map(q).join(",")));
      const a=document.createElement("a");a.href=URL.createObjectURL(new Blob(["﻿"+lines.join("\n")],{type:"text/csv"}));a.download=`laskina-pedidos-${hFrom}_${hTo}.csv`;a.click();
    };
  }

  // ======================= ACTIVIDAD (bitácora) =======================
  // [ISO 27002 8.15/8.16] Quién cambió qué y cuándo. Solo lectura; la base no permite editarla ni borrarla.
  const AUD_T={products:"Producto",orders:"Pedido",inventory:"Inventario",expenses:"Gasto",cash_closes:"Corte de caja",staff:"Personal",staff_invites:"Invitación"};
  const AUD_A={insert:"Alta",update:"Cambio",delete:"Baja"};
  const AUD_F={price:"precio",name:"nombre",active:"visible",sold_out:"agotado",category:"categoría",options:"opciones",image:"foto",badge:"etiqueta",description:"descripción",sort:"orden",status:"estado",paid:"pagado",payment_method:"método",cash_received:"recibido",cancel_reason:"motivo",amount:"monto",concept:"concepto",qty:"cantidad",cash_counted:"contado",difference:"diferencia",role:"rol"};
  const short=v=>{if(v==null)return "—";if(typeof v==="object")return Array.isArray(v)?v.length+" elementos":"(datos)";const t=String(v);return t.length>40?t.slice(0,40)+"…":t};
  const audWhat=r=>{const c=r.changes||{};
    if(r.action==="update")return Object.entries(c).filter(([k])=>!/_at$/.test(k)).slice(0,4).map(([k,v])=>(AUD_F[k]||k)+": "+short(v&&v.antes)+" → "+short(v&&v.despues)).join(" · ")||"—";
    return [c.name,c.concept,c.email,c.day,c.folio&&("#"+c.folio)].filter(Boolean).map(short).join(" · ")||"—"};
  async function vActividad(){
    $("#app").innerHTML=`<div class="view"><div class="vh"><h1>Actividad</h1><span class="grow"></span><button class="btn" id="aref">Actualizar</button></div><div id="alist"><p class="empty">Cargando…</p></div></div>`;
    $("#aref").onclick=vActividad;
    let rows;try{rows=await api.audit.list(300)}catch(e){$("#alist").innerHTML=`<p class="empty">${esc(e.message)}</p>`;return}
    if(rows===null){$("#alist").innerHTML=`<p class="card pad muted">La bitácora se guarda en la base de datos (Supabase). En la demo no hay registro.</p>`;return}
    $("#alist").innerHTML=`<p class="muted" style="margin-bottom:10px;font-size:14px">Últimos ${rows.length} movimientos: cambios de precio y menú, cobros, cancelaciones, gastos, cortes y personal.</p>
      <div class="card tscroll"><table class="t"><thead><tr><th>Fecha</th><th>Quién</th><th>Acción</th><th>Qué</th><th>Detalle</th></tr></thead><tbody>
      ${rows.map(r=>`<tr><td class="num nowrap">${esc(prettyDay(dayKey(r.at)).replace(/^\w+,\s*/,""))} ${hm(r.at)}</td><td>${esc(r.actor_email||r.actor_role||"sistema")}${r.actor_role&&r.actor_email?`<div class="muted" style="font-size:12px">${esc(r.actor_role)}</div>`:""}</td><td>${esc(AUD_A[r.action]||r.action)}</td><td>${esc(AUD_T[r.table_name]||r.table_name)}${r.row_id?` <span class="muted num">#${esc(r.row_id)}</span>`:""}</td><td style="font-size:13px">${esc(audWhat(r))}</td></tr>`).join("")||`<tr><td colspan="5" class="empty">Sin movimientos.</td></tr>`}
      </tbody></table></div>`;
  }

  start().catch(e=>{$("#app").innerHTML=`<p class="empty">${esc(e.message)}</p>`});
})();

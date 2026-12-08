/* La 'Skina · cocina (sin scripts en línea: compatible con CSP estricta) */
(function(){
  const {api,$,$$,esc,hm,minsAgo,optText,dayKey,toast,beep}=SK;
  let orders=[],seen=null,soundOn=false,unsub=null;
  const LATE=15;

  async function start(){
    await api.init();
    if(api.demo){const t=document.createElement("span");t.className="demo-tag";t.textContent=api.cloud?"Prueba en línea":"Demo";$(".top .title").after(t)}
    const role=await SK.requireStaff(["cocina","caja"],$("#app"));
    if(role==="caja")$("#toCaja").hidden=false;
    $("#out").onclick=async()=>{await api.auth.signOut();location.reload()};
    $("#sound").onclick=()=>{soundOn=!soundOn;$("#sound").textContent=soundOn?"Sonido activado":"Activar sonido";$("#sound").classList.toggle("dark",soundOn);if(soundOn)beep()};
    await load();
    unsub=api.orders.subscribe(load);
    setInterval(()=>{tick();},30000);tick();
  }
  function tick(){$("#clock").textContent=hm(Date.now());render()}

  async function load(){
    try{
      // pedidos de hoy y de ayer (por si se trabaja pasada la medianoche)
      const y=dayKey(Date.now()-86400000);
      orders=await api.orders.list({from:y});
      $("#live").classList.remove("off");
    }catch(e){$("#live").classList.add("off");toast(e.message,"bad");return}
    const ids=new Set(orders.filter(o=>o.status==="nuevo").map(o=>o.id));
    let fresh=[];
    if(seen){fresh=[...ids].filter(id=>!seen.has(id));if(fresh.length&&soundOn)beep()}
    seen=ids;
    render(fresh);
  }

  function render(fresh){
    fresh=fresh||[];
    const pend=orders.filter(o=>o.status==="nuevo").sort((a,b)=>new Date(a.created_at)-new Date(b.created_at));
    const ready=orders.filter(o=>o.status==="preparado").sort((a,b)=>new Date(b.prepared_at)-new Date(a.prepared_at)).slice(0,8);
    $("#app").innerHTML=`<div class="board">
      <section>
        <div class="head"><h1>Por preparar</h1><span class="n">${pend.length} ${pend.length===1?"pedido":"pedidos"}</span></div>
        ${pend.length?`<div class="tickets">${pend.map(o=>ticket(o,fresh.includes(o.id))).join("")}</div>`:`<div class="bigempty"><b>Sin pedidos pendientes</b>Los nuevos pedidos aparecen aquí al instante.</div>`}
      </section>
      <aside class="done">
        <h3>Listos, por entregar</h3>
        ${ready.length?ready.map(o=>`<div class="it"><div class="grow"><b class="num">#${o.folio}</b> · ${esc(o.customer_name||"Mostrador")}<br><span>${SK.modeChip(o)} Listo ${hm(o.prepared_at)}</span></div><button class="btn sm ghost" data-undo="${o.id}">Regresar</button></div>`).join(""):`<p class="muted" style="padding:0 14px 14px;font-size:13px">Aquí aparecen los pedidos que marques como listos.</p>`}
      </aside></div>`;
    $$("[data-ready]").forEach(b=>b.onclick=async()=>{b.disabled=true;b.textContent="Marcando…";try{await api.orders.markPrepared(+b.dataset.ready,true);await load()}catch(e){toast(e.message,"bad");b.disabled=false}});
    $$("[data-undo]").forEach(b=>b.onclick=async()=>{try{await api.orders.markPrepared(+b.dataset.undo,false);await load()}catch(e){toast(e.message,"bad")}});
  }

  function ticket(o,isFresh){
    const m=minsAgo(o.created_at),late=m>=LATE;
    return `<article class="tk mb-${SK.MODE_OF(o.mode)}${late?" late":""}${isFresh?" fresh":""}">
      <div class="tk-h"><span class="folio num">#${o.folio}</span><div class="who"><b>${esc(o.customer_name||"Mostrador")}</b><span>${SK.modeChip(o)} <span style="margin-left:4px">${o.channel==="qr"?"QR":"Caja"}</span></span></div><span class="t num">${hm(o.created_at)}<br>${m} min</span></div>
      <ul>${o.items.map(i=>`<li><span class="q num">${i.qty}×</span><span class="nm">${esc(i.name)}</span>${optText(i.options)?`<span class="op">${esc(optText(i.options))}</span>`:""}${i.note?`<span class="nt">→ ${esc(i.note)}</span>`:""}</li>`).join("")}</ul>
      ${o.notes?`<div class="notes">Nota: ${esc(o.notes)}</div>`:""}
      <button class="btn primary lg go" data-ready="${o.id}">Listo</button>
    </article>`;
  }

  start().catch(e=>{$("#app").innerHTML=`<p class="empty">${esc(e.message)}</p>`});
})();

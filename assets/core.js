/* La 'Skina · núcleo compartido (datos, sesión, utilidades de interfaz) */
(function () {
  "use strict";
  const CFG = window.SK_CONFIG || {};
  const TZ = CFG.zonaHoraria || "America/Mexico_City";
  const DEMO = !CFG.supabaseUrl || !CFG.supabaseAnonKey;

  // ---------- utilidades ----------
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = n => { const v = Math.round((+n || 0) * 100) / 100; return (v < 0 ? "-$" : "$") + Math.abs(v).toLocaleString("es-MX", { minimumFractionDigits: 0, maximumFractionDigits: 2 }); };
  const dayKey = d => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d ? new Date(d) : new Date());
  const hm = t => t ? new Intl.DateTimeFormat("es-MX", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(t)) : "";
  const minsAgo = t => Math.max(0, Math.floor((Date.now() - new Date(t).getTime()) / 60000));
  const prettyDay = k => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d).toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long" }); };
  // ---------- opciones y extras ----------
  // Formato: [{name, type:'single'|'multi', required, max, choices:[{name, price, image}]}]
  // Selección: {Grupo: "Opción"} (single) o {Grupo: ["A","B"]} (multi)
  function normOpts(p) {
    const o = p && p.options;
    if (Array.isArray(o)) return o.map(g => ({ name: String(g.name || ""), type: g.type === "multi" ? "multi" : "single", required: g.type === "multi" ? !!g.required : g.required !== false, max: g.max > 0 ? +g.max : null, choices: (g.choices || []).map(c => ({ name: String(c.name || ""), price: +c.price || 0, image: c.image || "" })) })).filter(g => g.name && g.choices.length);
    const io = (p && p.image_options) || {};
    return Object.entries(o || {}).map(([g, ops]) => ({ name: g, type: "single", required: true, max: null, choices: (ops || []).map(c => ({ name: c, price: 0, image: (io[g] && io[g][c]) || "" })) }));
  }
  function defaultSel(p) { const s = {}; normOpts(p).forEach(g => { s[g.name] = g.type === "multi" ? [] : (g.required ? g.choices[0].name : ""); }); return s; }
  // Precio unitario con extras; valida igual que el servidor
  function priceFor(p, sel, loose) {
    sel = sel || {}; let unit = +p.price || 0; const clean = {};
    for (const g of normOpts(p)) {
      const v = sel[g.name];
      if (g.type === "multi") {
        const picked = g.choices.filter(c => Array.isArray(v) && v.includes(c.name));
        if (!loose && g.required && !picked.length) throw new Error("Elige al menos una opción de “" + g.name + "”");
        if (!loose && g.max && picked.length > g.max) throw new Error("Máximo " + g.max + " en “" + g.name + "”");
        picked.forEach(c => unit += c.price);
        if (picked.length) clean[g.name] = picked.map(c => c.name);
      } else {
        const c = g.choices.find(c => c.name === v);
        if (!c) { if (!loose && g.required) throw new Error("Elige “" + g.name + "”"); continue; }
        unit += c.price; clean[g.name] = c.name;
      }
    }
    return { unit, options: clean };
  }
  const imgFor = (p, sel) => {
    for (const g of normOpts(p)) { const v = sel && sel[g.name]; const c = g.type === "single" && g.choices.find(c => c.name === v); if (c && c.image) return c.image; }
    return p.image || "";
  };
  const plus = n => n > 0 ? " +" + money(n) : n < 0 ? " " + money(n) : "";
  // Selector de opciones compartido (menú y punto de venta)
  function optionsHTML(p, sel) {
    return normOpts(p).map((g, gi) => {
      const multi = g.type === "multi";
      const hint = multi ? (g.max ? "Hasta " + g.max : "Opcional") + (g.required ? " · obligatorio" : "") : (g.required ? "" : "Opcional");
      return `<div class="optg" data-g="${gi}"><div class="optg-h"><b>${esc(g.name)}</b>${hint ? `<span>${esc(hint)}</span>` : ""}</div><div class="opts">${g.choices.map((c, ci) => {
        const on = multi ? (sel[g.name] || []).includes(c.name) : sel[g.name] === c.name;
        return `<button type="button" class="opt${multi ? " multi" : ""}${on ? " on" : ""}" data-g="${gi}" data-c="${ci}" aria-pressed="${on}">${esc(c.name)}${c.price ? `<small>${esc(plus(c.price))}</small>` : ""}</button>`;
      }).join("")}</div></div>`;
    }).join("");
  }
  function bindOptions(root, p, sel, onChange) {
    const groups = normOpts(p);
    $$(".opt", root).forEach(b => b.onclick = () => {
      const g = groups[+b.dataset.g], c = g.choices[+b.dataset.c];
      if (g.type === "multi") {
        const cur = (sel[g.name] || []).slice(); const i = cur.indexOf(c.name);
        if (i >= 0) cur.splice(i, 1); else { if (g.max && cur.length >= g.max) { toast("Máximo " + g.max + " en “" + g.name + "”"); return; } cur.push(c.name); }
        sel[g.name] = cur;
      } else sel[g.name] = (!g.required && sel[g.name] === c.name) ? "" : c.name;
      $$(`.opt[data-g="${b.dataset.g}"]`, root).forEach(x => { const cc = g.choices[+x.dataset.c].name; const on = g.type === "multi" ? sel[g.name].includes(cc) : sel[g.name] === cc; x.classList.toggle("on", on); x.setAttribute("aria-pressed", on); });
      if (onChange) onChange(sel);
    });
  }
  // Reduce una foto en el navegador antes de subirla
  function resizeImage(file, maxSide, quality) {
    maxSide = maxSide || 1000; quality = quality || 0.82;
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file); const img = new Image();
      img.onload = () => {
        const k = Math.min(1, maxSide / Math.max(img.width, img.height));
        const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        c.toBlob(b => b ? res(b) : rej(new Error("No se pudo procesar la foto")), "image/jpeg", quality);
      };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error("Ese archivo no es una imagen válida")); };
      img.src = url;
    });
  }
  const blobToDataURL = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(b); });
  // Arma la línea de pedido validada (demo y nube de prueba)
  function buildItem(p, it) {
    if (!p) throw new Error("Un producto ya no está disponible");
    if (p.price == null) throw new Error("“" + p.name + "” no tiene precio todavía");
    if (p.sold_out) throw new Error("“" + p.name + "” está agotado por hoy");
    const qty = Math.max(1, Math.min(20, it.qty | 0 || 1));
    let r; try { r = priceFor(p, it.options); } catch (e) { throw new Error(e.message + " en " + p.name); }
    return { product_id: p.id, name: p.name, qty, unit_price: r.unit, options: r.options, note: (it.note || "").slice(0, 140) };
  }
  // Código de color de La 'Skina por modalidad
  const MODES = { aqui: { label: "Comer aquí", short: "Aquí" }, llevar: { label: "Para llevar", short: "Para llevar" }, domicilio: { label: "A domicilio", short: "Domicilio" }, recoger: { label: "Recolección", short: "Recolección" } };
  const MODE_OF = m => (m === "llevar" || m === "domicilio" || m === "recoger") ? m : "aqui";
  const modeChip = (o, extra) => { const m = MODE_OF(o.mode); return `<span class="mchip m-${m}">${MODES[m].label}${m === "aqui" && o.table_label ? " · Mesa " + esc(o.table_label) : ""}${extra || ""}</span>`; };
  const optText = o => Object.entries(o || {}).map(([k, v]) => Array.isArray(v) ? (v.length ? "+ " + v.join(", ") : "") : v).filter(Boolean).join(" · ");

  function el(html) { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; }

  let toastTimer;
  function toast(msg, kind) {
    let t = $("#sk-toast");
    if (!t) { t = el('<div id="sk-toast" class="toast" role="status"></div>'); document.body.appendChild(t); }
    t.textContent = msg; t.className = "toast show" + (kind ? " " + kind : "");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.className = "toast", 2600);
  }

  // Hoja modal (abajo en celular, centrada en pantallas grandes)
  function sheet(html, opts) {
    closeSheet();
    const bg = el('<div class="sheet-bg" id="sk-sheet"><div class="sheet' + (opts && opts.wide ? " wide" : "") + '" role="dialog" aria-modal="true"></div></div>');
    bg.firstElementChild.innerHTML = html;
    bg.addEventListener("click", e => { if (e.target === bg) closeSheet(); });
    document.body.appendChild(bg);
    document.body.classList.add("noscroll");
    const f = bg.querySelector("[autofocus]"); if (f) setTimeout(() => f.focus(), 30);
    return bg.firstElementChild;
  }
  function closeSheet() { const s = $("#sk-sheet"); if (s) s.remove(); document.body.classList.remove("noscroll"); }
  document.addEventListener("keydown", e => { if (e.key === "Escape") closeSheet(); });


  // Confirmación dentro de la página (sin ventanas del navegador)
  function ask(msg, opts) {
    opts = opts || {};
    return new Promise(res => {
      const s = sheet(`<div class="sheet-head"><div class="grow"><h2>${esc(msg)}</h2>${opts.detail ? `<p class="muted" style="margin-top:6px;font-size:14px">${esc(opts.detail)}</p>` : ""}</div></div>
        ${opts.input ? `<label class="f">${esc(opts.input)}<input class="in" id="askIn" maxlength="140" autofocus></label>` : ""}
        <div class="row" style="margin-top:16px;justify-content:flex-end"><button class="btn" id="askNo">Volver</button><button class="btn ${opts.danger ? "dark" : "primary"}" id="askOk">${esc(opts.ok || "Confirmar")}</button></div>`);
      let done = false;
      const fin = v => { if (done) return; done = true; closeSheet(); res(v); };
      $("#askNo", s).onclick = () => fin(null);
      $("#askOk", s).onclick = () => fin(opts.input ? $("#askIn", s).value.trim() : true);
      s.parentElement.addEventListener("click", e => { if (e.target === s.parentElement) fin(null); });
    });
  }

  // [8.5] Cierre de sesión por inactividad (dispositivos compartidos).
  // Cuenta también el tiempo con la pantalla apagada o la app en segundo plano.
  function idleGuard(minutes, onExpire) {
    if (!(minutes > 0)) return;
    const KEY = "laskina_ultima_actividad", lim = minutes * 60000;
    const now = () => Date.now();
    const get = () => { try { return +localStorage.getItem(KEY) || now(); } catch (e) { return now(); } };
    const touch = () => { try { localStorage.setItem(KEY, String(now())); } catch (e) {} };
    let fired = false;
    const check = () => { if (!fired && now() - get() > lim) { fired = true; onExpire(); } };
    check(); if (fired) return;
    touch();
    let t = 0; const bump = () => { if (now() - t > 15000) { t = now(); touch(); } };
    ["pointerdown", "keydown", "touchstart", "wheel"].forEach(e => document.addEventListener(e, bump, { passive: true }));
    document.addEventListener("visibilitychange", () => { if (!document.hidden) check(); });
    setInterval(check, 60000);
  }

  // [8.28] Celdas CSV seguras: evita fórmulas al abrir en Excel/Sheets (=, +, -, @)
  const csvCell = v => { let x = String(v == null ? "" : v); if (/^[=+\-@\t\r]/.test(x)) x = "'" + x; return '"' + x.replace(/"/g, '""') + '"'; };

  // Aviso sonoro corto (cocina / caja)
  let actx;
  function beep() {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      [0, 0.18].forEach(dt => {
        const o = actx.createOscillator(), g = actx.createGain();
        o.frequency.value = 880; o.connect(g); g.connect(actx.destination);
        g.gain.setValueAtTime(0.0001, actx.currentTime + dt);
        g.gain.exponentialRampToValueAtTime(0.25, actx.currentTime + dt + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + dt + 0.15);
        o.start(actx.currentTime + dt); o.stop(actx.currentTime + dt + 0.16);
      });
    } catch (e) { /* sin audio */ }
  }

  // ============================================================
  // Backend DEMO (localStorage + sincronización entre pestañas)
  // ============================================================
  function demoBackend() {
    const KEY = "laskina_demo_v3";
    const bc = "BroadcastChannel" in window ? new BroadcastChannel("laskina") : null;
    const listeners = new Set();
    const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch (e) { return null; } };
    const write = db => { localStorage.setItem(KEY, JSON.stringify(db)); if (bc) bc.postMessage("change"); listeners.forEach(f => f()); };
    function db() {
      let d = read();
      if (!d) {
        d = { seq: { product: 100, order: 0, inv: 0, exp: 0, close: 0 }, products: (window.SK_SEED_PRODUCTS || []).map(p => Object.assign({}, p)), orders: [], inventory: [], expenses: [], closes: [] };
        d.seq.product = d.products.reduce((m, p) => Math.max(m, p.id), 0);
        localStorage.setItem(KEY, JSON.stringify(d));
      }
      return d;
    }
    const notify = () => listeners.forEach(f => f());
    if (bc) bc.onmessage = notify;
    window.addEventListener("storage", e => { if (e.key === KEY) notify(); });
    const roleKey = "laskina_demo_role";
    const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
    const need = r => { const cur = sessionStorage.getItem(roleKey); if (!cur || (r === "caja" && cur !== "caja")) throw new Error("Sin permiso"); };

    return {
      demo: true,
      async init() { db(); },
      auth: {
        async session() { const r = sessionStorage.getItem(roleKey); return r ? { email: r + "@demo", role: r } : null; },
        async signIn(email) { const r = /cocina/i.test(email) ? "cocina" : "caja"; sessionStorage.setItem(roleKey, r); return { role: r }; },
        async signOut() { sessionStorage.removeItem(roleKey); }
      },
      products: {
        async list(all) { return db().products.filter(p => all || p.active).sort((a, b) => a.sort - b.sort || a.id - b.id); },
        async save(p) {
          need("caja"); const d = db();
          if (p.id) { const i = d.products.findIndex(x => x.id === p.id); d.products[i] = Object.assign(d.products[i], p); }
          else { p.id = ++d.seq.product; p.sort = p.sort != null ? p.sort : p.id; p.active = p.active !== false; d.products.push(p); }
          write(d); return p;
        },
        async remove(id) { need("caja"); const d = db(); d.products = d.products.filter(p => p.id !== id); write(d); },
        async saveMany(list) { need("caja"); const d = db(); list.forEach(p => { const x = d.products.find(y => y.id === p.id); if (x) Object.assign(x, p); }); write(d); },
        async uploadImage(blob) { need("caja"); return blobToDataURL(blob); }
      },
      orders: {
        async create(o) {
          const d = db(); const day = dayKey();
          if (!o.items || !o.items.length) throw new Error("El pedido está vacío");
          const canal = o.canal === "mostrador" && sessionStorage.getItem(roleKey) === "caja" ? "mostrador" : "qr";
          if (canal === "qr" && !String(o.nombre || "").trim()) throw new Error("Escribe tu nombre");
          let total = 0;
          const items = o.items.map(it => { const r = buildItem(d.products.find(x => x.id === it.product_id && x.active), it); total += r.unit_price * r.qty; return r; });
          const folio = d.orders.filter(x => x.business_day === day).reduce((m, x) => Math.max(m, x.folio), 0) + 1;
          const row = { id: ++d.seq.order, folio, business_day: day, public_token: uuid(), channel: canal, customer_name: String(o.nombre || "").trim().slice(0, 40), mode: MODE_OF(o.modo), table_label: MODE_OF(o.modo) === "aqui" ? String(o.mesa || "").slice(0, 12) : "", notes: String(o.notas || "").slice(0, 240), items, total, status: "nuevo", paid: false, payment_method: null, cash_received: null, created_at: new Date().toISOString(), prepared_at: null, delivered_at: null, paid_at: null, cancel_reason: "" };
          d.orders.push(row); write(d);
          return { id: row.id, folio: row.folio, token: row.public_token, total: row.total };
        },
        async status(id, token) { const o = db().orders.find(x => x.id === id && x.public_token === token); return o ? { folio: o.folio, status: o.status, total: o.total } : null; },
        async list(opts) {
          need("cocina"); opts = opts || {};
          return db().orders.filter(o => (!opts.day || o.business_day === opts.day) && (!opts.from || o.business_day >= opts.from) && (!opts.to || o.business_day <= opts.to)).sort((a, b) => a.id - b.id);
        },
        async markPrepared(id, listo) {
          need("cocina"); const d = db(); const o = d.orders.find(x => x.id === id);
          if (o && (o.status === "nuevo" || o.status === "preparado")) { o.status = listo === false ? "nuevo" : "preparado"; o.prepared_at = listo === false ? null : new Date().toISOString(); write(d); }
        },
        async update(id, patch) { need("caja"); const d = db(); const o = d.orders.find(x => x.id === id); Object.assign(o, patch); write(d); return o; },
        subscribe(cb) { listeners.add(cb); return () => listeners.delete(cb); }
      },
      table(name) {
        const key = { inventory: "inventory", expenses: "expenses", cash_closes: "closes" }[name];
        const seqKey = { inventory: "inv", expenses: "exp", cash_closes: "close" }[name];
        return {
          async list(f) { need("caja"); let rows = db()[key].slice(); if (f && f.from) rows = rows.filter(r => r.day >= f.from); if (f && f.to) rows = rows.filter(r => r.day <= f.to); return rows.sort((a, b) => b.id - a.id); },
          async save(r) {
            need("caja"); const d = db();
            if (r.id) { const i = d[key].findIndex(x => x.id === r.id); d[key][i] = Object.assign(d[key][i], r, { updated_at: new Date().toISOString() }); }
            else { r.id = ++d.seq[seqKey]; r.created_at = new Date().toISOString(); if (!r.day && name !== "inventory") r.day = dayKey(); d[key].push(r); }
            write(d); return r;
          },
          async remove(id) { need("caja"); const d = db(); d[key] = d[key].filter(x => x.id !== id); write(d); }
        };
      },
      audit: { async list() { return null; } },
      async reset() { localStorage.removeItem(KEY); notify(); if (bc) bc.postMessage("change"); }
    };
  }

  // ============================================================
  // Backend SUPABASE
  // ============================================================
  function supaBackend() {
    let sb, roleCache = null;
    const chk = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
    const loadLib = () => new Promise((res, rej) => {
      if (window.supabase) return res();
      const s = document.createElement("script");
      // [ISO 27002 8.8] Copia local y fija de supabase-js (sin CDN de terceros en tiempo de ejecución)
      s.src = "assets/vendor/supabase-js-2.118.0.js";
      s.onload = res; s.onerror = () => rej(new Error("No se pudo cargar Supabase. Revisa la conexión."));
      document.head.appendChild(s);
    });
    async function role() {
      if (roleCache) return roleCache;
      const { data: { user } } = await sb.auth.getUser();
      if (!user) return null;
      const r = chk(await sb.from("staff").select("role").eq("user_id", user.id).maybeSingle());
      roleCache = r ? r.role : null; return roleCache;
    }
    const tbl = name => ({
      async list(f) {
        let q = sb.from(name).select("*");
        if (f && f.from) q = q.gte("day", f.from);
        if (f && f.to) q = q.lte("day", f.to);
        return chk(await q.order("id", { ascending: false }));
      },
      async save(r) {
        const row = Object.assign({}, r); delete row.created_at;
        if (name === "inventory") row.updated_at = new Date().toISOString();
        if (row.id) { const id = row.id; delete row.id; return chk(await sb.from(name).update(row).eq("id", id).select().single()); }
        delete row.id; return chk(await sb.from(name).insert(row).select().single());
      },
      async remove(id) { chk(await sb.from(name).delete().eq("id", id)); }
    });
    return {
      demo: false,
      async init() {
        await loadLib();
        // [8.5] Solo correo+contraseña: no se aceptan sesiones inyectadas por la URL
        sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
      },
      auth: {
        async session() { const { data } = await sb.auth.getSession(); if (!data.session) return null; return { email: data.session.user.email, role: await role() }; },
        async signIn(email, password) { chk(await sb.auth.signInWithPassword({ email, password })); roleCache = null; return { role: await role() }; },
        async signOut() { roleCache = null; await sb.auth.signOut({ scope: "local" }); }  // cierra este dispositivo sin tumbar los demás
      },
      products: {
        async list() { return chk(await sb.from("products").select("*").order("sort").order("id")); },
        async save(p) {
          const row = { name: p.name, description: p.description || "", category: p.category || "General", price: p.price, options: normOpts(p), image: p.image || "", image_options: {}, badge: p.badge || "", sold_out: !!p.sold_out, active: p.active !== false, updated_at: new Date().toISOString() };
          if (p.sort != null) row.sort = p.sort;
          if (p.id) return chk(await sb.from("products").update(row).eq("id", p.id).select().single());
          return chk(await sb.from("products").insert(row).select().single());
        },
        async remove(id) { chk(await sb.from("products").delete().eq("id", id)); },
        async saveMany(list) { for (const p of list) { const row = {}; ["sort", "category", "sold_out", "active"].forEach(k => { if (k in p) row[k] = p[k]; }); chk(await sb.from("products").update(row).eq("id", p.id)); } },
        async uploadImage(blob) {
          const path = "p/" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7) + ".jpg";
          chk(await sb.storage.from("menu").upload(path, blob, { contentType: "image/jpeg", cacheControl: "31536000", upsert: false }));
          return sb.storage.from("menu").getPublicUrl(path).data.publicUrl;
        }
      },
      orders: {
        async create(o) {
          return chk(await sb.rpc("crear_pedido", { p_items: o.items.map(i => ({ product_id: i.product_id, qty: i.qty, options: i.options || {}, note: i.note || "" })), p_nombre: o.nombre || "", p_modo: o.modo || "aqui", p_mesa: o.mesa || "", p_notas: o.notas || "", p_canal: o.canal || "qr" }));
        },
        async status(id, token) { return chk(await sb.rpc("estado_pedido", { p_id: id, p_token: token })); },
        async list(opts) {
          opts = opts || {}; let q = sb.from("orders").select("*");
          if (opts.day) q = q.eq("business_day", opts.day);
          if (opts.from) q = q.gte("business_day", opts.from);
          if (opts.to) q = q.lte("business_day", opts.to);
          return chk(await q.order("id"));
        },
        async markPrepared(id, listo) { chk(await sb.rpc("marcar_preparado", { p_id: id, p_listo: listo !== false })); },
        async update(id, patch) { return chk(await sb.from("orders").update(patch).eq("id", id).select().single()); },
        subscribe(cb) {
          const ch = sb.channel("orders-" + Math.random().toString(36).slice(2)).on("postgres_changes", { event: "*", schema: "public", table: "orders" }, () => cb()).subscribe();
          const iv = setInterval(cb, 30000);
          const vis = () => { if (!document.hidden) cb(); };
          document.addEventListener("visibilitychange", vis);
          return () => { sb.removeChannel(ch); clearInterval(iv); document.removeEventListener("visibilitychange", vis); };
        }
      },
      table: tbl,
      audit: { async list(limit) { return chk(await sb.from("audit_log").select("*").order("at", { ascending: false }).limit(limit || 200)); } }
    };
  }

  // ============================================================
  // Backend NUBE DE PRUEBA (base compartida del artefacto de Claude)
  // Se usa solo cuando la página está publicada en Claude y no hay
  // Supabase configurado. Sincroniza entre dispositivos de la misma cuenta.
  // ============================================================
  function cloudBackend(db) {
    const roleKey = "laskina_demo_role";
    const ss = { get: k => { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, v); } catch (e) {} }, del: k => { try { sessionStorage.removeItem(k); } catch (e) {} } };
    const cache = { products: [], orders: [] };
    const listeners = new Set();
    const emit = () => listeners.forEach(f => { try { f(); } catch (e) { console.warn(e); } });
    const need = r => { const cur = ss.get(roleKey); if (!cur || (r === "caja" && cur !== "caja")) throw new Error("Sin permiso"); };
    const winStart = dayKey(Date.now() - 2 * 86400000);
    const newId = () => Date.now() * 100 + Math.floor(Math.random() * 100);
    const clean = o => JSON.parse(JSON.stringify(o));
    const errMsg = e => (e && e.code === "resource_exhausted") ? "Demasiadas operaciones, espera un momento." : (e && e.code === "quota_exceeded") ? "La base de prueba está llena." : (e && e.message) || "No se pudo guardar. Revisa la conexión.";
    const wrap = async fn => { try { return await fn(); } catch (e) { throw new Error(errMsg(e)); } };

    function watch(key, query) {
      return new Promise(res => {
        const t = setTimeout(res, 10000);
        query.onSnapshot(s => {
          cache[key] = s.docs.map(d => d.data()).filter(Boolean);
          if (!s.metadata || !s.metadata.fromCache) { clearTimeout(t); res(); }
          emit();
        }, e => { clearTimeout(t); console.warn("db", e); res(); });
      });
    }
    async function nextFolio(day) {
      const local = () => cache.orders.filter(o => o.business_day === day).reduce((m, o) => Math.max(m, o.folio || 0), 0) + 1;
      const ref = db.doc("config/folio");
      const me = "t" + Math.random().toString(36).slice(2);
      for (let i = 0; i < 6; i++) {
        try {
          const r = await ref.acquire({ holder: me, ttlMs: 4000 });
          if (r.acquired) {
            const s = await ref.get(); const d = s.exists ? s.data() : {};
            const n = Math.max(d.day === day ? (d.n || 0) + 1 : 1, local());
            await ref.set({ day, n }); return n;
          }
        } catch (e) { break; }
        await new Promise(r => setTimeout(r, 250 + Math.random() * 300));
      }
      return local();
    }
    const T = { inventory: "inventory", expenses: "expenses", cash_closes: "cash_closes" };

    return {
      demo: true, cloud: true,
      async init() {
        await watch("products", db.collection("products"));
        if (!cache.products.length && window.SK_SEED_PRODUCTS) {
          for (const p of window.SK_SEED_PRODUCTS) { try { await db.doc("products/p" + p.id).set(clean(p)); } catch (e) { console.warn(e); break; } }
        }
        await watch("orders", db.collection("orders").where("business_day", ">=", winStart));
      },
      auth: {
        async session() { const r = ss.get(roleKey); return r ? { email: r + "@prueba", role: r } : null; },
        async signIn(email) { const r = /cocina/i.test(email) ? "cocina" : "caja"; ss.set(roleKey, r); return { role: r }; },
        async signOut() { ss.del(roleKey); }
      },
      products: {
        async list(all) { return cache.products.filter(p => all || p.active).slice().sort((a, b) => a.sort - b.sort || a.id - b.id); },
        async save(p) {
          need("caja"); const row = clean(p);
          if (!row.id) { row.id = cache.products.reduce((m, x) => Math.max(m, x.id), 0) + 1; row.sort = row.sort != null ? row.sort : row.id; row.active = row.active !== false; }
          await wrap(() => db.doc("products/p" + row.id).set(row)); return row;
        },
        async remove(id) { need("caja"); await wrap(() => db.doc("products/p" + id).delete()); },
        async saveMany(list) { need("caja"); for (const p of list) { const cur = cache.products.find(x => x.id === p.id); if (cur) await wrap(() => db.doc("products/p" + p.id).set(clean(Object.assign({}, cur, p)))); } },
        async uploadImage(blob) {
          need("caja"); let b = blob;
          if (b.size > 150000) b = await resizeImage(b, 700, 0.72);
          if (b.size > 190000) throw new Error("La foto es muy pesada para la base de prueba");
          return blobToDataURL(b);
        }
      },
      orders: {
        async create(o) {
          const day = dayKey();
          if (!o.items || !o.items.length) throw new Error("El pedido está vacío");
          const canal = o.canal === "mostrador" && ss.get(roleKey) === "caja" ? "mostrador" : "qr";
          if (canal === "qr" && !String(o.nombre || "").trim()) throw new Error("Escribe tu nombre");
          let total = 0;
          const items = o.items.map(it => { const r = buildItem(cache.products.find(x => x.id === it.product_id && x.active), it); total += r.unit_price * r.qty; return r; });
          const folio = await nextFolio(day);
          const row = { id: newId(), folio, business_day: day, public_token: Math.random().toString(36).slice(2) + Date.now().toString(36), channel: canal, customer_name: String(o.nombre || "").trim().slice(0, 40), mode: MODE_OF(o.modo), table_label: MODE_OF(o.modo) === "aqui" ? String(o.mesa || "").slice(0, 12) : "", notes: String(o.notas || "").slice(0, 240), items, total, status: "nuevo", paid: false, payment_method: null, cash_received: null, created_at: new Date().toISOString(), prepared_at: null, delivered_at: null, paid_at: null, cancel_reason: "" };
          await wrap(() => db.doc("orders/o" + row.id).set(row));
          return { id: row.id, folio: row.folio, token: row.public_token, total: row.total };
        },
        async status(id, token) {
          const s = await db.doc("orders/o" + id).get().catch(() => null);
          const o = s && s.exists ? s.data() : null;
          return o && o.public_token === token ? { folio: o.folio, status: o.status, total: o.total } : null;
        },
        async list(opts) {
          need("cocina"); opts = opts || {};
          let rows = cache.orders;
          const from = opts.day || opts.from;
          if (from && from < winStart) {
            let q = db.collection("orders").where("business_day", ">=", from);
            const to = opts.day || opts.to; if (to) q = q.where("business_day", "<=", to);
            rows = (await wrap(() => q.get())).docs.map(d => d.data());
          }
          return rows.filter(o => (!opts.day || o.business_day === opts.day) && (!opts.from || o.business_day >= opts.from) && (!opts.to || o.business_day <= opts.to)).slice().sort((a, b) => a.id - b.id);
        },
        async markPrepared(id, listo) {
          need("cocina");
          const o = cache.orders.find(x => x.id === id);
          if (o && (o.status === "nuevo" || o.status === "preparado")) await wrap(() => db.doc("orders/o" + id).update({ status: listo === false ? "nuevo" : "preparado", prepared_at: listo === false ? null : new Date().toISOString() }));
        },
        async update(id, patch) { need("caja"); await wrap(() => db.doc("orders/o" + id).update(clean(patch))); return Object.assign({}, cache.orders.find(x => x.id === id), patch); },
        subscribe(cb) { listeners.add(cb); return () => listeners.delete(cb); }
      },
      table(name) {
        const col = T[name];
        return {
          async list(f) {
            need("caja");
            let rows = (await wrap(() => db.collection(col).get())).docs.map(d => d.data());
            if (f && f.from) rows = rows.filter(r => r.day >= f.from);
            if (f && f.to) rows = rows.filter(r => r.day <= f.to);
            return rows.sort((a, b) => b.id - a.id);
          },
          async save(r) {
            need("caja"); const row = clean(r);
            if (!row.id) { row.id = newId(); row.created_at = new Date().toISOString(); if (!row.day && name !== "inventory") row.day = dayKey(); }
            else row.updated_at = new Date().toISOString();
            await wrap(() => db.doc(col + "/r" + row.id).set(row)); return row;
          },
          async remove(id) { need("caja"); await wrap(() => db.doc(col + "/r" + id).delete()); }
        };
      },
      audit: { async list() { return null; } },
      // Borra pedidos, inventario, gastos y cortes de prueba (deja el menú)
      async reset() {
        need("caja");
        for (const c of ["orders", "inventory", "expenses", "cash_closes"]) {
          const snap = await db.collection(c).get();
          for (const d of snap.docs) { try { await db.doc(c + "/" + d.id).delete(); } catch (e) { console.warn(e); } }
        }
        try { await db.doc("config/folio").delete(); } catch (e) {}
      }
    };
  }

  // El backend se elige al iniciar: Supabase si está configurado; si no,
  // la base compartida de Claude cuando la página corre publicada; si no, demo local.
  const api = {
    demo: true,
    async init() {
      if (api._ready) return api._ready;
      api._ready = (async () => {
        let impl;
        if (!DEMO) impl = supaBackend();
        else {
          let db = null;
          try { if (window.claude && typeof window.claude.use === "function") db = await window.claude.use("db"); } catch (e) { db = null; }
          impl = db ? cloudBackend(db) : demoBackend();
        }
        const init = impl.init; delete impl.init;
        Object.assign(api, impl);
        await init.call(impl);
      })();
      return api._ready;
    }
  };

  // ---------- pantalla de acceso del personal ----------
  // Resuelve con el rol cuando hay sesión válida para alguno de los roles permitidos.
  async function requireStaff(allowed, mount) {
    const s = await api.auth.session();
    if (s && s.role && allowed.includes(s.role)) return s.role;
    return new Promise(resolve => {
      const demo = api.demo;
      mount.innerHTML = `
        <div class="login">
          <img src="assets/logo.png" alt="La ’Skina" class="login-logo">
          <h1>Acceso del personal</h1>
          ${s && !allowed.includes(s.role) ? `<p class="err">Tu usuario (${esc(s.role || "sin rol")}) no tiene acceso a esta área.</p>` : ""}
          ${demo ? `
            <p class="muted">${api.cloud ? "Prueba en línea: elige con qué usuario entrar en este dispositivo." : "Modo demo: elige con qué usuario entrar."}</p>
            <div class="stack">
              ${allowed.includes("caja") ? '<button class="btn primary lg" data-demo="caja">Entrar como Caja</button>' : ""}
              ${allowed.includes("cocina") ? '<button class="btn lg" data-demo="cocina">Entrar como Cocina</button>' : ""}
            </div>` : `
            <form class="stack" id="loginForm">
              <label class="f">Correo<input class="in" type="email" name="email" required autocomplete="username"></label>
              <label class="f">Contraseña<input class="in" type="password" name="password" required autocomplete="current-password"></label>
              <p class="err" id="loginErr" hidden></p>
              <button class="btn primary lg" type="submit">Entrar</button>
            </form>`}
        </div>`;
      const done = r => { if (allowed.includes(r)) { try { localStorage.setItem("laskina_ultima_actividad", String(Date.now())); } catch (e) {} resolve(r); } else { const e = $("#loginErr"); if (e) { e.hidden = false; e.textContent = "Este usuario no tiene acceso a esta área."; } } };
      $$("[data-demo]", mount).forEach(b => b.onclick = async () => { const r = (await api.auth.signIn(b.dataset.demo)).role; done(r); });
      const f = $("#loginForm", mount);
      if (f) f.onsubmit = async e => {
        e.preventDefault(); const err = $("#loginErr");
        err.hidden = true;
        try { const r = (await api.auth.signIn(f.email.value.trim(), f.password.value)).role; if (!r) { err.hidden = false; err.textContent = "Tu usuario no tiene rol asignado (caja o cocina)."; return; } done(r); }
        catch (x) { err.hidden = false; err.textContent = /invalid/i.test(x.message) ? "Correo o contraseña incorrectos." : x.message; }
      };
    });
  }

  window.SK = { CFG, DEMO, api, idleGuard, csvCell, $, $$, esc, money, plus, imgFor, normOpts, defaultSel, priceFor, optionsHTML, bindOptions, resizeImage, MODES, MODE_OF, modeChip, dayKey, hm, minsAgo, prettyDay, optText, el, toast, sheet, closeSheet, ask, beep, requireStaff, framed: window.top !== window };
})();

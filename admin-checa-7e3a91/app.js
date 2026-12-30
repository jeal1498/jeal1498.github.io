// Checa Admin: centro de control, salud y calidad (E6/E7). Sin dependencias propias; habla solo con las funciones
// public.admin_* (comprueban el rol en el servidor y registran cada consulta). Todo dato se pinta con textContent
// (nada de innerHTML con datos). Solo recuerda, mientras la pestaña esté abierta, filtros y página (sessionStorage), y el tema. Ningún dato inventado: sin datos → gris «sin datos».
(function () {
  "use strict";
  var cli = null, yo = null, correo = "", falloCarga = false, filtrosAbiertos = false, colaErrores = [], dirCola = 1, scrollErrores = 0, restaurarScroll = null, ultimaClave = "", vista = "hoy", param = null, pag = { errores: 1, ofertas: 1 }, F = {}, dias = 1, verG = (function () { try { var v = localStorage.getItem("checa-ver"); return v && /^\d+(\.\d+){1,2}$/.test(v) && Number(v.split(".")[0]) >= 11 ? v : "11.1.1"; } catch (e) { return "11.1.1"; } })();
  var urgentes = null, buscarEq = "", filtroRestaurado = false;
  function totalPend() { return urgentes || 0; }
  var SVG = "http://www.w3.org/2000/svg";
  // Cuatro pestañas, una pregunta cada una: ¿qué pasa? ¿qué decido? ¿qué tan bien va? ¿cómo está configurado?
  var MODULOS = [["hoy", "Hoy", "Hoy"], ["revisar", "Revisar", "Revisar"], ["calidad", "Calidad", "Calidad"], ["ajustes", "Ajustes", "Ajustes"]];
  // Subpestañas: [id, nombre]. La primera es la que se abre por omisión.
  var SUB_PREGUNTA = { resumen: "¿La app está leyendo bien las ofertas?", versiones: "¿La versión nueva lee mejor que la anterior?", ia: "¿La IA ayuda a revisar o solo gasta?", conductores: "¿A quién le falla más la lectura?" };
  var SUBS = {}; // V3.47: Calidad ya no tiene subpestañas; #calidad/versiones, /ia, /conductores bajan a su sección.
  // Rutas de antes (#errores, #ofertas…) → [pestaña, subpestaña]. Mantienen vivos los enlaces guardados.
  var ANTIGUAS = { inicio: ["hoy", null], errores: ["revisar", null], ofertas: ["revisar", "historial"], versiones: ["calidad", "versiones"],
                   dispositivos: ["calidad", "conductores"], ia: ["calidad", "ia"], config: ["ajustes", null] };
  function traducir(v, p) {
    if (v === "errores" && p) return ["revisar", String(p)];
    if (ANTIGUAS[v]) return ANTIGUAS[v];
    return [v, p || null];
  }
  function esId(p) { return p !== null && p !== undefined && /^\d+$/.test(String(p)); }
  function enDetalle() { return vista === "revisar" && esId(param); }
  function enLectura() { return vista === "revisar" && (esId(param) || param === "capturas"); }
  function enListaErrores() { return vista === "revisar" && !esId(param) && param !== "capturas"; }
  var ESTADO = { operativo: "ok", degradado: "aviso", fuera_de_servicio: "mal", sin_comprobar: "nd", sin_datos: "nd", no_aplicable: "nd",
                 verde: "ok", amarillo: "aviso", amarillo_parcial: "aviso", rojo: "mal", gris: "nd" };
  // Palabras de todos los días: quien lo lee no tiene que ser técnico.
  var TEXTO = { operativo: "Bien", degradado: "Con problemas", fuera_de_servicio: "No funciona", sin_comprobar: "Sin comprobar",
                sin_datos: "Aún no se sabe", no_aplicable: "No aplica", verde: "Todo bien", amarillo: "Con avisos", amarillo_parcial: "Faltan datos",
                rojo: "Hay un problema", gris: "Aún no se sabe" };
  var RESPUESTA = { operativo: "Sí, funciona.", degradado: "Funciona, pero con problemas.", fuera_de_servicio: "No funciona.", sin_comprobar: "Todavía no se comprueba.",
                    sin_datos: "Aún no se sabe: faltan datos.", no_aplicable: "No aplica por ahora." };
  var ORDEN = { fuera_de_servicio: 0, degradado: 1, operativo: 2, sin_comprobar: 3, sin_datos: 4, no_aplicable: 5 };
  // clave del componente → [pregunta, qué significa]
  var PREGUNTA = {
    base_de_datos: ["¿Responde tu base de datos?", "Es donde se guarda todo. Si no responde, no se puede ver nada de lo demás."],
    api: ["¿Funciona esta página?", "Comprueba que Checa Admin puede pedir datos al servidor."],
    ingesta: ["¿Llegan datos de la app?", "Los teléfonos mandan sus lecturas a tu base de datos. Si pasa un día sin llegar nada, aquí te avisa."],
    aplicacion_android: ["¿Alguien usa la app?", "Cuenta los teléfonos que mandaron algo en los últimos días."],
    ocr: ["¿El teléfono lee el texto de la pantalla?", "Es el primer paso: convertir lo que se ve en texto. Si falla mucho, la app no puede leer ofertas."],
    interpretacion: ["¿La app entiende tarifa, km y minutos?", "Es el segundo paso: sacar los números del texto. Se mide cuando hay suficientes casos."],
    revision_ia: ["¿El revisor automático funciona?", "Es la segunda opinión que revisa lo que lee la app. Si se acaba el saldo, aquí lo dirá."],
    almacenamiento: ["¿Se guardan las capturas?", "Las capturas de pantalla que ayudan a revisar errores. Se borran solas a los 7 días."],
    play_billing: ["¿Funcionan los cobros de Google Play?", "Todavía no existen; se activan antes del 1 de febrero de 2027."]
  };
  // gravedad del servidor → palabra clara
  var GRAVEDAD = { alta: "URGENTE", media: "REVISAR", baja: "NO URGENTE" };

  function el(tag, attrs, hijos) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (attrs[k] === null || attrs[k] === undefined) return;
      if (k === "texto") e.textContent = attrs[k];
      else if (k === "clase") e.className = attrs[k];
      else if (k.slice(0, 2) === "on") e.addEventListener(k.slice(2), attrs[k]);
      else e.setAttribute(k, attrs[k]);
    });
    (hijos || []).forEach(function (h) { if (h) e.appendChild(typeof h === "string" ? document.createTextNode(h) : h); });
    return e;
  }
  function sv(tag, attrs, hijos) {
    var e = document.createElementNS(SVG, tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    (hijos || []).forEach(function (h) { e.appendChild(h); });
    return e;
  }
  // Íconos de línea para la barra (solo formas; sin texto del servidor).
  var ICONOS = { hoy: "M3 11.5 12 4l9 7.5M5.5 9.5V20h13V9.5", revisar: "M7 3.5h10a3 3 0 0 1 3 3v11a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3v-11a3 3 0 0 1 3-3zM8.5 12l2.5 2.5 4.5-5",
                 calidad: "M4 20v-7M10 20V6M16 20v-9M21 20H3", ajustes: "M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M8 14v6",
                 buscar: "M11 4.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM16 16l4.5 4.5",
                 ia: "M7 6h10a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3zM12 6V3M9 12h.01M15 12h.01M9.5 15.5h5",
                 dinero: "M12 3v18M16.5 7.5c0-1.7-2-3-4.5-3s-4.5 1.3-4.5 3 2 2.6 4.5 3 4.5 1.3 4.5 3-2 3-4.5 3-4.5-1.3-4.5-3",
                 personas: "M9 4.8a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4zM3 20c.6-3.4 3-5.5 6-5.5s5.4 2.1 6 5.5M16 5a3 3 0 0 1 0 6M18 14.8c1.7.7 2.7 2.6 3 5.2",
                 disco: "M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3",
                 campana: "M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5h4", lista: "M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01",
                 luna: "M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" };
  function icono(id) {
    return sv("svg", { viewBox: "0 0 24 24", "aria-hidden": "true", class: "ico", fill: "none", stroke: "currentColor", "stroke-width": "1.8", "stroke-linecap": "round", "stroke-linejoin": "round" }, [sv("path", { d: ICONOS[id] })]);
  }
  function aviso(t, reintentar, detalle) {
    var a = document.getElementById("aviso"); a.textContent = "";
    if (!t) { a.hidden = true; return; }
    var sinRed = reintentar && navigator.onLine === false;
    a.appendChild(el("span", { clase: "aviso-t", texto: sinRed ? "Sin internet. Toca Reintentar cuando vuelva la señal." : t }));
    if (reintentar) { var mm = Math.floor((Date.now() - ultima) / 60000); a.appendChild(el("small", { texto: "Último dato bueno: " + (mm < 1 ? "hace un momento" : "hace " + mm + " min") })); }
    if (detalle && !sinRed) a.appendChild(el("small", { texto: detalle }));
    if (reintentar) a.appendChild(el("button", { type: "button", texto: "Reintentar", onclick: function () { pintar(); } }));
    a.appendChild(el("button", { type: "button", clase: "cerrar-aviso", texto: "Cerrar", "aria-label": "Cerrar aviso", onclick: function () { aviso(""); } }));
    a.hidden = false;
  }
  function toast(t, accion, ms) {
    var x = el("div", { id: "toast", role: "status" }, [el("span", { texto: t })].concat(accion ? [el("button", { type: "button", id: "toast-accion", texto: accion.texto, onclick: accion.onclick })] : []));
    if (accion) x.setAttribute("data-v", "1");
    var v = document.getElementById("toast"); if (v) v.remove();
    document.body.appendChild(x); setTimeout(function () { if (x.isConnected) x.remove(); }, ms || 3000);
  }
  function casos(k, n) {
    var nulo = function (v) { return v === undefined || v === null; };
    return nulo(n) ? (nulo(k) ? "" : String(k)) : nulo(k) ? n + " casos" : k + " de " + n + " casos";
  }
  function txt(v) { return v === null || v === undefined || v === "" ? "—" : String(v); }
  function pct(v) { return v === null || v === undefined ? "—" : (Number(v) * 100).toFixed(1) + " %"; }
  var TZ = "America/Mexico_City";
  function iso(d) { return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d); }
  function hora(f) { var d = new Date(f); return !f || isNaN(d) ? "—" : new Intl.DateTimeFormat("es-MX", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(d); }
  // «hoy 20:10», «ayer 08:05», «12 nov 20:10»: siempre en hora de México, nunca en UTC.
  function fechaHora(f) {
    var d = new Date(f); if (!f || isNaN(d)) return "—";
    var dia = iso(d), hoy = iso(new Date()), ayer = iso(new Date(Date.now() - 864e5));
    var pre = dia === hoy ? "hoy" : dia === ayer ? "ayer" : new Intl.DateTimeFormat("es-MX", { timeZone: TZ, day: "numeric", month: "short" }).format(d).replace(".", "");
    return pre + " " + hora(f);
  }
  function rango() {
    return { desde: (F.desde || iso(new Date(Date.now() - dias * 864e5))) + "T06:00:00Z", hasta: (F.hasta || iso(new Date(Date.now() + 864e5))) + "T06:00:00Z" };
  }
  function esc(s) { return s; }
  function punto(estado) { return el("span", { clase: "punto " + (ESTADO[estado] || "nd"), role: "img", "aria-label": TEXTO[estado] || estado, title: TEXTO[estado] || estado }); }
  function insignia(estado) { return el("span", { clase: "insignia " + (ESTADO[estado] || "nd"), texto: TEXTO[estado] || estado }); }

  // Mientras la base no tenga p_version/p_app, reintenta sin ellos (los números quedan sin filtrar, la lista sí se filtra aquí).
  async function llamarVer(fn, args, swr) {
    var r = await llamar(fn, args, swr);
    if (r === null && args && ("p_version" in args || "p_app" in args)) { var a = Object.assign({}, args); delete a.p_version; delete a.p_app; r = await llamar(fn, a, swr); }
    return r;
  }
  // Datos al instante: con swr se devuelve lo último guardado y se actualiza por detrás; si cambió, se vuelve a pintar.
  function swrLeer(k) { try { var t = localStorage.getItem("checa-swr:" + k); return t ? JSON.parse(t) : null; } catch (e) { return null; } }
  function swrGuardar(k, d) { try { localStorage.setItem("checa-swr:" + k, JSON.stringify(d)); } catch (e) { /* sin almacenamiento */ } }
  var swrRepintado = {};
  // V3.71 (Eduardo, 22 dic 2026): antes, cada dato nuevo que llegaba por detrás repintaba toda la vista, y cada repintado
  // volvía a pedir todo (unas 140 consultas en 10 s). Ahora los datos nuevos se juntan y se repinta una sola vez,
  // y como mucho una vez por minuto por esta vía.
  var swrPend = null, swrUltimo = 0;
  function swrRepintar() {
    if (swrPend || Date.now() - swrUltimo < 60000) return;
    swrPend = setTimeout(function () { swrPend = null; if (document.hidden || !window.Admin || !window.Admin.pintar) return; swrUltimo = Date.now(); window.Admin.pintar(); }, 1200);
  }
  var LECTURAS = /^admin_(salud|revisar_resumen|hechas_hoy|costos|metricas|calidad|versiones|ia|ia_precision|errores|errores_lista|capturas_pendientes|dispositivos|dispositivos_version|ofertas|costo_usuarios|bitacora|muestra_precision|progreso_revision|revisar_tabla|examen_resultados|banco_pendientes|banco_caso)$/;
  async function llamar(fn, args, swr, callado) {
    // V3.65 (Eduardo, 22 dic 2026): en Calidad siempre datos al momento, nunca la copia guardada.
    // V3.67: Revisar también (una copia vieja abría un caso ya revisado).
    if (swr && (vista === "calidad" || vista === "revisar" || vista === "errores")) swr = false;
    if (swr) {
      var k = fn + JSON.stringify(args || {}), c = swrLeer(k);
      if (c) {
        llamar(fn, args, false, true).then(function (d) {
          if (d && JSON.stringify(d) !== JSON.stringify(c)) { swrGuardar(k, d); swrRepintar(); }
        });
        return c;
      }
      var d0 = await llamar(fn, args); if (d0) swrGuardar(k, d0); return d0;
    }
    if (!callado) aviso("");
    var r;
    var esLectura = LECTURAS.test(fn) || fn === "admin_config";
    try { r = await cli.rpc(fn, args || {}); } catch (e) { r = { error: { message: String(e && e.message || e) } }; }
    // V3.71: una lectura que falla (tardó de más o se cortó la conexión) se pide otra vez sola, 1.5 s después; las escrituras nunca se repiten.
    if (r.error && esLectura) {
      await new Promise(function (ok) { setTimeout(ok, 1500); });
      try { r = await cli.rpc(fn, args || {}); } catch (e) { r = { error: { message: String(e && e.message || e) } }; }
    }
    // Una actualización por detrás que falla no avisa: ya se ve el dato guardado.
    if (r.error && callado) return null;
    if (r.error && !r.error.code && /failed to fetch|network|load failed/i.test(r.error.message || "")) { falloCarga = true; aviso("No hay conexión con el servidor. Revisa tu internet e intenta de nuevo.", true); return null; }
    if (r.error) { falloCarga = true; aviso("No pudimos cargar los datos. Intenta de nuevo en un momento.", true, "Detalle técnico: " + (r.error.message || r.error.code || "desconocido")); return null; }
    var d = r.data;
    if (d && d.error) { aviso(d.error === "no_autorizado" ? "No autorizado: tu cuenta no es administradora." : d.error === "no_existe" ? "No existe ese registro." : d.error === "veredicto_invalido" ? "El veredicto no es válido: revisa los valores (la oferta necesita tarifa, distancia y tiempo mayores que cero)." : d.error === "revision_invalida" ? "La revisión no es válida: revisa los valores o el motivo." : d.error === "objetivo_o_evidencia" ? "No se puede comprobar la captura de este caso: no admite veredicto." : "Filtro inválido: " + d.error); return null; }
    return d;
  }
  function ir(v, p) {
    var t = traducir(v, p); v = t[0]; p = t[1];
    if (enListaErrores()) scrollErrores = window.scrollY;
    vista = v; param = p || null;
    if (location.hash !== "#" + v + (p ? "/" + p : "")) { try { history.pushState(null, "", "#" + v + (p ? "/" + p : "")); } catch (e) { /* sin historial */ } }
    restaurarScroll = enListaErrores() ? scrollErrores : null; if (restaurarScroll === null) window.scrollTo(0, 0); pintar();
  }
  function enlace(texto, v, p) { return el("a", { href: "#" + v + (p ? "/" + p : ""), clase: "enlace", texto: texto, onclick: function (ev) { ev.preventDefault(); ir(v, p); } }); }

  // ---------- componentes visuales ----------
  function tarjeta(t, extra) {
    var est = t.estado || (t.n !== undefined && t.n !== null && t.n < 30 ? "insuficiente" : null);
    var valor = t.valor === undefined || t.valor === null ? (t.k !== undefined && t.n ? (t.k / t.n) : null) : t.valor;
    var texto = valor === null ? "—" : (t.unidad && t.unidad.indexOf("proporci") === 0 ? pct(valor) : String(valor));
    return el("div", { clase: "tarjeta", "data-clave": t.clave }, [
      el("div", { clase: "detalle", texto: t.nombre }),
      el("div", { clase: "valor", texto: texto }),
      el("div", { clase: "detalle", texto: casos(t.k, t.n) + (t.unidad && t.unidad.indexOf("proporci") !== 0 ? " · " + t.unidad : "") }),
      est ? el("span", { clase: "etiqueta " + (est === "suficiente" ? "ok" : "aviso"), texto: est === "suficiente" ? "casos suficientes" : "pocos casos para opinar" }) : null,
      t.definicion ? el("details", { clase: "def-ayuda" }, [el("summary", { texto: "¿Qué significa?" }), el("div", { clase: "detalle", texto: t.definicion })]) : null].concat(extra || []));
  }
  function tabla(cols, filas, vacio) {
    if (!filas.length) return el("div", { clase: "vacio", texto: vacio || "Sin datos en este periodo (no es lo mismo que cero errores)." });
    var t = el("table", {}, [el("thead", {}, [el("tr", {}, cols.map(function (c) { return el("th", { texto: c[0] }); }))]),
      el("tbody", {}, filas.map(function (f) { return el("tr", {}, cols.map(function (c) {
        var v = c[1](f); return el("td", { "data-label": c[0] }, [v instanceof Node ? v : document.createTextNode(txt(v))]); })); }))]);
    return el("div", { clase: "tabla" }, [t]);
  }
  // V3.37: Errores y Ofertas muestran 50 filas y «Cargar 50 más» agrega las siguientes debajo (igual que Revisar).
  // pag[clave] = páginas ya cargadas: al volver a la lista se piden de nuevo esas páginas juntas, para no perder el lugar.
  var POR_PAG = 50;
  async function traerPaginasLista(fn, args, clave) {
    var rs = await Promise.all(Array.apply(null, Array(Math.max(1, pag[clave]))).map(function (x, i) { return llamar(fn, Object.assign({}, args, { pagina: i + 1, por_pagina: POR_PAG })); }));
    var ok = []; for (var i = 0; i < rs.length && rs[i]; i++) ok.push(rs[i]);
    if (!ok.length) return null;
    pag[clave] = ok.length;
    var d = Object.assign({}, ok[0]); d.filas = [].concat.apply([], ok.map(function (x) { return x.filas || []; }));
    return d;
  }
  function masFilas(clave, fn, args, d, caja, hacer, alCargar) {
    var cargadas = (d.filas || []).length;
    var info = el("div", { clase: "detalle lista-n" });
    var btn = el("button", { type: "button", id: "cargar-mas-" + clave, clase: "primario cargar-mas", texto: "Cargar " + POR_PAG + " más", onclick: async function () {
      btn.disabled = true;
      var r = await llamar(fn, Object.assign({}, args, { pagina: pag[clave] + 1, por_pagina: POR_PAG }));
      btn.disabled = false;
      if (!r) { toast("No se pudo cargar. Intenta de nuevo."); return; }
      var nuevas = r.filas || [];
      pag[clave]++; cargadas += nuevas.length;
      d.total = nuevas.length ? (r.total === undefined || r.total === null ? d.total : r.total) : cargadas;
      nuevas.forEach(function (f) { caja.appendChild(hacer(f)); });
      if (alCargar) alCargar(nuevas);
      pie();
    } });
    function pie() {
      var tot = d.total, hay = tot === undefined || tot === null ? cargadas >= POR_PAG * pag[clave] : cargadas < tot;
      btn.hidden = !hay; info.hidden = !cargadas;
      info.textContent = "Mostrando " + cargadas.toLocaleString("en-US") + (tot > cargadas ? " de " + Number(tot).toLocaleString("en-US") : "");
    }
    pie();
    return el("div", { clase: "mas-filas" }, [info, btn]);
  }
  // Gráfica de líneas simple en SVG: series [{nombre, puntos:[{x:etiqueta, y:número|null}], clase}]. Sin datos → mensaje.
  function grafica(titulo, series, unidad) {
    var base = series[0] ? series[0].puntos : [];
    var caja = el("div", { clase: "grafica" }, [el("div", { clase: "detalle", texto: titulo })]);
    if (!base.length || !series.some(function (s) { return s.puntos.some(function (p) { return p.y !== null && p.y !== undefined; }); })) {
      caja.appendChild(el("div", { clase: "vacio", texto: "Sin datos" })); return caja;
    }
    var W = 360, H = 120, P = 22, max = 0;
    series.forEach(function (s) { s.puntos.forEach(function (p) { if (p.y > max) max = p.y; }); });
    max = max || 1;
    var svg = sv("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": titulo, clase: "svg" });
    svg.setAttribute("class", "svg");
    svg.appendChild(sv("line", { x1: P, y1: H - P, x2: W - 4, y2: H - P, stroke: "currentColor", "stroke-opacity": "0.25" }));
    var t0 = sv("text", { x: 2, y: 12, "font-size": "12", fill: "currentColor" }); t0.textContent = String(max) + (unidad || ""); svg.appendChild(t0);
    series.forEach(function (s, si) {
      var pts = s.puntos.map(function (p, i) { return p.y === null || p.y === undefined ? null :
        [P + (base.length === 1 ? (W - P - 4) / 2 : i * (W - P - 4) / (base.length - 1)), H - P - (p.y / max) * (H - P - 14)]; });
      var d = pts.filter(Boolean).map(function (q, i) { return (i ? "L" : "M") + q[0].toFixed(1) + " " + q[1].toFixed(1); }).join(" ");
      svg.appendChild(sv("path", { d: d, fill: "none", "stroke-width": "2", class: "linea " + (s.clase || "a" + si) }));
      s.puntos.forEach(function (p, i) { if (!pts[i]) return;
        var c = sv("circle", { cx: pts[i][0], cy: pts[i][1], r: "3", class: "pt " + (s.clase || "a" + si) });
        var tt = sv("title"); tt.textContent = s.nombre + " · " + p.x + ": " + p.y + (unidad || ""); c.appendChild(tt); svg.appendChild(c);
        var zona = sv("circle", { cx: pts[i][0], cy: pts[i][1], r: "11", fill: "transparent", class: "toque" });
        zona.addEventListener("click", function () { lectura.textContent = s.nombre + " · " + p.x + ": " + p.y + (unidad || ""); });
        svg.appendChild(zona); });
    });
    var lectura = el("div", { clase: "lectura", "aria-live": "polite", texto: "Toca un punto para ver su valor." });
    caja.appendChild(svg);
    caja.appendChild(lectura);
    var filas = base.map(function (b, i) { return el("tr", {}, [el("td", { texto: String(b.x) })].concat(series.map(function (s) { var p = s.puntos[i]; return el("td", { texto: p && p.y !== null && p.y !== undefined ? String(p.y) + (unidad || "") : "—" }); }))); });
    caja.appendChild(el("details", { clase: "datos" }, [el("summary", { texto: "Ver tabla de datos" }),
      el("div", { clase: "tabla" }, [el("table", {}, [el("thead", {}, [el("tr", {}, [el("th", { texto: "Día" })].concat(series.map(function (s) { return el("th", { texto: s.nombre }); })))]), el("tbody", {}, filas)])])]));
    caja.appendChild(el("div", { clase: "detalle", texto: series.map(function (s) { return s.nombre; }).join(" · ") + " · " + base[0].x + " → " + base[base.length - 1].x }));
    return caja;
  }
  function selPeriodo(onCambio) {
    return el("div", { clase: "periodo", role: "group", "aria-label": "Periodo" }, [1, 7, 30, 90].map(function (n) {
      return el("button", { "data-dias": n, "aria-pressed": String(dias === n && !F.desde), texto: n === 1 ? "Ayer y hoy" : n + " días", onclick: function () { dias = n; F.desde = F.hasta = null; onCambio(); } });
    }));
  }
  // Mini gráfica de tendencia (sin ejes): solo la forma y el último punto.
  function spark(vals) {
    var v = vals.filter(function (x) { return x !== null && x !== undefined && !isNaN(x); });
    if (v.length < 2) return null;
    var W = 120, H = 28, mx = Math.max.apply(null, v), mn = Math.min.apply(null, v), rg = mx - mn || 1;
    var pts = v.map(function (x, i) { return [(i * W / (v.length - 1)).toFixed(1), (H - 3 - (x - mn) / rg * (H - 6)).toFixed(1)]; });
    var u = pts[pts.length - 1];
    return sv("svg", { viewBox: "0 0 " + W + " " + H, preserveAspectRatio: "none", class: "spark", "aria-hidden": "true" }, [
      sv("polyline", { points: pts.map(function (p) { return p.join(","); }).join(" "), fill: "none", stroke: "currentColor", "stroke-width": "1.8", "vector-effect": "non-scaling-stroke" }),
      sv("circle", { cx: u[0], cy: u[1], r: "2.5", fill: "currentColor" })]);
  }
  // Anillo de acierto (0–100 %).
  // Meta del plan semanal: lectura completa de 93 % o más. Un solo umbral para el aro y las barras.
  var META_LECTURA = 0.93;
  function claseAcierto(q, n) { return n < 30 || q === null ? "poca" : q >= META_LECTURA ? "ok" : "aviso"; }
  function aro(p, cls) {
    var r = 44, cir = 2 * Math.PI * r, g = [sv("circle", { cx: 56, cy: 56, r: r, fill: "none", class: "aro-f", "stroke-width": "12" })];
    if (p !== null) g.push(sv("circle", { cx: 56, cy: 56, r: r, fill: "none", class: "aro-v" + (cls ? " " + cls : ""), "stroke-width": "12", "stroke-linecap": "round", "stroke-dasharray": (cir * p).toFixed(1) + " " + cir.toFixed(1), transform: "rotate(-90 56 56)" }));
    var t = sv("text", { x: 56, y: 62, "text-anchor": "middle", class: "aro-t" }); t.textContent = p === null ? "—" : (p * 100).toFixed(1).replace(".0", "") + "%"; g.push(t);
    return sv("svg", { width: 112, height: 112, viewBox: "0 0 112 112", class: "aro", role: "img", "aria-label": p === null ? "Sin datos de acierto" : "Acierto " + (p * 100).toFixed(1) + " por ciento" }, g);
  }
  // Barras de lecturas por día con una escala redonda; el último día resaltado.
  function barrasDia(h) {
    var vals = h.map(function (x) { return Number(x.lecturas) || 0; });
    if (!vals.length) return el("div", { clase: "vacio", texto: "Sin datos en este periodo." });
    var W = 340, H = 150, L = 34, B = 22, T = 8, max = Math.max.apply(null, vals) || 1;
    var paso = Math.pow(10, Math.floor(Math.log10(max))), tope = Math.ceil(max / paso) * paso, total = Math.max(vals.length, dias || 0), pw = (W - L) / total, off = total - vals.length;
    var g = [];
    [0, tope / 2, tope].forEach(function (y) { var py = T + (H - T - B) * (1 - y / tope); g.push(sv("line", { x1: L, x2: W, y1: py, y2: py, stroke: "currentColor", "stroke-opacity": ".15" }));
      var t = sv("text", { x: L - 6, y: py + 4, "text-anchor": "end", class: "eje" }); t.textContent = y >= 1000 ? (y / 1000).toLocaleString("es-MX") + "k" : String(Math.round(y)); g.push(t); });
    for (var gi = 0; gi < off; gi++) g.push(sv("rect", { x: (L + gi * pw + pw * .2).toFixed(1), y: (H - B - 3).toFixed(1), width: Math.max(1, pw * .6).toFixed(1), height: "3", rx: "1.5", class: "bar fant" }));
    vals.forEach(function (v, i) { var bh = (H - T - B) * v / tope, x = L + (i + off) * pw + pw * .2;
      var r = sv("rect", { x: x.toFixed(1), y: (H - B - bh).toFixed(1), width: Math.max(1, pw * .6).toFixed(1), height: bh.toFixed(1), rx: "3", class: i === vals.length - 1 ? "bar ult" : "bar" });
      var tt = sv("title"); tt.textContent = h[i].dia + ": " + v + " lecturas"; r.appendChild(tt); g.push(r); });
    var a = sv("text", { x: L, y: H - 5, class: "eje" }); a.textContent = corto(new Date(new Date(h[h.length - 1].dia + "T12:00:00Z").getTime() - (total - 1) * 864e5).toISOString().slice(0, 10));
    var z = sv("text", { x: W, y: H - 5, "text-anchor": "end", class: "eje" }); z.textContent = corto(h[h.length - 1].dia) + " · " + vals[vals.length - 1].toLocaleString("en-US");
    g.push(a, z);
    return sv("svg", { viewBox: "0 0 " + W + " " + H, class: "barras-dia", role: "img", "aria-label": "Lecturas por día del " + h[0].dia + " al " + h[h.length - 1].dia + "; último día " + vals[vals.length - 1] }, g);
  }
  // Gráfica de Hoy: los días sin datos son puntos tenues y los días con datos, barras anchas a la derecha.
  function graficaHoy(h) {
    var n = h.length; if (!n) return el("div", { clase: "vacio", texto: "Sin datos en este periodo." });
    if (n > 10) return barrasDia(h);
    var vals = h.map(function (x) { return Number(x.lecturas) || 0; }), max = Math.max.apply(null, vals) || 1, imax = vals.indexOf(Math.max.apply(null, vals));
    var W = 330, base = 96, alto = 88, g = [], xs = [], x = W - 4;
    for (var i = n - 1; i >= 0; i--) { var w = i === n - 1 ? 18 : 14; x -= w; xs[i] = [x, w]; x -= 6; }
    for (var gx = 4; gx + 6 <= xs[0][0] - 6; gx += 11.2) g.push(sv("rect", { x: gx.toFixed(1), y: base - 4, width: 6, height: 4, rx: 2, class: "bar fant" }));
    g.push(sv("line", { x1: 0, y1: base + 4, x2: W, y2: base + 4, class: "base-h" }));
    vals.forEach(function (v, i) { var bh = Math.max(6, alto * v / max);
      var r = sv("rect", { x: xs[i][0].toFixed(1), y: (base - bh).toFixed(1), width: xs[i][1], height: bh.toFixed(1), rx: i === n - 1 ? 4 : 3, class: i === n - 1 ? "bar ult" : "bar" });
      var tt = sv("title"); tt.textContent = h[i].dia + ": " + v.toLocaleString("en-US") + " lecturas"; r.appendChild(tt); g.push(r); });
    var svg = sv("svg", { viewBox: "0 0 " + W + " 112", class: "barras-hoy", role: "img", "aria-label": "Lecturas por día: " + h.map(function (q, k) { return corto(q.dia) + " " + vals[k].toLocaleString("en-US"); }).join(", ") }, g);
    var total = Math.max(dias || 0, n), ini = new Date(new Date(h[n - 1].dia + "T12:00:00Z").getTime() - (total - 1) * 864e5).toISOString().slice(0, 10);
    var der = n === 1 ? corto(h[0].dia) : n === 2 ? String(Number(h[0].dia.slice(8, 10))) + " y " + corto(h[1].dia) : corto(h[0].dia) + " – " + corto(h[n - 1].dia);
    return el("div", { clase: "graf-hoy" }, [
      el("div", { clase: "gh-h" }, [el("b", { texto: vals[imax].toLocaleString("en-US") + " el " + corto(h[imax].dia) }), el("span", { texto: "pico del periodo" })]), svg,
      el("div", { clase: "gh-ax" }, [el("span", { texto: corto(ini) }), el("span", { texto: der })]),
      n < dias ? el("div", { clase: "nota-graf", texto: "Solo hay datos de los últimos " + n + (n === 1 ? " día." : " días.") }) : null]);
  }
  // Toda la tarjeta lleva a su detalle (los «¿Qué significa?» de dentro siguen funcionando).
  function envolver(t, v, p) {
    t.classList.add("tocable"); t.setAttribute("role", "link"); t.tabIndex = 0;
    var ir_ = function (ev) { if (ev.target.closest("summary, details")) return; ev.preventDefault(); ir(v, p); };
    t.addEventListener("click", ir_); t.addEventListener("keydown", function (ev) { if (ev.key === "Enter") ir_(ev); });
    var tit = t.querySelector(".detalle"); if (tit) tit.appendChild(el("span", { clase: "chev", "aria-hidden": "true", texto: " ›" }));
    return t;
  }
  function skeleton(c) { c.appendChild(el("div", { clase: "skeleton", "aria-busy": "true" })); }

  // ---------- V1.8: eficiencia de la lectura (resumen_hora, desde la 10.170) ----------
  // Denominador = capturas intentadas (la suma de los 5 contadores). No toca las métricas de lecturas.
  var EFIC = [["ocr_hechos", "OCR hechos"], ["saltados_cambios", "Saltados por filtro"], ["saltados_repetidos", "Repetidos"], ["ocupado", "Ocupadas"], ["fallidas", "Fallidas"]];
  function pctDe(a, n) { return n ? (100 * Number(a || 0) / n).toFixed(1) + " %" : "—"; }
  function eficAlerta(x) { var n = Number(x.intentadas || 0); return n > 0 && (Number(x.fallidas || 0) / n > 0.05 || Number(x.ocupado || 0) / n > 0.2); }
  function hoyRango() { var a = new Date(); a.setHours(0, 0, 0, 0); var b = new Date(a.getTime() + 864e5); return { desde: a.toISOString(), hasta: b.toISOString() }; }
  function lineaLectura(t, ver) {
    var n = Number(t.intentadas || 0), al = eficAlerta(t);
    var tx = "Lectura hoy" + (ver ? " · v" + ver : "") + ": " + n.toLocaleString("es-MX") + " capturas · " + pctDe(t.ocr_hechos, n) + " OCR · "
      + pctDe(Number(t.saltados_cambios || 0) + Number(t.saltados_repetidos || 0), n) + " saltadas · " + pctDe(t.ocupado, n) + " ocupadas · " + pctDe(t.fallidas, n) + " fallidas";
    return el("p", { clase: "linea-lectura" + (al ? " ll-alerta" : ""), id: "linea-lectura", role: "status",
      title: "Sobre " + n + " capturas intentadas. Alerta si fallidas > 5 % u ocupadas > 20 %." }, [el("span", { clase: "punto " + (al ? "mal" : "ok"), "aria-hidden": "true" }), tx + (al ? " · revisar" : "")]);
  }
  function bloqueEficiencia(d) {
    var vs = (d && d.versiones || []).filter(function (x) { return Number(x.intentadas || 0) > 0; });
    if (!vs.length) return null; // sin filas: no se muestra
    var sec = el("section", { clase: "panel-cmp", id: "eficiencia" }, [el("div", { clase: "h-fila" }, [el("h2", { texto: "Eficiencia de la lectura" }), el("span", { clase: "detalle", texto: "% sobre capturas intentadas" })])]);
    vs.forEach(function (x) {
      var n = Number(x.intentadas), al = eficAlerta(x);
      var filas = EFIC.map(function (e) { return el("div", { clase: "ef-fila" }, [el("span", { texto: e[1] }), el("b", { clase: "mono", texto: pctDe(x[e[0]], n) }), el("small", { clase: "mono", texto: Number(x[e[0]] || 0).toLocaleString("es-MX") })]); });
      sec.appendChild(el("div", { clase: "ef-ver" + (al ? " ef-alerta" : "") }, [el("div", { clase: "ef-cab" }, [el("b", { clase: "mono", texto: "v" + x.version }),
        el("span", { texto: n.toLocaleString("es-MX") + " capturas intentadas · " + x.conductores + (x.conductores === 1 ? " equipo" : " equipos") + (al ? " · revisar" : "") })])].concat(filas)));
    });
    sec.appendChild(el("div", { clase: "detalle", texto: "En rojo: fallidas > 5 % u ocupadas > 20 %. Solo versiones con contadores por hora (10.170 en adelante)." }));
    return sec;
  }

  // ---------- 01 Inicio (Salud) ----------
  // Qué dice el veredicto, qué luz enciende y qué hacer. Nunca verde si faltan datos: lo decide el servidor (estado_general).
  var VEREDICTO = {
    verde:            ["Todo funciona", "El sistema no necesita nada de ti.", "luz-v"],
    amarillo:         ["Funciona, con avisos", "Revisa los avisos de abajo cuando tengas un momento.", "luz-a"],
    amarillo_parcial: ["Todo lo medible funciona", "Aún no se puede medir todo: faltan datos en algunas cosas.", "luz-a"],
    rojo:             ["Hay algo que atender", "Mira primero la sección «Atención».", "luz-r"],
    gris:             ["Aún no se sabe", "Todavía no hay datos suficientes para opinar.", ""]
  };
  // A dónde lleva cada alerta: al lugar donde se puede hacer algo.
  function destinoAlerta(a) {
    var comp = a.componente, t = (a.titulo || "") + " " + (a.descripcion || "");
    if (comp === "revision_ia") return /402/.test(t) ? ["ajustes", "Ver el saldo en Ajustes"] : ["ia", "Ver la IA en Calidad"];
    if (comp === "revision_humana") return ["errores", "Revisar errores"];
    if (comp === "ingesta" || comp === "aplicacion_android") return ["dispositivos", "Ver conductores y dispositivos"];
    return ["ofertas", "Ver el historial de lecturas"];
  }
  // La insignia de Revisar es el número de la columna «Revisar» de la tabla: discrepancias más errores pendientes,
  // de Uber y DiDi, de la versión elegida. No depende de la pantalla ni del filtro tocado.
  function pintarInsignia() { var b = document.getElementById("insignia-revisar"); if (b) { b.textContent = totalPend() ? String(totalPend()) : ""; b.hidden = !totalPend(); } }
  async function contarUrgentes() {
    var kU = "porrevisar:" + (verG || ""), cU = swrLeer(kU);
    if (cU && cU.v !== undefined) {   // al instante con lo último; se actualiza por detrás
      urgentes = cU.v; pintarInsignia();
      contarUrgentesVivo().then(function (v) { if (v !== null) swrGuardar(kU, { v: v }); });
      return urgentes;
    }
    var v0 = await contarUrgentesVivo(); if (v0 !== null) swrGuardar(kU, { v: v0 }); return v0;
  }
  async function contarUrgentesVivo() {
    await asegurarVersiones();
    var D = await datosGeneral(function (fn, args) { return cli.rpc(fn, args).then(function (x) { return x && x.data; }, function () { return null; }); });
    if (!D[0] || !D[1] || !D[2]) return null;   // sin datos completos se deja el último número
    urgentes = ["verde", "amarillo", "rojo"].reduce(function (t, c) {
      return ["uber", "didi"].reduce(function (s, a, k) { var p = (D[0][c] || {})[a] || {}; return s + Number(p.no || 0) + Number(p.mu_pend || 0) + Number((D[k + 1][c] || {}).err_pend || 0); }, t); }, 0);
    pintarInsignia();
    return urgentes;
  }
  function aclaracion(a) {
    if (a.componente === "revision_ia") return /402/.test(a.titulo + " " + a.descripcion) ? "Se acabó el saldo del revisor automático. Recárgalo." : "El revisor automático está fallando. Mira el detalle.";
    if (a.componente === "revision_humana") return "Nadie ha confirmado si estas lecturas estaban bien o mal. " + (a.gravedad === "baja" ? "No hagas nada ahora." : "Conviene revisarlas.");
    if (a.componente === "ingesta" || a.componente === "aplicacion_android") return "Dejaron de llegar datos de la app. Revisa que el teléfono tenga la app abierta y con internet.";
    return null;
  }
  // Los 7 pasos de la cadena de lectura → componentes del servidor que los miden.
  var PASOS = [{ nombre: "Equipos", claves: ["aplicacion_android"] }, { nombre: "Datos", claves: ["base_de_datos", "api", "ingesta"] }, { nombre: "OCR", claves: ["ocr"] },
               { nombre: "Lectura", claves: ["interpretacion"] }, { nombre: "IA", claves: ["revision_ia"] }, { nombre: "Capturas", claves: ["almacenamiento"] },
               { nombre: "Cobros", claves: ["play_billing"], noAplica: true }];
  var GRAVE = { fuera_de_servicio: 0, degradado: 1, sin_comprobar: 2, sin_datos: 2, no_aplicable: 3, operativo: 4 };
  function pasoEstado(paso, comps) {
    if (paso.noAplica) return { paso: paso, estado: "no_aplicable", peor: { clave: paso.claves[0], nombre: paso.nombre, estado: "no_aplicable" } };
    var ms = comps.filter(function (x) { return paso.claves.indexOf(x.clave) >= 0; });
    if (!ms.length) return { paso: paso, estado: "sin_datos", peor: { clave: paso.claves[0], nombre: paso.nombre, estado: "sin_datos" } };
    var peor = ms.reduce(function (m, x) { return (GRAVE[x.estado] === undefined ? 2 : GRAVE[x.estado]) < (GRAVE[m.estado] === undefined ? 2 : GRAVE[m.estado]) ? x : m; });
    return { paso: paso, estado: peor.estado, peor: peor };
  }
  // Punto de cada paso con su glifo: el estado no depende solo del color.
  function puntoIc(estado) {
    var cls = ESTADO[estado] || "nd", d = cls === "ok" ? "M5 12.5l4.5 4.5L19 7" : cls === "nd" ? "M6 12h12" : "M12 5v9M12 19v.2";
    return el("span", { clase: "punto-ic " + cls, "aria-hidden": "true" }, [sv("svg", { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "3.4", "stroke-linecap": "round", "stroke-linejoin": "round" }, [sv("path", { d: d })])]);
  }
  // Hoy se arma fuera de pantalla y se muestra completo de una vez (sin que aparezcan partes después).
  // V3.46: el flujo con Claude (arreglos con su examen, problema en curso, próximo informe) vive en arreglos.json, junto a esta página.
  var flujoP = null;
  function cargarFlujo() { if (!flujoP) flujoP = fetch("arreglos.json?t=" + Date.now(), { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); return flujoP; }
  var MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"], DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
  // Próximo informe: el día y la hora de Cancún (UTC−5, sin horario de verano), nunca antes del primero.
  function proximoInforme(inf, ahora) {
    if (!inf) return null;
    var off = Number(inf.utc_offset || -5), hm = String(inf.hora || "07:54").split(":"), dia = Number(inf.dia_semana === undefined ? 1 : inf.dia_semana);
    var t0 = Math.max((ahora || new Date()).getTime(), inf.primero ? Date.parse(inf.primero + "T00:00:00Z") - off * 36e5 : 0);
    var loc = new Date(t0 + off * 36e5), c = Date.UTC(loc.getUTCFullYear(), loc.getUTCMonth(), loc.getUTCDate(), Number(hm[0]), Number(hm[1] || 0));
    c += ((dia - loc.getUTCDay() + 7) % 7) * 864e5; if (c - off * 36e5 < t0) c += 7 * 864e5;
    var f = new Date(c); return { ms: c - off * 36e5, texto: DIAS[f.getUTCDay()] + " " + f.getUTCDate() + " " + MESES[f.getUTCMonth()] + " a las " + inf.hora };
  }
  function tarjetaFlujo() {
    var caja = el("section", { clase: "caja-v3 flujo-v3", id: "flujo", "aria-label": "Mejoras en curso" }, [el("div", { clase: "detalle", texto: "Cargando…" })]);
    cargarFlujo().then(function (j) {
      caja.textContent = "";
      if (!j) { caja.appendChild(el("div", { clase: "detalle", texto: "No se pudo cargar el plan de mejoras." })); return; }
      var pi = proximoInforme(j.informe), ult = (j.arreglos || [])[(j.arreglos || []).length - 1];
      caja.appendChild(el("div", { clase: "flujo-fila" }, [el("small", { texto: "Problema en curso" }), el("b", { id: "flujo-curso", texto: j.en_curso && j.en_curso.problema ? j.en_curso.problema : "Ninguno por ahora" })]));
      caja.appendChild(el("div", { clase: "flujo-fila" }, [el("small", { texto: "Próximo informe" }), el("b", { id: "flujo-informe", texto: pi ? pi.texto : "—" })]));
      if (ult) caja.appendChild(el("div", { clase: "flujo-fila" }, [el("small", { texto: "Último arreglo" }), el("span", { texto: ult.app + " · " + ult.titulo + " (" + ult.arregladas + " arregladas, " + ult.rotas + " rotas)" })]));
      caja.appendChild(el("div", { clase: "detalle" }, [enlace("Ver todos los arreglos ›", "calidad", "arreglos")]));
    });
    return caja;
  }
  function bloqueArreglos() {
    var caja = el("section", { id: "arreglos", "aria-label": "Arreglos y su examen" }, [el("h2", { texto: "Arreglos y su examen" })]), lista = el("div", { clase: "error-lista" }); caja.appendChild(lista);
    cargarFlujo().then(function (j) {
      var A = j && j.arreglos ? j.arreglos.slice().reverse() : null;
      if (!A) { lista.appendChild(el("div", { clase: "vacio", texto: "No se pudo cargar el historial de arreglos." })); return; }
      if (!A.length) { lista.appendChild(el("div", { clase: "vacio", texto: "Todavía no hay arreglos." })); return; }
      A.forEach(function (a) { // V3.49: una fila de 32 px; fecha y APK al dejar el dedo encima
        lista.appendChild(el("div", { clase: "arreglo-f" + (a.rotas ? " roto" : ""), title: fechaCorta(a.fecha) + (a.apk ? " · APK " + a.apk : "") + " · antes " + a.antes + ", después " + a.despues + " de " + a.total }, [
          el("span", { clase: "ar-t" }, [el("b", { texto: a.app }), " · " + a.titulo]),
          el("span", { clase: "ar-n mono", texto: a.antes + "→" + a.despues + "/" + a.total }),
          el("span", { clase: "ar-r" }, [el("b", { clase: "ok-n", texto: "+" + a.arregladas }), el("small", { clase: a.rotas ? "mal" : "", texto: " " + a.rotas + " rotas" })])]));
      });
    });
    return caja;
  }
  function fechaCorta(f) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(f || ""); return m ? Number(m[3]) + " " + MESES[Number(m[2]) - 1] + " " + m[1] : txt(f); }
  // V3.46: qué tanto fallan las aceptadas solas, según lo que se revisó de la muestra al azar.
  function bloqueMuestra(mu) {
    var k = mu && mu.conteo ? mu.conteo : null; if (!k) return null;
    var n = Number(k.hechas || 0), e = Number(k.errores || 0), q = n ? e / n : null, rojo = q !== null && q > 0.05;
    return el("section", { clase: "alerta " + (q === null ? "baja" : rojo ? "alta" : "ok-v"), id: "muestra-aceptadas" }, [
      el("b", { texto: q === null ? "Aceptadas solas: aún sin muestra revisada" : "Aceptadas solas: fallan " + (q * 100).toFixed(1).replace(".0", "") + " de cada 100" }),
      el("small", { texto: (n ? e + " con error de " + n + " revisadas de la muestra al azar (últimos 7 días, mientras hay imagen). " : "Revisa la muestra al azar en Revisar para medirlo. ") +
        (rojo ? "Pasa del 5 %: conviene parar y revisar." : n && n < 30 ? "Son pocos casos para opinar." : "Límite: 5 %.") })]);
  }
  async function inicio(real) {
    skeleton(real);
    var tmp = el("div", { clase: "hoy-tmp" });
    try { await inicioArmar(tmp); } finally { real.textContent = ""; while (tmp.firstChild) real.appendChild(tmp.firstChild); }
  }
  async function inicioArmar(c) {
    var r = rango();
    var pUrg = contarUrgentes(), pRsm = llamarVer("admin_revisar_resumen", { p_version: verG || null, p_app: null }, true), pHch = llamar("admin_hechas_hoy", null, true), pKc = llamar("admin_costos", { desde: r.desde, hasta: r.hasta }, true);
    var hr = hoyRango(), verH = verG || null, pRh = llamar("admin_resumen_hora", { desde: hr.desde, hasta: hr.hasta, p_version: verH }, true); // V1.8
    var pTab = datosGeneral(function (fn, args) { return llamar(fn, args, true); });
    // V3.85 (Eduardo, 23 dic 2026): la tabla sale en cuanto llega; el estado del sistema (lo más lento) aparece después, abajo.
    var pSalud = llamar("admin_salud", { desde: r.desde, hasta: r.hasta }, true);
    var tab = await pTab;
    c.textContent = "";
    c.appendChild(el("section", { clase: "rv-pre tg-caja", "aria-label": "Resumen de revisiones" }, [tablaGeneral(tab, null, null)]));
    c.appendChild(el("h2", { texto: "Mejoras" })); c.appendChild(tarjetaFlujo());
    var espSalud = el("div", { clase: "vacio", id: "cargando-sistema", role: "status" }, [el("p", { texto: "Cargando el estado del sistema…" })]);
    c.appendChild(espSalud);
    var d = await pSalud;
    espSalud.remove();
    if (!d) { c.appendChild(el("div", { clase: "vacio fallo", role: "status" }, [el("p", { texto: "No se pudo cargar el estado del sistema." }), el("button", { type: "button", texto: "Reintentar", onclick: function () { pintar(); } })])); return; }
    // V3.64 (Eduardo, 22 dic 2026): Mercado Pago ya no se usa; Cobros solo vigila Google Play.
    d.componentes = (d.componentes || []).filter(function (x) { return x.clave !== "mercado_pago"; });
    d.atencion = (d.atencion || []).filter(function (x) { return x.componente !== "mercado_pago"; });
    var inc = d.atencion.length, n = d.componentes.length;
    var comprobados = d.componentes.filter(function (x) { return ["operativo", "degradado", "fuera_de_servicio"].indexOf(x.estado) >= 0; }).length;
    var fallas = d.componentes.filter(function (x) { return x.estado === "fuera_de_servicio" || x.estado === "degradado"; }).length;
    var estGen = d.estado_general;
    // Cobros todavía no aplica: si solo falta medir eso, el sistema está bien.
    if (estGen === "amarillo_parcial" && !d.componentes.some(function (x) { return (x.estado === "sin_comprobar" || x.estado === "sin_datos") && ["play_billing"].indexOf(x.clave) < 0; })) estGen = "verde";
    var v = VEREDICTO[estGen] || VEREDICTO.gris;

    // 1 · Veredicto y frase de acción
    var pasos = PASOS.map(function (p) { return pasoEstado(p, d.componentes); });
    var rotos = pasos.filter(function (x) { return x.estado === "fuera_de_servicio" || x.estado === "degradado"; }).length;
    var fraseCadena = rotos ? "Falla " + rotos + (rotos === 1 ? " paso" : " pasos") + " de " + PASOS.length + "." : "Ningún paso de la cadena falla.";
    var nPasos = PASOS.filter(function (q) { return !q.noAplica; }).length, medidos = pasos.filter(function (x) { return x.estado === "operativo"; }).length;
    var nombresRotos = pasos.filter(function (x) { return x.estado === "fuera_de_servicio" || x.estado === "degradado"; }).map(function (x) { return x.paso.nombre; });
    var heroEl;
    c.appendChild(el("h2", { texto: "Sistema" }));
    c.appendChild(heroEl = el("section", { clase: "hero estado-v3", id: "estado-general" }, [
      el("div", { clase: "estado-cab" }, [
        el("div", { clase: "estado-izq" }, [el("span", { clase: "latido " + (ESTADO[estGen] || "nd"), "aria-hidden": "true" }), el("h3", { clase: "estado-t", texto: v[0] })]),
        el("div", { clase: "estado-cont", "aria-label": medidos + " de " + nPasos + " partes sanas" }, [el("b", { texto: medidos + "/" + nPasos }), el("small", { texto: "partes sanas" })])]),
      el("p", { clase: "estado-p", texto: rotos ? "Falla: " + nombresRotos.join(", ") + "." + (d.atencion.length ? " Abajo dice qué hacer." : " Toca el paso para ver el detalle.") : v[1] })]));
    c.appendChild(bloquePre()); preEstado(); // V2: Pre-revisado (lotes con la IA; sin tope desde V3.63)
    var hueco = el("div", { id: "hueco-lectura" }); c.appendChild(hueco); // V1.8: línea de la lectura de hoy (se oculta sin filas)
    pRh.then(function (x) { if (x && !x.error && x.total && Number(x.total.intentadas || 0) > 0) hueco.appendChild(lineaLectura(x.total, verH)); }).catch(function () { /* sin línea */ });

    // 2 · Pasos de la lectura: un punto por paso; el que falla se abre solo.
    var peor = -1;
    pasos.forEach(function (x, k) { if (GRAVE[x.estado] <= 1 && (peor < 0 || GRAVE[x.estado] < GRAVE[pasos[peor].estado])) peor = k; });
    // El paso que peor está se abre solo, salvo que una alerta debajo ya lo explique (así no se repite); los demás, al tocarlos.
    var sel = peor >= 0 && d.atencion.some(function (q) { return pasos[peor].paso.claves.indexOf(q.componente) >= 0; }) ? -1 : peor;
    var cadena = el("section", { clase: "cadena", id: "cadena", "aria-label": "Pasos de la lectura" });
    var detalleCadena = el("div", { clase: "paso-detalle", "aria-live": "polite" });
    function pintarCadena() {
      cadena.textContent = "";
      cadena.appendChild(el("div", { clase: "pasos" }, pasos.map(function (p, k) {
        return el("button", { type: "button", clase: "paso " + (ESTADO[p.estado] || "nd") + (k === sel ? " sel" : ""), "aria-pressed": String(k === sel), "aria-label": p.paso.nombre + ": " + (TEXTO[p.estado] || p.estado),
          onclick: function () { sel = sel === k ? -1 : k; pintarCadena(); } }, [puntoIc(p.estado), el("span", { texto: p.paso.nombre })]); })));
      detalleCadena.textContent = "";
      if (sel >= 0) {
        var p = pasos[sel], x = p.peor, pq = PREGUNTA[x.clave] || [x.nombre, x.nombre];
        var al = d.atencion.filter(function (q) { return p.paso.claves.indexOf(q.componente) >= 0; })[0];
        var aclara = al ? aclaracion(al) : null;
        detalleCadena.appendChild(el("div", { clase: "fila" }, [insignia(p.estado), el("strong", { texto: p.paso.nombre + " · " + pq[0] })]));
        detalleCadena.appendChild(el("div", { clase: "aclara", texto: aclara || RESPUESTA[p.estado] || TEXTO[p.estado] }));
        if (x.ultima_comprobacion) detalleCadena.appendChild(el("div", { clase: "detalle", texto: "Última vez que se comprobó: " + fechaHora(x.ultima_comprobacion) }));
        if (al) detalleCadena.appendChild(enlace(destinoAlerta(al)[1], destinoAlerta(al)[0]));
      }
      cadena.appendChild(detalleCadena);
    }
    pintarCadena();
    heroEl.appendChild(cadena);

    // 3 · Por revisar (máximo 3 a la vista, urgente primero)
    var GR = { alta: 0, media: 1, baja: 2 };
    var atn = d.atencion.slice().sort(function (x, y) { return (GR[x.gravedad] === undefined ? 3 : GR[x.gravedad]) - (GR[y.gravedad] === undefined ? 3 : GR[y.gravedad]); });
    // La alerta de la IA trae su acción a la mano: apagarla sin ir a Ajustes (solo un revisor puede).
    var iaEst = null;
    if (yo && yo.rol === "revisor" && atn.some(function (a) { return a.componente === "revision_ia"; })) {
      try { var rie = await cli.rpc("admin_ia_estado"); iaEst = rie && rie.data && !rie.data.error ? rie.data : null; } catch (x) { iaEst = null; }
    }
    function accionIA() {
      if (!iaEst || !iaEst.vision) return null;
      return el("button", { type: "button", clase: "si", id: "apagar-ia", texto: "Apagar IA", onclick: function () {
        hojaConfirmar("¿Apagar la IA con imagen?", "Los teléfonos dejarán de pedirle a la IA que mire la imagen de la oferta y seguirán solo con su lector. Tarda unos 30 segundos en llegar a todos. Puedes volver a encenderla en Ajustes.", "Sí, apagar",
          async function () { var r = await llamar("admin_ia_interruptor", { p_que: "vision", p_activo: false }); if (r && r.ok) { toast("IA con imagen apagada"); pintar(); return true; } return false; }); } });
    }
    function tarjetaAlerta(a) {
      var aclara = aclaracion(a) || a.descripcion, dest = destinoAlerta(a), acc = a.componente === "revision_ia" ? accionIA() : null;
      return el("div", { clase: "alerta " + a.gravedad }, [
        el("div", { clase: "alerta-l" }, [el("span", { clase: "alerta-ic", "aria-hidden": "true", texto: a.gravedad === "baja" ? "i" : "!" }),
          el("div", { clase: "alerta-tx" }, [el("b", { texto: a.titulo }), el("small", { texto: aclara }),
            el("details", { clase: "alerta-mas" }, [el("summary", { texto: "Dato técnico" }), el("div", { clase: "detalle", texto: a.evidencia })])])]),
        el("div", { clase: "alerta-acc" }, [el("button", { type: "button", clase: acc || a.gravedad === "baja" ? "" : "si", texto: acc ? "Ver detalle" : dest[1], onclick: function () { ir(dest[0]); } }), acc])]);
    }
    // «Errores sin referencia humana» ya lo dice la tarjeta de arriba. Con alertas altas o medias, «Atención» va justo debajo del estado.
    atn = atn.filter(function (a) { return a.componente !== "revision_humana"; });
    var atnPrimero = atn.some(function (a) { return a.gravedad === "alta" || a.gravedad === "media"; });
    function pintarAtencion() {
      var at = el("div", { id: "alertas", clase: "atencion" });
      atn.slice(0, 3).forEach(function (a) { at.appendChild(tarjetaAlerta(a)); });
      if (atn.length > 3) at.appendChild(el("details", { clase: "mas-alertas" }, [el("summary", { texto: "Ver las " + (atn.length - 3) + " alertas restantes" }), el("div", { clase: "atencion" }, atn.slice(3).map(tarjetaAlerta))]));
      if (atn.length) c.appendChild(el("h2", { texto: "Atención" }));
      c.appendChild(at);
    }
    if (atnPrimero) pintarAtencion();
    // 3 · Tu meta de hoy (100 revisiones) y en qué orden hacerlas. Los casos de hoy se reparten: verdes y amarillos todos, rojos hasta 40, errores con lo que sobre.
    var nUrg = await pUrg;
    var rsm = await pRsm, hch = await pHch;
    rsm = rsm && !rsm.error ? rsm : null;
    // V3.3 (Eduardo, 15 dic): «Tu trabajo de hoy» y «En este orden» se quitaron; las revisiones se hacen desde la Pre-revisión.
    var TRABAJO_HOY = false;
    if (TRABAJO_HOY && rsm) {
      var META = 100, hchOk = !!(hch && !hch.error), hechas = hchOk ? Number(hch.hechas || 0) : 0, resto = hchOk ? Math.max(0, META - hechas) : META, pend = {};
      LINEAS.forEach(function (L) { pend[L[0]] = L[0] === "error" ? Number((rsm.err || {}).pend || 0) : Number(((rsm.pop || {})[L[0]] || {}).pend || 0); });
      var hoyN = {}, tope = { verde: 1e9, amarillo: 1e9, rojo: 40, error: 1e9 };
      LINEAS.forEach(function (L) { var t = Math.min(pend[L[0]], tope[L[0]], resto); hoyN[L[0]] = t; resto -= t; });
      var primera = LINEAS.filter(function (L) { return hoyN[L[0]] > 0; })[0] || LINEAS.filter(function (L) { return pend[L[0]] > 0; })[0], totalPend = LINEAS.reduce(function (t, L) { return t + pend[L[0]]; }, 0), faltan = Math.min(Math.max(0, META - hechas), totalPend), min = Math.round(faltan * 16 / 60);
      function irA(lin, empezar) { F["f-kpi"] = "pend"; F["f-lin"] = lin || ""; F["f-sub"] = ""; F["f-abierto"] = "1"; pag.errores = pag.ofertas = 1; autoEmpezar = !!empezar; ir("revisar"); }
      var barraM = el("i"); barraM.style.width = (hchOk ? Math.min(100, hechas / META * 100) : 0) + "%";
      c.appendChild(el("h2", { texto: "Tu trabajo de hoy" }));
      c.appendChild(el("div", { clase: "meta-hoy", id: "meta-hoy" }, [
        el("div", { clase: "meta-fila" }, [el("b", { clase: "meta-n", texto: hchOk ? String(faltan) : "—" }),
          el("span", { clase: "meta-tx" }, [el("b", { texto: !hchOk || faltan ? (faltan === 1 && hchOk ? "revisión por hacer" : "revisiones por hacer") : hechas >= META ? "Meta cumplida" : "Todo al día" }), el("small", { texto: !hchOk ? "No se pudo contar las de hoy" : faltan ? "Unos " + min + " min · 16 s cada una" : hechas >= META ? hechas + " hechas hoy" : "No hay más por revisar · " + hechas + " hechas" })]),
          (!hchOk || faltan) && primera && totalPend ? el("a", { href: "#revisar", id: "meta-empezar", clase: "meta-ir", texto: "Empezar", onclick: function (ev) { ev.preventDefault(); irA(primera[0], true); } }) : null]),
        el("span", { clase: "meta-barra" }, [barraM]),
        el("div", { clase: "meta-pie2" }, [el("span", { texto: (hchOk ? hechas : "—") + " de " + META }), hchOk ? el("span", { texto: "Verdes primero" }) : el("button", { type: "button", id: "meta-reintentar", texto: "Reintentar", onclick: function () { pintar(); } })])]));
      if (totalPend) c.appendChild(el("h2", { texto: "En este orden" }));
      var COL = { verde: "var(--luz-v)", amarillo: "var(--luz-a)", rojo: "var(--luz-r)", error: "var(--gris)" };
      var NOTA = { verde: "Los que dicen «Aceptar»", amarillo: "Todos los de hoy", rojo: "Hasta 40 al día", error: "Con lo que sobre" };
      if (totalPend) c.appendChild(el("div", { clase: "orden-hoy", id: "orden-hoy" }, LINEAS.map(function (L, k) {
        var pt = el("i", { clase: "orden-pt", "aria-hidden": "true" }); pt.style.background = COL[L[0]];
        return el("a", { href: "#revisar", clase: "orden-fila" + (pend[L[0]] ? "" : " vacia"), "data-lin": L[0], onclick: function (ev) { ev.preventDefault(); irA(L[0], false); } }, [
          el("span", { clase: "orden-paso", texto: String(k + 1) }), pt, el("span", { clase: "orden-nm" }, [el("b", { texto: L[3] }), el("small", { texto: NOTA[L[0]] })]),
          hchOk ? el("span", { clase: "orden-n" }, [el("b", { texto: String(hoyN[L[0]]) }), pend[L[0]] ? el("small", { texto: "hoy de " + pend[L[0]] }) : null]) : el("span", { clase: "orden-n", texto: String(pend[L[0]]) })]); })));
      if (totalPend && !hchOk) c.appendChild(el("div", { clase: "detalle", texto: "No se pudo contar lo de hoy: se muestra el total pendiente de cada color." }));
    } else if (TRABAJO_HOY) {
      c.appendChild(el("h2", { texto: "Tu trabajo de hoy" }));
      c.appendChild(el("div", { clase: "vacio fallo", role: "status" }, [el("p", { texto: "No se pudo cargar tu meta de hoy." }), el("button", { type: "button", texto: "Reintentar", onclick: function () { pintar(); } })]));
    }
    if (!atnPrimero) pintarAtencion();
    // 4 · Cuatro cifras: cada una lleva a su detalle.
    var porClave = {}; d.indicadores.forEach(function (i) { porClave[i.clave] = i; });
    var DEST = { lecturas: ["calidad", "resumen"], tasa_errores: ["calidad", "versiones"], calidad_interpretacion: ["calidad", "ia"] };
    var hs = d.historia || [];
    var SPARK = { lecturas: hs.map(function (x) { return x.lecturas; }), tasa_errores: hs.map(function (x) { return x.lecturas ? x.errores / x.lecturas : null; }) };
    var CORTO = { lecturas: "Lecturas", tasa_errores: "Errores", calidad_interpretacion: "Bien leídas" };
    function valorInd(i) { var v = i.valor === undefined || i.valor === null ? (i.k !== undefined && i.n ? i.k / i.n : null) : i.valor; return v === null ? "—" : (i.unidad && i.unidad.indexOf("proporci") === 0 ? pct(v) : Number(v).toLocaleString("en-US")); }
    function kpi(titulo, valor, sub, extra, v, p) {
      return el("a", { href: "#" + v + (p ? "/" + p : ""), clase: "kpi", onclick: function (ev) { ev.preventDefault(); ir(v, p); } }, [
        el("span", { clase: "kpi-t" }, [titulo, el("span", { "aria-hidden": "true", texto: "›" })]), el("span", { clase: "kpi-v", texto: valor }), el("span", { clase: "kpi-d", texto: sub }), extra]);
    }
    var cuatro = ["lecturas", "tasa_errores", "calidad_interpretacion"].map(function (k) { return porClave[k]; }).filter(Boolean).map(function (i) {
      var sub = i.n ? (i.clave === "lecturas" ? "en el periodo" : i.k + " de " + i.n + (i.n < 30 && i.clave === "calidad_interpretacion" ? " · pocos casos para opinar" : "")) : i.clave === "lecturas" ? "en el periodo" : "aún sin casos";
      var extra = SPARK[i.clave] ? spark(SPARK[i.clave]) : i.clave === "calidad_interpretacion" && i.n ? el("span", { clase: "medidor" }, [(function () { var b = el("i"); b.style.width = Math.round(i.k / i.n * 100) + "%"; b.style.background = i.n < 30 ? "var(--gris)" : "var(--verde)"; return b; })()]) : null;
      if (extra && i.clave === "tasa_errores" && Number(i.valor) === 0) extra.setAttribute("class", "spark bueno");
      return kpi(CORTO[i.clave], valorInd(i), sub, extra, DEST[i.clave][0], DEST[i.clave][1]); });
    var kc = await pKc;
    if (kc) {
      var gasto = (kc.por_modelo || []).reduce(function (s, x) { return s + Number(x.usd || 0); }, 0);
      cuatro.push(kpi("Gasto en IA", (kc.por_modelo || []).length ? "$" + gasto.toFixed(2) : "—", "USD en el periodo", sv("svg", { viewBox: "0 0 120 30", preserveAspectRatio: "none", class: "spark sp-gasto", "aria-hidden": "true" }, Array.apply(null, Array(9)).map(function (_, k) { return sv("rect", { x: k * 12, y: 22, width: 6, height: 5, rx: 2, class: "fant" }); }).concat([sv("rect", { x: 108, y: 6, width: 12, height: 21, rx: 3, class: "ult" })])), "ajustes"));
    }
    var comoVa = el("details", { clase: "completo", id: "como-va" }, [el("summary", { texto: "Cómo va · " + (verG ? "versión " + verG : (dias === 1 ? "ayer y hoy" : "últimos " + dias + " días")) })]);
    var cuerpoCV = el("div", { clase: "completo-cuerpo" }); comoVa.appendChild(cuerpoCV);
    var corteHoy = comoVa;
    if (cuatro.length) cuerpoCV.appendChild(el("div", { clase: "kpis", id: "esencial" }, cuatro));

    // 5 · Tendencia
    var h0 = d.historia || [];
    var hLect = el("h2", { texto: "Lecturas por día" }); cuerpoCV.appendChild(hLect);
    cuerpoCV.appendChild(el("div", { clase: "caja-v3", id: "tendencia" }, [graficaHoy(h0)]));
    c.appendChild(comoVa);

    // Cada parte del sistema, a un toque (los números y gráficas de calidad viven en Calidad › Resumen).
    var completo = el("details", { clase: "completo", id: "completo" }, [el("summary", { texto: "Todas las partes del sistema" })]);
    var cuerpo = el("div", { clase: "completo-cuerpo" }); completo.appendChild(cuerpo); c.appendChild(completo); dosCols(c, corteHoy || hLect); c = cuerpo;
    // Resumen en una barra y las partes agrupadas por estado: primero lo que falla, luego lo que funciona, luego lo que aún no se sabe.
    function pasoDe(x) { var p = PASOS.filter(function (q) { return q.claves.indexOf(x.clave) >= 0; })[0]; return p ? p.nombre : ""; }
    function posPaso(x) { for (var k = 0; k < PASOS.length; k++) if (PASOS[k].claves.indexOf(x.clave) >= 0) return k; return 99; }
    var GRUPOS = [["Con problemas", ["fuera_de_servicio", "degradado"]], ["Funcionan", ["operativo"]], ["Aún no se sabe", ["sin_comprobar", "sin_datos", "no_aplicable"]]];
    var conocidos = [].concat.apply([], GRUPOS.map(function (g) { return g[1]; }));
    var porGrupo = GRUPOS.map(function (g, gi) {
      return d.componentes.filter(function (x) { return g[1].indexOf(x.estado) >= 0 || (gi === 2 && conocidos.indexOf(x.estado) < 0); }).sort(function (a, b) { return posPaso(a) - posPaso(b); });
    });
    var nP = porGrupo[0].length, nB = porGrupo[1].length, nN = porGrupo[2].length;
    function claseP(x, gi) { return gi === 0 ? (x.estado === "degradado" ? "av" : "mal") : gi === 1 ? "ok" : "nd"; }
    var ICO_P = { ok: "M5 12.5l4.5 4.5L19 7", nd: "M6 12h12", av: "M12 5v9M12 19v.2", mal: "M12 5v9M12 19v.2" };
    function icoParte(cls) { return el("span", { clase: "parte-ic " + cls, "aria-hidden": "true" }, [sv("svg", { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "3.4", "stroke-linecap": "round", "stroke-linejoin": "round" }, [sv("path", { d: ICO_P[cls] })])]); }
    function leyenda(cls, n, t) { return el("span", {}, [el("i", { clase: cls }), el("b", { texto: String(n) }), t]); }
    var segs = []; porGrupo.forEach(function (lst, gi) { lst.forEach(function (x) { segs.push(el("i", { clase: claseP(x, gi) })); }); });
    c.appendChild(el("div", { clase: "res-cuerpo" }, [el("div", { clase: "res-seg", role: "img", "aria-label": nB + " funcionan, " + nN + " sin medir, " + nP + " con fallas" }, segs),
      el("div", { clase: "res-leg" }, [leyenda("ok", nB, "bien"), leyenda("nd", nN, "sin medir"), leyenda("mal", nP, "con fallas")])]));
    function filaParte(x, gi) {
      var pq = PREGUNTA[x.clave] || [x.nombre, x.nombre], cls = claseP(x, gi);
      return el("details", { clase: "parte " + cls, "data-clave": x.clave }, [
        el("summary", {}, [icoParte(cls), el("span", { clase: "parte-tx" }, [el("b", { texto: pq[0] }), gi === 1 ? null : el("small", { texto: RESPUESTA[x.estado] || TEXTO[x.estado] })]),
          el("span", { clase: "parte-tag", texto: pasoDe(x) }), el("span", { clase: "parte-ch", "aria-hidden": "true" })]),
        el("div", { clase: "parte-det" }, [el("p", { texto: pq[1] }),
          el("div", { clase: "detalle", texto: x.nombre + " · cómo se comprueba: " + txt(x.comprobacion) }),
          el("div", { clase: "detalle", texto: "Última vez que se comprobó: " + (x.ultima_comprobacion ? fechaHora(x.ultima_comprobacion) : "—") }),
          x.k !== undefined ? el("div", { clase: "detalle", texto: casos(x.k, x.n) }) : null,
          x.ms ? el("div", { clase: "detalle", texto: "Tiempo típico: " + x.ms + " ms" }) : null,
          el("div", { clase: "detalle", texto: "Depende de: " + ((x.depende_de || []).join(", ") || "—") })])]);
    }
    porGrupo.forEach(function (lst, gi) {
      if (!lst.length) return;
      c.appendChild(el("h2", { clase: "grupo-h" }, [el("span", { texto: GRUPOS[gi][0] }), el("span", { texto: String(lst.length) })]));
      c.appendChild(el("div", { clase: "grupo-l", id: gi === 1 ? "componentes" : null }, lst.map(function (x) { return filaParte(x, gi); })));
    });
  }

  // ---------- Calidad › Resumen: qué tan bien lee la app, con todos sus números ----------
  // Calidad con lo que se revisa de verdad (admin_calidad, SQL 012): avisos normales y errores decididos por una persona.
  function sumaCal(filas, ver, f) { return (filas || []).filter(function (x) { return !ver || x.version === ver; }).reduce(function (t, x) { return t + Number(f(x) || 0); }, 0); }
  function totalesCal(filas, ver) {
    var g = function (k) { return sumaCal(filas, ver, function (x) { return x.avisos[k]; }); }, e = function (k) { return sumaCal(filas, ver, function (x) { return x.errores[k]; }); };
    var dec = e("lector") + e("ia") + e("otro_valor");
    return { rev: g("revisados"), ok: g("correctas"), mal: g("valores_mal"), fp: g("falsos_positivos"), pend: g("pendientes"), conIa: g("con_ia"), iaOk: g("ia_acerto"),
             eLector: e("lector"), eIa: e("ia"), eDec: dec, ePend: e("pendientes") };
  }
  // Margen de error al 95 % (Wilson): «entre a y b de cada 100».
  function rangoWilson(k, n) {
    if (!n) return null; var z = 1.96, p = k / n, d = 1 + z * z / n, c0 = (p + z * z / (2 * n)) / d, m = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d;
    return [Math.round(Math.max(0, c0 - m) * 100), Math.round(Math.min(1, c0 + m) * 100)];
  }
  // Lector contra IA con imagen, sobre todo lo revisado: avisos normales y errores donde no coincidían.
  function compsCal(T) {
    var nL = T.rev + T.eDec, nI = T.conIa + T.eDec;
    return [{ componente: "lector", n: nL, coinciden: T.ok + T.eLector }, { componente: "vision", n: nI, coinciden: T.iaOk + T.eIa }];
  }
  // Calidad cuenta todo lo revisado de la versión, sin importar el rango de fechas (V1.5, tope del servidor: 92 días).
  // V3.50: la IA y Versiones piden lo mismo; se reutiliza la respuesta 60 s para no repetir la consulta.
  var cacheCal = null;
  function cargarCalidad(r) {
    if (cacheCal && Date.now() - cacheCal.t < 60000) return cacheCal.p;
    var p = cargarCalidad0(r); cacheCal = { t: Date.now(), p: p };
    p.then(function (x) { if (!x && cacheCal && cacheCal.p === p) cacheCal = null; });
    return p;
  }
  async function cargarCalidad0(r) { var x = await llamar("admin_calidad", { desde: iso(new Date(Date.now() - 90 * 864e5)) + "T06:00:00Z", hasta: iso(new Date(Date.now() + 864e5)) + "T06:00:00Z" }, true); return x && !x.error ? x.filas || [] : null; }
  function conCalidad(versiones, filas) {
    if (!filas) return versiones;
    return versiones.map(function (v) { var t = totalesCal(filas, v.version); return Object.assign({}, v, { con_referencia: t.rev, coinciden: t.ok }); });
  }
  // ---------- V3.47: Calidad en una sola página (9 secciones). V3.48: más compacta ----------
  var SEC_CAL = { resumen: "sec-efectividad", versiones: "sec-versiones", arreglos: "arreglos", ia: "sec-ia", conductores: "sec-conductores", examen: "sec-examen" };
  function pctE(q) { return q === null || q === undefined ? "—" : Math.round(q * 100) + " %"; }
  function nfmt(n) { return Number(n || 0).toLocaleString("en-US"); }
  // Acierto de las aceptadas solas: el de las coincidencias que una persona revisó (desde 30 casos).
  function aciertoSolas(t) { var n = Number(t.coinc_rev || 0); return n >= 30 ? Number(t.coinc_bien || 0) / n : null; }
  function efect(g, a) {
    var bien = Number(g.bien || 0), mal = Number(g.mal || 0), sol = Number(g.solas || 0), pend = Number(g.pend || 0), ver = bien + mal;
    var conSol = a !== null && sol > 0, num = bien + (conSol ? sol * a : 0), den = ver + (conSol ? sol : 0);
    return { q: den ? num / den : null, n: ver, bien: Math.round(num), den: den, conSol: conSol, sol: sol, pend: pend,
      peor: conSol && pend ? num / (den + pend) : null, mejor: conSol && pend ? (num + pend) / (den + pend) : null };
  }
  function secH(n, t, id) { return el("h2", { clase: "sec-v3", id: id || null, texto: n + ". " + t }); }
  // Una fila de una sola línea: nombre (verificadas) · barra · %. El detalle completo va en el título (al dejar el dedo encima).
  function filaE(nombre, x, detalle) {
    var i = el("i"); i.style.width = (x.q === null ? 0 : x.q * 100) + "%";
    return el("div", { clase: "fila-e " + claseAcierto(x.q, x.n), title: detalle || (x.n + " verificadas") }, [el("span", {}, [nombre, el("small", { texto: " " + nfmt(x.n) })]), el("div", { clase: "p" }, [i]), el("b", { texto: pctE(x.q) })]);
  }
  function semanaCorta(f) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(f || ""); return m ? Number(m[3]) + " " + MESES[Number(m[2]) - 1] : txt(f); }
  function gris(t, id) { return el("p", { clase: "gris-1", id: id || null, texto: t }); }
  // Pide el contenido de un plegable la primera vez que se abre (y no otra vez).
  function alAbrir(d, fn) {
    var pr = null;
    function carga() { if (!pr) pr = Promise.resolve().then(fn).catch(function (x) { if (window.console) console.error(x); }); return pr; }
    d.addEventListener("toggle", function () { if (d.open) carga(); });
    return carga;
  }
  function plegar(titulo, id) { var cu = el("div", { clase: "completo-cuerpo" }); return { d: el("details", { clase: "completo mas-det", id: id }, [el("summary", { texto: titulo }), cu]), c: cu }; }
  async function calidad(c) {
    skeleton(c);
    var e = await llamar("admin_efectividad", { p_version: verG || null }, true);
    var sk = c.querySelector(".skeleton"); if (sk) sk.remove();
    if (verG) c.appendChild(gris("Versión " + verG + " (secciones 1 a 5)."));
    if (!e || !e.total) c.appendChild(el("div", { clase: "vacio", texto: "No se pudo calcular la efectividad." }));
    else {
      var t = e.total, a = aciertoSolas(t), E = efect(t, a);
      // 1 · Efectividad de lectura
      c.appendChild(secH(1, "Efectividad de lectura", "sec-efectividad"));
      var bi = el("i"); bi.style.width = (E.q === null ? 0 : E.q * 100) + "%";
      c.appendChild(el("div", { clase: "caja-v3 efe " + claseAcierto(E.q, E.n), id: "efectividad" }, [
        el("div", { clase: "efe-l" }, [el("b", { clase: "efe-num", texto: pctE(E.q) }), el("span", { texto: E.q === null ? "Sin lecturas verificadas" : nfmt(E.bien) + " bien de " + nfmt(E.den) + (E.conSol ? "" : " verificadas") })]),
        el("div", { clase: "efe-barra" }, [bi]),
        el("small", { texto: "Faltan " + nfmt(E.pend) + " por revisar" + (Number(t.sin_pre) ? " (" + nfmt(t.sin_pre) + " sin IA, no salen en Revisar)" : "") + ". " +
          (E.conSol ? (E.pend ? "Puede quedar entre " + pctE(E.peor) + " y " + pctE(E.mejor) + "." : "")
            : "Las " + nfmt(E.sol) + " aceptadas solas se suman al revisar 30 coincidencias (van " + nfmt(t.coinc_rev) + ").") })]));
      // 2 · Tendencia por semana
      c.appendChild(secH(2, "Tendencia por semana"));
      var S = (e.semanas || []).slice(-8);
      c.appendChild(el("div", { clase: "caja-v3 filas-e", id: "tendencia" }, S.length ? S.map(function (w) {
        var x = efect(w, a); return filaE(semanaCorta(w.semana), x, x.n + " verificadas, " + nfmt(w.pend) + " sin revisar");
      }).concat([gris("Número junto a la fecha: verificadas." + (S.length < 4 ? " Solo " + S.length + " semanas con datos." : ""))]) : [gris("Sin semanas con datos.")]));
      // 3 · Errores que cambian la decisión (próximamente)
      c.appendChild(secH(3, "Errores que cambian la decisión"));
      c.appendChild(el("p", { clase: "gris-1", id: "decision", title: "Para saber cuándo un error te hizo rechazar un viaje bueno, y cuánto dinero dejaste pasar, la app tiene que mandar tus límites de Aceptar y Rechazar con cada captura. Hoy solo están en el teléfono.", texto: "Próximamente: necesita que la app mande tus límites de Aceptar y Rechazar." }));
      // 4 · Uber contra DiDi
      c.appendChild(secH(4, "Uber contra DiDi"));
      var ap = e.apps || {};
      c.appendChild(el("div", { clase: "caja-v3 filas-e", id: "uber-didi" }, [["Uber", ap.uber], ["DiDi", ap.didi]].map(function (x) { var g = x[1] || {}, y = efect(g, a); return filaE(x[0], y, y.n + " verificadas, " + nfmt(g.pend) + " sin revisar"); })));
      // 5 · Alarma de la muestra
      c.appendChild(secH(5, "Alarma de la muestra"));
      var mn = Number(t.muestra_rev || 0), me = Number(t.muestra_mal || 0), mq = mn ? me / mn : null, mrojo = mq !== null && mq > 0.05;
      // V3.50: dentro de una caja, texto corto y con "…" si no cabe; el texto completo va en el título.
      var alTx = mn < 30 ? "Pocos datos: " + mn + " de 30 revisadas" + (mn ? ", " + me + " con error" : "") : mrojo ? "Fallan " + pctE(mq) + ": pasa del 5 %, conviene revisar" : "Fallan " + Math.round(mq * 100) + " de cada 100 (límite 5 %)";
      c.appendChild(el("div", { clase: "caja-v3 filas-e caja-alarma" }, [el("p", { clase: "alarma-1 " + (mn < 30 ? "baja" : mrojo ? "alta" : "ok-v"), id: "muestra-aceptadas",
        title: alTx + ". Muestra al azar de las aceptadas solas. Límite 5 %: si pasa, se pone en rojo." }, [el("i", { "aria-hidden": "true" }), el("span", { texto: alTx })])]));
    }
    // 6 · Por versión (lo técnico, plegado)
    c.appendChild(secH(6, "Por versión", "sec-versiones"));
    if (e && e.versiones) {
      var aV = e.total ? aciertoSolas(e.total) : null;
      // V3.51: solo desde la v11.
      var vs = e.versiones.filter(function (v) { return /^\d+(\.\d+){1,2}$/.test(String(v.version)) && versionNum(v.version) >= VER_MIN; });
      c.appendChild(el("div", { clase: "caja-v3 filas-e", id: "efe-versiones" }, vs.length ? vs.map(function (v) {
        var x = efect(v, aV); return filaE(v.version + (ETIQUETA_VER[v.version] ? " " + ETIQUETA_VER[v.version] : ""), x, x.n + " verificadas, " + nfmt(v.pend) + " sin revisar");
      }) : [gris("Todavía no hay lecturas de la v11.")]));
    }
    var p6 = plegar("Más detalles: arreglos, eficiencia y comparar versiones", "det-versiones"), s6 = el("div", { id: "cal-versiones" }); p6.c.appendChild(s6); c.appendChild(p6.d);
    var s7 = el("div", { id: "cal-ia" });
    c.appendChild(secH(7, "La IA", "sec-ia")); c.appendChild(s7);
    c.appendChild(secH(8, "Conductores y teléfonos", "sec-conductores"));
    var p8 = plegar("Más detalles: conductores y teléfonos", "det-conductores"), s8 = el("div", { id: "cal-conductores" }); p8.c.appendChild(s8); c.appendChild(p8.d);
    c.appendChild(secH(9, "Números técnicos"));
    var p9 = plegar("Tiempos, reintentos, velocidad de la IA y fallas", "mas-numeros"); c.appendChild(p9.d);
    // V3.50: antes se pedían ~10 consultas a la vez y la base cancelaba algunas por tiempo.
    // Ahora: la IA (a la vista) primero; lo plegado se pide solo al abrirlo, una vez.
    // V3.90 (Eduardo, 25 dic 2026): el examen del lector (banco + capturas) por versión, app, teléfono y bug, y lo que espera entrar al banco.
    c.appendChild(secH(10, "Examen del lector", "sec-examen"));
    var s10 = el("div", { id: "cal-examen" }); c.appendChild(s10);
    var c6 = alAbrir(p6.d, function () { return versiones(s6); }), c8 = alAbrir(p8.d, function () { return dispositivos(s8); }), c9 = alAbrir(p9.d, function () { return tecnicos(p9.c); });
    var pEx = examenLector(s10).catch(function (x) { if (window.console) console.error(x); });
    await ia(s7).catch(function (x) { if (window.console) console.error(x); });
    await pEx;
    if (param === "versiones" || param === "arreglos") { p6.d.open = true; await c6(); }
    if (param === "conductores" || buscarEq.trim()) { p8.d.open = true; await c8(); }
    var ir0 = SEC_CAL[param], destino = ir0 && document.getElementById(ir0);
    if (destino) { var dt = destino.closest ? destino.closest("details") : null; if (dt) dt.open = true; if (destino.scrollIntoView) destino.scrollIntoView(); }
  }
  // V3.90: Calidad › Examen del lector. Lee auditoria.examen_resultado (lo sube «Compilar flavor play» con cada APK) y
  // auditoria.banco_pendientes (cada captura que verificas a mano aparece ahí hasta que entra al banco). Solo lectura.
  function filaN(nombre, ok, n, detalle) { return filaE(nombre, { q: n ? ok / n : null, n: n }, detalle || (ok + " de " + n)); }
  function examenCaja(r, previo) {
    var D = r.detalle || {}, n = Number(r.total || 0), ok = Number(r.aciertos || 0), oa = r.aciertos_antes;
    var fecha = r.creado ? new Date(r.creado).toLocaleString("es-MX", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";
    var bi = el("i"); bi.style.width = (n ? ok / n * 100 : 0) + "%";
    // V3.91: el modo examen de la tablet sube con rama «tablet-fotos» (lee las fotos guardadas, sin «antes»).
    var q = n ? ok / n : null, cab = [txt(r.version) + (r.version_code ? " (" + r.version_code + ")" : ""), r.rama === "tablet-fotos" ? "con las fotos, en tu tablet" + (D.sin_foto ? " (" + D.sin_foto + " sin foto)" : "") : r.rama, fecha].filter(Boolean).join(" · ");
    var arr = (D.arreglo || []).length, rot = (D.rompio || []).length;
    var hijos = [
      el("div", { clase: "efe-l" }, [el("b", { clase: "efe-num", texto: pctE(q) }), el("span", { texto: nfmt(ok) + " bien de " + nfmt(n) + " casos" })]),
      el("div", { clase: "efe-barra" }, [bi]),
      el("small", { texto: cab + (oa !== null && oa !== undefined ? (/\.$/.test(cab) ? " " : ". ") + "Con " + txt(r.antes) + " salían " + nfmt(oa) + ". Arregló " + arr + ", rompió " + rot + "." : "") })];
    var cajas = [el("div", { clase: "caja-v3 efe " + claseAcierto(q, n), id: previo ? null : "examen-ultimo" }, hijos)];
    if (previo) return cajas[0];
    var grupo = function (titulo, obj, id, conAntes) {
      var ks = Object.keys(obj || {}); if (!ks.length) return null;
      return el("div", { clase: "caja-v3 filas-e", id: id }, [el("p", { clase: "gris-1", texto: titulo })].concat(ks.map(function (k) {
        var g = obj[k]; return filaN(conAntes ? (g.nombre || k) : k, Number(g.ok || 0), Number(g.n || 0), (g.ok || 0) + " de " + (g.n || 0) + (conAntes ? " arreglados" : " bien") + (g.antes === undefined || g.antes === null ? "" : " (antes " + g.antes + ")"));
      })));
    };
    cajas.push(grupo("Por app", D.por_app, "examen-app"));
    // Por bug, en frase completa (el nombre es largo y la barra lo cortaba).
    var B = D.por_bug || {}, kb = Object.keys(B);
    if (kb.length) cajas.push(el("div", { clase: "caja-v3 filas-e", id: "examen-bug" }, [el("p", { clase: "gris-1", texto: "Por bug: cuántos de sus casos ya se leen bien" })].concat(kb.map(function (k) {
      var g = B[k]; return el("p", { clase: "examen-bug-f", "data-bug": k }, [el("b", { texto: nfmt(g.ok) + " de " + nfmt(g.n) }), " · " + txt(g.nombre || k) + (g.antes ? " (antes " + g.antes + ")" : "")]);
    }))));
    if (D.sin_bug) cajas.push(gris(D.sin_bug + " fallas todavía sin nombre de bug."));
    if (rot) cajas.push(el("div", { clase: "caja-v3 filas-e", id: "examen-rompio" }, [el("p", { clase: "gris-1", texto: "Rompió (antes salían bien)" })].concat(D.rompio.slice(0, 20).map(function (x) { return gris(txt(x.caso) + ": " + txt(x.motivo)); }))));
    var pl = plegar("Más detalles: por origen, versión de la captura y teléfono", "det-examen");
    [grupo("Por origen", D.por_origen), grupo("Por versión de la captura", D.por_version), grupo("Por teléfono", D.por_telefono)].forEach(function (x) { if (x) pl.c.appendChild(x); });
    cajas.push(pl.d);
    return cajas;
  }
  async function examenLector(c) {
    skeleton(c);
    var res = await Promise.all([llamar("admin_examen_resultados", { p_limite: 8 }, false, true), llamar("admin_banco_pendientes", {}, false, true)]);
    var ex = res[0], pe = res[1];
    var sk = c.querySelector(".skeleton"); if (sk) sk.remove();
    var L = ex && ex.resultados ? ex.resultados : null;
    if (!L) c.appendChild(gris("Falta instalar el examen en Supabase.", "examen-falta"));
    else if (!L.length) c.appendChild(gris("Todavía no hay exámenes: sale el primero con el siguiente APK de prueba."));
    else {
      examenCaja(L[0]).forEach(function (x) { if (x) c.appendChild(x); });
      if (L.length > 1) {
        var ph = plegar("Exámenes anteriores", "det-examen-hist");
        L.slice(1).forEach(function (r) { ph.c.appendChild(examenCaja(r, true)); });
        c.appendChild(ph.d);
      }
    }
    if (pe && pe.total !== undefined) {
      var pa = pe.por_app || {}, partes = Object.keys(pa).map(function (k) { return k + " " + pa[k]; });
      c.appendChild(el("div", { clase: "caja-v3 filas-e", id: "banco-pendientes" }, [
        el("p", { clase: "gris-1", texto: "Pendientes del banco" }),
        el("p", { texto: Number(pe.total) ? nfmt(pe.total) + " capturas que verificaste esperan entrar al banco" + (partes.length ? " (" + partes.join(", ") + ")" : "") + ". Entran el domingo con tu sí." : "Todas tus verificadas ya están en el banco." }),
        gris("En el banco y el examen: " + nfmt(pe.en_banco || 0) + " casos." + (Number(pe.cambios) ? " Cambios tuyos esperando el domingo: " + nfmt(pe.cambios) + "." : ""))]));
    }
    c.appendChild(bancoCorregir());
  }
  // V3.90 (Eduardo, 26 dic 2026, en llamada: «Pues sí, sería bueno»): corregir la respuesta de un caso del banco o sacarlo.
  // Queda como pedido (auditoria.banco_cambios); el domingo pasa al repo y entra al examen. Un caso sacado no vuelve a entrar.
  function bancoCorregir() {
    var esRev = !!(yo && yo.rol === "revisor");
    var caja = el("div", { clase: "caja-v3 filas-e", id: "banco-corregir" });
    var tipo = el("select", { id: "bc-tipo", "aria-label": "Tipo de captura" }, [el("option", { value: "capturas_ok", texto: "Captura normal" }), el("option", { value: "errores_lector", texto: "Error dudoso" })]);
    var num = el("input", { id: "bc-num", inputmode: "numeric", autocomplete: "off", placeholder: "Número de captura" });
    var cuerpo = el("div", { id: "bc-cuerpo" });
    var buscar = async function () {
      var id = parseInt(String(num.value).replace(/\D/g, ""), 10); cuerpo.textContent = "";
      if (!(id > 0)) { cuerpo.appendChild(gris("Escribe el número de la captura.")); return; }
      var r = await llamar("admin_banco_caso", { p_origen: tipo.value, p_id: id }, false, true);
      if (!r) { cuerpo.appendChild(gris("Falta instalar esta parte en Supabase.")); return; }
      if (r.error) { cuerpo.appendChild(gris(r.error === "no_existe" ? "Esa captura no está en el banco ni en el examen." : "No se pudo leer el caso.")); return; }
      pintarCaso(r);
    };
    var bonito = function (e) { var m = /tarifa=([\d.]+) km=([\d.]+) min=([\d.]+)/.exec(e || ""); return e === "nada" ? "no es oferta" : m ? "$" + m[1] + " · " + m[2] + " km · " + m[3] + " min" : txt(e); };
    function pintarCaso(r) {
      cuerpo.textContent = "";
      var fuera = /^fuera\//.test(r.archivo || "");
      cuerpo.appendChild(el("p", {}, [el("b", { texto: txt(r.app) + " · " + txt(r.version) + " · " + txt(r.telefono) }), el("br"), "Respuesta del banco: " + (fuera ? "ya está fuera del banco" : bonito(r.esperado))]));
      if (r.pendiente) cuerpo.appendChild(gris("Ya pediste " + (r.pendiente.accion === "sacar" ? "sacarla" : "corregirla a " + bonito(r.pendiente.esperado)) + ". Entra el domingo. Si mandas otro cambio, reemplaza a este."));
      if (fuera || !esRev) { if (!esRev) cuerpo.appendChild(gris(textoSinPermiso("Tu rol es de solo lectura."))); return; }
      var m = /tarifa=([\d.]+) km=([\d.]+) min=([\d.]+)/.exec(r.esperado || "") || [];
      var campo = function (id, t, v) { return el("label", { clase: "campo-v" }, [el("span", { texto: t }), el("input", { id: id, inputmode: "decimal", autocomplete: "off", value: v || "" })]); };
      var fT = campo("bc-tarifa", "Tarifa ($)", m[1]), fK = campo("bc-km", "Total km", m[2]), fM = campo("bc-min", "Total min", m[3]);
      var nada = el("input", { type: "checkbox", id: "bc-nada" }); if (r.esperado === "nada") nada.checked = true;
      var nota = el("input", { id: "bc-nota", autocomplete: "off", placeholder: "Por qué (opcional)", maxlength: "300" });
      var msg = el("p", { clase: "gris-1", id: "bc-msg", "aria-live": "polite" });
      var mandar = async function (accion, extra) {
        var a = Object.assign({ p_origen: r.origen, p_id: Number(r.id), p_accion: accion, p_nota: nota.value || null }, extra || {});
        var x = await llamar("admin_banco_cambiar", a, false, true);
        if (!x || x.error) { msg.textContent = x && x.error === "valores_invalidos" ? "Faltan tarifa, km y min (o marca «No es oferta»)." : "No se guardó. Intenta otra vez."; return; }
        toast(accion === "sacar" ? "Listo: sale del banco el domingo." : "Listo: la corrección entra el domingo.");
        r.pendiente = { accion: accion, esperado: x.esperado }; pintarCaso(r);
      };
      var nv = function (f) { var v = parseFloat(String(f.querySelector("input").value).replace(",", ".")); return v > 0 ? v : null; };
      var sacar = el("button", { type: "button", id: "bc-sacar", clase: "rv-b rv-rojo", onclick: function () {
        if (sacar.dataset.seguro !== "1") { sacar.dataset.seguro = "1"; sacar.textContent = "Sí, sacarla del banco"; return; }
        mandar("sacar");
      } }, ["Sacar del banco"]);
      cuerpo.appendChild(el("div", { clase: "campos-v" }, [fT, fK, fM]));
      cuerpo.appendChild(el("label", { clase: "bc-nada" }, [nada, " No es oferta"]));
      cuerpo.appendChild(nota);
      cuerpo.appendChild(el("div", { clase: "bc-botones" }, [
        el("button", { type: "button", id: "bc-guardar", clase: "ia-btn ok", onclick: function () { mandar("corregir", { p_tarifa: nv(fT), p_km: nv(fK), p_min: nv(fM), p_nada: nada.checked }); } }, ["Guardar corrección"]), sacar]));
      cuerpo.appendChild(msg);
    }
    num.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); buscar(); } });
    caja.appendChild(el("p", { clase: "gris-1", texto: "Corregir o sacar un caso del banco" }));
    caja.appendChild(el("div", { clase: "bc-buscar" }, [tipo, num, el("button", { type: "button", id: "bc-buscar", clase: "rv-b rv-gris", onclick: buscar }, ["Buscar"])]));
    caja.appendChild(cuerpo);
    return caja;
  }
  async function tecnicos(c) {
    skeleton(c);
    var r = rango();
    var res = await Promise.all([llamar("admin_metricas", { desde: r.desde, hasta: r.hasta, app: null, version: verG || null }, true), llamar("admin_salud", { desde: r.desde, hasta: r.hasta }, true)]);
    var m = res[0], d = res[1];
    if (d && d.componentes) d.componentes = d.componentes.filter(function (x) { return x.clave !== "mercado_pago"; }); // V3.64
    var sk = c.querySelector(".skeleton"); if (sk) sk.remove();
    if (!d) { c.appendChild(el("div", { clase: "vacio", texto: "No se pudieron cargar los números técnicos." })); return; }
    var ind = {}; (d.indicadores || []).forEach(function (i) { ind[i.clave] = i; });
    var te = ind.tasa_errores, lecI = ind.lecturas, p50 = d.procesamiento ? d.procesamiento.ms_lectura_p50 : null;
    var teV = te ? (te.valor !== null && te.valor !== undefined ? Number(te.valor) : te.n ? te.k / te.n : null) : null;
    c.appendChild(el("div", { clase: "trio" }, [["Fallas al procesar", teV === null ? "—" : pct(teV)], ["Tarda en leer", p50 ? (p50 / 1000).toFixed(1) + " s" : "—"], ["Lecturas", lecI && lecI.valor !== undefined && lecI.valor !== null ? Number(lecI.valor).toLocaleString("en-US") : "—"]].map(function (x) {
      return el("div", {}, [el("small", { texto: x[0] }), el("b", { texto: x[1] })]); })));
    c.appendChild(el("h2", { texto: "Lecturas por día" })); c.appendChild(el("div", { clase: "caja-v3" }, [barrasDia(d.historia || [])]));
    c.appendChild(el("h2", { texto: "Los números" }));
    c.appendChild(el("div", { clase: "tarjetas", id: "inicio" }, d.indicadores.map(function (i) {
      return tarjeta(i, [i.clave === "calidad_interpretacion" ? enlace("Ver detalle", "ia") : i.clave === "veredictos_pendientes" ? enlace("Ver errores", "errores") :
        i.clave === "lecturas" || i.clave === "tasa_errores" ? enlace("Ver historial", "ofertas") : null]);
    })));
    var p = d.procesamiento;
    c.appendChild(el("h2", { texto: "Qué tan rápido y completo se revisa" }));
    c.appendChild(el("div", { clase: "tarjetas", id: "procesamiento" }, [["Recibidas", p.recibidas], ["Procesadas", p.procesadas], ["Fallidas", p.fallidas],
      ["Pendientes", p.pendientes === null ? "sin dato" : p.pendientes], ["Tiempo típico (milisegundos)", p.ms_lectura_p50], ["Tiempo de los más lentos (milisegundos)", p.ms_lectura_p90],
      ["Tiempo más lento (milisegundos)", p.ms_lectura_max], ["Lecturas repetidas por la app", p.reintentos]].map(function (x) {
      return el("div", { clase: "tarjeta" }, [el("div", { clase: "detalle", texto: x[0] }), el("div", { clase: "valor", texto: txt(x[1]) })]); })));
    c.appendChild(el("div", { clase: "detalle", texto: p.pendientes_nota }));
    c.appendChild(el("h2", { texto: "Calidad de lo que lee la app" }));
    c.appendChild(el("div", { clase: "tarjetas" }, [["Revisadas por una persona", d.calidad.con_referencia], ["Sin confirmar", d.calidad.sin_veredicto], ["Personas en desacuerdo", d.calidad.conflictos]].map(function (x) {
      return el("div", { clase: "tarjeta" }, [el("div", { clase: "detalle", texto: x[0] }), el("div", { clase: "valor", texto: txt(x[1]) })]); })));
    c.appendChild(el("div", { clase: "detalle", texto: d.calidad.nota }));
    c.appendChild(el("h2", { texto: "Cómo ha ido en los días" }));
    var h = d.historia || [];
    c.appendChild(el("div", { clase: "graficas", id: "graficas" }, [
      grafica("Lecturas y errores por día", [{ nombre: "Lecturas", clase: "a0", puntos: h.map(function (x) { return { x: x.dia, y: x.lecturas }; }) },
                                            { nombre: "Errores", clase: "a1", puntos: h.map(function (x) { return { x: x.dia, y: x.errores }; }) }]),
      grafica("Tiempo típico de lectura", [{ nombre: "ms", clase: "a2", puntos: h.map(function (x) { return { x: x.dia, y: x.ms_p50 }; }) }], " ms"),
      grafica("Costo de la revisión con IA", [{ nombre: "USD", clase: "a3", puntos: (d.costos_historia || []).map(function (x) { return { x: x.dia, y: Number(x.usd) }; }) }], " USD")]));
    if (m) {
      var grupos = { operacion: "Cómo está funcionando", calidad_humana: "Qué tanto acierta contra una persona", acuerdo_ia: "Cuántas veces la IA y el lector coinciden (no significa que acierten)", banco_historico: "Casos viejos (revisados antes)" };
      var mas = el("details", { clase: "mas-metricas", id: "mas-metricas" }, [el("summary", { texto: "Todas las métricas" })]);
      Object.keys(grupos).forEach(function (g) {
        var gs = (m.metricas || []).filter(function (x) { return x.grupo === g; });
        if (!gs.length) return;
        mas.appendChild(el("h2", { texto: grupos[g] }));
        mas.appendChild(el("div", { clase: "tarjetas" }, gs.map(metricaTarjeta)));
      });
      c.appendChild(mas);
    }
  }

  // ---------- 02 Errores ----------
  // Versiones de la app desde la 10.82 (lista desplegable); las nuevas se agregan solas al verse en los datos.
  // V1.7 (Eduardo, 15 dic 2026): selector dinámico. Fijas arriba: 10.92 (Producción, por defecto) y 10.170 (prueba);
  // el resto sale de admin_lista_versiones (versiones con lecturas en 14 días, < 1 s), sin esperar a admin_versiones (~13 s).
  // V3.51 (Eduardo, 18 dic 2026): se cuenta solo desde la v11 (11.0); las versiones anteriores ya no se listan.
  // V3.92 (Eduardo, 30 dic 2026): acepta versiones de tres números (11.1.1); la actual es la 11.1.1.
  var VER_MIN = 11000000, FIJAS = ["11.1.1"], ETIQUETA_VER = { "11.1.1": "Actual" };
  var VERSIONES = FIJAS.slice(), versionesCargadas = false, LECTURAS_VER = {};
  function versionNum(v) { var p = String(v).split("."); return Number(p[0]) * 1e6 + Number(p[1] || 0) * 1000 + Number(p[2] || 0); }
  function versionesOpc() {
    return [].concat(VERSIONES.map(function (v) { return el("option", { value: v, texto: v }); }));
  }
  var cargandoVersiones = null;
  function asegurarVersiones() {
    if (versionesCargadas) return Promise.resolve();
    if (cargandoVersiones) return cargandoVersiones;
    cargandoVersiones = (async function () {
      var d = null;
      try { var x = await cli.rpc("admin_lista_versiones", { p_dias: 14 }); d = x && x.data && !x.data.error ? x.data : null; } catch (e) { d = null; }
      if (!d || !d.versiones) { cargandoVersiones = null; return; } // sin respuesta: se queda con las fijas y reintenta al abrir el selector
      versionesCargadas = true;
      var otras = [];
      d.versiones.forEach(function (x) { var v = String(x.version || ""); if (!/^\d+(\.\d+){1,2}$/.test(v) || versionNum(v) < VER_MIN) return; LECTURAS_VER[v] = x.lecturas || 0; if (FIJAS.indexOf(v) < 0) otras.push(v); });
      otras.sort(function (a, b) { return versionNum(b) - versionNum(a); });
      VERSIONES = FIJAS.concat(otras);
    })();
    return cargandoVersiones;
  }
  async function cargarVersiones(sel) {
    await asegurarVersiones();
    var actual = sel.value; sel.textContent = ""; versionesOpc().forEach(function (o) { sel.appendChild(o); }); sel.value = actual;
  }
  function filtrosBase(extra) {
    var r = rango();
    var nodo = el("div", { clase: "filtros" }, [
      el("label", {}, ["Desde", el("input", { id: "f-desde", type: "date", value: r.desde.slice(0, 10) })]),
      el("label", {}, ["Hasta", el("input", { id: "f-hasta", type: "date", value: r.hasta.slice(0, 10) })]),
      el("label", {}, ["App", el("select", { id: "f-app" }, [el("option", { value: "", texto: "Todas" }), el("option", { value: "uber", texto: "Uber" }), el("option", { value: "didi", texto: "DiDi" })])]),
      ].concat(extra || []).concat([
      el("button", { id: "f-limpiar", type: "button", texto: "Limpiar", onclick: function () { F = {}; pag.errores = pag.ofertas = 1; scrollErrores = 0; pintar(); } })]));
    ["f-app", "f-version", "f-tipo", "f-estado", "f-resultado"].forEach(function (id) { var x = nodo.querySelector("#" + id); if (x && F[id] !== undefined) x.value = F[id]; });
    // 10.84 (propuesta B): los filtros se aplican solos al cambiar y el activo se resalta.
    function aplicar() {
      ["f-desde", "f-hasta", "f-app", "f-version", "f-tipo", "f-estado", "f-resultado"].forEach(function (id) { var x = document.getElementById(id); if (x) F[id] = x.value; });
      F.desde = F["f-desde"] || null; F.hasta = F["f-hasta"] || null; pag.errores = pag.ofertas = 1; scrollErrores = 0; pintar();
    }
    nodo.querySelectorAll("input, select").forEach(function (x) {
      x.addEventListener("change", aplicar);
      if (x.tagName === "SELECT" && x.value) x.parentNode.classList.add("act");
      if (x.id === "f-version") cargarVersiones(x);
    });
    var n = Object.keys(F).filter(function (k) { return F[k] && k.indexOf("f-") === 0 && k !== "f-desde" && k !== "f-hasta"; }).length;
    var pleg = el("details", { clase: "filtros-hoja" }, [el("summary", { texto: "Filtros" + (n ? " (" + n + ")" : "") }), nodo]);
    var movil = !!(window.matchMedia && matchMedia("(max-width:760px)").matches);
    pleg.open = movil ? filtrosAbiertos : true;
    pleg.addEventListener("toggle", function () { if (movil) filtrosAbiertos = pleg.open; });
    return pleg;
  }
  function opciones(id, etiqueta, vals, mapa) {
    return el("label", {}, [etiqueta, el("select", { id: id }, vals.map(function (v) { return el("option", { value: v, texto: (mapa && mapa[v]) || v || "Todos" }); }))]);
  }
  var VER_TXT = { referencia_doble: "Persona e IA de acuerdo", referencia_adjudicada: "Resuelto tras revisar", referencia_humana: "Revisado por una persona", conflicto_humano: "Personas en desacuerdo",
                  solo_ia: "Solo opinó la IA", heredado_no_revisado: "Caso viejo, sin revisar", sin_veredicto: "Sin revisar" };
  var TIPO_TXT = { diferencia: "Diferencia", rescate: "Rescate", desacuerdo: "Desacuerdo", reporte: "Reporte" };
  var RES_TXT = { oferta: "Oferta", duplicada: "Duplicada", varias: "Varias ofertas", abstencion: "Sin lectura", no_oferta: "No era oferta", descartada: "Descartada", timeout: "Tardó demasiado", error: "Error" };
  var VEREDICTOS = ["", "referencia_doble", "referencia_adjudicada", "referencia_humana", "conflicto_humano", "solo_ia", "heredado_no_revisado", "sin_veredicto"];
  function valor(id) { if (id === "f-version") return verG || null; return F[id] ? F[id] : null; }

  // ---------- Errores: tarjetas con la comparación a la vista ----------
  var VER_ET = { solo_ia: ["SOLO IA", "aviso"], conflicto_humano: ["EN DESACUERDO", "mal"], referencia_doble: ["REVISADO", "ok"], referencia_adjudicada: ["REVISADO", "ok"],
                 referencia_humana: ["REVISADO", "ok"], heredado_no_revisado: ["CASO VIEJO", "nd"], sin_veredicto: ["SIN REVISAR", "nd"] };
  var CHIPS = [["sin_veredicto", "Sin revisar"], ["solo_ia", "Solo IA"], ["conflicto_humano", "En desacuerdo"], ["referencia_humana", "Revisados"], ["", "Todos"]];
  function etiquetaVeredicto(v) { var x = VER_ET[v] || [v ? String(v).toUpperCase() : "SIN DATO", "nd"]; return el("span", { clase: "vb " + x[1], texto: x[0] }); }
  function tkm(l) { return [l.tarifa === null || l.tarifa === undefined ? "—" : "$" + l.tarifa, l.km === null || l.km === undefined ? "—" : l.km + " km", l.min === null || l.min === undefined ? "—" : l.min + "'"]; }
  function clave3(l) { return [l.tarifa, l.km, l.min].map(txt).join("|"); }
  // Qué casillas no coinciden: con referencia humana, lo que se aparta de ella; sin ella, lector contra IA.
  function marcas(lec, ia, hu) {
    var L = clave3(lec), I = ia.oferta === false ? "no_oferta" : clave3(ia);
    if (hu) { var H = clave3(hu); return { l: L !== H, i: I !== H, h: L !== H && I !== H }; }
    return { l: L !== I, i: L !== I, h: false };
  }
  function casilla(titulo, lineas, marca) { return el("div", { clase: "casilla" + (marca ? " dif" : "") }, [el("small", { texto: titulo })].concat(lineas.map(function (t) { return el("div", { texto: t }); }))); }
  function comparar3(lec, ia, hu) {
    var m = marcas(lec, ia, hu);
    return el("div", { clase: "comp3", id: "comparar" }, [
      casilla("Lector", tkm(lec), m.l),
      casilla("IA", ia.oferta === false ? ["no era oferta"] : tkm(ia), m.i),
      casilla("Humano", hu ? (hu.clase && hu.tarifa === undefined ? [hu.clase] : tkm(hu)) : ["sin referencia"], m.h)]);
  }
  function tarjetaError(f) {
    var lec = f.lector_lectura || {}, ia = f.ia_lectura || {}, hu = f.referencia || null;
    var CAMPOS = [["Tarifa", "tarifa", function (v) { return "$" + v; }], ["Km", "km", function (v) { return String(v); }], ["Min", "min", function (v) { return String(v); }]];
    var nulo = function (v) { return v === null || v === undefined; };
    var dif = el("div", { clase: "caso-dif" });
    if (ia.oferta === false) dif.append("Lector ", el("b", { texto: tkm(lec).join(" · ") }), " · IA ", el("em", { texto: "no era oferta" }));
    else {
      var c = CAMPOS.filter(function (k) { var ref = hu && !nulo(hu[k[1]]) ? hu[k[1]] : ia[k[1]]; return !nulo(lec[k[1]]) && !nulo(ref) && String(lec[k[1]]) !== String(ref) || (hu && !nulo(hu[k[1]]) && !nulo(ia[k[1]]) && String(ia[k[1]]) !== String(hu[k[1]])); })[0];
      if (c) dif.append(c[0] + ": Lector ", el("b", { texto: nulo(lec[c[1]]) ? "—" : c[2](lec[c[1]]) }), " · IA ", el("em", { texto: nulo(ia[c[1]]) ? "—" : c[2](ia[c[1]]) }), hu && !nulo(hu[c[1]]) ? " · Humano " + c[2](hu[c[1]]) : "");
      else dif.append(el("b", { texto: tkm(lec).join(" · ") }));
    }
    var app = String(f.app || "").toLowerCase(), ve = VER_ET[f.estado_veredicto] || ["SIN DATO", "nd"];
    function abrir(ev) {
      ev.preventDefault();
      if (!(window.matchMedia && matchMedia("(min-width:1000px) and (orientation:landscape)").matches)) { ir("errores", String(f.id)); return; }
      var l = document.getElementById("lado"); if (!l) return; l.textContent = ""; l.hidden = false;
      document.querySelectorAll(".error-tarjeta.sel").forEach(function (x) { x.classList.remove("sel"); }); fila.classList.add("sel");
      lecturaUniversal(l, "error", f.id); l.scrollTop = 0;
    }
    var fila = el("a", { href: "#revisar/" + f.id, clase: "error-tarjeta caso-fila", "data-id": String(f.id), onclick: abrir }, [
      el("span", { clase: "plat " + (app === "didi" ? "d" : app === "uber" ? "u" : "x"), "aria-hidden": "true", texto: app === "didi" ? "D" : app === "uber" ? "U" : "?" }),
      el("span", { clase: "caso-tx" }, [
        el("span", { clase: "caso-l1" }, [el("b", { texto: "#" + f.id }), el("span", { texto: fechaHora(f.creado) })]),
        dif,
        el("span", { clase: "caso-meta" }, [el("span", { clase: "punto " + ve[1], "aria-hidden": "true" }), (TIPO_TXT[f.tipo] || txt(f.tipo)) + " · " + ve[0].charAt(0) + ve[0].slice(1).toLowerCase() + " · " + txt(f.app) + " " + txt(f.version) + (f.tiene_captura ? " · con captura" : "")])]),
      el("span", { clase: "chev", "aria-hidden": "true", texto: "›" })]);
    return fila;
  }
  function pasosSeg(estado) {
    var k = ESTADOS_SEG.indexOf(estado);
    return el("div", { clase: "pasos-seg", role: "img", "aria-label": "Seguimiento: " + String(estado).replace(/_/g, " ") + ", paso " + (k + 1) + " de " + ESTADOS_SEG.length },
      ESTADOS_SEG.map(function (s, i) { return el("i", { clase: i <= k ? "hecho" : "" }); }));
  }
  async function errores(c) {
    if (esId(param)) return lecturaUniversal(c, "error", Number(param));
    // La cola abre en «Sin revisar»: primero lo que espera una decisión.
    if (F["f-estado"] === undefined) F["f-estado"] = "sin_veredicto";
    c.appendChild(el("div", { clase: "chips", role: "group", "aria-label": "Veredicto" }, CHIPS.map(function (ch) {
      return el("button", { type: "button", clase: "chip", "aria-pressed": String((F["f-estado"] || "") === ch[0]), texto: ch[1], onclick: function () { F["f-estado"] = ch[0]; pag.errores = 1; scrollErrores = 0; pintar(); } }); })));
    c.appendChild(filtrosBase([opciones("f-tipo", "Tipo", ["", "diferencia", "rescate", "desacuerdo", "reporte"], TIPO_TXT), opciones("f-estado", "Estado de revisión", VEREDICTOS, VER_TXT)]));
    skeleton(c);
    var r = rango(), argsE = { desde: r.desde, hasta: r.hasta, app: valor("f-app"), version: valor("f-version"), tipo: valor("f-tipo"), estado_veredicto: valor("f-estado") };
    var d = await traerPaginasLista("admin_errores", argsE, "errores");
    var sk = c.querySelector(".skeleton"); if (sk) sk.remove();
    if (!d) return;
    dirCola = 1; colaErrores = (d.filas || []).map(function (f) { return Number(f.id); });
    var chipAct = c.querySelector('.chip[aria-pressed="true"]'); if (chipAct) chipAct.textContent += " · " + d.total;
    var lista = el("div", { clase: "lista" }), lado = el("aside", { id: "lado", clase: "lado", "aria-label": "Detalle del error", hidden: "" });
    var dividido = el("div", { clase: "dividido" }, [lista, lado]); c.appendChild(dividido); var cpad = c; c = lista;
    var cajaE = el("div", { clase: "error-lista", id: "errores-lista" }, d.filas.length ? d.filas.map(function (f) { return tarjetaError(f); }) : [el("div", { clase: "vacio", texto: "Sin errores con estos filtros. Prueba quitar la versión o ampliar las fechas." })]);
    c.appendChild(cajaE);
    c.appendChild(masFilas("errores", "admin_errores", argsE, d, cajaE, tarjetaError, function (nuevas) { colaErrores = colaErrores.concat(nuevas.map(function (f) { return Number(f.id); })); }));
    c = cpad;
  }
  var ESTADOS_SEG = ["nuevo", "pendiente_de_revision", "en_investigacion", "causa_identificada", "corregido", "verificado", "cerrado"];
  var CAUSAS = ["", "ocr", "interpretacion", "tarjeta_equivocada", "pantalla_cambio", "ia", "dato_ambiguo", "otra"];
  // Captura del error: se descarga con tu sesión (el bucket sigue privado) y se muestra en su cuadro, sin dejar enlace.
  async function cargarCaptura(id) {
    aviso("");
    try {
      var r = await cli.storage.from("capturas").download(id + ".webp");
      if (r.error || !r.data) { aviso(r.error && /not.?found|404|Object/i.test(String(r.error.message || r.error)) ? "La captura ya no existe." : "No se pudo cargar la captura: " + ((r.error && r.error.message) || "sin permiso")); return null; }
      return URL.createObjectURL(r.data);
    } catch (e) { aviso("No se pudo cargar la captura."); return null; }
  }
  function abrirVisor(url, id) {
    var previo = document.activeElement;
    function cerrar() { visor.remove(); document.removeEventListener("keydown", tecla); if (previo && previo.focus) previo.focus(); }
    function tecla(ev) { if (ev.key === "Escape") cerrar(); }
    var img = el("img", { src: url, alt: "Captura del error " + id, clase: "visor-img" });
    img.addEventListener("click", function () { img.classList.toggle("ampliada"); });
    var cierre = el("button", { type: "button", clase: "visor-cierre", "aria-label": "Cerrar captura", texto: "✕", onclick: cerrar });
    var visor = el("div", { id: "visor", role: "dialog", "aria-modal": "true", "aria-label": "Captura del error " + id }, [
      el("div", { clase: "visor-cab" }, [el("b", { texto: "Captura · Error #" + id }), el("span", { clase: "detalle", texto: "Toca la imagen para ampliar" }), cierre]), el("div", { clase: "visor-marco" }, [img])]);
    document.body.appendChild(visor); document.addEventListener("keydown", tecla); cierre.focus();
  }
  function legibleCap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  // V3.81 (Eduardo, 22 dic): recorta las franjas negras de arriba y abajo de la captura para que la oferta llene la columna.
  // «Ampliar» sigue mostrando la imagen completa. Si algo falla, se queda la imagen como estaba.
  var urlRecorte = null;
  function recortarNegro(img) {
    function hacer() {
      try {
        var W = img.naturalWidth, H = img.naturalHeight; if (!W || !H || img.dataset.recortada) return;
        var w = 90, h = Math.max(1, Math.round(H * w / W));
        var cv = document.createElement("canvas"); cv.width = w; cv.height = h;
        var cx = cv.getContext("2d"); if (!cx) return; cx.drawImage(img, 0, 0, w, h);
        var px = cx.getImageData(0, 0, w, h).data;
        var negra = function (y) { for (var x = 0; x < w; x++) { var i = (y * w + x) * 4; if (px[i] > 28 || px[i + 1] > 28 || px[i + 2] > 28) return false; } return true; };
        var a = 0, b = h - 1; while (a < h && negra(a)) a++; while (b > a && negra(b)) b--;
        if (b - a < h * 0.2) return;
        // V3.86 (Eduardo, 24 dic 2026): si abajo hay una tarjeta oscura debajo de un mapa claro (la oferta), se recorta a esa tarjeta.
        var lum = function (i) { return 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]; };
        var mediana = function (y) { var v = []; for (var x = 2; x < w - 2; x++) v.push(lum((y * w + x) * 4)); v.sort(function (p, q) { return p - q; }); return v[v.length >> 1]; };
        var alto0 = b - a + 1, tramos = [], y = b;
        while (y >= a) { var luz = mediana(y) > 170, e1 = y; while (y >= a && (mediana(y) > 170) === luz) y--; tramos.push([luz, y + 1, e1]); }
        var k = 0, salto = 0, largo = function (t) { return t[2] - t[1] + 1; };
        while (k < tramos.length && salto < alto0 * 0.15 && (tramos[k][0] || largo(tramos[k]) < alto0 * 0.04)) { salto += largo(tramos[k]); k++; }
        if (k + 1 < tramos.length && !tramos[k][0] && largo(tramos[k]) >= alto0 * 0.18 && largo(tramos[k]) <= alto0 * 0.85 && largo(tramos[k + 1]) >= alto0 * 0.05) {
          var m1 = Math.round(alto0 * 0.01); a = Math.max(a, tramos[k][1] - m1); b = Math.min(b, tramos[k][2] + m1);
        }
        var arriba = Math.max(0, Math.floor(a * H / h) - 2), abajo = Math.min(H, Math.ceil((b + 1) * H / h) + 2), alto = abajo - arriba;
        if (H - alto < H * 0.06) return;
        var out = document.createElement("canvas"); out.width = W; out.height = alto;
        var ox = out.getContext("2d"); if (!ox || !out.toBlob) return; ox.drawImage(img, 0, arriba, W, alto, 0, 0, W, alto);
        out.toBlob(function (bl) {
          if (!bl || !img.isConnected) return;
          if (urlRecorte) URL.revokeObjectURL(urlRecorte);
          urlRecorte = URL.createObjectURL(bl); img.dataset.recortada = "1"; img.src = urlRecorte;
          var cap = img.closest(".ficha-cap"); if (cap) { cap.classList.add("recortada"); cap.style.setProperty("--rc", (W / alto).toFixed(4)); }
        }, "image/jpeg", 0.92);
      } catch (err) { /* sin recorte */ }
    }
    if (img.complete && img.naturalWidth) setTimeout(hacer, 0); else img.addEventListener("load", hacer, { once: true });
  }
  function marcoCaptura(e) {
    var marco = el("div", { clase: "marco-captura vacio", id: "marco-captura" });
    function vacio(texto, conBoton, rotulo) {
      marco.textContent = ""; marco.classList.add("vacio");
      var centro = el("div", { clase: "marco-centro" }, [conBoton ? el("button", { type: "button", id: "ver-captura", clase: "ver-captura", texto: rotulo || "Ver captura", onclick: cargar }) : null, el("span", { texto: texto })]);
      marco.appendChild(centro);
    }
    async function cargar(ev) {
      var b = ev && ev.currentTarget; if (b) { b.disabled = true; b.textContent = "Cargando…"; }
      marco.classList.add("cargando");
      var url = await cargarCaptura(e.id);
      marco.classList.remove("cargando");
      if (!url) { vacio(navigator.onLine === false ? "Sin internet." : "No se pudo cargar la captura.", true, "Reintentar"); return; }
      marco.textContent = ""; marco.classList.remove("vacio");
      var img = el("img", { src: url, alt: "Captura del error " + e.id, clase: "captura-img" });
      img.addEventListener("click", function () { abrirVisor(url, e.id); }); recortarNegro(img);
      marco.appendChild(img);
      marco.appendChild(el("button", { type: "button", clase: "marco-ampliar", "aria-label": "Ampliar captura", texto: "⤢", onclick: function () { abrirVisor(url, e.id); } }));
      if (e.creado) marco.appendChild(el("span", { clase: "marco-hora", texto: hora(e.creado) }));
    }
    if (e.evidencia && e.evidencia.captura) { vacio("Cargando captura…", false); setTimeout(cargar, 0); } else vacio("Sin captura (se borra sola a los 7 días).", false);
    return marco;
  }
  function hojaSeguimiento(id, estadoActual) {
    var viejo = document.getElementById("hoja-seg"); if (viejo) viejo.remove();
    function cerrar() { h.remove(); }
    var sEst = opciones("s-estado", "Estado", ESTADOS_SEG.slice(1)), sCau = opciones("s-causa", "Causa", CAUSAS);
    var h = el("div", { id: "hoja-seg", role: "dialog", "aria-modal": "true", "aria-label": "Registrar seguimiento", onkeydown: function (ev) { if (ev.key === "Escape") cerrar(); } }, [
      el("div", { clase: "velo", onclick: cerrar }),
      el("div", { clase: "panel-hoja" }, [el("div", { clase: "asa", "aria-hidden": "true" }), el("h2", { texto: "Registrar seguimiento" }),
        el("div", { clase: "dos-col" }, [sEst, sCau]),
        el("label", {}, ["Nota (opcional)", el("input", { id: "s-nota", maxlength: "300", autocomplete: "off" })]),
        el("button", { id: "s-guardar", type: "button", clase: "primario", texto: "Guardar", onclick: async function () { await guardarSeguimiento(id); } })])]);
    document.body.appendChild(h);
    var sel = h.querySelector("#s-estado"); if (sel) sel.focus();
  }
  async function guardarSeguimiento(id) {
    var r = await llamar("admin_seguimiento", { id: id, estado: document.getElementById("s-estado").value, causa: document.getElementById("s-causa").value || null,
      nota: document.getElementById("s-nota").value || null });
    var h = document.getElementById("hoja-seg"); if (h) h.remove();
    if (r) pintar();
  }
  // ---------- Veredicto humano: la referencia que usan Auditoría IA, Versiones y Ofertas ----------
  var CLASES_V = [["oferta", "Oferta"], ["no_oferta", "No es oferta"], ["varias", "Varias ofertas"], ["ilegible", "Ilegible"], ["cambio_pantalla", "Cambió la pantalla"]];
  var CONFIANZAS_V = [["baja", "Baja"], ["media", "Media"], ["alta", "Alta"]];
  // Tras guardar un veredicto: pasa solo al siguiente error de la lista (en el panel de escritorio solo se refresca).
  // La cola de casos sobrevive a recargar y a abrir un caso por enlace: se guarda y, si falta, se reconstruye con los pendientes.
  function guardarCola() { try { sessionStorage.setItem("checa-cola", JSON.stringify(colaErrores)); sessionStorage.setItem("checa-cola-dir", String(dirCola)); } catch (x) { /* sin almacenamiento */ } }
  async function asegurarCola(id) {
    var n = Number(id);
    if (colaErrores.indexOf(n) < 0) { try { var g = JSON.parse(sessionStorage.getItem("checa-cola") || "null"); if (Array.isArray(g) && g.indexOf(n) >= 0) { colaErrores = g; dirCola = sessionStorage.getItem("checa-cola-dir") === "-1" ? -1 : 1; } } catch (x) { /* ignorar */ } }
    if (colaErrores.indexOf(n) < 0) {
      var d = await llamar("admin_errores_lista", { p_estado: "pend", p_quien: null, p_limite: 100 });
      var ids = d && d.filas ? d.filas.map(function (f) { return Number(f.id); }) : [];
      if (ids.indexOf(n) < 0) ids.unshift(n);
      colaErrores = ids; dirCola = 1;
    }
    guardarCola();
  }
  // Deslizar el dedo hacia la izquierda pasa al siguiente caso; hacia la derecha, al anterior.
  function deslizar(nodo, atras, adelante) {
    var x0 = 0, y0 = 0, t0 = 0;
    nodo.addEventListener("touchstart", function (ev) { var t = ev.changedTouches[0]; x0 = t.clientX; y0 = t.clientY; t0 = Date.now(); }, { passive: true });
    nodo.addEventListener("touchend", function (ev) {
      var t = ev.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0;
      if (Date.now() - t0 > 700 || Math.abs(dx) < 60 || Math.abs(dy) > Math.abs(dx) * 0.6) return;
      if (dx < 0) { if (adelante) adelante(); } else if (atras) atras();
    }, { passive: true });
  }
  // dirCola: 1 = la lista va del más nuevo al más viejo; -1 = «Empezar por el más viejo»: «siguiente» sube hacia los más nuevos.
  function vecinoError(id, d) { var i = colaErrores.indexOf(Number(id)); return i < 0 ? null : (colaErrores[i + d * dirCola] || null); }
  // El veredicto se envía 7 segundos después de dar «Guardar», para poder deshacerlo. Se envía antes si cambias de pantalla,
  // si das otro veredicto o si sales de la pestaña.
  var pendienteV = null;
  async function commitirPendiente() {
    var p = pendienteV; if (!p) return; pendienteV = null; clearTimeout(p.timer);
    var t = document.getElementById("toast"); if (t && t.getAttribute("data-v") === "1") t.remove();
    var ok = await p.enviar();
    if (!ok) { aviso("No se pudo guardar el veredicto del error #" + p.id + ". Ábrelo y vuelve a intentarlo.", false); return; }
    toast("Veredicto guardado");
    contarUrgentes();
    if (enDetalle() && String(param) === String(p.id)) pintar();
  }
  function programarVeredicto(id, enviar) { pendienteV = { id: id, enviar: enviar, timer: setTimeout(commitirPendiente, 7000) }; }
  function deshacerVeredicto() {
    var p = pendienteV; if (!p) return; pendienteV = null; clearTimeout(p.timer);
    toast("Veredicto cancelado. No se guardó nada."); ir("errores", String(p.id));
  }
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "hidden") commitirPendiente(); });
  // V3.66 (Eduardo, 22 dic 2026): al avanzar se salta los errores que ya revisaste en esta sesión, y al terminar la lista regresa a Revisar.
  var errHechos = (function () { try { return JSON.parse(sessionStorage.getItem("checa-err-hechos") || "[]"); } catch (x) { return []; } })();
  function marcarHecho(id) { var n = Number(id); if (errHechos.indexOf(n) < 0) errHechos.push(n); try { sessionStorage.setItem("checa-err-hechos", JSON.stringify(errHechos.slice(-500))); } catch (x) { /* sin almacenamiento */ } }
  function sigPendiente(id) { var i = colaErrores.indexOf(Number(id)); if (i < 0) return null; for (var j = i + dirCola; j >= 0 && j < colaErrores.length; j += dirCola) { if (errHechos.indexOf(colaErrores[j]) < 0) return colaErrores[j]; } return null; }
  function avanzarError(id) {
    marcarHecho(id);
    var sig = sigPendiente(id), luego = !sig && colaSig && JSON.stringify(colaSig.cola) === JSON.stringify(colaErrores) ? colaSig : null;
    if (!sig && !luego) { ir("revisar"); toast("Veredicto guardado. Terminaste las de este renglón."); return; }
    toast(sig ? "Veredicto listo. Aquí va el siguiente." : "Errores listos. Ahora los pop-ups.", { texto: "Deshacer", onclick: deshacerVeredicto }, 7000);
    if (sig) ir("errores", String(sig)); else { guardarSig(null); abrirCapturasFT(luego.ft, luego.app); }
  }
  function hojaVeredicto(e, lec, ia, sug, guardarSug, preset) {
    var viejo = document.getElementById("hoja-ver"); if (viejo) viejo.remove();
    var conf = "", err = el("div", { clase: "aviso-cmp", id: "ver-error", hidden: "" });
    function cerrar() { h.remove(); }
    function campo(id, etiqueta, unidad, modo) { return el("label", { clase: "campo-v" }, [el("span", { texto: etiqueta + " (" + unidad + ")" }), el("input", { id: id, inputmode: modo || "decimal", autocomplete: "off", enterkeyhint: "next" })]); }
    var inT = campo("v-tarifa", "Tarifa", "$"), inK = campo("v-km", "Distancia", "km"), inM = campo("v-min", "Tiempo", "min");
    var selClase = el("select", { id: "v-clase" }, CLASES_V.map(function (c) { return el("option", { value: c[0], texto: c[1] }); }));
    var nota = el("input", { id: "v-nota", maxlength: "280", autocomplete: "off" });
    function poner(l) { document.getElementById("v-tarifa").value = l.tarifa === null || l.tarifa === undefined ? "" : l.tarifa; document.getElementById("v-km").value = l.km === null || l.km === undefined ? "" : l.km; document.getElementById("v-min").value = l.min === null || l.min === undefined ? "" : l.min; selClase.value = "oferta"; visibilidad(); }
    function visibilidad() { var of = selClase.value === "oferta"; ["v-tarifa", "v-km", "v-min"].forEach(function (id) { document.getElementById(id).closest("label").hidden = !of; }); }
    selClase.addEventListener("change", visibilidad);
    var iaNo = ia.oferta === false;
    var atajos = el("div", { clase: "atajos-v" }, [
      el("button", { type: "button", id: "atajo-ia", onclick: function () { if (iaNo) { selClase.value = "no_oferta"; visibilidad(); } else poner(ia); } }, [el("b", { texto: "La IA acertó" }), el("small", { texto: iaNo ? "no era oferta" : tkm(ia).join(" · ") })]),
      el("button", { type: "button", id: "atajo-lector", onclick: function () { poner(lec); } }, [el("b", { texto: "El OCR acertó" }), el("small", { texto: tkm(lec).join(" · ") })])]);
    var segConf = el("div", { clase: "seg3", role: "group", "aria-label": "Qué tan seguro estás" }, CONFIANZAS_V.map(function (c) {
      return el("button", { type: "button", "data-conf": c[0], "aria-pressed": String(conf === c[0]), texto: c[1], onclick: function (ev) { conf = c[0]; segConf.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-conf") === conf)); }); } }); }));
    var guardar = el("button", { id: "v-guardar", type: "button", clase: "primario", texto: "Guardar veredicto", onclick: async function () {
      err.hidden = true;
      var of = selClase.value === "oferta", t = parseFloat(document.getElementById("v-tarifa").value.replace(",", ".")), k = parseFloat(document.getElementById("v-km").value.replace(",", ".")), m = parseFloat(document.getElementById("v-min").value.replace(",", "."));
      if (of && !(t > 0 && k > 0 && m > 0)) { err.textContent = "Escribe la tarifa, la distancia y el tiempo correctos (mayores que cero)."; err.hidden = false; return; }
      if (!conf) { err.textContent = "Elige qué tan seguro estás de tu respuesta."; err.hidden = false; return; }
      var args = { objetivo: "error_lector", objetivo_id: String(e.id), clase: selClase.value, tarifa: of ? t : null, km: of ? k : null, min: of ? m : null,
        confianza: conf, evidencia_sha256: e.enlace.captura_sha256, nota: nota.value || null };
      var enviar = async function () {
        var r = null;
        // La sugerencia de la IA viaja solo si existe. Si la base aún no la acepta (falta el SQL 010), se guarda el veredicto sin ella.
        if (guardarSug) { try { var r1 = await cli.rpc("admin_veredicto", Object.assign({ ia_sugerencia: guardarSug }, args)); if (r1 && r1.data && r1.data.id) r = r1.data; } catch (x) { r = null; } }
        if (!r) r = await llamar("admin_veredicto", args);
        // V3.54: con la corrección número por número, también se guarda recogida y viaje (los totales, como quedaron en esta hoja).
        if (r && r.id && of && preset && typeof preset === "object" && preset.valores) guardarDesglose("error_lector", e.id, r.id, Object.assign({}, preset.valores, { tarifa: t, km: k, min: m }));
        return !!(r && r.id);
      };
      var lado = document.getElementById("lado");
      if (lado && !lado.hidden) {   // panel de escritorio: se guarda al momento
        guardar.disabled = true; guardar.textContent = "Guardando…";
        if (await enviar()) { h.remove(); toast("Veredicto guardado"); contarUrgentes(); pintar(); } else { guardar.disabled = false; guardar.textContent = "Guardar veredicto"; }
        return;
      }
      await commitirPendiente(); h.remove(); programarVeredicto(e.id, enviar); avanzarError(e.id);
    } });
    var h = el("div", { id: "hoja-ver", role: "dialog", "aria-modal": "true", "aria-label": "Dar veredicto", onkeydown: function (ev) { if (ev.key === "Escape") cerrar(); } }, [
      el("div", { clase: "velo", onclick: cerrar }),
      el("div", { clase: "panel-hoja" }, [el("div", { clase: "asa", "aria-hidden": "true" }), el("h2", { texto: "Dar veredicto" }),
        el("div", { clase: "detalle", texto: "Según la captura de las " + hora(e.creado) + ". Queda guardada como evidencia de tu veredicto." }),
        el("div", { clase: "etq", texto: "Atajos" }), atajos,
        el("div", { clase: "etq", texto: "Qué es" }), el("label", { clase: "campo-v" }, [selClase]),
        el("div", { clase: "campos-v" }, [inT, inK, inM]),
        el("div", { clase: "etq", texto: "Qué tan seguro estás (obligatorio)" }), segConf,
        el("label", { clase: "campo-v" }, [el("span", { texto: "Nota (opcional)" }), nota]), err, guardar])]);
    document.body.appendChild(h);
    if (sug) { if (sug.estado === "vigente") poner({ tarifa: sug.tarifa, km: sug.km, min: sug.min }); else { poner({ tarifa: null, km: null, min: null }); selClase.value = "no_oferta"; visibilidad(); } }
    else { poner(iaNo ? { tarifa: null, km: null, min: null } : ia); if (iaNo) { selClase.value = "no_oferta"; visibilidad(); } }
    if (preset && typeof preset === "object") { selClase.value = "oferta"; visibilidad(); poner(preset.valores); nota.value = preset.nota || ""; }
    else if (preset === "lector") poner(lec);
    else if (preset === "no") { poner({ tarifa: null, km: null, min: null }); selClase.value = "no_oferta"; visibilidad(); }
    selClase.focus();
  }
  // Valores redondeados: 18.8 km, no 18.799999999999997.
  function fmtV(k, v) { if (v === null || v === undefined || isNaN(Number(v))) return "—"; if (k === "tarifa") return "$" + Number(v).toFixed(2); var x = +Number(v).toFixed(1); return k === "km" ? x + " km" : x + " min"; }
  // Tarjeta de valores: primero lo que difiere (un bloque por campo) y debajo lo que coincide.
  // Una sola escala de letra: etiqueta 11 · fila 13 · valor 16.
  function icoOkV() { return el("span", { clase: "ci-ic", "aria-hidden": "true" }, [sv("svg", { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "3.4", "stroke-linecap": "round", "stroke-linejoin": "round" }, [sv("path", { d: "M5 12.5l4.5 4.5L19 7" })])]); }
  // Tarjeta de valores: OCR · IA · CHECK. Cada dato es {nom, k, o (OCR), i (IA), c (CHECK, la persona), iaNo (la IA dijo que no era oferta), cTxt (CHECK sin números)}.
  // El color solo decide: sin CHECK, lo distinto va con línea punteada y «≠»; con CHECK, verde lo que coincide y rojo lo que falló.
  var TOL_V = { tarifa: 0.01, km: 0.15, min: 1 };
  function numUni(k, v) { var t = fmtV(k, v), m = /^(.+) (km|min)$/.exec(t); return m ? [m[1], m[2]] : [t, ""]; }
  function celdaV(k, v, cls) { var n = numUni(k, v), at = { clase: "vq-v" + (cls ? " " + cls : "") }; return n[1] ? el("span", at, [el("b", { clase: "nn", texto: n[0] }), el("small", { texto: n[1] })]) : el("span", at, [el("b", { clase: "nn", texto: n[0] })]); }
  function textoV(t, cls) { return el("span", { clase: "vq-v t" + (cls ? " " + cls : "") }, [el("b", { texto: t })]); }
  function valoresCard(campos, sinIA) {
    var nulo = function (v) { return v === null || v === undefined; };
    if (sinIA) campos = campos.map(function (c) { return Object.assign({}, c, { i: undefined, iaNo: false }); });   // solo OCR y CHECK
    var igual = function (k, a, b) { return !nulo(a) && !nulo(b) && Math.abs(Number(a) - Number(b)) <= TOL_V[k]; };
    var filas = campos.map(function (c) {
      var hayIA = !c.iaNo && !nulo(c.i), hayC = !nulo(c.c) || !!c.cTxt, numC = !nulo(c.c);
      var eqOI = hayIA && igual(c.k, c.o, c.i);
      var oOk = numC ? igual(c.k, c.o, c.c) : false, iOk = numC ? (hayIA && igual(c.k, c.i, c.c)) : (c.cTxt ? !!c.iaNo : false);
      var todos = hayIA && eqOI && (!hayC || (numC && oOk && iOk));
      return { c: c, hayIA: hayIA, hayC: hayC, numC: numC, eqOI: eqOI, oOk: oOk, iOk: iOk, todos: todos, dif: !todos && (c.iaNo || (hayIA && !eqOI) || (hayC && !(oOk && (iOk || !hayIA)))) };
    });
    var orden = filas;   // orden fijo: Tarifa · Distancia · Tiempo
    var cab = el("div", { clase: "vq-cab " + (sinIA ? "qg2" : "qg3") }, (sinIA ? ["OCR", "CHECK"] : ["OCR", "IA", "CHECK"]).map(function (r, i) { return el("span", { clase: "vq-h" + (!sinIA && i === 1 ? " m" : r === "CHECK" ? " r" : ""), texto: r }); }));
    var bloques = orden.map(function (f) {
      var c = f.c, cuerpo;
      var sinC = !f.hayC;
      var titulo = el("div", { clase: "vq-h c" }, [el("span", { texto: c.nom }), sinC && f.dif ? el("span", { clase: "neq", texto: "≠" }) : null]);
      if (f.todos) cuerpo = el("div", { clase: "vq-v ok" }, [el("i", { clase: "okc", "aria-hidden": "true" }), el("b", { clase: "nn", texto: fmtV(c.k, c.o) }), el("small", { texto: f.hayC ? "coinciden los 3" : "coinciden OCR e IA" })]);
      else {
        var cO = f.hayC ? (f.oOk ? "g" : "rr") : (f.dif ? "ne" : ""), cI = f.hayC ? (f.iOk ? "g" : "rr") : (f.dif ? "ne" : "");
        var iaCel = c.iaNo ? textoV("no era oferta", cI) : f.hayIA ? celdaV(c.k, c.i, cI) : textoV("—", "nd");
        var chCel = f.numC ? celdaV(c.k, c.c, "g") : c.cTxt ? textoV(c.cTxt, "g") : textoV("—", "nd");
        cuerpo = el("div", { clase: "vq-fila " + (sinIA ? "qg2" : "qg3") }, sinIA ? [celdaV(c.k, c.o, cO), chCel] : [celdaV(c.k, c.o, cO), iaCel, chCel]);
      }
      return el("div", { clase: "vq-b", "data-metrica": c.k }, [titulo, cuerpo]);
    });
    return el("div", { clase: "vtc2", id: "comparar" }, [cab, el("div", { clase: "vbox" }, bloques)]);
  }
  // La captura toma la altura de la columna de valores y conserva su proporción.
  // Tablet en horizontal: reparte una pantalla en dos columnas (lo de antes de «corte» a la izquierda).
  // En vertical y en el teléfono los contenedores no cuentan (display: contents) y todo queda como siempre.
  function dosCols(c, corte, clase) {
    if (!corte || corte.parentNode !== c) return;
    var izq = el("div", { clase: "col-a" }), der = el("div", { clase: "col-b" }), a = true;
    Array.prototype.slice.call(c.childNodes).forEach(function (n) { if (n === corte) a = false; (a ? izq : der).appendChild(n); });
    c.appendChild(el("div", { clase: "dos-cols" + (clase ? " " + clase : "") }, [izq, der]));
  }
  function fichaFila(capEl, hijosCol, id) {
    return el("div", { clase: "ficha-fila", id: id || null }, [el("div", { clase: "ficha-cap" }, [capEl]), el("div", { clase: "ficha-col" }, hijosCol)]);
  }
  // «Más sobre…» va dentro de la fila: debajo en vertical; en tablet horizontal es la tercera columna, ya abierta.
  var HORIZONTAL = "(orientation:landscape) and (min-width:900px) and (min-height:560px)";
  function fichaLado(fila, hijos) {
    var lado = el("div", { clase: "ficha-lado" }, hijos); fila.appendChild(lado);
    if (window.matchMedia && matchMedia(HORIZONTAL).matches) lado.querySelectorAll("details").forEach(function (d) { d.open = true; });
    return lado;
  }
  // V3.59 (Eduardo, 21 dic 2026): tabla OCR · IA · Corrección. La corrección empieza con lo de la IA (o del OCR si la IA no trae
  // el dato), se edita tocando sus números ahí mismo y sus totales se suman solos. En OCR e IA va en rojo lo que no coincide
  // con la corrección. «Verificado» guarda lo de la columna Corrección. o = { ocr, ia, iaVig, decide, off, leer {pidiendo}, alVerificado, alNoOferta, bloqueo, clave }
  function pilaRevision(o) {
    var num = function (v) { return v !== null && v !== undefined && v !== "" && !isNaN(Number(v)); };
    var SV = o.ia, vig = !!o.iaVig, ocr = o.ocr || {};
    var hayIa = !!SV && (!vig || ["tarifa", "km", "min"].some(function (k) { return num(SV[k]); }));
    var noTxt = SV && !vig ? (SV.estado === "vencida" ? "oferta vencida" : SV.estado === "aceptada" ? "ya tomada" : "no es oferta") : null;
    // V3.44: km y min son el total del pop-up; recKm y recMin, la recogida. El viaje es total menos recogida (se calcula aquí).
    function partes(x) {
      x = x || {};
      var resta = function (t, r) { if (!num(t) || !num(r)) return null; var v = +(Number(t) - Number(r)).toFixed(1); return v < 0 ? null : v; };
      return { tarifa: x.tarifa, recKm: x.recKm, recMin: x.recMin, viaKm: resta(x.km, x.recKm), viaMin: resta(x.min, x.recMin), km: x.km, min: x.min };
    }
    var PO = partes(ocr), PI = hayIa && vig ? partes(SV) : {};
    // V3.89 (Eduardo, 24 dic 2026): tercer mosaico = Haiku (la segunda IA). En errores del lector no hay lectura: sale con guiones.
    var HK = o.haiku || null, hkVig = !!HK && (HK.estado === "vigente" || HK.oferta === true || (HK.estado == null && HK.oferta == null));
    var hayHk = !!HK && (!hkVig || ["tarifa", "km", "min"].some(function (k) { return num(HK[k]); }));
    var PH = hayHk && hkVig ? partes(HK) : {};
    var hkNoTxt = HK && !hkVig ? (HK.estado === "vencida" ? "oferta vencida" : HK.estado === "aceptada" ? "ya tomada" : "no es oferta") : null;
    var TOL3 = { tarifa: 0.01, recKm: 0.15, viaKm: 0.15, km: 0.15, recMin: 1, viaMin: 1, min: 1 };
    var UNI = { recKm: "km", viaKm: "km", km: "km", recMin: "min", viaMin: "min", min: "min" };
    var CLAVES = ["tarifa", "recKm", "recMin", "viaKm", "viaMin", "km", "min"];
    var NOMBRE = { tarifa: "Tarifa", recKm: "Recogida · distancia", recMin: "Recogida · tiempo", viaKm: "Viaje · distancia", viaMin: "Viaje · tiempo", km: "Total · distancia", min: "Total · tiempo" };
    function celda(k, v, cls) {
      if (!num(v)) return el("div", { clase: "t3-v nd" + (cls ? " " + cls : "") }, [el("b", { texto: "—" })]);
      // V3.75: sin unidades en la celda; van una sola vez en la columna de la izquierda.
      return el("div", { clase: "t3-v" + (cls ? " " + cls : "") }, [el("b", { texto: k === "tarifa" ? Number(v).toFixed(2) : UNI[k] === "km" ? Number(v).toFixed(1) : String(Math.round(Number(v))) })]);
    }
    var off = !!o.off, pidiendo = !!(o.leer && o.leer.pidiendo);
    var conCor = !!o.decide && !off && !!o.alVerificado;
    // V3.90 (Eduardo, 25 dic 2026): el veredicto ya NO copia solo a DeepSeek. Solo se llena solo cuando dos lectores
    // coinciden en tarifa, km y min (CHECA con DeepSeek o con Haiku, o DeepSeek con Haiku). Si no coinciden, ningún mosaico
    // queda en verde: él toca el que tenga razón (o CHECA para escribir a mano) y «Verificado» se activa hasta entonces.
    var C = null;
    var TRES = ["tarifa", "km", "min"];
    var iguales = function (A, B) { return TRES.every(function (k) { return num(A[k]) && num(B[k]) && Number(A[k]) > 0 && Math.abs(Number(A[k]) - Number(B[k])) <= TOL3[k] + 1e-9; }); };
    var alguien = TRES.some(function (k) { return num(PO[k]) || num(PI[k]) || num(PH[k]); });
    if (conCor) {
      if (!corActual || corActual.clave !== o.clave) corActual = null;
      if (!corActual || (!corActual.editados.length && !corActual.elegido)) {
        // Quién se toma solo: el par que coincide (CHECA primero). Sin nadie con números: CHECA vacío para escribir a mano.
        var auto = iguales(PO, PI) || iguales(PO, PH) ? "o" : iguales(PI, PH) ? "i" : !alguien ? "o" : null;
        if (auto) {
          var P0 = auto === "i" ? PI : PO, b = {}, de = function (k) { return num(P0[k]) ? Number(P0[k]) : null; };
          b.tarifa = de("tarifa"); b.km = de("km"); b.min = de("min"); b.recKm = de("recKm"); b.recMin = de("recMin");
          var resta = function (t, r) { if (!num(t) || !num(r)) return null; var y = +(Number(t) - Number(r)).toFixed(1); return y >= 0 ? y : null; };
          b.viaKm = resta(b.km, b.recKm); b.viaMin = resta(b.min, b.recMin);
          if (b.viaKm === null) b.viaKm = de("viaKm"); if (b.viaMin === null) b.viaMin = de("viaMin");
          corActual = { clave: o.clave, v: b, editados: [], manual: [], fuente: auto, solo: true };
        } else corActual = { clave: o.clave, v: null, editados: [], manual: [], fuente: null, sinElegir: true };
      }
      C = corActual.v;
    }
    var sinElegir = conCor && !C;
    var difiere = function (a, k) { return num(a) && num(C && C[k]) && Math.abs(Number(a) - Number(C[k])) > TOL3[k] + 1e-9; };
    var filas = [], celdasCor = {};
    function fila(k, etiqueta, fuerte, extra) {
      var ov = PO[k], iv = PI[k];
      var clO, clI;
      if (C) { clO = difiere(ov, k) ? "mal" : ""; clI = !vig && hayIa ? "mal" : difiere(iv, k) ? "mal" : ""; }
      else { var cls = num(ov) && num(iv) ? (Math.abs(Number(ov) - Number(iv)) <= TOL3[k] ? "ok" : "ne") : ""; clO = !hayIa ? "" : !vig ? "ne" : cls; clI = cls; }
      var cIa = !hayIa ? celda(k, null) : !vig ? (k === "tarifa" ? el("div", { clase: "t3-v t " + (C ? "mal" : "ne") }, [el("b", { texto: noTxt })]) : celda(k, null)) : celda(k, iv, clI);
      var x = (extra ? " " + extra : "") + (k === "tarifa" ? " t3-tf" : "");
      var cO = celda(k, ov, clO); cO.className += x; cIa.className += x;
      var r = [cO, cIa];
      if (C) { var cc = celda(k, C[k], "cor" + (corActual.editados.indexOf(k) >= 0 ? " editado" : "")); cc.className += x; celdasCor[k] = cc; r.push(cc); }
      return el("div", { clase: "t3-r", "aria-label": NOMBRE[k] }, r);
    }
    // V3.77 (Eduardo, 22 dic 2026): distribución de su bosquejo. Un encabezado OCR | DeepSeek | Corrección y, debajo,
    // una caja por dato (Tarifa, Recogida, Viaje, Total) con su título; cada número va debajo de su columna, a todo lo ancho.
    function caja(t, partes) { filas.push(el("div", { clase: "t3-caja" }, [el("div", { clase: "t3-ct", texto: t })].concat(partes))); }
    function sub(t) { return el("div", { clase: "t3-cs", texto: t }); }
    // V3.76 (Eduardo, 22 dic 2026): Tarifa, Recogida, Viaje y Total van como título pequeño encima de sus datos;
    // la columna de la izquierda solo lleva la unidad ($, min, km).
    function titulo(t) { filas.push(el("div", { clase: "t3-tit", texto: t })); }
    function grupo(t, kMin, kKm) { titulo(t); fila(kMin, "min"); fila(kKm, "km"); }
    function seccion(t) { filas.push(el("div", { clase: "t3-sec", texto: t })); }

    // V3.69 (Eduardo, 22 dic 2026): tocar el título OCR o IA copia esa columna completa a Corrección (no guarda nada; él da Verificado).
    var copiarCol = function (src, quien) {
      var vv = {}, de = function (k) { return num(src[k]) ? Number(src[k]) : null; };
      CLAVES.forEach(function (k) { vv[k] = de(k); });
      var resta = function (t, r) { if (!num(vv[t]) || !num(vv[r])) return null; var y = +(Number(vv[t]) - Number(vv[r])).toFixed(1); return y >= 0 ? y : null; };
      if (vv.viaKm === null) vv.viaKm = resta("km", "recKm"); if (vv.viaMin === null) vv.viaMin = resta("min", "recMin");
      corActual = { clave: o.clave, v: vv, editados: CLAVES.filter(function (k) { return vv[k] !== null; }), manual: [], fuente: quien || "o", elegido: true };
      var nueva = pilaRevision(o); if (raiz && raiz.parentNode) raiz.replaceWith(nueva);
    };
    var puedeIa = hayIa && vig;
    // V3.89 (Eduardo, 24 dic 2026): tres mosaicos CHECA · DeepSeek · Haiku. Arriba de cada uno, el precio en grande a la izquierda
    // y quién leyó a la derecha, en la misma fila. El mosaico en verde es el veredicto: lo que se guarda al dar Verificado
    // (sus números se corrigen ahí mismo). Tocar otro mosaico lo elige como veredicto. En rojo, lo que no coincide con el verde.
    var LEC = {
      o: { nombre: "CHECA", P: PO, hay: ["tarifa", "km", "min"].some(function (k) { return num(PO[k]); }), vig: true, no: null },
      i: { nombre: "DeepSeek", P: PI, hay: hayIa, vig: vig, no: noTxt },
      h: { nombre: "Haiku", P: PH, hay: hayHk, vig: hkVig, no: hkNoTxt } };
    var gana = C ? corActual.fuente || "o" : null;
    var clsDe = function (quien, k) {
      var L = LEC[quien], v = L.P[k];
      if (C) return L.hay && !L.vig ? "mal" : difiere(v, k) ? "mal" : "";
      if (quien === "h" || !hayIa) return "";
      var c0 = num(PO[k]) && num(PI[k]) ? (Math.abs(Number(PO[k]) - Number(PI[k])) <= TOL3[k] ? "ok" : "ne") : "";
      return quien === "o" ? (!vig ? "ne" : c0) : c0;
    };
    var celdaB = function (quien, k, pos, uni, suf) {
      var L = LEC[quien], esG = C && quien === gana, v, cl, c;
      if (esG) { v = C[k]; cl = "cor" + ((corActual.manual || []).indexOf(k) >= 0 ? " editado" : ""); }
      else { v = L.hay && L.vig ? L.P[k] : null; cl = clsDe(quien, k); }
      if (!esG && L.hay && !L.vig && k === "tarifa") c = el("div", { clase: "t3-v t " + (C ? "mal" : "ne") }, [el("b", { texto: L.no })]);
      else c = celda(k, v, cl);
      c.className += " tb-" + pos + (k === "tarifa" ? " t3-tf" : "");
      if (uni && !/\bnd\b/.test(c.className) && !(L.hay && !L.vig && k === "tarifa" && !esG)) c.insertBefore(el("small", { clase: "tb-u", texto: uni }), c.firstChild);
      if (suf && !/\bnd\b/.test(c.className)) c.appendChild(el("small", { clase: "tb-us", texto: suf }));
      if (esG) celdasCor[k] = c;
      return c;
    };
    var cajaLect = function (quien) {
      var L = LEC[quien], esG = C && quien === gana, elegible = conCor && !esG && ((L.hay && L.vig) || (quien === "o" && sinElegir));
      var nombre = el("span", { clase: "tb-quien", texto: L.nombre });
      var cab = el("div", { clase: "tb-cab" }, [celdaB(quien, "tarifa", "of", "$"), nombre]);
      if (elegible) {
        cab.classList.add("elige"); cab.setAttribute("role", "button"); cab.setAttribute("tabindex", "0"); cab.setAttribute("aria-label", "Elegir " + L.nombre + " como veredicto");
        var elegir = function () { copiarCol(L.P, quien); toast("Elegiste " + L.nombre + ". Corrige lo que haga falta y da Verificado."); };
        cab.addEventListener("click", elegir);
        cab.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); elegir(); } });
      }
      return el("div", { clase: "tb-caja tb-v6" + (esG ? " tb-cor gana" : "") + (elegible ? " elegible" : ""), id: "caja-" + quien, "data-quien": quien }, [
        cab,
        celdaB(quien, "recMin", "m1", null, "min"), celdaB(quien, "recKm", "k1", null, "km"),
        celdaB(quien, "viaMin", "m2", null, "min"), celdaB(quien, "viaKm", "k2", null, "km"),
        celdaB(quien, "min", "m3", null, "min"), celdaB(quien, "km", "k3", null, "km")]);
    };
    var rejilla = el("div", { clase: "tb-cajas" }, [cajaLect("o"), cajaLect("i"), cajaLect("h")]);
    var tabla = el("div", { clase: "rv-t3" + (o.decide ? " con-razon" : ""), id: "comparar" }, [rejilla]);
    if (!o.decide) return el("div", { clase: "rv-pila" }, [tabla, o.bloqueo || null]);
    var raiz;
    if (C) {
      var repintarPila = function () { var nueva = pilaRevision(o); if (raiz.parentNode) raiz.replaceWith(nueva); };
      // V3.58: el número se edita dentro de su mismo cuadro, con «Listo» al lado.
      var edicion = null;
      var cerrarEdicion = function () { if (!edicion) return; var x = edicion; edicion = null; x.v.classList.remove("editando"); x.v.textContent = ""; x.hijos.forEach(function (h) { x.v.appendChild(h); }); };
      var editar = function (k, v) {
        if (edicion && edicion.v === v) return;
        cerrarEdicion();
        var Cv = corActual, actual = Cv.v[k];
        edicion = { v: v, hijos: Array.prototype.slice.call(v.childNodes) };
        var inp = el("input", { clase: "num-en-celda", id: "num-valor", inputmode: "decimal", autocomplete: "off", enterkeyhint: "done", "aria-label": NOMBRE[k] + " (" + (k === "tarifa" ? "$" : UNI[k]) + ")", value: actual === null ? "" : String(actual) });
        var listo = function () {
          var x = parseFloat(String(inp.value).replace(",", "."));
          if (!(x > 0)) { inp.classList.add("mal"); inp.focus(); toast("Escribe un número mayor que cero."); return; }
          var vv = Cv.v; vv[k] = k === "tarifa" ? +x.toFixed(2) : +x.toFixed(1);
          if (Cv.editados.indexOf(k) < 0) Cv.editados.push(k);
          Cv.manual = Cv.manual || []; if (Cv.manual.indexOf(k) < 0) Cv.manual.push(k);
          var suma = function (p, q) { return num(vv[p]) && num(vv[q]) ? +(Number(vv[p]) + Number(vv[q])).toFixed(1) : null; };
          var resta2 = function (t, r) { if (!num(vv[t]) || !num(vv[r])) return null; var y = +(Number(vv[t]) - Number(vv[r])).toFixed(1); return y >= 0 ? y : null; };
          if (k === "recKm" || k === "viaKm") { var s1 = suma("recKm", "viaKm"); if (s1 !== null) vv.km = s1; }
          if (k === "recMin" || k === "viaMin") { var s2 = suma("recMin", "viaMin"); if (s2 !== null) vv.min = s2; }
          if (k === "km") { var r1 = resta2("km", "recKm"); if (r1 !== null) vv.viaKm = r1; }
          if (k === "min") { var r2 = resta2("min", "recMin"); if (r2 !== null) vv.viaMin = r2; }
          edicion = null; repintarPila();
        };
        var btn = el("button", { type: "button", clase: "num-listo", id: "num-listo", texto: "Listo", onclick: function (ev) { ev.stopPropagation(); listo(); } });
        inp.addEventListener("click", function (ev) { ev.stopPropagation(); });
        inp.addEventListener("keydown", function (ev) { ev.stopPropagation(); if (ev.key === "Enter") { ev.preventDefault(); listo(); } else if (ev.key === "Escape") { ev.preventDefault(); cerrarEdicion(); } });
        v.textContent = ""; v.classList.add("editando"); v.appendChild(inp); v.appendChild(btn);
        inp.focus(); try { inp.select(); } catch (x) { /* sin selección */ }
      };
      CLAVES.forEach(function (k) {
        var v = celdasCor[k]; if (!v) return;
        v.classList.add("toca"); v.setAttribute("role", "button"); v.setAttribute("tabindex", "0"); v.setAttribute("aria-label", "Corregir " + NOMBRE[k]);
        v.addEventListener("click", function () { editar(k, v); });
        v.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); v.click(); } });
      });
      // V3.81: sin texto de ayuda bajo las cajas (Eduardo, 22 dic).
    }
    var completa = !!C && C.tarifa > 0 && C.km > 0 && C.min > 0;
    var igualOcr = !!C && ["tarifa", "km", "min"].every(function (k) { return num(PO[k]); }) && CLAVES.every(function (k) { return !difiere(PO[k], k); });
    var resto = el("section", { clase: "rv-razon resto", id: "rev-botones", "aria-label": "Decidir" }, [
      el("button", { type: "button", id: "rev-verificado", clase: "ia-btn ok rv-verificado", disabled: !conCor || !completa || pidiendo ? "" : null,
        title: sinElegir ? "Los lectores no coinciden: toca el mosaico que tiene razón (o CHECA para escribir a mano)" : completa ? "Guarda los números del Veredicto" : "Faltan números en Veredicto: tócalos para escribirlos",
        onclick: function () { var d = {}; CLAVES.forEach(function (k) { d[k] = C[k]; }); d.editados = corActual.editados.slice(); var ed = d.editados.length; corActual = null; o.alVerificado(d, igualOcr, ed > 0); } },
        [icoOkV(), pidiendo ? "Leyendo con IA…" : sinElegir ? "Toca quién tiene razón" : "Verificado"]),
      el("button", { type: "button", id: "rev-falso", clase: "rv-b rv-rojo", disabled: off ? "" : null, onclick: o.alNoOferta }, [el("span", { clase: "rv-ico", "aria-hidden": "true", texto: "!" }), "No es oferta"])]);
    raiz = el("div", { clase: "rv-pila" }, [tabla, resto]);
    return raiz;
  }
  var corActual = null;   // V3.54: corrección número por número en curso { clave, v, editados }
  function guardarDesglose(objetivo, id, revisionId, d) {
    if (!d) return;
    cli.rpc("admin_guardar_desglose", { p_objetivo: objetivo, p_objetivo_id: Number(id), p_revision_id: revisionId ? Number(revisionId) : null, p_desglose: d })
      .then(function (x) { if (!x || !x.data || x.data.error) toast("Se guardó la corrección, pero no el detalle de recogida y viaje."); }, function () { toast("Se guardó la corrección, pero no el detalle de recogida y viaje."); });
  }
  // Un toque: guarda el veredicto con los valores del Lector o de la IA. Se puede deshacer 7 segundos.
  async function veredictoRapido(e, lec, ia, quien, sug) {
    var src = quien === "lector" ? lec : ia, no = quien === "ia" && ia.oferta === false;
    var t = Number(src.tarifa), k = Number(src.km), m = Number(src.min);
    // V3.56: sin ventana de veredicto. Si faltan números, se corrigen tocándolos en la misma pantalla.
    if (!no && !(t > 0 && k > 0 && m > 0)) { toast("Faltan números de " + (quien === "lector" ? "el OCR" : "la IA") + ". Tócalos para corregirlos."); return; }
    return veredictoDirecto(e, sug, no ? null : { tarifa: t, km: k, min: m }, null, null);
  }
  // V3.56 (Eduardo, 21 dic 2026): los errores se deciden en la misma pantalla que los pop-ups. La seguridad se guarda como «alta».
  // valores null = no es oferta. desglose = la corrección número por número (recogida y viaje), si la hubo.
  async function veredictoDirecto(e, sug, valores, desglose, nota) {
    var no = !valores;
    var args = { objetivo: "error_lector", objetivo_id: String(e.id), clase: no ? "no_oferta" : "oferta", tarifa: no ? null : valores.tarifa, km: no ? null : valores.km, min: no ? null : valores.min,
      confianza: "alta", evidencia_sha256: e.enlace.captura_sha256, nota: nota || null };
    var enviar = async function () {
      var r = null;
      if (sug) { try { var r1 = await cli.rpc("admin_veredicto", Object.assign({ ia_sugerencia: sug }, args)); if (r1 && r1.data && r1.data.id) r = r1.data; } catch (x) { r = null; } }
      if (!r) r = await llamar("admin_veredicto", args);
      if (r && r.id && desglose) guardarDesglose("error_lector", e.id, r.id, desglose);
      return !!(r && r.id);
    };
    await commitirPendiente(); programarVeredicto(e.id, enviar); avanzarError(e.id);
  }
  // V3.86 (Eduardo, 24 dic 2026): arriba compacto en una línea: «Revisar», el número, la etiqueta y el aviso.
  // Tocar el aviso abre lo demás (fecha, versión y todos los avisos).
  function cabeceraCompacta(destino, meta) {
    if (!destino || !meta) return;
    var h1 = meta.querySelector("h1"), pn = meta.querySelector(".ficha-id .pn"), sub = meta.querySelector(".ficha-sub");
    var avisos = Array.prototype.slice.call(meta.querySelectorAll(".pre-ia"));
    var prin = avisos.filter(function (x) { return x.classList.contains("pre-no"); })[0] || avisos[0] || null;
    var linea = el("div", { clase: "cc-linea" }, [h1, pn]);
    var btn = el("button", { type: "button", clase: "cc-aviso" + (prin && prin.classList.contains("pre-no") ? " no" : ""), "aria-expanded": "false", "aria-label": "Ver detalles",
      onclick: function () { var ab = meta.classList.toggle("cc-abierto"); btn.setAttribute("aria-expanded", String(ab)); } },
      [el("span", { clase: "cc-ico", "aria-hidden": "true", texto: prin && prin.classList.contains("pre-no") ? "!" : "i" }), el("span", { clase: "cc-txt", texto: prin ? prin.textContent : sub ? sub.textContent : "Detalles" })]);
    linea.appendChild(btn);
    destino.appendChild(linea);
    meta.classList.add("cc-meta");
  }
  // Contenedor único para cualquier lectura. Los renderizadores conservan sus datos y acciones específicas.
  function encabezadoLectura(c, tipo, etiqueta, slot) {
    c.classList.add("lectura-universal");
    c.classList.add("lectura-universal--" + tipo);
    c.setAttribute("data-tipo-lectura", tipo);
    var cab = el("div", { clase: "ficha-top lectura-universal__top", "data-lectura-seccion": "encabezado" }, [
      el("button", { type: "button", clase: "ficha-volver", "aria-label": "Volver a Revisar", onclick: function () { ir("revisar"); } }, [el("span", { clase: "ficha-flecha", "aria-hidden": "true" }), "Revisar"]),
      slot || null
    ]);
    c.appendChild(cab);
    return cab;
  }
  async function expediente(c, id) {
    var enLado = c.id === "lado";
    await asegurarCola(id);
    var iCola = colaErrores.indexOf(Number(id));
    var antE = vecinoError(id, -1), sigE = vecinoError(id, 1);
    // V3.57 (Eduardo, 21 dic 2026): el error se ve igual que un pop-up: tabla arriba con el número marcado, mismo encabezado
    // y mismos botones. La única diferencia es la etiqueta «Error del OCR». Se pasa de uno a otro deslizando, como en los pop-ups.
    var cabLectura = encabezadoLectura(c, "error", "Error OCR");
    var tablero = el("div", { id: "rev-tablero", clase: "rv-tablero" }); c.appendChild(tablero);
    // V3.72 (Eduardo, 22 dic 2026): sin la tabla de conteos al revisar un caso; la captura queda hasta arriba. La tabla sigue en Hoy y en la lista de Revisar.
    var e = await llamar("admin_error", { id: id });
    if (!e) return;
    var lec = e.lector || {}, ia = e.ia || {}, hu = e.veredicto_humano || {};
    var refE = hu && hu.clase ? hu : null, iaNo = ia.oferta === false;
    var nulo = function (v) { return v === null || v === undefined; };
    var TOLp = { tarifa: 0.01, km: 0.15, min: 1 }, MOT = { tarifa: "tarifa", km: "km", min: "min" };
    var difP = iaNo ? "no_es_oferta" : ["tarifa", "km", "min"].filter(function (k) { return !nulo(ia[k]) && !nulo(lec[k]) && Math.abs(Number(ia[k]) - Number(lec[k])) > TOLp[k]; }).map(function (k) { return MOT[k]; })[0];
    var hayIaP = iaNo || ["tarifa", "km", "min"].some(function (k) { return !nulo(ia[k]); });
    var puntoE = el("i", { "aria-hidden": "true" }); puntoE.style.background = "var(--luz-r)";
    var metaE; c.appendChild(metaE = el("div", { clase: "ficha-meta" }, [el("div", { clase: "ficha-id" }, [el("h1", { id: "exp-titulo", texto: "#" + e.id }), el("span", { clase: "pn", id: "exp-etiqueta" }, [puntoE, "Error del OCR"])]),
      el("div", { clase: "ficha-sub", texto: "Error · " + appTxt(e.app) + " " + txt(e.version) + " · " + fechaHora(e.creado) }),
      hayIaP ? el("div", { clase: "pre-ia" + (difP ? " pre-no" : ""), id: "pre-ia", texto: frasePrimera(difP || "coincide") }) : null]));
    cabeceraCompacta(cabLectura, metaE);
    var sha = e.enlace && e.enlace.captura_sha256, esRev = !!(yo && yo.rol === "revisor");
    // Sin huella guardada pero con la imagen en el bucket: se calcula aquí, de la imagen que Eduardo está viendo.
    if (!sha && esRev && e.evidencia && e.evidencia.captura) {
      try {
        var rh = await cli.storage.from("capturas").download(e.id + ".webp");
        var hh = rh && rh.data ? await huella(rh.data) : null;
        if (hh) { sha = hh; e.enlace = e.enlace || {}; e.enlace.captura_sha256 = hh; }
      } catch (er) { /* sigue sin huella: queda el aviso */ }
    }
    var TOL = { tarifa: 0.01, km: 0.15, min: 1 };
    var tieneCaptura = !!(e.evidencia && e.evidencia.captura), decide = esRev && !!sha && tieneCaptura;
    // V3.43: misma pantalla que la revisión de capturas. La columna IA muestra la lectura sobre la imagen si ya se verificó; si no, la que guardó la IA.
    var sugErr = null, pidiendo = false;
    var hayIaG = iaNo || ["tarifa", "km", "min"].some(function (k) { return !nulo(ia[k]); });
    function pasar() { if (sigE) ir("errores", String(sigE)); else ir("revisar"); }
    function construirPila() {
      var SV = sugErr || (hayIaG ? ia : null), vig = sugErr ? sugErr.estado === "vigente" : !iaNo;
      var iaSrc = !SV ? {} : vig ? { tarifa: SV.tarifa, km: SV.km, min: SV.min } : { oferta: false };
      var coincideOcr = !!SV && vig && ["tarifa", "km", "min"].every(function (k) { return !nulo(SV[k]) && !nulo(lec[k]) && Math.abs(Number(SV[k]) - Number(lec[k])) <= TOL[k]; });
      var bloqueo = !esRev ? el("div", { clase: "solo-lectura", texto: textoSinPermiso("Tu rol es de solo lectura: puedes ver el caso, pero no decidir.") })
        : el("section", { clase: "rv-razon resto", id: "rev-botones" }, [
          el("div", { clase: "ficha-nota", id: "sin-huella" }, [el("b", { "aria-hidden": "true", texto: "!" }), el("span", { texto: !sha ? "No se puede decidir: captura no verificable." : "Sin captura: no se puede comprobar. Solo puedes descartarlo." })]),
          sha && !tieneCaptura ? el("button", { type: "button", id: "ver-descartar", clase: "rv-b rv-rojo", onclick: descartar }, ["Descartar: sin captura"]) : null,
          el("button", { type: "button", id: "pasar", clase: "rv-b rv-gris", onclick: pasar }, [sigE ? "Pasar al siguiente" : "Volver a la lista"])]);
      return pilaRevision({ ocr: lec, ia: SV, iaVig: vig, decide: decide, off: false, rec: !SV ? null : coincideOcr ? "ocr" : "ia",
        leer: tieneCaptura ? { listo: !!sugErr, pidiendo: pidiendo, off: !esRev, onclick: pedirCheck } : null,
        alOcr: function () { veredictoRapido(e, lec, ia, "lector", sugErr); },
        alIa: function () { veredictoRapido(e, lec, iaSrc, "ia", sugErr); },
        clave: "err-" + e.id, alGuardarCor: function (d, nota) { veredictoDirecto(e, sugErr, { tarifa: d.tarifa, km: d.km, min: d.min }, d, nota); },
        alVerificado: function (d) { veredictoDirecto(e, sugErr, { tarifa: d.tarifa, km: d.km, min: d.min }, d, null); },
        alNoOferta: function () { veredictoDirecto(e, sugErr, null, null, null); },
        bloqueo: bloqueo });
    }
    function repintar() { var n = construirPila(); pila.replaceWith(n); pila = n; }
    async function pedirCheck() {
      if (pidiendo) return; pidiendo = true; aviso(""); repintar();
      var r = null; try { r = await cli.functions.invoke("admin-leer-captura", { body: { nombre: e.id + ".webp" } }); } catch (x) { r = { error: x }; }
      pidiendo = false;
      if (r && r.data && r.data.ok) sugErr = Object.assign({ modelo: r.data.modelo, ms: r.data.ms, tokens: r.data.tokens }, r.data.lectura);
      else {
        var st = r && r.error && r.error.context && r.error.context.status;
        aviso(st === 403 ? "No autorizado para leer capturas." : st === 404 ? "La captura ya no existe." : st === 503 ? "La lectura con IA no está activa (falta la clave de DeepSeek)." : st === 502 ? "La IA no pudo leer esta captura (revisa el saldo de DeepSeek)." : "No se pudo verificar con la IA.");
      }
      if (pila.isConnected) repintar();
    }
    async function descartar() {
      var args = { objetivo: "error_lector", objetivo_id: String(e.id), clase: "ilegible", tarifa: null, km: null, min: null, confianza: "alta", evidencia_sha256: sha, nota: "Sin captura: descartado" };
      var enviar = async function () { var r = await llamar("admin_veredicto", args); return !!(r && r.id); };
      await commitirPendiente(); programarVeredicto(e.id, enviar); avanzarError(e.id);
    }
    var pila = construirPila();
    var filaE = fichaFila(marcoCaptura(e), [pila], "rev-actual"); c.appendChild(filaE);
    if (esRev && tieneCaptura && !enLado) pedirCheck();   // V3.57: verifica con la IA al abrir, igual que en los pop-ups
    deslizar(filaE.querySelector(".ficha-col"), antE ? function () { ir("errores", String(antE)); } : null, sigE ? function () { ir("errores", String(sigE)); } : null);
    // Más sobre esta revisión: el veredicto que ya se guardó y en qué punto de la lista vas.
    var cTxtE = refE && refE.clase !== "oferta" ? (refE.clase === "no_oferta" ? "no era oferta" : String(refE.clase).replace(/_/g, " ")) : null;
    var masE = [
      refE ? fichaAcc("Veredicto guardado", cTxtE || null, [el("div", { clase: "detalle", texto: cTxtE ? "Se marcó como «" + cTxtE + "»." : "Oferta: " + tkm({ tarifa: refE.tarifa, km: refE.km, min: refE.min }).join(" · ") })], false, "rev-veredicto") : null,
      iCola >= 0 ? fichaAcc("Cómo va la revisión", (dirCola === 1 ? iCola + 1 : colaErrores.length - iCola) + " de " + colaErrores.length, [el("div", { clase: "detalle", texto: "Error " + (dirCola === 1 ? iCola + 1 : colaErrores.length - iCola) + " de " + colaErrores.length + " en la lista." })], false, "rev-progreso") : null
    ].filter(Boolean);
    if (masE.length) fichaLado(filaE, [el("h2", { clase: "ficha-h", texto: "Más sobre esta revisión" }), el("div", { clase: "ficha-lista" }, masE)]);
  }

  // ---------- 03 Ofertas ----------
  var RES = { oferta: ["OFERTA", "ok"], no_oferta: ["NO OFERTA", "nd"], descartada: ["DESCARTADA", "nd"], duplicada: ["DUPLICADA", "nd"], varias: ["VARIAS", "aviso"],
              abstencion: ["SIN LECTURA", "aviso"], timeout: ["TARDÓ DEMASIADO", "mal"], error: ["ERROR", "mal"] };
  var RES_CHIPS = [["", "Todos"], ["abstencion", "Sin lectura"], ["error", "Error"], ["duplicada", "Duplicada"]];
  var RES_BARRA = [["Oferta", ["oferta"], "var(--luz-v)"], ["No oferta", ["no_oferta", "descartada"], "var(--gris)"], ["Duplicada", ["duplicada", "varias"], "var(--amarillo)"],
                   ["Sin lectura", ["abstencion"], "var(--luz-a)"], ["Error o tardó demasiado", ["error", "timeout"], "var(--luz-r)"]];
  function etiquetaResultado(r) { var x = RES[r] || [r ? String(r).toUpperCase() : "—", "nd"]; return el("span", { clase: "vb " + x[1], texto: x[0] }); }
  function claseEtapa(s) { s = String(s || "").toLowerCase(); return /err|fall|time|rech|no_/.test(s) ? "x" : /ok|exit|complet|correct|hecho|listo|proces/.test(s) ? "" : "s"; }
  function barraResultados(filas, total) {
    var n = filas.length; if (!n) return null;
    var cuenta = RES_BARRA.map(function (g) { return filas.filter(function (f) { return g[1].indexOf(f.resultado) >= 0; }).length; });
    return el("section", { clase: "barra-res", id: "resultados" }, [
      el("div", { clase: "h-fila" }, [el("h2", { texto: "Qué pasó con las lecturas" }), el("span", { clase: "detalle", texto: total && total > n ? "Solo las " + n + " más recientes (hay " + total + ")" : n + " en total" })]),
      el("div", { clase: "barra", role: "img", "aria-label": RES_BARRA.map(function (g, k) { return g[0] + " " + Math.round(cuenta[k] / n * 100) + "%"; }).join(", ") },
        RES_BARRA.map(function (g, k) { if (!cuenta[k]) return null; var s = el("i"); s.style.width = (cuenta[k] / n * 100) + "%"; s.style.background = g[2]; return s; })),
      el("div", { clase: "leyenda" }, RES_BARRA.map(function (g, k) { var p = el("i"); p.style.background = g[2]; return el("span", {}, [p, g[0] + " " + Math.round(cuenta[k] / n * 100) + "%"]); })),
      el("div", { clase: "detalle", texto: "Calculado con las " + n + " lecturas cargadas." + (total && total > n ? " El total del periodo no está disponible todavía." : "") })]);
  }
  function metricaTarjeta(x) {
    var PROP = ["duplicadas", "abstenciones", "captura_exacta", "con_referencia_humana", "precision_humana", "falsos_positivos_humana", "mezcla_tarjetas_humana", "acuerdo_ia_lector", "banco_heredado"];
    var v = x.valor === null || x.valor === undefined ? "—" : (PROP.indexOf(x.clave) >= 0 ? pct(x.valor) : String(x.valor));
    return el("div", { clase: "tarjeta", "data-clave": x.clave }, [
      el("div", { clase: "detalle", texto: x.nombre }), el("div", { clase: "valor", texto: v }),
      el("div", { clase: "detalle", texto: casos(x.k, x.n) || "sin casos" }),
      el("span", { clase: "etiqueta " + (x.estado === "suficiente" ? "ok" : x.estado === "no_medible" ? "mal" : "aviso"), texto: String(x.estado || "sin dato").replace("_", " ") }),
      x.motivo ? el("div", { clase: "detalle", texto: x.motivo }) : null,
      el("details", { clase: "def-ayuda" }, [el("summary", { texto: "Cómo se calcula" }), el("div", { clase: "detalle", texto: "Cálculo: " + txt(x.formula) + ". Casos que cuenta: " + txt(x.poblacion) + ". De dónde sale: " + txt(x.fuente) + "." })])]);
  }
  function detalleEvento(f) {
    var ref = f.referencia;
    return el("div", { clase: "evento-detalle" }, [
      el("div", { clase: "etapas-lista" }, (f.etapas || []).map(function (e) { return el("div", { clase: "fila" }, [el("span", { clase: "punto " + (claseEtapa(e.estado) === "x" ? "mal" : claseEtapa(e.estado) === "s" ? "nd" : "ok") }), el("span", { texto: e.etapa + " · " + e.estado })]); })),
      el("div", { clase: "kv" }, [["Lector", f.lector], ["Captura", f.captura_vinculo], ["Veredicto", f.estado_veredicto], ["Respuesta de una persona", ref ? [ref.clase, ref.tarifa, ref.km, ref.min].map(txt).join(" · ") : null], ["Conductor", f.conductor]].reduce(function (acc, p) {
        acc.push(el("span", { texto: p[0] }), el("b", { texto: txt(p[1]) })); return acc; }, [])),
      enlace("Ver errores", "errores")]);
  }
  function tarjetaEvento(f) {
    var cuerpo = null;
    var art = el("article", { clase: "evento", "data-res": f.resultado });
    var cab = el("button", { type: "button", clase: "evento-cab", "aria-expanded": "false", onclick: function () {
      if (window.matchMedia && matchMedia("(min-width:1000px) and (orientation:landscape)").matches) {
        var l = document.getElementById("lado"); if (!l) return; l.textContent = ""; l.hidden = false;
        document.querySelectorAll(".evento.sel").forEach(function (x) { x.classList.remove("sel"); }); art.classList.add("sel");
        l.appendChild(el("div", { clase: "exp-cab" }, [el("h1", { texto: "Evento · " + hora(f.ts_evento) }), etiquetaResultado(f.resultado)])); l.appendChild(detalleEvento(f)); l.scrollTop = 0; return;
      }
      if (cuerpo) { cuerpo.remove(); cuerpo = null; cab.setAttribute("aria-expanded", "false"); art.classList.remove("abierto"); }
      else { cuerpo = detalleEvento(f); art.appendChild(cuerpo); cab.setAttribute("aria-expanded", "true"); art.classList.add("abierto"); } } }, [
      el("span", { clase: "plat " + (String(f.app || "").toLowerCase() === "didi" ? "d" : String(f.app || "").toLowerCase() === "uber" ? "u" : "x"), "aria-hidden": "true", texto: String(f.app || "").toLowerCase() === "didi" ? "D" : String(f.app || "").toLowerCase() === "uber" ? "U" : "?" }),
      el("span", { clase: "caso-tx" }, [
        el("span", { clase: "caso-l1" }, [el("b", { clase: "ev-val", texto: [f.tarifa, f.km, f.min].every(function (x) { return x === null || x === undefined; }) ? "—" : tkm({ tarifa: f.tarifa, km: f.km, min: f.min }).join(" · ") }), el("span", { texto: hora(f.ts_evento) })]),
        el("span", { clase: "caso-meta" }, [el("span", { clase: "punto " + ((RES[f.resultado] || [0, "nd"])[1]), "aria-hidden": "true" }), legibleCap(((RES[f.resultado] || [f.resultado || "—"])[0]).toLowerCase()) + " · " + txt(f.app) + " " + txt(f.version_app) + (f.motivo ? " · " + f.motivo : "")])]),
      el("span", { clase: "chev", "aria-hidden": "true", texto: "›" })]);
    art.appendChild(cab); return art;
  }
  // ---------- V2 · Hoy › Pre-revisado: la IA compara capturas con el OCR en lotes (admin-prerevisar). ----------
  // Solo ordena la cola: «Discrepancias» se revisan y cuentan como revisión humana; «Revisado» solo se consulta. «Al azar» no cambia.
  var PRE = { corriendo: false, detener: false, hoy: null, tope: 800, pendientes: null, inicio: 0, hechas: 0, parar: null, error: null };
  var PRE_PARAR = { tope: "Llegó al tope de hoy.", sin_pendientes: "No quedan capturas por pre-revisar.", sin_saldo: "DeepSeek sin saldo (402): se detuvo.",
    clave_invalida: "La clave de DeepSeek no sirve: se detuvo.", detenido: "Detenido.", detenida: "Detenida.", sesion: "Tu sesión venció: vuelve a iniciar.",
    error: "Se detuvo por un error del servidor.", sin_respuesta: "El servidor dejó de responder: se detuvo." };
  function duracion(ms) { var m = Math.round(ms / 60000); return m < 1 ? "menos de 1 min" : m < 60 ? m + " min" : Math.floor(m / 60) + " h " + (m % 60) + " min"; }
  // V2.7: la corrida vive en el servidor (admin-prerevisar se llama a sí misma). Admin solo la arranca, la detiene y muestra el avance.
  var preReloj = null;
  async function preEstado() {
    async function rpc(fn, a) { try { var rr = await cli.rpc(fn, a); return rr && rr.data; } catch (e) { return null; } } // sin aviso rojo si falla
    var dos = await Promise.all([rpc("admin_prerevision_estado", { p_version: verG || null }), rpc("admin_prerevision_corrida_ultima"), rpc("admin_prerevision_auto")]), d = dos[0], c = dos[1], au = dos[2];
    if (au && !au.error) PRE.auto = au;
    if (d && !d.error) { PRE.hoy = Number(d.hoy_ia || 0); PRE.tope = Number(d.tope || 800); PRE.pendientes = Number(d.pendientes || 0); PRE.res = d.resultado || null; PRE.niv = d.por_nivel || null; }
    if (c && !c.error && c.id) {
      PRE.cor = c; PRE.corriendo = c.estado === "corriendo"; PRE.ver = c.version || null;
      if (!PRE.corriendo) { PRE.detener = false; PRE.parar = c.estado === "caida" ? "sin_respuesta" : (c.parar || null); }
    }
    pintarPre();
    clearTimeout(preReloj);
    if (PRE.corriendo && PRE.nodo && PRE.nodo.isConnected) preReloj = setTimeout(preEstado, 5000);
  }
  function bloquePre() {
    return PRE.nodo = el("section", { clase: "pre-hoy", id: "pre-hoy", "aria-label": "Pre-revisado" }, [
      el("div", { clase: "pre-cab" }, [el("h3", { id: "pre-titulo", texto: "Pre-revisado" }), el("button", { type: "button", id: "pre-boton", clase: "primario", onclick: alternarAuto })]),
      el("div", { clase: "pre-barra", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": "800" }, [el("i", { id: "pre-relleno" })]),
      el("div", { clase: "pre-num", id: "pre-num" }), el("div", { clase: "detalle", id: "pre-info" }), el("div", { clase: "pre-res", id: "pre-res" })]);
  }
  function pintarPre() {
    var N = PRE.nodo; if (!N) return; function q(id) { return N.querySelector("#" + id); }
    var b = q("pre-boton");
    var esRev = !!(yo && yo.rol === "revisor"), hoy = PRE.hoy, tope = PRE.tope;
    // V3.22: la pre-revisión corre sola en el servidor; el botón pausa o reactiva.
    var A = PRE.auto;
    b.textContent = !A ? "Automático…" : A.activo ? "Pausar" : "Activar";
    b.disabled = !A || !esRev;
    // V3.63 (Eduardo, 22 dic 2026): sin tope diario; el servidor manda un tope de 1 000 000 y aquí no se muestra.
    var sinTope = tope >= 100000;
    var pct = hoy === null ? 0 : Math.min(100, Math.round(hoy / tope * 100));
    q("pre-relleno").style.width = pct + "%";
    N.querySelector(".pre-barra").setAttribute("aria-valuenow", String(hoy || 0));
    q("pre-num").textContent = sinTope ? (hoy === null ? "—" : hoy + " leídas por la IA hoy, sin tope") : hoy === null ? "— / " + tope : hoy + " / " + tope + " leídas por la IA hoy";
    var falta = hoy === null ? null : sinTope ? (PRE.pendientes === null ? null : PRE.pendientes) : Math.max(0, tope - hoy), restan = falta === null ? null : PRE.pendientes === null ? falta : Math.min(falta, PRE.pendientes);
    var txt = [];
    var C = PRE.cor || {};
    if (A) txt.push(A.activo ? "Automático: activo" + (A.version ? " en v" + A.version : "") : "Automático: en pausa" + (A.pausa ? ". " + (PRE_PARAR[A.pausa] || A.pausa) : ""));
    // V3.21: con el tope alcanzado, una sola línea en lugar de botón, barra y contador.
    var lleno = !sinTope && !PRE.corriendo && hoy !== null && hoy >= tope;
    N.querySelector(".pre-barra").hidden = lleno || sinTope; q("pre-num").hidden = lleno;
    q("pre-titulo").textContent = "Pre-revisado" + (verG ? " · v" + verG : "");
    if (PRE.corriendo && C.leidas > 0 && restan !== null) txt.push("Falta ≈ " + duracion((Date.now() - Date.parse(C.creado)) / C.leidas * restan) + " para " + restan + " más");
    if (PRE.corriendo) txt.push("Sigue en el servidor aunque cierres Admin · " + (C.leidas || 0) + " leídas en esta corrida");
    else if (PRE.corriendo) txt.push("Calculando el tiempo…");
    if (lleno) txt.push("Tope de hoy alcanzado (" + tope + ")");
    if (PRE.pendientes !== null) txt.push(PRE.pendientes + (lleno ? " pendientes" : " capturas sin pre-revisar"));
    if (PRE.corriendo && PRE.ver) txt.push("Leyendo solo la v" + PRE.ver + (verG && verG !== PRE.ver ? " (no la que estás viendo)" : ""));
    if (!PRE.corriendo && PRE.parar && !(lleno && PRE.parar === "tope")) txt.push(PRE_PARAR[PRE.parar] || PRE.parar);
    if (PRE.error) txt.push("Error: " + PRE.error);
    if (!esRev) txt.push("Solo un revisor puede pausarla.");
    q("pre-info").textContent = txt.join(" · ");
    // V2.4: resultado de lo que leyó la IA hoy (siempre con su denominador) y acceso a las discrepancias.
    var R = PRE.res || {}, caja = q("pre-res"); caja.textContent = "";
    var apps = [["didi", "DiDi"], ["uber", "Uber"]].filter(function (a) { return R[a[0]] && R[a[0]].leidas; });
    if (!apps.length) return;
    var tot = { leidas: 0, coinciden: 0, no_coinciden: 0, fallas: 0 };
    apps.forEach(function (a) { Object.keys(tot).forEach(function (k) { tot[k] += Number(R[a[0]][k] || 0); }); });
    // V3.21: solo % de coincidencia por app y las discrepancias; en negro, la coincidencia más baja.
    var N = PRE.niv || {}, fmt = function (n) { return Number(n || 0).toLocaleString("en-US"); };
    var NIV = [["verde", "Aceptar"], ["amarillo", "Considerar"], ["rojo", "Rechazar"]];
    function pct100(x) { return x.n ? Math.round(100 * x.si / x.n) + "%" : "—"; }
    function th(t, cls) { return el("th", { clase: cls || "", texto: t }); }
    var S = { didi: { n: 0, si: 0 }, uber: { n: 0, si: 0 } }, datos = [], min = Infinity;
    NIV.forEach(function (k) {
      var A = N[k[0]] || {}, d = A.didi || { n: 0, si: 0 }, u = A.uber || { n: 0, si: 0 };
      if (!(d.n + u.n)) return;
      [["didi", d], ["uber", u]].forEach(function (p) { S[p[0]].n += p[1].n; S[p[0]].si += p[1].si; if (p[1].n) min = Math.min(min, p[1].si / p[1].n); });
      datos.push([k, d, u]);
    });
    if (datos.length) {
      var celda = function (x) { return el("td", {}, [el("span", { clase: x.n && x.si / x.n === min ? "pre-pc min" : "pre-pc", texto: pct100(x) })]); };
      var filas = datos.map(function (f) {
        var k = f[0], d = f[1], u = f[2];
        return el("tr", {}, [el("td", { clase: "tipo" }, [el("span", { clase: "pre-pill " + k[0], texto: k[1] })]), celda(d), celda(u), el("td", { texto: fmt(d.n - d.si + u.n - u.si) })]);
      });
      filas.push(el("tr", { clase: "total" }, [el("td", { clase: "tipo", texto: "Total" }), el("td", { texto: pct100(S.didi) }), el("td", { texto: pct100(S.uber) }),
        el("td", { texto: fmt(S.didi.n - S.didi.si + S.uber.n - S.uber.si) })]));
      caja.appendChild(el("div", { clase: "pre-tabla-w" }, [el("table", { clase: "pre-tabla" }, [el("thead", {}, [el("tr", {}, [th("Coincidencia", "tipo"), th("DiDi"), th("Uber"), th("✕", "no")])]), el("tbody", {}, filas)])]));
    }
    caja.appendChild(el("div", { clase: "detalle", texto: "Coincidir no es acertar." }));
    caja.appendChild(el("a", { href: "#revisar", id: "pre-ir-disc", clase: "primario pre-ir", texto: "Revisar las " + (tot.no_coinciden + tot.fallas) + " discrepancias", onclick: function (ev) { ev.preventDefault(); revNivel = "pre_f"; FT = { tipo: { pre_no: true, pre_mu: true }, color: {}, app: {} }; ir("revisar", "capturas"); } }));
  }
  async function alternarAuto() {
    if (!PRE.auto) return;
    var activar = !PRE.auto.activo; PRE.error = null;
    var r = null; try { r = await cli.rpc("admin_prerevision_auto", { p_activo: activar, p_version: activar ? (verG || null) : null }); } catch (e) { r = null; }
    if (!r || r.error || !r.data || r.data.error) PRE.error = "No se pudo cambiar el automático.";
    else { PRE.auto = r.data; if (!activar && PRE.corriendo) await detenerPre(); }
    await preEstado();
  }
  async function detenerPre() {
    PRE.detener = true; pintarPre();
    try { await cli.rpc("admin_prerevision_corrida_detener"); } catch (e) { /* se ve en el estado */ }
    await preEstado();
  }

  // ---------- Revisar ofertas: capturas de ofertas aceptar / considerar / rechazar (desde la 10.82) ----------
  var REV_COLORES = [["rojo", "Rechazar", "var(--luz-r)"], ["amarillo", "Considerar", "var(--luz-a)"], ["verde", "Aceptar", "var(--luz-v)"]];
  // Plan de 90 días: «Al azar» es la muestra fija del 10 % (SQL 016) y la única que sirve para medir la precisión.
  var REV_BOTONES = REV_COLORES.slice().reverse().concat([["azar", "Al azar", "var(--texto)"]]);
  var REV_META = 30;
  function esPre() { return revNivel === "pre_no" || revNivel === "pre_si" || revNivel === "pre_mu" || revNivel === "pre_f"; }
  // V3.11: filtros combinables de Revisar. Cada eje admite varios valores; vacío = sin restricción (tipo vacío = solo «Revisar»).
  var FT = { tipo: { pre_no: true, pre_mu: true }, color: {}, app: {} };
  function filtrosPre() { var M = { pre_no: "no", pre_si: "si", pre_mu: "mu" }; return { tipos: Object.keys(FT.tipo).map(function (k) { return M[k]; }), niveles: Object.keys(FT.color), apps: Object.keys(FT.app) }; }
  var REV_PRE = [["pre_no", "Discrepancias", "no", "cuentan como revisión"], ["pre_si", "Aceptadas solas", "si", "cuentan como revisión"], ["pre_mu", "Muestra", "mu", "cuentan como revisión"]];
  // V3.60: lo que leyó la segunda IA (Claude Haiku) sobre la captura, en una línea.
  // V3.61: también en las que no coincidieron, como desempate: dice con quién está de acuerdo.
  // V3.84 (actualización 11.1, plan aprobado por Eduardo): lo que calculó el pop-up en el teléfono (llega en local.calculo desde la app 11.1).
  var MOTIVO_ROJO = { zona: "zona bloqueada", recogida: "recogida lejana", duracion: "viaje largo", tarifa_minima: "paga poco",
    calificacion: "pasajero con baja calificación", km_bajo: "$/km abajo de Malo", hora_baja: "$/h abajo de Malo" };
  function lineaCalculo(it) {
    var c = it && it.local && it.local.calculo;
    if (!c || typeof c !== "object") return null;
    var p = [];
    if (c.neta != null) p.push("te queda $" + Number(c.neta).toFixed(2));
    if (c.porHora != null) p.push("$" + Number(c.porHora).toFixed(2) + "/h");
    if (c.porKm != null) p.push("$" + Number(c.porKm).toFixed(2) + "/km");
    var txt = "Pop-up en el teléfono: " + p.join(" · ");
    if (c.color === "rojo") txt += " · rojo" + (c.motivo && MOTIVO_ROJO[c.motivo] ? " por " + MOTIVO_ROJO[c.motivo] : "");
    var metas = [];
    if (c.filtroKm !== false && c.metaKm != null) metas.push("$/km Meta " + c.metaKm + ", Malo " + (c.malKm != null ? c.malKm : "—"));
    if (c.filtroHora !== false && c.metaHora != null) metas.push("$/h Meta " + c.metaHora + ", Malo " + (c.malHora != null ? c.malHora : "—"));
    if (metas.length) txt += ". Metas del conductor: " + metas.join("; ");
    if (c.versionCode != null) txt += " (código " + c.versionCode + ")";
    return el("div", { clase: "pre-ia", id: "rev-calculo", texto: txt + "." });
  }

  function lineaIa2(it) {
    var q = it && it.ia2;
    if (!q) return it && it.prerev ? el("div", { clase: "pre-ia", id: "pre-ia2", texto: "Haiku todavía no la lee." }) : null;
    var L = q.ia || {}, partes = [];
    if (L.tarifa != null) partes.push("$" + L.tarifa); if (L.km != null) partes.push(L.km + " km"); if (L.min != null) partes.push(L.min + " min");
    var nums = partes.length ? ": " + partes.join(", ") : "";
    var mq = String(q.motivo || "");
    if (/^error/.test(mq)) return el("div", { clase: "pre-ia pre-no", id: "pre-ia2", texto: "Haiku no pudo leer la imagen." });
    var ia1ok = it.prerev && it.prerev.motivo === "coincide";
    if (q.coincide) return el("div", { clase: "pre-ia" + (ia1ok ? "" : " pre-no"), id: "pre-ia2", texto: ia1ok ? "Haiku leyó lo mismo" + nums + "." : "Haiku le da la razón al OCR" + nums + "." });
    if (mq === "no_es_oferta") return el("div", { clase: "pre-ia pre-no", id: "pre-ia2", texto: "Haiku dice que no es una oferta." });
    if (/^confianza/.test(mq)) return el("div", { clase: "pre-ia pre-no", id: "pre-ia2", texto: "Haiku leyó lo mismo, pero no vio clara la imagen" + nums + "." });
    // Desempate: ¿coincide con la primera IA?
    var I = it.ia || {}, cerca = function (a, b, t) { return a != null && b != null && Math.abs(Number(a) - Number(b)) <= t + 1e-9; };
    var conIa1 = L.tarifa != null && cerca(L.tarifa, I.tarifa, 0.01) && cerca(L.km, I.km, 0.05) && cerca(L.min, I.min, 0.5);
    return el("div", { clase: "pre-ia pre-no", id: "pre-ia2", texto: ia1ok ? "Haiku leyó " + (DATO_OTRO[mq] || "otra cosa") + nums + "."
      : conIa1 ? "Haiku le da la razón a DeepSeek" + nums + "." : "Haiku no coincide con el OCR ni con DeepSeek" + nums + "." });
  }
  var PRE_MOTIVO = { tarifa: "tarifa distinta", km: "km distintos", min: "minutos distintos", no_es_oferta: "la IA no vio oferta" };
  // V3.73 (Eduardo, 22 dic 2026): leyendas en frases sencillas y con el nombre de cada IA (la primera es DeepSeek; la de desempate, Haiku).
  var DATO_OTRO = { tarifa: "otra tarifa", km: "otra distancia", min: "otros minutos" };
  function frasePrimera(m, sinConf) {
    m = String(m || "");
    if (m === "coincide") return sinConf ? "Los números coinciden, pero DeepSeek no estaba segura." : "DeepSeek leyó lo mismo que el OCR.";
    if (/^confianza/.test(m)) return "Los números coinciden, pero DeepSeek no vio clara la imagen.";
    if (m === "no_es_oferta") return "DeepSeek dice que no es una oferta.";
    if (/^error/.test(m)) return "DeepSeek no pudo leer la imagen.";
    if (DATO_OTRO[m]) return "DeepSeek leyó " + DATO_OTRO[m] + " que el OCR.";
    return "DeepSeek no leyó lo mismo que el OCR.";
  }
  var REV_MOTIVOS = [["no_oferta", "No era una oferta", "mapa, aviso, otra pantalla"], ["vencida", "Oferta vencida o aceptada", "ya no estaba disponible"],
                     ["otra_tarjeta", "Era otra tarjeta", "mostró los datos de otra oferta"], ["ilegible", "No se ve bien", "la captura no permite decidir"]];
  var revNivel = "pre_f", revApp = "", capturaObjetivo = null, capturaObjItem = null, empezarAbrir = null, autoEmpezar = false;
  // V3.53: botón «Revisar» de la tabla. Primero los errores del número marcado y luego sus pop-ups (filtro de capturas).
  var colaSig = (function () { try { return JSON.parse(sessionStorage.getItem("checa-cola-sig") || "null"); } catch (x) { return null; } })();
  function guardarSig(v) { colaSig = v; try { if (v) sessionStorage.setItem("checa-cola-sig", JSON.stringify(v)); else sessionStorage.removeItem("checa-cola-sig"); } catch (x) { /* sin almacenamiento */ } }
  // V3.55: el número que tocaste en la tabla sigue marcado al revisar capturas (antes se marcaba el total del grupo).
  var marcaTabla = (function () { try { return JSON.parse(sessionStorage.getItem("checa-marca") || "null"); } catch (x) { return null; } })();
  function guardarMarca(m) { marcaTabla = m; try { if (m) sessionStorage.setItem("checa-marca", JSON.stringify(m)); else sessionStorage.removeItem("checa-marca"); } catch (x) { /* sin almacenamiento */ } }
  function tiposDeKpiT(kpi, tipo) { return tipo === "azar" ? ["pre_mu"] : tipo === "pop" ? tiposDeKpi(kpi).filter(function (t) { return t !== "pre_mu"; }) : tiposDeKpi(kpi); }
  function tiposDeKpi(kpi) { return kpi === "pend" ? ["pre_no", "pre_mu"] : kpi === "pre_si" ? ["pre_si"] : ["pre_no", "pre_mu", "pre_si"]; }
  function abrirCapturasFT(ft, app) { FT = ft; revNivel = "pre_f"; revApp = app || ""; capturaObjetivo = null; capturaObjItem = null; ir("revisar", "capturas"); }
  // Lo que mostró el pop-up sale del nombre: ok-<color>-<tarifa>-<km>-<min>-<ms>-n<id>.webp
  function popDeNombre(n) { var m = /^ok-[a-z]+-([\d.]+)-([\d.]+)-([\d.]+)-/.exec(n || ""); return m ? { tarifa: Number(m[1]), km: Number(m[2]), min: Number(m[3]) } : { tarifa: null, km: null, min: null }; }
  async function huella(blob) { try { var b = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer()); return Array.prototype.map.call(new Uint8Array(b), function (x) { return ("0" + x.toString(16)).slice(-2); }).join(""); } catch (e) { return null; } }

  // Acordeón de la ficha (compartido por errores y capturas).
  function fichaAcc(titulo, meta, cuerpo, abierto, idA) {
    var d = el("details", { clase: "ficha-acc", id: idA || null }, [el("summary", {}, [el("span", { texto: titulo }), meta ? el("span", { clase: "ficha-m", texto: meta }) : null, el("span", { clase: "ficha-ch", "aria-hidden": "true" })]), el("div", { clase: "ficha-ab" }, cuerpo)]);
    if (abierto) d.open = true; return d;
  }
  async function capturas(c) {
    var slot = el("span", { clase: "ficha-slot" });
    encabezadoLectura(c, "captura", "Revisión de captura", slot);
    var esRevisor = !!(yo && yo.rol === "revisor");
    var cuerpo = el("div", { id: "rev-cuerpo" }); c.appendChild(cuerpo);
    var estado = { items: [], hist: [], pend: {}, rev: {}, actual: null, url: null, blob: null, ultima: null, ocupado: false, sug: null, pidiendo: false, prec: null, prog: null };
    function soltar() { if (estado.url) { URL.revokeObjectURL(estado.url); estado.url = null; } estado.blob = null; estado.sug = null; estado.pidiendo = false; }

    async function cargarCola() {
      // V1.10: Prerevisado › Discrepancias / Revisado (todas las versiones; solo ordena lo que la IA ya comparó).
      if (revNivel === "pre_f") { var q = filtrosPre(), dc = await llamar("admin_prerevision_cola", { p_tipos: q.tipos, p_niveles: q.niveles, p_apps: q.apps, p_version: verG || null, p_limite: 50 });
        if (!dc || dc.error) return false; estado.cola = dc.conteo || {}; estado.items = dc.items || [];
        if (capturaObjItem) { var oc = capturaObjItem; capturaObjItem = null; capturaObjetivo = null; estado.items = [oc].concat(estado.items.filter(function (x) { return x.id !== oc.id; })); }
        return true; }
      if (revNivel === "pre_mu") { var dm = await llamar("admin_prerevision_muestra", { p_app: revApp || null, p_version: verG || null });
        if (!dm || dm.error) return false; estado.mrev = dm.conteo || {}; estado.items = dm.items || []; return true; }
      if (esPre()) { var dp = await llamar("admin_prerevision_lista", { p_tipo: revNivel === "pre_no" ? "discrepancias" : "revisado", p_app: revApp || null, p_limite: 50, p_version: verG || null });
        if (!dp || dp.error) return false; estado.pre = dp.conteo || {}; estado.items = dp.items || []; return true; }
      var d = await llamarVer("admin_capturas_pendientes", { p_nivel: revNivel, p_limite: capturaObjetivo ? 50 : 10, p_version: verG || null, p_app: revApp || null, p_primero_ia: true });
      if (!d) return false;
      estado.pend = d.pendientes || {}; estado.rev = d.revisadas || {}; estado.items = d.items || [];
      if (capturaObjItem) { var oi = capturaObjItem; capturaObjItem = null; estado.items = estado.items.filter(function (x) { return x.id !== oi.id; }); estado.items.unshift(oi); }
      if (capturaObjetivo) { var k = estado.items.map(function (x) { return x.id; }).indexOf(capturaObjetivo); if (k > 0) estado.items.unshift(estado.items.splice(k, 1)[0]); capturaObjetivo = null; }
      return true;
    }
    async function cargarPrecision() {
      var dos = await Promise.all([
        llamar("admin_prerevision_lista", { p_tipo: "discrepancias", p_limite: 1, p_version: verG || null }),
        llamar("admin_prerevision_muestra", { p_app: null, p_version: verG || null }),
        llamar("admin_prerevision_tabla", { p_version: verG || null }),
        llamar("admin_revisar_tabla", { p_version: verG || null, p_app: "uber" }),
        llamar("admin_revisar_tabla", { p_version: verG || null, p_app: "didi" })
      ]);
      var pc = dos[0], pm = dos[1];
      estado.tabla = dos[2] && !dos[2].error ? dos[2] : null;
      estado.tablaHechas = {
        uber: dos[3] && !dos[3].error ? dos[3] : null,
        didi: dos[4] && !dos[4].error ? dos[4] : null
      };
      estado.pre = pc && pc.conteo ? pc.conteo : {};
      estado.mrev = pm && pm.conteo ? pm.conteo : null;
      var dpd = await llamarVer("admin_capturas_pendientes", { p_nivel: "rojo", p_limite: 1, p_version: verG || null, p_app: null });
      if (dpd && dpd.pendientes) estado.pend = dpd.pendientes;
      var d = await llamar("admin_ia_precision"); estado.prec = d && !d.error ? d : null;
      var m = await llamar("admin_muestra_precision", { p_version: verG || null }); estado.muestra = Array.isArray(m) ? m : null;
      await asegurarVersiones(); var vp = verG || VERSIONES[0]; var pg = vp ? await llamar("admin_progreso_revision", { p_version: vp }) : null; estado.prog = pg && !pg.error && Array.isArray(pg.apps) ? pg : null;
    }
    // Precisión de la muestra al azar, siempre con su denominador (p. ej. «DiDi 10.86: 39 de 45 bien»).
    function muestraTxt() {
      if (!estado.muestra || !estado.muestra.length) return null;
      return "Precisión al azar · " + estado.muestra.filter(function (x) { return x.revisadas > 0; }).slice(0, 4).map(function (x) {
        var ev = x.evaluables !== undefined ? x.evaluables : x.revisadas;
        return x.app + " " + x.version + ": " + x.correctas + " de " + ev + " bien" + (x.falso_positivo ? ", " + x.falso_positivo + " no eran oferta" : "") + (x.ilegibles ? ", " + x.ilegibles + " ilegibles aparte" : ""); }).join(" · ");
    }
    // Progreso hacia el mínimo para empezar a arreglar (Eduardo, 5 dic 2026): 500 evaluables de la versión (ilegibles aparte) y 150 por app.
    function progresoTxt() {
      var g = estado.prog; if (!g) return null;
      var tot = g.apps.reduce(function (t, a) { return t + a.evaluables; }, 0), ileg = g.apps.reduce(function (t, a) { return t + a.ilegibles; }, 0);
      var porApp = ["DiDi", "Uber"].map(function (n) { var a = g.apps.filter(function (x) { return x.app === n; })[0]; return n + " " + (a ? a.evaluables : 0) + " de " + g.minimo_app; });
      var listo = tot >= g.minimo && g.apps.length > 0 && ["DiDi", "Uber"].every(function (n) { var a = g.apps.filter(function (x) { return x.app === n; })[0]; return a && a.evaluables >= g.minimo_app; });
      return (listo ? "Listo para arreglar · " : "Para arreglar · ") + g.version + ": " + tot + " de " + g.minimo + " revisadas · " + porApp.join(" · ") + (ileg ? " · " + ileg + " ilegibles aparte" : "");
    }
    async function pedirIA() {
      var it = estado.actual; if (!it || estado.pidiendo) return;
      estado.pidiendo = true; aviso(""); pintarRev();
      var r = null;
      try { r = await cli.functions.invoke("admin-leer-captura", { body: { nombre: it.nombre } }); } catch (e) { r = { error: e }; }
      estado.pidiendo = false;
      if (estado.actual !== it) return;
      if (r && r.data && r.data.ok) estado.sug = Object.assign({ modelo: r.data.modelo, ms: r.data.ms, tokens: r.data.tokens }, r.data.lectura);
      else {
        var st = r && r.error && r.error.context && r.error.context.status;
        aviso(st === 403 ? "No autorizado para leer capturas." : st === 404 ? "La captura ya no existe." : st === 503 ? "La lectura con IA no está activa (falta la clave de DeepSeek)." : st === 502 ? "La IA no pudo leer esta captura (revisa el saldo de DeepSeek)." : "No se pudo pedir la sugerencia a la IA.");
      }
      pintarRev();
    }
    async function cargarImagen() {
      if (!estado.actual || !estado.actual.nombre) return;
      var r = await cli.storage.from("capturas").download(estado.actual.nombre).catch(function () { return { error: true }; });
      if (r && r.data) { estado.blob = r.data; estado.url = URL.createObjectURL(r.data); }
    }
    async function siguiente() {
      soltar(); estado.actual = estado.items.shift() || null;
      if (!estado.actual) { await cargarCola(); estado.actual = estado.items.shift() || null; }
      await cargarImagen();
      pintarRev(); autoIA();
    }
    // Verifica con la IA sola al abrir cada captura (cada lectura queda registrada en verificaciones_ia para el costo).
    function autoIA() { if (esRevisor && estado.actual && estado.blob && !estado.sug && !estado.pidiendo) pedirIA(); }
    // Saltar sin calificar: › pasa al siguiente de la cola, ‹ vuelve al anterior que viste.
    async function saltar(d) {
      if (estado.ocupado || !estado.actual) return;
      if (d > 0) { if (!estado.items.length) return; soltar(); estado.hist.push(estado.actual); estado.actual = estado.items.shift(); }
      else { if (!estado.hist.length) return; soltar(); estado.items.unshift(estado.actual); estado.actual = estado.hist.pop(); }
      await cargarImagen(); pintarRev(); autoIA();
    }
    async function guardar(args, borrarUltima) {
      if (estado.ocupado || !estado.actual) return; estado.ocupado = true; pintarRev();
      var it = estado.actual, sha = estado.blob ? await huella(estado.blob) : null;
      var p = { p_captura_ok_id: it.id, p_resultado: args.resultado, p_motivo: args.motivo || null, p_tarifa: args.tarifa || null, p_km: args.km || null, p_min: args.min || null, p_nota: args.nota || null, p_evidencia_sha256: sha };
      if (estado.sug) p.p_ia_sugerencia = estado.sug;
      var r = await llamar("admin_revisar_captura", p);
      estado.ocupado = false;
      if (r && r.id && args.desglose) guardarDesglose("captura", it.id, r.id, args.desglose);
      if (r && r.id) { var conSug = !!estado.sug; estado.ultima = it; sumarHoy(1); estado.pend[it.nivel] = Math.max(0, (estado.pend[it.nivel] || 0) - 1); estado.rev[it.nivel] = (estado.rev[it.nivel] || 0) + 1; if (revNivel === "azar") { estado.pend.azar = Math.max(0, (estado.pend.azar || 0) - 1); estado.rev.azar = (estado.rev.azar || 0) + 1; } if (revNivel === "pre_no" && estado.pre) estado.pre.discrepancias = Math.max(0, (estado.pre.discrepancias || 0) - 1); if (revNivel === "pre_mu" && estado.mrev) { estado.mrev.hechas = (estado.mrev.hechas || 0) + 1; if (p.p_resultado === "correcta") estado.mrev.correctas = (estado.mrev.correctas || 0) + 1; else if (p.p_resultado === "falso_positivo" || p.p_resultado === "valores_mal") estado.mrev.errores = (estado.mrev.errores || 0) + 1; } if (conSug) await cargarPrecision(); await siguiente(); }
      else pintarRev();
    }
    async function deshacer() {
      if (estado.ocupado || !estado.ultima) return; estado.ocupado = true; pintarRev();
      var it = estado.ultima, r = await llamar("admin_revisar_captura", { p_captura_ok_id: it.id, p_resultado: "anulada" });
      estado.ocupado = false;
      if (r && r.id) { estado.ultima = null; sumarHoy(-1); if (estado.actual) estado.items.unshift(estado.actual); estado.actual = it; estado.pend[it.nivel] = (estado.pend[it.nivel] || 0) + 1; estado.rev[it.nivel] = Math.max(0, (estado.rev[it.nivel] || 0) - 1); if (revNivel === "azar") { estado.pend.azar = (estado.pend.azar || 0) + 1; estado.rev.azar = Math.max(0, (estado.rev.azar || 0) - 1); } if (revNivel === "pre_no" && estado.pre) estado.pre.discrepancias = (estado.pre.discrepancias || 0) + 1; if (revNivel === "pre_mu") await cargarPrecision();
        soltar(); var rr = await cli.storage.from("capturas").download(it.nombre).catch(function () { return { error: true }; }); if (rr && rr.data) { estado.blob = rr.data; estado.url = URL.createObjectURL(rr.data); } }
      pintarRev();
    }
    function muestraFin() { var m = estado.mrev || {}; return m.total ? "Terminaste la muestra: " + (m.errores || 0) + " de " + (m.hechas || 0) + " tenían error aunque la IA y el OCR coincidían (" + (m.correctas || 0) + " estaban bien)." : "Todavía no hay muestra de Revisado."; }
    function hoja(titulo, hijos, onGuardar, textoGuardar) {
      var viejo = document.getElementById("hoja-rev"); if (viejo) viejo.remove();
      function cerrar() { h.remove(); }
      var h = el("div", { id: "hoja-rev", role: "dialog", "aria-modal": "true", "aria-label": titulo, onkeydown: function (ev) { if (ev.key === "Escape") cerrar(); } }, [el("div", { clase: "velo", onclick: cerrar }),
        el("div", { clase: "panel-hoja" }, [el("div", { clase: "asa", "aria-hidden": "true" }), el("h2", { texto: titulo })].concat(hijos).concat(onGuardar ? [el("button", { id: "rev-guardar", type: "button", clase: "primario", texto: textoGuardar || "Guardar y siguiente", onclick: function () { if (onGuardar()) cerrar(); } })] : []))]);
      document.body.appendChild(h); var f = h.querySelector("input, button.opcion-rev"); if (f) f.focus();
    }
    function hojaValores(it, base) {
      var pop = base || popDeNombre(it.nombre);
      function campo(id, t, u, v) { return el("label", { clase: "campo-v" }, [el("span", { texto: t + " (" + u + ")" }), el("input", { id: id, inputmode: "decimal", autocomplete: "off", value: v === null ? "" : String(v) })]); }
      var nota = el("input", { id: "rev-nota", maxlength: "280", autocomplete: "off" });
      hoja("Valores correctos", [el("div", { clase: "detalle", texto: (base ? "Valores sugeridos por la IA: $" : "Lo que mostró el pop-up: $") + txt(pop.tarifa) + " · " + txt(pop.km) + " km · " + txt(pop.min) + " min" }),
        el("div", { clase: "campos-v" }, [campo("rev-t", "Tarifa", "$", pop.tarifa), campo("rev-k", "Distancia", "km", pop.km), campo("rev-m", "Tiempo", "min", pop.min)]),
        el("label", { clase: "campo-v" }, [el("span", { texto: "Nota (opcional)" }), nota]), el("div", { clase: "aviso-cmp", id: "rev-error", hidden: "" })], function () {
        function n(id) { return parseFloat(document.getElementById(id).value.replace(",", ".")); }
        var t = n("rev-t"), k = n("rev-k"), m = n("rev-m");
        if (!(t > 0 && k > 0 && m > 0)) { var e = document.getElementById("rev-error"); e.textContent = "Escribe tarifa, distancia y tiempo correctos (mayores que cero)."; e.hidden = false; return false; }
        guardar({ resultado: "valores_mal", tarifa: t, km: k, min: m, nota: nota.value }); return true; });
    }
    function hojaFalso(sugerido) {
      hoja("Salió pop-up y no era oferta: ¿qué pasó?", REV_MOTIVOS.map(function (m) {
        return el("button", { type: "button", clase: "opcion-rev" + (sugerido === m[0] ? " sugerida" : ""), onclick: function () { document.getElementById("hoja-rev").remove(); guardar({ resultado: "falso_positivo", motivo: m[0] }); } }, [el("b", { texto: m[1] }), el("small", { texto: m[2] })]); }), null);
    }
    function pintarRev() {
      cuerpo.textContent = ""; slot.textContent = "";
      var tot = REV_COLORES.reduce(function (t, k) { return t + (estado.pend[k[0]] || 0) + (estado.rev[k[0]] || 0); }, 0), hechas = REV_COLORES.reduce(function (t, k) { return t + (estado.rev[k[0]] || 0); }, 0);
      // V2.8 (boceto de Eduardo, 15 dic): tablero «Pre revisado», «Resultados de capturas» plegable y fila de app.
      ["rev-tablero"].forEach(function (id) { var v = document.getElementById(id); if (v) v.remove(); });
      // V3.72 (Eduardo, 22 dic 2026): sin la tabla de conteos al revisar una captura; la tabla sigue en Hoy y en la lista de Revisar.
      var it = estado.actual;
      if (!it && esPre()) { cuerpo.appendChild(el("div", { clase: "vacio", id: "rev-vacio", texto: revNivel === "pre_f" ? "No hay capturas con estos filtros." : revNivel === "pre_mu" ? muestraFin() : revNivel === "pre_no" ? "No quedan discrepancias por revisar." : "No hay capturas en las que la IA y el OCR coincidan." })); return; }
      if (!it) {
        cuerpo.appendChild(el("div", { clase: "vacio", id: "rev-vacio", texto: tot - hechas === 0 ? (hechas ? "Todo al día: revisaste " + hechas + " capturas. Vuelve cuando la app suba más." : "No hay capturas por revisar. Cuando la app suba más, aparecerán aquí.") : revNivel === "azar" ? "Terminaste la muestra al azar de esta versión. Cuando la app suba más capturas, aparecerán aquí." : "Terminaste las de este color. Quedan " + (tot - hechas) + " en los otros colores: elige otro arriba." }));
        return;
      }
      var rotulo = REV_COLORES.filter(function (k) { return k[0] === it.nivel; })[0], pop = popDeNombre(it.nombre), Sx = estado.sug, vig = Sx && Sx.estado === "vigente";
      var L = it.local || {}, I = it.ia || {};
      function rec(k, u) { var a1 = L[k], b1 = I[k]; if (a1 === undefined && b1 === undefined) return null; return "recogida · OCR " + (a1 === undefined ? "—" : a1) + " " + u + (b1 === undefined ? "" : " · IA " + b1 + " " + u); }
      var punto = el("i", { "aria-hidden": "true" }); punto.style.background = rotulo[2];
      var metaR; cuerpo.appendChild(metaR = el("div", { clase: "ficha-meta" }, [el("div", { clase: "ficha-id" }, [el("h1", { id: "rev-titulo", texto: "#" + it.id }), el("span", { clase: "pn" }, [punto, "Pop-up " + rotulo[1].toLowerCase()])]),
        el("div", { clase: "ficha-sub", texto: "Captura · " + appTxt(it.app) + (it.version ? " " + it.version : "") + " · " + fechaHora(it.creado) }),
        // V1.9: la pre-revisión con IA solo ordena la cola (primero las que no coinciden); nunca decide ni oculta.
        it.muestra ? el("div", { clase: "pre-ia pre-mu", id: "pre-mu", texto: "Muestra al azar: el OCR y las dos IA leyeron lo mismo. La revisas para vigilar las aceptadas solas." }) : null,
        it.prerev ? (function () {
          // V3.60: la primera IA se juzga por su propio motivo; la segunda IA (Claude Haiku) va en su propia línea.
          var ok1 = it.prerev.motivo === "coincide" || (it.prerev.coincide && !it.ia2);
          return el("div", { clase: "pre-ia" + (ok1 ? "" : " pre-no"), id: "pre-ia",
            texto: ok1 ? frasePrimera("coincide", it.prerev.fuente !== "deepseek" && it.prerev.motivo !== "coincide") : frasePrimera(it.prerev.motivo) });
        })() : null,
        lineaIa2(it), lineaCalculo(it)]));
      cabeceraCompacta(slot, metaR);
      var marco = el("div", { clase: "marco-captura" + (estado.url ? "" : " vacio"), id: "marco-captura" });
      if (estado.url) { var img = el("img", { src: estado.url, alt: "Captura de la oferta " + it.id, clase: "captura-img" }); img.addEventListener("click", function () { abrirVisor(estado.url, it.id); }); recortarNegro(img); marco.appendChild(img);
        marco.appendChild(el("button", { type: "button", clase: "marco-ampliar", "aria-label": "Ampliar captura", texto: "⤢", onclick: function () { abrirVisor(estado.url, it.id); } })); }
      else marco.appendChild(el("div", { clase: "marco-centro" }, [el("span", { texto: "La captura ya no está disponible." })]));
      marco.appendChild(el("span", { clase: "marco-hora", texto: hora(it.creado) }));
      // La IA ya leyó este pop-up cuando se creó: su lectura se muestra desde el inicio. «Verificar» pide una segunda lectura sobre la imagen.
      var hayI = !!(I && (I.oferta === false || ["tarifa", "km", "min"].some(function (k) { return I[k] !== null && I[k] !== undefined; })));
      var iaNoOf = hayI && I.oferta === false;
      var CAMPOS = [["Tarifa", "tarifa", pop.tarifa, I.tarifa, 0.01], ["Distancia", "km", pop.km, I.km, 0.15], ["Tiempo", "min", pop.min, I.min, 1]];
      // CHECK: lo que decidió la persona, si este pop-up ya se revisó.
      var rs = it.resultado || null;
      // Si nadie ha calificado, CHECK muestra lo que leyó la IA sobre la imagen (Verificar).
      var SC = !rs ? estado.sug : null, scVig = SC && SC.estado === "vigente";
      var scTxt = SC && !scVig ? (SC.estado === "vencida" ? "oferta vencida" : SC.estado === "aceptada" ? "ya tomada" : "no era oferta") : null;
      var campos = CAMPOS.map(function (m) {
        var chk = rs === "correcta" ? m[2] : rs === "valores_mal" ? it[m[1]] : scVig ? SC[m[1]] : undefined;
        return { nom: m[0], k: m[1], o: m[2], i: hayI ? m[3] : undefined, c: chk, iaNo: iaNoOf, cTxt: rs === "falso_positivo" ? "no era oferta" : scTxt };
      });
      var off = !esRevisor || estado.ocupado, S = estado.sug;
      // Lo sugerido sale de la lectura sobre la imagen si ya se verificó; si no, de la lectura guardada de la IA.
      var vigS = S ? S.estado === "vigente" : hayI && !iaNoOf, SV = S || (hayI ? I : null);
      var recAcc = !SV ? null : !vigS ? "falso" : (["tarifa", "km", "min"].every(function (k, ix) { var tol = [0.01, 0.15, 1][ix], pv = pop[k]; return SV[k] !== null && SV[k] !== undefined && pv !== null && pv !== undefined && Math.abs(SV[k] - pv) <= tol; }) ? "ok" : "corregir");
      // V3.43: una sola pantalla para todas las lecturas (también cuando la IA y el OCR coinciden). Mismos veredictos de siempre.
      var iaCompleta = !!SV && vigS && ["tarifa", "km", "min"].every(function (k) { return SV[k] !== null && SV[k] !== undefined && SV[k] > 0; });
      var iaIgualOcr = iaCompleta && ["tarifa", "km", "min"].every(function (k) { return pop[k] !== null && pop[k] !== undefined && Number(SV[k]) === Number(pop[k]); });
      var pila = pilaRevision({ ocr: { tarifa: pop.tarifa, km: pop.km, min: pop.min, recKm: L.recKm, recMin: L.recMin }, ia: SV, iaVig: vigS, haiku: it.ia2 && !/^error/.test(String(it.ia2.motivo || "")) ? it.ia2.ia : null, decide: esRevisor, off: off, rec: recAcc === "ok" ? "ocr" : recAcc ? "ia" : null,
        leer: { listo: !!S, pidiendo: estado.pidiendo, off: !esRevisor, onclick: pedirIA },
        alOcr: function () { guardar({ resultado: "correcta" }); },
        alIa: function () { if (!vigS) hojaFalso(SV.estado === "vencida" ? "vencida" : "no_oferta"); else if (iaIgualOcr) guardar({ resultado: "correcta" }); else guardar({ resultado: "valores_mal", tarifa: SV.tarifa, km: SV.km, min: SV.min, nota: "IA tuvo razón" }); },
        alCorregir: function () { hojaValores(it, iaCompleta ? { tarifa: SV.tarifa, km: SV.km, min: SV.min } : undefined); },
        clave: "cap-" + it.id, alGuardarCor: function (d, nota) { guardar({ resultado: "valores_mal", tarifa: d.tarifa, km: d.km, min: d.min, nota: nota, desglose: d }); },
        // V3.59: «Verificado» guarda la columna Corrección. Si coincide con el OCR, el OCR tuvo razón.
        alVerificado: function (d, igualOcr, editado) { if (igualOcr) guardar({ resultado: "correcta" }); else guardar({ resultado: "valores_mal", tarifa: d.tarifa, km: d.km, min: d.min, nota: editado ? null : "IA tuvo razón", desglose: d }); },
        alNoOferta: function () { hojaFalso(SV && !vigS ? (SV.estado === "vencida" ? "vencida" : "no_oferta") : undefined); },
        bloqueo: el("div", { clase: "solo-lectura", texto: textoSinPermiso("Tu rol es de solo lectura: no puedes revisar.") }) });
      var filaP = fichaFila(marco, [pila], "rev-actual"); cuerpo.appendChild(filaP);
      deslizar(filaP.querySelector(".ficha-col"), estado.hist.length ? function () { saltar(-1); } : null, estado.items.length ? function () { saltar(1); } : null);
      var hMas = el("h2", { clase: "ficha-h", texto: "Más sobre esta revisión" });
      var barra = el("i"); barra.style.width = (tot ? Math.round(hechas / tot * 100) : 0) + "%";
      var P = estado.prec;
      var recTxt = [rec("recKm", "km"), rec("recMin", "min")].filter(Boolean);
      var avisoListo = progresoTxt();
      if (avisoListo) cuerpo.appendChild(el("div", { clase: "rev-meta-listo" + (avisoListo.indexOf("Listo") === 0 ? " ok" : ""), id: "rev-progreso-vis", texto: avisoListo }));
      fichaLado(filaP, [hMas, el("div", { clase: "ficha-lista" }, [fichaAcc("Cómo va la revisión", hechas + " de " + tot, [el("div", { clase: "progreso-v3" }, [el("span", { clase: "medidor" }, [barra]), el("span", { texto: hechas + " de " + tot + " · 10.82" })]),
        el("div", { clase: "detalle meta-color", texto: esPre() ? (revNivel === "pre_f" ? "Filtros: " + (estado.cola || {}).total + " capturas · cada una cuenta como revisión humana" : revNivel === "pre_mu" ? "Muestra de Revisado: " + ((estado.mrev || {}).hechas || 0) + " de " + ((estado.mrev || {}).total || 0) + " revisadas · " + ((estado.mrev || {}).errores || 0) + " con error · cada una cuenta como revisión humana" : revNivel === "pre_no" ? "Discrepancias: faltan " + ((estado.pre || {}).discrepancias || 0) + " · cada una cuenta como revisión humana" : "Revisados: la IA y el OCR leyeron lo mismo · confirmar o corregir cuenta como revisión humana") : revNivel === "azar" ? "Muestra al azar: " + (estado.rev.azar || 0) + " revisadas, faltan " + (estado.pend.azar || 0) : rotulo[1] + ": " + (estado.rev[revNivel] || 0) + " de " + REV_META + " para la meta de este color" }),
        progresoTxt() ? el("div", { clase: "detalle", id: "rev-progreso", texto: progresoTxt() }) : null,
        muestraTxt() ? el("div", { clase: "detalle", id: "rev-muestra", texto: muestraTxt() }) : null,
        P && P.n > 0 ? el("div", { clase: "detalle", id: "rev-ia-prec", texto: "IA (DeepSeek) acertó " + P.aciertos + " de " + P.n + (P.n < (P.minimo || 30) ? " · pocos casos para opinar (menos de " + (P.minimo || 30) + ")" : " · " + Math.round(P.aciertos / P.n * 100) + " %") }) : null], false, "rev-progreso")])]);
    }
    await cargarPrecision();
    if (await cargarCola()) await siguiente();
  }

  // Cuántas capturas esperan revisión (solo lectura; si falla, simplemente no se muestra).
  async function pendientesRev() {
    var kP = "pendrev:" + (verG || ""), cP = swrLeer(kP);
    if (cP) { pendientesRevVivo().then(function (v) { if (v) swrGuardar(kP, v); }); return cP; }
    var v0 = await pendientesRevVivo(); if (v0) swrGuardar(kP, v0); return v0;
  }
  async function pendientesRevVivo() {
    try { var r = await cli.rpc("admin_capturas_pendientes", { p_nivel: "rojo", p_limite: 1, p_version: verG || null, p_app: null }), d = r && r.data; if (!d || d.error) return null;
      var suma = function (o) { return Object.keys(o || {}).reduce(function (t, k) { return t + (Number(o[k]) || 0); }, 0); };
      return { pend: suma(d.pendientes), rev: suma(d.revisadas) }; } catch (x) { return null; }
  }
  // ---------- Revisar › Historial: todas las lecturas del periodo (antes «Ofertas») ----------
  async function historial(c) {
    c.appendChild(el("div", { clase: "chips", role: "group", "aria-label": "Resultado" }, RES_CHIPS.map(function (ch) {
      return el("button", { type: "button", clase: "chip", "aria-pressed": String((F["f-resultado"] || "") === ch[0]), texto: ch[1], onclick: function () { F["f-resultado"] = ch[0]; pag.ofertas = 1; pintar(); } }); })));
    c.appendChild(filtrosBase([opciones("f-resultado", "Resultado", ["", "oferta", "duplicada", "varias", "abstencion", "no_oferta", "descartada", "timeout", "error"], RES_TXT)]));
    skeleton(c);
    var r = rango(), argsO = { desde: r.desde, hasta: r.hasta, app: valor("f-app"), version: valor("f-version"), resultado: valor("f-resultado"), estado_veredicto: null };
    var d = await traerPaginasLista("admin_ofertas", argsO, "ofertas");
    var sk = c.querySelector(".skeleton"); if (sk) sk.remove();
    if (!d) return;
    var b = barraResultados(d.filas || [], d.total); if (b) c.appendChild(b);
    c.appendChild(el("h2", { texto: "Lecturas" }));
    var lista = el("div", { clase: "lista" }), lado = el("aside", { id: "lado", clase: "lado", "aria-label": "Detalle de la lectura", hidden: "" });
    c.appendChild(el("div", { clase: "dividido" }, [lista, lado]));
    var cajaO = el("div", { clase: "error-lista", id: "eventos" }, (d.filas || []).length ? d.filas.map(function (f) { return tarjetaEvento(f); }) : [el("div", { clase: "vacio", texto: "Sin lecturas con estos filtros." })]);
    lista.appendChild(cajaO);
    // La barra «Qué pasó con las lecturas» se recalcula con todas las lecturas ya cargadas.
    var todasO = (d.filas || []).slice();
    lista.appendChild(masFilas("ofertas", "admin_ofertas", argsO, d, cajaO, tarjetaEvento, function (nuevas) {
      todasO = todasO.concat(nuevas); var nb = barraResultados(todasO, d.total);
      if (nb && b) { b.replaceWith(nb); b = nb; }
    }));
  }

  // ---------- Revisar: todas las capturas en una sola lista, con el filtro que tú elijas ----------
  var VER = [["sin_revisar", "Sin revisar"], ["erroneas", "Erróneas"], ["correctas", "Correctas"], ["todas", "Todas"]];
  var ICO_V = { ok: "M5 12.5l4.5 4.5L19 7", mal: "M12 5v9M12 19v.2", nd: "M6 12h12" };
  function icoEst(cls) { return el("span", { clase: "fv-ic " + cls, "aria-hidden": "true" }, [sv("svg", { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "3.2", "stroke-linecap": "round", "stroke-linejoin": "round" }, [sv("path", { d: ICO_V[cls] })])]); }
  // Qué campo difiere entre el Lector y la IA (o la referencia humana), como se ve en la lista.
  function difDe(f) {
    var lec = f.lector_lectura || {}, ia = f.ia_lectura || {}, hu = f.referencia || null;
    var CAMPOS = [["Tarifa", "tarifa", function (v) { return "$" + v; }], ["Km", "km", function (v) { return String(v); }], ["Min", "min", function (v) { return String(v); }]];
    var nulo = function (v) { return v === null || v === undefined; }, dif = el("span", { clase: "caso-dif" });
    if (ia.oferta === false) { dif.append("OCR ", el("b", { texto: tkm(lec).join(" · ") }), " vs IA ", el("em", { texto: "no era oferta" })); return dif; }
    var c = CAMPOS.filter(function (k) { var ref = hu && !nulo(hu[k[1]]) ? hu[k[1]] : ia[k[1]]; return !nulo(lec[k[1]]) && !nulo(ref) && String(lec[k[1]]) !== String(ref) || (hu && !nulo(hu[k[1]]) && !nulo(ia[k[1]]) && String(ia[k[1]]) !== String(hu[k[1]])); })[0];
    if (c) dif.append(c[0] + " OCR ", el("b", { texto: nulo(lec[c[1]]) ? "—" : c[2](lec[c[1]]) }), " vs IA ", el("em", { texto: nulo(ia[c[1]]) ? "—" : c[2](ia[c[1]]) }));
    else dif.append(el("b", { texto: tkm(lec).join(" · ") }));
    return dif;
  }
  // V3.31: el mismo campo que difDe, en columnas (campo, OCR, IA) y sin decimales de coma flotante.
  function difCampos(f) {
    var lec = f.lector_lectura || {}, ia = f.ia_lectura || {}, hu = f.referencia || null;
    var nulo = function (v) { return v === null || v === undefined; };
    var r = function (v) { return nulo(v) ? "—" : isNaN(Number(v)) ? String(v) : String(Math.round(Number(v) * 100) / 100); };
    var todo = function () { var l = [nulo(lec.tarifa) ? null : "$" + r(lec.tarifa), nulo(lec.km) ? null : r(lec.km) + " km", nulo(lec.min) ? null : r(lec.min) + "'"].filter(Boolean); return l.length ? l.join(" · ") : "—"; };
    if (ia.oferta === false) return { nota: "IA: no era oferta" };
    var c = [["Tarifa", "tarifa", "$"], ["Km", "km", ""], ["Min", "min", ""]].filter(function (k) { var ref = hu && !nulo(hu[k[1]]) ? hu[k[1]] : ia[k[1]]; return !nulo(lec[k[1]]) && !nulo(ref) && String(lec[k[1]]) !== String(ref) || (hu && !nulo(hu[k[1]]) && !nulo(ia[k[1]]) && String(ia[k[1]]) !== String(hu[k[1]])); })[0];
    if (!c) return { nota: todo() };
    var v = function (x) { return nulo(x) ? "—" : c[2] + r(x); };
    return { campo: c[0], ocr: v(lec[c[1]]), ia: v(ia[c[1]]) };
  }
  function appTxt(a) { var x = String(a || "").toLowerCase(); return x === "didi" ? "DiDi" : x === "uber" ? "Uber" : txt(a); }
  function textoValores(t, k, m) { var n = function (v) { return v === null || v === undefined; }; return n(t) && n(k) && n(m) ? "—" : tkm({ tarifa: t, km: k, min: m }).join(" · "); }
  function itemError(f) { return { tipo: "error", id: f.id, ok: !!f.revisado, estado: f.revisado ? "REVISADO" : "SIN REVISAR", creado: f.creado, etiqueta: "#" + f.id, texto: difDe(f), app: appTxt(f.app), ver: txt(f.version), dif: difCampos(f), quien: f.quien, sinCaptura: !f.tiene_captura,
    meta: appTxt(f.app) + " " + txt(f.version) + " · error del OCR" + (f.tiene_captura ? "" : " · sin captura"),
    abrir: function () { ir("revisar", String(f.id)); } }; }
  // V3.62 (Eduardo, 22 dic 2026): en la lista, cada dudosa dice qué dato no cuadró y quién no coincidió (primera IA o Haiku).
  var MOT_CORTO = { tarifa: "precio", km: "km", min: "min", no_es_oferta: "no oferta" };
  function motCorto(m) { m = String(m || ""); return /^error/.test(m) ? "falló" : /^confianza/.test(m) ? "dudó" : MOT_CORTO[m] || m; }
  function motivoDudosa(x) {
    if (x.resultado || x.muestra || !x.prerev) return null;
    var p = [], m1 = x.prerev.motivo, q = x.ia2;
    if (m1 && m1 !== "coincide") p.push("DeepSeek " + motCorto(m1));
    if (q && !q.coincide) p.push("Haiku " + motCorto(q.motivo));
    if (!p.length && !q && m1 === "coincide" && !x.prerev.coincide) p.push("esperando Haiku");
    return p.length ? p.join(" · ") : null;
  }
  function itemCaptura(x) { var p = popDeNombre(x.nombre || ""), rv = !!x.resultado; return { tipo: "captura", id: x.id, ok: rv, estado: rv ? "REVISADO" : x.muestra ? "MUESTRA AL AZAR" : "SIN REVISAR", muestra: !rv && !!x.muestra, motivo: motivoDudosa(x), creado: x.creado, etiqueta: "Pop-up " + x.id, nivel: x.nivel, app: appTxt(x.app), ver: txt(x.version), val: x.nombre ? p : null, resultado: x.resultado || null,
    texto: el("b", { texto: x.nombre ? textoValores(p.tarifa, p.km, p.min) : "Captura ya borrada" }),
    meta: appTxt(x.app) + " " + txt(x.version) + " · pop-up " + ((REV_COLORES.filter(function (k) { return k[0] === x.nivel; })[0] || [0, x.nivel])[1]).toLowerCase(),
    abrir: x.nombre ? function () { capturaObjetivo = x.id; capturaObjItem = rv ? x : null; revNivel = x.nivel; ir("revisar", "capturas"); } : function () { toast("La captura ya no existe."); } }; }
  var MOTIVO_DUP = { popup_activo: "pop-up ya abierto", misma_oferta_60s: "misma oferta en 60 s", otra_app: "de otra app" };
  function itemLectura(f) { return { tipo: "lectura", id: f.id, ok: false, estado: "DUPLICADA", creado: f.ts_evento, etiqueta: "Lectura",
    texto: el("b", { texto: [f.tarifa, f.km, f.min].every(function (x) { return x === null || x === undefined; }) ? "sin valores" : textoValores(f.tarifa, f.km, f.min) }),
    meta: appTxt(f.app) + " " + txt(f.version_app) + " · " + (MOTIVO_DUP[f.motivo] || ((RES[f.resultado] || [f.resultado || "—"])[0]).toLowerCase()), detalle: f }; }
  function etiquetaDia(f) {
    var d = new Date(f); if (!f || isNaN(d)) return "Sin fecha";
    var dia = iso(d), hoyS = iso(new Date()), ayer = iso(new Date(Date.now() - 864e5));
    return dia === hoyS ? "Hoy" : dia === ayer ? "Ayer" : corto(dia);
  }
  function filaUnif(it) {
    var cuerpo = null, wrap = el("div", { clase: "fv-w" });
    var a = el("a", { href: "#revisar", clase: "fv", "data-id": String(it.id), "data-tipo": it.tipo, onclick: function (ev) {
      ev.preventDefault();
      if (it.detalle) { if (cuerpo) { cuerpo.remove(); cuerpo = null; wrap.classList.remove("abierto"); } else { cuerpo = detalleEvento(it.detalle); wrap.appendChild(cuerpo); wrap.classList.add("abierto"); } return; }
      it.abrir();
    } }, [icoEst(it.ok ? "ok" : "nd"),
      el("span", { clase: "fv-tx" }, [el("span", { clase: "fv-l1" }, [el("b", { texto: it.etiqueta }), it.estado ? el("span", { clase: "fv-st" + (it.ok ? " ok" : ""), texto: it.estado }) : null, el("span", { clase: "fv-h", texto: hora(it.creado) })]), el("span", { clase: "fv-l2" }, [it.texto]), el("small", { texto: it.meta })]),
      el("span", { clase: "fv-ch", "aria-hidden": "true" })]);
    wrap.appendChild(a); return wrap;
  }
  // V3.26: los pop-ups van en tabla de una línea; errores y lecturas conservan su tarjeta.
  function filaPopup(it, variasApps, variasVers) {
    var v = it.val, n = function (x, f) { return x === null || x === undefined ? "—" : f ? f(x) : String(x); };
    var niv = (REV_COLORES.filter(function (k) { return k[0] === it.nivel; })[0] || [0, it.nivel])[1];
    var datos = v ? [el("b", { clase: "p1-d", texto: n(v.tarifa, function (x) { return "$" + x.toFixed(2); }) }), el("span", { texto: n(v.km) }), el("span", { texto: n(v.min) })]
      : [el("span", { clase: "p1-borrada", texto: "Captura ya borrada" })];
    var a = el("a", { href: "#revisar", clase: "fv p1 n-" + it.nivel + (it.ok ? " hecha" : ""), "data-id": String(it.id), "data-tipo": it.tipo,
      "aria-label": "Pop-up " + it.id + ", " + it.app + " " + it.ver + ", " + (it.motivo ? "no coincide: " + it.motivo + ", " : "") + niv + ", " + it.estado + ", " + hora(it.creado) + (v ? ", $" + v.tarifa + ", " + v.km + " km, " + v.min + " minutos" : ""),
      onclick: function (ev) { ev.preventDefault(); it.abrir(); } },
      [el("span", { clase: "p1-h", texto: hora(it.creado) + (variasApps ? " " + it.app.charAt(0) : "") }),
       el("span", { clase: "p1-id" }, [el("b", { texto: String(it.id) }), it.ok ? el("i", { texto: " ✓" }) : null, it.muestra ? el("small", { clase: "p1-mu", title: "Muestra al azar", texto: " ◎ azar" }) : null,
         it.motivo ? el("small", { clase: "p1-mot", title: "Por qué está en Revisar", texto: " ⚠ " + it.motivo }) : null, variasVers ? el("small", { texto: " " + it.ver }) : null])]
      .concat(datos, [el("span", { clase: "p1-ch", "aria-hidden": "true", texto: "›" })]));
    return el("div", { clase: "fv-w" }, [a]);
  }
  function filaErr(it, variasApps, variasVers, mixta) {
    var d = it.dif;
    var datos = d.campo ? [el("span", { texto: d.campo }), el("b", { texto: d.ocr }), el("b", { clase: "p1-ia", texto: d.ia })] : [el("span", { clase: "p1-nota", texto: d.nota })];
    var a = el("a", { href: "#revisar", clase: "fv p1 er" + (mixta ? " mx" : "") + (it.ok ? " hecha" : ""), "data-id": String(it.id), "data-tipo": it.tipo,
      "aria-label": "Error " + it.id + ", " + it.app + " " + it.ver + ", " + it.estado + ", " + hora(it.creado) + ", " + (d.campo ? d.campo + ": OCR " + d.ocr + ", IA " + d.ia : d.nota) + (it.sinCaptura ? ", sin captura" : ""),
      onclick: function (ev) { ev.preventDefault(); it.abrir(); } },
      [el("span", { clase: "p1-h", texto: hora(it.creado) + (variasApps ? " " + it.app.charAt(0) : "") }),
       el("span", { clase: "p1-id" }, [el("b", { texto: String(it.id) }), it.ok ? el("i", { texto: " ✓" }) : null, it.sinCaptura ? el("small", { texto: " sin captura" }) : null, variasVers ? el("small", { texto: " " + it.ver }) : null])]
      .concat(datos, [el("span", { clase: "p1-ch", "aria-hidden": "true", texto: "›" })]));
    return el("div", { clase: "fv-w" }, [a]);
  }
  function pintarFilas(lista, items) {
    var dias = [];
    items.forEach(function (it) {
      var d = etiquetaDia(it.creado), g = dias[dias.length - 1];
      if (!g || g.d !== d) dias.push(g = { d: d, l: [] });
      g.l.push(it);
    });
    dias.forEach(function (g) {
      var pops = g.l.filter(function (x) { return x.tipo !== "lectura"; }),
        hayE = pops.some(function (x) { return x.tipo === "error"; }), hayP = pops.some(function (x) { return x.tipo === "captura"; }), mixta = hayE && hayP, apps = {}, vers = {};
      pops.forEach(function (x) { apps[x.app] = 1; vers[x.ver] = 1; });
      var variasApps = Object.keys(apps).length > 1, variasVers = Object.keys(vers).length > 1, tit = [pops.length ? g.d.toUpperCase() : g.d], cuenta = String(g.l.length);
      if (pops.length) {
        if (hayE && !hayP) tit.push("Errores");
        if (!variasApps) tit.push(Object.keys(apps)[0] + (variasVers ? "" : " " + Object.keys(vers)[0]));
        else if (!variasVers) tit.push("v" + Object.keys(vers)[0]);
        if (g.l.every(function (x) { return !x.ok && x.tipo !== "lectura"; })) cuenta += " sin revisar";
      }
      lista.appendChild(el("div", { clase: "dia-v" + (pops.length ? " p1-dia" : "") }, [el("span", { texto: tit.join(" · ") }), el("span", { clase: "dia-n", texto: cuenta })]));
      if (pops.length) lista.appendChild(el("div", { clase: "p1-enc" + (mixta ? " mx" : hayE ? " er" : ""), "aria-hidden": "true" }, (mixta ? ["Hora", "ID", "Tarifa/Dato", "km/OCR", "min/IA", ""] : hayE ? ["Hora", "ID", "Campo", "OCR", "IA", ""] : ["Hora", "ID", "Tarifa", "km", "min", ""]).map(function (t) { return el("span", { texto: t }); })));
      g.l.forEach(function (it) { var n = it.tipo === "captura" ? filaPopup(it, variasApps, variasVers) : it.tipo === "error" ? filaErr(it, variasApps, variasVers, mixta) : filaUnif(it);
        if (mixta && it.tipo === "captura") n.firstChild.classList.add("mx"); lista.appendChild(n); });
    });
  }
  function abrirFiltros(ver) {
    var viejo = document.getElementById("hoja-filtros"); if (viejo) viejo.remove();
    function cerrar() { h.remove(); }
    var rg = rango();
        var selApp = el("select", { id: "fh-app" }, [el("option", { value: "", texto: "Todas" }), el("option", { value: "uber", texto: "Uber" }), el("option", { value: "didi", texto: "DiDi" })]); selApp.value = F["f-app"] || "";
    var extra = ver === "todas" ? ["f-resultado", "Resultado", ["", "oferta", "duplicada", "varias", "abstencion", "no_oferta", "descartada", "timeout", "error"], RES_TXT]
              : ver === "erroneas" || ver === "sin_revisar" ? ["f-tipo", "Tipo", ["", "diferencia", "rescate", "desacuerdo", "reporte"], TIPO_TXT] : null;
    var selEx = extra ? el("select", { id: "fh-extra" }, extra[2].map(function (v) { return el("option", { value: v, texto: (extra[3] && extra[3][v]) || v || "Todos" }); })) : null;
    if (selEx) selEx.value = F[extra[0]] || "";
    var dd = el("input", { id: "fh-desde", type: "date", value: rg.desde.slice(0, 10) }), dh = el("input", { id: "fh-hasta", type: "date", value: rg.hasta.slice(0, 10) });
    function lab(t, x) { return el("label", { clase: "campo-v" }, [el("span", { texto: t }), x]); }
    var dup = el("input", { id: "fh-dup", type: "checkbox", role: "switch" }); dup.checked = F["f-dup"] === "1";
    var filaDup = el("label", { clase: "campo-sw" }, [el("span", {}, [el("b", { texto: "Mostrar duplicadas" }), el("small", { texto: "La misma oferta vista otra vez. Salen en Revisables." })]), dup]);
    var h = el("div", { id: "hoja-filtros", role: "dialog", "aria-modal": "true", "aria-label": "Filtros", onkeydown: function (ev) { if (ev.key === "Escape") cerrar(); } }, [
      el("div", { clase: "velo", onclick: cerrar }),
      el("div", { clase: "panel-hoja" }, [el("div", { clase: "asa", "aria-hidden": "true" }), el("h2", { texto: "Filtros" }),
        el("div", { clase: "dos-col" }, [lab("App", selApp)]), selEx ? lab(extra[1], selEx) : null,
        el("div", { clase: "dos-col" }, [lab("Desde", dd), lab("Hasta", dh)]), filaDup,
        el("button", { type: "button", id: "fh-aplicar", clase: "primario", texto: "Aplicar", onclick: function () {
          F["f-app"] = selApp.value; if (selEx) F[extra[0]] = selEx.value;
          F["f-desde"] = dd.value; F["f-hasta"] = dh.value; F.desde = dd.value || null; F.hasta = dh.value || null;
          if (dup.checked && F["f-dup"] !== "1") { F["f-kpi"] = "todo"; F["f-lin"] = ""; F["f-sub"] = ""; F["f-abierto"] = "0"; }
          F["f-dup"] = dup.checked ? "1" : "";
          if (dd.value === rg.desde.slice(0, 10) && dh.value === rg.hasta.slice(0, 10)) { F.desde = F.hasta = null; F["f-desde"] = F["f-hasta"] = ""; }
          pag.errores = pag.ofertas = 1; scrollErrores = 0; cerrar(); pintar(); } }),
        el("button", { type: "button", id: "fh-limpiar", texto: "Limpiar todo", onclick: function () { var v = F["f-ver"]; F = {}; if (v) F["f-ver"] = v; pag.errores = pag.ofertas = 1; cerrar(); pintar(); } })])]);
    document.body.appendChild(h); selApp.focus();
  }
  function filtrosActivos() {
    var a = [];
    if (F["f-app"]) a.push(["f-app", F["f-app"] === "didi" ? "DiDi" : "Uber"]);
    if (F["f-dup"]) a.push(["f-dup", "Con duplicadas"]);
    if (F["f-tipo"]) a.push(["f-tipo", TIPO_TXT[F["f-tipo"]] || F["f-tipo"]]);
    if (F["f-resultado"]) a.push(["f-resultado", RES_TXT[F["f-resultado"]] || F["f-resultado"]]);
    if (F.desde || F.hasta) a.push(["desde", corto(F.desde) + " – " + corto(F.hasta)]);
    return a;
  }
  // Avance del día: cuántas revisaste hoy (solo en este teléfono; se reinicia cada día).
  var META_DIA = 100;
  function claveDia() { var d = new Date(); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); }
  function hoyN() { try { var o = JSON.parse(localStorage.getItem("rev-dia") || "null"); return o && o.f === claveDia() ? o.n : 0; } catch (x) { return 0; } }
  function sumarHoy(k) { try { localStorage.setItem("rev-dia", JSON.stringify({ f: claveDia(), n: Math.max(0, hoyN() + k) })); } catch (x) { /* sin almacenamiento: solo no se recuerda */ } }
  // ---------- V3.16: tabla de resumen arriba de Hoy y Revisar (boceto de Eduardo) ----------
  // V3.67 (Eduardo, 22 dic 2026): fila «Azar» con la muestra del 5 %, aparte de los colores y de los errores.
  var TG_FILAS = [["verde", "Aceptar"], ["amarillo", "Considerar"], ["rojo", "Rechazar"], ["error", "Errores"], ["azar", "Azar"]];
  var TG_GRUPOS = [["pend", "Revisar"], ["pre_si", "Aceptadas solas"], ["rev", "Verificado"]];
  function datosGeneral(pide) {
    var v = verG || null;
    // V3.60: también cuántas aceptadas solas ya confirmó la segunda IA (Claude Haiku).
    return Promise.all([pide("admin_prerevision_tabla", { p_version: v }), pide("admin_revisar_tabla", { p_version: v, p_app: "uber" }), pide("admin_revisar_tabla", { p_version: v, p_app: "didi" }),
      pide("admin_ia2_resumen", { p_version: v })])
      .then(function (r) { return r.map(function (x) { return x && !x.error ? x : null; }); });
  }
  // sel: { kpi, tipo, col, app } de la lista de Revisar; en Hoy solo va marcada la columna Revisar.
  function tablaGeneral(D, sel, repintar) {
    var pre = D[0], hechas = { uber: D[1], didi: D[2] };
    function valor1(fila, g, app) {
      // V3.83 (Eduardo, 23 dic 2026): en Hoy, Aceptar, Considerar y Rechazar van juntas en «Ofertas».
      if (fila === "ofertas") return suma(["verde", "amarillo", "rojo"].map(function (c) { return valor1(c, g, app); }));
      var h = hechas[app];
      if (fila === "error") return g === "pre_si" ? null : h ? ["verde", "amarillo", "rojo"].reduce(function (t, c) { return t + Number((h[c] || {})[g === "pend" ? "err_pend" : "err_rev"] || 0); }, 0) : undefined;
      if (fila === "azar") {
        if (g === "pre_si") return null; if (!pre) return undefined;
        return ["verde", "amarillo", "rojo"].reduce(function (t, c) { return t + Number((((pre[c] || {})[app]) || {})[g === "pend" ? "mu_pend" : "mu_hechas"] || 0); }, 0);
      }
      if (g === "rev") { if (!h || !pre) return undefined; return Math.max(0, Number((h[fila] || {}).pop_rev || 0) - Number((((pre[fila] || {})[app]) || {}).mu_hechas || 0)); }
      if (!pre) return undefined;
      var p = (pre[fila] || {})[app] || {}, mp = Number(p.mu_pend || 0);   // V3.45: la muestra al azar (5 %) se revisa; el resto de coincidencias se aceptan solas
      return g === "pend" ? Number(p.no || 0) : Math.max(0, Number(p.si || 0) - mp);
    }
    // null = no aplica; undefined = no cargó (la suma tampoco se muestra).
    function suma(l) { return l.some(function (x) { return x === undefined; }) ? undefined : l.reduce(function (t, x) { return t + (x || 0); }, 0); }
    function n(x) { return x === undefined ? "—" : String(x || 0); }
    function irLista(kpi, tipo, col, app) {
      var igual = sel && sel.kpi === kpi && sel.tipo === tipo && sel.col === col && sel.app === app;
      F = { "f-kpi": kpi, "f-abierto": "1" };
      if (!igual) { F["f-tipo"] = tipo; F["f-col"] = col; F["f-app"] = app; }
      pag.errores = pag.ofertas = 1; scrollErrores = 0; if (repintar) repintar(); else ir("revisar");
    }
    function tocar(g, fila, app) {
      if (fila === "error") return g === "pre_si" ? null : function () { irLista(g, "error", "", app); };
      if (fila === "azar") return g === "pre_si" ? null : function () { irLista(g, "azar", "", app); };
      return function () { irLista(g, "pop", fila === "ofertas" ? "" : fila, app); };
    }
    function todas(g) { return suma([].concat.apply([], TG_FILAS.map(function (f) { return ["uber", "didi"].map(function (a) { return valor1(f[0], g, a); }); }))); }
    function cab(id, texto, total, on, accion) {
      return el("button", { type: "button", id: id, clase: "tg-g", "aria-pressed": String(on), onclick: accion }, [el("span", { texto: texto }), total === null ? null : el("b", { texto: n(total) })]);
    }
    var activo = sel ? sel.kpi : "pend";
    // V3.68 (Eduardo, 22 dic 2026): sin la fila de títulos Uber/DiDi; el color dice cuál es cuál (gris Uber, naranja DiDi).
    var c1 = el("tr", {}, [el("td", { clase: "tg-tipo" })].concat(TG_GRUPOS.map(function (g) {
      return el("th", { colspan: "2", clase: "tg-sep" + (activo === g[0] ? " tg-on" : "") }, [cab("tg-" + g[0], g[1], null, activo === g[0], function () { irLista(g[0], "", "", ""); })]);
    }), [el("th", { clase: "tg-sep tg-tot" }, [el("button", { type: "button", id: "tg-version", clase: "tg-ver", "aria-haspopup": "dialog", "aria-label": "Versión: " + (verG ? "v" + verG : "Todas"), onclick: abrirPeriodo },
      [verG ? "v" + verG : "Todas"])])]));
    var c2 = el("tr", { clase: "tg-apps" }, [].concat.apply([], TG_GRUPOS.map(function () { return [el("th", { clase: "tg-sep", texto: "Uber" }), el("th", { texto: "DiDi" })]; })));
    var FILAS = sel ? TG_FILAS : [["ofertas", "Ofertas"]].concat(TG_FILAS.slice(3));
    var filas = FILAS.map(function (f) {
      var vals = [];
      var celdas = [].concat.apply([], TG_GRUPOS.map(function (g) { return ["uber", "didi"].map(function (app, k) {
        var v = valor1(f[0], g[0], app), accion = tocar(g[0], f[0], app); vals.push(v);
        var on = !!sel && sel.kpi === g[0] && sel.app === app && (f[0] === "error" || f[0] === "azar" ? sel.tipo === f[0] : sel.tipo === "pop" && sel.col === f[0]);
        return el("td", { clase: (k ? "" : "tg-sep") + " tg-" + app + (accion ? " tg-toca" : "") + (on ? " tg-on" : ""), "aria-label": (app === "uber" ? "Uber" : "DiDi") + ": " + n(v), "data-c": f[0] + "-" + g[0] + "-" + app, onclick: accion, texto: n(v) });
      }); }));
      var esT = f[0] === "error" || f[0] === "azar";
      var onF = !!sel && !sel.app && (esT ? sel.tipo === f[0] : sel.col === f[0]);
      return el("tr", {}, [el("th", { clase: "tg-tipo" + (onF ? " tg-on" : ""), scope: "row" }, [el("button", { type: "button", clase: "tg-fila", "aria-pressed": String(onF), texto: f[1],
        onclick: function () { irLista(activo === "pre_si" && f[0] === "azar" ? "pend" : activo, esT ? f[0] : "pop", esT || f[0] === "ofertas" ? "" : f[0], ""); } })])].concat(celdas, [el("td", { clase: "tg-sep tg-tot", texto: n(suma(vals)) })]));
    });
    var pie = el("tr", { clase: "tg-pie" }, [el("td", { rowspan: "2", clase: "tg-tipo" })].concat(
      [].concat.apply([], TG_GRUPOS.map(function (g) { return ["uber", "didi"].map(function (app, k) {
        // V3.52: los totales de abajo también abren su lista (Eduardo, 21 dic 2026).
        var on = !!sel && sel.kpi === g[0] && sel.app === app && !sel.tipo && !sel.col;
        return el("td", { clase: (k ? "" : "tg-sep") + " tg-" + app + " tg-toca" + (on ? " tg-on" : ""), "data-c": "pie-" + g[0] + "-" + app, onclick: function () { irLista(g[0], "", "", app); },
          texto: n(suma(TG_FILAS.map(function (f) { return valor1(f[0], g[0], app); }))) }); }); })),
      [el("td", { rowspan: "2", clase: "tg-sep tg-tot" + (activo === "todo" ? " tg-on" : "") }, [cab("tg-todo", n(suma(TG_GRUPOS.map(function (g) { return todas(g[0]); }))), null, activo === "todo", function () { irLista("todo", "", "", ""); })])]));
    var pieGrupos = el("tr", { clase: "tg-grupos" }, TG_GRUPOS.map(function (g) {
      var on = !!sel && sel.kpi === g[0] && !sel.app && !sel.tipo && !sel.col;
      return el("td", { colspan: "2", clase: "tg-sep tg-toca" + (on ? " tg-on" : ""), "data-c": "pie-" + g[0], onclick: function () { irLista(g[0], "", "", ""); }, texto: n(todas(g[0])) }); }));
    // V3.60 (Eduardo, 22 dic 2026): las aceptadas solas, separadas por lo que dijo la segunda IA.
    var ia2 = D[3], nota2 = null;
    if (ia2) {
      var s2 = function (k) { return ["uber", "didi"].reduce(function (t, a) { return t + Number((ia2[a] || {})[k] || 0); }, 0); };
      var dos = s2("dos_ia"), esp = s2("espera"), arev = s2("a_revisar");
      // V3.70 (Eduardo, 22 dic 2026): centrado, un renglón por dato; los que valen 0 no salen.
      var ren = function (nn, et, tx) { return nn ? el("span", { clase: "tg-ia2-r" }, [el("b", { texto: nn + " " + et + ":" }), " " + tx]) : null; };
      nota2 = el("caption", { clase: "tg-ia2", id: "tg-ia2" }, [
        ren(dos, dos === 1 ? "aceptada sola" : "aceptadas solas", "el lector y las dos IA leyeron lo mismo."),
        ren(esp, "en espera", "todavía no las lee la segunda IA."),
        ren(arev, "a Revisar", "la segunda IA no estuvo de acuerdo.")]);
    }
    var tabla = el("table", { clase: "rv-tabla tg", id: "tabla-general" }, [nota2, el("thead", {}, [c1]), el("tbody", {}, filas.concat([pie, pieGrupos]))]);
    // Cuántos casos promete la tabla para ese filtro: es el total que anuncia la lista.
    tabla.contar = function (kpi, tipo, col, app) {
      var grupos = kpi === "todo" ? ["pend", "pre_si", "rev"] : [kpi];
      var f = tipo === "error" || tipo === "azar" ? [tipo] : col ? [col] : tipo === "pop" ? ["verde", "amarillo", "rojo"] : TG_FILAS.map(function (x) { return x[0]; });
      return suma([].concat.apply([], grupos.map(function (g) { return [].concat.apply([], f.map(function (fila) { return (app ? [app] : ["uber", "didi"]).map(function (a) { return valor1(fila, g, a); }); })); })));
    };
    return tabla;
  }

  // ---------- Revisar: tres cuadros (Pendientes · Hechas · Todas), su desglose y la lista filtrada ----------
  var KPIS = [["pend", "Revisar"], ["pre_si", "Aceptadas solas"], ["rev", "Hechas"], ["todo", "Todas"]];
  // Orden de prioridad: verdes (dicen «Aceptar»), amarillos, rojos y al final los errores.
  var LINEAS = [["verde", "Pop-ups verdes", "dv", "Verdes"], ["amarillo", "Pop-ups amarillos", "da", "Amarillos"], ["rojo", "Pop-ups rojos", "dr", "Rojos"], ["error", "Errores del OCR", "dg", "Errores"]];
  var EDADES = [["hoy", "De hoy", "De hoy"], ["ayer", "De ayer", "De ayer"], ["d2_4", "De 2 a 4 días", "2 a 4 días"], ["borrarse", "Se borran pronto (5 días o más)", "Se borran pronto"]];
  var RES_POP = [["correcta", "Correctas", "Correctas"], ["valores_mal", "Estaban mal", "Estaban mal"], ["falso_positivo", "No era oferta", "No era oferta"]];
  var RES_ERR = [["ia", "Acertó la IA", "Acertó la IA"], ["lector", "Acertó el OCR", "Acertó el OCR"], ["ilegible", "Ilegible", "Ilegible"], ["otro_valor", "Otro valor", "Otro valor"], ["no_oferta", "No era oferta", "No era oferta"]];
  function fechaMX(f) { try { return new Date(f).toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" }); } catch (e) { return ""; } }
  function edadDe(f) {
    var a = fechaMX(f), b = fechaMX(new Date()); if (!a || !b) return "hoy";
    var d = Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
    return d <= 0 ? "hoy" : d === 1 ? "ayer" : d <= 4 ? "d2_4" : "borrarse";
  }
  function haceTxt(f) {
    var m = Math.max(0, Math.round((Date.now() - new Date(f).getTime()) / 6e4));
    return m < 60 ? "hace " + m + " min" : m < 2880 ? "hace " + Math.round(m / 60) + " h" : "hace " + Math.round(m / 1440) + " días";
  }
  function nUn(R, kpi, lin) {
    var g = lin === "error" ? R.err : (R.pop && R.pop[lin]) || {};
    return kpi === "pend" ? Number(g.pend || 0) : kpi === "rev" ? Number(g.rev || 0) : Number(g.pend || 0) + Number(g.rev || 0);
  }
  function subsDe(R, kpi, lin) {
    if (kpi === "todo") return [];
    var g = lin === "error" ? R.err : (R.pop && R.pop[lin]) || {}, o;
    if (kpi === "pend") { o = EDADES.map(function (e) { return [e[0], e[1], Number((g.edad || {})[e[0]] || 0), e[2]]; }); if (lin === "error") o.push(["sin_captura", "Sin captura (solo se pueden descartar)", Number(g.sin_captura || 0), "Sin captura: solo descartar"]); return o; }
    return (lin === "error" ? RES_ERR : RES_POP).map(function (e) { return [e[0], e[1], Number(((lin === "error" ? g.veredictos : g.resultados) || {})[e[0]] || 0), e[2]]; });
  }
  function aplicaSub(it, kpi, lin, sub) {
    if (!sub) return true;
    if (kpi === "pend") return sub === "sin_captura" ? !!it.sinCaptura : edadDe(it.creado) === sub;
    return lin === "error" ? it.quien === sub : it.resultado === sub;
  }
  // Los toques dentro de Revisar (cuadro, mosaico, subfiltro) solo repintan este cuerpo con los datos ya cargados:
  // sin parpadeo, sin volver a pedir nada y sin mover la pantalla.
  var cacheRev = { t: 0, d: {} }, cuerpoRev = null;
  async function pedirRev(usar, fn, args) {
    var k = fn + JSON.stringify(args || {});
    if (usar && cacheRev.d[k] !== undefined && Date.now() - cacheRev.t < 120000) return cacheRev.d[k];
    var r = await llamarVer(fn, args, true); cacheRev.d[k] = r; return r;
  }
  function refrescarRev() {
    try { sessionStorage.setItem("checa-vista", JSON.stringify({ F: F, dias: dias, pag: pag })); } catch (x) { /* sin almacenamiento */ }
    var y = window.scrollY, c = cuerpoRev; if (!c || !c.isConnected) return pintar();
    // Se arma aparte y se cambia de golpe: lo anterior sigue a la vista hasta que lo nuevo está listo.
    var nuevo = el("div", { clase: "vista-cuerpo", id: c.id });
    revisarTodo(nuevo, true).then(function () { if (c.isConnected) { c.replaceWith(nuevo); cuerpoRev = nuevo; window.scrollTo(0, y); } });
  }
  async function lecturaUniversal(c, tipo, id) {
    var t = tipo || (param === "capturas" ? "captura" : "error");
    if (t === "captura") return capturas(c);
    if (t === "error") return expediente(c, Number(id === undefined || id === null ? param : id));
    return null;
  }
  async function revisarTodo(c, usarCache) {
    if (enLectura()) { cacheRev = { t: 0, d: {} }; return lecturaUniversal(c); }
    if (!usarCache) { cacheRev = { t: Date.now(), d: {} }; cuerpoRev = c; }
    var kpi = KPIS.map(function (x) { return x[0]; }).indexOf(F["f-kpi"]) >= 0 ? F["f-kpi"] : "pend";
    // V3.13: la línea (color/errores) se separó en dos filtros: tipo (errores | pop-ups) y color. Los enlaces viejos con f-lin se convierten.
    if (F["f-lin"]) { if (F["f-lin"] === "error") F["f-tipo"] = "error"; else { F["f-tipo"] = "pop"; F["f-col"] = F["f-lin"]; } F["f-lin"] = ""; }
    var tipo = ["error", "pop", "azar"].indexOf(F["f-tipo"]) >= 0 ? F["f-tipo"] : "", col = ["verde", "amarillo", "rojo"].indexOf(F["f-col"]) >= 0 ? F["f-col"] : "";
    var lin = "", sub = "", hayF = !!(tipo || col);
    var abierto = F["f-abierto"] === "1";
    var esRevisor = !!(yo && yo.rol === "revisor"), vf = valor("f-version"), af = valor("f-app");
    var tarj = el("section", { clase: "rv-pre tg-caja", role: "group", "aria-label": "Qué casos ver" }); c.appendChild(tarj);
    if (!usarCache) skeleton(c);
    var res = await Promise.all([pedirRev(usarCache, "admin_revisar_resumen", { p_version: vf, p_app: af }), usarCache ? Promise.resolve() : contarUrgentes(), usarCache ? Promise.resolve() : pendientesRev(), datosGeneral(function (fn, args) { return pedirRev(usarCache, fn, args); })]);
    var R = res[0] && !res[0].error ? res[0] : null;
    if (!R) { var sk0 = c.querySelector(".skeleton"); if (sk0) sk0.remove(); c.appendChild(el("div", { clase: "vacio", texto: "No se pudo cargar el resumen. Intenta de nuevo." })); return; }
    var tabla = tablaGeneral(res[3], { kpi: kpi, tipo: tipo, col: col, app: af || "" }, refrescarRev); tarj.appendChild(tabla);
    // Filtros: etiqueta del cuadro + línea + subfiltro y «Más filtros»
    var act = filtrosActivos(), lN = null, sN = null;
    if (sub) { sN = subsDe(R, kpi, lin).filter(function (x) { return x[0] === sub; })[0]; }
    var migas = [KPIS.filter(function (x) { return x[0] === kpi; })[0][1]].concat(tipo ? [tipo === "error" ? "Errores" : tipo === "azar" ? "Azar" : "Pop-ups"] : [], col ? [({ verde: "Verdes", amarillo: "Amarillos", rojo: "Rojos" })[col]] : []).join(" › ");
    var quitar = function () { F["f-tipo"] = ""; F["f-col"] = ""; F["f-lin"] = ""; F["f-sub"] = ""; pag.errores = pag.ofertas = 1; refrescarRev(); };
    // Lista según lo tocado en la tabla: exactamente lo que cuenta, por páginas (errores y hechas de 100, lecturas de la IA de 50).
    var items = [], estadoE = kpi === "pre_si" ? null : kpi, quien = kpi === "rev" && lin === "error" && sub ? sub : null;
    var fuentes = [];
    var fuente = function (fn, args, lim, campo) { fuentes.push({ fn: fn, args: args, lim: lim, campo: campo, filas: [], mas: true }); };
    if (tipo !== "pop" && tipo !== "azar" && estadoE) fuente("admin_errores_lista", { p_estado: estadoE, p_quien: quien, p_limite: 100, p_version: vf, p_app: af }, 100, "filas");
    var tiposCola = tipo === "azar" ? (kpi === "pre_si" ? [] : ["mu"]) : kpi === "pend" ? (tipo === "pop" ? ["no"] : ["no", "mu"]) : kpi === "pre_si" ? ["si"] : (tipo === "pop" ? ["no", "si"] : ["no", "si", "mu"]);
    if (kpi !== "rev" && tipo !== "error" && tiposCola.length) fuente("admin_prerevision_cola", { p_tipos: tiposCola, p_niveles: col ? [col] : [], p_apps: af ? [af] : [], p_version: vf || null, p_limite: 50 }, 50, "items");
    if ((kpi === "rev" || kpi === "todo") && tipo !== "error") fuente("admin_capturas_revisadas", { p_nivel: col || null, p_resultado: kpi === "rev" && lin && sub ? sub : null, p_limite: 100, p_version: vf, p_app: af }, 100, "items");
    var traerPagina = function (f, usar) {
      var args = Object.assign({}, f.args, f.filas.length ? { p_desde: f.filas.length } : {});
      return pedirRev(usar, f.fn, args).then(function (r) {
        if (!r || r.error) return false;
        var l = r[f.campo] || []; f.filas = f.filas.concat(l); f.mas = l.length === f.lim; return true;
      });
    };
    var pedir = [Promise.all(fuentes.map(function (f) { return traerPagina(f, usarCache); }))];
    var verDup = F["f-dup"] === "1" && kpi === "todo" && !hayF, rg = rango();
    pedir.push(verDup ? pedirRev(usarCache, "admin_ofertas", { desde: rg.desde, hasta: rg.hasta, app: af, version: vf, resultado: "duplicada", estado_veredicto: null, pagina: 1, por_pagina: 50 }) : Promise.resolve(null));
    var got = await Promise.all(pedir);
    var lecturas = got[1] ? (got[1].filas || []).map(itemLectura) : [];
    var filtroApp = function (x) { var a = String(x.app).toLowerCase(); return (!vf || x.version === vf) && (af ? a === af : a === "uber" || a === "didi"); };
    var filtroNivel = function (x) { return col ? x.nivel === col : ["verde", "amarillo", "rojo"].indexOf(x.nivel) >= 0; };
    // V3.67: en Azar solo la muestra; en los colores, sin la muestra (también entre las ya revisadas).
    var filtroAzar = function (f, x) { if (f.fn === "admin_errores_lista") return true; return tipo === "azar" ? !!x.muestra : tipo === "pop" ? !x.muestra : true; };
    var desdeF = F.desde ? new Date(F.desde).getTime() : null, hastaF = F.hasta ? new Date(F.hasta).getTime() + 864e5 : null;
    function armar() {
      var l = lecturas.slice(), vistos = {};
      fuentes.forEach(function (f) {
        f.filas.filter(filtroApp).filter(filtroNivel).filter(function (x) { return filtroAzar(f, x); }).forEach(function (x) {
          var it;
          if (f.fn === "admin_errores_lista") it = itemError(x);
          else {
            it = itemCaptura(x);
            // Revisar y Revisadas: abre la calificación en ese caso y sigue con los del mismo filtro.
            if (f.fn === "admin_prerevision_cola" && x.nombre) it.abrir = function () {
              // V3.55: sigue con todas las del número marcado (no solo las del mismo tipo que esta).
              FT = { tipo: {}, color: {}, app: {} }; tiposDeKpiT(kpi, tipo).forEach(function (k) { FT.tipo[k] = true; }); FT.tipo[x.muestra ? "pre_mu" : x.prerev && x.prerev.coincide ? "pre_si" : "pre_no"] = true; if (col) FT.color[col] = true; if (af) FT.app[af] = true;
              capturaObjItem = x; revNivel = "pre_f"; revApp = af || ""; ir("revisar", "capturas");
            };
          }
          if (vistos[it.tipo + it.id]) return; vistos[it.tipo + it.id] = true; l.push(it);
        });
      });
      l = l.filter(function (it) { return aplicaSub(it, kpi, lin, sub); });
      if (desdeF || hastaF) l = l.filter(function (it) { var t = new Date(it.creado).getTime(); return (!desdeF || t >= desdeF) && (!hastaF || t < hastaF); });
      return l.sort(function (x, y) { return String(y.creado).localeCompare(String(x.creado)); });
    }
    items = armar();
    dirCola = 1; colaErrores = items.filter(function (x) { return x.tipo === "error"; }).map(function (x) { return Number(x.id); }); guardarCola();
    // «Empezar por el más viejo»: abre el más viejo sin revisar y, al decidir, sigue hacia los más nuevos (solo errores sin revisar).
    empezarAbrir = items.length ? function () {
      var v = items.filter(function (x) { return !x.ok; }), viejo = v[v.length - 1] || items[items.length - 1];
      if (viejo.tipo === "error") { dirCola = -1; colaErrores = v.filter(function (x) { return x.tipo === "error"; }).map(function (x) { return Number(x.id); }); guardarCola(); }
      viejo.abrir(); } : null;
    if (autoEmpezar) { autoEmpezar = false; if (empezarAbrir) { empezarAbrir(); return; } }
    // V3.53 (Eduardo, 21 dic 2026): botón fijo «Revisar» abajo de la tabla. Revisa una por una solo lo del número marcado.
    guardarSig(null); guardarMarca(abierto ? { kpi: kpi, tipo: tipo, col: col, app: af || "" } : null);
    var errSel = items.filter(function (x) { return x.tipo === "error"; }), capSel = items.filter(function (x) { return x.tipo === "captura" && !x.ok; });
    var capFT = null;
    if (kpi !== "rev" && tipo !== "error" && capSel.length) {
      capFT = { tipo: {}, color: {}, app: {} };
      tiposDeKpiT(kpi, tipo).forEach(function (k) { capFT.tipo[k] = true; });
      if (col) capFT.color[col] = true; if (af) capFT.app[af] = true;
    }
    var puedeRev = abierto && (errSel.length > 0 || !!capFT);
    tarj.appendChild(el("button", { type: "button", id: "tg-revisar", clase: "primario tg-revisar", disabled: puedeRev ? null : "",
      "aria-label": puedeRev ? "Revisar una por una las " + tabla.contar(kpi, tipo, col, af || "") + " marcadas" : "Revisar: primero toca un número de la tabla",
      title: puedeRev ? "" : "Primero toca un número de la tabla", texto: "Revisar",
      onclick: function () {
        if (errSel.length) {
          dirCola = 1; colaErrores = errSel.map(function (x) { return Number(x.id); }); guardarCola();
          guardarSig(capFT ? { ft: capFT, app: af || "", cola: colaErrores.slice() } : null);
          ir("revisar", String(errSel[0].id));
        } else if (capFT) abrirCapturasFT(capFT, af);
      } }));
    var sk = c.querySelector(".skeleton"); if (sk) sk.remove();
    filtroRestaurado = false; // V3.14: sin avisos ni etiquetas de filtros sobre la lista
    var lista = el("div", { clase: "lista-v", id: "lista-v" });
    // V3.36: la lista muestra como máximo 50 filas; «Cargar 50 más» agrega las siguientes debajo (primero las ya traídas, luego pide más).
    var PAGINA_LISTA = 50, visibles = PAGINA_LISTA;
    var masBtn = el("button", { type: "button", id: "cargar-mas", clase: "primario", texto: "Cargar " + PAGINA_LISTA + " más", onclick: async function () {
      visibles += PAGINA_LISTA;
      if (items.length < visibles && fuentes.some(function (f) { return f.mas; })) {
        masBtn.disabled = true;
        var ok = await Promise.all(fuentes.filter(function (f) { return f.mas; }).map(function (f) { return traerPagina(f, false); }));
        masBtn.disabled = false;
        if (ok.indexOf(false) >= 0) toast("No se pudo cargar. Intenta de nuevo.");
        items = armar(); colaErrores = items.filter(function (x) { return x.tipo === "error"; }).map(function (x) { return Number(x.id); }); guardarCola();
      }
      dibujar();
    } });
    function dibujar() {
    var total = verDup ? undefined : tabla.contar(kpi, tipo, col, af || ""), quedan = fuentes.some(function (f) { return f.mas; });
    var vistas = items.slice(0, visibles);
    masBtn.hidden = !(items.length > visibles || (quedan && (total === undefined || items.length < total)));
    lista.textContent = "";
    if (!items.length) {
      var ok0 = kpi === "pend";   // con Pendientes, no ver casos es buena noticia, no un fallo
      lista.appendChild(el("div", { clase: "vacio-v" }, [el("b", { texto: ok0 ? (hayF ? "Todo al día con este filtro" : "Todo al día") : "Sin casos con estos filtros" }),
        el("span", { texto: ok0 ? (hayF || act.length ? "No hay nada pendiente con este filtro." : "Todo lo que llegó ya está revisado.") : "Prueba quitando un filtro." }),
        ok0 && !hayF && !act.length ? null : el("button", { type: "button", id: "quitar-filtros", clase: "primario", texto: ok0 ? "Ver todos los pendientes" : "Quitar filtros", onclick: function () { F = { "f-kpi": kpi }; pag.errores = pag.ofertas = 1; pintar(); } })]));
    }
    pintarFilas(lista, vistas);
    }
    dibujar();
    c.appendChild(lista); c.appendChild(masBtn);
    dosCols(c, lista, "rev-cols");
  }

  // ---------- 04 Versiones ----------
  var elegidas = {};
  var MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  function corto(f) { if (!f) return "—"; var d = new Date(f); return isNaN(d) ? String(f).slice(0, 10) : d.getUTCDate() + " " + MESES[d.getUTCMonth()]; }
  function tasa(x, y) { return y ? x / y : null; }
  function calidadV(v) { return tasa(v.coinciden, v.con_referencia); }
  var FILAS_CMP = [
    ["Acierto (persona)", function (v) { return calidadV(v); }, function (v) { return v.con_referencia >= 30; }, "mayor", function (v) { return v.con_referencia ? pct(calidadV(v)) : "sin ref."; }, function (v) { return "n=" + v.con_referencia; }],
    ["Falla al procesar", function (v) { return tasa(v.errores_proceso, v.lecturas); }, function (v) { return v.lecturas >= 30; }, "menor", function (v) { return pct(tasa(v.errores_proceso, v.lecturas)); }, null],
    ["Falla del lector", function (v) { return tasa(v.errores_lector, v.lecturas); }, function (v) { return v.lecturas >= 30; }, "menor", function (v) { return pct(tasa(v.errores_lector, v.lecturas)); }, null],
    ["Pop-up típico (ms)", function (v) { return v.ms_popup_p50; }, null, null, function (v) { return txt(v.ms_popup_p50); }, null],
    ["Revisados por persona", function (v) { return v.con_referencia; }, null, null, function (v) { return txt(v.con_referencia); }, null]];
  // Tabla lado a lado. Solo se resalta la mejor y la peor si todas las versiones tienen muestra suficiente (n ≥ 30).
  function tablaComparar(sel) {
    var cab = [el("div", { clase: "vc-h" })].concat(sel.map(function (v) { return el("div", { clase: "vc-h", texto: v.version }); }));
    var celdas = [];
    FILAS_CMP.forEach(function (f) {
      var vals = sel.map(f[1]), ok = f[2] && sel.every(f[2]) && vals.every(function (x) { return x !== null && x !== undefined; });
      var mejor = null, peor = null;
      if (ok && f[3]) { var mx = Math.max.apply(null, vals), mn = Math.min.apply(null, vals); if (mx - mn >= 0.02) { mejor = f[3] === "mayor" ? mx : mn; peor = f[3] === "mayor" ? mn : mx; } }
      celdas.push(el("div", { clase: "vc-l", texto: f[0] }));
      sel.forEach(function (v, k) {
        var cls = "vc-v" + (mejor !== null && vals[k] === mejor ? " mejor" : mejor !== null && vals[k] === peor ? " peor" : "");
        celdas.push(el("div", { clase: cls }, [f[4](v), f[5] ? el("small", { texto: f[5](v) }) : null]));
      });
    });
    var g = el("div", { clase: "vcomp", role: "table", "aria-label": "Comparar versiones" }, cab.concat(celdas));
    g.style.gridTemplateColumns = "1.2fr " + sel.map(function () { return "1fr"; }).join(" ");
    return g;
  }
  function tarjetaVersion(v, onCambio) {
    var q = v.con_referencia ? calidadV(v) : null, on = !!elegidas[v.version];
    return el("button", { type: "button", clase: "version-fila" + (on ? " sel" : ""), "data-version": v.version, "aria-pressed": String(on), "aria-label": "Comparar versión " + v.version,
      onclick: function () { elegidas[v.version] = !elegidas[v.version]; onCambio(); } }, [
      el("span", { clase: "cb", "aria-hidden": "true", texto: on ? "✓" : "" }),
      el("span", { clase: "caso-tx" }, [el("b", { clase: "mono", texto: v.version }),
        el("small", { texto: Number(v.lecturas || 0).toLocaleString("en-US") + " lecturas · desde " + corto(v.primera) + (v.con_referencia < 30 ? " · pocos casos revisados (" + v.con_referencia + ")" : "") })]),
      el("span", { clase: "der mono" + (q === null || v.con_referencia < 30 ? " gris" : ""), texto: q === null ? "—" : pct(q) })]);
  }
  async function versiones(c) {
    c.appendChild(bloqueArreglos());
    var hueco = el("div", { id: "hueco-eficiencia" }); c.appendChild(hueco); // V1.8: no espera a admin_versiones
    var r0 = rango(); llamar("admin_resumen_hora", { desde: r0.desde, hasta: r0.hasta }, true).then(function (x) { var b = x && !x.error ? bloqueEficiencia(x) : null; if (b) hueco.appendChild(b); }).catch(function () { /* sin bloque */ });
    skeleton(c);
    var r = rango(), rs = await Promise.all([llamar("admin_versiones", { desde: r.desde, hasta: r.hasta }, true), cargarCalidad(r), llamar("admin_dispositivos_version", null, true)]), d = rs[0], dd = rs[2];
    var sk = c.querySelector(".skeleton"); if (sk) sk.remove();
    if (!d) return;
    var vs = conCalidad(d.versiones || [], rs[1]).slice().sort(function (x, y) { return String(y.primera || "").localeCompare(String(x.primera || "")); });
    if (!vs.length) { c.appendChild(el("div", { clase: "vacio", texto: "Sin versiones en este periodo." })); return; }
    var panel = el("section", { id: "comparacion", clase: "panel-cmp", "aria-live": "polite" });
    var lista = el("div", { clase: "error-lista", id: "versiones-lista" });
    function pintarTodo() {
      var sel = vs.filter(function (v) { return elegidas[v.version]; }), manual = sel.length >= 2;
      var usar = manual ? sel.slice(0, 3) : vs.slice(0, 2);
      panel.textContent = "";
      if (usar.length < 2) { panel.appendChild(el("div", { clase: "vacio", texto: "Hace falta más de una versión para poder comparar." })); }
      else {
        panel.appendChild(el("div", { clase: "h-fila" }, [el("h2", { texto: manual ? "Comparando " + usar.length + " versiones" : "La nueva contra la anterior" }),
          manual ? el("button", { type: "button", id: "quitar-cmp", texto: "Quitar", onclick: function () { elegidas = {}; pintarTodo(); } }) : el("span", { clase: "detalle", texto: usar[0].version + " · " + usar[1].version })]));
        var cortas = usar.filter(function (v) { return v.con_referencia < 30; });
        panel.appendChild(el("div", { id: "aviso-comparacion", clase: cortas.length ? "aviso-cmp" : "detalle",
          texto: cortas.length ? cortas.map(function (v) { return "La " + v.version + " tiene solo " + v.con_referencia + " casos revisados por una persona (< 30): no se puede declarar mejora ni regresión."; }).join(" ")
            : "Todas las versiones tienen 30 casos o más revisados por una persona. Aun así, los casos no son los mismos en cada versión: confirma la cobertura antes de concluir." }));
        panel.appendChild(tablaComparar(usar));
        if (manual && sel.length > 3) panel.appendChild(el("div", { clase: "detalle", texto: "Se comparan las 3 primeras versiones marcadas." }));
      }
      lista.textContent = "";
      vs.forEach(function (v) { lista.appendChild(tarjetaVersion(v, pintarTodo)); });
    }
    pintarTodo();
    c.appendChild(el("div", { clase: "ver-layout" }, [el("div", {}, [el("div", { clase: "h-fila" }, [el("h2", { texto: "Marca hasta 3 para comparar" }), el("span", { clase: "detalle", texto: vs.length + " versiones" })]), lista]), panel]));
    if (d.nota_comparacion) c.appendChild(el("div", { clase: "detalle", texto: d.nota_comparacion }));
    seccionDispositivos(c, dd);
  }
  // Dispositivos por versión (SQL 014): la versión más reciente que mandó cada teléfono en los últimos 14 días.
  function seccionDispositivos(c, dd) {
    if (!dd || !(dd.filas || []).length) return;
    var filas = dd.filas, maxV = filas.reduce(function (m, x) { return versionNum(x.version) > versionNum(m) ? x.version : m; }, filas[0].version);
    var nuevos = filas.filter(function (x) { return x.version === maxV; }), viejos = filas.filter(function (x) { return x.version !== maxV; });
    var activos = viejos.filter(function (x) { return Date.now() - new Date(x.ultima).getTime() < 864e5; });
    c.appendChild(el("h2", { texto: "Dispositivos por versión" }));
    c.appendChild(el("div", { clase: "tarjetas", id: "disp-version" }, [["En la " + maxV, nuevos.length], ["Con una anterior", viejos.length], ["Anteriores activos hoy", activos.length]].map(function (x) {
      return el("div", { clase: "tarjeta" }, [el("div", { clase: "detalle", texto: x[0] }), el("div", { clase: "valor", texto: String(x[1]) })]); })));
    if (viejos.length) c.appendChild(el("div", { clase: "lista-acc", id: "disp-viejos" }, viejos.map(function (x) {
      var h = haceCuanto(x.ultima);
      return el("div", { clase: "fila-cfg" }, [el("span", { clase: "acc-t" }, [el("b", { texto: x.telefono + (x.android ? " · Android " + x.android : "") }), el("small", { texto: "Código " + x.codigo + " · " + h[0] })]), el("span", { clase: "der mono", texto: x.version })]); })));
    c.appendChild(el("div", { clase: "detalle", texto: "Últimos " + (dd.dias || 14) + " días, un renglón por teléfono. Solo cuenta teléfonos que han mandado lecturas; el número exacto de instalaciones está en Google Play Console." }));
  }

  // ---------- 05 Conductores y dispositivos ----------
  var tabEq = "conductores", ordenEq = "errores";
  function haceCuanto(f) {
    if (!f) return ["sin actividad", "nd"];
    var d = new Date(f); if (isNaN(d)) return [String(f).slice(0, 16), "nd"];
    var dias = Math.floor((Date.now() - d.getTime()) / 864e5), hh = ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2);
    return [dias < 1 ? "hoy " + hh : dias === 1 ? "ayer " + hh : "hace " + dias + " días", dias >= 3 ? "aviso" : "ok", dias];
  }
  function ordenarEq(arr, tasaFn, sufFn) {
    var c = arr.slice();
    if (ordenEq === "lecturas") c.sort(function (x, y) { return y.lecturas - x.lecturas; });
    else if (ordenEq === "inactivos") c.sort(function (x, y) { return String(x.ultima || "").localeCompare(String(y.ultima || "")); });
    else c.sort(function (x, y) { var sx = sufFn(x) ? 1 : 0, sy = sufFn(y) ? 1 : 0; if (sx !== sy) return sy - sx; return (tasaFn(y) || 0) - (tasaFn(x) || 0); });
    return c;
  }
  function tarjetaEq(titulo, sub, x, t, hot, suficiente) {
    var act = haceCuanto(x.ultima), tono = !suficiente ? "nd" : t > 0.05 ? "mal" : t > 0.025 ? "aviso" : "ok";
    var barra = el("i"); barra.style.width = Math.min(100, (t || 0) / 0.12 * 100) + "%";
    var props = { clase: "eq-fila " + tono + (suficiente ? "" : " chica") + (hot ? " hot" : "") };
    return el("div", props, [
      el("span", { clase: "caso-tx" }, [el("b", { clase: "mono", texto: titulo }),
        el("small", { texto: (sub ? sub + " · " : "") + act[0] + " · " + Number(x.lecturas || 0).toLocaleString("en-US") + " lecturas" }),
        suficiente ? el("span", { clase: "mini-b" }, [barra]) : el("small", { texto: "Muy pocas lecturas para comparar" })]),
      el("span", { clase: "eq-tasa" }, [suficiente && t !== null ? pct(t) : "—", el("small", { texto: "errores" })])]);
  }
  async function dispositivos(c) {
    skeleton(c);
    var r = rango(), d = await llamar("admin_dispositivos", { desde: r.desde, hasta: r.hasta }, true);
    var sk = c.querySelector(".skeleton"); if (sk) sk.remove();
    if (!d) return;
    var q = buscarEq.trim().toLowerCase();
    function coincide(x) { return !q || [x.conductor, x.nombre, x.telefono, x.android].some(function (v) { return v !== null && v !== undefined && String(v).toLowerCase().indexOf(q) >= 0; }); }
    var disp = (d.dispositivos || []).filter(coincide), cond = (d.conductores || []).filter(coincide);
    if (q) {
      c.appendChild(el("div", { clase: "fila filtro-busqueda", id: "filtro-busqueda" }, [el("span", { texto: "Buscando «" + buscarEq.trim() + "»: " + cond.length + " conductores y " + disp.length + " dispositivos" }),
        el("button", { type: "button", texto: "Quitar", onclick: function () { buscarEq = ""; pintar(); } })]));
      if (!cond.length && disp.length) tabEq = "dispositivos"; else if (cond.length) tabEq = "conductores";
    }
    function suf(x) { return x.muestra_suficiente === undefined ? x.lecturas >= 30 : !!x.muestra_suficiente; }
    function tD(x) { return x.lecturas ? x.errores / x.lecturas : null; }
    function tC(x) { return x.lecturas ? x.errores / x.lecturas : null; }
    function sufC(x) { return x.lecturas >= 30; }
    var cuerpo = el("div", { clase: "equipos-cuerpo" });
    function pintarEq() {
      cuerpo.textContent = "";
      var tabs = el("div", { clase: "tabs2", role: "group", "aria-label": "Equipos" }, [["conductores", "Conductores " + cond.length], ["dispositivos", "Dispositivos " + disp.length]].map(function (t) {
        return el("button", { type: "button", id: "tab-" + t[0], "aria-pressed": String(tabEq === t[0]), texto: t[1], onclick: function () { tabEq = t[0]; pintarEq(); } }); }));
      cuerpo.appendChild(tabs);
      cuerpo.appendChild(el("div", { clase: "chips", role: "group", "aria-label": "Orden" }, [["errores", "Más errores"], ["lecturas", "Más lecturas"], ["inactivos", "Sin actividad"]].map(function (o) {
        return el("button", { type: "button", clase: "chip", "aria-pressed": String(ordenEq === o[0]), texto: o[1], onclick: function () { ordenEq = o[0]; pintarEq(); } }); })));
      // Dispositivos
      var pd = el("section", { clase: "panel-eq" + (tabEq === "dispositivos" ? " activo" : ""), id: "panel-dispositivos", "aria-label": "Dispositivos" });
      pd.appendChild(el("h2", { texto: "Dispositivos" }));
      var ss = disp.filter(suf), maxD = ss.length ? Math.max.apply(null, ss.map(function (x) { return tD(x) || 0; })) : 0;
      var vig = ss.filter(function (x) { return (tD(x) || 0) === maxD && maxD > 0; })[0];
      if (vig) {
        var resto = ss.filter(function (x) { return x !== vig; }), lr = resto.reduce(function (s, x) { return s + x.lecturas; }, 0), er = resto.reduce(function (s, x) { return s + x.errores; }, 0);
        var base = lr ? er / lr : null, veces = base ? tD(vig) / base : null;
        if (veces === null || veces >= 1.5) pd.appendChild(el("div", { clase: "aviso-cmp", id: "vigilar", texto: vig.telefono + " (Android " + txt(vig.android) + ") tiene " + pct(tD(vig)) + " de errores con " + vig.lecturas + " lecturas" + (veces ? ", " + veces.toFixed(1).replace(".0", "") + " veces el resto." : ".") }));
      }
      pd.appendChild(el("div", { clase: "equipo-lista" }, ordenarEq(disp, tD, suf).map(function (x) {
        var hot = suf(x) && tD(x) === maxD && maxD > 0;
        return tarjetaEq(txt(x.telefono), "Android " + txt(x.android), x, tD(x), hot, suf(x)); })));
      if (!disp.length) pd.appendChild(el("div", { clase: "vacio", texto: "Sin dispositivos en este periodo." }));
      cuerpo.appendChild(pd);
      // Conductores
      var pc = el("section", { clase: "panel-eq" + (tabEq === "conductores" ? " activo" : ""), id: "panel-conductores", "aria-label": "Conductores" });
      pc.appendChild(el("div", { clase: "h-fila" }, [el("h2", { texto: "Conductores" }), el("span", { clase: "detalle", texto: "nombre de su cuenta de Google" })]));
      var sc = cond.filter(sufC), maxC = sc.length ? Math.max.apply(null, sc.map(function (x) { return tC(x) || 0; })) : 0;
      pc.appendChild(el("div", { clase: "equipo-lista" }, ordenarEq(cond, tC, sufC).map(function (x) {
        var hot = sufC(x) && tC(x) === maxC && maxC > 0;
        return tarjetaEq(x.nombre ? x.nombre : txt(x.conductor), x.nombre ? x.conductor : null, x, tC(x), hot, sufC(x)); })));
      if (!cond.length) pc.appendChild(el("div", { clase: "vacio", texto: "Sin conductores en este periodo." }));
      cuerpo.appendChild(pc);
    }
    pintarEq();
    c.appendChild(cuerpo);
    c.appendChild(el("div", { clase: "detalle", texto: d.nota }));
  }

  // ---------- 06 Auditoría IA ----------
  var ETIQ = { http_402: "Sin saldo en DeepSeek", http_401: "Clave de la IA rechazada", http_403: "Acceso de la IA rechazado", http_429: "Demasiadas peticiones a la IA", http_500: "Falla del servidor de la IA", http_502: "Falla del servidor de la IA", http_503: "IA no disponible", timeout: "Tardó demasiado", ninguno: "Ninguno acertó", ambos: "Los dos acertaron" };
  function legible(k) {
    var raw = String(k), e = ETIQ[raw.toLowerCase()]; if (e) return e;
    var s = raw.replace(/_/g, " ").replace(/\bacerto\b/gi, "acertó").replace(/^ia /i, "La IA ").replace(/^lector /i, "El lector ");
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
  function barraFila(nombre, n, max, color, gris) {
    var tr = el("div", { clase: "tr" }), i = el("i", { clase: gris ? "gr" : "" });
    i.style.width = (max ? Math.max(3, n / max * 100) : 0) + "%"; if (color) i.style.background = color; tr.appendChild(i);
    return [tr, i];
  }
  function listaBarras(obj, vacio, colorDe) {
    var ks = Object.keys(obj || {}).sort(function (x, y) { return obj[y] - obj[x]; });
    if (!ks.length) return el("div", { clase: "vacio", texto: vacio });
    var max = obj[ks[0]];
    return el("div", { clase: "lista-barras" }, ks.map(function (k) {
      var b = barraFila(k, obj[k], max, colorDe ? colorDe(k) : null, false);
      return el("div", { clase: "fila-barra" }, [el("span", { texto: legible(k) }), b[0], el("b", { clase: "n", texto: String(obj[k]) })]); }));
  }
  async function ia(c) {
    skeleton(c);
    var r = rango(), rs = await Promise.all([llamar("admin_ia", { desde: r.desde, hasta: r.hasta }, true), cargarCalidad(r)]), d = rs[0], T = rs[1] ? totalesCal(rs[1], verG) : null;
    var ie = null; try { var rr = await cli.rpc("admin_ia_estado"); ie = rr && rr.data && !rr.data.error ? rr.data : null; } catch (x) { ie = null; }
    var sk = c.querySelector(".skeleton"); if (sk) sk.remove();
    if (!d) return;
    var NOM = { lector: "Lector", revision_ia: "IA de revisión", vision: "IA con imagen", texto: "IA de texto" };
    // 1 · Quién acierta contra una persona
    var comps = T && T.rev + T.eDec ? compsCal(T) : d.componentes || [], cortas = comps.filter(function (x) { return x.n < 30; });
    c.appendChild(el("div", { clase: "h-fila sec-v3" }, [el("h2", { texto: "Quién acierta contra una persona" }), el("span", { clase: "detalle", texto: T && T.rev + T.eDec ? (T.rev + T.eDec) + " revisadas" : txt(d.con_referencia_humana) + " revisadas" })]));
    c.appendChild(el("div", { clase: "caja-v3", id: "ia-componentes" }, comps.length ? comps.map(function (x) {
      var q = x.n ? x.coinciden / x.n : null, b = el("i"); b.style.width = (q === null ? 0 : q * 100) + "%";
      return el("div", { clase: "vbar ancha " + claseAcierto(q, x.n) }, [el("span", {}, [(NOM[x.componente] || legible(x.componente)) + (x.modelo ? " · " + x.modelo : ""), el("small", { texto: "n=" + x.n })]), el("div", { clase: "p" }, [b]), el("b", { texto: q === null ? "—" : pct(q) })]);
    }).concat(cortas.length ? [el("div", { clase: "detalle nota-v", id: "aviso-muestra", texto: "En gris: menos de 30 casos revisados por una persona; todavía no se puede decir quién acierta más." })] : []).concat([el("div", { clase: "detalle nota-v", texto: "Verde: meta de 93 % o más. Estas barras cuentan también los errores que decidiste." })])
      : [el("div", { clase: "detalle", texto: "Sin referencia humana todavía." })]));
    // 2 · Acuerdo IA con el lector (barra apilada)
    var ac = d.acuerdo_ia_lector || {};
    if (ac.n) {
      var si = ac.coinciden / ac.n, a1 = el("i"), a2 = el("i"); a1.style.width = si * 100 + "%"; a1.style.background = "var(--verde)"; a2.style.width = (1 - si) * 100 + "%"; a2.style.background = "var(--amarillo)";
      c.appendChild(el("h2", { texto: "La IA y el lector" }));
      c.appendChild(el("div", { clase: "caja-v3", id: "ia-acuerdo" }, [el("div", { clase: "apilada", role: "img", "aria-label": "Coinciden " + pct(si) + ", no coinciden " + pct(1 - si) }, [a1, a2]),
        el("div", { clase: "ley" }, [el("div", {}, [el("span", { clase: "cuad v" }), "Coinciden", el("b", { texto: pct(si) })]), el("div", {}, [el("span", { clase: "cuad a" }), "No coinciden", el("b", { texto: pct(1 - si) })])]),
        el("div", { clase: "detalle nota-v", texto: ac.coinciden + " de " + ac.n + " casos. Que coincidan no quiere decir que acierten." })]));
    }
    // 3 · Dónde no coinciden y fallas, como listas
    function listaV3(obj, vacio, tono) {
      var ks = Object.keys(obj || {}).sort(function (x, y) { return obj[y] - obj[x]; });
      if (!ks.length) return el("div", { clase: "caja-v3 detalle", texto: vacio });
      return el("div", { clase: "lista-acc" }, ks.map(function (k) { return el("div", { clase: "fila-cfg" }, [el("span", { clase: "acc-t" }, [el("b", { texto: legible(k) })]), el("span", { clase: "der mono" + (tono ? " " + tono(k) : ""), texto: String(obj[k]) })]); }));
    }
    var totD = Object.keys(d.discrepancias || {}).reduce(function (s2, k) { return s2 + d.discrepancias[k]; }, 0);
    var corteIA; c.appendChild(corteIA = el("div", { clase: "h-fila sec-v3" }, [el("h2", { texto: "Dónde no coinciden" }), el("span", { clase: "detalle", texto: totD + " casos" })]));
    c.appendChild(listaV3(d.discrepancias, "Sin diferencias en el periodo."));
    var esSaldo = function (k) { return /402|saldo|credit/i.test(k); };
    var totF = Object.keys(d.fallas || {}).reduce(function (s2, k) { return s2 + d.fallas[k]; }, 0);
    c.appendChild(el("div", { clase: "h-fila sec-v3" }, [el("h2", { texto: "Fallas de la IA" }), el("span", { clase: "detalle", texto: totF + (totF === 1 ? " vez" : " veces") })]));
    c.appendChild(listaV3(d.fallas, "Sin fallas en el periodo.", function (k) { return esSaldo(k) ? "rojo-t" : "amarillo-t"; }));
    var saldo = Object.keys(d.fallas || {}).filter(esSaldo).reduce(function (s2, k) { return s2 + d.fallas[k]; }, 0);
    if (saldo) c.appendChild(el("div", { clase: "aviso-cmp", id: "aviso-saldo", texto: "La IA dejó de revisar " + saldo + (saldo === 1 ? " vez" : " veces") + " por falta de saldo. Recárgalo para que siga revisando." }));
    // 4 · Velocidad y estado
    var mv = ie && ie.modos ? ie.modos.vision : null, seg = function (ms) { return ms === null || ms === undefined ? "—" : (ms / 1000).toFixed(1) + " s"; };
    c.appendChild(el("h2", { texto: "Velocidad" }));
    c.appendChild(el("div", { clase: "lista-acc" }, [
      el("div", { clase: "fila-cfg", id: "espera-real" }, [el("span", { clase: "acc-t" }, [el("b", { texto: "Espera real del conductor" }), el("small", { texto: mv && mv.ms_total_p50 ? "Típico · los más lentos " + seg(mv.ms_total_p90) + " (7 días). Del teléfono al servidor, la IA y de vuelta." : "Sin mediciones desde el teléfono en los últimos 7 días" })]), el("span", { clase: "der mono", texto: mv ? seg(mv.ms_total_p50) : "—" })]),
      el("div", { clase: "fila-cfg" }, [el("span", { clase: "acc-t" }, [el("b", { texto: "Solo lo que tarda la IA" }), el("small", { texto: mv ? "Típico · los más lentos " + seg(mv.ms_ia_p90) + " (7 días). Dentro del servidor." : "Sin consultas en los últimos 7 días" })]), el("span", { clase: "der mono", texto: mv ? seg(mv.ms_ia_p50) : "—" })]),
      el("a", { href: "#ajustes", clase: "fila-cfg", onclick: function (ev) { ev.preventDefault(); ir("ajustes"); } }, [el("span", { clase: "acc-t" }, [el("b", { texto: "IA con imagen" }), el("small", { texto: "Encender o apagar en Ajustes" })]),
        el("span", { clase: "der", texto: ie ? (ie.vision ? "Encendida" : "Apagada") : "—" }), el("span", { clase: "chev", "aria-hidden": "true", texto: "›" })])]));
    c.appendChild(el("a", { href: "#errores", clase: "boton-enlace", id: "ia-revisar", texto: "Revisar los casos", onclick: function (ev) { ev.preventDefault(); ir("errores"); } }));
    if (d.nota) c.appendChild(el("div", { clase: "detalle nota-v", texto: d.nota }));
    dosCols(c, corteIA);
  }

  // ---------- 07 Configuración ----------
  function bytesLeg(n) { if (n === null || n === undefined) return "—"; n = Number(n); return n >= 1073741824 ? (n / 1073741824).toFixed(1) + " GB" : n >= 1048576 ? Math.round(n / 1048576) + " MB" : n >= 1024 ? Math.round(n / 1024) + " KB" : n + " B"; }
  var ICO_CFG = { "cfg-ia": "ia", "cfg-costos": "dinero", "cfg-costo-usuario": "personas", "cfg-almacenamiento": "disco", "cfg-alertas": "campana", "cfg-usuarios": "personas", "cfg-historial": "lista" };
  function grupoCfg(nombre) { var l = el("div", { clase: "lista-acc" }); return { nodo: el("section", { clase: "grupo-cfg" }, [el("div", { clase: "grupo-t", texto: nombre }), l]), l: l }; }
  function acordeon(id, titulo, sub, cifra, hijos, abierto) {
    var d = el("details", { clase: "acc", id: id }, [el("summary", {}, [ICO_CFG[id] ? el("span", { clase: "ic-aj" }, [icono(ICO_CFG[id])]) : null, el("span", { clase: "acc-t" }, [el("b", { texto: titulo }), el("small", { texto: sub })]), el("span", { clase: "acc-cifra", texto: cifra })])].concat([el("div", { clase: "acc-cuerpo" }, hijos)]));
    if (abierto) d.open = true; return d;
  }
  function filaKV(t, v, tono) { return el("div", { clase: "kv-fila" }, [el("span", { texto: t }), el("b", { clase: tono || "", texto: txt(v) })]); }
  // Confirmación de una acción con efecto en los teléfonos: dice qué va a pasar y pide una decisión clara.
  function hojaConfirmar(titulo, texto, textoSi, onSi) {
    var viejo = document.getElementById("hoja-conf"); if (viejo) viejo.remove();
    function cerrar() { h.remove(); }
    var si = el("button", { type: "button", id: "conf-si", clase: "primario", texto: textoSi, onclick: async function () { si.disabled = true; si.textContent = "Guardando…"; var ok = await onSi(); if (ok) cerrar(); else { si.disabled = false; si.textContent = textoSi; } } });
    var h = el("div", { id: "hoja-conf", role: "dialog", "aria-modal": "true", "aria-label": titulo, onkeydown: function (ev) { if (ev.key === "Escape") cerrar(); } }, [
      el("div", { clase: "velo", onclick: cerrar }),
      el("div", { clase: "panel-hoja" }, [el("div", { clase: "asa", "aria-hidden": "true" }), el("h2", { texto: titulo }), el("p", { texto: texto }), si,
        el("button", { type: "button", id: "conf-no", texto: "Cancelar", onclick: cerrar })])]);
    document.body.appendChild(h); h.querySelector("#conf-no").focus();
  }
  // Supuestos de la cuenta «cuánto te queda»: se pueden cambiar y se recuerdan en este navegador.
  function supuestos() {
    var sp = { ingreso: 99, cambio: 18.5 };
    try { var g = JSON.parse(localStorage.getItem("checa-supuestos") || "null"); if (g && g.ingreso > 0 && g.cambio > 0) sp = { ingreso: Number(g.ingreso), cambio: Number(g.cambio) }; } catch (x) { /* sin almacenamiento */ }
    return sp;
  }
  function editorSupuestos(ingreso, cambio) {
    var inI = el("input", { id: "sp-ingreso", inputmode: "decimal", autocomplete: "off", value: String(ingreso) }), inC = el("input", { id: "sp-cambio", inputmode: "decimal", autocomplete: "off", value: String(cambio) });
    var err = el("div", { clase: "aviso-cmp", hidden: "" });
    return el("details", { clase: "sub", id: "sp-editor" }, [el("summary", { texto: "Cambiar la cuenta" }), el("div", { clase: "campos-v" }, [
      el("label", { clase: "campo-v" }, [el("span", { texto: "Te queda por usuario ($ al mes)" }), inI]), el("label", { clase: "campo-v" }, [el("span", { texto: "Pesos por dólar" }), inC])]), err,
      el("button", { type: "button", id: "sp-guardar", texto: "Guardar", onclick: function () {
        var i = parseFloat(inI.value.replace(",", ".")), k = parseFloat(inC.value.replace(",", "."));
        if (!(i > 0 && k > 0)) { err.textContent = "Escribe números mayores que cero."; err.hidden = false; return; }
        try { localStorage.setItem("checa-supuestos", JSON.stringify({ ingreso: i, cambio: k })); } catch (x) { err.textContent = "Este navegador no deja guardar el cambio."; err.hidden = false; return; }
        pintar(); } }),
      el("div", { clase: "detalle", texto: "Se guarda solo en este navegador." })]);
  }
  async function config(c) {
    skeleton(c);
    var r = rango(), rsC = await Promise.all([llamar("admin_config"), llamar("admin_costos", { desde: r.desde, hasta: r.hasta }, true), llamar("admin_costo_usuarios", { desde: r.desde, hasta: r.hasta }, true), llamar("admin_bitacora", { pagina: 1 }, true)]), g = rsC[0], k = rsC[1], cu = rsC[2], b = rsC[3];
    var sk = c.querySelector(".skeleton"); if (sk) sk.remove();
    var ie = null; try { var rr = await cli.rpc("admin_ia_estado"); ie = rr && rr.data && !rr.data.error ? rr.data : null; } catch (x) { ie = null; }
    var ancho = !!(window.matchMedia && matchMedia("(min-width:761px)").matches);
    var cont = el("div", { clase: "config-cols" }), izq = el("div", { clase: "config-col" }), der = el("div", { clase: "config-col" });
    var gGasto = grupoCfg("Gasto"), gIA = grupoCfg("IA y alertas"), gDatos = grupoCfg("Personas y datos"), gCuenta = grupoCfg("Cuenta");
    izq.appendChild(gGasto.nodo); izq.appendChild(gIA.nodo); der.appendChild(gDatos.nodo); der.appendChild(gCuenta.nodo);
    // 0 · IA con imagen: interruptores remotos y cuánto tarda en contestar
    if (ie) {
      var seg = function (ms) { return ms === null || ms === undefined ? "—" : (ms / 1000).toFixed(1) + " s"; };
      var esRev = !!(yo && yo.rol === "revisor");
      var interruptor = function (que, titulo, detalle, activo) {
        var consecuencia = que === "vision"
          ? (activo ? "Los teléfonos dejarán de pedirle a la IA que mire la imagen de la oferta y seguirán solo con su lector. Tarda unos 30 segundos en llegar a todos." : "Los teléfonos volverán a pedirle a la IA que mire la imagen de la oferta. Cada consulta tiene costo. Tarda unos 30 segundos en llegar a todos.")
          : (activo ? "Los teléfonos sin imagen usarán solo su lector. Tarda unos 30 segundos en llegar a todos." : "Los teléfonos sin imagen volverán a consultar a la IA de texto. Cada consulta tiene costo. Tarda unos 30 segundos en llegar a todos.");
        var btn = el("button", { type: "button", id: "ia-sw-" + que, clase: "ia-sw", "aria-pressed": String(activo), disabled: esRev ? null : "", texto: activo ? "Encendida · Apagar" : "Apagada · Encender", onclick: function () {
          hojaConfirmar((activo ? "¿Apagar " : "¿Encender ") + (que === "vision" ? "la IA con imagen" : "la IA de texto") + "?", consecuencia, activo ? "Sí, apagar" : "Sí, encender", async function () {
            var r = await llamar("admin_ia_interruptor", { p_que: que, p_activo: !activo }); if (r && r.ok) { pintar(); return true; } return false; }); } });
        return el("div", { clase: "ia-fila" }, [el("div", {}, [el("b", { texto: titulo }), el("div", { clase: "detalle", texto: detalle }), esRev ? null : el("div", { clase: "detalle", texto: textoSinPermiso("Solo un revisor puede cambiarlo. Tu rol es de solo lectura.") })]), btn]);
      };
      var modo = function (m, nombre) {
        var d = (ie.modos || {})[m];
        if (!d) return el("div", { clase: "detalle", texto: nombre + ": sin consultas en los últimos 7 días." });
        return el("div", { clase: "ia-modo" }, [el("b", { texto: nombre + " · " + d.n + " consultas (7 días)" }),
          filaKV("Tarda en contestar (típico · los más lentos)", seg(d.ms_ia_p50) + " · " + seg(d.ms_ia_p90)),
          filaKV("Tiempo total vista desde el teléfono (típico · los más lentos)", seg(d.ms_total_p50) + " · " + seg(d.ms_total_p90)),
          filaKV("Con error · sin saldo", d.errores + " · " + d.sin_saldo), filaKV("Costo", "$" + Number(d.costo_usd || 0).toFixed(4) + " USD")]);
      };
      gIA.l.appendChild(acordeon("cfg-ia", "IA con imagen", "encender, apagar y tiempos", ie.vision ? "ON" : "OFF", [
        interruptor("vision", "La IA ve la imagen de la oferta", "Si se apaga, el teléfono sigue solo con su lector.", !!ie.vision),
        interruptor("texto", "IA de texto (la de antes)", "Se usa en teléfonos sin imagen. Apagada, esos teléfonos usan solo su lector.", !!ie.texto),
        modo("vision", "Con imagen"), modo("texto", "De texto"),
        el("div", { clase: "detalle", texto: "Los cambios tardan hasta 30 segundos en llegar a los teléfonos. Último cambio: " + (ie.actualizado ? fechaHora(ie.actualizado) : "—") + (ie.por ? " por " + ie.por : "") + "." })], true));
    }
    // 1 · Costo de la IA
    if (k) {
      var total = (k.por_modelo || []).reduce(function (s, x) { return s + Number(x.usd || 0); }, 0), tok = function (n) { return n === null || n === undefined ? "—" : n >= 1e6 ? (n / 1e6).toFixed(1) + " M" : String(n); };
      var ti = (k.por_modelo || []).reduce(function (s, x) { return s + Number(x.tokens_entrada || 0); }, 0), ts = (k.por_modelo || []).reduce(function (s, x) { return s + Number(x.tokens_salida || 0); }, 0);
      gGasto.l.appendChild(el("div", { clase: "gasto-v3" }, [el("small", { texto: "Gasto en IA del periodo" }), el("b", { clase: "mono", texto: (k.por_modelo || []).length ? "$" + total.toFixed(2) : "—" }),
        el("small", { texto: (k.por_modelo || []).map(function (x) { return x.modelo + " $" + Number(x.usd || 0).toFixed(2); }).join(" · ") || "Sin consumo en el periodo." })]));
      gGasto.l.appendChild(acordeon("cfg-costos", "Costo de la IA", "periodo elegido", (k.por_modelo || []).length ? "$" + total.toFixed(2) : "—", [
        (k.por_modelo || []).length ? el("div", {}, (k.por_modelo || []).map(function (x) { return filaKV(x.modelo + " · " + x.consultas + " consultas", "$" + Number(x.usd || 0).toFixed(2)); })) : el("div", { clase: "vacio", texto: "Sin consumo en el periodo." }),
        (k.por_modelo || []).length ? el("div", { clase: "detalle", texto: "Tokens: " + tok(ti) + " entrada · " + tok(ts) + " salida." }) : null,
        el("details", { clase: "sub" }, [el("summary", { texto: "Precio de cada IA" }), el("div", {}, (k.tarifas || []).map(function (x) { return filaKV(x.modelo, "$" + x.usd_mtok_entrada + " entrada · $" + x.usd_mtok_salida + " salida (por M tokens)"); }))]),
        k.nota ? el("div", { clase: "detalle", texto: k.nota }) : null], ancho));
    }
    // 1b · Costo por usuario y lo que te queda de su pago
    if (cu && cu.usuarios) {
      var sp = supuestos(), INGRESO = sp.ingreso, CAMBIO = sp.cambio, us = cu.usuarios, mxn = function (v) { return "$" + Math.round(v) + " MXN"; };
      var gastoMes = function (x) { return Number(x.usd_mes || 0) * CAMBIO; };
      var prom = us.length ? us.reduce(function (t, x) { return t + gastoMes(x); }, 0) / us.length : 0;
      var peor = us.length ? gastoMes(us[0]) : 0;
      gGasto.l.appendChild(acordeon("cfg-costo-usuario", "Costo por usuario", "al mes, de cada $" + INGRESO + " que te quedan", us.length ? "Te quedan " + mxn(INGRESO - prom) : "—", [
        us.length ? el("div", {}, [
          filaKV("Gasto de IA de un usuario típico al mes", mxn(prom)),
          filaKV("Te queda de su pago (típico)", mxn(INGRESO - prom), INGRESO - prom < 30 ? "aviso-t" : ""),
          filaKV("Usuario que más gasta · al mes", mxn(peor)),
          filaKV("Te queda de su pago (el que más gasta)", mxn(INGRESO - peor), INGRESO - peor < 30 ? "aviso-t" : "")]) : el("div", { clase: "vacio", texto: "Sin consumo en el periodo." }),
        us.length ? el("details", { clase: "sub" }, [el("summary", { texto: "Ver cada usuario" }), el("div", {}, us.map(function (x) {
          return filaKV(x.usuario + " · " + x.llamadas_dia + " consultas al día · " + x.dias + " días", mxn(gastoMes(x)) + " al mes");
        }))]) : null,
        el("div", { clase: "detalle", texto: "Cuenta de $" + INGRESO + " MXN netos por usuario y $" + CAMBIO + " MXN por dólar. El gasto al mes es el promedio de sus días con uso por 30. Si el periodo es corto, es solo una idea; con 7 días o más es más confiable." }), editorSupuestos(INGRESO, CAMBIO)], ancho));
    }
    if (g) {
      var al = g.almacenamiento || {}, rt = g.retencion || {};
      // 2 · Almacenamiento y retención
      gDatos.l.appendChild(acordeon("cfg-almacenamiento", "Almacenamiento", "capturas y lecturas", bytesLeg(al.capturas_bytes), [
        filaKV("Capturas guardadas", txt(al.capturas_objetos) + " · " + bytesLeg(al.capturas_bytes)), filaKV("Lecturas guardadas", al.lecturas_filas),
        filaKV("Lecturas vencidas", rt.lecturas_vencidas, rt.lecturas_vencidas > 0 ? "aviso-t" : ""),
        el("div", { clase: "detalle", texto: "Se conservan " + txt(rt.lecturas_dias) + " días las lecturas y " + txt(rt.capturas_dias) + " días las capturas." }), rt.nota ? el("div", { clase: "detalle", texto: rt.nota }) : null], ancho));
      // 3 · Alertas
      var um = g.umbrales_alertas || [];
      gIA.l.appendChild(acordeon("cfg-alertas", "Alertas", "avisos y sus límites", String(um.length), [
        um.length ? el("div", {}, um.map(function (x) { return el("div", { clase: "regla" }, [el("div", {}, [el("span", { texto: x.regla }), el("small", { texto: txt(x.umbral) })]), el("span", { clase: "sev " + x.gravedad, texto: GRAVEDAD[x.gravedad] || String(x.gravedad).toUpperCase() })]); })) : el("div", { clase: "vacio", texto: "Sin reglas." }),
        el("div", { clase: "detalle", texto: "Límites que se pueden cambiar: " + (g.umbrales_editables ? "sí" : "no (son fijos; cambiarlos requiere ayuda técnica)") + " · esquema " + g.esquema })], ancho));
      // 4 · Usuarios y permisos
      var ad = g.administradores || [], pm = g.permisos || {};
      gDatos.l.insertBefore(acordeon("cfg-usuarios", "Usuarios y permisos", "tú eres " + txt((g.yo || {}).rol), String(ad.length), [
        el("div", { clase: "fila" }, [el("b", { texto: "Tú: " + txt((g.yo || {}).admin) }), el("span", { clase: "rol", texto: String((g.yo || {}).rol || "").toUpperCase() })]),
        el("div", {}, ad.map(function (x) { return filaKV(x.admin + " · " + x.rol, "desde " + (x.alta || "").slice(0, 10)); })),
        el("div", { clase: "etiquetas fila" }, ["lector", "revisor"].map(function (rl) { return el("span", { clase: "chipv", texto: rl + ": " + (pm[rl] || []).join(", ") }); })),
        el("div", { clase: "detalle", texto: "Para agregar a alguien nuevo se necesita ayuda técnica." })], false), gDatos.l.firstChild);
    }
    // 5 · Historial
    if (b) {
      var fs = b.filas || [];
      var fila = function (f) { return el("div", { clase: "regla" }, [el("div", {}, [el("span", { texto: fechaHora(f.creado) + " · " + txt(f.admin) }), el("small", { texto: txt(f.accion) })]), el("span", { clase: "sev nd", texto: txt(f.resultado) + (f.filas !== null && f.filas !== undefined ? " · " + f.filas : "") })]); };
      var resto = fs.slice(10);
      gDatos.l.appendChild(acordeon("cfg-historial", "Qué se ha hecho en el Admin", "acciones registradas", String(fs.length), [
        fs.length ? el("div", {}, fs.slice(0, 10).map(fila)) : el("div", { clase: "vacio", texto: "Sin acciones registradas." }),
        resto.length ? el("details", { clase: "sub" }, [el("summary", { texto: "Ver " + resto.length + " más" }), el("div", {}, resto.map(fila))]) : null], false));
    }
    gCuenta.l.id = "cfg-cuenta";
    gCuenta.l.appendChild(el("div", { clase: "fila-cfg" }, [el("span", { clase: "avatar", "aria-hidden": "true", texto: (correo || "?").charAt(0).toUpperCase() }),
      el("span", { clase: "acc-t" }, [el("b", { texto: correo || "Sesión iniciada" }), el("small", { texto: yo && yo.rol ? (yo.rol === "revisor" ? "Revisor" : "Solo lectura") : "—" })])]));
    gCuenta.l.appendChild(el("button", { type: "button", id: "cfg-tema", clase: "fila-cfg", onclick: function () { document.getElementById("tema").click(); this.querySelector(".der").textContent = temaActual() === "dark" ? "Oscuro" : "Claro"; } }, [
      el("span", { clase: "ic-aj" }, [icono("luna")]), el("span", { clase: "acc-t" }, [el("b", { texto: "Apariencia" })]), el("span", { clase: "der", texto: temaActual() === "dark" ? "Oscuro" : "Claro" }), el("span", { clase: "chev", "aria-hidden": "true", texto: "›" })]));
    gCuenta.l.appendChild(el("button", { type: "button", id: "cfg-salir", clase: "fila-cfg salir", texto: "Salir", onclick: function () { document.getElementById("salir").click(); } }));
    cont.appendChild(izq); cont.appendChild(der); c.appendChild(cont);
  }

  // Diálogos: con uno abierto, el resto de la página no recibe foco ni toques (inert), Tab se queda dentro
  // y al cerrar el foco vuelve a donde estaba.
  var ultimoFoco = null, devolverFoco = null, modalActivo = false;
  document.addEventListener("focusin", function (ev) { if (!(ev.target.closest && ev.target.closest('[aria-modal="true"]'))) ultimoFoco = ev.target; });
  function fondoInerte(si) { ["raiz", "aviso"].forEach(function (id) { var x = document.getElementById(id); if (x) x.inert = si; }); var h = document.querySelector("header"); if (h) h.inert = si; }
  new MutationObserver(function () {
    var a = document.querySelector('[aria-modal="true"]');
    if (a && !modalActivo) { modalActivo = true; devolverFoco = ultimoFoco; fondoInerte(true); }
    else if (!a && modalActivo) { modalActivo = false; fondoInerte(false); if (devolverFoco && devolverFoco.isConnected && devolverFoco.focus) devolverFoco.focus(); devolverFoco = null; }
  }).observe(document.body, { childList: true });
  document.addEventListener("keydown", function (ev) {
    if (ev.key !== "Tab") return;
    var m = document.querySelector('[aria-modal="true"]'); if (!m) return;
    var f = Array.prototype.filter.call(m.querySelectorAll("a[href], button, input, select, textarea, summary"), function (x) { return !x.disabled && !x.hidden && x.getClientRects().length > 0; });
    if (!f.length) return;
    var a = f[0], z = f[f.length - 1], act = document.activeElement;
    if (!m.contains(act)) { ev.preventDefault(); a.focus(); }
    else if (ev.shiftKey && act === a) { ev.preventDefault(); z.focus(); }
    else if (!ev.shiftKey && act === z) { ev.preventDefault(); a.focus(); }
  });

  // Cada pestaña es una vista, o un grupo de subvistas.
  var VISTAS = { hoy: inicio, revisar: revisarTodo,
                 calidad: calidad, ajustes: config };
  function subActual() {
    if (!SUBS[vista]) return null;
    if (vista === "revisar" && esId(param)) return "errores";
    var ids = SUBS[vista].map(function (x) { return x[0]; });
    return ids.indexOf(param) >= 0 ? param : ids[0];
  }
  function vistaFn() { var v = VISTAS[vista]; return typeof v === "function" ? v : v[subActual()]; }

  // Arriba, para toda la app: el periodo (uno solo) y la búsqueda.
  // V3.30: la versión se elige solo desde la tabla; el encabezado ya no lleva su botón.
  function herramientas() {
    var h = document.getElementById("herr"); if (h) h.textContent = "";
  }
  function elegirVersion(v) {
    verG = v; try { localStorage.setItem("checa-ver", v); } catch (e) { /* sin almacenamiento */ }
    F["f-version"] = ""; pag.errores = pag.ofertas = 1; cacheRev = { t: 0, d: {} }; contarUrgentes(); pintar();
  }
  function abrirPeriodo() {
    var viejo = document.getElementById("hoja-buscar"); if (viejo) viejo.remove();
    function cerrar() { h.remove(); }
    var lista = el("div", { clase: "lista-op" });
    function llenar() {
      lista.textContent = "";
      VERSIONES.forEach(function (v) {
        var nota = [ETIQUETA_VER[v], LECTURAS_VER[v] != null ? LECTURAS_VER[v].toLocaleString("es-MX") + " lecturas en 14 días" : (versionesCargadas ? "sin lecturas en 14 días" : "")].filter(Boolean).join(" · ");
        lista.appendChild(el("button", { type: "button", clase: "op", "aria-pressed": String(verG === v), onclick: function () { cerrar(); elegirVersion(v); } },
          [el("span", { clase: "op-t" }, [el("b", { texto: "Versión " + v }), nota ? el("small", { texto: nota }) : null]), verG === v ? el("span", { texto: "✓" }) : null]));
      });
    }
    llenar(); asegurarVersiones().then(llenar);
    var h = el("div", { id: "hoja-buscar", role: "dialog", "aria-modal": "true", "aria-label": "Versión", onkeydown: function (ev) { if (ev.key === "Escape") cerrar(); } }, [
      el("div", { clase: "velo", onclick: cerrar }),
      el("div", { clase: "panel-hoja" }, [el("div", { clase: "asa", "aria-hidden": "true" }), el("h2", { texto: "Versión" }), el("p", { clase: "detalle", texto: "Filtra Hoy, Revisar y Calidad. No filtran por versión: salud, costos de IA y ajustes." }), lista])]);
    document.body.appendChild(h); var f = h.querySelector(".op"); if (f) f.focus();
  }
  function abrirBusqueda() {
    var viejo = document.getElementById("hoja-buscar"); if (viejo) viejo.remove();
    function cerrar() { h.remove(); }
    var entrada = el("input", { id: "q", type: "search", autocomplete: "off", enterkeyhint: "search", placeholder: "Ej. 1432 o C-7F2A", "aria-describedby": "q-ayuda" });
    var err = el("div", { clase: "aviso-cmp", hidden: "" });
    var form = el("form", { clase: "buscar-form" }, [el("label", { clase: "campo-v" }, [el("span", { texto: "Número de caso, código de conductor o teléfono" }), entrada]),
      el("div", { clase: "detalle", id: "q-ayuda", texto: "Un número abre ese error. Un código busca entre conductores y dispositivos del periodo." }), err,
      el("button", { type: "submit", clase: "primario", texto: "Buscar" })]);
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var v = entrada.value.trim().replace(/^#/, "");
      if (!v) { err.textContent = "Escribe un número de caso o un código."; err.hidden = false; return; }
      cerrar();
      if (/^\d+$/.test(v)) ir("revisar", v); else { buscarEq = v; ir("calidad", "conductores"); }
    });
    var h = el("div", { id: "hoja-buscar", role: "dialog", "aria-modal": "true", "aria-label": "Buscar", onkeydown: function (ev) { if (ev.key === "Escape") cerrar(); } }, [
      el("div", { clase: "velo", onclick: cerrar }),
      el("div", { clase: "panel-hoja" }, [el("div", { clase: "asa", "aria-hidden": "true" }), el("h2", { texto: "Buscar" }), form])]);
    document.body.appendChild(h); entrada.focus();
  }

  var ultima = Date.now();
  function barraEstado() {
    return el("div", { clase: "estado-barra" }, [el("span", { id: "est-punto", clase: "punto ok", "aria-hidden": "true" }), el("span", { id: "est-texto", "aria-live": "polite" }),
      el("button", { id: "refrescar", type: "button", texto: "Actualizar", onclick: function () { pintar(); } })]);
  }
  function textoEstado() {
    var t = document.getElementById("est-texto"), p = document.getElementById("est-punto"); if (!t) return;
    var off = navigator.onLine === false, m = Math.floor((Date.now() - ultima) / 60000);
    t.textContent = off ? "Sin conexión. Lo que ves puede no estar al día." : "Actualizado " + (m < 1 ? "hace un momento" : "hace " + m + " min");
    p.className = "punto " + (off ? "mal" : m >= 10 ? "aviso" : "ok");
    var fr = document.getElementById("frescura"), frt = document.getElementById("frescura-t");
    if (fr && frt) { frt.textContent = off ? "sin conexión" : m < 1 ? "ahora" : "hace " + m + " min"; fr.className = off ? "mal" : m >= 10 ? "aviso" : "ok"; }
    var bar = t.closest(".estado-barra"); if (bar) bar.setAttribute("data-alerta", String(off || m >= 10));
  }
  setInterval(textoEstado, 30000);
  window.addEventListener("online", function () { textoEstado(); });
  window.addEventListener("offline", textoEstado);

  async function pintar() {
    if (pendienteV && !enDetalle()) await commitirPendiente();
    var claveVista = vista + "/" + (param || ""), yAntes = claveVista === ultimaClave ? window.scrollY : null; ultimaClave = claveVista;
    try { sessionStorage.setItem("checa-vista", JSON.stringify({ F: F, dias: dias, pag: pag })); } catch (x) { /* sin almacenamiento */ }
    document.body.classList.toggle("modo-ficha", enLectura());
    document.body.classList.toggle("modo-capturas", vista === "revisar" && param === "capturas");
    var raiz = document.getElementById("raiz");
    raiz.textContent = "";
    herramientas();
    var botones = MODULOS.map(function (m) {
      return el("button", { id: "t-" + m[0], type: "button", "aria-current": m[0] === vista ? "page" : null, "aria-label": m[1], onclick: function () { ir(m[0]); } },
        [icono(m[0]), el("span", { clase: "largo", texto: m[1] }), el("span", { clase: "corto", texto: m[2] }),
         m[0] === "revisar" ? el("span", { id: "insignia-revisar", clase: "insignia-nav", "aria-label": "casos por revisar", hidden: totalPend() ? null : "", texto: totalPend() ? String(totalPend()) : "" }) : null]); });
    var nav = el("nav", { id: "menu", "aria-label": "Secciones" }, [el("div", { clase: "pestanas" }, botones)]);
    var marco = el("section", { id: "vista-" + vista, clase: "contenido" });
    raiz.appendChild(nav); raiz.appendChild(marco);
    marco.appendChild(barraEstado());
    // Título de la pestaña y sus subpestañas (no en Hoy ni dentro del detalle de un error).
    if (!enDetalle()) {
      if (vista !== "hoy" && vista !== "revisar") marco.appendChild(el("div", { clase: "titulo-wrap" }, [el("h1", { clase: "titulo-tab", texto: MODULOS.filter(function (m) { return m[0] === vista; })[0][1] })]));
      if (SUBS[vista]) {
        var sa = subActual();
        marco.appendChild(el("div", { clase: "subtabs", role: "group", "aria-label": "Secciones de " + vista }, SUBS[vista].map(function (x) {
          return el("button", { type: "button", id: "sub-" + x[0], "aria-pressed": String(x[0] === sa), texto: x[1], onclick: function () { ir(vista, x[0] === SUBS[vista][0][0] ? null : x[0]); } }); })));
        if (SUB_PREGUNTA[sa]) marco.appendChild(el("p", { clase: "sub-pregunta", texto: SUB_PREGUNTA[sa] }));
      }
    }
    var c = el("div", { clase: "vista-cuerpo", id: "vista-" + vista + "-" + (subActual() || "x") });
    marco.appendChild(c);
    falloCarga = false;
    function fallo(msg) { return el("div", { clase: "vacio fallo", role: "status" }, [el("p", { texto: msg }), el("button", { type: "button", texto: "Reintentar", onclick: function () { pintar(); } })]); }
    try { await vistaFn()(c); } catch (e) { if (window.console) console.error(e); c.textContent = ""; c.appendChild(fallo("Algo salió mal al mostrar esta pantalla.")); falloCarga = false; }
    if (falloCarga && c.isConnected) c.appendChild(fallo("Algunos datos no se pudieron cargar."));
    if (restaurarScroll !== null) { window.scrollTo(0, restaurarScroll); restaurarScroll = null; } else if (yAntes !== null) window.scrollTo(0, yAntes);
    if (!document.querySelector(".estado-barra") && marco.isConnected) marco.insertBefore(barraEstado(), marco.firstChild);
    ultima = Date.now(); textoEstado();
  }

  // V3.71 (Eduardo, 22 dic 2026): si el permiso no carga al abrir, se vuelve a preguntar solo y no se dice «solo lectura» mientras no se sepa.
  var rolPendiente = false, rolTimer = null;
  async function cargarRol() {
    var g = await llamar("admin_config", null, false, true);
    if (g && g.yo) { yo = g.yo; rolPendiente = false; if (rolTimer) { clearInterval(rolTimer); rolTimer = null; } return true; }
    rolPendiente = true;
    if (!rolTimer) rolTimer = setInterval(async function () { if (document.hidden) return; if (await cargarRol() && window.Admin && window.Admin.pintar) window.Admin.pintar(); }, 8000);
    return false;
  }
  function textoSinPermiso(t) { return rolPendiente ? "Confirmando tu permiso… En un momento podrás decidir." : t; }
  async function iniciar(cliente) {
    cli = cliente;
    window.Admin.cliente = cliente;
    var s = null;
    try { s = (await cli.auth.getSession()).data.session; } catch (e) { s = null; }
    var btn = document.getElementById("btn-entrar");
    if (!s) {
      document.documentElement.className = "";
      if (btn) btn.onclick = function () { cli.auth.signInWithOAuth({ provider: "google", options: { redirectTo: location.href.split("#")[0] } }); };
      return;
    }
    try { var gv = JSON.parse(sessionStorage.getItem("checa-vista") || "null"); if (gv && gv.F && typeof gv.F === "object") { F = gv.F; delete F["f-version"]; filtroRestaurado = !!(F["f-lin"] || F["f-sub"] || F["f-dup"]); if (gv.pag && gv.pag.errores > 0 && gv.pag.ofertas > 0) pag = gv.pag; if ([1, 7, 30, 90].indexOf(gv.dias) !== -1) dias = gv.dias; } } catch (x) { /* sin almacenamiento */ }
    var h = (location.hash || "").replace(/^#/, "").split("/"), t = traducir(h[0], h[1]);
    if (VISTAS[t[0]]) { vista = t[0]; param = t[1] || null; if (t[0] !== h[0]) { try { history.replaceState(null, "", "#" + vista + (param ? "/" + param : "")); } catch (e) { /* sin historial */ } } }
    correo = (s.user && s.user.email) || ""; document.getElementById("quien").textContent = correo || "Sesión iniciada";
    var salir = document.getElementById("salir");
    salir.hidden = false;
    salir.onclick = async function () { try { var clavesSWR = []; for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf("checa-swr:") === 0) clavesSWR.push(k); } clavesSWR.forEach(function (k) { localStorage.removeItem(k); }); } catch (e) { /* sin almacenamiento */ } await cli.auth.signOut(); location.reload(); };
    await cargarRol();
    var herr = el("div", { id: "herr", clase: "herr" }); document.getElementById("quien").after(herr);
    if (vista !== "hoy") contarUrgentes();   // en Hoy ya se cuenta al pintar
    await pintar();
  }

  // Tema claro/oscuro: sigue al teléfono; el botón lo cambia a mano y lo recuerda (si el navegador lo permite).
  function temaActual() { var t = document.documentElement.getAttribute("data-theme"); return t || (window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"); }
  function aplicarTema(t) { document.documentElement.setAttribute("data-theme", t); var b = document.getElementById("tema"); if (b) b.textContent = t === "dark" ? "Tema: oscuro" : "Tema: claro"; b.setAttribute("aria-pressed", String(t === "dark")); }
  try { var gt = localStorage.getItem("checa-tema"); if (gt === "dark" || gt === "light") document.documentElement.setAttribute("data-theme", gt); } catch (e) { /* sin almacenamiento */ }

  window.addEventListener("popstate", function () {
    var h = (location.hash || "").replace(/^#/, "").split("/"), t = traducir(h[0], h[1]);
    if (cli && VISTAS[t[0]]) { vista = t[0]; param = t[1] || null; restaurarScroll = enListaErrores() ? scrollErrores : null; pintar(); }
  });
  window.Admin = { iniciar: iniciar, aviso: aviso, pintar: pintar };

  document.addEventListener("DOMContentLoaded", function () {
    var bt = document.getElementById("tema");
    if (bt) { aplicarTema(temaActual()); bt.onclick = function () { var t = temaActual() === "dark" ? "light" : "dark"; aplicarTema(t); try { localStorage.setItem("checa-tema", t); } catch (e) { /* sin almacenamiento */ } }; }
    if (window.CHECA_CLIENTE) { iniciar(window.CHECA_CLIENTE); return; }
    var sc = document.createElement("script");
    // Archivo real del paquete npm con su huella SRI (npm 2.45.4): si el CDN sirviera otra cosa, el navegador no la ejecuta.
    sc.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js";
    sc.integrity = "sha384-0w2KAL2YHP6wKOkUDzkCDGgVvfmHnj02DHeQ6XcHOgTfFsGyonKOpShMH1x6nk9o";
    sc.crossOrigin = "anonymous";
    sc.onload = function () { iniciar(window.supabase.createClient(window.CHECA_CONFIG.url, window.CHECA_CONFIG.anon)); };
    sc.onerror = function () { aviso("No se pudo cargar la biblioteca de Supabase."); };
    document.head.appendChild(sc);
  });
  // V3.88 (Eduardo, 24 dic 2026): los botones fijos de Revisar van pegados a la barra de abajo; se mide su alto real.
  function medirNav() {
    var n = document.querySelector("nav"); if (!n) return;
    var fija = getComputedStyle(n).position === "fixed" && n.getClientRects().length > 0;
    document.documentElement.style.setProperty("--nav-h", (fija ? Math.round(n.getBoundingClientRect().height) : 0) + "px");
  }
  window.addEventListener("resize", medirNav);
  window.addEventListener("hashchange", function () { setTimeout(medirNav, 50); });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", medirNav); else medirNav();
  setTimeout(medirNav, 800);
})();

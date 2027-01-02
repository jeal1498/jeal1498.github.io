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
 // V3.47: Calidad ya no tiene subpestañas; #calidad/versiones, /ia, /conductores bajan a su sección.
  // Rutas de antes (#errores, #ofertas…) → [pestaña, subpestaña]. Mantienen vivos los enlaces guardados.
  var ANTIGUAS = { inicio: ["hoy", null], errores: ["revisar", null], ofertas: ["revisar", "historial"], versiones: ["calidad", "versiones"],
                   dispositivos: ["calidad", "conductores"], ia: ["calidad", "ia"], config: ["ajustes", null] };
  function esId(p) { return p !== null && p !== undefined && /^\d+$/.test(String(p)); }
  function enDetalle() { return vista === "revisar" && esId(param); }
  function enLectura() { return vista === "revisar" && (esId(param) || param === "capturas"); }
  // Palabras de todos los días: quien lo lee no tiene que ser técnico.
  var TEXTO = { operativo: "Bien", degradado: "Con problemas", fuera_de_servicio: "No funciona", sin_comprobar: "Sin comprobar",
                sin_datos: "Aún no se sabe", no_aplicable: "No aplica", verde: "Todo bien", amarillo: "Con avisos", amarillo_parcial: "Faltan datos",
                rojo: "Hay un problema", gris: "Aún no se sabe" };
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

  // Mientras la base no tenga p_version/p_app, reintenta sin ellos (los números quedan sin filtrar, la lista sí se filtra aquí).
  async function llamarVer(fn, args, swr) {
    var r = await llamar(fn, args, swr);
    if (r === null && args && ("p_version" in args || "p_app" in args)) { var a = Object.assign({}, args); delete a.p_version; delete a.p_app; r = await llamar(fn, a, swr); }
    return r;
  }
  // Datos al instante: con swr se devuelve lo último guardado y se actualiza por detrás; si cambió, se vuelve a pintar.
  function swrLeer(k) { try { var t = localStorage.getItem("checa-swr:" + k); return t ? JSON.parse(t) : null; } catch (e) { return null; } }
  function swrGuardar(k, d) { try { localStorage.setItem("checa-swr:" + k, JSON.stringify(d)); } catch (e) { /* sin almacenamiento */ } }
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

  // ---------- componentes visuales ----------
  function tabla(cols, filas, vacio) {
    if (!filas.length) return el("div", { clase: "vacio", texto: vacio || "Sin datos en este periodo (no es lo mismo que cero errores)." });
    var t = el("table", {}, [el("thead", {}, [el("tr", {}, cols.map(function (c) { return el("th", { texto: c[0] }); }))]),
      el("tbody", {}, filas.map(function (f) { return el("tr", {}, cols.map(function (c) {
        var v = c[1](f); return el("td", { "data-label": c[0] }, [v instanceof Node ? v : document.createTextNode(txt(v))]); })); }))]);
    return el("div", { clase: "tabla" }, [t]);
  }
  // Mini gráfica de tendencia (sin ejes): solo la forma y el último punto.
  // Anillo de acierto (0–100 %).
  // Meta del plan semanal: lectura completa de 93 % o más. Un solo umbral para el aro y las barras.
  var META_LECTURA = 0.93;
  // Gráfica de Hoy: los días sin datos son puntos tenues y los días con datos, barras anchas a la derecha.

  // ---------- V1.8: eficiencia de la lectura (resumen_hora, desde la 10.170) ----------
  function pctDe(a, n) { return n ? (100 * Number(a || 0) / n).toFixed(1) + " %" : "—"; }
  function eficAlerta(x) { var n = Number(x.intentadas || 0); return n > 0 && (Number(x.fallidas || 0) / n > 0.05 || Number(x.ocupado || 0) / n > 0.2); }
  function hoyRango() { var a = new Date(); a.setHours(0, 0, 0, 0); var b = new Date(a.getTime() + 864e5); return { desde: a.toISOString(), hasta: b.toISOString() }; }

  // ---------- 01 Inicio (Salud) ----------
  // Qué dice el veredicto, qué luz enciende y qué hacer. Nunca verde si faltan datos: lo decide el servidor (estado_general).
  var VEREDICTO = {
    verde:            ["Todo funciona", "El sistema no necesita nada de ti.", "luz-v"],
    amarillo:         ["Funciona, con avisos", "Revisa los avisos de abajo cuando tengas un momento.", "luz-a"],
    amarillo_parcial: ["Todo lo medible funciona", "Aún no se puede medir todo: faltan datos en algunas cosas.", "luz-a"],
    rojo:             ["Hay algo que atender", "Mira lo que falla aquí abajo.", "luz-r"],
    gris:             ["Aún no se sabe", "Todavía no hay datos suficientes para opinar.", ""]
  };
  // A dónde lleva cada alerta: al lugar donde se puede hacer algo.
  function destinoAlerta(a) {
    var comp = a.componente, t = (a.titulo || "") + " " + (a.descripcion || "");
    if (comp === "revision_ia") return /402/.test(t) ? ["ajustes", "Ver detalle", "costos"] : ["calidad", "Ver detalle", "ia"];
    if (comp === "revision_humana") return ["revisar", "Revisar"];
    if (comp === "ingesta" || comp === "aplicacion_android") return ["calidad", "Ver conductores", "conductores"];
    return ["hoy", "Ver el sistema", "sistema"];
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
  // Una fila de una sola línea: nombre (verificadas) · barra · %. El detalle completo va en el título (al dejar el dedo encima).
  function semanaCorta(f) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(f || ""); return m ? Number(m[3]) + " " + MESES[Number(m[2]) - 1] : txt(f); }
  // Pide el contenido de un plegable la primera vez que se abre (y no otra vez).
  // V3.90: Calidad › Examen del lector. Lee auditoria.examen_resultado (lo sube «Compilar flavor play» con cada APK) y
  // auditoria.banco_pendientes (cada captura que verificas a mano aparece ahí hasta que entra al banco). Solo lectura.
  // V3.90 (Eduardo, 26 dic 2026, en llamada: «Pues sí, sería bueno»): corregir la respuesta de un caso del banco o sacarlo.
  // Queda como pedido (auditoria.banco_cambios); el domingo pasa al repo y entra al examen. Un caso sacado no vuelve a entrar.

  // ---------- 02 Errores ----------
  // Versiones de la app desde la 10.82 (lista desplegable); las nuevas se agregan solas al verse en los datos.
  // V1.7 (Eduardo, 15 dic 2026): selector dinámico. Fijas arriba: 10.92 (Producción, por defecto) y 10.170 (prueba);
  // el resto sale de admin_lista_versiones (versiones con lecturas en 14 días, < 1 s), sin esperar a admin_versiones (~13 s).
  // V3.51 (Eduardo, 18 dic 2026): se cuenta solo desde la v11 (11.0); las versiones anteriores ya no se listan.
  // V3.92 (Eduardo, 30 dic 2026): acepta versiones de tres números (11.1.1); la actual es la 11.1.1.
  var VER_MIN = 11000000, FIJAS = ["11.1.1"], ETIQUETA_VER = { "11.1.1": "Actual" };
  var VERSIONES = FIJAS.slice(), versionesCargadas = false, LECTURAS_VER = {};
  function versionNum(v) { var p = String(v).split("."); return Number(p[0]) * 1e6 + Number(p[1] || 0) * 1000 + Number(p[2] || 0); }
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

  // ---------- Errores: tarjetas con la comparación a la vista ----------
  function tkm(l) { return [l.tarifa === null || l.tarifa === undefined ? "—" : "$" + l.tarifa, l.km === null || l.km === undefined ? "—" : l.km + " km", l.min === null || l.min === undefined ? "—" : l.min + "'"]; }
  // Qué casillas no coinciden: con referencia humana, lo que se aparta de ella; sin ella, lector contra IA.
  // Captura del error: se descarga con tu sesión (el bucket sigue privado) y se muestra en su cuadro, sin dejar enlace.
  async function cargarCaptura(id) {
    aviso("");
    try {
      var r = await cli.storage.from("capturas").download(id + ".webp");
      if (r.error || !r.data) { aviso(r.error && /not.?found|404|Object/i.test(String(r.error.message || r.error)) ? "La captura ya no existe." : "No se pudo cargar la captura: " + ((r.error && r.error.message) || "sin permiso")); return null; }
      return URL.createObjectURL(r.data);
    } catch (e) { aviso("No se pudo cargar la captura."); return null; }
  }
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
  // ---------- Veredicto humano: la referencia que usan Auditoría IA, Versiones y Ofertas ----------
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
    toast(sig ? "Veredicto listo. Aquí va el siguiente." : "Errores listos. Ahora las ofertas.", { texto: "Deshacer", onclick: deshacerVeredicto }, 7000);
    if (sig) ir("errores", String(sig)); else { guardarSig(null); abrirCapturasFT(luego.ft, luego.app); }
  }
  // Valores redondeados: 18.8 km, no 18.799999999999997.
  // Tarjeta de valores: primero lo que difiere (un bloque por campo) y debajo lo que coincide.
  // Una sola escala de letra: etiqueta 11 · fila 13 · valor 16.
  // Tarjeta de valores: OCR · IA · CHECK. Cada dato es {nom, k, o (OCR), i (IA), c (CHECK, la persona), iaNo (la IA dijo que no era oferta), cTxt (CHECK sin números)}.
  // El color solo decide: sin CHECK, lo distinto va con línea punteada y «≠»; con CHECK, verde lo que coincide y rojo lo que falló.
  // La captura toma la altura de la columna de valores y conserva su proporción.
  // Tablet en horizontal: reparte una pantalla en dos columnas (lo de antes de «corte» a la izquierda).
  // En vertical y en el teléfono los contenedores no cuentan (display: contents) y todo queda como siempre.
  // «Más sobre…» va dentro de la fila: debajo en vertical; en tablet horizontal es la tercera columna, ya abierta.
  var corActual = null;   // V3.54: corrección número por número en curso { clave, v, editados }
  function guardarDesglose(objetivo, id, revisionId, d) {
    if (!d) return;
    cli.rpc("admin_guardar_desglose", { p_objetivo: objetivo, p_objetivo_id: Number(id), p_revision_id: revisionId ? Number(revisionId) : null, p_desglose: d })
      .then(function (x) { if (!x || !x.data || x.data.error) toast("Se guardó la corrección, pero no el detalle de recogida y viaje."); }, function () { toast("Se guardó la corrección, pero no el detalle de recogida y viaje."); });
  }
  // Un toque: guarda el veredicto con los valores del Lector o de la IA. Se puede deshacer 7 segundos.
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
  // Contenedor único para cualquier lectura. Los renderizadores conservan sus datos y acciones específicas.

  // ---------- 03 Ofertas ----------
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
  function esPre() { return revNivel === "pre_no" || revNivel === "pre_si" || revNivel === "pre_mu" || revNivel === "pre_f"; }
  // V3.11: filtros combinables de Revisar. Cada eje admite varios valores; vacío = sin restricción (tipo vacío = solo «Revisar»).
  var FT = { tipo: { pre_no: true, pre_mu: true }, color: {}, app: {} };
  function filtrosPre() { var M = { pre_no: "no", pre_si: "si", pre_mu: "mu" }; return { tipos: Object.keys(FT.tipo).map(function (k) { return M[k]; }), niveles: Object.keys(FT.color), apps: Object.keys(FT.app) }; }
  // V3.60: lo que leyó la segunda IA (Claude Haiku) sobre la captura, en una línea.
  // V3.61: también en las que no coincidieron, como desempate: dice con quién está de acuerdo.
  // V3.84 (actualización 11.1, plan aprobado por Eduardo): lo que calculó el pop-up en el teléfono (llega en local.calculo desde la app 11.1).
  var MOTIVO_ROJO = { zona: "zona bloqueada", recogida: "recogida lejana", duracion: "viaje largo", tarifa_minima: "paga poco",
    calificacion: "pasajero con baja calificación", km_bajo: "$/km abajo de Malo", hora_baja: "$/h abajo de Malo" };

  // V3.73 (Eduardo, 22 dic 2026): leyendas en frases sencillas y con el nombre de cada IA (la primera es DeepSeek; la de desempate, Haiku).
  var DATO_OTRO = { tarifa: "otra tarifa", km: "otra distancia", min: "otros minutos" };
  var REV_MOTIVOS = [["no_oferta", "No era una oferta", "Mapa, aviso u otra pantalla"], ["vencida", "Vencida o aceptada", "Ya no estaba disponible"],
                     ["otra_tarjeta", "Era otra tarjeta", "Mostró los datos de otra oferta"], ["ilegible", "No se ve bien", "La captura no permite decidir"]];
  var revNivel = "pre_f", revApp = "", capturaObjetivo = null, capturaObjItem = null, empezarAbrir = null, autoEmpezar = false;
  // V3.53: botón «Revisar» de la tabla. Primero los errores del número marcado y luego sus pop-ups (filtro de capturas).
  var colaSig = (function () { try { return JSON.parse(sessionStorage.getItem("checa-cola-sig") || "null"); } catch (x) { return null; } })();
  function guardarSig(v) { colaSig = v; try { if (v) sessionStorage.setItem("checa-cola-sig", JSON.stringify(v)); else sessionStorage.removeItem("checa-cola-sig"); } catch (x) { /* sin almacenamiento */ } }
  // V3.55: el número que tocaste en la tabla sigue marcado al revisar capturas (antes se marcaba el total del grupo).
  function tiposDeKpiT(kpi, tipo) { return tipo === "azar" ? ["pre_mu"] : tipo === "pop" ? tiposDeKpi(kpi).filter(function (t) { return t !== "pre_mu"; }) : tiposDeKpi(kpi); }
  function tiposDeKpi(kpi) { return kpi === "pend" ? ["pre_no", "pre_mu"] : kpi === "pre_si" ? ["pre_si"] : ["pre_no", "pre_mu", "pre_si"]; }
  function abrirCapturasFT(ft, app) { FT = ft; revNivel = "pre_f"; revApp = app || ""; capturaObjetivo = null; capturaObjItem = null; ir("revisar", "capturas"); }
  // Lo que mostró el pop-up sale del nombre: ok-<color>-<tarifa>-<km>-<min>-<ms>-n<id>.webp
  function popDeNombre(n) { var m = /^ok-[a-z]+-([\d.]+)-([\d.]+)-([\d.]+)-/.exec(n || ""); return m ? { tarifa: Number(m[1]), km: Number(m[2]), min: Number(m[3]) } : { tarifa: null, km: null, min: null }; }
  async function huella(blob) { try { var b = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer()); return Array.prototype.map.call(new Uint8Array(b), function (x) { return ("0" + x.toString(16)).slice(-2); }).join(""); } catch (e) { return null; } }

  // Acordeón de la ficha (compartido por errores y capturas).
  async function capturas(c) {
    var esRevisor = !!(yo && yo.rol === "revisor");
    var cuerpo = el("div", { id: "rev-cuerpo" }); c.appendChild(cuerpo);
    var estado = { items: [], hist: [], pend: {}, rev: {}, actual: null, url: null, blob: null, ultima: null, ocupado: false, sug: null, pidiendo: false, prec: null, prog: null, n: 0, N: 0 };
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
    async function pedirIA() {
      var it = estado.actual; if (!it || estado.pidiendo) return;
      estado.pidiendo = true; aviso(""); pintarRev();
      var r = null;
      try { r = await cli.functions.invoke("admin-leer-captura", { body: { nombre: it.nombre } }); } catch (e) { r = { error: e }; }
      estado.pidiendo = false;
      if (estado.actual !== it) return;
      if (r && r.data && r.data.ok) estado.sug = lecturaIA(r); else fallaIA(r);
      pintarRev();
    }
    async function cargarImagen() {
      if (!estado.actual || !estado.actual.nombre) return;
      var r = await cli.storage.from("capturas").download(estado.actual.nombre).catch(function () { return { error: true }; });
      if (r && r.data) { estado.blob = r.data; estado.url = URL.createObjectURL(r.data); }
    }
    // «3 de 36»: cuántas lleva y cuántas trae la lista.
    function contar(ya) { estado.N = ya + Math.max(estado.items.length, revNivel === "pre_f" ? Number((estado.cola || {}).total || 0) : 0); }
    async function siguiente() {
      soltar(); estado.actual = estado.items.shift() || null; estado.n++;
      if (!estado.actual) { await cargarCola(); contar(estado.n - 1); estado.actual = estado.items.shift() || null; }
      await cargarImagen();
      pintarRev(); autoIA();
    }
    // Verifica con la IA sola al abrir cada captura (cada lectura queda registrada en verificaciones_ia para el costo).
    function autoIA() { if (esRevisor && estado.actual && estado.blob && !estado.sug && !estado.pidiendo) pedirIA(); }
    // Saltar sin calificar: › pasa al siguiente de la cola, ‹ vuelve al anterior que viste.
    async function saltar(d) {
      if (estado.ocupado || !estado.actual) return;
      if (d > 0) { if (!estado.items.length) return; soltar(); estado.hist.push(estado.actual); estado.actual = estado.items.shift(); estado.n++; }
      else { if (!estado.hist.length) return; soltar(); estado.items.unshift(estado.actual); estado.actual = estado.hist.pop(); estado.n--; }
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
      if (r && r.id) { var conSug = !!estado.sug; estado.ultima = it; estado.pend[it.nivel] = Math.max(0, (estado.pend[it.nivel] || 0) - 1); estado.rev[it.nivel] = (estado.rev[it.nivel] || 0) + 1; if (revNivel === "azar") { estado.pend.azar = Math.max(0, (estado.pend.azar || 0) - 1); estado.rev.azar = (estado.rev.azar || 0) + 1; } if (revNivel === "pre_no" && estado.pre) estado.pre.discrepancias = Math.max(0, (estado.pre.discrepancias || 0) - 1); if (revNivel === "pre_mu" && estado.mrev) { estado.mrev.hechas = (estado.mrev.hechas || 0) + 1; if (p.p_resultado === "correcta") estado.mrev.correctas = (estado.mrev.correctas || 0) + 1; else if (p.p_resultado === "falso_positivo" || p.p_resultado === "valores_mal") estado.mrev.errores = (estado.mrev.errores || 0) + 1; } if (conSug) await cargarPrecision(); await siguiente(); }
      else pintarRev();
    }
    function muestraFin() { var m = estado.mrev || {}; return m.total ? "Terminaste la muestra: " + (m.errores || 0) + " de " + (m.hechas || 0) + " tenían error aunque CHECA y la IA coincidían." : "Todavía no hay muestra."; }
    function hojaFalso(sugerido) {
      var h = hojaBase("hoja-rev", "¿Por qué no es oferta?", "Al tocar una se guarda y pasas al siguiente", [el("div", { clase: "grp n" }, REV_MOTIVOS.map(function (m) { return el("button", { type: "button", clase: "r opcion-rev", onclick: function () { h.remove(); guardar({ resultado: "falso_positivo", motivo: m[0] }); } }, [el("span", { clase: "sp" }, [el("b", { texto: m[1] }), cap(m[2])]), sugerido === m[0] ? cap("Lo dice la IA") : null, icono("ch")]); }))]);
      var f = h.querySelector("button.opcion-rev"); if (f) f.focus();
    }
    function comoVa() {
      var g = estado.prog, f = [], sum = function (k) { return g.apps.reduce(function (t, a) { return t + Number(a[k] || 0); }, 0); }, de = function (n) { return Number((g.apps.filter(function (x) { return x.app === n; })[0] || {}).evaluables || 0); };
      if (g) { var tot = sum("evaluables"), u = de("Uber"), d = de("DiDi"), il = sum("ilegibles"), listo = tot >= g.minimo && u >= g.minimo_app && d >= g.minimo_app;
        f.push(fila({ ico: "revisar", id: "rev-progreso", t: nfmt(tot) + " de " + nfmt(g.minimo), sub: (listo ? "Listo para arreglar la " : "Para empezar a arreglar la ") + g.version }), fila({ t: "Uber " + u + " · DiDi " + d, sub: "Mínimo " + g.minimo_app + " por app" + (il ? " · " + il + " ilegibles aparte" : "") })); }
      (estado.muestra || []).filter(function (x) { return x.revisadas > 0; }).slice(0, 4).forEach(function (x) { f.push(fila({ t: "Al azar: " + x.correctas + " de " + (x.evaluables !== undefined ? x.evaluables : x.revisadas) + " bien", sub: [x.app + " " + x.version, x.falso_positivo ? x.falso_positivo + " no eran oferta" : null, x.ilegibles ? x.ilegibles + (x.ilegibles === 1 ? " ilegible aparte" : " ilegibles aparte") : null].filter(Boolean).join(" · ") })); });
      var P = estado.prec; if (P && P.n > 0) f.push(fila({ t: "DeepSeek acertó " + P.aciertos + " de " + P.n, sub: P.n < (P.minimo || 30) ? "Pocos casos para opinar" : Math.round(P.aciertos / P.n * 100) + " %" }));
      return f.length ? grupo("Cómo va la revisión", f) : null;
    }
    function pintarRev() {
      cuerpo.textContent = ""; document.body.classList.remove("corrigiendo"); var it = estado.actual;
      if (!it) {
        var q = revNivel === "pre_f" ? "No quedan casos en esta lista." : revNivel === "pre_mu" ? muestraFin() : revNivel === "pre_no" ? "No quedan discrepancias por revisar." : "No quedan capturas por revisar aquí.";
        cuerpo.appendChild(cabCaso("Revisar")); cuerpo.appendChild(el("div", { clase: "grp vac", id: "rev-vacio" }, [el("b", { texto: "Listo" }), el("p", { clase: "t2", texto: q }), boton("Volver a la lista", function () { ir("revisar"); })])); return;
      }
      var rot = REV_COLORES.filter(function (k) { return k[0] === it.nivel; })[0] || [0, it.nivel], pop = popDeNombre(it.nombre), L = it.local || {}, I = it.ia || {}, S = estado.sug;
      var hayI = I.oferta === false || ["tarifa", "km", "min"].some(function (k) { return I[k] !== null && I[k] !== undefined; }), SV = S || (hayI ? I : null), vigS = S ? S.estado === "vigente" : hayI && I.oferta !== false, off = !esRevisor || estado.ocupado;
      cuerpo.appendChild(cabCaso("#" + it.id + " · " + rot[1], appTxt(it.app) + (it.version ? " " + it.version : "") + " · " + fechaHora(it.creado), estado.N ? estado.n + " de " + Math.max(estado.N, estado.n) : null));
      var ok1 = it.prerev && (it.prerev.motivo === "coincide" || (it.prerev.coincide && !it.ia2));
      var av = avisoCaso([it.muestra ? ["Muestra al azar: CHECA y las dos IA leyeron lo mismo", false] : null, it.prerev ? (ok1 ? frasePrimera("coincide", it.prerev.fuente !== "deepseek" && it.prerev.motivo !== "coincide") : frasePrimera(it.prerev.motivo, false, I)) : null, fraseHaiku(it), fraseCalculo(it)]);
      var pila = pilaRevision({ ocr: { tarifa: pop.tarifa, km: pop.km, min: pop.min, recKm: L.recKm, recMin: L.recMin }, ia: SV, iaVig: vigS, haiku: it.ia2 && !/^error/.test(String(it.ia2.motivo || "")) ? it.ia2.ia : null, decide: esRevisor, off: off, pidiendo: estado.pidiendo, clave: "cap-" + it.id,
        // V3.59: si lo marcado coincide con CHECA, CHECA tuvo razón.
        alVerificado: function (d, igualO, editado) { if (igualO) guardar({ resultado: "correcta" }); else guardar({ resultado: "valores_mal", tarifa: d.tarifa, km: d.km, min: d.min, nota: editado ? null : "IA tuvo razón", desglose: d }); },
        alNoOferta: function () { hojaFalso(SV && !vigS ? (SV.estado === "vencida" ? "vencida" : "no_oferta") : undefined); }, bloqueo: nota(textoSinPermiso("Tu rol es de solo lectura: no puedes revisar.")) });
      if (!estado.foto || estado.foto.u !== estado.url) estado.foto = { u: estado.url, n: marcoImg(estado.url, it.id) };   // la misma imagen no se vuelve a cargar
      var col = armarCaso(cuerpo, estado.foto.n, av, pila, comoVa());
      deslizar(col, estado.hist.length ? function () { saltar(-1); } : null, estado.items.length ? function () { saltar(1); } : null);
    }
    skeleton(cuerpo); await cargarPrecision();
    if (await cargarCola()) { contar(0); await siguiente(); } else { cuerpo.textContent = ""; cuerpo.appendChild(cabCaso("Revisar")); }
  }

  // Cuántas capturas esperan revisión (solo lectura; si falla, simplemente no se muestra).
  // ---------- Revisar › Historial: todas las lecturas del periodo (antes «Ofertas») ----------

  // ---------- Revisar: todas las capturas en una sola lista, con el filtro que tú elijas ----------
  // Qué campo difiere entre el Lector y la IA (o la referencia humana), como se ve en la lista.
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
  // V3.62 (Eduardo, 22 dic 2026): en la lista, cada dudosa dice qué dato no cuadró y quién no coincidió (primera IA o Haiku).
  function etiquetaDia(f) {
    var d = new Date(f); if (!f || isNaN(d)) return "Sin fecha";
    var dia = iso(d), hoyS = iso(new Date()), ayer = iso(new Date(Date.now() - 864e5));
    return dia === hoyS ? "Hoy" : dia === ayer ? "Ayer" : corto(dia);
  }
  // V3.26: los pop-ups van en tabla de una línea; errores y lecturas conservan su tarjeta.
  // Avance del día: cuántas revisaste hoy (solo en este teléfono; se reinicia cada día).
  // ---------- V3.16: tabla de resumen arriba de Hoy y Revisar (boceto de Eduardo) ----------
  // V3.67 (Eduardo, 22 dic 2026): fila «Azar» con la muestra del 5 %, aparte de los colores y de los errores.
  function datosGeneral(pide) {
    var v = verG || null;
    // V3.60: también cuántas aceptadas solas ya confirmó la segunda IA (Claude Haiku).
    return Promise.all([pide("admin_prerevision_tabla", { p_version: v }), pide("admin_revisar_tabla", { p_version: v, p_app: "uber" }), pide("admin_revisar_tabla", { p_version: v, p_app: "didi" }),
      pide("admin_ia2_resumen", { p_version: v })])
      .then(function (r) { return r.map(function (x) { return x && !x.error ? x : null; }); });
  }
  // sel: { kpi, tipo, col, app } de la lista de Revisar; en Hoy solo va marcada la columna Revisar.

  // ---------- Revisar: tres cuadros (Pendientes · Hechas · Todas), su desglose y la lista filtrada ----------
  // Orden de prioridad: verdes (dicen «Aceptar»), amarillos, rojos y al final los errores.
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

  // ---------- 04 Versiones ----------
  var MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  function corto(f) { if (!f) return "—"; var d = new Date(f); return isNaN(d) ? String(f).slice(0, 10) : d.getUTCDate() + " " + MESES[d.getUTCMonth()]; }
  function tasa(x, y) { return y ? x / y : null; }
  function calidadV(v) { return tasa(v.coinciden, v.con_referencia); }
  // Dispositivos por versión (SQL 014): la versión más reciente que mandó cada teléfono en los últimos 14 días.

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

  // ---------- 06 Auditoría IA ----------
  var ETIQ = { http_402: "Sin saldo en DeepSeek", http_401: "Clave de la IA rechazada", http_403: "Acceso de la IA rechazado", http_429: "Demasiadas peticiones a la IA", http_500: "Falla del servidor de la IA", http_502: "Falla del servidor de la IA", http_503: "IA no disponible", timeout: "Tardó demasiado", ninguno: "Ninguno acertó", ambos: "Los dos acertaron" };
  function legible(k) {
    var raw = String(k), e = ETIQ[raw.toLowerCase()]; if (e) return e;
    var s = raw.replace(/_/g, " ").replace(/\bacerto\b/gi, "acertó").replace(/^ia /i, "La IA ").replace(/^lector /i, "El lector ");
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  // ---------- 07 Configuración ----------
  function bytesLeg(n) { if (n === null || n === undefined) return "—"; n = Number(n); return n >= 1073741824 ? (n / 1073741824).toFixed(1) + " GB" : n >= 1048576 ? Math.round(n / 1048576) + " MB" : n >= 1024 ? Math.round(n / 1024) + " KB" : n + " B"; }
  // Supuestos de la cuenta «cuánto te queda»: se pueden cambiar y se recuerdan en este navegador.
  function supuestos() {
    var sp = { ingreso: 99, cambio: 18.5 };
    try { var g = JSON.parse(localStorage.getItem("checa-supuestos") || "null"); if (g && g.ingreso > 0 && g.cambio > 0) sp = { ingreso: Number(g.ingreso), cambio: Number(g.cambio) }; } catch (x) { /* sin almacenamiento */ }
    return sp;
  }

  // Diálogos: con uno abierto, el resto de la página no recibe foco ni toques (inert), Tab se queda dentro
  // y al cerrar el foco vuelve a donde estaba.
  var ultimoFoco = null, devolverFoco = null, modalActivo = false;
  document.addEventListener("focusin", function (ev) { if (!(ev.target.closest && ev.target.closest('[aria-modal="true"]'))) ultimoFoco = ev.target; });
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


  // Arriba, para toda la app: el periodo (uno solo) y la búsqueda.
  // V3.30: la versión se elige solo desde la tabla; el encabezado ya no lleva su botón.
  function elegirVersion(v) {
    verG = v; try { localStorage.setItem("checa-ver", v); } catch (e) { /* sin almacenamiento */ }
    F["f-version"] = ""; pag.errores = pag.ofertas = 1; cacheRev = { t: 0, d: {} }; contarUrgentes(); pintar();
  }

  setInterval(textoEstado, 30000);
  window.addEventListener("online", function () { textoEstado(); });
  window.addEventListener("offline", textoEstado);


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

  // Tema claro/oscuro: sigue al teléfono; el botón lo cambia a mano y lo recuerda (si el navegador lo permite).
  function temaActual() { var t = document.documentElement.getAttribute("data-theme"); return t || (window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"); }
  try { var gt = localStorage.getItem("checa-tema"); if (gt === "dark" || gt === "light") document.documentElement.setAttribute("data-theme", gt); } catch (e) { /* sin almacenamiento */ }

  // ---------- V4 (Eduardo, 2 ene 2027): diseño nuevo. Piezas comunes: filas, grupos, barras, subpantallas y hojas ----------
  var ICONOS = { hoy: "M4 11l8-7 8 7v9h-5v-6H9v6H4z", revisar: "M5 4h14v16H5zM9 12l2 2 4-4", calidad: "M5 20v-8M12 20V5M19 20v-12", ajustes: "M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4",
    ch: "M9 6l6 6-6 6", ab: "M6 9l6 6 6-6", ok: "M5 12l5 5 9-10", no: "M6 6l12 12M18 6L6 18", ojo: "M12 7v6M12 17v.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18", amp: "M4 9V4h5M20 15v5h-5M4 4l6 6M20 20l-6-6", vol: "M15 6l-6 6 6 6",
    pulso: "M3 12h4l3-7 4 14 3-7h4", bot: "M5 8h14v11H5zM12 8V4M9 13v.01M15 13v.01", llave: "M14 7a4 4 0 0 1 5 5l-8 8-4-4 8-8zM7 16l-3 4", vista: "M3 12s3-6 9-6 9 6 9 6-3 6-9 6-9-6-9-6zM12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4",
    marco: "M8 4H4v4M16 4h4v4M8 20H4v-4M16 20h4v-4M8 12h8", lapiz: "M4 20l1-5L16 4l4 4L9 19z", buscar: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14M16 16l4 4", dinero: "M12 3v18M16 8c0-2-2-3-4-3s-4 1-4 3 2 3 4 4 4 1 4 4-2 3-4 3-4-1-4-3",
    personas: "M9 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6M3 20c1-4 3-5 6-5s5 1 6 5M16 5a3 3 0 0 1 0 6M18 15c2 1 3 3 3 5", disco: "M5 6c0-2 14-2 14 0v12c0 2-14 2-14 0zM5 6c0 2 14 2 14 0M5 12c0 2 14 2 14 0", campana: "M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4",
    lista: "M9 6h11M9 12h11M9 18h11M4 6v.01M4 12v.01M4 18v.01", luna: "M20 14A8 8 0 1 1 10 4a6 6 0 0 0 10 10z", salir: "M14 4h5v16h-5M4 12h11M11 8l4 4-4 4", imagen: "M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15 9v.01", texto: "M5 6h14M12 6v13",
    comparar: "M7 4v16M17 4v16M4 8h6M14 15h6", telefono: "M7 3h10v18H7zM11 18h2", dado: "M5 5h14v14H5zM9 9v.01M15 9v.01M12 12v.01M9 15v.01M15 15v.01", reloj: "M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18", hoja: "M7 3h10v18H7zM10 8h4M10 12h4M10 16h2", borrar: "M9 6h11v12H9l-5-6zM12 10l4 4M16 10l-4 4" };
  function icono(id) { return sv("svg", { viewBox: "0 0 24 24", "aria-hidden": "true", class: "i" }, [sv("path", { d: ICONOS[id] })]); }
  function pt(tono) { return tono ? el("i", { clase: "pt " + tono, "aria-hidden": "true" }) : null; }
  function cap(t, id) { return el("span", { clase: "cap", id: id || null, texto: t }); }
  // Fila: { ico, pt, t, sub, der, derSub, tono, nodo, ir: [vista, parte], onclick, ch: false, id }
  function fila(o) {
    var toca = !!(o.ir || o.onclick), hijos = [o.ico ? icono(o.ico) : null, pt(o.pt), el("span", { clase: "sp" }, [el("b", { texto: o.t }), o.sub ? cap(o.sub, o.subId) : null]),
      o.der !== undefined && o.der !== null ? el("span", { clase: "rt" }, [el("b", {}, [pt(o.tono), String(o.der)]), o.derSub ? cap(o.derSub) : null]) : null, o.nodo || null, toca && o.ch !== false ? icono("ch") : null];
    if (o.ir) return el("a", { clase: "r", id: o.id, href: "#" + o.ir.filter(Boolean).join("/"), onclick: function (ev) { ev.preventDefault(); ir(o.ir[0], o.ir[1]); } }, hijos);
    return el(toca ? "button" : "div", { clase: "r", type: toca ? "button" : null, id: o.id, onclick: o.onclick || null }, hijos);
  }
  // Fila que se abre ahí mismo y muestra su explicación.
  function filaDet(o, cuerpo) {
    return el("details", { clase: "rd", id: o.id, "data-clave": o.clave }, [el("summary", { clase: "r" }, [o.ico ? icono(o.ico) : null, pt(o.pt), el("span", { clase: "sp" }, [el("b", { texto: o.t }), o.sub ? cap(o.sub) : null]),
      o.der !== undefined && o.der !== null ? el("span", { clase: "rt" }, [el("b", { texto: String(o.der) }), o.derSub ? cap(o.derSub) : null]) : null, icono("ab")]), el("div", { clase: "rd-c" }, cuerpo)]);
  }
  function grupo(t, filas, cuenta, id) { return el("section", { clase: "gru", id: id || null }, [t ? el("h2", { clase: "gt" }, [el("span", { texto: t }), cuenta ? cap(cuenta) : null]) : null, el("div", { clase: "grp" }, filas)]); }
  function nota(t, id) { return el("p", { clase: "cap nota", id: id || null, texto: t }); }
  function vacio(t) { return el("div", { clase: "grp" }, [el("div", { clase: "r" }, [el("span", { clase: "t2", texto: t })])]); }
  function boton(t, onclick, cls, id) { return el("button", { type: "button", clase: "btn" + (cls ? " " + cls : ""), id: id || null, texto: t, onclick: onclick }); }
  function cols(a, b) { return el("div", { clase: "g2" }, [el("div", {}, a), el("div", {}, b)]); }
  function heroe(rotulo, cifra, extra) { return el("div", { clase: "hero" }, [el("p", { clase: "t2", texto: rotulo }), el("div", { clase: "title" }, [cifra]), extra || null]); }
  // Barra con su meta (la rayita). Con menos de 30 casos va en gris: no alcanza para opinar.
  function barra(q, meta, poca) { var i = el("i"), b = el("div", { clase: "bb" + (poca ? " poca" : "") }, [i]); i.style.width = (q === null ? 0 : q * 100) + "%"; if (meta) { var u = el("u"); u.style.left = meta * 100 + "%"; b.appendChild(u); } return b; }
  function filaB(nombre, sub, q, n, meta, detalle) {
    var poca = meta && n < 30;
    return el("div", { clase: "r bq", title: detalle || null }, [el("div", { clase: "sp" }, [el("div", { clase: "bl" }, [el("b", { texto: nombre }), cap(sub + (poca && n ? " · pocos casos" : "")), el("b", { clase: "v" }, [meta && !poca && q !== null && q < meta ? pt("aviso") : null, pctE(q)])]), barra(q, meta, poca)])]);
  }
  function interruptor(id, on, etiqueta, onclick, off) { return el("button", { type: "button", role: "switch", id: id, clase: "swb", "aria-checked": String(!!on), "aria-label": etiqueta, disabled: off ? "" : null, onclick: onclick }, [el("span", { clase: "sw" })]); }
  function periodoTxt() { return dias === 1 ? "desde ayer" : "últimos " + dias + " días"; }
  function segs(ms) { return ms === null || ms === undefined ? "—" : (ms / 1000).toFixed(1) + " s"; }
  function sinSk(c) { var s = c.querySelector(".skeleton"); if (s) s.remove(); }
  function fallo(msg) { return el("div", { clase: "grp fallo", role: "status" }, [el("p", { texto: msg }), boton("Reintentar", function () { pintar(); }, "sec")]); }
  function hojaBase(id, titulo, texto, hijos) {
    var viejo = document.getElementById(id); if (viejo) viejo.remove();
    var h = el("div", { id: id, clase: "hoja", role: "dialog", "aria-modal": "true", "aria-label": titulo }, [
      el("div", { clase: "velo", onclick: function () { h.remove(); } }), el("div", { clase: "hj" }, [el("span", { clase: "asa", "aria-hidden": "true" }), el("h2", { clase: "head", texto: titulo }), texto ? el("p", { clase: "t2", texto: texto }) : null].concat(hijos))]);
    document.addEventListener("keydown", function tecla(ev) { if (!h.isConnected) document.removeEventListener("keydown", tecla); else if (ev.key === "Escape") { h.remove(); document.removeEventListener("keydown", tecla); } });
    document.body.appendChild(h); return h;
  }
  function hojaConfirmar(titulo, texto, textoSi, onSi) {
    var si = boton(textoSi, async function () { si.disabled = true; si.textContent = "Guardando…"; var ok = await onSi(); if (ok) h.remove(); else { si.disabled = false; si.textContent = textoSi; } }, "", "conf-si");
    var h = hojaBase("hoja-conf", titulo, texto, [si, boton("Cancelar", function () { h.remove(); }, "sec", "conf-no")]);
    h.querySelector("#conf-no").focus();
  }
  function aviso(t, reintentar, detalle) {
    var a = document.getElementById("aviso"); a.textContent = "";
    if (!t) { a.hidden = true; return; }
    var sinRed = reintentar && navigator.onLine === false, mm = Math.floor((Date.now() - ultima) / 60000);
    a.appendChild(el("div", { clase: "sp" }, [el("b", { texto: sinRed ? "Sin internet. Toca Reintentar cuando vuelva la señal." : t }), reintentar ? cap("Último dato bueno: " + (mm < 1 ? "hace un momento" : "hace " + mm + " min")) : null, detalle && !sinRed ? cap(detalle) : null]));
    a.appendChild(el("button", { type: "button", clase: "rd48", "aria-label": "Cerrar aviso", onclick: function () { aviso(""); } }, [icono("no")]));
    if (reintentar) a.appendChild(boton("Reintentar", function () { pintar(); }, "sec"));
    a.hidden = false;
  }
  function barrasDia(h) {
    if (!h.length) return el("p", { clase: "t2", texto: "Sin datos en este periodo." });
    var v = h.map(function (x) { return Number(x.lecturas) || 0; }), mx = Math.max.apply(null, v) || 1, u = h.length - 1;
    return el("div", { clase: "gf" }, [el("div", { clase: "brs" + (h.length > 14 ? " junto" : ""), role: "img", "aria-label": "Lecturas por día: " + h.map(function (x, k) { return corto(x.dia) + " " + nfmt(v[k]); }).join(", ") }, v.map(function (n, k) { var i = el("i", { clase: k === u ? "u" : "", title: corto(h[k].dia) + ": " + nfmt(n) + " lecturas" }); i.style.height = Math.max(3, n / mx * 100) + "%"; return i; })),
      el("div", { clase: "bl cap" }, [el("span", { texto: corto(h[0].dia) }), el("span", { texto: corto(h[u].dia) + " · " + nfmt(v[u]) })])]);
  }
  function skeleton(c) { c.appendChild(el("div", { clase: "skeleton", "aria-busy": "true" }, [el("i"), el("i"), el("i")])); }

  // ---------- Hoy ----------
  var EFIC = [["ocr_hechos", "Leídas"], ["saltados_cambios", "Sin cambios"], ["saltados_repetidos", "Repetidas"], ["ocupado", "Ocupadas"], ["fallidas", "Fallidas"]];
  function filasEfic(x) { var n = Number(x.intentadas || 0); return EFIC.map(function (e) { var m = e[0] === "fallidas" ? Number(x[e[0]] || 0) / n > 0.05 : e[0] === "ocupado" && Number(x[e[0]] || 0) / n > 0.2; return fila({ t: e[1], der: pctDe(x[e[0]], n), derSub: nfmt(x[e[0]]), tono: m ? "mal" : null }); }); }
  function bloqueEficiencia(d) {
    var vs = (d && d.versiones || []).filter(function (x) { return Number(x.intentadas || 0) > 0; });
    if (!vs.length) return null;
    return el("div", { id: "eficiencia" }, vs.map(function (x) { return grupo("Eficiencia · " + x.version, filasEfic(x), nfmt(x.intentadas) + " capturas · " + x.conductores + (Number(x.conductores) === 1 ? " equipo" : " equipos")); }).concat([nota("En rojo: fallidas arriba de 5 % u ocupadas arriba de 20 %.")]));
  }
  async function hoyLecturas(c) {
    skeleton(c); var hr = hoyRango(), x = await llamar("admin_resumen_hora", { desde: hr.desde, hasta: hr.hasta, p_version: verG || null }, true); sinSk(c);
    var t = x && !x.error && x.total;
    if (!t || !Number(t.intentadas || 0)) { c.appendChild(vacio("Hoy todavía no hay lecturas de esta versión.")); return; }
    c.appendChild(heroe("Capturas que intentó leer hoy", nfmt(t.intentadas))); c.appendChild(grupo(null, filasEfic(t))); c.appendChild(nota("En rojo: fallidas arriba de 5 % u ocupadas arriba de 20 %."));
  }
  async function saludLimpia() {
    var r = rango(), d = await llamar("admin_salud", { desde: r.desde, hasta: r.hasta }, true); if (!d) return null;
    // V3.64 (Eduardo, 22 dic 2026): Mercado Pago ya no se usa; Cobros solo vigila Google Play.
    d.componentes = (d.componentes || []).filter(function (x) { return x.clave !== "mercado_pago"; });
    d.atencion = (d.atencion || []).filter(function (x) { return x.componente !== "mercado_pago"; });
    var g = d.estado_general;
    // Cobros todavía no aplica: si solo falta medir eso, el sistema está bien.
    if (g === "amarillo_parcial" && !d.componentes.some(function (x) { return (x.estado === "sin_comprobar" || x.estado === "sin_datos") && x.clave !== "play_billing"; })) g = "verde";
    d.general = g; d.pasos = PASOS.map(function (p) { return pasoEstado(p, d.componentes); });
    d.sanos = d.pasos.filter(function (x) { return x.estado === "operativo"; }).length; d.medibles = PASOS.filter(function (q) { return !q.noAplica; }).length;
    d.rotos = d.pasos.filter(function (x) { return x.estado === "fuera_de_servicio" || x.estado === "degradado"; }).map(function (x) { return x.paso.nombre; });
    return d;
  }
  function pasoDe(x) { var p = PASOS.filter(function (q) { return q.claves.indexOf(x.clave) >= 0; })[0]; return p ? p.nombre : ""; }
  async function hoySistema(c) {
    skeleton(c); var d = await saludLimpia(); sinSk(c); if (!d) return;
    var v = VEREDICTO[d.general] || VEREDICTO.gris, G = [["Con problemas", ["fuera_de_servicio", "degradado"]], ["Funcionan", ["operativo"]], ["Aún no se sabe", ["sin_comprobar", "sin_datos", "no_aplicable"]]], con = [].concat.apply([], G.map(function (g) { return g[1]; }));
    c.appendChild(heroe("Partes sanas", d.sanos + " de " + d.medibles, el("p", { clase: "cap nota2", texto: d.rotos.length ? "Falla: " + d.rotos.join(", ") + "." : v[1] })));
    G.forEach(function (g, gi) {
      var l = d.componentes.filter(function (x) { return g[1].indexOf(x.estado) >= 0 || (gi === 2 && con.indexOf(x.estado) < 0); }); if (!l.length) return;
      c.appendChild(grupo(g[0], l.map(function (x) {
        var q = PREGUNTA[x.clave] || [x.nombre, x.nombre], al = d.atencion.filter(function (a) { return a.componente === x.clave; })[0], ds = al ? destinoAlerta(al) : null;
        return filaDet({ t: q[0], clave: x.clave, sub: pasoDe(x) + " · " + (TEXTO[x.estado] || x.estado), ico: gi === 1 ? "ok" : null, pt: gi === 0 ? (x.estado === "degradado" ? "aviso" : "mal") : gi === 2 ? "nd" : null }, [
          el("p", { texto: q[1] }), al ? el("p", {}, [el("b", { texto: aclaracion(al) || al.descripcion })]) : null,
          cap(x.nombre + ". Cómo se comprueba: " + txt(x.comprobacion) + "."), cap("Última vez: " + (x.ultima_comprobacion ? fechaHora(x.ultima_comprobacion) : "—") + (x.ms ? " · tarda " + x.ms + " ms" : "")),
          x.k !== undefined ? cap(casos(x.k, x.n)) : null, cap("Depende de: " + ((x.depende_de || []).join(", ") || "nada más")), ds ? boton(ds[1], function () { ir(ds[0], ds[2]); }, "sec") : null]);
      }), l.length + (l.length === 1 ? " prueba" : " pruebas")));
    });
  }
  async function hoyComoVa(c) {
    skeleton(c); var r = rango(), rs = await Promise.all([saludLimpia(), llamar("admin_costos", { desde: r.desde, hasta: r.hasta }, true)]), d = rs[0], k = rs[1]; sinSk(c); if (!d) return;
    var P = {}; (d.indicadores || []).forEach(function (i) { P[i.clave] = i; });
    var val = function (i) { var v = i.valor === undefined || i.valor === null ? (i.k !== undefined && i.n ? i.k / i.n : null) : i.valor; return v === null ? "—" : i.unidad && i.unidad.indexOf("proporci") === 0 ? pct(v) : nfmt(v); };
    var L = P.lecturas, E = P.tasa_errores, B = P.calidad_interpretacion, g = (k && k.por_modelo || []).reduce(function (s, x) { return s + Number(x.usd || 0); }, 0), h = d.historia || [];
    c.appendChild(heroe("Lecturas", L ? val(L) : "—", el("div", { clase: "grp" }, [barrasDia(h)])));
    if (h.length && h.length < dias) c.appendChild(nota("Solo hay datos de los últimos " + h.length + (h.length === 1 ? " día." : " días.")));
    c.appendChild(grupo(null, [E ? fila({ ico: "ojo", t: "Con error", sub: E.n ? nfmt(E.k) + " de " + nfmt(E.n) : "Aún sin casos", der: val(E), ir: ["calidad", "versiones"] }) : null,
      B ? fila({ ico: "ok", t: "Bien leídas", sub: B.n ? nfmt(B.k) + " de " + nfmt(B.n) + (B.n < 30 ? " · pocos casos para opinar" : "") : "Aún sin casos", der: val(B), ir: ["calidad", "ia"] }) : null,
      k ? fila({ ico: "dinero", t: "Gasto en IA", sub: "USD, " + periodoTxt(), der: (k.por_modelo || []).length ? "$" + g.toFixed(2) : "—", ir: ["ajustes", "costos"] }) : null]));
  }
  // Modelo de la tabla de revisiones: los mismos números de siempre (V3.16 a V3.85), sin dibujo.
  // null = no aplica; undefined = no cargó (la suma tampoco se muestra).
  var TG_GRUPOS = [["pend", "Por revisar"], ["pre_si", "Solas"], ["rev", "Hechas"]], TG_COLOR = { verde: "ok", amarillo: "aviso", rojo: "mal" };
  function modeloTabla(D) {
    var pre = D[0], hechas = { uber: D[1], didi: D[2] }, C3 = ["verde", "amarillo", "rojo"];
    function suma(l) { return l.some(function (x) { return x === undefined; }) ? undefined : l.reduce(function (t, x) { return t + (x || 0); }, 0); }
    function valor1(f, g, app) {
      if (g === "todo") return suma(TG_GRUPOS.map(function (x) { return valor1(f, x[0], app); }));
      if (f === "ofertas") return suma(C3.map(function (c) { return valor1(c, g, app); }));
      var h = hechas[app];
      if (f === "error") return g === "pre_si" ? null : h ? C3.reduce(function (t, c) { return t + Number((h[c] || {})[g === "pend" ? "err_pend" : "err_rev"] || 0); }, 0) : undefined;
      if (f === "azar") return g === "pre_si" ? null : !pre ? undefined : C3.reduce(function (t, c) { return t + Number((((pre[c] || {})[app]) || {})[g === "pend" ? "mu_pend" : "mu_hechas"] || 0); }, 0);
      if (g === "rev") return !h || !pre ? undefined : Math.max(0, Number((h[f] || {}).pop_rev || 0) - Number((((pre[f] || {})[app]) || {}).mu_hechas || 0));
      if (!pre) return undefined;
      var p = (pre[f] || {})[app] || {};   // V3.45: la muestra al azar (5 %) se revisa; el resto de coincidencias se aceptan solas
      return g === "pend" ? Number(p.no || 0) : Math.max(0, Number(p.si || 0) - Number(p.mu_pend || 0));
    }
    function contar(kpi, tipo, col, app) {
      var f = tipo === "error" || tipo === "azar" ? [tipo] : col ? [col] : tipo === "pop" ? C3 : C3.concat(["error", "azar"]);
      return suma([].concat.apply([], f.map(function (x) { return (app ? [app] : ["uber", "didi"]).map(function (a) { return valor1(x, kpi, a); }); })));
    }
    var i2 = D[3], s2 = function (k) { return ["uber", "didi"].reduce(function (t, a) { return t + Number(((i2 || {})[a] || {})[k] || 0); }, 0); }, p2 = [];
    if (s2("dos_ia")) p2.push(nfmt(s2("dos_ia")) + " con las dos IA de acuerdo"); if (s2("espera")) p2.push(nfmt(s2("espera")) + " en espera de la segunda"); if (s2("a_revisar")) p2.push(nfmt(s2("a_revisar")) + " que la segunda mandó a revisar");
    return { v: valor1, contar: contar, n: function (x) { return x === undefined ? "—" : nfmt(x || 0); }, nota: p2.length ? "De las solas: " + p2.join(", ").replace(/, ([^,]*)$/, " y $1") + "." : null };
  }
  function irLista(kpi, tipo, col, app) { F = { "f-kpi": kpi, "f-tipo": tipo || "", "f-col": col || "", "f-app": app || "" }; pag.errores = pag.ofertas = 1; scrollErrores = 0; }
  function segGrupos(M, kpi, alTocar) {
    return el("div", { clase: "seg", role: "group", "aria-label": "Qué casos ver" }, TG_GRUPOS.map(function (g) { return el("button", { type: "button", id: "tg-" + g[0], "aria-pressed": String(kpi === g[0]), onclick: function () { alTocar(g[0]); } }, [el("b", { texto: M.n(M.contar(g[0])) }), cap(g[1])]); }));
  }
  var TG_LARGA = [["verde", "Aceptar"], ["amarillo", "Considerar"], ["rojo", "Rechazar"], ["error", "Errores"], ["azar", "Al azar"]], TG_CORTA = [["ofertas", "Ofertas"], ["error", "Errores"], ["azar", "Al azar"]];
  // Tabla de un solo grupo. Todo se toca: número, renglón, app o total. sel = { tipo, col, app } marca lo elegido.
  function tablaCorta(M, kpi, filas, sel, tocar) {
    var de = function (f) { return f === "error" || f === "azar" ? [f, ""] : ["pop", f === "ofertas" ? "" : f]; };
    var on = function (t, c, a) { return sel && (sel.tipo || "") === t && (sel.col || "") === c && (sel.app || "") === a && (t || c || a) ? " on" : ""; };
    var b = function (texto, t, c, a, cls, etq) { return el("button", { type: "button", clase: "ce" + (cls || "") + on(t, c, a), "aria-pressed": String(!!on(t, c, a)), "aria-label": etq || null, "data-c": [t, c, a].join("-"), onclick: function () { tocar(t, c, a); } }, texto instanceof Array ? texto : [texto]); };
    return el("div", { clase: "grp tb", id: "tabla-general" }, [el("div", { clase: "tr cap" }, [el("span"), b("Uber", "", "", "uber"), b("DiDi", "", "", "didi"), el("span", { texto: "Total" })])]
      .concat(filas.map(function (f) { var d = de(f[0]); return el("div", { clase: "tr" }, [b([pt(TG_COLOR[f[0]]), f[1]], d[0], d[1], "", " ini")].concat(["uber", "didi"].map(function (a) { var x = M.n(M.v(f[0], kpi, a)); return b(x, d[0], d[1], a, "", f[1] + ", " + appTxt(a) + ": " + x); }), [el("b", { texto: M.n(M.contar(kpi, d[0], d[1], "")) })])); }),
        [el("div", { clase: "tr" }, [el("b", { texto: "Total" }), el("b", { texto: M.n(M.contar(kpi, "", "", "uber")) }), el("b", { texto: M.n(M.contar(kpi, "", "", "didi")) }), el("b", { texto: M.n(M.contar(kpi)) })])]));
  }
  // Tabla completa (tablet): los tres grupos a la vez.
  function tablaAncha(M, tocar) {
    var celda = function (t, k, ti, a, etq) { return el("button", { type: "button", clase: "ce", "aria-label": etq + ": " + t, onclick: function () { tocar(k, ti, "", a); } }, [t]); };
    return el("div", { clase: "grp tg" }, [el("div", { clase: "tr cap" }, [el("span")].concat(TG_GRUPOS.map(function (g, k) { return el("button", { type: "button", clase: "dd" + (k ? "" : " on"), onclick: function () { tocar(g[0], "", "", ""); } }, [el("b", { texto: M.n(M.contar(g[0])) }), g[1]]); }), [el("button", { type: "button", clase: "dd uno", onclick: function () { tocar("todo", "", "", ""); } }, [el("b", { texto: M.n(M.contar("todo")) }), "Total"])])),
      el("div", { clase: "tr cap" }, [el("span")].concat([].concat.apply([], TG_GRUPOS.map(function () { return [el("span", { texto: "Uber" }), el("span", { texto: "DiDi" })]; })), [el("span")]))].concat(TG_CORTA.map(function (f) {
        var ti = f[0] === "ofertas" ? "pop" : f[0];
        return el("div", { clase: "tr" }, [el("span", { texto: f[1] })].concat([].concat.apply([], TG_GRUPOS.map(function (g) { return ["uber", "didi"].map(function (a) { return celda(M.n(M.v(f[0], g[0], a)), g[0], ti, a, f[1] + ", " + g[1] + ", " + appTxt(a)); }); })), [el("b", { texto: M.n(M.contar("todo", ti)) })])); })));
  }
  async function inicio(c) {
    skeleton(c);
    var pSalud = saludLimpia(), hr = hoyRango(), pRh = llamar("admin_resumen_hora", { desde: hr.desde, hasta: hr.hasta, p_version: verG || null }, true);
    contarUrgentes();
    var M = modeloTabla(await datosGeneral(function (fn, args) { return llamar(fn, args, true); })); sinSk(c);
    var n = M.contar("pend"), kpi = "pend", alerta = el("div", { id: "alertas" }), corta = el("div", { clase: "solo-tel" });
    var abrir = function (k, t, co, a) { irLista(k, t, co, a); ir("revisar"); };
    function pintarCorta() { corta.textContent = ""; corta.appendChild(segGrupos(M, kpi, function (k) { kpi = k; pintarCorta(); })); corta.appendChild(tablaCorta(M, kpi, TG_CORTA, null, function (t, co, a) { abrir(kpi, t, co, a); })); }
    pintarCorta();
    var ancha = tablaAncha(M, abrir); ancha.classList.add("solo-tab");
    // V3.85 (Eduardo, 23 dic 2026): la tabla sale en cuanto llega; el estado del sistema (lo más lento) aparece después.
    var sis = el("div", { id: "estado-general" }, [fila({ ico: "pulso", t: "Revisando el sistema…" })]), pre = PRE.nodo = el("div", { id: "pre-hoy" }), lec = el("div"), mej = el("div", { id: "mejoras" });
    c.appendChild(alerta);
    c.appendChild(cols([heroe("Por revisar", M.n(n)), corta, ancha, M.nota ? nota(M.nota, "tg-ia2") : null,
      el("button", { type: "button", clase: "btn", id: "meta-empezar", disabled: n ? null : "", texto: n ? "Revisar " + M.n(n) : n === 0 ? "Todo al día" : "Sin datos", onclick: function () { irLista("pend"); autoEmpezar = true; ir("revisar"); } }), mej],
      [el("section", { clase: "gru" }, [el("h2", { clase: "gt", texto: "Sistema" }), el("div", { clase: "grp" }, [sis, pre, lec, el("div", {}, [fila({ ico: "calidad", t: "Cómo va" + (verG ? " la " + verG : ""), sub: "Lecturas, errores y gasto, " + periodoTxt(), ir: ["hoy", "como-va"] })])])])]));
    tarjetaFlujo(mej); pintarPre(); preEstado();
    pRh.then(function (x) { var t = x && !x.error && x.total, k = t && Number(t.intentadas || 0); if (!k) return; lec.appendChild(fila({ ico: "marco", t: "Lecturas de hoy", id: "linea-lectura", pt: eficAlerta(t) ? "mal" : null, sub: pctDe(t.ocr_hechos, k) + " leídas · " + pctDe(Number(t.saltados_cambios || 0) + Number(t.saltados_repetidos || 0), k) + " saltadas · " + pctDe(t.fallidas, k) + " fallidas", ir: ["hoy", "lecturas"] })); }).catch(function () { /* sin línea */ });
    var d = await pSalud; sis.textContent = "";
    if (!d) { sis.appendChild(fila({ ico: "ojo", t: "No se pudo cargar el sistema", sub: "Toca para reintentar", onclick: function () { pintar(); } })); return; }
    var sm = d.pasos.filter(function (x) { return ["operativo", "degradado", "fuera_de_servicio"].indexOf(x.estado) < 0; }).map(function (x) { return x.paso.nombre; });
    sis.appendChild(fila({ ico: "pulso", t: (VEREDICTO[d.general] || VEREDICTO.gris)[0], pt: d.general === "rojo" ? "mal" : d.rotos.length ? "aviso" : null, sub: d.sanos + " de " + d.medibles + " partes sanas" + (d.rotos.length ? " · falla " + d.rotos.join(", ") : sm.length ? " · " + sm.join(", ") + " sin medir" : ""), ir: ["hoy", "sistema"] }));
    await pintarAlertas(alerta, d);
  }
  async function pintarAlertas(caja, d) {
    var GR = { alta: 0, media: 1, baja: 2 }, g = function (x) { return GR[x.gravedad] === undefined ? 3 : GR[x.gravedad]; };
    // «Errores sin referencia humana» ya lo dice la tabla.
    var atn = d.atencion.filter(function (a) { return a.componente !== "revision_humana"; }).sort(function (x, y) { return g(x) - g(y); }); if (!atn.length) return;
    // La alerta de la IA trae su acción a la mano: apagarla sin ir a Ajustes (solo un revisor puede).
    var ie = null;
    if (yo && yo.rol === "revisor" && atn.some(function (a) { return a.componente === "revision_ia"; })) { try { var x = await cli.rpc("admin_ia_estado"); ie = x && x.data && !x.data.error ? x.data : null; } catch (e) { ie = null; } }
    var una = function (a) {
      var ds = destinoAlerta(a), ap = a.componente === "revision_ia" && ie && ie.vision;
      return el("div", { clase: "grp alx alerta " + a.gravedad }, [filaDet({ ico: "ojo", pt: a.gravedad === "alta" ? "mal" : a.gravedad === "media" ? "aviso" : null, t: a.titulo, sub: aclaracion(a) || a.descripcion }, [cap(a.evidencia)]),
        el("div", { clase: ap ? "dos2" : "" }, [boton(ap ? "Ver detalle" : ds[1], function () { ir(ds[0], ds[2]); }, "sec"), ap ? boton("Apagar IA", function () {
          hojaConfirmar("¿Apagar la lectura de imagen?", "Los teléfonos dejarán de mandar la imagen a la IA y seguirán solo con su lector. Tarda unos 30 segundos en llegar a todos. Puedes volver a encenderla en Ajustes.", "Sí, apagar",
            async function () { var r = await llamar("admin_ia_interruptor", { p_que: "vision", p_activo: false }); if (r && r.ok) { toast("Lectura de imagen apagada"); pintar(); return true; } return false; }); }, "sec", "apagar-ia") : null])]);
    };
    var y = window.scrollY, h0 = caja.offsetHeight;
    atn.slice(0, 3).forEach(function (a) { caja.appendChild(una(a)); });
    if (atn.length > 3) caja.appendChild(el("details", { clase: "mas" }, [el("summary", { texto: "Ver " + (atn.length - 3) + " avisos más" })].concat(atn.slice(3).map(una))));
    if (y > h0) window.scrollTo(0, y + caja.offsetHeight - h0);   // si ya ibas más abajo, la pantalla no brinca
  }
  function tarjetaFlujo(caja) {
    cargarFlujo().then(function (j) {
      if (!j) { caja.appendChild(grupo("Mejoras", [fila({ ico: "llave", t: "No se pudo cargar el plan de mejoras" })])); return; }
      var pi = proximoInforme(j.informe), u = (j.arreglos || [])[(j.arreglos || []).length - 1];
      caja.appendChild(grupo("Mejoras", [fila({ ico: "llave", t: j.en_curso && j.en_curso.problema ? j.en_curso.problema : "Ningún problema en curso", sub: pi ? "Próximo informe: " + pi.texto : null }),
        u ? fila({ ico: "ok", t: u.titulo + " · " + u.app, sub: "Último arreglo: " + u.arregladas + " arregladas, " + u.rotas + " rotas", ir: ["calidad", "versiones"] }) : null], null, "flujo"));
    });
  }
  function bloqueArreglos() {
    var caja = el("div", { id: "arreglos" });
    cargarFlujo().then(function (j) {
      var A = j && j.arreglos ? j.arreglos.slice().reverse() : null;
      caja.appendChild(grupo("Arreglos", !A ? [fila({ t: "No se pudo cargar el historial" })] : !A.length ? [fila({ t: "Todavía no hay arreglos" })] : A.map(function (a) {
        var f = fila({ t: a.titulo, sub: a.app + " · " + semanaCorta(a.fecha) + " · " + a.antes + " → " + a.despues + " de " + a.total, der: "+" + a.arregladas, derSub: a.rotas + " rotas", tono: a.rotas ? "aviso" : null }); if (a.apk) f.title = "APK " + a.apk; return f; })));
    });
    return caja;
  }
  // Pre-revisión con IA: el servidor lee solo; aquí se ve, se pausa y se abren las discrepancias.
  function resNivel() {
    var S = { uber: { n: 0, si: 0 }, didi: { n: 0, si: 0 } }, N = PRE.niv || {}, l = [];
    [["verde", "Aceptar"], ["amarillo", "Considerar"], ["rojo", "Rechazar"]].forEach(function (k) {
      var A = N[k[0]] || {}, u = A.uber || { n: 0, si: 0 }, d = A.didi || { n: 0, si: 0 }; if (!(u.n + d.n)) return;
      [["uber", u], ["didi", d]].forEach(function (p) { S[p[0]].n += p[1].n; S[p[0]].si += p[1].si; }); l.push([k, u, d]); });
    return { l: l, S: S, p: function (x) { return x.n ? Math.round(100 * x.si / x.n) + " %" : "—"; } };
  }
  function infoPre() {
    var t = [], A = PRE.auto, C = PRE.cor || {}, sin = PRE.tope >= 100000;
    if (PRE.hoy !== null) t.push(nfmt(PRE.hoy) + (sin ? "" : " de " + PRE.tope) + " leídas hoy"); if (PRE.pendientes !== null) t.push(nfmt(PRE.pendientes) + " por leer");
    if (A && !A.activo) t.push("en pausa" + (A.pausa ? ": " + (PRE_PARAR[A.pausa] || A.pausa) : "")); else if (!PRE.corriendo && PRE.parar && PRE.parar !== "sin_pendientes") t.push(PRE_PARAR[PRE.parar] || PRE.parar);
    if (PRE.corriendo && C.leidas > 0 && PRE.pendientes) t.push("falta " + duracion((Date.now() - Date.parse(C.creado)) / C.leidas * PRE.pendientes));
    if (A && A.activo && A.version && verG && A.version !== verG) t.push("lee la " + A.version); if (PRE.error) t.push(PRE.error);
    return t.join(" · ") || "Consultando…";
  }
  function pintarPre() {
    var N = PRE.nodo, D = PRE.det, esRev = !!(yo && yo.rol === "revisor"), A = PRE.auto, r = resNivel();
    if (N) { N.textContent = ""; N.appendChild(fila({ ico: "bot", t: "Pre-revisión automática", sub: infoPre() + (esRev ? "" : " · solo un revisor puede pausarla"), nodo: interruptor("pre-boton", A && A.activo, "Pre-revisión automática", alternarAuto, !A || !esRev) }));
      if (r.l.length) N.appendChild(fila({ ico: "vista", t: "Coinciden con la IA", sub: "Uber " + r.p(r.S.uber) + " · DiDi " + r.p(r.S.didi) + ". Coincidir no es acertar", ir: ["hoy", "coincidencia"] })); }
    if (D && D.isConnected) {
      D.textContent = ""; var R = PRE.res || {}, T = ["uber", "didi"].reduce(function (s, a) { var x = R[a] || {}; s.n += Number(x.leidas || 0); s.no += Number(x.no_coinciden || 0) + Number(x.fallas || 0); return s; }, { n: 0, no: 0 });
      D.appendChild(heroe("Leídas hoy por la IA", PRE.hoy === null ? "—" : nfmt(PRE.hoy), el("p", { clase: "cap nota2", texto: infoPre() })));
      if (!r.l.length) { D.appendChild(vacio("Todavía no hay lecturas que comparar en esta versión.")); return; }
      var tr = function (t, u, d, no, c, b) { return el("div", { clase: "tr" }, [el(b ? "b" : "span", {}, [pt(TG_COLOR[c]), t]), el(b ? "b" : "span", { texto: r.p(u) }), el(b ? "b" : "span", { texto: r.p(d) }), el("b", { texto: nfmt(no) })]); };
      D.appendChild(el("div", { clase: "grp tb" }, [el("div", { clase: "tr cap" }, ["", "Uber", "DiDi", "No"].map(function (x) { return el("span", { texto: x }); }))].concat(r.l.map(function (f) { return tr(f[0][1], f[1], f[2], f[1].n - f[1].si + f[2].n - f[2].si, f[0][0]); }), [tr("Total", r.S.uber, r.S.didi, r.S.uber.n - r.S.uber.si + r.S.didi.n - r.S.didi.si, "", true)])));
      D.appendChild(nota("Cuánto leyó igual que CHECA. Coincidir no es acertar. «No» cuenta las que no coincidieron."));
      if (T.no) D.appendChild(boton("Revisar las " + nfmt(T.no) + " discrepancias", function () { revNivel = "pre_f"; FT = { tipo: { pre_no: true, pre_mu: true }, color: {}, app: {} }; ir("revisar", "capturas"); }, "", "pre-ir-disc"));
    }
  }
  async function hoyCoincidencia(c) { PRE.nodo = null; PRE.det = el("div"); c.appendChild(PRE.det); pintarPre(); await preEstado(); }

  // ---------- Calidad ----------
  function valInd(i) { var v = i.valor === undefined || i.valor === null ? (i.k !== undefined && i.n ? i.k / i.n : null) : i.valor; return v === null ? "—" : i.unidad && i.unidad.indexOf("proporci") === 0 ? pct(v) : isNaN(Number(v)) ? String(v) : Number(v).toLocaleString("en-US"); }
  function barraEf(nombre, x, sub) { return filaB(nombre, sub || nfmt(x.n) + (x.n === 1 ? " verificada" : " verificadas"), x.q, x.n, META_LECTURA); }
  async function calidad(c) {
    skeleton(c); var e = await llamar("admin_efectividad", { p_version: verG || null }, true); sinSk(c);
    var A = [], B = [], sIa = cap("Comparada con lo que tú verificaste"), sEx = cap("Banco y capturas que verificaste");
    if (!e || !e.total) A.push(vacio("No se pudieron calcular las lecturas correctas."));
    else {
      var t = e.total, a = aciertoSolas(t), E = efect(t, a), ap = e.apps || {}, big = barra(E.q, META_LECTURA, E.n < 30); big.classList.add("gr");
      var falta = E.pend ? "Faltan " + nfmt(E.pend) + " por revisar" + (Number(t.sin_pre) ? ", " + nfmt(t.sin_pre) + " de ellas sin lectura de la IA" : "") + ". " : "Nada pendiente por revisar. ";
      A.push(heroe("Lecturas correctas", pctE(E.q), el("div", { id: "efectividad" }, [big, el("p", { clase: "cap nota2", texto: E.q === null ? "Todavía no hay lecturas verificadas." : nfmt(E.bien) + " de " + nfmt(E.den) + (E.conSol ? " contando las aceptadas solas" : " verificadas por ti") + " · meta " + Math.round(META_LECTURA * 100) + " %" + (E.n < 30 ? " · pocos casos para opinar" : "") }),
        cap(falta + (E.conSol ? (E.pend ? "Puede quedar entre " + pctE(E.peor) + " y " + pctE(E.mejor) + "." : "") : E.sol ? "Las " + nfmt(E.sol) + " aceptadas solas se suman al revisar 30 coincidencias (van " + nfmt(t.coinc_rev) + ")." : ""))])));
      A.push(grupo("Por app", [["Uber", ap.uber], ["DiDi", ap.didi]].map(function (x) { return barraEf(x[0], efect(x[1] || {}, a)); }), null, "uber-didi"));
      var S = (e.semanas || []).slice(-8), mn = Number(t.muestra_rev || 0), me = Number(t.muestra_mal || 0), mq = mn ? me / mn : null, rojo = mn >= 30 && mq > 0.05;
      A.push(S.length ? grupo("Por semana", S.map(function (w) { return barraEf(semanaCorta(w.semana), efect(w, a)); }), null, "tendencia") : grupo("Por semana", [fila({ t: "Sin semanas con datos" })]));
      var vs = (e.versiones || []).filter(function (v) { return /^\d+(\.\d+){1,2}$/.test(String(v.version)) && versionNum(v.version) >= VER_MIN; });   // V3.51: solo desde la v11
      B.push(grupo("Por versión", vs.length ? vs.map(function (v) { var x = efect(v, a); return barraEf(v.version, x, (ETIQUETA_VER[v.version] ? ETIQUETA_VER[v.version] + " · " : "") + nfmt(x.n)); }) : [fila({ t: "Todavía no hay lecturas de la versión 11" })], null, "efe-versiones"));
      B.push(grupo("Vigilancia", [fila({ id: "muestra-aceptadas", ico: "dado", pt: rojo ? "mal" : null, t: "Al azar: " + me + " con error de " + mn, sub: mn < 30 ? "Pocos datos: hacen falta 30 revisadas" : Math.round(mq * 100) + " de cada 100 · el límite es 5" + (rojo ? ": conviene revisar" : "") }),
        filaDet({ id: "decision", ico: "ojo", t: "Errores que cambian la decisión", sub: "Próximamente" }, [el("p", { texto: "Para saber cuándo un error te hizo rechazar un viaje bueno, y cuánto dinero dejaste pasar, la app tiene que mandar tus límites con cada captura. Hoy solo están en el teléfono." })])]));
    }
    var mas = el("section", { clase: "gru", id: "mas-detalle" }, [el("h2", { clase: "gt", texto: "Más detalle" }), el("div", { clase: "grp" }, [["bot", "La IA", sIa, "ia"], ["hoja", "Examen del lector", sEx, "examen"], ["comparar", "Arreglos y versiones", cap("Qué se arregló, y comparar hasta 3 versiones"), "versiones"],
      ["personas", "Conductores y teléfonos", cap("A quién le falla más la lectura"), "conductores"], ["reloj", "Números técnicos", cap("Tiempos, reintentos y fallas"), "tecnicos"]].map(function (x) {
      var f = fila({ ico: x[0], t: x[1], ir: ["calidad", x[3]] }); f.querySelector(".sp").appendChild(x[2]); return f; }))]);
    B.push(mas); c.appendChild(cols(A, B));
    // V3.50: primero lo de arriba; estos dos resúmenes llegan después, uno por uno, y si fallan se queda el texto fijo.
    var r = rango(), ex = await llamar("admin_examen_resultados", { p_limite: 8 }, false, true), L = ex && ex.resultados && ex.resultados[0];
    if (L) sEx.textContent = nfmt(L.aciertos) + " de " + nfmt(L.total) + " casos bien";
    var d = c.isConnected ? await llamar("admin_ia", { desde: r.desde, hasta: r.hasta }, false, true) : null, ac = d && d.acuerdo_ia_lector;
    if (ac && ac.n) sIa.textContent = "Coincide con CHECA en " + pctE(ac.coinciden / ac.n);
  }
  async function ia(c) {
    skeleton(c); var r = rango(), rs = await Promise.all([llamar("admin_ia", { desde: r.desde, hasta: r.hasta }, true), cargarCalidad(r)]), d = rs[0], T = rs[1] ? totalesCal(rs[1], verG) : null, ie = await iaEstado(); sinSk(c); if (!d) return;
    var NOM = { lector: "CHECA", revision_ia: "IA de revisión", vision: "IA con imagen", texto: "IA de texto" }, mia = T && T.rev + T.eDec, comps = mia ? compsCal(T) : d.componentes || [], ac = d.acuerdo_ia_lector || {}, mv = ie && ie.modos ? ie.modos.vision : null;
    var suma = function (o) { return Object.keys(o || {}).reduce(function (s, k) { return s + d_(o[k]); }, 0); }, d_ = Number, orden = function (o) { return Object.keys(o || {}).sort(function (x, y) { return o[y] - o[x]; }); };
    var esSaldo = function (k) { return /402|saldo|credit/i.test(k); }, saldo = orden(d.fallas).filter(esSaldo).reduce(function (s, k) { return s + d.fallas[k]; }, 0);
    c.appendChild(cols([
      grupo("Quién acierta", comps.length ? comps.map(function (x) { var q = x.n ? x.coinciden / x.n : null; return filaB((NOM[x.componente] || legible(x.componente)) + (x.modelo ? " · " + nomIA(x.modelo) : ""), nfmt(x.coinciden) + " de " + nfmt(x.n), q, x.n, META_LECTURA); }) : [fila({ t: "Todavía no hay casos verificados por ti" })], "contra lo que verificaste", "ia-componentes"),
      ac.n ? grupo("CHECA y la IA", [filaB("Coinciden", nfmt(ac.coinciden) + " de " + nfmt(ac.n), ac.coinciden / ac.n, ac.n), el("div", { clase: "r" }, [cap("Coincidir no quiere decir acertar.")])], null, "ia-acuerdo") : null,
      grupo("Dónde no coinciden", orden(d.discrepancias).length ? orden(d.discrepancias).map(function (k) { return fila({ t: legible(k), der: nfmt(d.discrepancias[k]) }); }) : [fila({ t: "Sin diferencias en el periodo" })], nfmt(suma(d.discrepancias)) + " casos")],
    [grupo("Fallas de la IA", orden(d.fallas).length ? orden(d.fallas).map(function (k) { return fila({ t: legible(k), pt: esSaldo(k) ? "mal" : null, der: nfmt(d.fallas[k]) }); }) : [fila({ t: "Sin fallas en el periodo" })], nfmt(suma(d.fallas)) + " veces"),
      saldo ? nota("La IA dejó de revisar " + saldo + (saldo === 1 ? " vez" : " veces") + " por falta de saldo. Recárgalo para que siga revisando.", "aviso-saldo") : null,
      grupo("Velocidad", [fila({ ico: "reloj", id: "espera-real", t: "Espera real del conductor", sub: mv && mv.ms_total_p50 ? "Los más lentos: " + segs(mv.ms_total_p90) : "Sin mediciones en 7 días", der: mv ? segs(mv.ms_total_p50) : "—" }), fila({ ico: "bot", t: "Solo lo que tarda la IA", sub: mv ? "Los más lentos: " + segs(mv.ms_ia_p90) : "Sin consultas en 7 días", der: mv ? segs(mv.ms_ia_p50) : "—" }),
        fila({ ico: "imagen", t: "IA con imagen", sub: "Se cambia en Ajustes", der: ie ? (ie.vision ? "Encendida" : "Apagada") : "—", ir: ["ajustes"] })], "últimos 7 días"),
      d.nota ? nota(d.nota) : null, boton("Revisar los casos", function () { ir("revisar"); }, "", "ia-revisar")]));
  }
  async function examenLector(c) {
    skeleton(c); var res = await Promise.all([llamar("admin_examen_resultados", { p_limite: 8 }, false, true), llamar("admin_banco_pendientes", {}, false, true)]), ex = res[0], pe = res[1], L = ex && ex.resultados ? ex.resultados : null; sinSk(c);
    var A = [], B = [], cabE = function (r, D) { return [txt(r.version) + (r.version_code ? " (" + r.version_code + ")" : ""), r.rama === "tablet-fotos" ? "con las fotos, en tu tablet" + (D.sin_foto ? " (" + D.sin_foto + " sin foto)" : "") : r.rama === "main" ? null : r.rama, r.creado ? fechaHora(r.creado) : null].filter(Boolean).join(" · "); };
    if (!L) A.push(vacio("No se pudo cargar el examen.")); else if (!L.length) A.push(vacio("Todavía no hay exámenes: el primero sale con el siguiente APK de prueba."));
    else {
      var r = L[0], D = r.detalle || {}, arr = (D.arreglo || []).length, rot = (D.rompio || []).length, hayA = r.aciertos_antes !== null && r.aciertos_antes !== undefined;
      var barras = function (o, bug) { return Object.keys(o || {}).map(function (k) { var g = o[k]; return filaB(bug ? txt(g.nombre || k) : k, nfmt(g.ok) + " de " + nfmt(g.n) + (g.antes === undefined || g.antes === null ? "" : " · antes " + nfmt(g.antes)), Number(g.n) ? Number(g.ok || 0) / Number(g.n) : null, Number(g.n || 0)); }); };
      var h = heroe("Casos bien leídos", nfmt(r.aciertos), el("p", { clase: "cap nota2", texto: cabE(r, D) + (hayA ? " · con la " + txt(r.antes) + " salían " + nfmt(r.aciertos_antes) : "") })); h.id = "examen-ultimo"; h.querySelector(".title").appendChild(el("span", { clase: "head t2", texto: " de " + nfmt(r.total) })); A.push(h);
      if (hayA) A.push(grupo("Cambios", [fila({ ico: "ok", t: "Arregló " + arr }), rot ? filaDet({ id: "examen-rompio", ico: "no", pt: "aviso", t: "Rompió " + rot, sub: "Ver cuáles" }, D.rompio.slice(0, 20).map(function (x) { return el("p", { texto: txt(x.caso) + ": " + txt(x.motivo) }); })) : fila({ ico: "ok", t: "No rompió ninguno" })]));
      if (Object.keys(D.por_app || {}).length) A.push(grupo("Por app", barras(D.por_app), null, "examen-app"));
      if (Object.keys(D.por_bug || {}).length || D.sin_bug) B.push(grupo("Por falla", barras(D.por_bug, true).concat([D.sin_bug ? fila({ t: "Sin nombre todavía", der: nfmt(D.sin_bug) + " fallas" }) : null]), null, "examen-bug"));
      var hay = [["Por origen", D.por_origen], ["Por versión de la captura", D.por_version], ["Por teléfono", D.por_telefono]].filter(function (x) { return Object.keys(x[1] || {}).length; });
      if (hay.length || L.length > 1) B.push(grupo("Más del examen", [hay.length ? filaDet({ ico: "lista", t: "Por origen, versión y teléfono" }, hay.map(function (x) { return el("div", {}, [cap(x[0])].concat(barras(x[1]))); })) : null,
        L.length > 1 ? filaDet({ ico: "reloj", t: "Exámenes anteriores", sub: (L.length - 1) + " guardados" }, L.slice(1).map(function (x) { return filaB(txt(x.version) + (x.version_code ? " (" + x.version_code + ")" : ""), nfmt(x.aciertos) + " de " + nfmt(x.total) + (x.creado ? " · " + fechaHora(x.creado) : ""), Number(x.total) ? x.aciertos / x.total : null, Number(x.total)); })) : null]));
    }
    var n = pe ? Number(pe.total || 0) : 0, pa = pe && pe.por_app || {};
    B.push(grupo("Banco de pruebas", [pe && pe.total !== undefined ? fila({ ico: "disco", id: "banco-pendientes", t: n ? nfmt(n) + " capturas por entrar" : "Todas tus verificadas ya están en el banco", sub: [n ? Object.keys(pa).map(function (k) { return k + " " + pa[k]; }).join(", ") : null, n ? "entran el domingo con tu sí" : null, nfmt(pe.en_banco || 0) + " casos en total", Number(pe.cambios) ? nfmt(pe.cambios) + " cambios tuyos esperando" : null].filter(Boolean).join(" · ") }) : null,
      fila({ ico: "buscar", t: "Corregir o sacar un caso", sub: "Con el número de captura", ir: ["calidad", "banco"] })]));
    c.appendChild(cols(A, B));
  }
  // Campo dentro de una fila: etiqueta chica arriba, el dato se escribe ahí mismo.
  function campo(id, t, v, u, attrs) { return el("label", { clase: "r campo" }, [el("span", { clase: "sp" }, [cap(t), el("input", Object.assign({ id: id, autocomplete: "off", inputmode: "decimal", value: v === null || v === undefined ? "" : String(v) }, attrs || {}))]), u ? el("span", { clase: "t2", texto: u }) : null, icono("lapiz")]); }
  // V3.90 (Eduardo, 26 dic 2026): corregir la respuesta de un caso del banco o sacarlo. Queda como pedido y el domingo pasa al examen.
  async function banco(c) {
    var esRev = !!(yo && yo.rol === "revisor"), origen = "capturas_ok", seg = el("div", { clase: "seg s1", role: "group", "aria-label": "Tipo de caso" }), cuerpo = el("div", { id: "bc-cuerpo" });
    var num = el("input", { id: "bc-num", inputmode: "numeric", enterkeyhint: "search", autocomplete: "off", "aria-label": "Número de captura" });
    function pintarSeg() { seg.textContent = ""; [["capturas_ok", "Captura"], ["errores_lector", "Error"]].forEach(function (x) { seg.appendChild(el("button", { type: "button", "aria-pressed": String(origen === x[0]), texto: x[1], onclick: function () { origen = x[0]; cuerpo.textContent = ""; pintarSeg(); } })); }); }
    async function buscar() {
      var id = parseInt(String(num.value).replace(/\D/g, ""), 10); cuerpo.textContent = ""; if (!(id > 0)) { cuerpo.appendChild(nota("Escribe el número de la captura.")); return; }
      var r = await llamar("admin_banco_caso", { p_origen: origen, p_id: id }, false, true); cuerpo.textContent = "";
      if (!r || r.error) { cuerpo.appendChild(nota(r && r.error === "no_existe" ? "Esa captura no está en el banco ni en el examen." : "No se pudo leer el caso. Intenta otra vez.")); return; } caso(r);
    }
    var lee = function (e) { return /tarifa=([\d.]+) km=([\d.]+) min=([\d.]+)/.exec(e || "") || []; }, bonito = function (e) { var m = lee(e); return e === "nada" ? "no es oferta" : m[1] ? "$" + m[1] + " · " + m[2] + " km · " + m[3] + " min" : txt(e); };
    function caso(r) {
      cuerpo.textContent = ""; var fuera = /^fuera\//.test(r.archivo || ""), m = lee(r.esperado), nada = r.esperado === "nada", titulo = [r.app, r.version, r.telefono].filter(Boolean).map(txt).join(" · ");
      if (fuera || !esRev) { cuerpo.appendChild(grupo(titulo, [fila({ t: fuera ? "Ya está fuera del banco" : bonito(r.esperado), sub: "Respuesta del banco" })])); if (!esRev) cuerpo.appendChild(nota(textoSinPermiso("Tu rol es de solo lectura."))); return; }
      var fT = campo("bc-tarifa", "Tarifa", m[1], "$"), fK = campo("bc-km", "Total · distancia", m[2], "km"), fM = campo("bc-min", "Total · tiempo", m[3], "min"), fN = campo("bc-nota", "Por qué (opcional)", "", null, { inputmode: "text", maxlength: "300" });
      var tres = [fT, fK, fM], ver = function () { tres.forEach(function (x) { x.hidden = nada; }); sw.setAttribute("aria-checked", String(nada)); }, sw = interruptor("bc-nada", nada, "No es oferta", function () { nada = !nada; ver(); });
      var nv = function (f) { var v = parseFloat(String(f.querySelector("input").value).replace(",", ".")); return v > 0 ? v : null; }, msg = el("p", { clase: "cap nota", id: "bc-msg", "aria-live": "polite", texto: r.pendiente ? "Ya pediste " + (r.pendiente.accion === "sacar" ? "sacarla" : "corregirla a " + bonito(r.pendiente.esperado)) + ". Si mandas otro cambio, reemplaza a este." : "El cambio entra el domingo." });
      async function mandar(accion, extra) {
        var x = await llamar("admin_banco_cambiar", Object.assign({ p_origen: r.origen, p_id: Number(r.id), p_accion: accion, p_nota: fN.querySelector("input").value || null }, extra || {}), false, true);
        if (!x || x.error) { msg.textContent = x && x.error === "valores_invalidos" ? "Faltan tarifa, km y min, o enciende «No es oferta»." : "No se guardó. Intenta otra vez."; return false; }
        toast(accion === "sacar" ? "Listo: sale del banco el domingo." : "Listo: la corrección entra el domingo."); r.pendiente = { accion: accion, esperado: x.esperado }; caso(r); return true;
      }
      cuerpo.appendChild(grupo(titulo, tres.concat([fila({ t: "No es oferta", nodo: sw }), fN]))); ver(); cuerpo.appendChild(msg);
      cuerpo.appendChild(el("div", { clase: "fj dos2" }, [boton("Sacar del banco", function () { hojaConfirmar("¿Sacar el caso " + r.id + " del banco?", "Deja de contar en el examen desde el domingo y no vuelve a entrar.", "Sí, sacarlo", async function () { return await mandar("sacar") || (toast("No se guardó. Intenta otra vez."), false); }); }, "sec", "bc-sacar"),
        boton("Guardar", function () { mandar("corregir", { p_tarifa: nv(fT), p_km: nv(fK), p_min: nv(fM), p_nada: nada }); }, "", "bc-guardar")]));
    }
    num.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); buscar(); } });
    pintarSeg(); c.appendChild(el("div", { clase: "angosta" }, [seg, el("div", { clase: "grp mt8" }, [el("div", { clase: "r campo" }, [el("label", { clase: "sp" }, [cap("Número de captura"), num]), el("button", { type: "button", clase: "rd48", id: "bc-buscar", "aria-label": "Buscar", onclick: buscar }, [icono("buscar")])])]), cuerpo]));
  }
  var FILAS_CMP = [["Correctas", function (v) { return calidadV(v); }, "con_referencia", 1], ["Falla al procesar", function (v) { return tasa(v.errores_proceso || 0, v.lecturas); }, "lecturas", -1], ["Falla del lector", function (v) { return tasa(v.errores_lector === undefined ? v.errores || 0 : v.errores_lector, v.lecturas); }, "lecturas", -1]];
  function tablaComparar(sel) {
    var tr = function (t, l) { return el("div", { clase: "tr" }, [el("span", { texto: t })].concat(l)); }, g = el("div", { clase: "grp tb c" + sel.length, id: "comparacion" }, [el("div", { clase: "tr cap" }, [el("span")].concat(sel.map(function (v) { return el("span", { texto: v.version }); })))]);
    // Solo se marca la mejor si todas tienen 30 casos o más y la diferencia pasa de 2 puntos.
    FILAS_CMP.forEach(function (f) { var q = sel.map(f[1]), ok = sel.length > 1 && sel.every(function (v) { return v[f[2]] >= 30; }) && Math.max.apply(null, q) - Math.min.apply(null, q) >= 0.02, mejor = ok ? (f[3] > 0 ? Math.max : Math.min).apply(null, q) : null;
      g.appendChild(tr(f[0], q.map(function (x) { return el(x !== null && x === mejor ? "b" : "span", { texto: pct(x) }); }))); });
    g.appendChild(tr("Pop-up típico", sel.map(function (v) { return el("span", { texto: v.ms_popup_p50 ? segs(v.ms_popup_p50) : "—" }); }))); g.appendChild(tr("Verificadas", sel.map(function (v) { return el("span", { texto: nfmt(v.con_referencia) }); }))); g.appendChild(tr("Lecturas", sel.map(function (v) { return el("span", { texto: nfmt(v.lecturas) }); })));
    return g;
  }
  async function versiones(c) {
    var izq = el("div"), der = el("div"); c.appendChild(el("div", { clase: "g2" }, [izq, der])); izq.appendChild(bloqueArreglos()); var hE = el("div"); der.appendChild(hE); skeleton(izq);
    var r = rango(); llamar("admin_resumen_hora", { desde: r.desde, hasta: r.hasta }, true).then(function (x) { var b = x && !x.error ? bloqueEficiencia(x) : null; if (b) hE.appendChild(b); }).catch(function () { /* sin bloque */ });
    var rs = await Promise.all([llamar("admin_versiones", { desde: r.desde, hasta: r.hasta }, true), cargarCalidad(r), llamar("admin_dispositivos_version", null, true)]), d = rs[0]; sinSk(izq); dispositivosVersion(der, rs[2]); if (!d) return;
    var vs = conCalidad(d.versiones || [], rs[1]).slice().sort(function (x, y) { return versionNum(y.version) - versionNum(x.version); }); if (!vs.length) { izq.appendChild(vacio("Sin versiones en este periodo.")); return; }
    var sel = vs.slice(0, 2).map(function (v) { return v.version; }), caja = el("section", { clase: "gru" }); izq.appendChild(caja);
    (function pinta() {
      caja.textContent = ""; var usar = vs.filter(function (v) { return sel.indexOf(v.version) >= 0; }), cortas = usar.filter(function (v) { return v.con_referencia < 30; });
      caja.appendChild(el("h2", { clase: "gt" }, [el("span", { texto: "Comparar" }), cap("hasta 3")]));
      caja.appendChild(chips(vs.map(function (v) { return [v.version, v.version]; }), function (k) { return sel.indexOf(k) >= 0; }, function (k) { var i = sel.indexOf(k); if (i >= 0) { if (sel.length > 1) sel.splice(i, 1); } else { if (sel.length > 2) sel.shift(); sel.push(k); } pinta(); }));
      caja.appendChild(tablaComparar(usar)); caja.appendChild(nota((cortas.length ? "Pocos casos verificados en la " + cortas.map(function (v) { return v.version; }).join(" y la ") + ": todavía no se puede decir cuál lee mejor. " : "En negritas, la mejor cuando la diferencia es clara. ") + "Los casos no son los mismos en cada versión.", "aviso-comparacion"));
    })();
  }
  function chips(l, on, alTocar) { return el("div", { clase: "chs" }, l.map(function (x) { return el("button", { type: "button", "aria-pressed": String(!!on(x[0])), texto: x[1], onclick: function () { alTocar(x[0]); } }); })); }
  function dispositivosVersion(c, dd) {
    var l = dd && dd.filas || []; if (!l.length) return;
    var mx = l.reduce(function (m, x) { return versionNum(x.version) > versionNum(m) ? x.version : m; }, l[0].version), viejos = l.filter(function (x) { return x.version !== mx; }), act = viejos.filter(function (x) { return Date.now() - new Date(x.ultima).getTime() < 864e5; }).length;
    c.appendChild(grupo("Teléfonos por versión", [fila({ ico: "telefono", t: "En la " + mx, der: l.length - viejos.length }), viejos.length ? filaDet({ ico: "telefono", id: "disp-viejos", t: "Con una anterior", sub: act + (act === 1 ? " activo" : " activos") + " hoy", der: viejos.length }, viejos.map(function (x) { return fila({ t: txt(x.telefono) + (x.android ? " · Android " + x.android : ""), sub: txt(x.codigo) + " · " + haceCuanto(x.ultima)[0], der: x.version }); })) : null], null, "disp-version"));
    c.appendChild(nota("Últimos " + (dd.dias || 14) + " días. Solo teléfonos que mandaron lecturas; las instalaciones exactas están en Play Console."));
  }
  async function dispositivos(c) {
    skeleton(c); var r = rango(), d = await llamar("admin_dispositivos", { desde: r.desde, hasta: r.hasta }, true); sinSk(c); if (!d) return;
    var G = { conductores: d.conductores || [], dispositivos: d.dispositivos || [] }, caja = el("div", { clase: "angosta" }); c.appendChild(caja);
    var suf = function (x) { return x.muestra_suficiente === undefined ? x.lecturas >= 30 : !!x.muestra_suficiente; }, tz = function (x) { return x.lecturas ? x.errores / x.lecturas : null; };
    (function pinta() {
      caja.textContent = ""; var l = ordenarEq(G[tabEq], tz, suf);
      caja.appendChild(el("div", { clase: "seg s1", role: "group", "aria-label": "Qué ver" }, [["conductores", "Conductores "], ["dispositivos", "Teléfonos "]].map(function (t) { return el("button", { type: "button", id: "tab-" + t[0], "aria-pressed": String(tabEq === t[0]), texto: t[1] + G[t[0]].length, onclick: function () { tabEq = t[0]; pinta(); } }); })));
      caja.appendChild(chips([["errores", "Errores"], ["lecturas", "Lecturas"], ["inactivos", "Inactivos"]], function (k) { return ordenEq === k; }, function (k) { ordenEq = k; pinta(); }));
      if (!l.length) { caja.appendChild(vacio("Nadie en este periodo.")); return; }
      caja.appendChild(el("div", { clase: "grp", id: "panel-" + tabEq }, l.map(function (x) { var t = tz(x), s = suf(x) && t !== null, con = tabEq === "conductores";
        return fila({ t: con ? x.nombre || txt(x.conductor) : txt(x.telefono), sub: [con ? (x.nombre ? x.conductor : null) : "Android " + txt(x.android), haceCuanto(x.ultima)[0], nfmt(x.lecturas) + " lecturas"].filter(Boolean).join(" · "), der: s ? pct(t) : "—", derSub: s ? "errores" : "muy pocas", tono: s && t > 0.05 ? "mal" : s && t > 0.025 ? "aviso" : null }); })));
      if (!/null|undefined/.test(String(d.nota)) && d.nota) caja.appendChild(nota(d.nota));
    })();
  }
  async function tecnicos(c) {
    skeleton(c); var r = rango(), res = await Promise.all([llamar("admin_metricas", { desde: r.desde, hasta: r.hasta, app: null, version: verG || null }, true), llamar("admin_salud", { desde: r.desde, hasta: r.hasta }, true)]), m = res[0], d = res[1]; sinSk(c);
    if (!d) { c.appendChild(vacio("No se pudieron cargar los números técnicos.")); return; }
    var h = d.historia || [], p = d.procesamiento || {}, q = d.calidad || {}, li = (d.indicadores || []).filter(function (i) { return i.clave === "lecturas"; })[0], ms = function (x) { return x ? segs(x) : "—"; }, pts = function (k) { return h.map(function (x) { return { x: corto(x.dia), y: x[k] }; }); };
    c.appendChild(cols([heroe("Lecturas", li ? valInd(li) : "—", el("div", { clase: "grp" }, [barrasDia(h)])),
      grupo("Rapidez", [fila({ ico: "reloj", t: "Tarda en leer", sub: "Los más lentos: " + ms(p.ms_lectura_p90) + " · máximo: " + ms(p.ms_lectura_max), der: ms(p.ms_lectura_p50) }), fila({ ico: "ok", t: "Procesadas", sub: "de " + nfmt(p.recibidas) + " recibidas", der: nfmt(p.procesadas) }), fila({ ico: "no", t: "Fallidas", sub: Number(p.recibidas) ? pct(p.fallidas / p.recibidas) : null, der: nfmt(p.fallidas) }),
        fila({ ico: "reloj", t: "Pendientes", sub: p.pendientes_nota || null, der: p.pendientes === null || p.pendientes === undefined ? "—" : nfmt(p.pendientes) }), fila({ ico: "marco", t: "Repetidas por la app", der: nfmt(p.reintentos) })], null, "procesamiento"),
      grupo("Revisión humana", [fila({ ico: "revisar", t: "Revisadas por una persona", der: nfmt(q.con_referencia) }), fila({ t: "Sin confirmar", der: nfmt(q.sin_veredicto) }), fila({ t: "En desacuerdo", der: nfmt(q.conflictos) })]), q.nota ? nota(q.nota) : null],
    [grupo("Por día", [filaDet({ ico: "calidad", t: "Lecturas y errores" }, [grafica([{ nombre: "Lecturas", puntos: pts("lecturas") }, { nombre: "Errores", puntos: pts("errores") }], "")]), filaDet({ ico: "reloj", t: "Tiempo de lectura" }, [grafica([{ nombre: "Tiempo", puntos: pts("ms_p50") }], " ms")]),
        filaDet({ ico: "dinero", t: "Costo de la IA" }, [grafica([{ nombre: "Costo", puntos: (d.costos_historia || []).map(function (x) { return { x: corto(x.dia), y: Number(x.usd) }; }) }], " USD")])], null, "graficas"),
      grupo("Los números", (d.indicadores || []).map(function (i) { return filaDet({ t: i.nombre || legible(i.clave), sub: casos(i.k, i.n) || null, der: valInd(i) }, [el("p", { texto: i.definicion || "Sin explicación guardada." })]); }), null, "inicio")].concat(
      m ? [["operacion", "Cómo está funcionando"], ["calidad_humana", "Acierto contra una persona"], ["acuerdo_ia", "La IA y el lector"], ["banco_historico", "Casos viejos"]].map(function (g) { var l = (m.metricas || []).filter(function (x) { return x.grupo === g[0]; }); return l.length ? grupo(g[1], l.map(filaMetrica)) : null; }) : [])));
  }
  function filaMetrica(x) {
    var PROP = ["duplicadas", "abstenciones", "captura_exacta", "con_referencia_humana", "precision_humana", "falsos_positivos_humana", "mezcla_tarjetas_humana", "acuerdo_ia_lector", "banco_heredado"], v = x.valor === null || x.valor === undefined ? "—" : PROP.indexOf(x.clave) >= 0 ? pct(x.valor) : String(x.valor);
    return filaDet({ t: x.nombre, sub: (casos(x.k, x.n) || "sin casos") + (x.estado === "suficiente" ? "" : " · " + String(x.estado || "sin dato").replace("_", " ")), der: v }, [x.motivo ? el("p", { texto: x.motivo }) : null, cap("Cálculo: " + txt(x.formula) + ". Casos que cuenta: " + txt(x.poblacion) + ". De dónde sale: " + txt(x.fuente) + ".")]);
  }
  // Líneas por día: la primera serie en claro, la segunda punteada. Cada punto se toca para ver su valor.
  function grafica(series, u) {
    var base = series[0].puntos, mx = 0; series.forEach(function (s) { s.puntos.forEach(function (p) { if (Number(p.y) > mx) mx = Number(p.y); }); }); if (!base.length || !mx) return el("p", { clase: "t2", texto: "Sin datos en este periodo." });
    var W = 360, H = 120, n = base.length, val = function (y) { return y === null || y === undefined ? "—" : Number(y).toLocaleString("en-US") + u; }, lee = el("p", { "aria-live": "polite" }), s0 = sv("svg", { viewBox: "0 0 " + W + " " + H, class: "ln", role: "img", "aria-label": series.map(function (s) { return s.nombre; }).join(" y ") + " por día" });
    var X = function (i) { return n === 1 ? W / 2 : 8 + i * (W - 16) / (n - 1); }, pon = function (i) { lee.textContent = base[i].x + ": " + series.map(function (s) { return s.nombre.toLowerCase() + " " + val(s.puntos[i] && s.puntos[i].y); }).join(" · "); };
    series.forEach(function (s, k) { var d = "", sube = false; s.puntos.forEach(function (p, i) { if (p.y === null || p.y === undefined) { sube = false; return; } var y = H - 8 - p.y / mx * (H - 16); d += (sube ? "L" : "M") + X(i).toFixed(1) + " " + y.toFixed(1); sube = true; s0.appendChild(sv("circle", { cx: X(i), cy: y, r: 3, class: "l" + k })); }); s0.appendChild(sv("path", { d: d, class: "l" + k })); });
    s0.addEventListener("click", function (ev) { var b = s0.getBoundingClientRect(); pon(Math.max(0, Math.min(n - 1, Math.round(((ev.clientX - b.left) / b.width * W - 8) / ((W - 16) / Math.max(1, n - 1)))))); }); pon(n - 1);
    return el("div", {}, [lee, s0, el("div", { clase: "bl cap" }, [el("span", { texto: base[0].x }), el("span", { texto: base[n - 1].x })]), cap("Toca la gráfica para ver otro día.")]);
  }

  // ---------- Ajustes ----------
  function nomIA(m) { m = String(m || ""); return /haiku/i.test(m) ? "Haiku" : /deepseek/i.test(m) ? "DeepSeek" : m; }
  function usd(n) { return "$" + Number(n || 0).toFixed(2); }
  async function iaEstado() { try { var x = await cli.rpc("admin_ia_estado"); return x && x.data && !x.data.error ? x.data : null; } catch (e) { return null; } }
  function pideRango(fn) { var r = rango(); return llamar(fn, { desde: r.desde, hasta: r.hasta }, true); }
  function cuentaUsuarios(cu) {
    var sp = supuestos(), us = cu && cu.usuarios || [], mes = function (x) { return Number(x.usd_mes || 0) * sp.cambio; }, prom = us.length ? us.reduce(function (t, x) { return t + mes(x); }, 0) / us.length : 0, peor = us.reduce(function (t, x) { return Math.max(t, mes(x)); }, 0);
    return { sp: sp, us: us, mes: mes, prom: prom, peor: peor, p: function (v) { return "$" + Math.round(v); } };
  }
  function switchIA(que, on) {
    var v = que === "vision", nombre = v ? "la lectura de imagen" : "la lectura de texto", esRev = !!(yo && yo.rol === "revisor");
    return interruptor("ia-sw-" + que, on, v ? "Leer la imagen de la oferta" : "Leer solo el texto", function () {
      hojaConfirmar((on ? "¿Apagar " : "¿Encender ") + nombre + "?", (v ? (on ? "Los teléfonos dejarán de mandar la imagen a la IA y seguirán solo con su lector." : "Los teléfonos volverán a mandar la imagen de la oferta a la IA. Cada consulta cuesta.") : (on ? "Los teléfonos sin imagen usarán solo su lector." : "Los teléfonos sin imagen volverán a consultar a la IA de texto. Cada consulta cuesta.")) + " Tarda unos 30 segundos en llegar a todos.", on ? "Sí, apagar" : "Sí, encender",
        async function () { var r = await llamar("admin_ia_interruptor", { p_que: que, p_activo: !on }); if (r && r.ok) { toast(on ? "Apagada" : "Encendida"); pintar(); return true; } return false; }); }, !esRev);
  }
  async function config(c) {
    skeleton(c); var rs = await Promise.all([llamar("admin_config"), pideRango("admin_costos"), pideRango("admin_costo_usuarios"), llamar("admin_bitacora", { pagina: 1 }, true), iaEstado()]), g = rs[0], k = rs[1], cu = rs[2], b = rs[3], ie = rs[4], A = [], B = []; sinSk(c);
    var pm = k && k.por_modelo || [], tot = pm.reduce(function (s, x) { return s + Number(x.usd || 0); }, 0), U = cuentaUsuarios(cu), mv = ie && ie.modos && ie.modos.vision, esRev = !!(yo && yo.rol === "revisor");
    if (k || cu) A.push(grupo("Gasto en IA", [k ? fila({ ico: "dinero", id: "cfg-costos", t: pm.length ? usd(tot) + " USD" : "Sin gasto", sub: pm.map(function (x) { return nomIA(x.modelo) + " " + usd(x.usd); }).concat([periodoTxt()]).join(" · "), ir: ["ajustes", "costos"] }) : null,
      cu ? fila({ ico: "personas", id: "cfg-costo-usuario", t: U.us.length ? "Te quedan " + U.p(U.sp.ingreso - U.prom) + " por usuario" : "Costo por usuario", sub: U.us.length ? "De cada " + U.p(U.sp.ingreso) + " al mes · con el que más gasta: " + U.p(U.sp.ingreso - U.peor) : "Sin consumo en el periodo", ir: ["ajustes", "por-usuario"] }) : null]));
    if (ie || g) { A.push(grupo("IA y alertas", [ie ? fila({ ico: "imagen", t: "Leer la imagen de la oferta", sub: mv ? "Tarda " + segs(mv.ms_total_p50 || mv.ms_ia_p50) + " · " + nfmt(mv.errores) + " fallas en 7 días" : "Sin consultas en 7 días", nodo: switchIA("vision", ie.vision) }) : null, ie ? fila({ ico: "texto", t: "Leer solo el texto", sub: "Para teléfonos sin imagen", nodo: switchIA("texto", ie.texto) }) : null,
      ie ? fila({ ico: "reloj", id: "cfg-ia", t: "Tiempos y costo de la IA", sub: mv ? nfmt(mv.n) + " consultas en 7 días" : null, ir: ["ajustes", "tiempos"] }) : null, g ? fila({ ico: "campana", id: "cfg-alertas", t: "Alertas", sub: (g.umbrales_alertas || []).length + " reglas", ir: ["ajustes", "alertas"] }) : null])); if (ie && !esRev) A.push(nota(textoSinPermiso("Solo un revisor puede encender o apagar la IA."))); }
    if (g || b) { var ad = g && g.administradores || [], al = g && g.almacenamiento || {}, rt = g && g.retencion || {}, nb = b && b.filas ? b.filas.length : 0;
      B.push(grupo("Personas y datos", [g ? fila({ ico: "personas", id: "cfg-usuarios", t: "Usuarios y permisos", sub: ad.length + (ad.length === 1 ? " persona" : " personas") + " · tú eres " + txt((g.yo || {}).rol), ir: ["ajustes", "usuarios"] }) : null, g ? fila({ ico: "disco", id: "cfg-almacenamiento", pt: rt.lecturas_vencidas > 0 ? "aviso" : null, t: "Almacenamiento", sub: bytesLeg(al.capturas_bytes) + " · capturas " + txt(rt.capturas_dias) + " días, lecturas " + txt(rt.lecturas_dias), ir: ["ajustes", "almacenamiento"] }) : null,
        b ? fila({ ico: "lista", id: "cfg-historial", t: "Qué se ha hecho en Admin", sub: nb + " acciones", ir: ["ajustes", "historial"] }) : null])); }
    B.push(grupo("Cuenta", [el("div", { clase: "r" }, [el("span", { clase: "ava", "aria-hidden": "true", texto: (correo || "?").charAt(0).toUpperCase() }), el("span", { clase: "sp" }, [el("b", { clase: "corta", texto: correo || "Sesión iniciada" }), cap(yo && yo.rol ? (yo.rol === "revisor" ? "Revisor" : "Solo lectura") : "Sin permiso confirmado")])]),
      fila({ ico: "luna", id: "cfg-tema", t: "Apariencia", der: temaActual() === "dark" ? "Oscuro" : "Claro", onclick: function () { cambiarTema(); this.querySelector(".rt b").textContent = temaActual() === "dark" ? "Oscuro" : "Claro"; } }), fila({ ico: "salir", id: "cfg-salir", t: "Salir", ch: false, onclick: salir })], null, "cfg-cuenta"));
    B.push(nota("Checa Admin " + VERSION_ADMIN)); c.appendChild(cols(A, B));
  }
  async function ajCostos(c) {
    skeleton(c); var k = await pideRango("admin_costos"); sinSk(c); if (!k) return; var pm = k.por_modelo || [], s = function (x) { return pm.reduce(function (t, y) { return t + Number(y[x] || 0); }, 0); }, tok = function (n) { return n >= 1e6 ? (n / 1e6).toFixed(1) + " M" : nfmt(n); };
    c.appendChild(el("div", { clase: "angosta" }, [heroe("Gasto en IA, en dólares", pm.length ? usd(s("usd")) : "$0.00", el("p", { clase: "cap nota2", texto: tok(s("tokens_entrada")) + " tokens de entrada · " + tok(s("tokens_salida")) + " de salida" })), pm.length ? grupo("Por IA", pm.map(function (x) { return fila({ t: nomIA(x.modelo), sub: nfmt(x.consultas) + " consultas · " + x.modelo, der: usd(x.usd) }); })) : vacio("Sin consumo en el periodo."),
      (k.tarifas || []).length ? grupo("Precio de cada IA", k.tarifas.map(function (x) { return fila({ t: nomIA(x.modelo), sub: x.modelo, der: "$" + x.usd_mtok_entrada + " · $" + x.usd_mtok_salida, derSub: "entrada · salida" }); }), "por millón de tokens") : null, k.nota ? nota(k.nota) : null]));
  }
  async function ajPorUsuario(c) {
    skeleton(c); var cu = await pideRango("admin_costo_usuarios"); sinSk(c); if (!cu) return; var U = cuentaUsuarios(cu), q = function (v) { return U.sp.ingreso - v; }, msg = el("p", { clase: "cap nota", "aria-live": "polite", texto: "Se guarda solo en este navegador. El gasto al mes es el promedio de sus días con uso por 30: con menos de 7 días es solo una idea." });
    var fI = campo("sp-ingreso", "Te queda por usuario al mes", U.sp.ingreso, "MXN"), fC = campo("sp-cambio", "Pesos por dólar", U.sp.cambio, "MXN"), n = function (f) { return parseFloat(f.querySelector("input").value.replace(",", ".")); };
    c.appendChild(cols([heroe("Te quedan por usuario al mes", U.us.length ? U.p(q(U.prom)) : "—", el("p", { clase: "cap nota2", texto: "De cada " + U.p(U.sp.ingreso) + " MXN, después de la IA" })), U.us.length ? grupo("Gasto de IA al mes", [fila({ t: "Usuario típico", sub: "Te quedan " + U.p(q(U.prom)), der: U.p(U.prom), tono: q(U.prom) < 30 ? "aviso" : null }), fila({ t: "El que más gasta", sub: "Te quedan " + U.p(q(U.peor)), der: U.p(U.peor), tono: q(U.peor) < 30 ? "aviso" : null })]) : vacio("Sin consumo en el periodo."),
      grupo("La cuenta", [fI, fC]), msg, boton("Guardar", function () { var i = n(fI), k = n(fC); if (!(i > 0 && k > 0)) { msg.textContent = "Escribe números mayores que cero."; return; } try { localStorage.setItem("checa-supuestos", JSON.stringify({ ingreso: i, cambio: k })); } catch (x) { msg.textContent = "Este navegador no deja guardar el cambio."; return; } toast("Guardado"); pintar(); }, "sec", "sp-guardar")],
    [U.us.length ? grupo("Cada usuario", U.us.map(function (x) { return fila({ t: x.usuario, sub: nfmt(x.llamadas_dia) + " consultas al día · " + x.dias + (x.dias === 1 ? " día" : " días"), der: U.p(U.mes(x)), derSub: "al mes" }); })) : null]));
  }
  async function ajTiempos(c) {
    skeleton(c); var ie = await iaEstado(); sinSk(c); if (!ie) { c.appendChild(vacio("No se pudo cargar el estado de la IA.")); return; }
    c.appendChild(el("div", { clase: "angosta" }, [["vision", "Con imagen"], ["texto", "Solo texto"]].map(function (x) { var d = (ie.modos || {})[x[0]];
      return grupo(x[1], d ? [fila({ ico: "reloj", t: "Espera real del conductor", sub: "Los más lentos: " + segs(d.ms_total_p90), der: segs(d.ms_total_p50) }), fila({ ico: "bot", t: "Solo lo que tarda la IA", sub: "Los más lentos: " + segs(d.ms_ia_p90), der: segs(d.ms_ia_p50) }), fila({ ico: "no", t: "Fallas", sub: nfmt(d.sin_saldo) + " por falta de saldo", der: nfmt(d.errores) }), fila({ ico: "dinero", t: "Costo", sub: "USD", der: "$" + Number(d.costo_usd || 0).toFixed(4) })] : [fila({ t: "Sin consultas en los últimos 7 días" })], d ? nfmt(d.n) + " consultas" : null); })
      .concat([nota("Último cambio: " + (ie.actualizado ? fechaHora(ie.actualizado) : "—") + (ie.por ? " por " + ie.por : "") + ".")])));
  }
  async function conConfig(c, fn) { skeleton(c); var g = await llamar("admin_config"); sinSk(c); if (g) c.appendChild(el("div", { clase: "angosta" }, fn(g))); }
  function ajAlertas(c) { return conConfig(c, function (g) { var l = g.umbrales_alertas || []; return [l.length ? el("div", { clase: "grp" }, l.map(function (x) { return fila({ pt: x.gravedad === "alta" ? "mal" : x.gravedad === "media" ? "aviso" : "nd", t: x.regla, sub: txt(x.umbral), der: ({ alta: "Urgente", media: "Revisar", baja: "Sin prisa" })[x.gravedad] || txt(x.gravedad) }); })) : vacio("Sin reglas."), nota("Los límites " + (g.umbrales_editables ? "se pueden cambiar." : "son fijos: cambiarlos requiere ayuda técnica.") + " Esquema " + txt(g.esquema) + ".")]; }); }
  function ajUsuarios(c) { return conConfig(c, function (g) { var pm = g.permisos || {}, y = g.yo || {}; return [grupo("Quién entra", (g.administradores || []).map(function (x) { return fila({ t: x.admin, sub: x.alta ? "Desde " + semanaCorta(x.alta) + " " + String(x.alta).slice(0, 4) : null, der: x.rol, derSub: x.admin === y.admin ? "tú" : null }); })), grupo("Qué puede hacer cada rol", ["lector", "revisor"].map(function (rl) { return fila({ t: rl.charAt(0).toUpperCase() + rl.slice(1), sub: (pm[rl] || []).join(", ") || "—" }); })), nota("Para agregar a alguien se necesita ayuda técnica.")]; }); }
  function ajAlmacen(c) { return conConfig(c, function (g) { var al = g.almacenamiento || {}, rt = g.retencion || {}; return [heroe("Capturas guardadas", bytesLeg(al.capturas_bytes)), el("div", { clase: "grp mt8" }, [fila({ ico: "imagen", t: "Capturas", sub: "Se borran a los " + txt(rt.capturas_dias) + " días", der: nfmt(al.capturas_objetos) }), fila({ ico: "lista", t: "Lecturas", sub: "Se borran a los " + txt(rt.lecturas_dias) + " días", der: nfmt(al.lecturas_filas) }), fila({ ico: "reloj", t: "Lecturas vencidas", sub: "Ya debían borrarse", der: nfmt(rt.lecturas_vencidas), tono: rt.lecturas_vencidas > 0 ? "aviso" : null })]), rt.nota ? nota(rt.nota) : null]; }); }
  async function ajHistorial(c) {
    skeleton(c); var b = await llamar("admin_bitacora", { pagina: 1 }, true); sinSk(c); if (!b) return; var l = b.filas || [], una = function (f) { return fila({ t: txt(f.accion), sub: fechaHora(f.creado) + " · " + txt(f.admin), der: txt(f.resultado), derSub: f.filas !== null && f.filas !== undefined ? nfmt(f.filas) + " filas" : null }); };
    c.appendChild(el("div", { clase: "angosta" }, [l.length ? el("div", { clase: "grp" }, l.map(una)) : vacio("Sin acciones registradas.")]));
  }

  // ---------- Revisar: la lista ----------
  // V3.62 (Eduardo, 22 dic 2026): cada dudosa dice qué dato no cuadró y quién no coincidió.
  function motivoDe(quien, m) { m = String(m || ""); return quien + (/^error/.test(m) ? " no pudo leerla" : /^confianza/.test(m) ? " no la vio clara" : m === "no_es_oferta" ? " dice que no es oferta" : " leyó " + ({ tarifa: "otro precio", km: "otros km", min: "otros min" }[m] || "otra cosa")); }
  function motivoCaso(x) {
    if (x.resultado) return { correcta: "Bien leída", valores_mal: "Estaba mal: valores corregidos", falso_positivo: "No era oferta" }[x.resultado] || txt(x.resultado);
    if (x.muestra) return "Muestra al azar"; if (!x.prerev) return "Sin lectura de la IA";
    var p = [], m1 = x.prerev.motivo, q = x.ia2; if (m1 && m1 !== "coincide") p.push(motivoDe("DeepSeek", m1)); if (q && !q.coincide) p.push(motivoDe("Haiku", q.motivo));
    return p.length ? p.join(" · ") : !q && m1 === "coincide" && !x.prerev.coincide ? "Esperando a Haiku" : "Los tres leyeron lo mismo";
  }
  function itemCaptura(x) { var p = popDeNombre(x.nombre || ""); return { tipo: "captura", id: x.id, ok: !!x.resultado, creado: x.creado, nivel: x.nivel, app: appTxt(x.app), ver: txt(x.version), motivo: motivoCaso(x), t: x.nombre ? (p.tarifa === null ? "—" : usd(p.tarifa)) : "Captura ya borrada", der: x.nombre ? txt(p.km) + " km · " + txt(p.min) + " min" : "—",
    abrir: x.nombre ? function () { capturaObjetivo = x.id; capturaObjItem = x.resultado ? x : null; revNivel = x.nivel; ir("revisar", "capturas"); } : function () { toast("La captura ya no existe."); } }; }
  function itemError(f) { var d = difCampos(f); return { tipo: "error", id: f.id, ok: !!f.revisado, creado: f.creado, nivel: null, app: appTxt(f.app), ver: txt(f.version), motivo: "Error del lector" + (f.tiene_captura ? "" : " · sin captura") + (f.revisado ? " · revisado" : ""), t: d.campo ? d.campo + ": " + d.ocr : "Error", der: d.campo ? "IA: " + d.ia : d.nota, abrir: function () { ir("revisar", String(f.id)); } }; }
  function filaCaso(it, varias) { return el("a", { clase: "r caso" + (it.ok ? " hecha" : ""), href: "#revisar", "data-id": String(it.id), "data-tipo": it.tipo, onclick: function (ev) { ev.preventDefault(); it.abrir(); } }, [it.nivel ? pt(TG_COLOR[it.nivel]) : pt("nd"), el("span", { clase: "sp" }, [el("b", { texto: it.t }), cap(it.motivo)]), el("span", { clase: "rt" }, [el("b", { texto: it.der }), cap("#" + it.id + " · " + it.app + (varias ? " " + it.ver : "") + " · " + hora(it.creado))]), icono("ch")]); }
  function pintarFilas(lista, items, que) {
    var dias = [], vers = {}; items.forEach(function (it) { var d = etiquetaDia(it.creado), g = dias[dias.length - 1]; vers[it.ver] = 1; if (!g || g.d !== d) dias.push(g = { d: d, l: [] }); g.l.push(it); });
    dias.forEach(function (g, i) { var s = grupo(g.d + (i || !que ? "" : " · " + que), g.l.map(function (it) { return filaCaso(it, Object.keys(vers).length > 1); }), nfmt(g.l.length)); s.classList.add("li"); lista.appendChild(s); });
  }
  async function revisarTodo(c, usarCache) {
    if (enLectura()) { cacheRev = { t: 0, d: {} }; return lecturaUniversal(c); }
    if (!usarCache) { cacheRev = { t: Date.now(), d: {} }; cuerpoRev = c; skeleton(c); contarUrgentes(); }
    var kpi = ["pend", "pre_si", "rev", "todo"].indexOf(F["f-kpi"]) >= 0 ? F["f-kpi"] : "pend", tipo = ["error", "pop", "azar"].indexOf(F["f-tipo"]) >= 0 ? F["f-tipo"] : "", col = ["verde", "amarillo", "rojo"].indexOf(F["f-col"]) >= 0 ? F["f-col"] : "", vf = verG || null, af = F["f-app"] || null, hayF = !!(tipo || col || af);
    var D = await datosGeneral(function (fn, args) { return pedirRev(usarCache, fn, args); }); if (!D[0] && !D[1] && !D[2]) { sinSk(c); c.appendChild(vacio("No se pudo cargar la lista.")); return; }
    var M = modeloTabla(D), total = M.contar(kpi, tipo, col, af || "");
    var tocar = function (t, co, a) { var igual = tipo === t && col === co && (af || "") === a; irLista(kpi, igual ? "" : t, igual ? "" : co, igual ? "" : a); refrescarRev(); };
    // La lista trae exactamente lo que cuenta la tabla, por páginas.
    var fuentes = [], fuente = function (fn, args, lim, campo) { fuentes.push({ fn: fn, args: args, lim: lim, campo: campo, filas: [], mas: true }); };
    if (tipo !== "pop" && tipo !== "azar" && kpi !== "pre_si") fuente("admin_errores_lista", { p_estado: kpi, p_quien: null, p_limite: 100, p_version: vf, p_app: af }, 100, "filas");
    var tiposCola = tipo === "azar" ? (kpi === "pre_si" ? [] : ["mu"]) : kpi === "pend" ? (tipo === "pop" ? ["no"] : ["no", "mu"]) : kpi === "pre_si" ? ["si"] : (tipo === "pop" ? ["no", "si"] : ["no", "si", "mu"]);
    if (kpi !== "rev" && tipo !== "error" && tiposCola.length) fuente("admin_prerevision_cola", { p_tipos: tiposCola, p_niveles: col ? [col] : [], p_apps: af ? [af] : [], p_version: vf, p_limite: 50 }, 50, "items");
    if ((kpi === "rev" || kpi === "todo") && tipo !== "error") fuente("admin_capturas_revisadas", { p_nivel: col || null, p_resultado: null, p_limite: 100, p_version: vf, p_app: af }, 100, "items");
    var traer = function (f, usar) { return pedirRev(usar, f.fn, Object.assign({}, f.args, f.filas.length ? { p_desde: f.filas.length } : {})).then(function (r) { if (!r || r.error) return false; var l = r[f.campo] || []; f.filas = f.filas.concat(l); f.mas = l.length === f.lim; return true; }); };
    await Promise.all(fuentes.map(function (f) { return traer(f, usarCache); }));
    function armar() {
      var l = [], vistos = {};
      fuentes.forEach(function (f) {
        var err = f.fn === "admin_errores_lista";
        f.filas.forEach(function (x) {
          var a = String(x.app).toLowerCase(); if (vf && x.version !== vf || (af ? a !== af : a !== "uber" && a !== "didi")) return;
          if (!err && ((col ? x.nivel !== col : !TG_COLOR[x.nivel]) || (tipo === "azar" ? !x.muestra : tipo === "pop" && x.muestra))) return;   // V3.67: en los colores, sin la muestra
          var it = err ? itemError(x) : itemCaptura(x);
          // V3.55: abre ese caso y sigue con todos los del número marcado.
          if (f.fn === "admin_prerevision_cola" && x.nombre) it.abrir = function () { FT = { tipo: {}, color: {}, app: {} }; tiposDeKpiT(kpi, tipo).forEach(function (k) { FT.tipo[k] = true; }); FT.tipo[x.muestra ? "pre_mu" : x.prerev && x.prerev.coincide ? "pre_si" : "pre_no"] = true; if (col) FT.color[col] = true; if (af) FT.app[af] = true; capturaObjItem = x; revNivel = "pre_f"; revApp = af || ""; ir("revisar", "capturas"); };
          if (vistos[it.tipo + it.id]) return; vistos[it.tipo + it.id] = true; l.push(it);
        });
      });
      return l.sort(function (x, y) { return String(y.creado).localeCompare(String(x.creado)); });
    }
    var items = armar(), colaE = function (l) { dirCola = 1; colaErrores = l.filter(function (x) { return x.tipo === "error"; }).map(function (x) { return Number(x.id); }); guardarCola(); };
    colaE(items); guardarSig(null);
    // V3.53 (Eduardo, 21 dic 2026): revisa una por una lo marcado: primero los errores y luego las ofertas.
    var errSel = items.filter(function (x) { return x.tipo === "error" && !x.ok; }), capFT = null;
    if (kpi !== "rev" && tipo !== "error" && items.some(function (x) { return x.tipo === "captura" && !x.ok; })) { capFT = { tipo: {}, color: {}, app: {} }; tiposDeKpiT(kpi, tipo).forEach(function (k) { capFT.tipo[k] = true; }); if (col) capFT.color[col] = true; if (af) capFT.app[af] = true; }
    var empezar = function () { if (errSel.length) { colaE(errSel); guardarSig(capFT ? { ft: capFT, app: af || "", cola: colaErrores.slice() } : null); ir("revisar", String(errSel[0].id)); } else if (capFT) abrirCapturasFT(capFT, af); };
    if (autoEmpezar) { autoEmpezar = false; if (errSel.length || capFT) { empezar(); return; } }
    var puede = kpi !== "rev" && (errSel.length || capFT), lista = el("div", { id: "lista-v" }), visibles = 50;
    var mas = boton("Cargar 50 más", async function () {
      visibles += 50;
      if (items.length < visibles && fuentes.some(function (f) { return f.mas; })) { mas.disabled = true; var ok = await Promise.all(fuentes.filter(function (f) { return f.mas; }).map(function (f) { return traer(f, false); })); mas.disabled = false; if (ok.indexOf(false) >= 0) toast("No se pudo cargar. Intenta de nuevo."); items = armar(); colaE(items); }
      dibujar();
    }, "sec", "cargar-mas");
    var NOM = TG_LARGA.filter(function (f) { return f[0] === (col || tipo); })[0], que = [NOM ? NOM[1] : tipo === "pop" ? "Ofertas" : "", af ? appTxt(af) : ""].filter(Boolean).join(" · ");
    function dibujar() {
      lista.textContent = ""; mas.hidden = !(items.length > visibles || fuentes.some(function (f) { return f.mas; }) && (total === undefined || items.length < total));
      if (!items.length) { lista.appendChild(el("div", { clase: "grp vac" }, [el("b", { texto: kpi === "pend" ? "Todo al día" : "Sin casos" }), el("p", { clase: "t2", texto: kpi === "pend" ? (hayF ? "No hay nada por revisar con este filtro." : "Todo lo que llegó ya está revisado.") : "No hay casos aquí." }), hayF ? boton("Ver todos", function () { irLista(kpi); refrescarRev(); }, "sec", "quitar-filtros") : null])); return; }
      pintarFilas(lista, items.slice(0, visibles), que);
    }
    dibujar(); sinSk(c);
    c.appendChild(cols([segGrupos(M, kpi, function (k) { irLista(k); refrescarRev(); }), tablaCorta(M, kpi, TG_LARGA, { tipo: tipo, col: col, app: af || "" }, tocar),
      puede ? el("div", { clase: "fj" }, [boton(hayF ? "Revisar estas " + M.n(total) : "Revisar " + M.n(total), empezar, "", "tg-revisar")]) : null], [lista, mas, kpi !== "todo" && M.contar("todo") ? boton("Ver todas juntas: " + M.n(M.contar("todo")), function () { irLista("todo"); refrescarRev(); window.scrollTo(0, 0); }, "sec", "tg-todo") : null]));
    c.classList.toggle("con-fj", !!puede);
  }

  // ---------- Un caso ----------
  function cabCaso(t, s, n, atras) { return el("header", { clase: "tp cs" }, [el("button", { type: "button", clase: "glass rd", "aria-label": "Volver", onclick: atras || function () { ir("revisar"); } }, [icono("vol")]), el("div", { clase: "sp" }, [el("h1", { id: "rev-titulo", texto: t }), s ? cap(s) : null]), n ? cap(n) : null]); }
  // Qué dijo cada IA: a la vista lo que no cuadra; al tocar, todo. l = [[texto, noCuadra]]
  function avisoCaso(l) {
    l = l.filter(Boolean); if (!l.length) return null; var p = l.filter(function (x) { return x[1]; })[0] || l[0], cab = [icono(p[1] ? "ojo" : "ok"), el("span", { clase: "sp", texto: p[0] })];
    if (l.length === 1) return el("div", { clase: "av" }, cab);
    return el("details", { clase: "avd", id: "pre-ia" }, [el("summary", { clase: "av" }, cab.concat([icono("ab")])), el("div", { clase: "rd-c" }, l.filter(function (x) { return x !== p; }).map(function (x) { return el("p", { texto: x[0] }); }))]);
  }
  function datoDe(L, m) { return L && L[m] !== null && L[m] !== undefined ? ": " + (m === "tarifa" ? usd(L[m]) : L[m] + " " + m) : ""; }
  function frasePrimera(m, sinConf, L) {
    m = String(m || "");
    if (m === "coincide") return [sinConf ? "Los números coinciden, pero DeepSeek no estaba segura" : "DeepSeek leyó lo mismo que CHECA", !!sinConf];
    if (/^confianza/.test(m)) return ["Los números coinciden, pero DeepSeek no vio clara la imagen", true]; if (m === "no_es_oferta") return ["DeepSeek dice que no es una oferta", true]; if (/^error/.test(m)) return ["DeepSeek no pudo leer la imagen", true];
    return ["DeepSeek leyó " + (DATO_OTRO[m] || "otra cosa") + datoDe(L, m), true];
  }
  function fraseHaiku(it) {
    var q = it && it.ia2; if (!q) return it && it.prerev ? ["Haiku todavía no la lee", false] : null;
    var L = q.ia || {}, mq = String(q.motivo || ""), I = it.ia || {}, ok1 = it.prerev && it.prerev.motivo === "coincide"; if (/^error/.test(mq)) return ["Haiku no pudo leer la imagen", true];
    if (q.coincide) return [ok1 ? "Haiku leyó lo mismo" : "Haiku leyó lo mismo que CHECA", false]; if (mq === "no_es_oferta") return ["Haiku dice que no es una oferta", true]; if (/^confianza/.test(mq)) return ["Haiku leyó lo mismo, pero no vio clara la imagen", true];
    var cerca = function (a, b, t) { return a != null && b != null && Math.abs(Number(a) - Number(b)) <= t + 1e-9; };
    return [ok1 ? "Haiku leyó " + (DATO_OTRO[mq] || "otra cosa") + datoDe(L, mq) : L.tarifa != null && cerca(L.tarifa, I.tarifa, 0.01) && cerca(L.km, I.km, 0.05) && cerca(L.min, I.min, 0.5) ? "Haiku leyó lo mismo que DeepSeek" : "Haiku leyó otra cosa: no coincide con ninguno", true];
  }
  // V3.84: lo que calculó el pop-up en el teléfono (llega desde la app 11.1).
  function fraseCalculo(it) {
    var c = it && it.local && it.local.calculo; if (!c || typeof c !== "object") return null; var p = [], m = [];
    if (c.neta != null) p.push("te queda " + usd(c.neta)); if (c.porHora != null) p.push(usd(c.porHora) + "/h"); if (c.porKm != null) p.push(usd(c.porKm) + "/km"); if (c.color === "rojo") p.push("rojo" + (c.motivo && MOTIVO_ROJO[c.motivo] ? " por " + MOTIVO_ROJO[c.motivo] : ""));
    if (c.filtroKm !== false && c.metaKm != null) m.push("$/km Meta " + c.metaKm + ", Malo " + txt(c.malKm)); if (c.filtroHora !== false && c.metaHora != null) m.push("$/h Meta " + c.metaHora + ", Malo " + txt(c.malHora));
    return ["En el teléfono: " + p.join(" · ") + (m.length ? ". Sus metas: " + m.join("; ") : "") + (c.versionCode != null ? " (código " + c.versionCode + ")" : "") + ".", false];
  }
  function abrirVisor(url, id) {
    var previo = document.activeElement, cerrar = function () { v.remove(); document.removeEventListener("keydown", tecla); if (previo && previo.focus) previo.focus(); }, tecla = function (ev) { if (ev.key === "Escape") cerrar(); };
    var img = el("img", { src: url, alt: "Captura " + id, onclick: function () { img.classList.toggle("ampliada"); } }), x = el("button", { type: "button", clase: "glass rd", "aria-label": "Cerrar captura", onclick: cerrar }, [icono("no")]);
    var v = el("div", { id: "visor", role: "dialog", "aria-modal": "true", "aria-label": "Captura " + id }, [el("div", { clase: "vm" }, [img]), x, el("span", { clase: "glass pie", texto: "Captura #" + id + " · toca para acercar" })]); document.body.appendChild(v); document.addEventListener("keydown", tecla); x.focus();
  }
  function marcoImg(url, id, falta) {
    if (!url) return el("div", { clase: "ft sin", id: "marco-captura" }, falta || [el("p", { clase: "t2", texto: "La captura ya no está disponible." })]);
    var dentro = el("div", { clase: "fd" }), img = el("img", { src: url, alt: "Captura de la oferta " + id, clase: "captura-img", onclick: function () { abrirVisor(url, id); } });
    img.addEventListener("load", function () { dentro.scrollTop = dentro.scrollHeight; }); dentro.appendChild(img); recortarNegro(img);   // la oferta va abajo
    return el("div", { clase: "ft", id: "marco-captura" }, [dentro, el("button", { type: "button", clase: "glass rd amp", "aria-label": "Ver la captura completa", onclick: function () { abrirVisor(url, id); } }, [icono("amp")])]);
  }
  function marcoCaptura(e) {
    var m = el("div");
    function pon(n) { m.textContent = ""; m.appendChild(n); } function texto(t, b) { pon(marcoImg(null, e.id, [el("p", { clase: "t2", texto: t }), b ? boton("Reintentar", cargar, "sec", "ver-captura") : null])); }
    async function cargar() { texto("Cargando captura…"); var url = await cargarCaptura(e.id); if (!url) texto(navigator.onLine === false ? "Sin internet." : "No se pudo cargar la captura.", true); else pon(marcoImg(url, e.id)); }
    if (e.evidencia && e.evidencia.captura) { texto("Cargando captura…"); setTimeout(cargar, 0); } else texto("Sin captura: se borra sola a los 7 días."); return m;
  }
  function armarCaso(c, foto, av, pila, mas) { var col = el("div", { clase: "cz" }, [av, pila]), f = el("div", { clase: "g3", id: "rev-actual" }, [foto, col, mas ? el("div", {}, [mas]) : null]); c.appendChild(f); return col; }
  // V3.59 a V3.90: CHECA, DeepSeek y Haiku en columnas. La marcada es la que se guarda; se elige tocándola y sus números se corrigen ahí mismo.
  // Se marca sola cuando dos lectores coinciden en tarifa, km y min. En rojo, lo que no coincide con la marcada; en amarillo, lo distinto cuando nadie está elegido.
  function pilaRevision(o) {
    var num = function (v) { return v !== null && v !== undefined && v !== "" && !isNaN(Number(v)); }, resta = function (t, r) { if (!num(t) || !num(r)) return null; var y = +(Number(t) - Number(r)).toFixed(1); return y >= 0 ? y : null; }, TRES = ["tarifa", "km", "min"];
    var partes = function (x) { x = x || {}; return { tarifa: x.tarifa, recKm: x.recKm, recMin: x.recMin, viaKm: resta(x.km, x.recKm), viaMin: resta(x.min, x.recMin), km: x.km, min: x.min }; };   // V3.44: km y min son el total
    var lector = function (x, vig) { var hay = !!x && (!vig || TRES.some(function (k) { return num(x[k]); })); return { hay: hay, vig: vig, P: hay && vig ? partes(x) : {}, no: x && !vig ? (x.estado === "vencida" ? "oferta vencida" : x.estado === "aceptada" ? "ya tomada" : "no es oferta") : null }; };
    var HK = o.haiku || null, L = { o: lector(o.ocr || {}, true), i: lector(o.ia, !!o.iaVig), h: lector(HK, !!HK && (HK.estado === "vigente" || HK.oferta === true || (HK.estado == null && HK.oferta == null))) };
    L.o.nombre = "CHECA"; L.i.nombre = "DeepSeek"; L.h.nombre = "Haiku";
    var PO = L.o.P, PI = L.i.P, PH = L.h.P, TOL3 = { tarifa: 0.01, recKm: 0.15, viaKm: 0.15, km: 0.15, recMin: 1, viaMin: 1, min: 1 }, UNI = { recKm: "km", viaKm: "km", km: "km", recMin: "min", viaMin: "min", min: "min" }, CLAVES = ["tarifa", "recMin", "recKm", "viaMin", "viaKm", "min", "km"];
    var NOMBRE = { tarifa: "Tarifa", recKm: "Recogida · distancia", recMin: "Recogida · tiempo", viaKm: "Viaje · distancia", viaMin: "Viaje · tiempo", km: "Total · distancia", min: "Total · tiempo" };
    var off = !!o.off, pidiendo = !!o.pidiendo, conCor = !!o.decide && !off && !!o.alVerificado, C = null, raiz;
    var iguales = function (A, B) { return TRES.every(function (k) { return num(A[k]) && num(B[k]) && Number(A[k]) > 0 && Math.abs(Number(A[k]) - Number(B[k])) <= TOL3[k] + 1e-9; }); };
    var copia = function (P) { var b = {}; CLAVES.forEach(function (k) { b[k] = num(P[k]) ? Number(P[k]) : null; }); return b; };
    if (conCor) {
      if (!corActual || corActual.clave !== o.clave) corActual = null;
      if (!corActual || (!corActual.editados.length && !corActual.elegido)) {
        // V3.90 (Eduardo, 25 dic 2026): nunca se copia solo a DeepSeek. Sin nadie con números: CHECA vacía para escribir a mano.
        var alguien = TRES.some(function (k) { return num(PO[k]) || num(PI[k]) || num(PH[k]); }), auto = iguales(PO, PI) || iguales(PO, PH) ? "o" : iguales(PI, PH) ? "i" : !alguien ? "o" : null;
        corActual = { clave: o.clave, v: auto ? copia(L[auto].P) : null, editados: [], manual: [], fuente: auto };
      }
      C = corActual.v;
    }
    var gana = C ? corActual.fuente || "o" : null, difiere = function (a, k) { return num(a) && num(C && C[k]) && Math.abs(Number(a) - Number(C[k])) > TOL3[k] + 1e-9; };
    var discrepan = function (k) { var v = ["o", "i", "h"].map(function (q) { return L[q].P[k]; }).filter(num).map(Number); return v.length > 1 && Math.max.apply(null, v) - Math.min.apply(null, v) > TOL3[k] + 1e-9; };
    var repintar = function () { var n = pilaRevision(o); if (raiz && raiz.parentNode) raiz.replaceWith(n); }, forma = function (k, v) { return !num(v) ? "—" : k === "tarifa" ? "$" + Number(v).toFixed(2) : UNI[k] === "km" ? Number(v).toFixed(1) : String(Math.round(Number(v))); };
    var elegir = function (q) { var v = copia(L[q].P); corActual = { clave: o.clave, v: v, editados: CLAVES.filter(function (k) { return v[k] !== null; }), manual: [], fuente: q, elegido: true }; repintar(); };
    var celda = function (q, k) {
      var X = L[q], g = q === gana, v = g ? C[k] : X.P[k], cls = g ? ((corActual.manual || []).indexOf(k) >= 0 ? "edt" : "") : C ? (difiere(v, k) ? "mal" : "") : num(v) && discrepan(k) ? "dif" : "", d = [el("b", { clase: cls, texto: forma(k, v) }), num(v) && UNI[k] ? el("small", { texto: UNI[k] }) : null];
      if (!g && X.no) return el("span", { clase: "cap", texto: k === "tarifa" ? X.no : "" });
      return g ? el("button", { type: "button", clase: "num", "data-k": k, "aria-label": "Corregir " + NOMBRE[k] + ": " + forma(k, v), onclick: function () { teclado(k); } }, d) : el("span", { clase: "num" }, d);
    };
    var columna = function (q) {
      var X = L[q], g = q === gana, toca = conCor && !g && (X.hay && X.vig || q === "o" && !C), fila4 = [["tarifa"], ["recMin", "recKm"], ["viaMin", "viaKm"], ["min", "km"]].map(function (f) { return el("span", { clase: "ce4" }, f.map(function (k) { return celda(q, k); })); });
      return el("div", { clase: "col" + (g ? " g" : ""), id: "caja-" + q, role: toca ? "button" : "group", tabindex: toca ? "0" : null, "aria-label": toca ? "Elegir lo que leyó " + X.nombre : X.nombre, onclick: toca ? function () { elegir(q); } : null, onkeydown: toca ? function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); elegir(q); } } : null },
        [el("span", { clase: "cap nm" }, [g ? icono("ok") : null, X.nombre])].concat(fila4));
    };
    // Teclado propio: la captura y la tabla siguen a la vista mientras se corrige.
    function teclado(k) {
      var viejo = raiz.querySelector(".ked"); if (viejo) viejo.remove(); raiz.querySelectorAll(".num.edi").forEach(function (x) { x.classList.remove("edi"); });
      var cel = raiz.querySelector('.num[data-k="' + k + '"]'), buf = C[k] === null ? "" : String(C[k]), nuevo = true, ver = el("b", { id: "num-valor", clase: "head", "aria-live": "polite" }), cb = cel.querySelector("b"), antes = cb.textContent;
      function pinta() { ver.textContent = buf || "0"; cb.textContent = (k === "tarifa" ? "$" : "") + (buf || "0"); }
      function pon(x) { if (x === "b") buf = buf.slice(0, -1); else { if (nuevo) buf = ""; if (x === "." && (buf.indexOf(".") >= 0 || UNI[k] === "min")) return; if (buf.replace(".", "").length < 6) buf += x; } nuevo = false; pinta(); }
      function cerrar() { cb.textContent = antes; cel.classList.remove("edi"); t.remove(); document.body.classList.remove("corrigiendo"); document.removeEventListener("keydown", tecla); if (cel.isConnected) cel.focus(); }
      function listo() {
        var x = parseFloat(buf); if (!(x > 0)) { toast("Escribe un número mayor que cero."); return; }
        var v = corActual.v; v[k] = k === "tarifa" ? +x.toFixed(2) : +x.toFixed(1); ["editados", "manual"].forEach(function (l) { if (corActual[l].indexOf(k) < 0) corActual[l].push(k); });
        var s = function (p, q) { return num(v[p]) && num(v[q]) ? +(v[p] + v[q]).toFixed(1) : null; }, U = UNI[k] === "km" ? "Km" : "Min", tot = UNI[k];
        if (k === "rec" + U || k === "via" + U) { var a = s("rec" + U, "via" + U); if (a !== null) v[tot] = a; } else if (k === tot) { var b = resta(v[tot], v["rec" + U]); if (b !== null) v["via" + U] = b; }
        cerrar(); repintar();
      }
      function tecla(ev) { if (!t.isConnected) { document.removeEventListener("keydown", tecla); document.body.classList.remove("corrigiendo"); return; } if (/^[0-9.]$/.test(ev.key) || ev.key === ",") { pon(ev.key === "," ? "." : ev.key); ev.preventDefault(); } else if (ev.key === "Backspace") { pon("b"); ev.preventDefault(); } else if (ev.key === "Enter") { listo(); ev.preventDefault(); } else if (ev.key === "Escape") cerrar(); }
      var t = el("div", { clase: "ked", role: "group", "aria-label": "Corregir " + NOMBRE[k] }, [el("div", { clase: "bl" }, [el("div", { clase: "sp" }, [cap(NOMBRE[k]), el("div", {}, [ver, el("span", { clase: "t2", texto: " " + (UNI[k] || "pesos") })])]), el("button", { type: "button", clase: "rd48", "aria-label": "Cancelar", onclick: cerrar }, [icono("no")]), boton("Listo", listo, "ls", "num-listo")]),
        el("div", { clase: "kk" }, "1 2 3 4 5 6 7 8 9 . 0 b".split(" ").map(function (x) { return el("button", { type: "button", "aria-label": x === "b" ? "Borrar" : x === "." ? "Punto" : null, onclick: function () { pon(x); } }, [x === "b" ? icono("borrar") : x]); }))]);
      cel.classList.add("edi"); document.body.classList.add("corrigiendo"); raiz.appendChild(t); pinta(); document.addEventListener("keydown", tecla);
    }
    var tabla = el("div", { clase: "cmp", id: "comparar" }, [el("div", { clase: "lb cap" }, ["", "Tarifa", "Recogida", "Viaje", "Total"].map(function (x) { return el("span", { texto: x }); })), columna("o"), columna("i"), columna("h")]);
    if (!o.decide) return raiz = el("div", {}, [tabla, o.bloqueo || null]);
    var completa = !!C && C.tarifa > 0 && C.km > 0 && C.min > 0, igualO = !!C && TRES.every(function (k) { return num(PO[k]); }) && CLAVES.every(function (k) { return !difiere(PO[k], k); });
    var ver = el("button", { type: "button", id: "rev-verificado", clase: "btn", disabled: !conCor || !completa || pidiendo ? "" : null, onclick: function () { var d = copia(C), ed = corActual.editados.slice(); d.editados = ed; corActual = null; o.alVerificado(d, igualO, ed.length > 0); } },
      [completa && !pidiendo ? icono("ok") : null, pidiendo ? "Leyendo…" : conCor && !C ? "Elige una" : "Verificado"]);
    return raiz = el("div", {}, [tabla, el("p", { clase: "cap ay", texto: !C ? "Toca la columna que tiene razón. Si ninguna, toca CHECA y escribe los números." : completa ? "Se guarda la columna marcada. Toca otra para elegirla, o un número para corregirlo." : "Faltan números: tócalos para escribirlos." }),
      el("div", { clase: "fj dos2", id: "rev-botones" }, [el("button", { type: "button", id: "rev-falso", clase: "btn sec", disabled: off ? "" : null, onclick: o.alNoOferta }, [icono("no"), "No es oferta"]), ver])]);
  }
  async function expediente(c, id) {
    await asegurarCola(id); var i = colaErrores.indexOf(Number(id)), nE = (dirCola === 1 ? i + 1 : colaErrores.length - i) + " de " + colaErrores.length, antE = vecinoError(id, -1), sigE = vecinoError(id, 1);
    skeleton(c); var e = await llamar("admin_error", { id: id }); sinSk(c); if (!e) { c.appendChild(cabCaso("#" + id)); return; }
    var lec = e.lector || {}, ia = e.ia || {}, hu = e.veredicto_humano, iaNo = ia.oferta === false, nulo = function (v) { return v === null || v === undefined; }, TOL = { tarifa: 0.01, km: 0.15, min: 1 }, TRES = ["tarifa", "km", "min"];
    var hayIa = iaNo || TRES.some(function (k) { return !nulo(ia[k]); }), dif = iaNo ? "no_es_oferta" : TRES.filter(function (k) { return !nulo(ia[k]) && !nulo(lec[k]) && Math.abs(Number(ia[k]) - Number(lec[k])) > TOL[k]; })[0];
    c.appendChild(cabCaso("#" + e.id + " · Error del lector", appTxt(e.app) + " " + txt(e.version) + " · " + fechaHora(e.creado), i >= 0 ? nE : null));
    var sha = e.enlace && e.enlace.captura_sha256, esRev = !!(yo && yo.rol === "revisor"), conCap = !!(e.evidencia && e.evidencia.captura);
    // Sin huella guardada pero con la imagen: se calcula aquí, de la imagen que estás viendo.
    if (!sha && esRev && conCap) { try { var rh = await cli.storage.from("capturas").download(e.id + ".webp"), hh = rh && rh.data ? await huella(rh.data) : null; if (hh) { sha = hh; e.enlace = e.enlace || {}; e.enlace.captura_sha256 = hh; } } catch (er) { /* sigue sin huella: queda el aviso */ } }
    var sug = null, pidiendo = false, pila;
    async function descartar() { var args = { objetivo: "error_lector", objetivo_id: String(e.id), clase: "ilegible", tarifa: null, km: null, min: null, confianza: "alta", evidencia_sha256: sha, nota: "Sin captura: descartado" }; await commitirPendiente(); programarVeredicto(e.id, async function () { var r = await llamar("admin_veredicto", args); return !!(r && r.id); }); avanzarError(e.id); }
    function armar() {
      var S = sug || (hayIa ? ia : null), bloqueo = !esRev ? nota(textoSinPermiso("Tu rol es de solo lectura: puedes ver el caso, pero no decidir.")) : el("div", {}, [nota(!sha ? "No se puede decidir: la captura no se puede comprobar." : "Sin captura no se puede comprobar. Solo puedes descartarlo.", "sin-huella"),
        el("div", { clase: "fj " + (sha && !conCap ? "dos2" : "") }, [boton(sigE ? "Siguiente" : "Volver", function () { if (sigE) ir("errores", String(sigE)); else ir("revisar"); }, "sec", "pasar"), sha && !conCap ? boton("Descartar", descartar, "", "ver-descartar") : null])]);
      return pilaRevision({ ocr: lec, ia: S, iaVig: sug ? sug.estado === "vigente" : !iaNo, decide: esRev && !!sha && conCap, off: false, pidiendo: pidiendo, clave: "err-" + e.id, bloqueo: bloqueo,
        alVerificado: function (d) { veredictoDirecto(e, sug, { tarifa: d.tarifa, km: d.km, min: d.min }, d, null); }, alNoOferta: function () { veredictoDirecto(e, sug, null, null, null); } });
    }
    async function leer() { pidiendo = true; var r = null; cambia(); try { r = await cli.functions.invoke("admin-leer-captura", { body: { nombre: e.id + ".webp" } }); } catch (x) { r = { error: x }; } pidiendo = false; if (r && r.data && r.data.ok) sug = lecturaIA(r); else fallaIA(r); if (col.isConnected) cambia(); }
    function cambia() { var n = armar(), v = col.lastChild; v.replaceWith(n); }
    var cTxt = hu && hu.clase ? (hu.clase === "oferta" ? "Oferta: " + tkm(hu).join(" · ") : hu.clase === "no_oferta" ? "No era oferta" : legible(hu.clase)) : null;
    pila = armar(); var col = armarCaso(c, marcoCaptura(e), avisoCaso([hayIa ? frasePrimera(dif || "coincide", false, ia) : ["La IA no lo había leído", true]]), pila, cTxt ? grupo("Más sobre este caso", [fila({ ico: "revisar", t: cTxt, sub: "Veredicto guardado" })]) : null);
    if (esRev && conCap) leer();   // V3.57: la IA lee la imagen al abrir
    deslizar(col, antE ? function () { ir("errores", String(antE)); } : null, sigE ? function () { ir("errores", String(sigE)); } : null);
  }
  function lecturaIA(r) { return Object.assign({ modelo: r.data.modelo, ms: r.data.ms, tokens: r.data.tokens }, r.data.lectura); }
  function fallaIA(r) { var st = r && r.error && r.error.context && r.error.context.status; aviso(st === 403 ? "No autorizado para leer capturas." : st === 404 ? "La captura ya no existe." : st === 503 ? "La lectura con IA no está activa (falta la clave de DeepSeek)." : st === 502 ? "La IA no pudo leer esta captura (revisa el saldo de DeepSeek)." : "No se pudo verificar con la IA."); }

  // ---------- Armazón: encabezado, navegación y subpantallas ----------
  var VERSION_ADMIN = "V4";
  function deVersion(s) { return function () { return "Versión " + verG + (s ? " · " + s() : ""); }; }
  var SUBP = { "hoy/sistema": ["Sistema", periodoTxt, hoySistema], "hoy/lecturas": ["Lecturas de hoy", deVersion(), hoyLecturas], "hoy/como-va": ["Cómo va", periodoTxt, hoyComoVa], "hoy/coincidencia": ["Coinciden con la IA", deVersion(), hoyCoincidencia],
    "calidad/ia": ["La IA", periodoTxt, ia], "calidad/examen": ["Examen del lector", function () { return "Banco y capturas que verificaste"; }, examenLector], "calidad/banco": ["Caso del banco", function () { return "Corregir o sacar"; }, banco, "examen"], "calidad/versiones": ["Arreglos y versiones", periodoTxt, versiones], "calidad/conductores": ["Conductores y teléfonos", periodoTxt, dispositivos], "calidad/tecnicos": ["Números técnicos", periodoTxt, tecnicos],
    "ajustes/costos": ["Gasto en IA", periodoTxt, ajCostos], "ajustes/por-usuario": ["Costo por usuario", periodoTxt, ajPorUsuario], "ajustes/tiempos": ["Tiempos y costo de la IA", function () { return "Últimos 7 días"; }, ajTiempos], "ajustes/alertas": ["Alertas", function () { return "Cuándo te avisa Hoy"; }, ajAlertas],
    "ajustes/usuarios": ["Usuarios y permisos", null, ajUsuarios], "ajustes/almacenamiento": ["Almacenamiento", null, ajAlmacen], "ajustes/historial": ["Qué se ha hecho en Admin", null, ajHistorial] };
  function subp() { return param && SUBP[vista + "/" + param] || null; }
  function traducir(v, p) {
    if (v === "errores" && p) return ["revisar", String(p)]; if (ANTIGUAS[v]) return ANTIGUAS[v]; if (v === "calidad" && p === "arreglos") return ["calidad", "versiones"];
    return [v, p && (v === "revisar" || SUBP[v + "/" + p]) ? p : null];
  }
  var VISTAS = { hoy: inicio, revisar: revisarTodo, calidad: calidad, ajustes: config }, scrolls = {};
  function ir(v, p) {
    var t = traducir(v, p), de = subp(); v = t[0]; p = t[1]; scrolls[vista + "/" + (param || "")] = window.scrollY;
    var vuelve = de && v === vista && (p || "") === (de[3] || "") || enLectura() && v === "revisar" && !p;
    vista = v; param = p || null;
    if (location.hash !== "#" + v + (p ? "/" + p : "")) { try { history.pushState(null, "", "#" + v + (p ? "/" + p : "")); } catch (e) { /* sin historial */ } }
    restaurarScroll = vuelve ? scrolls[v + "/" + (p || "")] || 0 : null; if (restaurarScroll === null) window.scrollTo(0, 0); pintar();
  }
  function abrirPeriodo() {
    var lista = el("div", { clase: "grp n" }), h;
    function llenar() { lista.textContent = ""; VERSIONES.forEach(function (v) { lista.appendChild(el("button", { type: "button", clase: "r op", "aria-pressed": String(verG === v), onclick: function () { h.remove(); elegirVersion(v); } }, [el("span", { clase: "sp" }, [el("b", { texto: v }), cap([ETIQUETA_VER[v], LECTURAS_VER[v] != null ? nfmt(LECTURAS_VER[v]) + " lecturas en 14 días" : versionesCargadas ? "sin lecturas en 14 días" : null].filter(Boolean).join(" · "))]), verG === v ? icono("ok") : null])); }); }
    llenar(); h = hojaBase("hoja-ver", "Versión", "Cambia Hoy, Revisar y Calidad. El sistema, los costos y los ajustes no dependen de la versión.", [lista]); asegurarVersiones().then(llenar); var f = h.querySelector(".op"); if (f) f.focus();
  }
  var ultima = Date.now();
  function textoEstado() {
    var f = document.getElementById("frescura"); if (!f) return; var off = navigator.onLine === false, m = Math.floor((Date.now() - ultima) / 60000);
    f.textContent = off ? "sin internet" : m < 1 ? "al día, hace un momento" : "hace " + m + " min · toca para actualizar"; f.className = off ? "mal" : "";
  }
  async function pintar() {
    if (pendienteV && !enDetalle()) await commitirPendiente();
    var S = subp(), clave = vista + "/" + (param || ""), yAntes = clave === ultimaClave ? window.scrollY : null, raiz = document.getElementById("raiz"), cab = document.getElementById("cab"), ver = document.getElementById("ver"), lect = enLectura();
    var abiertas = yAntes === null ? [] : Array.prototype.map.call(raiz.querySelectorAll("details[open]"), function (d) { return d.querySelector("summary").textContent; }); ultimaClave = clave;
    try { sessionStorage.setItem("checa-vista", JSON.stringify({ F: F, dias: dias, pag: pag })); } catch (x) { /* sin almacenamiento */ }
    document.body.classList.remove("corrigiendo"); document.body.classList.toggle("modo-ficha", lect); cab.hidden = lect || !!S; ver.hidden = vista === "ajustes"; ver.textContent = ""; ver.appendChild(document.createTextNode(verG)); ver.appendChild(icono("ab"));
    raiz.textContent = ""; raiz.className = S || lect ? "sub" : "";
    raiz.appendChild(el("nav", { id: "menu", clase: "nb glass", "aria-label": "Secciones" }, MODULOS.map(function (m) { var n = m[0] === "revisar" ? totalPend() : 0; return el("button", { id: "t-" + m[0], type: "button", "aria-current": m[0] === vista ? "page" : null, onclick: function () { ir(m[0]); } }, [icono(m[0]), m[0] === "revisar" ? el("em", { id: "insignia-revisar", "aria-label": "casos por revisar", hidden: n ? null : "", texto: n ? String(n) : "" }) : null, cap(m[1])]); })));
    if (S) raiz.appendChild(cabCaso(S[0], S[1] ? S[1]() : null, null, function () { ir(vista, S[3] || null); }));
    var c = el("div", { clase: "cu", id: "vista-" + vista }); raiz.appendChild(c); falloCarga = false;
    try { await (S ? S[2] : VISTAS[vista])(c); } catch (e) { if (window.console) console.error(e); c.textContent = ""; c.appendChild(fallo("Algo salió mal al mostrar esta pantalla.")); falloCarga = false; }
    if (falloCarga && c.isConnected) { sinSk(c); c.appendChild(fallo("Algunos datos no se pudieron cargar.")); }
    if (!c.isConnected) return;
    if (abiertas.length) c.querySelectorAll("details").forEach(function (d) { if (abiertas.indexOf(d.querySelector("summary").textContent) >= 0) d.open = true; });
    if (restaurarScroll !== null) { window.scrollTo(0, restaurarScroll); restaurarScroll = null; } else if (yAntes !== null) window.scrollTo(0, yAntes);
    ultima = Date.now(); textoEstado();
  }
  function fondoInerte(si) { ["cab", "raiz", "aviso"].forEach(function (id) { var x = document.getElementById(id); if (x) x.inert = si; }); }
  function aplicarTema(t) { document.documentElement.setAttribute("data-theme", t); }
  function cambiarTema() { var t = temaActual() === "dark" ? "light" : "dark"; aplicarTema(t); try { localStorage.setItem("checa-tema", t); } catch (e) { /* sin almacenamiento */ } }
  async function salir() { try { for (var i = localStorage.length - 1; i >= 0; i--) { var k = localStorage.key(i); if (k && k.indexOf("checa-swr:") === 0) localStorage.removeItem(k); } } catch (e) { /* sin almacenamiento */ } await cli.auth.signOut(); location.reload(); }
  async function iniciar(cliente) {
    cli = cliente; window.Admin.cliente = cliente; var s = null; try { s = (await cli.auth.getSession()).data.session; } catch (e) { s = null; }
    if (!s) { document.documentElement.className = ""; var b = document.getElementById("btn-entrar"); if (b) b.onclick = function () { cli.auth.signInWithOAuth({ provider: "google", options: { redirectTo: location.href.split("#")[0] } }); }; return; }
    document.body.classList.remove("fuera");
    try { var gv = JSON.parse(sessionStorage.getItem("checa-vista") || "null"); if (gv && gv.F && typeof gv.F === "object") F = gv.F; } catch (x) { /* sin almacenamiento */ }
    var h = (location.hash || "").replace(/^#/, "").split("/"), t = traducir(h[0], h[1]); if (VISTAS[t[0]]) { vista = t[0]; param = t[1] || null; try { history.replaceState(null, "", "#" + vista + (param ? "/" + param : "")); } catch (e) { /* sin historial */ } }
    correo = (s.user && s.user.email) || ""; document.getElementById("refrescar").onclick = function () { pintar(); }; document.getElementById("ver").onclick = abrirPeriodo;
    await cargarRol(); if (vista !== "hoy") contarUrgentes(); await pintar();   // en Hoy ya se cuenta al pintar
  }

  window.addEventListener("popstate", function () {
    var h = (location.hash || "").replace(/^#/, "").split("/"), t = traducir(h[0] || "hoy", h[1]), de = subp();
    if (cli && VISTAS[t[0]]) { scrolls[ultimaClave] = window.scrollY; var volver = (de || enLectura()) && !t[1]; vista = t[0]; param = t[1] || null; restaurarScroll = volver ? scrolls[vista + "/"] || 0 : null; if (!volver) window.scrollTo(0, 0); pintar(); }
  });
  window.Admin = { iniciar: iniciar, aviso: aviso, pintar: pintar };

  document.addEventListener("DOMContentLoaded", function () {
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
})();

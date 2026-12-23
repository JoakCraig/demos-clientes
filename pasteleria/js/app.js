/**
 * Catálogo web con carrito, pago online (simulado en la demo) y presupuestos por WhatsApp.
 * No necesita servidor: los datos vienen de datos/catalogo.js (window.CATALOGO).
 * Opcionalmente se pueden leer de una planilla de Google Sheets (SHEET_CSV_URL en js/config.js).
 */
(() => {
  "use strict";

  const CFG = window.CATALOGO_CONFIG || {};
  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

  const state = {
    data: null,
    grupos: new Map(), // productos con el mismo nombre agrupados en una tarjeta (ver agruparProductos)
    seleccion: {}, // { [grupoKey]: id de la presentación elegida }
    descAbiertas: new Set(),
    filtro: "",
    categoria: "todas",
    carrito: {}, // { [id de presentación]: cantidad }
  };

  /* ---------- Utilidades ---------- */

  const fmt = new Intl.NumberFormat(CFG.LOCALE || "es-UY", {
    style: "currency",
    currency: CFG.MONEDA || "UYU",
    currencyDisplay: "narrowSymbol",
    maximumFractionDigits: 0,
  });
  const precio = (n) => (typeof n === "number" && !isNaN(n) ? fmt.format(n) : "Consultar");

  const sinTildes = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "");
  const slug = (s) => sinTildes(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
  const normalizar = (s) => sinTildes(s).toLowerCase();
  const esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const siNo = (v, porDefecto = true) => {
    if (v === undefined || v === null || v === "") return porDefecto;
    if (typeof v === "boolean") return v;
    return ["si", "true", "1", "x", "yes"].includes(normalizar(v).trim());
  };

  const aNumero = (v) => {
    if (typeof v === "number") return v;
    const limpio = String(v || "").replace(/[^\d,.-]/g, "").replace(/\./g, "").replace(",", ".");
    const n = parseFloat(limpio);
    return isNaN(n) ? null : n;
  };

  /** Descripción: una línea en blanco separa párrafos; si hay más de uno, aparece "Ver más". */
  function descripcionHTML(g) {
    const parrafos = String(g.descripcion || "")
      .replace(/\r\n?/g, "\n")
      .split(/\n\s*\n/)
      .map((x) => x.trim())
      .filter(Boolean);
    if (!parrafos.length) return "";
    const html = parrafos.map((x) => `<p>${x.split("\n").map((l) => esc(l.trim())).join("<br>")}</p>`);
    if (parrafos.length === 1) return `<div class="desc">${html[0]}</div>`;
    const abierta = state.descAbiertas.has(g.key);
    return `
      <div class="desc desc-larga ${abierta ? "abierta" : ""}">
        ${html[0]}
        <div class="desc-resto">${html.slice(1).join("")}</div>
        <button type="button" class="desc-toggle" data-desc="${esc(g.key)}" aria-expanded="${abierta}">${abierta ? "Ver menos" : "Ver más"}</button>
      </div>`;
  }

  /** Parser CSV mínimo con soporte de comillas (formato exportado por Google Sheets / Excel). */
  function parseCSV(texto) {
    const filas = [];
    let fila = [], campo = "", comillas = false;
    texto = texto.replace(/^﻿/, "");
    for (let i = 0; i < texto.length; i++) {
      const c = texto[i];
      if (comillas) {
        if (c === '"' && texto[i + 1] === '"') { campo += '"'; i++; }
        else if (c === '"') comillas = false;
        else campo += c;
      } else if (c === '"') comillas = true;
      else if (c === "," || c === ";") { fila.push(campo); campo = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && texto[i + 1] === "\n") i++;
        fila.push(campo); filas.push(fila); fila = []; campo = "";
      } else campo += c;
    }
    if (campo || fila.length) { fila.push(campo); filas.push(fila); }
    const [cab, ...resto] = filas.filter((f) => f.some((x) => x.trim()));
    if (!cab) return [];
    const claves = cab.map((h) => normalizar(h).trim());
    return resto.map((f) => Object.fromEntries(claves.map((k, i) => [k, (f[i] || "").trim()])));
  }

  /* ---------- Datos ---------- */

  function datosBase() {
    const d = window.CATALOGO;
    if (!d) throw new Error("No se encontró datos/catalogo.js");
    // Copia para no modificar el original (la planilla puede agregar categorías).
    const data = JSON.parse(JSON.stringify(d));
    data.negocio = data.negocio || {};
    data.categorias = data.categorias || [];
    data.productos = prepararProductos(data.productos);
    return data;
  }

  /** Si hay planilla configurada, trae los productos de ahí. Si falla, se queda con datos/catalogo.js. */
  async function datosDePlanilla() {
    if (!CFG.SHEET_CSV_URL) return null;
    try {
      const r = await fetch(urlCSV(CFG.SHEET_CSV_URL), { cache: "no-cache" });
      if (!r.ok) throw new Error(r.status);
      const texto = await r.text();
      if (/^\s*</.test(texto)) throw new Error("La planilla devolvió HTML: ¿está compartida como 'Cualquier persona con el enlace'?");
      const categorias = JSON.parse(JSON.stringify(window.CATALOGO.categorias || []));
      const productos = filasAProductos(parseCSV(texto), categorias);
      if (!productos.length) return null;
      return { categorias, productos: prepararProductos(productos) };
    } catch (e) {
      console.warn("No se pudo leer la planilla; se usa datos/catalogo.js", e);
      return null;
    }
  }

  /** Acepta el enlace de "editar" o el de "Publicar en la web" de Google Sheets y lo pasa a CSV. */
  function urlCSV(url) {
    const m = url.match(/docs\.google\.com\/spreadsheets\/d\/([\w-]+)/);
    if (!m || m[1] === "e" || /output=csv|format=csv|tqx=out:csv/.test(url)) return url;
    const gid = (url.match(/[#&?]gid=(\d+)/) || [])[1];
    return `https://docs.google.com/spreadsheets/d/${m[1]}/gviz/tq?tqx=out:csv&headers=1${gid ? `&gid=${gid}` : ""}`;
  }

  function filasAProductos(filas, categorias) {
    const porNombre = new Map(categorias.map((c) => [normalizar(c.nombre), c.id]));
    const porId = new Set(categorias.map((c) => c.id));
    return filas
      .filter((f) => f.nombre)
      .map((f) => {
        let cat = porNombre.get(normalizar(f.categoria)) || (porId.has(f.categoria) ? f.categoria : null);
        if (!cat) {
          // Categoría nueva escrita en la planilla: se agrega sola.
          cat = slug(f.categoria || "otros");
          categorias.push({ id: cat, nombre: f.categoria || "Otros", descripcion: "" });
          porNombre.set(normalizar(f.categoria), cat);
          porId.add(cat);
        }
        return {
          categoria: cat,
          nombre: f.nombre,
          descripcion: f.descripcion || "",
          presentacion: f.presentacion || f.tamano || "",
          variante: f.variante || f.sabor || "",
          precio: aNumero(f.precio),
          disponible: siNo(f.disponible, true),
          destacado: siNo(f.destacado, false),
          etiqueta: f.etiqueta || f.etiquetas || "",
          precioAnterior: aNumero(f.precio_anterior || f.precioanterior || f.antes),
          imagen: f.imagen || f.foto || "",
          icono: f.icono || "",
          personalizado: siNo(f.personalizado, false),
          incluye: f.incluye || f.contenido || "",
        };
      });
  }

  /**
   * Deja la lista "plana": un elemento por cada presentación que se puede pedir.
   * Un producto con "variantes": [...] se abre en un elemento por variante.
   */
  function prepararProductos(lista) {
    const usados = new Map();
    return (lista || [])
      .flatMap((p) =>
        Array.isArray(p.variantes) && p.variantes.length
          ? p.variantes.map((v) => ({ ...p, ...v, variantes: undefined }))
          : [p]
      )
      .map((p) => {
        const base = p.id || slug(`${p.categoria} ${p.nombre} ${p.variante || ""} ${p.presentacion || ""}`);
        const n = (usados.get(base) || 0) + 1;
        usados.set(base, n);
        return {
          ...p,
          id: n > 1 ? `${base}-${n}` : base,
          variante: String(p.variante || "").trim(),
          presentacion: String(p.presentacion || "").trim(),
          descripcion: p.descripcion || "",
          imagen: p.imagen || "",
          icono: p.icono || "",
          precio: typeof p.precio === "number" ? p.precio : aNumero(p.precio),
          incluye: listaIncluye(p.incluye),
          disponible: p.disponible !== false,
          destacado: !!p.destacado,
          personalizado: !!p.personalizado,
          precioAnterior: typeof p.precioAnterior === "number" ? p.precioAnterior : aNumero(p.precioAnterior),
        };
      })
      .map(aplicarEtiquetas);
  }

  /**
   * Etiquetas: "Sin stock"/"Agotado" = no disponible; "Favorito"/"Destacado" = destacado;
   * precioAnterior mayor al precio agrega "Oferta"; cualquier otro texto se muestra tal cual
   * y aparece como botón de filtro.
   */
  function aplicarEtiquetas(p) {
    const etiquetas = [];
    let { disponible, destacado } = p;
    const lista = Array.isArray(p.etiquetas) ? p.etiquetas : String(p.etiqueta || "").split(/[,;\n]/);
    for (const raw of lista) {
      const t = String(raw).trim();
      if (!t) continue;
      const n = normalizar(t);
      if (/^(sin stock|agotad[oa]s?)$/.test(n)) disponible = false;
      else if (/^(favorit[oa]|destacad[oa])$/.test(n)) destacado = true;
      else if (!etiquetas.some((x) => normalizar(x) === n)) etiquetas.push(t.charAt(0).toUpperCase() + t.slice(1));
    }
    const enOferta = typeof p.precioAnterior === "number" && typeof p.precio === "number" && p.precioAnterior > p.precio;
    if (enOferta && !etiquetas.some((x) => normalizar(x) === "oferta")) etiquetas.push("Oferta");
    return { ...p, disponible, destacado, etiquetas, precioAnterior: enOferta ? p.precioAnterior : null };
  }

  function claseEtiqueta(t) {
    const n = normalizar(t);
    if (/oferta|promo|descuento|liquida/.test(n)) return "badge-oferta";
    if (/nuev|novedad|lanzamiento/.test(n)) return "badge-nuevo";
    if (/ultim|poc[oa]s/.test(n)) return "badge-ultimas";
    return "";
  }

  /* ---------- Kits ---------- */

  /** "A + B + 2 x C" → ["A", "B", "2 x C"]. También separa con ";", saltos de línea o comas. */
  function listaIncluye(v) {
    const partes = Array.isArray(v) ? v : String(v || "").split(/\r?\n|\+|;|•|\||,(?!\d)/);
    return partes.map((x) => String(x).trim().replace(/^[-–·*]\s*/, "")).filter(Boolean);
  }

  const compacto = (s) => normalizar(s).replace(/[^a-z0-9]/g, "");

  function itemKit(texto) {
    const m = texto.match(/^(\d+)\s*[x×]\s*(.+)$/i);
    return m ? { cant: +m[1], texto: m[2].trim() } : { cant: 1, texto };
  }

  /** Busca en el catálogo el producto que nombra una línea del kit (para calcular el ahorro). */
  function productoDeItem(texto) {
    const t = normalizar(texto).replace(/\s+/g, " ").trim();
    let mejor = null;
    for (const g of state.grupos.values()) {
      if (g.esKit) continue;
      const n = normalizar(g.nombre).replace(/\s+/g, " ").trim();
      if (t.startsWith(n) && (!mejor || n.length > mejor.n.length)) mejor = { g, n };
    }
    if (!mejor) return null;
    const resto = compacto(t.slice(mejor.n.length));
    const ops = mejor.g.opciones;
    if (!resto) return ops.length === 1 ? ops[0] : null; // varios tamaños y no dice cuál: no se adivina
    return ops.find((o) =>
      [o.presentacion, o.variante, o.variante + o.presentacion, o.presentacion + o.variante].map(compacto).includes(resto)
    ) || null;
  }

  function precioPorSeparado(kit) {
    let suma = 0;
    for (const linea of kit.incluye) {
      const { cant, texto } = itemKit(linea);
      const p = productoDeItem(texto);
      if (!p || typeof p.precio !== "number") return null;
      suma += cant * p.precio;
    }
    return suma;
  }

  /* ---------- Agrupar presentaciones ---------- */

  function agruparProductos(productos) {
    const grupos = new Map();
    for (const p of productos) {
      const key = slug(`${p.categoria} ${p.nombre}`);
      let g = grupos.get(key);
      if (!g) {
        g = { key, categoria: p.categoria, nombre: p.nombre, descripcion: "", imagen: "", icono: "", destacado: false, esKit: false, etiquetas: [], opciones: [] };
        grupos.set(key, g);
      }
      g.opciones.push(p);
      if (!g.descripcion) g.descripcion = p.descripcion;
      if (!g.imagen) g.imagen = p.imagen;
      if (!g.icono) g.icono = p.icono;
      if (p.destacado) g.destacado = true;
      if (p.incluye.length) g.esKit = true;
      for (const t of p.etiquetas) if (!g.etiquetas.some((x) => normalizar(x) === normalizar(t))) g.etiquetas.push(t);
    }
    return grupos;
  }

  const puedePedir = (o) => !!o && o.disponible && !o.personalizado && typeof o.precio === "number";
  const puedeConsultar = (o) => !!o && o.disponible && o.personalizado && (!!numeroWhatsApp() || !!CFG.MODO_DEMO);
  const etiquetaOpcion = (o) => [o.variante, o.presentacion].filter(Boolean).join(" · ");
  const valores = (g, campo) => [...new Set(g.opciones.map((o) => o[campo]).filter(Boolean))];

  function opcionSeleccionada(g) {
    const id = state.seleccion[g.key];
    return g.opciones.find((o) => o.id === id) || g.opciones.find(puedePedir) || g.opciones[0];
  }

  function buscarOpcion(g, campo, valor) {
    const actual = opcionSeleccionada(g);
    const otro = campo === "presentacion" ? "variante" : "presentacion";
    const conValor = g.opciones.filter((o) => o[campo] === valor);
    return (
      conValor.find((o) => o[otro] === actual[otro] && puedePedir(o)) ||
      conValor.find((o) => o[otro] === actual[otro]) ||
      conValor.find(puedePedir) ||
      conValor[0]
    );
  }

  /* ---------- Fotos ---------- */

  /**
   * URLs candidatas para la foto, en orden. Si una falla se prueba la siguiente.
   * Acepta un nombre de archivo (se busca en img/productos/), una ruta, un enlace https://
   * o un enlace de "compartir" de Google Drive. Corrige rutas de Windows y mayúsculas.
   */
  function candidatosImagen(valor) {
    let v = String(valor || "").trim().replace(/^["']+|["']+$/g, "").replace(/\\/g, "/");
    if (!v) return [];
    if (/^http:\/\//i.test(v)) v = "https://" + v.slice(7);
    if (/^(https?:)?\/\//i.test(v)) {
      const id = (v.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:.*&)?id=|thumbnail\?(?:.*&)?id=)([\w-]+)/) || [])[1];
      if (!id) return [v];
      return [`https://lh3.googleusercontent.com/d/${id}=w800`, `https://drive.google.com/thumbnail?id=${id}&sz=w800`];
    }
    const carpeta = (CFG.CARPETA_IMAGENES || "img/productos/").replace(/\/?$/, "/");
    const esRutaLocal = /^file:/i.test(v) || /^[a-z]:\//i.test(v);
    v = v.replace(/^(\.\/|\/)+/, "");
    const ruta = esRutaLocal || v.toLowerCase().startsWith(carpeta.toLowerCase()) || !v.includes("/")
      ? carpeta + v.split("/").pop()
      : v;
    const corte = ruta.lastIndexOf("/") + 1;
    const dir = ruta.slice(0, corte);
    const archivo = ruta.slice(corte);
    const punto = archivo.lastIndexOf(".");
    const tieneExt = punto > 0 && /^(jpe?g|png|webp|gif|avif|svg)$/i.test(archivo.slice(punto + 1));
    const base = tieneExt ? archivo.slice(0, punto) : archivo;
    const ext = tieneExt ? archivo.slice(punto + 1) : "";
    const nombres = [];
    if (tieneExt) nombres.push(archivo, `${base}.${ext.toLowerCase()}`, archivo.toLowerCase());
    for (const e of ["jpg", "jpeg", "png", "webp"]) nombres.push(`${base.toLowerCase()}.${e}`);
    const codificar = (s) => s.split("/").map((seg) => {
      try { seg = decodeURIComponent(seg); } catch { /* ya estaba sin codificar */ }
      return encodeURIComponent(seg.normalize("NFC"));
    }).join("/");
    return [...new Set(nombres)].map((n) => codificar(dir + n));
  }

  function imagenHTML(g, sel) {
    const [primera, ...resto] = candidatosImagen(sel.imagen || g.imagen);
    const icono = sel.icono || g.icono;
    if (!primera) return icono ? `<div class="producto-img producto-icono" aria-hidden="true">${esc(icono)}</div>` : "";
    return `<img class="producto-img" src="${esc(primera)}" data-alternativas="${esc(resto.join("|"))}" data-icono="${esc(icono)}"
      alt="${esc(g.nombre)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" />`;
  }

  /* ---------- Render ---------- */

  function aplicarTema() {
    const t = state.data.tema || {};
    const raiz = document.documentElement.style;
    for (const k of ["fondo", "principal", "oscuro", "acento"]) if (t[k]) raiz.setProperty(`--${k}`, t[k]);
    if (t.fondo) $('meta[name="theme-color"]')?.setAttribute("content", t.fondo);
  }

  function iniciales(nombre) {
    const palabras = String(nombre || "").split(/\s+/).filter((w) => w.length > 1 || /[A-Z]/.test(w));
    return palabras.slice(0, 2).map((w) => w[0].toUpperCase()).join("") || "★";
  }

  function renderNegocio() {
    const { negocio: n, promocion, sobre } = state.data;
    document.title = `${n.nombre}${n.subtitulo ? " · " + n.subtitulo : ""}${CFG.MODO_DEMO ? " (demo)" : ""}`;
    $$("[data-nombre]").forEach((el) => (el.textContent = n.nombre || ""));
    $$("[data-subtitulo]").forEach((el) => { el.textContent = n.subtitulo || ""; el.hidden = !n.subtitulo; });
    $$("[data-iniciales]").forEach((el) => (el.textContent = n.iniciales || iniciales(n.nombre)));
    $("#lema").textContent = n.lema || "";
    $("#pie-lema").textContent = n.pie || n.subtitulo || "";
    $("#pie-legal").textContent = n.legal || "";
    $("#cinta-demo").hidden = !CFG.MODO_DEMO;
    if (n.actualizado) {
      const d = new Date(n.actualizado + "T12:00:00");
      if (!isNaN(d)) $("#actualizado").textContent = "Precios actualizados al " + d.toLocaleDateString(CFG.LOCALE || "es-UY", { day: "numeric", month: "long", year: "numeric" });
    }

    // Sobre nosotros
    if (sobre) {
      $("#sobre-antetitulo").textContent = sobre.antetitulo || "";
      $("#sobre-titulo").textContent = sobre.titulo || "";
      $("#sobre-parrafos").innerHTML = (sobre.parrafos || []).map((p) => `<p>${esc(p)}</p>`).join("");
      $("#sobre-valores").innerHTML = (sobre.valores || []).map((v) => `<li><strong>${esc(v.titulo)}</strong><span>${esc(v.texto)}</span></li>`).join("");
      $("#sobre-firma").textContent = sobre.firma || "";
      const foto = $(".sobre-img"); // puede no existir: si img/sobre.jpg falta, se borra sola
      if (foto) foto.alt = sobre.antetitulo || n.nombre || "";
    } else {
      $("#sobre").hidden = true;
      $("[data-sobre-link]").hidden = true;
    }

    // Instagram: acepta "@usuario", "usuario" o el enlace completo.
    const ig = String(CFG.INSTAGRAM || n.instagram || "")
      .trim()
      .replace(/^https?:\/\/(www\.)?instagram\.com\//i, "")
      .replace(/^@/, "")
      .replace(/[/?#].*$/, "");
    if (ig) {
      $$("[data-instagram]").forEach((a) => {
        a.href = `https://www.instagram.com/${ig}/`;
        const usuario = $("[data-instagram-usuario]", a);
        if (usuario) usuario.textContent = "@" + ig;
        a.hidden = false;
      });
    }

    const wa = numeroWhatsApp();
    if (wa) {
      const consulta = $("#btn-consulta");
      const msg = `¡Hola${n.duena ? " " + n.duena : ""}! Tengo una consulta sobre los productos de ${n.nombre}.`;
      consulta.href = `https://wa.me/${wa}?text=${encodeURIComponent(msg)}`;
      consulta.hidden = false;
      consulta.onclick = (e) => {
        contar("consulta-whatsapp", "Botón de consultas por WhatsApp");
        if (CFG.MODO_DEMO) { e.preventDefault(); mostrarDemo(msg, "Así llegaría la consulta por WhatsApp"); }
      };
    }

    if (promocion?.activa) {
      $$(".promo-texto").forEach((el) => (el.textContent = promocion.texto || ""));
      $("#promo-porcentaje").textContent = promocion.porcentaje + "%";
      $("#promo-minimo").textContent = promocion.minimoProductos;
    } else {
      $("#promo").hidden = true;
    }
  }

  const numeroWhatsApp = () => String(CFG.WHATSAPP || state.data.negocio.whatsapp || "").replace(/\D/g, "");

  function renderNav() {
    $("#nav-categorias").innerHTML =
      `<button class="chip ${state.categoria === "todas" ? "activo" : ""}" data-cat="todas">Todo</button>` +
      etiquetasUsadas()
        .map((t) => {
          const id = "etq:" + normalizar(t);
          return `<button class="chip chip-etiqueta ${claseEtiqueta(t)} ${state.categoria === id ? "activo" : ""}" data-cat="${esc(id)}">${esc(t)}</button>`;
        })
        .join("") +
      categoriasConProductos().map((c) => `<button class="chip ${state.categoria === c.id ? "activo" : ""}" data-cat="${esc(c.id)}">${esc(c.nombre)}</button>`).join("");
  }

  function etiquetasUsadas() {
    const vistas = new Map();
    for (const g of state.grupos.values()) for (const t of g.etiquetas) if (!vistas.has(normalizar(t))) vistas.set(normalizar(t), t);
    return [...vistas.values()];
  }

  function categoriasConProductos() {
    const usadas = new Set(state.data.productos.map((p) => p.categoria));
    return state.data.categorias.filter((c) => usadas.has(c.id));
  }

  function renderCatalogo() {
    const q = normalizar(state.filtro).trim();
    const porEtiqueta = state.categoria.startsWith("etq:") ? state.categoria.slice(4) : null;
    const cats = categoriasConProductos().filter((c) => state.categoria === "todas" || porEtiqueta || c.id === state.categoria);
    let total = 0;

    const html = cats
      .map((c, idx) => {
        const prods = [...state.grupos.values()].filter(
          (g) =>
            g.categoria === c.id &&
            (!porEtiqueta || g.etiquetas.some((t) => normalizar(t) === porEtiqueta)) &&
            (!q || normalizar(`${g.nombre} ${g.descripcion} ${c.nombre} ${g.etiquetas.join(" ")} ${g.opciones.map((o) => `${etiquetaOpcion(o)} ${o.incluye.join(" ")}`).join(" ")}`).includes(q))
        );
        if (!prods.length) return "";
        total += prods.length;
        const num = String(state.data.categorias.indexOf(c) + 1).padStart(2, "0");
        return `
        <section class="categoria" id="cat-${esc(c.id)}" style="--i:${idx}">
          <header class="categoria-cab">
            <span class="categoria-num">${num}</span>
            <div>
              <h2>${esc(c.nombre)}</h2>
              ${c.descripcion ? `<p>${esc(c.descripcion)}</p>` : ""}
            </div>
          </header>
          <ul class="productos">${prods.map(tarjeta).join("")}</ul>
        </section>`;
      })
      .join("");

    $("#catalogo").innerHTML = html || `<p class="vacio">No encontramos productos para “${esc(state.filtro)}”.</p>`;
    $("#contador").textContent = `${total} producto${total === 1 ? "" : "s"}`;
    observarTarjetas();
  }

  function selector(g, campo, titulo) {
    const vals = valores(g, campo);
    if (vals.length < 2) return "";
    const actual = opcionSeleccionada(g);
    const botones = vals
      .map((v) => {
        const o = buscarOpcion(g, campo, v);
        const activa = actual[campo] === v;
        const hay = puedePedir(o) || (o.disponible && o.personalizado);
        return `<button type="button" class="opcion ${activa ? "activa" : ""} ${hay ? "" : "sin-stock"}"
          role="radio" aria-checked="${activa}" data-grupo="${esc(g.key)}" data-opcion="${esc(o.id)}"
          ${hay ? "" : `title="Sin stock"`}>${esc(v)}${hay ? "" : `<span class="sr"> (sin stock)</span>`}</button>`;
      })
      .join("");
    return `
      <div class="opciones">
        <span class="opciones-titulo">${titulo}</span>
        <div class="opciones-lista" role="radiogroup" aria-label="${titulo} de ${esc(g.nombre)}">${botones}</div>
      </div>`;
  }

  function tarjeta(g) {
    const sel = opcionSeleccionada(g);
    const cant = state.carrito[sel.id] || 0;
    const pedible = puedePedir(sel);
    const todoAgotado = !g.opciones.some((o) => o.disponible);
    const fijas = [
      valores(g, "variante").length === 1 ? sel.variante : "",
      valores(g, "presentacion").length === 1 ? sel.presentacion : "",
    ].filter(Boolean);
    const nombreCompleto = `${g.nombre}${etiquetaOpcion(sel) ? ` (${etiquetaOpcion(sel)})` : ""}`;
    const precios = g.opciones.map((o) => o.precio).filter((n) => typeof n === "number");
    const variosPrecios = new Set(precios).size > 1;
    const separado = sel.incluye.length && typeof sel.precio === "number" ? precioPorSeparado(sel) : null;
    const ahorro = separado && separado > sel.precio ? separado - sel.precio : 0;

    return `
      <li class="producto ${g.etiquetas.length || g.destacado || !sel.disponible ? "con-badges" : ""} ${todoAgotado ? "agotado" : ""} ${g.destacado ? "destacado" : ""} ${g.esKit ? "kit" : ""}" data-grupo="${esc(g.key)}">
        <div class="badges">
          ${todoAgotado ? `<span class="badge badge-gris">Sin stock</span>` : ""}
          ${!sel.disponible && !todoAgotado ? `<span class="badge badge-gris">Sin stock en esta opción</span>` : ""}
          ${g.etiquetas.map((t) => `<span class="badge ${claseEtiqueta(t)}">${esc(t)}</span>`).join("")}
          ${g.destacado ? `<span class="badge">Favorito</span>` : ""}
        </div>
        ${imagenHTML(g, sel)}
        <div class="producto-info">
          ${g.esKit ? `<span class="kit-etiqueta">Combo</span>` : ""}
          <h3>${esc(g.nombre)}</h3>
          ${descripcionHTML(g)}
          ${
            sel.incluye.length
              ? `<div class="kit-contenido">
                   <span class="opciones-titulo">Incluye</span>
                   <ul>${sel.incluye.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
                 </div>`
              : ""
          }
          ${fijas.map((t) => `<span class="presentacion">${esc(t)}</span>`).join(" ")}
          ${selector(g, "variante", "Variante")}
          ${selector(g, "presentacion", "Tamaño")}
        </div>
        <div class="producto-pie">
          <span class="precio" aria-live="polite">
            ${variosPrecios ? `<small class="precio-de">${esc(etiquetaOpcion(sel))}</small>` : ""}
            ${ahorro ? `<small class="kit-separado">Por separado <s>${precio(separado)}</s></small>` : ""}
            ${!ahorro && sel.precioAnterior ? `<small class="precio-antes">Antes <s>${precio(sel.precioAnterior)}</s></small>` : ""}
            ${sel.personalizado && typeof sel.precio !== "number" ? `<span class="a-medida">Presupuesto a medida</span>` : precio(sel.precio)}
            ${ahorro ? `<small class="kit-ahorro">Ahorrás ${precio(ahorro)}</small>` : ""}
          </span>
          ${
            pedible
              ? cant
                ? `<div class="cantidad" data-id="${esc(sel.id)}">
                     <button data-acc="menos" aria-label="Quitar uno de ${esc(nombreCompleto)}">−</button>
                     <span>${cant}</span>
                     <button data-acc="mas" aria-label="Agregar uno de ${esc(nombreCompleto)}">+</button>
                   </div>`
                : `<button class="btn-agregar" data-id="${esc(sel.id)}" data-acc="mas" aria-label="Agregar ${esc(nombreCompleto)}">Agregar</button>`
              : puedeConsultar(sel)
                ? `<button class="btn-agregar btn-presupuesto" data-presupuesto="${esc(sel.id)}" aria-label="Pedir presupuesto de ${esc(nombreCompleto)} por WhatsApp">Pedir por WhatsApp</button>`
                : ""
          }
        </div>
      </li>`;
  }

  /* ---------- Carrito / pedido ---------- */

  const claveCarrito = () => `carrito-${slug(state.data?.negocio?.nombre || "catalogo")}`;
  function cargarCarrito() {
    try { return JSON.parse(localStorage.getItem(claveCarrito())) || {}; } catch { return {}; }
  }
  function guardarCarrito() {
    try { localStorage.setItem(claveCarrito(), JSON.stringify(state.carrito)); } catch { /* modo privado */ }
  }

  function itemsCarrito() {
    const porId = new Map(state.data.productos.map((p) => [p.id, p]));
    return Object.entries(state.carrito)
      .map(([id, cant]) => ({ p: porId.get(id), cant }))
      .filter((x) => x.p && !x.p.personalizado && x.cant > 0 && typeof x.p.precio === "number");
  }

  function calcularTotales() {
    const items = itemsCarrito();
    const unidades = items.reduce((a, x) => a + x.cant, 0);
    const subtotal = items.reduce((a, x) => a + x.cant * x.p.precio, 0);
    const promo = state.data.promocion;
    const aplica = !!promo?.activa && unidades >= promo.minimoProductos;
    const descuento = aplica ? Math.round((subtotal * promo.porcentaje) / 100) : 0;
    return { items, unidades, subtotal, descuento, total: subtotal - descuento, aplica, faltan: promo?.activa ? Math.max(0, promo.minimoProductos - unidades) : 0 };
  }

  function cambiarCantidad(id, delta) {
    const n = Math.max(0, (state.carrito[id] || 0) + delta);
    if (n) state.carrito[id] = n; else delete state.carrito[id];
    guardarCarrito();
    renderCatalogo();
    renderCarrito();
  }

  const nombreEnPedido = (p) => `${p.incluye.length && !/^(kit|combo|caja)\b/i.test(p.nombre) ? "Combo " : ""}${p.nombre}`;

  function renderCarrito() {
    const t = calcularTotales();
    const promo = state.data.promocion;
    $$("[data-contador]").forEach((el) => {
      const antes = el.textContent;
      el.textContent = t.unidades > 99 ? "99+" : t.unidades;
      el.hidden = t.unidades === 0;
      if (antes !== el.textContent && t.unidades > 0) {
        el.classList.remove("salto");
        void el.offsetWidth;
        el.classList.add("salto");
      }
    });
    $$("[data-abrir-carrito]").forEach((el) =>
      el.setAttribute("aria-label", t.unidades ? `Ver carrito (${t.unidades} producto${t.unidades === 1 ? "" : "s"})` : "Ver carrito")
    );
    $("#carrito-resumen").textContent = t.unidades ? `${t.unidades} producto${t.unidades === 1 ? "" : "s"} · ${precio(t.total)}` : "Vacío";
    $("#btn-carrito").classList.toggle("con-productos", t.unidades > 0);

    $("#carrito-items").innerHTML = t.items.length
      ? t.items
          .map(
            ({ p, cant }) => `
        <li>
          <div>
            <strong>${esc(p.nombre)}</strong>
            <small>${etiquetaOpcion(p) ? `${esc(etiquetaOpcion(p))} · ` : ""}${precio(p.precio)} c/u</small>
            ${p.incluye.length ? `<small class="kit-carrito">Incluye: ${p.incluye.map(esc).join(" · ")}</small>` : ""}
          </div>
          <div class="cantidad" data-id="${esc(p.id)}">
            <button data-acc="menos" aria-label="Quitar uno">−</button>
            <span>${cant}</span>
            <button data-acc="mas" aria-label="Agregar uno">+</button>
          </div>
        </li>`
          )
          .join("")
      : `<li class="vacio">
           <svg class="vacio-icono" aria-hidden="true"><use href="#i-carrito" /></svg>
           Tu carrito está vacío.<br><small>Tocá “Agregar” en los productos que te gusten.</small>
         </li>`;

    let aviso = "";
    if (promo?.activa && t.unidades > 0) {
      aviso = t.aplica
        ? `<p class="aviso ok">¡Ya tenés tu ${promo.porcentaje}% de descuento!</p>`
        : `<p class="aviso">Sumá ${t.faltan} producto${t.faltan === 1 ? "" : "s"} más y obtené ${promo.porcentaje}% off.</p>`;
    }
    $("#carrito-totales").innerHTML = `
      ${aviso}
      <div class="fila"><span>Subtotal</span><span>${precio(t.subtotal)}</span></div>
      ${t.aplica ? `<div class="fila desc"><span>Descuento ${promo.porcentaje}%</span><span>− ${precio(t.descuento)}</span></div>` : ""}
      <div class="fila total"><span>Total</span><span>${precio(t.total)}</span></div>`;

    const wa = numeroWhatsApp();
    const btnPagar = $("#btn-pagar");
    btnPagar.hidden = !pagoOnline();
    btnPagar.disabled = !t.items.length;
    btnPagar.textContent = t.items.length ? `Pagar ${precio(t.total)}` : "Pagar";
    const btn = $("#btn-whatsapp");
    btn.hidden = pagoOnline() || (!wa && !CFG.MODO_DEMO);
    btn.disabled = !t.items.length;
    btn.onclick = () => enviarPedido(calcularTotales(), wa);
  }

  function enviarPedido(t, wa) {
    if (!t.items.length) return;
    const { negocio: n, promocion: promo } = state.data;
    const lineas = t.items.flatMap(({ p, cant }) => [
      `• ${cant} x ${nombreEnPedido(p)}${etiquetaOpcion(p) ? ` (${etiquetaOpcion(p)})` : ""} — ${precio(p.precio * cant)}`,
      ...p.incluye.map((x) => `    – ${x}`),
    ]);
    const codigo = codigoPedido();
    const msg = [
      `¡Hola${n.duena ? " " + n.duena : ""}! Quiero hacer este pedido:`,
      "",
      ...lineas,
      "",
      `Subtotal: ${precio(t.subtotal)}`,
      t.aplica ? `Descuento ${promo.porcentaje}%: −${precio(t.descuento)}` : null,
      `Total: ${precio(t.total)}`,
      "",
      `Pedido N° ${codigo}`,
    ].filter((x) => x !== null).join("\n");

    if (CFG.MODO_DEMO) return mostrarDemo(msg);
    registrarPedido(codigo, t);
    contar("pedido-whatsapp", `Pedido enviado (${t.unidades} productos, ${precio(t.total)})`);
    t.items.forEach(({ p }) => contar(`pedido/${slug(p.nombre)}`, `En pedido: ${p.nombre}`));
    window.open(`https://wa.me/${wa}?text=${encodeURIComponent(msg)}`, "_blank", "noopener");
  }

  /** Producto personalizado: no pasa por el carrito, se abre WhatsApp con las preguntas ya escritas. */
  function pedirPresupuesto(id) {
    const p = state.data.productos.find((x) => x.id === id);
    if (!puedeConsultar(p)) return;
    const n = state.data.negocio;
    const msg = [
      `¡Hola${n.duena ? " " + n.duena : ""}! Quiero un presupuesto para: ${p.nombre}${etiquetaOpcion(p) ? ` (${etiquetaOpcion(p)})` : ""}`,
      "",
      "Fecha: ",
      "Cantidad de personas o unidades: ",
      "Mi idea: ",
    ].join("\n");
    contar(`presupuesto/${slug(p.nombre)}`, `Presupuesto: ${p.nombre}`);
    if (CFG.MODO_DEMO) return mostrarDemo(msg, "Así llegaría la consulta por WhatsApp");
    window.open(`https://wa.me/${numeroWhatsApp()}?text=${encodeURIComponent(msg)}`, "_blank", "noopener");
  }

  /* ---------- Pago online (simulado) ---------- */

  // Sin un medio de pago real integrado, solo se ofrece en modo demo.
  const pagoOnline = () => !!CFG.PAGO_ONLINE && !!CFG.MODO_DEMO;
  let compra = null; // { t: totales, codigo, datos } del pago en curso

  function pasoPago(paso) {
    $$("[data-paso]").forEach((el) => (el.hidden = el.dataset.paso !== paso));
    $("#pago").scrollTop = 0;
    const foco = $(`[data-paso="${paso}"] [data-foco]`);
    if (foco) foco.focus();
  }

  const fechaLarga = (iso) =>
    new Date(iso + "T12:00:00").toLocaleDateString(CFG.LOCALE || "es-UY", { weekday: "long", day: "numeric", month: "long" });

  function abrirPago() {
    const t = calcularTotales();
    if (!t.items.length) return;
    compra = { t, codigo: codigoPedido() };
    const dias = state.data.negocio.anticipacionDias ?? 0;
    const d = new Date();
    d.setDate(d.getDate() + dias);
    $("#pago-fecha").min = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
    $("#pago-anticipacion").textContent = dias ? `Con ${dias} día${dias === 1 ? "" : "s"} de anticipación como mínimo.` : "";
    $$("[data-pago-total]").forEach((el) => (el.textContent = precio(t.total)));
    $("#pago-rechazado").hidden = true;
    $("#pago").showModal();
    pasoPago("datos");
  }

  function pagoAprobado() {
    const { t, codigo, datos } = compra;
    $("#pago-resumen").innerHTML = `
      <li><span>Pedido</span><strong>N° ${esc(codigo)}</strong></li>
      ${t.items.map(({ p, cant }) => `<li><span>${cant} x ${esc(p.nombre)}${etiquetaOpcion(p) ? ` (${esc(etiquetaOpcion(p))})` : ""}</span><span>${precio(p.precio * cant)}</span></li>`).join("")}
      ${t.descuento ? `<li><span>Descuento</span><span>− ${precio(t.descuento)}</span></li>` : ""}
      <li><span>Pagado</span><strong>${precio(t.total)}</strong></li>
      <li><span>A nombre de</span><span class="libre">${esc(datos.nombre)}</span></li>
      <li><span>Para el</span><span>${esc(fechaLarga(datos.fecha))}</span></li>
      ${datos.nota ? `<li><span>Aclaraciones</span><span class="libre">${esc(datos.nota)}</span></li>` : ""}`;
    vaciarCarrito();
    pasoPago("listo");
  }

  function vaciarCarrito() {
    state.carrito = {};
    guardarCarrito();
    renderCatalogo();
    renderCarrito();
  }

  /** Código corto para identificar el pedido en WhatsApp y en la planilla (ej: "K7F3QX"). */
  function codigoPedido() {
    const letras = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const azar = crypto.getRandomValues(new Uint8Array(6));
    return Array.from(azar, (x) => letras[x % letras.length]).join("");
  }

  /** Anota el pedido en la planilla de pedidos (ver pedidos/LEEME.md). Si falla, WhatsApp sale igual. */
  function registrarPedido(codigo, t) {
    const url = String(CFG.PEDIDOS_URL || "").trim();
    if (!url) return;
    const datos = JSON.stringify({
      codigo,
      unidades: t.unidades,
      subtotal: t.subtotal,
      descuento: t.descuento,
      total: t.total,
      items: t.items.map(({ p, cant }) => ({ producto: nombreEnPedido(p), presentacion: etiquetaOpcion(p), cantidad: cant, precio: p.precio })),
    });
    fetch(url, {
      method: "POST",
      mode: "no-cors",
      credentials: "omit",
      keepalive: true,
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: datos,
    }).catch(() => {});
  }

  /* ---------- Ventana del modo demo ---------- */

  function mostrarDemo(msg, titulo = "Así llegaría el pedido por WhatsApp") {
    $("#demo-titulo").textContent = titulo;
    $("#demo-mensaje").textContent = msg;
    $("#demo-copiar").textContent = "Copiar mensaje";
    $("#demo-fondo").hidden = false;
    $("#demo-cerrar").focus();
  }
  const cerrarDemo = () => ($("#demo-fondo").hidden = true);

  function abrirCarrito(abrir) {
    document.body.classList.toggle("carrito-abierto", abrir);
    $("#carrito").setAttribute("aria-hidden", String(!abrir));
    if (abrir) ocultarToast();
  }

  let toastTimer;
  function mostrarToast(id) {
    const p = state.data.productos.find((x) => x.id === id);
    if (!p) return;
    $("#toast-texto").textContent = `Agregaste ${p.nombre}${etiquetaOpcion(p) ? ` (${etiquetaOpcion(p)})` : ""}`;
    $("#toast").classList.add("visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(ocultarToast, 3500);
  }
  function ocultarToast() {
    clearTimeout(toastTimer);
    $("#toast").classList.remove("visible");
  }

  /* ---------- Estadísticas (GoatCounter, opcional) ---------- */

  function iniciarEstadisticas() {
    const codigo = String(CFG.GOATCOUNTER || "").trim();
    if (!codigo || /^(localhost|127\.|0\.0\.0\.0)/.test(location.hostname) || location.protocol === "file:") return;
    const s = document.createElement("script");
    s.async = true;
    s.src = "https://gc.zgo.at/count.js";
    s.dataset.goatcounter = /^https?:/.test(codigo) ? codigo : `https://${codigo}.goatcounter.com/count`;
    document.head.appendChild(s);
  }

  const pendientes = [];
  function contar(path, title) {
    if (!CFG.GOATCOUNTER || CFG.MODO_DEMO) return;
    const enviar = () => window.goatcounter.count({ path, title, event: true });
    if (window.goatcounter?.count) enviar();
    else if (pendientes.push(enviar) === 1) {
      let intentos = 0;
      const t = setInterval(() => {
        if (window.goatcounter?.count) { clearInterval(t); pendientes.splice(0).forEach((f) => f()); }
        else if (++intentos > 20) { clearInterval(t); pendientes.length = 0; }
      }, 500);
    }
  }

  const vistos = new Set();
  const timersVista = new Map();
  const observador =
    "IntersectionObserver" in window
      ? new IntersectionObserver(
          (entradas) => {
            for (const e of entradas) {
              const key = e.target.dataset.grupo;
              if (e.isIntersecting) {
                if (vistos.has(key) || timersVista.has(key)) continue;
                timersVista.set(key, setTimeout(() => {
                  timersVista.delete(key);
                  vistos.add(key);
                  observador.unobserve(e.target);
                  const g = state.grupos.get(key);
                  if (g) contar(`visto/${slug(g.nombre)}`, `Visto: ${g.nombre}`);
                }, 1500));
              } else {
                clearTimeout(timersVista.get(key));
                timersVista.delete(key);
              }
            }
          },
          { threshold: 0.6 }
        )
      : null;

  function observarTarjetas() {
    if (!observador || !CFG.GOATCOUNTER) return;
    observador.disconnect();
    timersVista.forEach(clearTimeout);
    timersVista.clear();
    $$("#catalogo .producto").forEach((li) => { if (!vistos.has(li.dataset.grupo)) observador.observe(li); });
  }

  /* ---------- Eventos ---------- */

  function eventos() {
    // Si una foto no carga, probar la siguiente; si no queda ninguna, mostrar el icono o nada.
    document.addEventListener(
      "error",
      (e) => {
        const img = e.target;
        if (!(img instanceof HTMLImageElement) || !img.classList.contains("producto-img")) return;
        const [siguiente, ...resto] = (img.dataset.alternativas || "").split("|").filter(Boolean);
        if (siguiente) {
          img.dataset.alternativas = resto.join("|");
          img.src = siguiente;
        } else {
          console.warn("Foto no encontrada:", img.alt, img.src);
          if (img.dataset.icono) {
            const div = document.createElement("div");
            div.className = "producto-img producto-icono";
            div.setAttribute("aria-hidden", "true");
            div.textContent = img.dataset.icono;
            img.replaceWith(div);
          } else img.remove();
        }
      },
      true
    );

    $("#nav-categorias").addEventListener("click", (e) => {
      const b = e.target.closest("[data-cat]");
      if (!b) return;
      state.categoria = b.dataset.cat;
      renderNav();
      renderCatalogo();
      $("#catalogo").scrollIntoView({ behavior: "smooth", block: "start" });
    });

    let t, tBusqueda;
    $("#buscar").addEventListener("input", (e) => {
      clearTimeout(t);
      t = setTimeout(() => { state.filtro = e.target.value; renderCatalogo(); }, 120);
      clearTimeout(tBusqueda);
      const q = normalizar(e.target.value).trim();
      if (q.length >= 3) tBusqueda = setTimeout(() => contar(`busqueda/${slug(q)}`, `Búsqueda: ${q}`), 1500);
    });

    $$("[data-instagram]").forEach((a) => a.addEventListener("click", () => contar("instagram", "Botón de Instagram")));

    $("#catalogo").addEventListener("click", (e) => {
      // "Ver más" / "Ver menos"
      const d = e.target.closest("[data-desc]");
      if (d) {
        const abierta = d.parentElement.classList.toggle("abierta");
        if (abierta) state.descAbiertas.add(d.dataset.desc); else state.descAbiertas.delete(d.dataset.desc);
        d.setAttribute("aria-expanded", abierta);
        d.textContent = abierta ? "Ver menos" : "Ver más";
        return;
      }
      // Elegir tamaño/variante: se redibuja solo esa tarjeta.
      const b = e.target.closest("[data-opcion]");
      if (!b) return;
      const g = state.grupos.get(b.dataset.grupo);
      if (!g) return;
      state.seleccion[g.key] = b.dataset.opcion;
      const tmp = document.createElement("ul");
      tmp.innerHTML = tarjeta(g);
      const nuevo = tmp.firstElementChild;
      b.closest(".producto").replaceWith(nuevo);
      observarTarjetas();
      $$(".opcion", nuevo).find((x) => x.dataset.opcion === b.dataset.opcion)?.focus();
    });

    document.addEventListener("click", (e) => {
      const b = e.target.closest("[data-acc]");
      if (!b) return;
      const id = b.dataset.id || b.closest("[data-id]")?.dataset.id;
      if (!id) return;
      const suma = b.dataset.acc === "mas";
      const desdeCarrito = !!b.closest(".carrito");
      cambiarCantidad(id, suma ? 1 : -1);
      if (suma && !desdeCarrito) {
        mostrarToast(id);
        const p = state.data.productos.find((x) => x.id === id);
        if (p) contar(`carrito/${slug(p.nombre)}`, `Agregado al carrito: ${p.nombre}`);
      }
    });

    $$("[data-abrir-carrito]").forEach((el) => el.addEventListener("click", () => abrirCarrito(true)));
    $$("[data-cerrar-carrito]").forEach((el) => el.addEventListener("click", () => abrirCarrito(false)));
    $("#btn-vaciar").addEventListener("click", vaciarCarrito);

    $("#catalogo").addEventListener("click", (e) => {
      const b = e.target.closest("[data-presupuesto]");
      if (b) pedirPresupuesto(b.dataset.presupuesto);
    });

    $("#btn-pagar").addEventListener("click", abrirPago);
    $$("[data-cerrar-pago]").forEach((el) => el.addEventListener("click", () => $("#pago").close()));
    $("#pago-form").addEventListener("submit", (e) => {
      e.preventDefault();
      compra.datos = Object.fromEntries([...new FormData(e.target)].map(([k, v]) => [k, v.trim()]));
      $("#pago-rechazado").hidden = true;
      pasoPago("pagar");
    });
    $("#pago-volver").addEventListener("click", () => pasoPago("datos"));
    $("#pago-aprobar").addEventListener("click", pagoAprobado);
    $("#pago-rechazar").addEventListener("click", () => ($("#pago-rechazado").hidden = false));
    $("#pago").addEventListener("close", () => {
      if ($('[data-paso="listo"]').hidden) return;
      $("#pago-form").reset();
      abrirCarrito(false);
    });

    $("#demo-cerrar").addEventListener("click", cerrarDemo);
    $("#demo-fondo").addEventListener("click", (e) => e.target === e.currentTarget && cerrarDemo());
    $("#demo-copiar").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText($("#demo-mensaje").textContent);
        $("#demo-copiar").textContent = "¡Copiado!";
      } catch {
        $("#demo-copiar").textContent = "No se pudo copiar";
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape" || $("#pago").open) return; // el diálogo de pago se cierra solo
      cerrarDemo();
      abrirCarrito(false);
    });
  }

  /* ---------- Inicio ---------- */

  function renderTodo() {
    state.grupos = agruparProductos(state.data.productos);
    renderNav();
    renderCatalogo();
    renderCarrito();
  }

  async function iniciar() {
    try {
      state.data = datosBase();
    } catch (e) {
      console.error(e);
      $("#catalogo").innerHTML = `<p class="vacio">No se pudo cargar el catálogo.<br><small>Revisá que exista datos/catalogo.js y que no tenga errores (una coma o comilla de más).</small></p>`;
      return;
    }
    state.carrito = cargarCarrito();
    aplicarTema();
    iniciarEstadisticas();
    renderNegocio();
    renderTodo();
    eventos();
    $("#anio").textContent = new Date().getFullYear();

    // Si hay planilla, se actualiza el catálogo cuando llega (mientras tanto se ve lo del archivo).
    const planilla = await datosDePlanilla();
    if (planilla) {
      state.data.categorias = planilla.categorias;
      state.data.productos = planilla.productos;
      renderTodo();
    }
  }

  iniciar();
})();

/**
 * Configuración técnica del catálogo (los textos y productos están en datos/catalogo.js).
 * TODOS LOS VALORES SON DE EJEMPLO.
 */
window.CATALOGO_CONFIG = {
  // Modo demostración: el botón "Enviar pedido" muestra en pantalla el mensaje que se mandaría
  // por WhatsApp en lugar de abrir WhatsApp. Poner false cuando el cliente tenga su número real.
  MODO_DEMO: true,

  // Pago online: los productos con precio se pagan desde el carrito y los "personalizado: true"
  // se piden por WhatsApp. Por ahora el pago es SIMULADO y solo funciona con MODO_DEMO: true.
  // Para cobrar de verdad hay que integrar un medio de pago (necesita un servidor que cree el cobro).
  // Con false (o sin modo demo), el carrito se envía por WhatsApp.
  PAGO_ONLINE: true,

  // Número de WhatsApp con código de país, sin + ni espacios (ej: "59899123456").
  // Número FICTICIO. Si queda vacío, se ocultan los botones de WhatsApp.
  WHATSAPP: "59800000000",

  // Instagram: "@usuario", "usuario" o el enlace del perfil. FICTICIO. Vacío = no se muestra.
  INSTAGRAM: "",

  // Opcional: enlace de una planilla de Google Sheets compartida como "Cualquier persona con el enlace: Lector".
  // Es pública: solo datos del catálogo, nunca de clientes ni pedidos. Vacío = se usa datos/catalogo.js.
  // Si la planilla no responde, la web sigue mostrando lo de datos/catalogo.js.
  SHEET_CSV_URL: "https://docs.google.com/spreadsheets/d/1cFgX0wncs984QKMRjJMJY-isC-m2zFF1EYlokXrlERc/edit?gid=0",

  // Opcional: registro de pedidos en una planilla (ver pedidos/LEEME.md). Vacío = solo WhatsApp.
  PEDIDOS_URL: "",

  // Carpeta de fotos cuando en "imagen" se escribe solo el nombre del archivo.
  CARPETA_IMAGENES: "img/productos/",

  // Estadísticas gratis con GoatCounter (https://www.goatcounter.com). Vacío = no se cuenta nada.
  GOATCOUNTER: "",

  MONEDA: "UYU",
  LOCALE: "es-UY",
};

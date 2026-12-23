/**
 * DATOS DEL CATÁLOGO  ·  Este es el archivo que se edita para cada cliente.
 *
 * TODO LO QUE HAY ACÁ ES DE EJEMPLO (negocio, nombres, precios, teléfono, Instagram).
 * "Dulce Miga" es una pastelería inventada para mostrar la web funcionando.
 *
 * Está en un .js (y no en un .json) para que la web funcione abriendo index.html
 * con doble clic, sin servidor.
 *
 * Productos — campos:
 *   categoria     id de una de las "categorias" de abajo
 *   nombre        texto
 *   descripcion   opcional. Una línea en blanco (\n\n) separa párrafos → aparece "Ver más"
 *   presentacion  opcional (tamaño: "Chica", "x6", "500 g"…)
 *   precio        número sin $ ni puntos. null = "Consultar"
 *   disponible    false = "Sin stock"
 *   destacado     true = etiqueta "Favorito"
 *   etiqueta      opcional: "Nuevo", "Oferta", "Últimas unidades" o cualquier texto (varias con coma)
 *   precioAnterior opcional: precio tachado ("Antes $X") para ofertas
 *   imagen        opcional: nombre de archivo en img/productos/ o enlace https://
 *   icono         opcional: emoji que se muestra cuando no hay foto
 *   variantes     opcional: lista de { presentacion, variante, precio, disponible } → una tarjeta con botones
 *   personalizado true = no va al carrito: se pide presupuesto por WhatsApp (el precio no hace falta)
 *   incluye       opcional: lista de productos → el producto es un KIT (combo)
 */
window.CATALOGO = {
  negocio: {
    nombre: "Dulce Miga",
    subtitulo: "Pastelería casera",
    duena: "Sofía",                          // se usa en "¡Hola Sofía!" del mensaje de WhatsApp
    lema: "Recién horneado, como en casa",
    actualizado: "2026-12-22",               // AAAA-MM-DD. Vacío = no se muestra la fecha
    pie: "Pastelería casera · Por encargo",
    anticipacionDias: 2,                     // días mínimos entre el pedido y la entrega
    legal: "Precios sujetos a modificación sin previo aviso. Pedidos con 48 h de anticipación.",
  },

  // Colores de la marca. Cambiando estos cuatro se adapta toda la web a otro cliente.
  tema: {
    fondo: "#fbf6f1",       // fondo general (claro)
    principal: "#b5654a",   // botones, chips activos
    oscuro: "#5a2f24",      // títulos, carrito
    acento: "#d9a441",      // detalles, burbuja del carrito, sello de la promo
  },

  // Sección "Sobre nosotros" (al final de la página).
  // Para poner una foto, guardarla como img/sobre.jpg. Si no existe, se muestra el logo.
  sobre: {
    antetitulo: "Sobre Sofía",
    titulo: "Todo sale de mi cocina",
    parrafos: [
      "Dulce Miga empezó con las tortas de los cumpleaños de la familia. Hoy horneo por encargo, en tandas chicas, con manteca de verdad, huevos de campo y nada de premezclas.",
      "Cada pedido se prepara para el día que lo necesitás, así llega fresco a tu mesa.",
    ],
    valores: [
      { titulo: "Casero", texto: "Recetas propias, sin premezclas ni conservantes." },
      { titulo: "Por encargo", texto: "Se hornea para tu fecha, nada queda en vidriera." },
    ],
    firma: "— Sofía",
  },

  promocion: {
    activa: true,
    minimoProductos: 3,
    porcentaje: 10,
    texto: "10% de descuento llevando 3 o más productos",
  },

  categorias: [
    { id: "tortas", nombre: "Tortas", descripcion: "Para cumpleaños, reuniones o porque sí." },
    { id: "tartas", nombre: "Tartas", descripcion: "Masa sablée hecha a mano y rellenos de estación." },
    { id: "budines", nombre: "Budines y Muffins", descripcion: "Ideales para el mate o el café." },
    { id: "galletitas", nombre: "Galletitas y Alfajores", descripcion: "Para regalar o para picar." },
    { id: "salado", nombre: "Salado", descripcion: "Panes y bocados para acompañar." },
    { id: "cajas", nombre: "Cajas de regalo", descripcion: "Combos armados, con precio especial." },
    { id: "personalizados", nombre: "Personalizados", descripcion: "Contanos tu idea por WhatsApp y te pasamos un presupuesto a medida." },
  ],

  productos: [
    {
      categoria: "tortas",
      nombre: "Torta de chocolate",
      descripcion: "Bizcochuelo húmedo de cacao, relleno de dulce de leche y cobertura de ganache.\n\nChica: 8 porciones. Grande: 16 porciones. Se puede personalizar con un mensaje escrito.",
      icono: "🍫",
      destacado: true,
      variantes: [
        { presentacion: "Chica", precio: 890 },
        { presentacion: "Grande", precio: 1590 },
      ],
    },
    {
      categoria: "tortas",
      nombre: "Cheesecake de frutos rojos",
      descripcion: "Base de galletitas, crema de queso suave y salsa casera de frutos rojos.",
      presentacion: "10 porciones",
      precio: 1200,
      icono: "🍰",
      etiqueta: "Nuevo",
    },
    {
      categoria: "tortas",
      nombre: "Torta de zanahoria",
      descripcion: "Especiada, con nueces y frosting de queso crema.",
      presentacion: "10 porciones",
      precio: 950,
      icono: "🥕",
    },
    {
      categoria: "tartas",
      nombre: "Lemon pie",
      descripcion: "Crema de limón bien ácida y merengue italiano dorado.",
      presentacion: "8 porciones",
      precio: 820,
      precioAnterior: 950,
      icono: "🍋",
    },
    {
      categoria: "tartas",
      nombre: "Tarta de manzana",
      descripcion: "Manzanas con canela sobre crema pastelera, con enrejado de masa.",
      presentacion: "8 porciones",
      precio: 780,
      icono: "🍎",
    },
    {
      categoria: "tartas",
      nombre: "Tarta de frutillas",
      descripcion: "Vuelve cuando empiece la temporada de frutillas.",
      presentacion: "8 porciones",
      precio: 990,
      icono: "🍓",
      disponible: false,
    },
    {
      categoria: "budines",
      nombre: "Budín",
      descripcion: "Budín casero de 500 g, húmedo y con glaseado.",
      presentacion: "500 g",
      icono: "🍞",
      variantes: [
        { variante: "Limón y amapola", precio: 390 },
        { variante: "Naranja", precio: 390 },
        { variante: "Banana y nuez", precio: 420, disponible: false },
      ],
    },
    {
      categoria: "budines",
      nombre: "Muffins",
      descripcion: "Caja de 6 muffins esponjosos.",
      presentacion: "Caja x6",
      icono: "🧁",
      variantes: [
        { variante: "Arándanos", precio: 480 },
        { variante: "Chips de chocolate", precio: 480 },
      ],
    },
    {
      categoria: "galletitas",
      nombre: "Alfajores de maicena",
      descripcion: "Rellenos de dulce de leche y con coco rallado en el borde.",
      icono: "🍪",
      destacado: true,
      variantes: [
        { presentacion: "x6", precio: 360 },
        { presentacion: "x12", precio: 680 },
      ],
    },
    {
      categoria: "galletitas",
      nombre: "Cookies con chips",
      descripcion: "Crocantes por fuera, blanditas por dentro.",
      presentacion: "6 unidades",
      precio: 420,
      icono: "🍪",
      etiqueta: "Últimas unidades",
    },
    {
      categoria: "salado",
      nombre: "Pan de masa madre",
      descripcion: "Fermentación lenta de 24 h. Corteza crocante y miga aireada.",
      presentacion: "800 g",
      precio: 290,
      icono: "🥖",
      etiqueta: "Nuevo",
    },
    {
      categoria: "salado",
      nombre: "Scones de queso",
      descripcion: "Para la merienda o para acompañar una sopa.",
      presentacion: "12 unidades",
      precio: 350,
      icono: "🧀",
    },
    {
      categoria: "cajas",
      nombre: "Caja Merienda",
      descripcion: "Todo lo necesario para una merienda de a cuatro.",
      precio: 1050,
      icono: "🎁",
      incluye: ["Budín Limón y amapola", "Alfajores de maicena x6", "Cookies con chips"],
    },
    {
      categoria: "cajas",
      nombre: "Caja Cumpleaños",
      descripcion: "Torta chica con mensaje personalizado y dos cajas de muffins para los invitados. Las velitas van de regalo.",
      precio: 1690,
      icono: "🎂",
      etiqueta: "Favorito",
      incluye: ["Torta de chocolate Chica", "2 x Muffins Chips de chocolate"],
    },
    {
      categoria: "personalizados",
      nombre: "Torta temática",
      descripcion: "Elegís el tema, los colores, el relleno y la cantidad de porciones.",
      icono: "🎨",
      personalizado: true,
    },
    {
      categoria: "personalizados",
      nombre: "Mesa dulce para eventos",
      descripcion: "Cumpleaños, casamientos y bautismos. La armamos según tus invitados y tu presupuesto.",
      icono: "🎉",
      personalizado: true,
    },
    {
      categoria: "personalizados",
      nombre: "Regalos para empresas",
      descripcion: "Cajas con el logo y los colores de tu empresa, en la cantidad que necesites.",
      icono: "💼",
      personalizado: true,
    },
  ],
};

import { UserRole } from '../../models/types';

export interface HelpTopic {
  id: string;
  title: string;
  route?: string;           // botón "Ir a …"
  roles: UserRole[];        // quién la usa
  summary: string;
  steps: string[];
  tips?: string[];
}

export interface HelpGroup { id: string; label: string; topics: HelpTopic[]; }

/** Rutina sugerida de un día de trabajo, en orden. */
export const DAILY_ROUTINE: { when: string; items: string[] }[] = [
  { when: 'Al abrir', items: [
    'Admin: actualiza la tasa del día (Bs por $) en Admin.',
    'Cajero: abre la caja con el efectivo base.',
    'Cajero: abre el canal de delivery en Despacho si vas a recibir pedidos a domicilio.',
  ] },
  { when: 'Durante el servicio', items: [
    'Meseros: abren mesas y cargan los pedidos desde Mesas; llegan solos a Cocina.',
    'Cocina: mueve cada pedido de Pendiente a Preparando y a Listo.',
    'Admin: aprueba los pagos móviles de clientes en Pagos.',
  ] },
  { when: 'Al cerrar', items: [
    'Cobra y cierra todas las mesas.',
    'Cajero: haz el cierre Z (cuadre ciego) en Caja.',
    'Admin: revisa Reportes y Auditoría del día.',
  ] },
];

export const HELP_GROUPS: HelpGroup[] = [
  { id: 'salon', label: 'Salón', topics: [
    { id: 'menu', title: 'Menú y pedidos de clientes', route: '/menu', roles: ['admin', 'waiter', 'customer'],
      summary: 'La carta digital. Los clientes piden desde su teléfono, en el local o a domicilio, y el personal la usa para tomar pedidos.',
      steps: [
        'Filtra por categoría arriba y toca "Agregar al pedido".',
        '"Personalizar" permite quitar o sumar ingredientes y elegir opciones (tamaño, extras…).',
        'El carrito queda a la derecha (en el teléfono, en el botón Carrito de abajo).',
        'Los clientes pagan a domicilio con Pago Móvil y suben el comprobante; el admin lo aprueba en Pagos.',
      ],
      tips: ['Si el local está cerrado, el menú lo muestra y no acepta pedidos de clientes.'] },
    { id: 'mesas', title: 'Mapa de mesas', route: '/mesas', roles: ['admin', 'waiter'],
      summary: 'Todas las mesas con su estado en tiempo real: libre (verde), ocupada (rojo), pidió la cuenta (amarillo) y por limpiar (gris).',
      steps: [
        'Toca una mesa libre para abrir su cuenta (nombre opcional y cantidad de personas).',
        'En una mesa ocupada: "Ver cuenta / Agregar pedido" o "Unir otra mesa" para juntar mesas en una sola cuenta.',
        'Al cobrar, la mesa pasa a "Por limpiar"; márcala como libre cuando esté lista.',
        'El botón "+ Mesa" crea mesas nuevas; cada mesa se puede editar o eliminar.',
      ] },
    { id: 'cuenta', title: 'Cuenta de la mesa y cobro', roles: ['admin', 'waiter'],
      summary: 'Todo lo que consumió la mesa, ronda por ronda, y el cobro final.',
      steps: [
        '"Agregar pedido" suma una ronda nueva, que va directo a Cocina.',
        '"Dividir" reparte la cuenta entre varias personas e imprime una por cada una.',
        '"Pedir cuenta" marca la mesa en amarillo; desde ahí puedes imprimir la factura con o sin IVA.',
        '"Cobrar": elige propina y, si aplica, un descuento (en % o en $, siempre con motivo).',
        'El pago puede ser mixto: efectivo $, efectivo Bs, Pago Móvil y tarjeta a la vez; "Resto" completa lo que falta.',
        'Para clientes de confianza, "Fiado" carga la cuenta a su crédito.',
      ],
      tips: ['Sin internet puedes abrir mesas, enviar pedidos y pedir la cuenta: se guardan en el equipo y salen solos al volver. Cocina no los ve hasta entonces, avísales.',
             'Sin internet solo cobra el equipo de caja, y no a fiado. Para anular o mover hace falta internet y que todo lo de esa mesa ya se haya enviado.',
             'Anular una ronda pide un motivo y queda registrado en Auditoría.',
             'Los montos en Bs se calculan con la tasa del día.'] },
    { id: 'comandas', title: 'Mis pedidos (meseros)', route: '/orders', roles: ['waiter'],
      summary: 'Los pedidos que tomaste tú, para seguir su estado sin ir a la cocina.',
      steps: ['Verás cuándo cada pedido pasa a "Listo" para llevarlo a la mesa.'] },
  ] },
  { id: 'cocina', label: 'Cocina', topics: [
    { id: 'kitchen', title: 'Panel de cocina', route: '/kitchen', roles: ['admin', 'chef'],
      summary: 'Los pedidos llegan solos y en tiempo real, con sonido de aviso.',
      steps: [
        'Cada tarjeta muestra la mesa o el cliente, los productos y sus personalizaciones.',
        'Avanza cada pedido: Pendiente → Preparando → Listo → Completado.',
        'Filtra por estado con los botones de arriba; el botón del parlante activa o silencia el sonido.',
        'Más abajo está el resumen del día, que se puede imprimir.',
      ] },
    { id: 'inventario', title: 'Inventario', route: '/inventario', roles: ['admin', 'chef'],
      summary: 'Insumos con su stock, costo y alerta de mínimo. Si el producto tiene receta, el stock se descuenta solo al vender.',
      steps: [
        'La lista sale ordenada por urgencia: primero los agotados, después los que están bajo el mínimo. Toca "Bajo" o "Agotados" arriba para ver solo esos; los botones de al lado cambian entre lista y tarjetas.',
        'La barra de cada insumo muestra el stock: la marca del medio es el mínimo.',
        '"Nuevo ítem": nombre, unidad, stock mínimo, costo y % de rendimiento (lo que se aprovecha tras la merma).',
        'Producto con varios sabores o modelos: en "Nuevo ítem" marca "Viene en varios sabores o modelos" y carga todos juntos. En la lista salen en un grupo con su total; tócalo para ver cada uno.',
        '¿Ya los tenías cargados por separado? Toca "Agrupar", marca los sabores, y revisa el nombre del grupo y de cada uno.',
        'Cuando llega mercancía de un grupo, toca su botón "Entrada", escribe cuánto llegó de cada sabor y guarda todo junto. Lo vacío no se toca. El admin puede poner cuánto pagó por todo: se reparte por igual y actualiza el costo. El admin puede agregar ahí mismo un sabor nuevo; al guardar, la app pregunta si también lo pone en el menú. Si dijiste que no, el botón "Al menú" del grupo lo hace después.',
        '"Registrar compra" suma stock y actualiza el costo.',
        'Preparaciones (sub-recetas, como la cebolla caramelizada): al crear el ítem marca "Es una preparación", carga los ingredientes de un lote y cuánto rinde.',
        'Cuando cocinas un lote toca "Producir lote": se descuentan los ingredientes, sube el stock de la preparación y su costo se calcula solo.',
        '"Entrada" (+) suma stock a mano y "Merma" (−) lo resta por pérdida (se quemó, se venció…). La venta descuenta sola, no hace falta cargarla.',
        'Historial, Editar y Eliminar están en el botón "⋯" de cada insumo. En la lista, ahí también están "Registrar compra" y "Producir lote".',
        '"Conteo" (arriba): escribe lo que hay de cada insumo; lo vacío no se toca. "Revisar" muestra las diferencias y "Aplicar" deja el stock igual a lo contado, todo de una vez y con registro en Auditoría.',
        '"Historial" muestra cada movimiento con fecha y responsable.',
        'Si una merma se cargó por error, en "Historial" toca "Deshacer": el stock vuelve y queda en auditoría.',
      ],
      tips: ['Las recetas se cargan en Admin, al editar cada producto. Con ellas ves el costo y la ganancia de cada producto.',
        'El admin ve arriba el "Total en inventario": el dinero que hay en existencias, a precio de costo. Los ítems sin costo no suman.',
        'Una preparación se usa en la receta de un producto como cualquier otro insumo.',
        'Si se corta internet puedes seguir cargando entradas, mermas, compras, lotes e ítems: se guardan en el equipo y salen solos al volver. No los cargues de nuevo.',
        'Conteo, ajuste, eliminar y deshacer una merma necesitan internet. Si se corta durante un conteo, deja la ventana abierta y aplícalo cuando vuelva.'] },
  ] },
  { id: 'caja', label: 'Caja', topics: [
    { id: 'caja', title: 'Caja', route: '/caja', roles: ['admin', 'cashier'],
      summary: 'Apertura, movimientos y cierre de la caja del turno.',
      steps: [
        'Abre la caja indicando el efectivo base, en $ o en Bs.',
        'Registra entradas (por ejemplo, cambio) y salidas o gastos (por ejemplo, compra de hielo) con su motivo, en $ o en Bs.',
        'Si te equivocaste, toca la base para corregirla, o el lápiz o la papelera de un movimiento para editarlo o borrarlo. Queda en auditoría.',
        'Admin: "Usar este equipo como caja" elige el único equipo que puede cobrar mesas sin internet. Los cobros se envían solos al volver; la caja no se cierra hasta que lleguen.',
        '"Ver corte X" muestra cómo va el turno sin cerrar nada.',
        '"Cerrar caja (cuadre ciego)": cuentas el efectivo sin ver lo esperado, y el sistema muestra si sobra o falta (reporte Z).',
        'Admin: si una caja se cerró por error, "Reabrir" en Cierres anteriores la deja abierta otra vez (pide motivo).',
      ] },
    { id: 'despacho', title: 'Despacho (delivery)', route: '/despacho', roles: ['admin', 'cashier'],
      summary: 'Control de los pedidos a domicilio.',
      steps: [
        'Abre o cierra el canal de delivery: cerrado, los clientes no pueden pedir a domicilio.',
        '"Por confirmar": pedidos nuevos para revisar y aceptar.',
        '"En curso": lo que está en cocina o en camino, con la ubicación del cliente.',
      ] },
    { id: 'fiado', title: 'Fiado / crédito', route: '/fiado', roles: ['admin', 'cashier'],
      summary: 'Clientes de confianza que pagan después, cada uno con su límite.',
      steps: [
        '"+ Cliente": nombre, teléfono y límite de crédito.',
        'Desde el cobro de una mesa se carga el consumo a su cuenta.',
        '"Abonar" registra un pago parcial o total.',
        'El lápiz edita nombre, teléfono y límite. La papelera elimina al cliente, solo si no debe nada.',
        '"Movimientos" muestra cargos y abonos. "Anular" corrige uno cargado por error: pide un motivo, ajusta el saldo y queda en Auditoría.',
      ],
      tips: ['Arriba ves el total por cobrar de todos los clientes.'] },
  ] },
  { id: 'admin', label: 'Administración', topics: [
    { id: 'reportes', title: 'Reportes', route: '/reportes', roles: ['admin'],
      summary: 'Cómo va el negocio en el período que elijas.',
      steps: [
        'Elige Hoy, Ayer, 7 días, 30 días, Este mes, o un rango de fechas propio.',
        'Arriba: ventas netas (ya sin descuentos), pedidos, ticket promedio, propinas y ganancia bruta en $ con su margen.',
        'Cada cifra trae una flecha: verde si subió y roja si bajó frente al período anterior del mismo largo.',
        'Ventas por día y horas pico: toca una barra para ver el monto. La raya gris es el período anterior.',
        'Productos más vendidos, con su margen; "CSV de productos" los descarga para Excel.',
        'Ventas por mesero: mesas cobradas, lo vendido, el ticket promedio y las propinas de cada uno.',
      ],
      tips: ['La ganancia y el margen solo cuentan productos con receta cargada; abajo dice qué parte de las ventas cubren.',
             'Una venta cuenta el día en que se cobró, no cuando se abrió la mesa.'] },
    { id: 'pagos', title: 'Pagos por aprobar', route: '/pagos', roles: ['admin'],
      summary: 'Comprobantes de Pago Móvil que subieron los clientes.',
      steps: ['Revisa la foto y la referencia, y aprueba o rechaza. Al aprobar, el pedido pasa a Cocina.'] },
    { id: 'cuentas', title: 'Cuentas del negocio', route: '/cuentas', roles: ['admin'],
      summary: 'Dónde está el dinero: efectivo en divisas, bancos, Zelle, etc.',
      steps: [
        '"+ Cuenta": nombre, tipo, moneda y saldo inicial.',
        'Depósito, Retiro y Gasto mueven el saldo; Transferir pasa dinero entre cuentas.',
        'El lápiz edita nombre y tipo; la papelera elimina (solo si el saldo es 0).',
      ] },
    { id: 'equipo', title: 'Equipo y roles', route: '/equipo', roles: ['admin'],
      summary: 'Quién trabaja en el local y qué puede ver cada uno.',
      steps: [
        'Para sumar a alguien: que cree su cuenta en la app (entra como Cliente).',
        'Búscalo aquí por nombre o correo y cámbiale el rol: Mesero, Cocina, Cajero o Admin.',
        'Para quitarle el acceso, devuélvelo a Cliente.',
      ],
      tips: ['Cada cambio de rol queda en Auditoría.', 'No puedes quitarte el rol de admin a ti mismo.'] },
    { id: 'auditoria', title: 'Auditoría', route: '/auditoria', roles: ['admin'],
      summary: 'Registro de acciones sensibles: rondas anuladas, descuentos y cambios de rol, con quién, cuándo y por qué.',
      steps: ['Revísala al cierre del día para detectar algo raro.'] },
    { id: 'admin', title: 'Panel de admin', route: '/admin', roles: ['admin'],
      summary: 'Configuración del menú y del negocio.',
      steps: [
        '"Agregar producto": nombre, precio, foto, categoría, ingredientes, opciones con precio extra y receta (insumos que consume).',
        'Mientras agregas insumos a la receta, el formulario muestra el costo y la ganancia del producto, en $ y en %. También sale en la tarjeta de cada producto.',
        'Variantes con stock propio (sabores de refresco, modelos de sticker): en Inventario carga los sabores en un grupo. Aquí crea un producto, p. ej. "Refresco 1lt", con un grupo obligatorio "Sabor" y en cada opción elige en "Descuenta" su insumo. Al vender se descuenta el sabor elegido.',
        'Categorías, Empaque (envases para delivery) y Landing (la portada pública).',
        'Tasa del día: Bs por $; se usa en todos los cobros y tickets.',
        '"Clientes registrados" muestra quién tiene cuenta.',
      ] },
  ] },
];

export const ROLE_SUMMARY: { role: UserRole; sees: string }[] = [
  { role: 'admin', sees: 'Todo: salón, cocina, caja y administración.' },
  { role: 'waiter', sees: 'Mesas, cuentas, cobros y sus pedidos.' },
  { role: 'chef', sees: 'Mesas, cocina e inventario.' },
  { role: 'cashier', sees: 'Mesas, caja, despacho y fiado.' },
  { role: 'customer', sees: 'Menú, sus pedidos y su cuenta.' },
];

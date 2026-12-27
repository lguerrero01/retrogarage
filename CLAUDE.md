# CLAUDE.md

Guía para Claude Code (claude.ai/code) al trabajar en este repositorio.

## Qué es esto

**Retro Garage** — POS de restaurante en Angular 17 (standalone components) con
backend **Supabase** y build móvil **Capacitor 8 (Android)**. Nació como app de
pedidos y hoy es un punto de venta completo: salón/mesas, comandas por estación,
inventario con recetario, multimoneda Bs/USD, delivery y caja.

## Comandos

```bash
npm start                  # ng serve → http://localhost:4200
npm run build              # build de producción
npm run watch              # build en watch (development)
npm test                   # Karma/Jasmine — OJO: no hay ni un solo .spec.ts todavía
npm run cap:sync           # build de producción + npx cap sync android
npm run cap:run            # build + npx cap run android
```

**No hay linter.** `eslint.config.js` es un resto de plantilla de React
(`react-hooks`, `react-refresh`), eslint no está instalado y no hay target
`lint` en `angular.json`. No lo invoques; si hace falta linting hay que montarlo
desde cero con `@angular-eslint`.

## Arquitectura

### Bootstrap y routing

`src/main.ts` arranca con `bootstrapApplication()` + `provideRouter(routes)` +
`provideAnimations()` + `provideHttpClient()`, y registra `/sw.js`.

El routing es **Angular Router estándar** (`src/app/app.routes.ts`), protegido
por `authGuard` (`src/app/guards/auth.guard.ts`) con `data: { requiredRole }`.
Los roles admitidos por el guard son `admin | chef | staff | cashier | customer`.
Casi todas las rutas se importan de forma **estática**, lo que infla el bundle
inicial por encima del budget de 1 MB. Las vistas nuevas van con `loadComponent`.

| Ruta | Componente | Rol |
|---|---|---|
| `/menu` | MenuView | público |
| `/orders` | WaiterOrdersView | staff |
| `/mesas`, `/mesas/cuenta/:id` | TablesMap, SessionDetail | staff |
| `/cuenta`, `/mis-pedidos` | AccountView, MyOrdersView | customer |
| `/pagos` | PaymentApprovalView | admin |
| `/kitchen` | KitchenView | chef |
| `/inventario` | InventoryView | chef |
| `/admin` | AdminPanel | admin |
| `/auditoria` | AuditView | admin |
| `/caja` | CajaView | cashier |
| `/despacho` | DespachoView | cashier |
| `/fiado` | FiadoView | staff |
| `/cuentas` | CuentasView | admin |
| `/reportes` | ReportesView (lazy) | admin |
| `/equipo` | EquipoView (lazy) | admin |
| `/ayuda` | AyudaView (lazy) | staff |

### Backend: Supabase

Cliente único en `src/app/config/supabase.client.ts`. Dos particularidades que
**no hay que revertir** (ambas resuelven cuelgues reales del login):

- la sesión vencida **no** se borra al abrir: Supabase la renueva. `watchedFetch`
  corta la renovación si no hay conexión y `AuthService` entra con el perfil
  guardado sin esperarla (antes había una purga, que pedía login sin internet),
- `auth.lock` reemplazado por un no-op para evitar contención de
  `navigator.locks` entre pestañas.

Credenciales en `src/environments/environment.ts` (**gitignored**;
`environment.example.ts` es la plantilla). Solo hay **anon key**, no service_role
— por eso todo lo privilegiado vive en RPCs `security definer`.

### Autenticación y roles

`AuthService` escucha `supabase.auth.onAuthStateChange` y carga el perfil desde
`profiles` (`role`, `name`). Roles: **`admin | chef | waiter | cashier |
customer`**.

- `ready$` es una promesa que resuelve cuando `INITIAL_SESSION` ya se procesó —
  el guard **debe** esperarla antes de comprobar autenticación.
- `hasRole()` es jerárquico: admin cubre chef y waiter. `canAccessCaja()` cubre
  admin + cashier. `isStaff()` = cualquiera que no sea `customer`.

### Estado y tiempo real

Estado en servicios con `BehaviorSubject` (`providedIn: 'root'`), alimentados
desde Supabase — **no** desde localStorage. localStorage solo guarda residuos de
UI (p. ej. el contexto de mesa activa en `SessionService`).

`SupabaseRealtimeService.subscribeToTable(table, onData)` hace el fetch inicial y
mantiene un caché por tabla aplicando los eventos `postgres_changes`
(INSERT/UPDATE/DELETE). `connected$` alimenta el indicador de conexión.

Servicios en `src/app/services/`: `app.service` (carrito, pedidos, menú),
`order-supabase`, `product-supabase`, `table`, `session`, `currency`,
`inventory`, `cash-register`, `credit`, `business-account`, `audit`,
`restaurant-config`, `customer`, `category`, `notification`, `toast`,
`confirm-dialog`, `push-subscription`, `billing`, `kitchen-comanda`, `print`,
`receipt` + renderers, `outbox`.

### Sin internet (fase A: abrir y ver)

- `src/sw.js` guarda la app (lista en `precache-manifest.json`, que genera
  `scripts/precache-manifest.js` en `build` y `build:pages`; `build:mobile` no
  lo necesita porque la tablet ya trae la app), las fuentes y las fotos públicas
  de Supabase. Las pantallas van red primero con `index.html` guardado de respaldo.
- `SupabaseRealtimeService` guarda cada tabla en IndexedDB (`offline/offline-store.ts`)
  y la muestra mientras llega el servidor; al volver la red (`NetworkService`)
  recarga todo. Se borra al cerrar sesión.
- Perfil (`rg-profile`) y configuración (`rg-config`) en localStorage para
  entrar y ver la tasa sin internet.
- Lecturas que no son realtime (caja, fiado, cuentas, auditoría, historial,
  reportes): `cachedQuery(key, fn)` en `offline/cached-query.ts`. Red primero;
  sin conexión, lo último guardado de ese usuario (30 días). Los errores del
  servidor se lanzan igual. Una lectura nueva debe usarlo.
- `offline/network-state.ts` decide si hay conexión preguntando al servidor, no
  solo con `navigator.onLine`. El fetch de Supabase pasa por ahí: sin conexión
  corta las lecturas, nunca los guardados (pudieron haberse aplicado).
- Con la sesión vencida sin renovar, `watchedFetch` rechaza las consultas: si
  salieran como anónimo, RLS devolvería listas vacías y pisarían lo guardado.
  Al volver la conexión, `renewSession()` renueva y luego se recargan las tablas.
- **Cola de envíos** (`services/outbox.service.ts`, `rg-outbox` en localStorage;
  sobrevive al cierre de sesión): abrir mesa, enviar pedido, avanzar en cocina y
  pedir la cuenta van con `outbox.submit()`. Con red salen al momento; sin red
  esperan y salen en orden. El `id` lo pone la app, así reintentar no duplica.
  `SupabaseRealtimeService` pinta lo pendiente encima de los datos del servidor.
  Al enviar tarde: si la mesa ya tenía cuenta, el pedido pasa a esa; si la cuenta
  se cerró, se rechaza y el aviso fijo lo muestra (reintentar o descartar).
- **Inventario** (08b): entradas, mermas, compras y producción van por la cola con
  la RPC `inventory_op`, que anota el id en `inventory_ops` para que reintentar no
  mueva el stock dos veces (`entries` carga varios sabores juntos, todo o nada); crear y editar ítems van como filas (editar manda solo
  lo que cambió). Conteo, ajuste, borrar y deshacer merma exigen conexión: fijan
  el stock y enviados tarde lo dejarían mal.
- **Cobrar una mesa** es la RPC `settle_session` (08a), todo o nada: guarda el
  cobro, archiva los pedidos y cierra la cuenta. El id lo pone la app (reintentar
  no cobra dos veces); rechaza si otro equipo ya cobró y deja la cuenta abierta si
  entraron pedidos que no se vieron. A fiado, la misma RPC carga
  la deuda al `customerId` del pago `credit` y exige conexión. Sin internet **solo** cobra el
  equipo de caja (`restaurant_config.cash_device`, se elige en `/caja` como
  admin). La caja no se cierra con envíos pendientes.
- Lo que no puede quedar en espera (fiar, cerrar sin cobrar, anular, mover, unir,
  completar) se frena con `outbox.blocked(id)`: exige conexión y nada pendiente
  en esa cuenta.

### Impresión de recibos

**Todo lo que se imprime pasa por un único camino.** No armes HTML a mano ni
llames a `window.print()` en un componente:

```
ReceiptTemplatesService  →  ReceiptService  →  ReceiptRenderer
   (qué dice el ticket)      (punto único)      (HtmlReceiptRenderer hoy)
```

- `models/receipt.ts` — `ReceiptBuilder`, primitivas que una térmica puede
  reproducir (texto, fila etiqueta/valor, separador, espaciado). Nada de CSS.
- `ReceiptTemplatesService` — **la fábrica de tickets**: `tableInvoice`,
  `splitAccounts`, `orderInvoice`, `dailySummary`, más `header`/`totals`/
  `footer` compartidos. Carga la config del negocio en su constructor, así que
  cualquier ticket sale con nombre/dirección/teléfono reales y el total en Bs
  sin que la vista tenga que hacer nada.
- `KitchenComandaService` — comandas de cocina (misma capa, plantilla propia
  por ser de otro dominio; toma el nombre del local de `businessName`).
- `PrintService` es un detalle interno de `HtmlReceiptRenderer`; **no lo
  inyectes** en otro sitio.

Para un ticket nuevo: añade un método a `ReceiptTemplatesService` y llama a
`receipts.print(...)`. Cambiar el encabezado o la moneda se hace una sola vez y
aplica a todos.

⚠️ **`window.print()` NO está implementado en el WebView de Capacitor.** En la
tablet no aparece ningún diálogo de impresión, por más que funcione en Chrome de
escritorio. Falta escribir `EscPosReceiptRenderer` (bytes ESC/POS por Bluetooth)
y registrarlo con `ReceiptService.useRenderer()`. Los plugins
`capacitor-thermal-printer*` del registry declaran `peerDependencies:
@capacitor/core ^7` y **no cubren Cap 8** — verificar peer deps antes de
instalar nada.

### Base de datos

Migraciones en `supabase/migrations/`, numeradas por fase del plan POS:
`01a-e` (mesas, sesiones, modificadores, auditoría) · `02a-i` (recetario,
costo/rendimiento, compras, merma, packaging, deshacer merma, sub-recetas, variantes con stock, conteo físico) · `03a/b/d` (tasa, pagos, IVA) ·
`04, 04a-e` (delivery) · `05a-f` (caja, fiado, reportes X/Z, cuentas, corregir/reabrir caja, editar/anular fiado) ·
`07a` (roles vía `admin_list_users`/`admin_set_role` + trigger de auditoría) ·
`07b` (descuentos en `payments` + trigger de auditoría) · `07c` (índices de reportes) · `08a` (cobrar mesa en un paso, equipo de caja) · `08b` (inventario sin internet) · `08c` (subcategoría y entrada por sabores) · `08d` (entrada por sabores con lo pagado).

Tablas: `profiles`, `products`, `orders`, `orders_history`, `restaurant_tables`,
`table_sessions`, `payments`, `customer_addresses`, `audit_log`,
`inventory_items`, `inventory_movements`, `purchases`, `cash_registers`,
`cash_movements`, `credit_customers`, `credit_transactions`,
`business_accounts`, `account_transactions`, `restaurant_config`.

RPCs (`security definer`): `submit_customer_order`, `submit_payment_proof`,
`approve_payment`, `reject_payment`, `set_delivery_open`, `void_order`,
`register_purchase`, `produce_batch`, `apply_stock_count`, `deduct_inventory_on_order` (trigger),
`open_cash_register`, `close_cash_register`, `cash_register_report`,
`update_cash_register_base`, `reopen_cash_register`,
`charge_to_account`, `register_credit_payment`, `reverse_credit_transaction`,
`delete_credit_customer`, `account_move`,
`account_transfer`, `settle_session`, `inventory_op`, `user_role`, `get_my_role`, `is_store_open`.

⚠️ **El esquema está versionado solo a medias.** `supabase/schema.sql` quedó
congelado en mayo y las migraciones posteriores solo hacen `ALTER TABLE`:
el `CREATE TABLE` de `inventory_items`, `inventory_movements` y
`restaurant_config` **no existe en el repo** (mismo problema que tuvo delivery
antes del rescate en `04_delivery_schema.sql`). Un `supabase db reset` desde
cero NO reconstruye la base.

**Por qué tanto RPC:** las RLS son restrictivas y a propósito. Ejemplos que hay
que respetar: `inventory_movements` solo acepta INSERT de admin/chef (por eso el
descuento de stock es un trigger server-side); `payments` no es legible por el
rol `cashier` (por eso el reporte X/Z es un RPC). Si una operación falla por
permisos, la solución es un RPC `security definer`, no aflojar la policy.

**Aplicar migraciones:** el login web de Supabase tiene hCaptcha que bloquea la
automatización. Se aplican por el SQL Editor del dashboard con una sesión ya
abierta: `monaco.editor.getModels()[0].setValue(sql)` + focus + `Ctrl+Enter`.
El fetch directo a `pg-meta/query` desde el contexto de página **falla**
("Cannot call proxy query without connection string"); solo funciona ejecutando
desde el editor.

### Estilos

Tailwind (`tailwind.config.js`) + `src/styles.css`. Paleta en CSS vars OKLCH
(`--brand-indigo|orange|purple|gold|canvas` en `:root`) expuestas a Tailwind como
`brand-*` (admiten `/opacidad`). **No usar hex sueltos**: `bg-brand-orange`,
`text-brand-indigo/80`, o `var(--brand-…)` en CSS/estilos inline.
Iconos con `lucide-angular`. Componentes con template inline en su mayoría.
Navegación: móvil con `bottom-nav` + hoja "Más"; en `lg+` barra lateral
agrupada y plegable (`side-nav`). Ambas salen de `components/nav-items.ts`
(campo `group` = sección). El shell reserva el ancho con `:has()`.
Transiciones entre rutas con `withViewTransitions` (CSS en `styles.css`).
Deploy web: `npm run deploy:pages` (GitHub Pages, `/retrogarage/`).
Vistas nuevas: contenedor `.page` y listas `.card-grid` (`styles.css`) para
que escalen a escritorio; `.panel`/`.panel-title` y `.chip`/`.chip-on` para
paneles y filtros. Fechas de día en hora local con `utils/date.ts` (no
`toISOString().slice`). Etiquetas (roles, métodos de pago, tipos de pedido,
acciones de auditoría) y costo de receta (`recipeCost`) viven en `models/types.ts`.
La guía de uso (`/ayuda`) sale de `components/ayuda/ayuda-content.ts`: si cambia
un flujo, actualizarla. Lo que se pegue bajo el header usa `var(--header-h)`.

## Estado del proyecto

Rama de trabajo **`feat/pos-fase1-mesas`** (34 commits sobre `master`, ya
pusheada, sin mergear). Los 5 módulos del plan POS están implementados y
verificados en vivo.

Deuda conocida, por si toca abordarla:

- **cero tests** (0 `.spec.ts`), sin CI (`.github/` no existe), sin README,
- linter inexistente (ver arriba),
- bundle inicial 1.09 MB (budget 1 MB), todas las rutas eager,
- `session-detail.component.ts` ~770 líneas, `admin-panel` ~570,
- ~48 `: any` y ~30 `console.*` que llegan a producción,
- `schema.sql` desactualizado (ver arriba),
- `EscPosReceiptRenderer` pendiente (ver arriba).

## Notas de verificación con Playwright

- Los `<select>` de Angular **no** reaccionan a eventos sintéticos
  (setter + dispatch); usar `mcp__playwright__browser_select_option`.
- Snapshots y volcados van a `.playwright-mcp/` (gitignored). No dejar `.md`
  sueltos en la raíz.
- Cuentas de prueba: `admin@` / `chef@` / `waiter@retrogarage.com`, clave
  `retrogarage`.

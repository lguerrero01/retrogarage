// ── Modificadores (Fase 1c-2) ───────────────────────────────
export interface ModifierOption {
  name: string;
  price?: number;   // sobreprecio opcional (ej. extra tocineta +1.00)
  /** Insumos que descuenta al venderse (variante: sabor de refresco, modelo de sticker…). */
  recipe?: RecipeIngredient[];
}

export interface ModifierGroup {
  id: string;
  name: string;             // ej. "Término de cocción", "Extras"
  required: boolean;        // obligatorio elegir
  min: number;              // mínimo de opciones a elegir (0 si opcional)
  max: number;              // máximo (1 = selección única)
  options: ModifierOption[];
}

/** Selección concreta hecha por el comensal sobre un grupo de modificadores. */
export interface SelectedModifier {
  group: string;
  option: string;
  price: number;
}

// Ingrediente de la receta: consumo de inventario por unidad vendida.
export interface RecipeIngredient {
  itemId: string;
  itemName: string;
  qty: number;
  unit?: string;
}

export interface MenuItem {
  id: string;
  name: string;
  description: string;
  price: number;
  category: string;
  image: string;
  available: boolean;
  customizable?: boolean;
  ingredients?: string[];
  modifierGroups?: ModifierGroup[];
  recipe?: RecipeIngredient[];
}

export interface CartItem extends MenuItem {
  quantity: number;
  selectedIngredients?: string[];
  removedIngredients?: string[];
  selectedModifiers?: SelectedModifier[];
}

export interface Customer {
  name: string;
  phone: string;
  table?: string;
  notes?: string;
}

export type OrderType = 'dine-in-staff' | 'dine-in-customer' | 'delivery';
export type PaymentStatus = 'not-required' | 'pending-proof' | 'in-review' | 'approved' | 'rejected';

export interface DeliveryAddress {
  label?: string;
  address: string;
  reference?: string;
  phone?: string;
  mapUrl?: string;   // link de ubicación (Google Maps) — Fase 4c
}

export interface Order {
  id: string;
  waiterId?: string;
  customer: Customer;
  items: CartItem[];
  total: number;
  status: 'awaiting-payment' | 'pending' | 'preparing' | 'ready' | 'completed' | 'cancelled';
  timestamp: Date;
  estimatedTime?: number;
  orderType?: OrderType;
  customerUserId?: string | null;
  deliveryAddress?: DeliveryAddress | null;
  deliveryFee?: number;
  paymentMethod?: string;
  paymentStatus?: PaymentStatus;
  paymentProofUrl?: string | null;
  paymentReference?: string | null;
  sessionId?: string | null;
  tableId?: string | null;
}

// ── Sesión de mesa / cuenta (Fase 1b) ───────────────────────
export type TableSessionStatus = 'open' | 'bill' | 'closed';

export interface TableSession {
  id: string;
  tableId: string | null;
  waiterId: string | null;
  status: TableSessionStatus;
  guestCount: number;
  customerName: string;
  total: number;
  openedAt: string;
  closedAt?: string | null;
}

/** Contexto de la sesión activa mientras el mesero toma el pedido. */
export interface ActiveSessionContext {
  sessionId: string;
  tableId: string;
  tableLabel: string;
  customerName: string;
}

export interface CustomerAddress {
  id: string;
  userId: string;
  label: string;
  address: string;
  reference: string;
  phone: string;
  isDefault: boolean;
  mapUrl?: string;   // link de ubicación (Google Maps) — Fase 4c
}

export type OrderStatus = Order['status'];

export interface DailySummary {
  date: string;
  totalOrders: number;
  totalRevenue: number;
  ordersByStatus: {
    'awaiting-payment': number;
    pending: number;
    preparing: number;
    ready: number;
    completed: number;
    cancelled: number;
  };
  ordersByCategory: { [category: string]: number };
  topItems: { name: string; quantity: number; revenue: number }[];
}

export interface Invoice {
  id: string;
  orderId: string;
  customer: Customer;
  items: CartItem[];
  total: number;
  timestamp: Date;
  restaurantInfo: {
    name: string;
    address: string;
    phone: string;
    email: string;
  };
}

export type UserRole = 'admin' | 'chef' | 'waiter' | 'customer' | 'cashier';

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Admin', chef: 'Cocina', waiter: 'Mesero', cashier: 'Cajero', customer: 'Cliente'
};

export interface User {
  id: string;
  email: string;
  role: UserRole;
  name: string;
}

export interface CashRegister {
  id: string;
  cashierId: string | null;
  cashierName: string;
  baseAmount: number;
  status: 'open' | 'closed';
  openedAt: string;
  closedAt?: string | null;
  countedUsd: number;
  countedBs: number;
  countedPos: number;
  exchangeRate: number;
  expectedCash: number;
  countedCash: number;
  differential: number;
  /** Cómo se cargó el fondo (baseAmount siempre está en USD). */
  baseCurrency: CashCurrency;
  baseOrig: number;
}

export type CashCurrency = 'usd' | 'bs';

export interface CashMovement {
  id?: string;
  registerId: string;
  type: 'in' | 'out';
  /** Siempre en USD; currency + origAmount guardan lo que se tecleó. */
  amount: number;
  currency: CashCurrency;
  origAmount: number;
  reason: string;
  createdAt?: string;
}

// ── Reporte X/Z de caja (Fase 5c) ───────────────────────────
export interface CashReportMethodLine {
  method: string;       // PaymentMethod ('cash_usd' | 'cash_bs' | ...)
  amountUsd: number;
  count: number;
}

export interface CashReport {
  id: string;
  cashierName: string;
  status: 'open' | 'closed';
  openedAt: string;
  closedAt?: string | null;
  baseAmount: number;
  exchangeRate: number;
  byMethod: CashReportMethodLine[];
  salesTotal: number;
  tipsTotal: number;
  txCount: number;
  cashIn: number;
  cashOut: number;
  expectedCash: number;
  countedUsd: number;
  countedBs: number;
  countedPos: number;
  countedCash: number;
  differential: number;
}

export interface CreditCustomer {
  id: string;
  name: string;
  phone: string;
  creditLimit: number;
  balance: number;
  createdAt?: string;
}

export interface CreditTransaction {
  id: string;
  customerId: string;
  /** reversal = anula el cargo o abono de `reversalOf`. */
  type: 'charge' | 'payment' | 'reversal';
  amount: number;
  note: string;
  reversalOf: string | null;
  createdAt: string;
}

// ── Cuentas del negocio / tesorería (Fase 5d) ───────────────
export type AccountKind = 'bank' | 'cash' | 'mobile' | 'other';
export type AccountCurrency = 'USD' | 'BS';

export interface BusinessAccount {
  id: string;
  name: string;
  kind: AccountKind;
  currency: AccountCurrency;
  balance: number;
  active: boolean;
  createdAt?: string;
}

export interface AccountTransaction {
  id: string;
  accountId: string;
  type: 'deposit' | 'withdrawal' | 'expense' | 'transfer_in' | 'transfer_out';
  amount: number;
  note: string;
  counterpartId?: string | null;
  createdAt?: string;
}

export interface AuthState {
  isAuthenticated: boolean;
  user: User | null;
  idToken?: string | null;
}

// ── Mapa de mesas (Fase 1a) ─────────────────────────────────
export type TableStatus = 'free' | 'occupied' | 'bill' | 'dirty';
export type TableShape = 'square' | 'round' | 'rect';

export interface RestaurantTable {
  id: string;
  label: string;
  zone: string;
  capacity: number;
  posX: number;
  posY: number;
  shape: TableShape;
  status: TableStatus;
  mergedInto: string | null;
  sortOrder: number;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

// ── Cobros / pagos mixtos (Fase 3b) ─────────────────────────
export type PaymentMethod = 'cash_bs' | 'cash_usd' | 'pago_movil' | 'card' | 'credit';

export const ORDER_TYPE_LABELS: Record<OrderType, string> = {
  'dine-in-staff': 'Mesa (mesero)', 'dine-in-customer': 'Cliente en el local', 'delivery': 'A domicilio'
};

export const AUDIT_ACTION_LABELS: Record<string, string> = {
  void_order: 'Ronda anulada', discount: 'Descuento', role_change: 'Cambio de rol',
  cash_base_change: 'Fondo de caja', cash_movement_edit: 'Movimiento editado',
  cash_movement_delete: 'Movimiento borrado', cash_reopen: 'Caja reabierta',
  merma_reversal: 'Merma deshecha', credit_reversal: 'Fiado anulado',
  credit_customer_delete: 'Cliente de fiado eliminado', stock_count: 'Conteo físico'
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash_usd: 'Efectivo $', cash_bs: 'Efectivo Bs', pago_movil: 'Pago Móvil', card: 'Tarjeta', credit: 'Fiado'
};

export interface PaymentEntry {
  method: PaymentMethod;
  amountUsd: number;
  amountBs: number;
  customerId?: string;   // solo 'credit': a quién se le carga la deuda
}

export interface Payment {
  tableLabel: string;
  subtotal: number;   // USD
  discount?: number;  // USD
  discountReason?: string;
  tip: number;        // USD
  total: number;      // USD = subtotal - discount + tip
  exchangeRate: number;
  methods: PaymentEntry[];
}

// ── Auditoría (Fase 1e) ─────────────────────────────────────
export interface AuditEntry {
  id: string;
  action: string;
  actorName: string;
  entity: string;
  entityId: string | null;
  reason: string;
  details: any;
  createdAt: string;
}

export type InventoryMovementType = 'entrada' | 'salida' | 'ajuste';

export interface InventoryItem {
  id: string;
  name: string;
  category: string;
  /** Agrupa variantes dentro de la categoría: "Refresco 1lt" reúne sus sabores. '' = suelto. */
  subcategory: string;
  unit: string;
  quantity: number;
  minQuantity: number;
  notes: string;
  cost: number;          // costo por unidad (bruto/compra)
  yieldFactor: number;   // % de rendimiento (100 = sin merma)
  /** Si tiene receta es una preparación (sub-receta): cantidades por lote. */
  recipe?: RecipeIngredient[];
  /** Cuánto rinde un lote de la receta, en la unidad del ítem. */
  batchYield?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface InventoryMovement {
  id: string;
  itemId: string;
  type: InventoryMovementType;
  quantity: number;
  reason: string;
  responsible?: string;
  createdBy?: string | null;
  createdAt: string;
  /** Si esta entrada deshace una merma, el id de esa merma. */
  reversalOf?: string | null;
}
/** Un insumo que cambió en un conteo físico (lo que devuelve apply_stock_count). */
export interface StockCountChange {
  item: string;
  before: number;
  after: number;
  diff: number;
}

/** Insumos de una misma subcategoría (los sabores de "Refresco 1lt"). */
export interface InventoryGroup {
  name: string;
  items: InventoryItem[];
}

/** Lo que llegó de un grupo. `newItems` son sabores que no existían: se crean con su cantidad. */
export interface GroupEntry {
  entries: { itemId: string; quantity: number }[];
  newItems: InventoryItem[];
  /** Motivo; si se dijo cuánto se pagó, el proveedor. */
  reason: string;
  /** Lo pagado por unidad: además de sumar stock, actualiza el costo. Sin esto, el costo no cambia. */
  paid?: { unitCostUsd: number; currency: 'usd' | 'bs'; origUnitAmount: number };
}

/** Para comparar nombres: "chinotto " y "Chinotto" son el mismo. */
export const nameKey = (name: string): string => name.trim().toLowerCase();

/** Identidad de un grupo: "refresco 1LT" y "Refresco 1lt" son el mismo. */
export function groupKey(i: Pick<InventoryItem, 'category' | 'subcategory'>): string {
  return `${nameKey(i.category)}|${nameKey(i.subcategory)}`;
}

/** Los insumos que ya están en ese grupo; ninguno si no se dice cuál. */
export function groupMembers(items: InventoryItem[], group: Pick<InventoryItem, 'category' | 'subcategory'>): InventoryItem[] {
  if (!group.subcategory.trim()) return [];
  const key = groupKey(group);
  return items.filter(i => groupKey(i) === key);
}

/** En un grupo no se repiten nombres. Mensaje con el primero repetido, entre sí o con los que ya están; '' = ninguno. */
export function repeatedNameError(names: string[], existing: InventoryItem[] = []): string {
  const seen = new Set(existing.map(i => nameKey(i.name)));
  const repeated = names.find(n => seen.size === seen.add(nameKey(n)).size);
  return repeated ? `"${repeated.trim()}" ya está en el grupo` : '';
}

/** Cantidad con 4 decimales: evita 0.30000000000000004. */
export const roundQty = (n: number): number => Math.round(n * 1e4) / 1e4;

/** Nombre completo: "Refresco 1lt · Chinotto". Fuera de su grupo, "Chinotto" solo no dice cuál es. */
export function itemLabel(i: Pick<InventoryItem, 'name' | 'subcategory'>): string {
  return i.subcategory ? `${i.subcategory} · ${i.name}` : i.name;
}

/** Orden alfabético en español (ñ, acentos) para listas de insumos. */
export const byName = new Intl.Collator('es');

/** Valores usados, sin repetir ni vacíos, en orden alfabético. */
export const distinct = (values: string[]): string[] => [...new Set(values.filter(Boolean))].sort(byName.compare);

// ── Estado de stock (tarjeta, lista, contadores y orden por urgencia) ──
export type StockStatus = 'out' | 'low' | 'ok';

export function stockStatus(i: Pick<InventoryItem, 'quantity' | 'minQuantity'>): StockStatus {
  if (i.quantity <= 0) return 'out';
  return i.quantity <= i.minQuantity ? 'low' : 'ok';
}

export const STOCK_STATUS_LABEL: Record<StockStatus, string> = { out: 'Agotado', low: 'Bajo', ok: 'En stock' };

/** Relleno de la barra de stock (0–100). El mínimo cae en la mitad de la barra. */
export function stockPercent(i: Pick<InventoryItem, 'quantity' | 'minQuantity'>): number {
  if (i.quantity <= 0) return 0;
  if (i.minQuantity <= 0) return 100;
  return Math.min(100, (i.quantity / (i.minQuantity * 2)) * 100);
}

/** Costo real por unidad de un insumo, con la merma (yieldFactor = % aprovechable). */
export function realUnitCost(i: Pick<InventoryItem, 'cost' | 'yieldFactor'>): number {
  const y = Number(i.yieldFactor) || 100;
  return y > 0 ? (Number(i.cost) || 0) / (y / 100) : 0;
}

/** Cantidad bruta a descontar para obtener `netQty` aprovechable. Igual que en los RPC de SQL. */
export function grossQty(netQty: number, i: Pick<InventoryItem, 'yieldFactor'> | undefined): number {
  return netQty / ((Number(i?.yieldFactor) || 100) / 100);
}

/** Deja solo los ingredientes con insumo y cantidad > 0 (lo que se guarda). */
export function cleanRecipe(recipe: RecipeIngredient[] | null | undefined): RecipeIngredient[] {
  return (recipe ?? [])
    .filter(r => r.itemId && (Number(r.qty) || 0) > 0)
    .map(r => ({ itemId: r.itemId, itemName: r.itemName, qty: Number(r.qty), unit: r.unit ?? '' }));
}

/** Un insumo con receta es una preparación que se produce por lotes. */
export function isPrep(i: Pick<InventoryItem, 'recipe'>): boolean {
  return (i.recipe?.length ?? 0) > 0;
}

/** Costo de una unidad de la preparación: receta del lote / rendimiento. Igual que produce_batch en SQL. */
export function prepUnitCost(recipe: RecipeIngredient[] | null | undefined, batchYield: number | undefined, itemsById: Map<string, Pick<InventoryItem, 'cost' | 'yieldFactor'>>): number {
  return recipeCost(recipe, itemsById) / (Number(batchYield) || 1);
}

/** Costo de una unidad del producto según su receta. Mismo cálculo que el descuento de stock en SQL. */
export function recipeCost(recipe: RecipeIngredient[] | null | undefined, itemsById: Map<string, Pick<InventoryItem, 'cost' | 'yieldFactor'>>): number {
  return (recipe ?? []).reduce((sum, r) => {
    const it = itemsById.get(r.itemId);
    return it ? sum + (Number(r.qty) || 0) * realUnitCost(it) : sum;
  }, 0);
}

/** Sin costo cargado, un insumo no suma en los totales ni en las recetas. */
export const hasCost = (i: Pick<InventoryItem, 'cost'> | undefined): boolean => (Number(i?.cost) || 0) > 0;

/** Dinero invertido en lo que hay de un insumo. Un stock negativo (se vendió sin cargar) no resta. */
export function stockValue(i: Pick<InventoryItem, 'quantity' | 'cost'>): number {
  return Math.max(0, Number(i.quantity) || 0) * (Number(i.cost) || 0);
}

/** Margen en % sobre la venta; null si no hay venta. */
export function marginPct(revenue: number, cost: number): number | null {
  return revenue > 0 ? (1 - cost / revenue) * 100 : null;
}

export interface ProductMargin {
  cost: number;
  profit: number;
  pct: number | null;
  /** Insumos de la receta sin costo cargado: la ganancia real es menor. */
  uncosted: string[];
}

/** Ganancia de una unidad del producto según su precio y su receta. */
export function productMargin(price: number | undefined, recipe: RecipeIngredient[], itemsById: Map<string, InventoryItem>): ProductMargin {
  const sale = Number(price) || 0;
  const cost = recipeCost(recipe, itemsById);
  return {
    cost,
    profit: sale - cost,
    pct: marginPct(sale, cost),
    uncosted: recipe.filter(r => r.itemId && !hasCost(itemsById.get(r.itemId))).map(r => r.itemName)
  };
}

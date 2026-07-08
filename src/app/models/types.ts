// ── Modificadores (Fase 1c-2) ───────────────────────────────
export interface ModifierOption {
  name: string;
  price?: number;   // sobreprecio opcional (ej. extra tocineta +1.00)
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

export interface User {
  id: string;
  email: string;
  role: 'admin' | 'chef' | 'waiter' | 'customer' | 'cashier';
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
}

export interface CashMovement {
  id?: string;
  registerId: string;
  type: 'in' | 'out';
  amount: number;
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

export interface PaymentEntry {
  method: PaymentMethod;
  amountUsd: number;
  amountBs: number;
}

export interface Payment {
  id?: string;
  sessionId: string | null;
  tableLabel: string;
  waiterName: string;
  subtotal: number;   // USD
  tip: number;        // USD
  total: number;      // USD
  exchangeRate: number;
  methods: PaymentEntry[];
  createdAt?: string;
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
  unit: string;
  quantity: number;
  minQuantity: number;
  notes: string;
  cost: number;          // costo por unidad (bruto/compra)
  yieldFactor: number;   // % de rendimiento (100 = sin merma)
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
}
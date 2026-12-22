import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { filter, map, distinctUntilChanged } from 'rxjs/operators';
import { CartItem, Order, Customer, MenuItem } from '../models/types';
import { menuItems as defaultMenuItems } from '../data/menu-items';
import { NotificationService } from './notification.service';
import { SupabaseRealtimeService } from './supabase-realtime.service';
import { AuthService } from './auth.service';
import { ProductSupabaseService } from './product-supabase.service';
import { OrderSupabaseService } from './order-supabase.service';
import { dbOrderToOrder } from './order-supabase.service';
import { OutboxService } from './outbox.service';
import { PushSubscriptionService } from './push-subscription.service';

interface DbOrder {
  id: string;
  waiter_id: string | null;
  table_number: number;
  items: CartItem[];
  total: number;
  status: Order['status'];
  customer_preferences: { name?: string; phone?: string; notes?: string } | null;
  created_at: string;
  updated_at: string;
}

interface DbProduct {
  id: string;
  name: string;
  description: string;
  ingredients: string[];
  price: number;
  images: string[];
  is_available: boolean;
  category: string;
  modifier_groups?: MenuItem['modifierGroups'];
  recipe?: MenuItem['recipe'];
}

function dbProductToMenuItem(p: DbProduct): MenuItem {
  const groups = p.modifier_groups ?? [];
  return {
    id: p.id,
    name: p.name,
    description: p.description ?? '',
    price: p.price,
    category: p.category ?? '',
    image: p.images?.[0] ?? '',
    available: p.is_available ?? true,
    customizable: (p.ingredients?.length ?? 0) > 0 || groups.length > 0,
    ingredients: p.ingredients ?? [],
    modifierGroups: groups,
    recipe: p.recipe ?? []
  };
}

@Injectable({
  providedIn: 'root'
})
export class AppService {
  private cartSubject = new BehaviorSubject<CartItem[]>(this.getStoredCart());
  // Los pedidos guardados en el equipo los trae SupabaseRealtimeService (IndexedDB).
  private ordersSubject = new BehaviorSubject<Order[]>([]);
  private menuItemsSubject = new BehaviorSubject<MenuItem[]>(this.getStoredMenuItems());
  private archivedOrdersSubject = new BehaviorSubject<Order[]>([]);
  private loadingMenuSubject = new BehaviorSubject<boolean>(true);
  private loadingOrdersSubject = new BehaviorSubject<boolean>(true);
  private cartOpenSubject = new BehaviorSubject<boolean>(false);
  private ordersInitialized = false;

  cart$ = this.cartSubject.asObservable();
  orders$ = this.ordersSubject.asObservable();
  menuItems$ = this.menuItemsSubject.asObservable();
  archivedOrders$ = this.archivedOrdersSubject.asObservable();
  loadingMenu$ = this.loadingMenuSubject.asObservable();
  loadingOrders$ = this.loadingOrdersSubject.asObservable();
  cartOpen$ = this.cartOpenSubject.asObservable();

  setCartOpen(open: boolean) { this.cartOpenSubject.next(open); }

  constructor(
    private notificationService: NotificationService,
    private realtimeService: SupabaseRealtimeService,
    private authService: AuthService,
    private productService: ProductSupabaseService,
    private orderService: OrderSupabaseService,
    private pushService: PushSubscriptionService,
    private outbox: OutboxService
  ) {
    try { localStorage.removeItem('restaurant-orders'); } catch { /* copia vieja: los pedidos ya no se guardan aquí */ }
    this.initRealtimeListeners();
    this.loadArchivedOrders();
    // Push a todos los chefs/admins (incluso con la app cerrada) cuando el pedido
    // llega al servidor: al momento, o al volver la conexión.
    this.outbox.applied$.pipe(filter(({ write }) => write.table === 'orders' && write.type === 'insert'))
      .subscribe(({ write: { row } }) =>
        this.pushService.sendToChefs(row.id, (row['customer_preferences'] as { name?: string })?.name ?? ''));

    // Al hacer login, el fetch inicial pudo haber corrido sin auth (RLS vacío).
    // Re-fetch con el token activo para poblar los datos correctamente.
    this.authService.authState$.pipe(
      map(s => s.isAuthenticated),
      distinctUntilChanged(),
      filter(isAuth => isAuth)
    ).subscribe(() => {
      this.loadingOrdersSubject.next(true);
      this.realtimeService.resubscribeAll(); // recrea canales con JWT autenticado
      this.loadArchivedOrders();
    });
  }

  loadArchivedOrders() {
    this.orderService.getArchivedOrders()
      .then(orders => this.archivedOrdersSubject.next(orders))
      .catch(err => console.error('Error loading archived orders:', err));
  }

  async deleteArchivedOrder(orderId: string): Promise<void> {
    await this.orderService.deleteArchivedOrder(orderId);
    this.archivedOrdersSubject.next(
      this.archivedOrdersSubject.value.filter(o => o.id !== orderId)
    );
  }

  private initRealtimeListeners() {
    this.realtimeService.listenToTable<DbOrder>('orders', (rows, fromCache) => {
      const orders = rows.map(dbOrderToOrder);

      // Lo guardado en el equipo se muestra, pero no cuenta como "ya visto":
      // si no, al llegar el servidor sonaría por todo lo pendiente acumulado.
      if (fromCache) {
        this.ordersSubject.next(orders);
        this.loadingOrdersSubject.next(false);
        return;
      }

      if (this.ordersInitialized) {
        const prevIds = new Set(this.ordersSubject.value.map(o => o.id));
        const newIds = new Set(orders.map(o => o.id));

        // Notificar al chef cuando llega un nuevo pedido pendiente
        if (this.authService.hasRole('chef')) {
          orders
            .filter(o => !prevIds.has(o.id) && o.status === 'pending')
            .forEach(o => this.notificationService.notifyNewOrder(o.id, o.customer.name));
        }

        // Si algún pedido desapareció (fue completado/cancelado por otro cliente), recargar archivados
        const someRemoved = [...prevIds].some(id => !newIds.has(id));
        if (someRemoved) {
          this.loadArchivedOrders();
        }
      }
      this.ordersInitialized = true;

      this.ordersSubject.next(orders);
      this.loadingOrdersSubject.next(false);
    });

    this.realtimeService.listenToTable<DbProduct>('products', (rows) => {
      const items = rows.map(dbProductToMenuItem);
      this.menuItemsSubject.next(items);
      this.loadingMenuSubject.next(false);
      localStorage.setItem('restaurant-menu-items', JSON.stringify(items));
    });
  }

  private getStoredCart(): CartItem[] {
    try { return JSON.parse(localStorage.getItem('restaurant-cart') ?? '[]'); } catch { return []; }
  }

  private getStoredMenuItems(): MenuItem[] {
    try {
      const stored = localStorage.getItem('restaurant-menu-items');
      return stored ? JSON.parse(stored) : defaultMenuItems;
    } catch { return defaultMenuItems; }
  }

  private updateCartStorage(cart: CartItem[]) {
    localStorage.setItem('restaurant-cart', JSON.stringify(cart));
    this.cartSubject.next(cart);
  }

  addToCart(item: CartItem) {
    const currentCart = this.cartSubject.value;
    const idx = currentCart.findIndex(c =>
      c.id === item.id &&
      JSON.stringify(c.selectedIngredients) === JSON.stringify(item.selectedIngredients) &&
      JSON.stringify(c.removedIngredients) === JSON.stringify(item.removedIngredients) &&
      JSON.stringify(c.selectedModifiers) === JSON.stringify(item.selectedModifiers)
    );
    if (idx !== -1) {
      const updated = [...currentCart];
      updated[idx].quantity += item.quantity;
      this.updateCartStorage(updated);
    } else {
      this.updateCartStorage([...currentCart, item]);
    }
  }

  removeFromCart(itemId: string) {
    this.updateCartStorage(this.cartSubject.value.filter(i => i.id !== itemId));
  }

  updateCartItemQuantity(itemId: string, quantity: number) {
    if (quantity <= 0) { this.removeFromCart(itemId); return; }
    this.updateCartStorage(this.cartSubject.value.map(i => i.id === itemId ? { ...i, quantity } : i));
  }

  clearCart() {
    this.updateCartStorage([]);
  }

  createOrder(
    customer: Customer,
    session?: { sessionId: string; tableId: string } | null,
    opts?: { items?: CartItem[]; remaining?: CartItem[] }
  ): Promise<Order | null> {
    // opts.items permite enviar solo una parte del carrito (botón "retener");
    // opts.remaining son los ítems retenidos que quedan en el carrito.
    const items = opts?.items ?? this.cartSubject.value;
    if (!items.length) return Promise.resolve(null);
    const waiterId = this.authService.getCurrentUser()?.id ?? '';
    return this.orderService.createOrder(items, customer, waiterId, session)
      .then(order => {
        if (opts?.remaining && opts.remaining.length) {
          this.updateCartStorage(opts.remaining);
        } else {
          this.clearCart();
        }
        this.notificationService.notifyNewOrder(order.id, customer.name);
        return order;
      })
      .catch(err => {
        console.error('Error creating order:', err);
        return null;
      });
  }

  updateOrderStatus(orderId: string, status: 'preparing' | 'ready' | 'completed') {
    const order = this.ordersSubject.value.find(o => o.id === orderId);
    if (!order) return;

    if (status !== 'completed') {
      // La cola de envíos ya muestra el cambio en la lista mientras se guarda.
      this.orderService.advanceStatus(order, status)
        .catch(err => console.error('Error updating status:', err));
      return;
    }

    const completedOrder = { ...order, status };
    // Actualización optimista: mueve el pedido a archivados de inmediato
    // para que las estadísticas no tengan un gap mientras llega el realtime DELETE
    this.archivedOrdersSubject.next([completedOrder, ...this.archivedOrdersSubject.value]);

    this.orderService.updateStatus(orderId, 'completed')
      .then(() => this.orderService.archiveOrder(completedOrder))
      .then(() => this.loadArchivedOrders()) // sincroniza con Supabase
      .catch(console.error);

    // Quita el pedido de la lista activa optimísticamente
    this.ordersSubject.next(this.ordersSubject.value.filter(o => o.id !== orderId));
  }

  cancelOrder(orderId: string): Promise<void> {
    const order = this.ordersSubject.value.find(o => o.id === orderId);
    if (!order) return Promise.reject('Order not found');

    const cancelledOrder = { ...order, status: 'cancelled' as const };
    // Actualización optimista: refleja el cambio antes del round-trip
    this.archivedOrdersSubject.next([cancelledOrder, ...this.archivedOrdersSubject.value]);
    this.ordersSubject.next(this.ordersSubject.value.filter(o => o.id !== orderId));

    return this.orderService.updateStatus(orderId, 'cancelled')
      .then(() => this.orderService.archiveOrder(cancelledOrder))
      .then(() => this.loadArchivedOrders())
      .catch(console.error) as Promise<void>;
  }

  addMenuItem(item: MenuItem) {
    this.productService.create(item).catch(err => console.error('Error creating product:', err));
  }

  updateMenuItem(itemId: string, updates: Partial<MenuItem>) {
    this.productService.update(itemId, updates).catch(err => console.error('Error updating product:', err));
  }

  deleteMenuItem(itemId: string) {
    this.productService.delete(itemId).catch(err => console.error('Error deleting product:', err));
  }

  getCartTotal(): number {
    return this.cartSubject.value.reduce((t, i) => t + i.price * i.quantity, 0);
  }

  getCartItemCount(): number {
    return this.cartSubject.value.reduce((c, i) => c + i.quantity, 0);
  }

  getCurrentCart(): CartItem[] { return this.cartSubject.value; }
  getCurrentOrders(): Order[] { return this.ordersSubject.value; }
  getCurrentMenuItems(): MenuItem[] { return this.menuItemsSubject.value; }
}

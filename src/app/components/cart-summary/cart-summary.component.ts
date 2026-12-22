import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { LucideAngularModule, X, Plus, Minus, ShoppingBag, LogIn } from 'lucide-angular';
import { AppService } from '../../services/app.service';
import { AuthService } from '../../services/auth.service';
import { OutboxService } from '../../services/outbox.service';
import { ToastService } from '../../services/toast.service';
import { SessionService } from '../../services/session.service';
import { CurrencyService } from '../../services/currency.service';
import { RestaurantConfigService, OpenState } from '../../services/restaurant-config.service';
import { CustomerCheckoutComponent } from '../customer-checkout/customer-checkout.component';
import { ComandaModalComponent } from '../comanda-modal/comanda-modal.component';
import { CartItem, Customer, Order, ActiveSessionContext } from '../../models/types';

@Component({
  selector: 'app-cart-summary',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule, CustomerCheckoutComponent, ComandaModalComponent],
  templateUrl: './cart-summary.component.html',
  styleUrls: ['./cart-summary.component.css']
})
export class CartSummaryComponent implements OnInit, OnDestroy {
  X = X;
  Plus = Plus;
  Minus = Minus;
  ShoppingBag = ShoppingBag;
  LogIn = LogIn;

  cart: CartItem[] = [];
  showCheckout = false;
  showCustomerCheckout = false;
  showComanda = false;
  lastOrder: Order | null = null;
  isAuthenticated = false;
  openState: OpenState = { open: true, label: '' };
  activeSession: ActiveSessionContext | null = null;
  held = new Set<string>();
  private pendingSessionNav: string | null = null;
  customer: Customer = {
    name: '',
    phone: '',
    table: '',
    notes: ''
  };

  private subs: Subscription[] = [];

  constructor(
    private appService: AppService,
    private authService: AuthService,
    private toast: ToastService,
    private sessionService: SessionService,
    public currency: CurrencyService,
    private configService: RestaurantConfigService,
    private router: Router,
    private outbox: OutboxService,
  ) {}

  ngOnInit() {
    this.subs.push(
      this.appService.cart$.subscribe(cart => {
        this.cart = cart;
      })
    );
    this.subs.push(
      this.authService.authState$.subscribe(state => {
        this.isAuthenticated = state.isAuthenticated;
        if (!state.isAuthenticated) this.showCheckout = false;
      })
    );
    this.subs.push(
      this.configService.openState$.subscribe(s => (this.openState = s))
    );
    this.subs.push(
      this.sessionService.active$.subscribe(a => (this.activeSession = a))
    );
  }

  ngOnDestroy() {
    this.subs.forEach(s => s.unsubscribe());
  }

  /** El local está cerrado y el usuario NO es staff (staff puede ordenar en sitio). */
  get blockedByHours(): boolean {
    return !this.openState.open && !this.authService.isStaff();
  }

  get isCustomer(): boolean {
    return this.authService.isCustomer();
  }

  get isStaff(): boolean {
    return this.authService.isStaff();
  }

  toggleHold(itemId: string) {
    if (this.held.has(itemId)) this.held.delete(itemId);
    else this.held.add(itemId);
  }

  isHeld(itemId: string): boolean {
    return this.held.has(itemId);
  }

  get sendCount(): number {
    return this.cart.filter(i => !this.held.has(i.id)).reduce((n, i) => n + i.quantity, 0);
  }

  proceedToCheckout() {
    if (!this.isAuthenticated) {
      this.toast.warning('Inicia sesión o crea tu cuenta para pedir');
      this.authService.requestLogin();
      return;
    }
    if (this.blockedByHours) {
      this.toast.warning(this.openState.label || 'El local está cerrado en este momento');
      return;
    }
    if (this.isCustomer) {
      this.showCustomerCheckout = true;
      return;
    }
    // Pedido en mesa: prellenar con datos de la cuenta abierta
    if (this.activeSession) {
      this.customer.table = this.activeSession.tableLabel;
      if (!this.customer.name) this.customer.name = this.activeSession.customerName || this.activeSession.tableLabel;
    }
    this.showCheckout = true;
  }

  /** Cancela el modo "tomar pedido en mesa" sin cerrar la cuenta. */
  cancelSessionOrder() {
    this.sessionService.clearActive();
    this.toast.info('Saliste del pedido en mesa');
  }

  updateQuantity(itemId: string, quantity: number) {
    this.appService.updateCartItemQuantity(itemId, quantity);
  }

  removeItem(itemId: string) {
    this.appService.removeFromCart(itemId);
  }

  getTotal(): number {
    return this.appService.getCartTotal();
  }

  async submitOrder() {
    if (this.blockedByHours) {
      this.toast.warning(this.openState.label || 'El local está cerrado en este momento');
      return;
    }
    // En pedido de mesa el teléfono no es obligatorio
    if (!this.customer.name || (!this.activeSession && !this.customer.phone)) return;

    // Retener: enviar solo los ítems no retenidos; el resto queda en el carrito
    const sendItems = this.cart.filter(i => !this.held.has(i.id));
    const remaining = this.cart.filter(i => this.held.has(i.id));
    if (!sendItems.length) {
      this.toast.warning('Todos los ítems están retenidos. Libera al menos uno para enviar.');
      return;
    }
    const partial = remaining.length > 0;

    const session = this.activeSession;
    const customerSnapshot = this.customer;
    this.customer = { name: '', phone: '', table: '', notes: '' };
    this.showCheckout = false;

    const order = await this.appService.createOrder(
      customerSnapshot,
      session ? { sessionId: session.sessionId, tableId: session.tableId } : null,
      partial ? { items: sendItems, remaining } : undefined
    );
    if (!order) {
      this.toast.error('No se pudo enviar el pedido');
      return;
    }
    this.held.clear();
    if (this.outbox.isPending(order.id)) {
      this.toast.warning('Sin conexión: el pedido quedó en este equipo y llegará a cocina al volver. Avisa a cocina.', 8000);
    } else this.toast.success(
      partial
        ? `Ronda enviada · ${remaining.length} ítem(s) retenidos`
        : (session ? `Pedido enviado · ${session.tableLabel}` : 'Pedido enviado a cocina')
    );

    // Envío completo con mesa: cerrar el modo pedido y volver a la cuenta.
    // Envío parcial: se mantiene la sesión activa para enviar los retenidos luego.
    if (session && !partial) {
      this.sessionService.clearActive();
      this.pendingSessionNav = session.sessionId;
    }

    // Para staff (mesero/admin) abrir la comanda de inmediato
    if (this.authService.isStaff()) {
      this.lastOrder = order;
      this.showComanda = true;
    } else {
      this.navigateAfterOrder();
    }
  }

  closeComanda() {
    this.showComanda = false;
    this.lastOrder = null;
    this.navigateAfterOrder();
  }

  private navigateAfterOrder() {
    if (this.pendingSessionNav) {
      const id = this.pendingSessionNav;
      this.pendingSessionNav = null;
      this.appService.setCartOpen(false);
      this.router.navigate(['/mesas/cuenta', id]);
    }
  }
}
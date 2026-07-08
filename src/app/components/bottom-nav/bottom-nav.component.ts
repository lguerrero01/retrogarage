import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs/operators';
import { Subscription } from 'rxjs';
import {
  LucideAngularModule, UtensilsCrossed, ShoppingCart, ChefHat, Settings, ClipboardList,
  Boxes, User, LayoutGrid, Wallet, Bike, Receipt, CreditCard, Landmark, ScrollText, MoreHorizontal, X
} from 'lucide-angular';
import { AppService } from '../../services/app.service';
import { AuthService } from '../../services/auth.service';

interface NavItem {
  id: string;
  label: string;
  icon: any;
  color: string;          // color de acento cuando está activa
  route?: string;
  isCart?: boolean;
}

@Component({
  selector: 'app-bottom-nav',
  standalone: true,
  imports: [CommonModule, LucideAngularModule],
  template: `
    <!-- Hoja "Más" -->
    <div *ngIf="moreOpen" class="lg:hidden fixed inset-0 z-40 bg-black/40 animate-fadeIn" (click)="moreOpen = false"></div>
    <div *ngIf="moreOpen"
         class="lg:hidden fixed inset-x-0 bottom-0 z-40 bg-white rounded-t-2xl shadow-[0_-8px_32px_rgba(0,0,0,0.18)]
                pb-[calc(4rem+env(safe-area-inset-bottom))] animate-slideInUp">
      <div class="flex items-center justify-between px-5 pt-4 pb-2">
        <p class="text-sm font-bold text-gray-800">Más opciones</p>
        <button (click)="moreOpen = false" class="p-1.5 -mr-1.5 text-gray-400 hover:text-gray-700 rounded-lg">
          <lucide-icon [img]="X" class="h-5 w-5"></lucide-icon>
        </button>
      </div>
      <div class="grid grid-cols-3 gap-1 px-3 pb-3">
        <button *ngFor="let it of overflow" (click)="go(it)"
          class="flex flex-col items-center justify-center gap-1.5 py-4 rounded-xl press-effect transition-colors active:bg-gray-100"
          [class]="isActive(it) ? 'bg-gray-50' : ''">
          <span class="h-10 w-10 rounded-full flex items-center justify-center"
                [style.background]="isActive(it) ? it.color : '#f3f4f6'"
                [style.color]="isActive(it) ? '#ffffff' : '#4b5563'">
            <lucide-icon [img]="it.icon" class="h-5 w-5"></lucide-icon>
          </span>
          <span class="text-[11px] font-semibold text-gray-600 text-center leading-tight">{{ it.label }}</span>
        </button>
      </div>
    </div>

    <nav class="lg:hidden fixed bottom-0 inset-x-0 z-40 bottom-nav
                bg-white/95 backdrop-blur-xl border-t border-gray-100 shadow-[0_-4px_24px_rgba(0,0,0,0.08)]">
      <div class="flex items-stretch h-16 px-1">

        <button *ngFor="let it of primary" (click)="go(it)"
                class="flex flex-col items-center justify-center gap-1 flex-1 min-w-0 py-2 rounded-xl press-effect transition-colors relative"
                [style.color]="isActive(it) ? it.color : '#9ca3af'">
          <div class="relative">
            <lucide-icon [img]="it.icon" class="h-5 w-5"></lucide-icon>
            <span *ngIf="it.isCart && cartCount > 0"
                  class="absolute -top-2 -right-2.5 bg-[#ed450d] text-white text-[9px] font-bold rounded-full h-4 w-4 flex items-center justify-center animate-badgePop">
              {{ cartCount > 9 ? '9+' : cartCount }}
            </span>
          </div>
          <span class="text-[10px] font-semibold tracking-wide truncate max-w-full">{{ it.label }}</span>
        </button>

        <!-- Más -->
        <button *ngIf="overflow.length" (click)="moreOpen = !moreOpen"
                class="flex flex-col items-center justify-center gap-1 flex-1 min-w-0 py-2 rounded-xl press-effect transition-colors"
                [style.color]="(moreOpen || overflowActive) ? '#2a23b8' : '#9ca3af'">
          <lucide-icon [img]="MoreHorizontal" class="h-5 w-5"></lucide-icon>
          <span class="text-[10px] font-semibold tracking-wide">Más</span>
        </button>

      </div>
    </nav>
  `
})
export class BottomNavComponent implements OnInit, OnDestroy {
  MoreHorizontal = MoreHorizontal;
  X = X;

  currentUrl = '/menu';
  cartCount = 0;
  cartIsOpen = false;
  moreOpen = false;

  private canKitchen = false;
  private canAdmin = false;
  private canOrders = false;
  private canInventory = false;
  private canTables = false;
  private canCaja = false;
  private isCustomer = false;

  private subs: Subscription[] = [];

  constructor(
    private router: Router,
    private appService: AppService,
    private authService: AuthService
  ) {}

  ngOnInit() {
    this.subs.push(
      this.router.events.pipe(filter(e => e instanceof NavigationEnd))
        .subscribe((e: any) => { this.currentUrl = e.urlAfterRedirects; this.moreOpen = false; })
    );
    this.currentUrl = this.router.url;

    this.subs.push(this.appService.cart$.subscribe(cart => {
      this.cartCount = cart.reduce((n, i) => n + i.quantity, 0);
    }));
    this.subs.push(this.appService.cartOpen$.subscribe(open => (this.cartIsOpen = open)));

    this.subs.push(this.authService.authState$.subscribe(state => {
      this.canKitchen = this.authService.canAccessKitchen();
      this.canAdmin = this.authService.canAccessAdmin();
      this.canInventory = this.authService.canAccessKitchen();
      this.canTables = state.isAuthenticated && this.authService.isStaff();
      this.canCaja = this.authService.canAccessCaja();
      this.isCustomer = this.authService.isCustomer();
      this.canOrders = state.isAuthenticated && this.authService.isStaff() && !this.canKitchen;
    }));
  }

  ngOnDestroy() {
    this.subs.forEach(s => s.unsubscribe());
  }

  /** Todos los destinos permitidos, en orden de prioridad. */
  private get items(): NavItem[] {
    const c: NavItem[] = [
      { id: 'menu', label: 'Menú', icon: UtensilsCrossed, color: '#2a23b8', route: '/menu' },
      { id: 'cart', label: 'Carrito', icon: ShoppingCart, color: '#ed450d', isCart: true }
    ];
    if (this.canTables) c.push({ id: 'mesas', label: 'Mesas', icon: LayoutGrid, color: '#2a23b8', route: '/mesas' });
    if (this.canOrders) c.push({ id: 'orders', label: 'Comandas', icon: ClipboardList, color: '#ed450d', route: '/orders' });
    if (this.canKitchen) c.push({ id: 'kitchen', label: 'Cocina', icon: ChefHat, color: '#8624ce', route: '/kitchen' });
    if (this.canInventory) c.push({ id: 'inventario', label: 'Inventario', icon: Boxes, color: '#2a23b8', route: '/inventario' });
    if (this.canCaja) c.push({ id: 'caja', label: 'Caja', icon: Wallet, color: '#2a23b8', route: '/caja' });
    if (this.canCaja) c.push({ id: 'despacho', label: 'Despacho', icon: Bike, color: '#ed450d', route: '/despacho' });
    if (this.canAdmin) c.push({ id: 'pagos', label: 'Pagos', icon: Receipt, color: '#2a23b8', route: '/pagos' });
    if (this.canCaja) c.push({ id: 'fiado', label: 'Fiado', icon: CreditCard, color: '#8624ce', route: '/fiado' });
    if (this.canAdmin) c.push({ id: 'cuentas', label: 'Cuentas', icon: Landmark, color: '#2a23b8', route: '/cuentas' });
    if (this.canAdmin) c.push({ id: 'auditoria', label: 'Auditoría', icon: ScrollText, color: '#8624ce', route: '/auditoria' });
    if (this.canAdmin) c.push({ id: 'admin', label: 'Admin', icon: Settings, color: '#fac20a', route: '/admin' });
    if (this.isCustomer) c.push({ id: 'misped', label: 'Pedidos', icon: ClipboardList, color: '#ed450d', route: '/mis-pedidos' });
    if (this.isCustomer) c.push({ id: 'cuenta', label: 'Cuenta', icon: User, color: '#2a23b8', route: '/cuenta' });
    return c;
  }

  /** Hasta 4 tabs inline; si hay más, la 5ª es "Más". */
  get primary(): NavItem[] {
    const all = this.items;
    return all.length <= 5 ? all : all.slice(0, 4);
  }

  get overflow(): NavItem[] {
    const all = this.items;
    return all.length <= 5 ? [] : all.slice(4);
  }

  get overflowActive(): boolean {
    return this.overflow.some(it => this.isActive(it));
  }

  isActive(it: NavItem): boolean {
    const onMenu = this.currentUrl.startsWith('/menu');
    if (it.isCart) return onMenu && this.cartIsOpen;
    if (it.id === 'menu') return onMenu && !this.cartIsOpen;
    return it.route ? this.currentUrl.startsWith(it.route) : false;
  }

  go(it: NavItem) {
    this.moreOpen = false;
    if (it.isCart) { this.openCart(); return; }
    if (!it.route) return;
    if (!it.route.startsWith('/menu')) this.appService.setCartOpen(false);
    this.router.navigate([it.route]);
  }

  private openCart() {
    if (!this.currentUrl.startsWith('/menu')) {
      this.router.navigate(['/menu']).then(() => this.appService.setCartOpen(true));
    } else {
      this.appService.setCartOpen(!this.cartIsOpen);
    }
  }
}

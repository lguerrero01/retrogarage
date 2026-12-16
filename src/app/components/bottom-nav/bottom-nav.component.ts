import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs/operators';
import { Subscription } from 'rxjs';
import { LucideAngularModule, MoreHorizontal, X } from 'lucide-angular';
import { AppService } from '../../services/app.service';
import { AuthService } from '../../services/auth.service';
import { NavItem, navItemsFor, SUBSET_MATCH } from '../nav-items';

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
          [class.bg-gray-50]="it.id === activeId">
          <span class="h-10 w-10 rounded-full flex items-center justify-center"
                [ngClass]="it.id === activeId ? 'text-white' : 'bg-gray-100 text-gray-600'"
                [style.background]="it.id === activeId ? it.color : null">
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
                class="flex flex-col items-center justify-center gap-1 flex-1 min-w-0 py-2 rounded-xl press-effect transition-colors relative text-gray-400"
                [style.color]="it.id === activeId ? it.color : null">
          <div class="relative">
            <lucide-icon [img]="it.icon" class="h-5 w-5"></lucide-icon>
            <span *ngIf="it.isCart && cartCount > 0"
                  class="absolute -top-2 -right-2.5 bg-brand-orange text-white text-[9px] font-bold rounded-full h-4 w-4 flex items-center justify-center animate-badgePop">
              {{ cartCount > 9 ? '9+' : cartCount }}
            </span>
          </div>
          <span class="text-[10px] font-semibold tracking-wide truncate max-w-full">{{ it.label }}</span>
        </button>

        <!-- Más -->
        <button *ngIf="overflow.length" (click)="moreOpen = !moreOpen"
                class="flex flex-col items-center justify-center gap-1 flex-1 min-w-0 py-2 rounded-xl press-effect transition-colors"
                [ngClass]="(moreOpen || overflowActive) ? 'text-brand-indigo' : 'text-gray-400'">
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

  cartCount = 0;
  cartIsOpen = false;
  moreOpen = false;

  /** Hasta 4 tabs inline; si hay más, la 5ª es "Más". */
  primary: NavItem[] = [];
  overflow: NavItem[] = [];
  /** id del item resaltado; se recalcula al navegar, al abrir el carrito o al cambiar el rol. */
  activeId: string | null = null;
  overflowActive = false;

  private subs: Subscription[] = [];

  constructor(
    private router: Router,
    private appService: AppService,
    private authService: AuthService
  ) {}

  ngOnInit() {
    this.subs.push(
      this.router.events.pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
        .subscribe(() => { this.moreOpen = false; this.refreshActive(); })
    );

    this.subs.push(this.appService.cart$.subscribe(cart => {
      this.cartCount = cart.reduce((n, i) => n + i.quantity, 0);
    }));
    this.subs.push(this.appService.cartOpen$.subscribe(open => { this.cartIsOpen = open; this.refreshActive(); }));

    this.subs.push(this.authService.authState$.subscribe(() => {
      const all = navItemsFor(this.authService);
      this.primary = all.length <= 5 ? all : all.slice(0, 4);
      this.overflow = all.length <= 5 ? [] : all.slice(4);
      this.refreshActive();
    }));
  }

  ngOnDestroy() {
    this.subs.forEach(s => s.unsubscribe());
  }

  private get onMenu(): boolean {
    return this.router.isActive('/menu', SUBSET_MATCH);
  }

  private refreshActive() {
    if (this.onMenu) {
      this.activeId = this.cartIsOpen ? 'cart' : 'menu';
    } else {
      const active = [...this.primary, ...this.overflow]
        .find(it => it.route && this.router.isActive(it.route, SUBSET_MATCH));
      this.activeId = active?.id ?? null;
    }
    this.overflowActive = this.overflow.some(it => it.id === this.activeId);
  }

  go(it: NavItem) {
    this.moreOpen = false;
    if (it.isCart) { this.openCart(); return; }
    if (!it.route) return;
    if (it.id !== 'menu') this.appService.setCartOpen(false);
    this.router.navigate([it.route]);
  }

  private openCart() {
    if (!this.onMenu) {
      this.router.navigate(['/menu']).then(() => this.appService.setCartOpen(true));
    } else {
      this.appService.setCartOpen(!this.cartIsOpen);
    }
  }
}

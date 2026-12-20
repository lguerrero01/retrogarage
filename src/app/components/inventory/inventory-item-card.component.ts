import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { LucideAngularModule, Plus, Minus, Edit, Trash2, History, ShoppingCart, ChefHat, MoreHorizontal } from 'lucide-angular';
import { InventoryItem, StockStatus, STOCK_STATUS_LABEL, isPrep, realUnitCost, stockPercent, stockStatus } from '../../models/types';

const STATUS_STYLE: Record<StockStatus, { badge: string; fill: string }> = {
  out: { badge: 'bg-red-500 text-white', fill: 'bg-red-500' },
  low: { badge: 'bg-brand-gold text-brand-indigo', fill: 'bg-brand-gold' },
  ok: { badge: 'bg-green-500 text-white', fill: 'bg-green-500' }
};

/** Un insumo, como tarjeta (por defecto) o como fila de lista (`compact`). */
@Component({
  selector: 'app-inventory-item-card',
  standalone: true,
  imports: [CommonModule, LucideAngularModule],
  template: `
    <!-- Barra de stock: el mínimo es la marca del medio -->
    <ng-template #bar>
      <div class="relative h-2 rounded-full bg-gray-100" [title]="'Mínimo: ' + item.minQuantity + ' ' + item.unit">
        <div class="h-full rounded-full transition-all" [class]="fillClass" [style.width.%]="percent"></div>
        <div *ngIf="item.minQuantity > 0" class="absolute inset-y-0 left-1/2 w-0.5 bg-gray-400/60"></div>
      </div>
    </ng-template>

    <!-- Menú ⋯ (compra/producción en la fila, historial, editar, eliminar) -->
    <ng-template #menu>
      <div class="relative">
        <button (click)="menuOpen = !menuOpen" title="Más acciones" aria-label="Más acciones"
          class="p-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl press-effect transition-colors">
          <lucide-icon [img]="MoreHorizontal" class="h-4 w-4"></lucide-icon>
        </button>
        <ng-container *ngIf="menuOpen">
          <div class="fixed inset-0 z-30" (click)="menuOpen = false"></div>
          <div class="absolute right-0 top-full mt-1 z-40 w-48 bg-white rounded-xl shadow-xl border border-gray-100 py-1 animate-scaleIn">
            <ng-container *ngIf="compact">
              <button *ngIf="prep" (click)="act(produce)" class="menu-item">
                <lucide-icon [img]="ChefHat" class="h-4 w-4 text-brand-purple"></lucide-icon> Producir lote
              </button>
              <button *ngIf="isAdmin && !prep" (click)="act(purchase)" class="menu-item">
                <lucide-icon [img]="ShoppingCart" class="h-4 w-4 text-green-600"></lucide-icon> Registrar compra
              </button>
            </ng-container>
            <button (click)="act(history)" class="menu-item">
              <lucide-icon [img]="History" class="h-4 w-4"></lucide-icon> Historial
            </button>
            <button *ngIf="isAdmin" (click)="act(edit)" class="menu-item">
              <lucide-icon [img]="Edit" class="h-4 w-4"></lucide-icon> Editar
            </button>
            <button *ngIf="isAdmin" (click)="act(remove)" class="menu-item text-red-600">
              <lucide-icon [img]="Trash2" class="h-4 w-4"></lucide-icon> Eliminar
            </button>
          </div>
        </ng-container>
      </div>
    </ng-template>

    <!-- Fila de lista -->
    <div *ngIf="compact" class="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
      <div class="min-w-0 flex-1 basis-40">
        <p class="font-bold text-gray-900 truncate">{{ item.name }}</p>
        <p class="text-xs text-gray-400 truncate">
          {{ item.category || 'Sin categoría' }}<span *ngIf="prep" class="text-brand-purple font-bold"> · Preparación</span>
        </p>
      </div>
      <div class="w-32 sm:w-40">
        <div class="flex items-baseline justify-between gap-2 mb-1">
          <span class="font-extrabold text-gray-900">{{ item.quantity }} <span class="text-xs font-medium text-gray-400">{{ item.unit }}</span></span>
          <span class="text-[11px] text-gray-400">mín {{ item.minQuantity }}</span>
        </div>
        <ng-container *ngTemplateOutlet="bar"></ng-container>
      </div>
      <span class="text-[11px] font-bold px-2.5 py-1 rounded-full w-20 text-center" [class]="badgeClass">{{ statusLabel }}</span>
      <div class="flex items-center gap-2 ml-auto">
        <button (click)="movement.emit('entrada')" title="Entrada" aria-label="Entrada"
          class="p-2 bg-green-500 hover:bg-green-600 text-white rounded-xl press-effect transition-colors">
          <lucide-icon [img]="Plus" class="h-4 w-4"></lucide-icon>
        </button>
        <button (click)="movement.emit('salida')" title="Merma / pérdida" aria-label="Merma"
          class="p-2 bg-brand-orange hover:bg-brand-orange/90 text-white rounded-xl press-effect transition-colors">
          <lucide-icon [img]="Minus" class="h-4 w-4"></lucide-icon>
        </button>
        <ng-container *ngTemplateOutlet="menu"></ng-container>
      </div>
    </div>

    <!-- Tarjeta -->
    <div *ngIf="!compact" class="bg-white rounded-2xl shadow-lg card-lift h-full">
      <div class="h-1.5 rounded-t-2xl" [class]="fillClass"></div>

      <div class="p-5">
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <h3 class="font-extrabold text-gray-900 truncate">{{ item.name }}</h3>
            <p class="text-xs text-gray-400 font-medium mt-0.5">
              {{ item.category || 'Sin categoría' }}
              <span *ngIf="prep" class="ml-1 text-brand-purple font-bold">· Preparación</span>
            </p>
          </div>
          <div class="flex items-center gap-2 flex-shrink-0">
            <span class="text-[11px] font-bold px-2.5 py-1 rounded-full" [class]="badgeClass">{{ statusLabel }}</span>
            <ng-container *ngTemplateOutlet="menu"></ng-container>
          </div>
        </div>

        <div class="mt-4 flex items-end gap-1.5">
          <span class="text-3xl font-extrabold text-gray-900 leading-none">{{ item.quantity }}</span>
          <span class="text-sm text-gray-400 font-medium mb-0.5">{{ item.unit }}</span>
        </div>
        <div class="mt-2"><ng-container *ngTemplateOutlet="bar"></ng-container></div>
        <p class="text-xs text-gray-400 mt-1">Mínimo: {{ item.minQuantity }} {{ item.unit }}</p>
        <p *ngIf="item.cost > 0" class="text-xs text-gray-500 mt-1">
          Costo: <span class="font-semibold">\${{ item.cost.toFixed(2) }}</span>/{{ item.unit }}
          <span *ngIf="item.yieldFactor < 100" class="text-brand-orange">
            · real \${{ realCost.toFixed(2) }} ({{ item.yieldFactor }}% rend.)
          </span>
        </p>

        <p *ngIf="item.notes" class="text-xs text-gray-500 mt-2 line-clamp-2">{{ item.notes }}</p>

        <div class="mt-4 grid grid-cols-2 gap-2">
          <button (click)="movement.emit('entrada')"
            class="flex items-center justify-center gap-1.5 bg-green-500 hover:bg-green-600 text-white text-sm font-semibold py-2.5 rounded-xl press-effect transition-colors">
            <lucide-icon [img]="Plus" class="h-4 w-4"></lucide-icon> Entrada
          </button>
          <button (click)="movement.emit('salida')"
            class="flex items-center justify-center gap-1.5 bg-brand-orange hover:bg-brand-orange/90 text-white text-sm font-semibold py-2.5 rounded-xl press-effect transition-colors">
            <lucide-icon [img]="Minus" class="h-4 w-4"></lucide-icon> Merma
          </button>
        </div>

        <button *ngIf="prep" (click)="produce.emit()"
          class="mt-2 w-full flex items-center justify-center gap-1.5 bg-brand-purple hover:bg-brand-purple/90 text-white text-sm font-semibold py-2 rounded-xl press-effect transition-colors">
          <lucide-icon [img]="ChefHat" class="h-4 w-4"></lucide-icon> Producir lote
        </button>

        <button *ngIf="isAdmin && !prep" (click)="purchase.emit()"
          class="mt-2 w-full flex items-center justify-center gap-1.5 border-2 border-green-600 text-green-700 hover:bg-green-50 text-sm font-semibold py-2 rounded-xl press-effect transition-colors">
          <lucide-icon [img]="ShoppingCart" class="h-4 w-4"></lucide-icon> Registrar compra
        </button>
      </div>
    </div>
  `,
  styles: [`
    .menu-item { display: flex; width: 100%; align-items: center; gap: .5rem; padding: .5rem .875rem;
                 font-size: .875rem; font-weight: 600; text-align: left; }
    .menu-item:hover { background: rgb(243 244 246); }
  `]
})
export class InventoryItemCardComponent {
  @Input() item!: InventoryItem;
  @Input() isAdmin = false;
  @Input() compact = false;

  @Output() movement = new EventEmitter<'entrada' | 'salida'>();
  @Output() purchase = new EventEmitter<void>();
  @Output() produce = new EventEmitter<void>();
  @Output() edit = new EventEmitter<void>();
  @Output() remove = new EventEmitter<void>();
  @Output() history = new EventEmitter<void>();

  Plus = Plus;
  Minus = Minus;
  Edit = Edit;
  Trash2 = Trash2;
  History = History;
  ShoppingCart = ShoppingCart;
  ChefHat = ChefHat;
  MoreHorizontal = MoreHorizontal;

  menuOpen = false;

  get realCost(): number { return realUnitCost(this.item); }
  get prep(): boolean { return isPrep(this.item); }
  get status(): StockStatus { return stockStatus(this.item); }
  get statusLabel(): string { return STOCK_STATUS_LABEL[this.status]; }
  get badgeClass(): string { return STATUS_STYLE[this.status].badge; }
  get fillClass(): string { return STATUS_STYLE[this.status].fill; }
  get percent(): number { return stockPercent(this.item); }

  act(out: EventEmitter<void>): void {
    this.menuOpen = false;
    out.emit();
  }
}

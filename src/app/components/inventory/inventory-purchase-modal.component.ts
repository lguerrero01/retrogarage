import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule, X, ShoppingCart } from 'lucide-angular';
import { InventoryItem, itemLabel } from '../../models/types';
import { CurrencyService } from '../../services/currency.service';

@Component({
  selector: 'app-inventory-purchase-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  template: `
    <div class="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 animate-fadeIn"
         (click)="close.emit()">
      <div class="bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[88vh] overflow-y-auto animate-scaleIn"
           (click)="$event.stopPropagation()">
        <div class="flex items-center justify-between px-5 py-4 bg-green-600 text-white rounded-t-2xl">
          <div class="min-w-0">
            <h2 class="font-extrabold text-lg truncate">Registrar compra</h2>
            <p class="text-xs text-white/70 truncate">{{ itemLabel(item) }} · {{ item.quantity }} {{ item.unit }}</p>
          </div>
          <button (click)="close.emit()" class="p-1 hover:bg-white/15 rounded-lg press-effect">
            <lucide-icon [img]="X" class="h-5 w-5"></lucide-icon>
          </button>
        </div>

        <div class="p-5 space-y-4">
          <div>
            <label class="block text-sm font-semibold text-gray-700 mb-1">Proveedor</label>
            <input [(ngModel)]="supplier"
              class="w-full border border-gray-300 rounded-lg px-4 py-3 focus:ring-2 focus:ring-green-500 focus:border-transparent"
              placeholder="Nombre del proveedor">
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-sm font-semibold text-gray-700 mb-1">Cantidad ({{ item.unit }})</label>
              <input [(ngModel)]="quantity" type="number" min="0" step="0.01"
                class="w-full border border-gray-300 rounded-lg px-4 py-3 focus:ring-2 focus:ring-green-500 focus:border-transparent">
            </div>
            <div>
              <label class="block text-sm font-semibold text-gray-700 mb-1">Moneda</label>
              <div class="flex gap-1">
                <button type="button" (click)="currency = 'usd'"
                  class="flex-1 py-3 rounded-lg text-sm font-bold press-effect"
                  [class]="currency === 'usd' ? 'bg-brand-indigo text-white' : 'bg-gray-100 text-gray-600'">USD</button>
                <button type="button" (click)="currency = 'bs'" [disabled]="!currencyService.hasRate()"
                  class="flex-1 py-3 rounded-lg text-sm font-bold press-effect disabled:opacity-40"
                  [class]="currency === 'bs' ? 'bg-brand-indigo text-white' : 'bg-gray-100 text-gray-600'">Bs</button>
              </div>
            </div>
          </div>

          <div>
            <label class="block text-sm font-semibold text-gray-700 mb-1">
              Precio total de la compra ({{ currency === 'bs' ? 'Bs' : '$' }})
            </label>
            <input [(ngModel)]="totalAmount" type="number" min="0" step="0.01"
              class="w-full border border-gray-300 rounded-lg px-4 py-3 focus:ring-2 focus:ring-green-500 focus:border-transparent"
              placeholder="Monto pagado por toda la compra">
          </div>

          <div class="bg-gray-50 rounded-xl p-3 text-sm space-y-1">
            <div class="flex justify-between text-gray-600">
              <span>Total en USD</span><span class="font-bold">\${{ totalUsd.toFixed(2) }}</span>
            </div>
            <div class="flex justify-between text-gray-600">
              <span>Costo unitario</span><span class="font-bold">\${{ unitCostUsd.toFixed(4) }}/{{ item.unit }}</span>
            </div>
            <div class="flex justify-between text-brand-indigo pt-1 border-t border-gray-200">
              <span>Nuevo costo promedio</span><span class="font-bold">\${{ newAvgCost.toFixed(4) }}</span>
            </div>
          </div>

          <div class="flex gap-3 pt-1">
            <button (click)="close.emit()"
              class="flex-1 py-3 rounded-xl font-semibold bg-gray-100 hover:bg-gray-200 text-gray-700 press-effect transition-colors">
              Cancelar
            </button>
            <button (click)="submit()" [disabled]="!valid || saving"
              class="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl font-semibold bg-green-600 hover:bg-green-700 text-white press-effect transition-colors disabled:opacity-50">
              <lucide-icon [img]="ShoppingCart" class="h-4 w-4"></lucide-icon>
              {{ saving ? 'Guardando...' : 'Registrar compra' }}
            </button>
          </div>
        </div>
      </div>
    </div>
  `
})
export class InventoryPurchaseModalComponent {
  @Input() item!: InventoryItem;
  @Output() submitPurchase = new EventEmitter<{ supplier: string; quantity: number; unitCostUsd: number; currency: 'usd' | 'bs'; origAmount: number }>();
  @Output() close = new EventEmitter<void>();

  X = X;
  itemLabel = itemLabel;
  ShoppingCart = ShoppingCart;

  supplier = '';
  quantity: number | null = null;
  totalAmount: number | null = null;
  currency: 'usd' | 'bs' = 'usd';
  @Input() saving = false;

  constructor(public currencyService: CurrencyService) {}

  get totalUsd(): number {
    const t = Number(this.totalAmount) || 0;
    return this.currency === 'bs' && this.currencyService.rate > 0 ? t / this.currencyService.rate : t;
  }

  get unitCostUsd(): number {
    const q = Number(this.quantity) || 0;
    return q > 0 ? this.totalUsd / q : 0;
  }

  get newAvgCost(): number {
    const q = Number(this.quantity) || 0;
    const oldQ = this.item.quantity || 0;
    const oldC = this.item.cost || 0;
    const denom = oldQ + q;
    return denom > 0 ? (oldQ * oldC + q * this.unitCostUsd) / denom : 0;
  }

  get valid(): boolean {
    return (Number(this.quantity) || 0) > 0 && (Number(this.totalAmount) || 0) > 0;
  }

  submit(): void {
    if (!this.valid || this.saving) return;
    this.submitPurchase.emit({
      supplier: this.supplier.trim(),
      quantity: Number(this.quantity),
      unitCostUsd: this.unitCostUsd,
      currency: this.currency,
      origAmount: Number(this.totalAmount)
    });
  }
}

import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule, X } from 'lucide-angular';
import { GroupEntry, InventoryGroup, InventoryItem, isPrep } from '../../models/types';
import { FlavorLine, InventoryFlavorLinesComponent, flavorError, namedLines, toNewItems } from './inventory-flavor-lines.component';
import { CurrencyService } from '../../services/currency.service';

/** Entrada de un grupo: cuánto llegó de cada sabor, en una sola pantalla. Lo vacío no se toca. */
@Component({
  selector: 'app-inventory-group-entry-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule, InventoryFlavorLinesComponent],
  template: `
    <div class="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-2 sm:p-4 animate-fadeIn">
      <form (ngSubmit)="submit()" role="dialog" aria-modal="true" aria-labelledby="group-entry-title"
            class="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[92vh] flex flex-col animate-scaleIn">
        <div class="flex items-center justify-between px-5 py-4 bg-green-600 text-white rounded-t-2xl">
          <div class="min-w-0">
            <h2 id="group-entry-title" class="font-extrabold text-lg truncate">Entrada · {{ group.name }}</h2>
            <p class="text-xs text-white/80">Escribe cuánto llegó de cada uno. Lo que dejes vacío no se toca.</p>
          </div>
          <button type="button" (click)="close.emit()" [disabled]="saving" aria-label="Cerrar" class="p-1 hover:bg-white/15 rounded-lg press-effect">
            <lucide-icon [img]="X" class="h-5 w-5"></lucide-icon>
          </button>
        </div>

        <div class="flex-1 overflow-y-auto px-5 py-3">
          <div *ngFor="let item of group.items; trackBy: trackItem"
               class="flex items-center gap-3 py-2 border-b border-gray-100">
            <div class="min-w-0 flex-1">
              <p class="font-semibold text-gray-900 truncate text-sm">{{ item.name }}</p>
              <p class="text-xs text-gray-500">Hay {{ item.quantity }} {{ item.unit }}</p>
            </div>
            <input type="number" min="0" step="0.01" inputmode="decimal" placeholder="0"
              [(ngModel)]="received[item.id]" [name]="'qty-' + item.id" [attr.aria-label]="'Cuánto llegó de ' + item.name"
              class="w-24 px-2 py-2 border border-gray-300 rounded-lg text-sm text-right focus:ring-2 focus:ring-green-500 focus:border-transparent">
          </div>

          <ng-container *ngIf="isAdmin">
            <app-inventory-flavor-lines [lines]="newLines"></app-inventory-flavor-lines>
            <p *ngIf="newLines.length" class="text-xs text-gray-500 mt-2">
              Unidad, stock mínimo y costo se copian de "{{ template.name }}". Los puedes cambiar después en Editar.
            </p>
          </ng-container>
        </div>

        <div class="px-5 py-4 border-t border-gray-100 space-y-3">
          <div *ngIf="isAdmin">
            <label for="group-entry-total" class="block text-sm font-semibold text-gray-700 mb-1">
              ¿Cuánto pagaste por todo? <span class="text-gray-500 font-normal">(opcional)</span>
            </label>
            <div class="flex gap-2">
              <input [(ngModel)]="total" id="group-entry-total" name="total" type="number" min="0" step="0.01" inputmode="decimal" placeholder="0.00"
                class="flex-1 min-w-0 px-3 py-2.5 border border-gray-300 rounded-xl text-sm focus:ring-2 focus:ring-green-500 focus:border-transparent">
              <button *ngFor="let c of currencies" type="button" (click)="currency = c.id" [disabled]="c.id === 'bs' && !money.hasRate()"
                [attr.aria-pressed]="currency === c.id" class="px-4 rounded-xl text-sm font-bold press-effect disabled:opacity-40"
                [class]="currency === c.id ? 'bg-brand-indigo text-white' : 'bg-gray-100 text-gray-600'">{{ c.label }}</button>
            </div>
            <p class="text-xs text-gray-500 mt-1">
              {{ paid ? 'Sale a $' + paid.unitCostUsd.toFixed(2) + ' cada ' + template.unit + ', igual para todos. Actualiza el costo.'
                      : 'Si lo dejas vacío, solo suma stock y el costo no cambia.' }}
            </p>
          </div>
          <input [(ngModel)]="reason" name="reason" aria-label="Proveedor o motivo" placeholder="Proveedor o motivo (opcional)"
            class="w-full px-3 py-2.5 border border-gray-300 rounded-xl text-sm focus:ring-2 focus:ring-green-500 focus:border-transparent">
          <p *ngIf="error" role="alert" class="text-sm text-red-600">{{ error }}</p>
          <div class="flex gap-3">
            <button type="button" (click)="close.emit()" [disabled]="saving"
              class="flex-1 py-3 rounded-xl font-semibold bg-gray-100 hover:bg-gray-200 text-gray-700 press-effect transition-colors">Cancelar</button>
            <button type="submit" [disabled]="saving || !!error || !hasLines"
              class="flex-1 py-3 rounded-xl font-semibold bg-green-600 hover:bg-green-700 text-white press-effect transition-colors disabled:opacity-50">
              {{ saving ? 'Guardando...' : 'Registrar entrada' }}
            </button>
          </div>
        </div>
      </form>
    </div>
  `
})
export class InventoryGroupEntryModalComponent {
  @Input({ required: true }) group!: InventoryGroup;
  /** Crear insumos es solo del admin. */
  @Input() isAdmin = false;
  @Input() saving = false;
  @Output() submitEntry = new EventEmitter<GroupEntry>();
  @Output() close = new EventEmitter<void>();

  X = X;

  received: Record<string, number | null> = {};
  newLines: FlavorLine[] = [];
  reason = '';
  total: number | null = null;
  currency: 'usd' | 'bs' = 'usd';
  readonly currencies = [{ id: 'usd', label: 'USD' }, { id: 'bs', label: 'Bs' }] as const;

  constructor(public money: CurrencyService) {}

  /** De quién copia los datos un sabor nuevo; mejor uno que se compra que una preparación. */
  get template(): InventoryItem {
    return this.group.items.find(i => !isPrep(i)) ?? this.group.items[0];
  }

  get hasLines(): boolean {
    return namedLines(this.newLines).length > 0 || Object.values(this.received).some(q => Number(q) > 0);
  }

  /** Cuántas unidades llegaron, entre todos los sabores. */
  private get units(): number {
    return [...Object.values(this.received), ...namedLines(this.newLines).map(l => l.quantity)]
      .reduce<number>((sum, q) => sum + (Number(q) || 0), 0);
  }

  /** Lo pagado, repartido por igual entre las unidades. */
  get paid(): GroupEntry['paid'] {
    const origUnitAmount = Number(this.total) / this.units;
    if (!(origUnitAmount > 0) || !Number.isFinite(origUnitAmount)) return undefined;
    return {
      unitCostUsd: this.currency === 'bs' ? this.money.toUsd(origUnitAmount) : origUnitAmount,
      currency: this.currency, origUnitAmount
    };
  }

  /** Qué impide guardar; '' = nada. */
  get error(): string {
    if (Object.values(this.received).some(q => Number(q) < 0)) return 'Las cantidades no pueden ser negativas';
    if (Number(this.total) < 0) return 'Lo pagado no puede ser negativo';
    if (this.total && !this.units) return 'Escribe cuánto llegó para repartir lo pagado';
    return flavorError(this.newLines, this.group.items);
  }

  submit(): void {
    if (this.saving || this.error || !this.hasLines) return;
    const { category, subcategory, unit, minQuantity, cost, yieldFactor } = this.template;
    this.submitEntry.emit({
      entries: this.group.items
        .map(i => ({ itemId: i.id, quantity: Number(this.received[i.id]) || 0 }))
        .filter(e => e.quantity > 0),
      newItems: toNewItems(this.newLines, { category, subcategory, unit, minQuantity, cost, yieldFactor, notes: '' }),
      reason: this.reason.trim(),
      paid: this.paid
    });
  }

  trackItem(_: number, i: InventoryItem): string { return i.id; }
}

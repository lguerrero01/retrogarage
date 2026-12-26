import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule, X, Plus, Trash2 } from 'lucide-angular';
import { GroupEntry, InventoryGroup, InventoryItem, isPrep } from '../../models/types';

/** Entrada de un grupo: cuánto llegó de cada sabor, en una sola pantalla. Lo vacío no se toca. */
@Component({
  selector: 'app-inventory-group-entry-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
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
            <div *ngFor="let line of newLines; let i = index" class="flex items-center gap-2 py-2 border-b border-gray-100">
              <input [(ngModel)]="line.name" [ngModelOptions]="{ standalone: true }" placeholder="Nombre del sabor"
                [attr.aria-label]="'Nombre del sabor nuevo ' + (i + 1)"
                class="flex-1 min-w-0 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-green-500 focus:border-transparent">
              <button type="button" (click)="newLines.splice(i, 1)" aria-label="Quitar sabor nuevo"
                class="p-2 text-red-600 hover:bg-red-50 rounded-lg press-effect">
                <lucide-icon [img]="Trash2" class="h-4 w-4"></lucide-icon>
              </button>
              <input type="number" min="0" step="0.01" inputmode="decimal" placeholder="0"
                [(ngModel)]="line.quantity" [ngModelOptions]="{ standalone: true }" [attr.aria-label]="'Cuánto llegó del sabor nuevo ' + (i + 1)"
                class="w-24 px-2 py-2 border border-gray-300 rounded-lg text-sm text-right focus:ring-2 focus:ring-green-500 focus:border-transparent">
            </div>
            <button type="button" (click)="addLine()"
              class="mt-3 w-full flex items-center justify-center gap-1.5 border border-dashed border-green-600 text-green-700 text-sm font-semibold py-2 rounded-lg press-effect hover:bg-green-50">
              <lucide-icon [img]="Plus" class="h-4 w-4"></lucide-icon> Agregar sabor nuevo
            </button>
            <p *ngIf="newLines.length" class="text-xs text-gray-500 mt-2">
              Unidad, stock mínimo y costo se copian de "{{ template.name }}". Los puedes cambiar después en Editar.
            </p>
          </ng-container>
        </div>

        <div class="px-5 py-4 border-t border-gray-100 space-y-3">
          <input [(ngModel)]="reason" name="reason" aria-label="Motivo" placeholder="Motivo (opcional), ej. Pedido del lunes"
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
  Plus = Plus;
  Trash2 = Trash2;

  received: Record<string, number | null> = {};
  newLines: { name: string; quantity: number | null }[] = [];
  reason = '';

  /** De quién copia los datos un sabor nuevo; mejor uno que se compra que una preparación. */
  get template(): InventoryItem {
    return this.group.items.find(i => !isPrep(i)) ?? this.group.items[0];
  }

  get hasLines(): boolean {
    return this.newLines.length > 0 || Object.values(this.received).some(q => Number(q) > 0);
  }

  /** Qué impide guardar; '' = nada. */
  get error(): string {
    if ([...Object.values(this.received), ...this.newLines.map(l => l.quantity)].some(q => Number(q) < 0)) {
      return 'Las cantidades no pueden ser negativas';
    }
    const names = this.group.items.map(i => normalize(i.name));
    for (const line of this.newLines) {
      const name = normalize(line.name);
      if (!name) return 'Escribe el nombre del sabor nuevo o quítalo';
      if (names.includes(name)) return `"${line.name.trim()}" ya está en el grupo`;
      names.push(name);
    }
    return '';
  }

  addLine(): void {
    this.newLines.push({ name: '', quantity: null });
  }

  submit(): void {
    if (this.saving || this.error || !this.hasLines) return;
    const { category, subcategory, unit, minQuantity, cost, yieldFactor } = this.template;
    this.submitEntry.emit({
      entries: this.group.items
        .map(i => ({ itemId: i.id, quantity: Number(this.received[i.id]) || 0 }))
        .filter(e => e.quantity > 0),
      newItems: this.newLines.map(l => ({
        name: l.name.trim(), quantity: Number(l.quantity) || 0, notes: '',
        category, subcategory, unit, minQuantity, cost, yieldFactor
      })),
      reason: this.reason.trim()
    });
  }

  trackItem(_: number, i: InventoryItem): string { return i.id; }
}

const normalize = (name: string) => name.trim().toLowerCase();

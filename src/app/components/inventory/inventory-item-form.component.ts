import { Component, Input, Output, EventEmitter, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule, X, Save } from 'lucide-angular';
import { InventoryItem } from '../../models/types';

@Component({
  selector: 'app-inventory-item-form',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  template: `
    <div class="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 animate-fadeIn"
         (click)="close.emit()">
      <div class="bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[88vh] overflow-y-auto animate-scaleIn"
           (click)="$event.stopPropagation()">
        <div class="flex items-center justify-between px-5 py-4 bg-gradient-to-br from-brand-indigo to-brand-purple text-white rounded-t-2xl">
          <h2 class="font-extrabold text-lg">{{ item ? 'Editar ítem' : 'Nuevo ítem' }}</h2>
          <button (click)="close.emit()" class="p-1 hover:bg-white/15 rounded-lg press-effect">
            <lucide-icon [img]="X" class="h-5 w-5"></lucide-icon>
          </button>
        </div>

        <form (ngSubmit)="submit()" class="p-5 space-y-4">
          <div>
            <label class="block text-sm font-semibold text-gray-700 mb-1">Nombre *</label>
            <input [(ngModel)]="model.name" name="name" required
              class="w-full border border-gray-300 rounded-lg px-4 py-3 focus:ring-2 focus:ring-brand-orange focus:border-transparent transition-colors"
              placeholder="Ej. Harina de trigo">
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-sm font-semibold text-gray-700 mb-1">Categoría</label>
              <input [(ngModel)]="model.category" name="category"
                class="w-full border border-gray-300 rounded-lg px-4 py-3 focus:ring-2 focus:ring-brand-orange focus:border-transparent transition-colors"
                placeholder="Ej. Secos">
            </div>
            <div>
              <label class="block text-sm font-semibold text-gray-700 mb-1">Unidad</label>
              <input [(ngModel)]="model.unit" name="unit"
                class="w-full border border-gray-300 rounded-lg px-4 py-3 focus:ring-2 focus:ring-brand-orange focus:border-transparent transition-colors"
                placeholder="kg, L, unidad">
            </div>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div *ngIf="!item">
              <label class="block text-sm font-semibold text-gray-700 mb-1">Cantidad inicial</label>
              <input [(ngModel)]="model.quantity" name="quantity" type="number" min="0" step="0.01"
                class="w-full border border-gray-300 rounded-lg px-4 py-3 focus:ring-2 focus:ring-brand-orange focus:border-transparent transition-colors">
            </div>
            <div [class.col-span-2]="!!item">
              <label class="block text-sm font-semibold text-gray-700 mb-1">Stock mínimo</label>
              <input [(ngModel)]="model.minQuantity" name="minQuantity" type="number" min="0" step="0.01"
                class="w-full border border-gray-300 rounded-lg px-4 py-3 focus:ring-2 focus:ring-brand-orange focus:border-transparent transition-colors">
            </div>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-sm font-semibold text-gray-700 mb-1">Costo / {{ model.unit || 'unidad' }}</label>
              <div class="relative">
                <span class="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">$</span>
                <input [(ngModel)]="model.cost" name="cost" type="number" min="0" step="0.0001"
                  class="w-full border border-gray-300 rounded-lg pl-7 pr-3 py-3 focus:ring-2 focus:ring-brand-orange focus:border-transparent transition-colors">
              </div>
            </div>
            <div>
              <label class="block text-sm font-semibold text-gray-700 mb-1">Rendimiento %</label>
              <input [(ngModel)]="model.yieldFactor" name="yieldFactor" type="number" min="1" max="100" step="0.5"
                class="w-full border border-gray-300 rounded-lg px-4 py-3 focus:ring-2 focus:ring-brand-orange focus:border-transparent transition-colors">
            </div>
          </div>
          <p *ngIf="realCost > 0" class="text-xs text-gray-500 -mt-2">
            Costo real (con merma): <span class="font-bold text-gray-700">\${{ realCost.toFixed(4) }}</span> / {{ model.unit || 'unidad' }}
          </p>

          <div>
            <label class="block text-sm font-semibold text-gray-700 mb-1">Notas</label>
            <textarea [(ngModel)]="model.notes" name="notes" rows="2"
              class="w-full border border-gray-300 rounded-lg px-4 py-3 focus:ring-2 focus:ring-brand-orange focus:border-transparent transition-colors resize-none"
              placeholder="Proveedor, presentación, etc."></textarea>
          </div>

          <div class="flex gap-3 pt-1">
            <button type="button" (click)="close.emit()"
              class="flex-1 py-3 rounded-xl font-semibold bg-gray-100 hover:bg-gray-200 text-gray-700 press-effect transition-colors">
              Cancelar
            </button>
            <button type="submit" [disabled]="!model.name.trim() || saving"
              class="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl font-semibold bg-brand-indigo hover:bg-brand-indigo/90 text-white press-effect transition-colors disabled:opacity-50">
              <lucide-icon [img]="Save" class="h-4 w-4"></lucide-icon>
              {{ saving ? 'Guardando...' : 'Guardar' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  `
})
export class InventoryItemFormComponent implements OnInit {
  @Input() item: InventoryItem | null = null;
  @Output() save = new EventEmitter<Partial<InventoryItem>>();
  @Output() close = new EventEmitter<void>();

  X = X;
  Save = Save;
  saving = false;

  model: Omit<InventoryItem, 'id'> = {
    name: '', category: '', unit: 'unidad',
    quantity: 0, minQuantity: 0, notes: '', cost: 0, yieldFactor: 100
  };

  get realCost(): number {
    const y = Number(this.model.yieldFactor) || 100;
    return y > 0 ? (Number(this.model.cost) || 0) / (y / 100) : 0;
  }

  ngOnInit(): void {
    if (this.item) {
      this.model = {
        name: this.item.name,
        category: this.item.category,
        unit: this.item.unit,
        quantity: this.item.quantity,
        minQuantity: this.item.minQuantity,
        notes: this.item.notes,
        cost: this.item.cost ?? 0,
        yieldFactor: this.item.yieldFactor ?? 100
      };
    }
  }

  submit(): void {
    if (!this.model.name.trim() || this.saving) return;
    this.saving = true;
    const payload: Partial<InventoryItem> = {
      name: this.model.name.trim(),
      category: (this.model.category || '').trim(),
      unit: (this.model.unit || 'unidad').trim(),
      minQuantity: Number(this.model.minQuantity) || 0,
      notes: (this.model.notes || '').trim(),
      cost: Number(this.model.cost) || 0,
      yieldFactor: Number(this.model.yieldFactor) || 100
    };
    if (!this.item) payload.quantity = Number(this.model.quantity) || 0;
    this.save.emit(payload);
  }
}

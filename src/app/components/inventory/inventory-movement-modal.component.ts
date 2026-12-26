import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule, X, Plus, Minus, Edit } from 'lucide-angular';
import { InventoryItem, InventoryMovementType, itemLabel } from '../../models/types';

@Component({
  selector: 'app-inventory-movement-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  template: `
    <div class="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 animate-fadeIn"
         (click)="close.emit()">
      <div class="bg-white rounded-2xl shadow-2xl w-full max-w-md animate-scaleIn"
           (click)="$event.stopPropagation()">
        <div class="flex items-center justify-between px-5 py-4 bg-gradient-to-br from-brand-indigo to-brand-purple text-white rounded-t-2xl">
          <div class="min-w-0">
            <h2 class="font-extrabold text-lg truncate">Registrar movimiento</h2>
            <p class="text-xs text-white/70 truncate">{{ itemLabel(item) }} · {{ item.quantity }} {{ item.unit }}</p>
          </div>
          <button (click)="close.emit()" class="p-1 hover:bg-white/15 rounded-lg press-effect">
            <lucide-icon [img]="X" class="h-5 w-5"></lucide-icon>
          </button>
        </div>

        <div class="p-5 space-y-4">
          <div class="grid grid-cols-3 gap-2">
            <button (click)="type = 'entrada'" [class]="tabClass('entrada', 'green')"
              class="flex flex-col items-center gap-1 py-3 rounded-xl font-semibold text-sm press-effect transition-all">
              <lucide-icon [img]="Plus" class="h-5 w-5"></lucide-icon> Entrada
            </button>
            <button (click)="type = 'salida'" [class]="tabClass('salida', 'orange')"
              class="flex flex-col items-center gap-1 py-3 rounded-xl font-semibold text-sm press-effect transition-all">
              <lucide-icon [img]="Minus" class="h-5 w-5"></lucide-icon> Merma
            </button>
            <button (click)="type = 'ajuste'" [class]="tabClass('ajuste', 'purple')"
              class="flex flex-col items-center gap-1 py-3 rounded-xl font-semibold text-sm press-effect transition-all">
              <lucide-icon [img]="Edit" class="h-5 w-5"></lucide-icon> Ajuste
            </button>
          </div>

          <div>
            <label class="block text-sm font-semibold text-gray-700 mb-1">
              {{ type === 'ajuste' ? 'Cantidad final' : 'Cantidad' }} ({{ item.unit }})
            </label>
            <input [(ngModel)]="quantity" type="number" min="0" step="0.01"
              class="w-full border border-gray-300 rounded-lg px-4 py-3 focus:ring-2 focus:ring-brand-orange focus:border-transparent transition-colors">
            <!-- Sumas rápidas para la tablet -->
            <div class="flex gap-2 mt-2">
              <button *ngFor="let n of quickSteps" type="button" (click)="addQty(n)"
                class="flex-1 py-2 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm font-bold press-effect">+{{ n }}</button>
              <button type="button" (click)="quantity = null" title="Borrar cantidad"
                class="px-3 py-2 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-500 text-sm font-bold press-effect">0</button>
            </div>
            <p *ngIf="type !== 'ajuste'" class="text-xs text-gray-400 mt-1">
              Quedará en: <strong>{{ projected }} {{ item.unit }}</strong>
            </p>
          </div>

          <!-- Motivos rápidos de merma (salida) -->
          <div *ngIf="type === 'salida'" class="flex flex-wrap gap-2">
            <button *ngFor="let m of mermaReasons" type="button" (click)="reason = m"
              class="text-xs font-bold px-3 py-1.5 rounded-full press-effect"
              [class]="reason === m ? 'bg-brand-orange text-white' : 'bg-gray-100 text-gray-600'">{{ m }}</button>
          </div>

          <div>
            <label class="block text-sm font-semibold text-gray-700 mb-1">Motivo</label>
            <input [(ngModel)]="reason"
              class="w-full border border-gray-300 rounded-lg px-4 py-3 focus:ring-2 focus:ring-brand-orange focus:border-transparent transition-colors"
              placeholder="Compra, merma, conteo físico...">
          </div>

          <div *ngIf="type === 'salida'">
            <label class="block text-sm font-semibold text-gray-700 mb-1">
              Responsable <span class="text-gray-400 font-normal">(para mermas)</span>
            </label>
            <input [(ngModel)]="responsible"
              class="w-full border border-gray-300 rounded-lg px-4 py-3 focus:ring-2 focus:ring-brand-orange focus:border-transparent transition-colors"
              placeholder="Nombre de quien reporta / responsable">
          </div>

          <div class="flex gap-3 pt-1">
            <button (click)="close.emit()"
              class="flex-1 py-3 rounded-xl font-semibold bg-gray-100 hover:bg-gray-200 text-gray-700 press-effect transition-colors">
              Cancelar
            </button>
            <button (click)="submit()" [disabled]="!valid || saving"
              class="flex-1 py-3 rounded-xl font-semibold bg-brand-indigo hover:bg-brand-indigo/90 text-white press-effect transition-colors disabled:opacity-50">
              {{ saving ? 'Guardando...' : 'Registrar' }}
            </button>
          </div>
        </div>
      </div>
    </div>
  `
})
export class InventoryMovementModalComponent {
  @Input() item!: InventoryItem;
  @Input() set initialType(t: InventoryMovementType | null) {
    if (t) this.type = t;
  }
  @Output() submitMovement = new EventEmitter<{ type: InventoryMovementType; quantity: number; reason: string; responsible: string }>();
  @Output() close = new EventEmitter<void>();

  X = X;
  itemLabel = itemLabel;
  Plus = Plus;
  Minus = Minus;
  Edit = Edit;

  type: InventoryMovementType = 'entrada';
  quantity: number | null = null;
  reason = '';
  responsible = '';
  @Input() saving = false;

  readonly mermaReasons = ['Se quemó', 'Se venció', 'Dañado', 'Conteo físico'];
  readonly quickSteps = [1, 5, 10];

  addQty(n: number): void {
    this.quantity = (Number(this.quantity) || 0) + n;
  }

  get valid(): boolean {
    return this.quantity !== null && Number(this.quantity) >= 0 &&
      !(this.type !== 'ajuste' && Number(this.quantity) <= 0);
  }

  get projected(): number {
    const q = Number(this.quantity) || 0;
    if (this.type === 'entrada') return this.item.quantity + q;
    if (this.type === 'salida') return this.item.quantity - q;
    return q;
  }

  tabClass(t: InventoryMovementType, color: 'green' | 'orange' | 'purple'): string {
    if (this.type !== t) return 'bg-gray-100 text-gray-500';
    return color === 'green' ? 'bg-green-500 text-white'
      : color === 'orange' ? 'bg-brand-orange text-white'
      : 'bg-brand-purple text-white';
  }

  submit(): void {
    if (!this.valid || this.saving) return;
    this.submitMovement.emit({
      type: this.type,
      quantity: Number(this.quantity),
      reason: this.reason.trim(),
      responsible: this.type === 'salida' ? this.responsible.trim() : ''
    });
  }
}

import { Component, Input, Output, EventEmitter, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule, X, ChefHat, AlertTriangle } from 'lucide-angular';
import { InventoryItem, grossQty, prepUnitCost, itemLabel } from '../../models/types';

interface Consumption { name: string; unit: string; gross: number; stock: number; }

@Component({
  selector: 'app-inventory-produce-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  template: `
    <div class="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 animate-fadeIn"
         (click)="close.emit()">
      <div class="bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[88vh] overflow-y-auto animate-scaleIn"
           (click)="$event.stopPropagation()">
        <div class="flex items-center justify-between px-5 py-4 bg-brand-purple text-white rounded-t-2xl">
          <div class="min-w-0">
            <h2 class="font-extrabold text-lg truncate">Producir lote</h2>
            <p class="text-xs text-white/70 truncate">{{ itemLabel(item) }} · {{ item.quantity }} {{ item.unit }} en stock</p>
          </div>
          <button (click)="close.emit()" class="p-1 hover:bg-white/15 rounded-lg press-effect">
            <lucide-icon [img]="X" class="h-5 w-5"></lucide-icon>
          </button>
        </div>

        <div class="p-5 space-y-4">
          <div>
            <label class="block text-sm font-semibold text-gray-700 mb-1">Cantidad producida ({{ item.unit }})</label>
            <input [(ngModel)]="quantity" (ngModelChange)="recompute()" type="number" min="0" step="0.01"
              class="w-full border border-gray-300 rounded-lg px-4 py-3 focus:ring-2 focus:ring-brand-purple focus:border-transparent">
            <p class="text-xs text-gray-400 mt-1">Un lote de la receta rinde {{ item.batchYield || 1 }} {{ item.unit }}.</p>
          </div>

          <div class="bg-gray-50 rounded-xl p-3 text-sm space-y-1.5">
            <p class="text-xs font-semibold text-gray-500 uppercase tracking-wide">Se descuenta</p>
            <div *ngFor="let c of consumption" class="flex justify-between gap-2"
                 [class]="c.gross > c.stock ? 'text-red-600' : 'text-gray-600'">
              <span class="truncate">{{ c.name }}</span>
              <span class="font-bold whitespace-nowrap">{{ c.gross | number:'1.0-3' }} {{ c.unit }}</span>
            </div>
            <div class="flex justify-between text-brand-indigo pt-1 border-t border-gray-200">
              <span>Costo unitario</span><span class="font-bold">\${{ unitCost.toFixed(4) }}/{{ item.unit }}</span>
            </div>
          </div>

          <p *ngIf="short" class="flex items-start gap-1.5 text-xs text-red-600">
            <lucide-icon [img]="AlertTriangle" class="h-4 w-4 flex-shrink-0"></lucide-icon>
            El stock de los ingredientes en rojo no alcanza. Revísalo antes de producir.
          </p>

          <div class="flex gap-3 pt-1">
            <button (click)="close.emit()"
              class="flex-1 py-3 rounded-xl font-semibold bg-gray-100 hover:bg-gray-200 text-gray-700 press-effect transition-colors">
              Cancelar
            </button>
            <button (click)="submit()" [disabled]="!valid || saving"
              class="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl font-semibold bg-brand-purple hover:bg-brand-purple/90 text-white press-effect transition-colors disabled:opacity-50">
              <lucide-icon [img]="ChefHat" class="h-4 w-4"></lucide-icon>
              {{ saving ? 'Guardando...' : 'Producir' }}
            </button>
          </div>
        </div>
      </div>
    </div>
  `
})
export class InventoryProduceModalComponent implements OnInit {
  @Input() item!: InventoryItem;
  /** Todo el inventario, para ver stock y costo de los ingredientes. */
  @Input() items: InventoryItem[] = [];
  @Output() produce = new EventEmitter<number>();
  @Output() close = new EventEmitter<void>();

  X = X;
  itemLabel = itemLabel;
  ChefHat = ChefHat;
  AlertTriangle = AlertTriangle;

  quantity: number | null = null;
  @Input() saving = false;

  consumption: Consumption[] = [];
  short = false;
  unitCost = 0;
  private byId = new Map<string, InventoryItem>();

  ngOnInit(): void {
    this.byId = new Map(this.items.map(i => [i.id, i]));
    this.unitCost = prepUnitCost(this.item.recipe, this.item.batchYield, this.byId);
    this.quantity = this.item.batchYield || 1;
    this.recompute();
  }

  /** Mismo cálculo que produce_batch: cantidad neta del lote, escalada y en bruto según el rendimiento. */
  recompute(): void {
    const factor = (Number(this.quantity) || 0) / (this.item.batchYield || 1);
    this.consumption = (this.item.recipe ?? []).map(r => {
      const it = this.byId.get(r.itemId);
      return { name: it ? itemLabel(it) : r.itemName, unit: it?.unit ?? r.unit ?? '', gross: grossQty(r.qty * factor, it), stock: it?.quantity ?? 0 };
    });
    this.short = this.consumption.some(c => c.gross > c.stock);
  }

  get valid(): boolean {
    return (Number(this.quantity) || 0) > 0;
  }

  submit(): void {
    if (!this.valid || this.saving) return;
    this.produce.emit(Number(this.quantity));
  }
}

import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule, X, Search, ClipboardCheck } from 'lucide-angular';
import { InventoryItem, StockCountChange, byName, groupKey, itemLabel, roundQty } from '../../models/types';
import { InventoryService } from '../../services/inventory.service';
import { OutboxService } from '../../services/outbox.service';

interface CountLine { item: InventoryItem; counted: number; diff: number; }

/**
 * Conteo físico: se escribe lo que hay de cada insumo y se aplica de una vez.
 * Lo que se deja vacío no se toca. Antes de aplicar se revisan las diferencias.
 */
@Component({
  selector: 'app-inventory-count-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  template: `
    <div class="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-2 sm:p-4 animate-fadeIn">
      <div class="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col animate-scaleIn">
        <div class="flex items-center justify-between px-5 py-4 bg-gradient-to-br from-brand-indigo to-brand-purple text-white rounded-t-2xl">
          <div class="min-w-0">
            <h2 class="font-extrabold text-lg flex items-center gap-2">
              <lucide-icon [img]="ClipboardCheck" class="h-5 w-5"></lucide-icon>
              {{ step === 'count' ? 'Conteo físico' : 'Revisar diferencias' }}
            </h2>
            <p class="text-xs text-white/70">
              {{ step === 'count' ? 'Escribe lo que hay. Lo que dejes vacío no se toca.' : 'Así quedará el stock. Aplica para guardar.' }}
            </p>
          </div>
          <button (click)="close.emit()" [disabled]="saving" aria-label="Cerrar" class="p-1 hover:bg-white/15 rounded-lg press-effect">
            <lucide-icon [img]="X" class="h-5 w-5"></lucide-icon>
          </button>
        </div>

        <!-- Paso 1: contar -->
        <ng-container *ngIf="step === 'count'">
          <div class="px-5 pt-4">
            <div class="relative">
              <lucide-icon [img]="Search" class="h-4 w-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2"></lucide-icon>
              <input [(ngModel)]="search" placeholder="Buscar insumo..."
                class="w-full pl-9 pr-4 py-2.5 border border-gray-300 rounded-xl text-sm focus:ring-2 focus:ring-brand-orange focus:border-transparent">
            </div>
          </div>

          <div class="flex-1 overflow-y-auto px-5 py-3">
            <ng-container *ngFor="let group of groups; trackBy: trackGroup">
              <p class="text-[11px] font-bold uppercase tracking-wider text-gray-400 mt-3 mb-1">{{ group.category }}</p>
              <div *ngFor="let item of group.items; trackBy: trackItem"
                   class="flex items-center gap-3 py-2 border-b border-gray-100 last:border-0">
                <div class="min-w-0 flex-1">
                  <p class="font-semibold text-gray-900 truncate text-sm">{{ item.name }}</p>
                  <p class="text-xs text-gray-400">Sistema: {{ item.quantity }} {{ item.unit }}</p>
                </div>
                <span *ngIf="diffOf(item) as d" class="text-xs font-bold w-14 text-right"
                      [class]="d > 0 ? 'text-green-600' : 'text-red-600'">{{ d > 0 ? '+' : '' }}{{ d }}</span>
                <input type="number" min="0" step="0.01" inputmode="decimal"
                  [ngModel]="counted[item.id]" (ngModelChange)="setCount(item.id, $event)"
                  [placeholder]="item.quantity" [attr.aria-label]="'Conteo de ' + item.name"
                  class="w-24 px-2 py-2 border rounded-lg text-sm text-right focus:ring-2 focus:ring-brand-orange focus:border-transparent"
                  [class]="counted[item.id] != null ? 'border-brand-indigo bg-brand-indigo/5' : 'border-gray-300'">
                <span class="text-xs text-gray-400 w-8">{{ item.unit }}</span>
              </div>
            </ng-container>
            <p *ngIf="groups.length === 0" class="text-center text-sm text-gray-400 py-10">Sin resultados</p>
          </div>

          <div class="px-5 py-4 border-t border-gray-100 flex flex-wrap items-center gap-3">
            <p class="text-sm text-gray-500 flex-1 min-w-40">
              <strong class="text-gray-800">{{ countedCount }}</strong> contados ·
              <strong [class]="lines.length ? 'text-brand-orange' : 'text-gray-800'">{{ lines.length }}</strong> con diferencia
            </p>
            <button (click)="close.emit()"
              class="px-4 py-2.5 rounded-xl font-semibold bg-gray-100 hover:bg-gray-200 text-gray-700 press-effect">Cancelar</button>
            <button (click)="step = 'review'" [disabled]="countedCount === 0"
              class="px-4 py-2.5 rounded-xl font-semibold bg-brand-indigo hover:bg-brand-indigo/90 text-white press-effect disabled:opacity-50">
              Revisar
            </button>
          </div>
        </ng-container>

        <!-- Paso 2: revisar y aplicar -->
        <ng-container *ngIf="step === 'review'">
          <div class="flex-1 overflow-y-auto px-5 py-3">
            <p *ngIf="lines.length === 0" class="text-center text-sm text-gray-500 py-8">
              Todo lo contado coincide con el sistema. No hay nada que ajustar.
            </p>
            <div *ngFor="let l of lines" class="flex items-center gap-3 py-2 border-b border-gray-100 last:border-0 text-sm">
              <span class="flex-1 min-w-0 truncate font-semibold text-gray-900">{{ itemLabel(l.item) }}</span>
              <span class="text-gray-400">{{ l.item.quantity }} → <strong class="text-gray-900">{{ l.counted }}</strong> {{ l.item.unit }}</span>
              <span class="w-16 text-right font-bold" [class]="l.diff > 0 ? 'text-green-600' : 'text-red-600'">
                {{ l.diff > 0 ? '+' : '' }}{{ l.diff }}
              </span>
            </div>
          </div>

          <div class="px-5 py-4 border-t border-gray-100 space-y-3">
            <input *ngIf="lines.length" [(ngModel)]="note" placeholder="Nota (opcional), ej. Conteo de cierre"
              class="w-full px-3 py-2.5 border border-gray-300 rounded-xl text-sm focus:ring-2 focus:ring-brand-orange focus:border-transparent">
            <p *ngIf="error" class="text-sm text-red-600">{{ error }}</p>
            <div class="flex gap-3">
              <button (click)="step = 'count'" [disabled]="saving"
                class="flex-1 py-2.5 rounded-xl font-semibold bg-gray-100 hover:bg-gray-200 text-gray-700 press-effect">Volver</button>
              <button *ngIf="lines.length" (click)="apply()" [disabled]="saving"
                class="flex-1 py-2.5 rounded-xl font-semibold bg-brand-indigo hover:bg-brand-indigo/90 text-white press-effect disabled:opacity-50">
                {{ saving ? 'Aplicando...' : 'Aplicar ' + lines.length + ' ajuste(s)' }}
              </button>
            </div>
          </div>
        </ng-container>
      </div>
    </div>
  `
})
export class InventoryCountModalComponent {
  @Input() items: InventoryItem[] = [];
  @Output() done = new EventEmitter<StockCountChange[]>();
  @Output() close = new EventEmitter<void>();

  X = X;
  Search = Search;
  ClipboardCheck = ClipboardCheck;
  itemLabel = itemLabel;

  step: 'count' | 'review' = 'count';
  search = '';
  note = '';
  saving = false;
  error = '';
  /** Lo contado por insumo; sin entrada = no se contó. */
  counted: Record<string, number> = {};

  constructor(private inventory: InventoryService, private outbox: OutboxService) {}

  /** Insumos agrupados por categoría y subcategoría, y ordenados, filtrados por la búsqueda. */
  get groups(): { category: string; items: InventoryItem[] }[] {
    const q = this.search.trim().toLowerCase();
    const map = new Map<string, { category: string; items: InventoryItem[] }>();
    for (const i of this.items) {
      if (q && !itemLabel(i).toLowerCase().includes(q)) continue;
      const cat = (i.category || 'Sin categoría') + (i.subcategory ? ` · ${i.subcategory}` : '');
      const key = groupKey(i);
      const group = map.get(key);
      if (group) group.items.push(i); else map.set(key, { category: cat, items: [i] });
    }
    return [...map.values()]
      .sort((a, b) => byName.compare(a.category, b.category))
      .map(({ category, items }) => ({ category, items: items.sort((a, b) => byName.compare(a.name, b.name)) }));
  }

  get countedCount(): number {
    return Object.keys(this.counted).length;
  }

  /** Insumos contados cuyo conteo difiere del sistema. */
  get lines(): CountLine[] {
    return this.items
      .map(i => ({ item: i, counted: this.counted[i.id], diff: this.diffOf(i) }))
      .filter(l => l.diff !== 0)
      .sort((a, b) => byName.compare(itemLabel(a.item), itemLabel(b.item)));
  }

  /** Contado − sistema; 0 si no se contó. */
  diffOf(item: InventoryItem): number {
    return item.id in this.counted ? roundQty(this.counted[item.id] - item.quantity) : 0;
  }

  setCount(id: string, v: number | string | null): void {
    const n = v === '' || v === null ? NaN : Number(v);
    if (Number.isFinite(n) && n >= 0) this.counted[id] = n;
    else delete this.counted[id];
  }

  async apply(): Promise<void> {
    // El conteo fija el stock: enviado tarde, o antes que un pedido en espera, lo dejaría mal.
    if (this.saving || this.outbox.blocked(undefined, 'Sin internet: no cierres esta ventana y aplica el conteo cuando vuelva')) return;
    if (this.outbox.hasUnsent) {
      this.error = 'Hay cambios sin enviar en este equipo. Espera a que se envíen y aplica de nuevo.';
      return;
    }
    this.saving = true;
    this.error = '';
    try {
      // Se mandan todos los contados (no solo los que difieren) para que la
      // auditoría diga "N de M"; el servidor ignora los que coinciden.
      const counts = this.items
        .filter(i => i.id in this.counted)
        .map(i => ({ itemId: i.id, counted: this.counted[i.id] }));
      const changes = await this.inventory.applyStockCount(counts, this.note.trim());
      this.done.emit(changes);
    } catch (e: any) {
      this.error = e?.message ?? 'No se pudo aplicar el conteo';
      this.saving = false;
    }
  }

  trackGroup(_: number, g: { category: string }): string { return g.category; }
  trackItem(_: number, i: InventoryItem): string { return i.id; }
}

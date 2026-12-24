import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { LucideAngularModule, Plus, Search, Boxes, AlertTriangle, History, PackageX, List, LayoutGrid, ClipboardCheck } from 'lucide-angular';
import { InventoryItem, InventoryMovementType, StockCountChange, StockStatus, byName, prepUnitCost, stockStatus } from '../../models/types';
import { InventoryService } from '../../services/inventory.service';
import { CurrencyService } from '../../services/currency.service';
import { AuthService } from '../../services/auth.service';
import { OutboxService } from '../../services/outbox.service';
import { ToastService } from '../../services/toast.service';
import { ConfirmDialogService } from '../../services/confirm-dialog.service';
import { InventoryItemCardComponent } from './inventory-item-card.component';
import { InventoryItemFormComponent } from './inventory-item-form.component';
import { InventoryMovementModalComponent } from './inventory-movement-modal.component';
import { InventoryPurchaseModalComponent } from './inventory-purchase-modal.component';
import { InventoryProduceModalComponent } from './inventory-produce-modal.component';
import { InventoryHistoryComponent } from './inventory-history.component';
import { InventoryCountModalComponent } from './inventory-count-modal.component';
import { SkeletonCardComponent } from '../skeleton/skeleton-card.component';

type InventoryViewMode = 'list' | 'cards';
const VIEW_KEY = 'inventory-view';
const STATUS_RANK: Record<StockStatus, number> = { out: 0, low: 1, ok: 2 };

/** Vista elegida la última vez en este equipo; por defecto, lista. */
function savedView(): InventoryViewMode {
  try { return localStorage.getItem(VIEW_KEY) === 'cards' ? 'cards' : 'list'; } catch { return 'list'; }
}

@Component({
  selector: 'app-inventory-view',
  standalone: true,
  imports: [
    CommonModule, FormsModule, LucideAngularModule,
    InventoryItemCardComponent, InventoryItemFormComponent,
    InventoryMovementModalComponent, InventoryPurchaseModalComponent, InventoryProduceModalComponent,
    InventoryHistoryComponent, InventoryCountModalComponent, SkeletonCardComponent
  ],
  template: `
    <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">

      <!-- Encabezado -->
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 animate-fadeInUp">
        <div>
          <h1 class="text-2xl sm:text-3xl font-extrabold text-gray-900 flex items-center gap-2">
            <lucide-icon [img]="Boxes" class="h-7 w-7 text-brand-indigo"></lucide-icon>
            Inventario
          </h1>
          <p class="text-sm text-gray-400 mt-0.5">Gestión de insumos y existencias</p>
        </div>
        <div class="flex gap-2">
          <button (click)="showCount = true" [disabled]="!loaded"
            class="flex items-center gap-2 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold px-4 py-2.5 rounded-xl press-effect transition-colors disabled:opacity-50">
            <lucide-icon [img]="ClipboardCheck" class="h-4 w-4"></lucide-icon>
            <span class="hidden sm:inline">Conteo</span>
          </button>
          <button (click)="openHistory(null)"
            class="flex items-center gap-2 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold px-4 py-2.5 rounded-xl press-effect transition-colors">
            <lucide-icon [img]="History" class="h-4 w-4"></lucide-icon>
            <span class="hidden sm:inline">Historial</span>
          </button>
          <button *ngIf="isAdmin" (click)="openForm(null)"
            class="flex items-center gap-2 bg-brand-indigo hover:bg-brand-indigo/90 text-white font-semibold px-4 py-2.5 rounded-xl press-effect transition-colors">
            <lucide-icon [img]="Plus" class="h-4 w-4"></lucide-icon>
            Nuevo ítem
          </button>
        </div>
      </div>

      <!-- KPIs: tocar uno filtra la lista -->
      <div class="grid grid-cols-3 gap-3 mt-6 animate-fadeInUp stagger-1">
        <button (click)="statusFilter = ''" [class]="kpiClass('')"
          class="text-left bg-white rounded-2xl shadow p-4 press-effect transition-all">
          <p class="text-xs text-gray-400 font-semibold uppercase tracking-wide">Ítems</p>
          <p class="text-2xl font-extrabold text-gray-900 mt-1">{{ items.length }}</p>
        </button>
        <button (click)="toggleStatus('low')" [class]="kpiClass('low')"
          class="text-left bg-white rounded-2xl shadow p-4 press-effect transition-all">
          <p class="text-xs text-gray-400 font-semibold uppercase tracking-wide flex items-center gap-1">
            <lucide-icon [img]="AlertTriangle" class="h-3.5 w-3.5 text-brand-gold"></lucide-icon> Bajo
          </p>
          <p class="text-2xl font-extrabold text-brand-orange mt-1">{{ counts.low }}</p>
        </button>
        <button (click)="toggleStatus('out')" [class]="kpiClass('out')"
          class="text-left bg-white rounded-2xl shadow p-4 press-effect transition-all">
          <p class="text-xs text-gray-400 font-semibold uppercase tracking-wide flex items-center gap-1">
            <lucide-icon [img]="PackageX" class="h-3.5 w-3.5 text-red-500"></lucide-icon> Agotados
          </p>
          <p class="text-2xl font-extrabold text-red-500 mt-1">{{ counts.out }}</p>
        </button>
      </div>

      <!-- Búsqueda + filtro -->
      <div class="flex flex-col sm:flex-row gap-3 mt-6 animate-fadeInUp stagger-2">
        <div class="relative flex-1">
          <div class="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <lucide-icon [img]="Search" class="h-5 w-5 text-gray-400"></lucide-icon>
          </div>
          <input [(ngModel)]="search" placeholder="Buscar ítem..."
            class="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-brand-orange focus:border-transparent transition-colors">
        </div>
        <select [(ngModel)]="categoryFilter"
          class="border border-gray-300 rounded-xl px-4 py-3 focus:ring-2 focus:ring-brand-orange focus:border-transparent transition-colors">
          <option value="">Todas las categorías</option>
          <option *ngFor="let c of categories" [value]="c">{{ c }}</option>
        </select>
        <div class="flex self-start sm:self-auto bg-gray-100 rounded-xl p-1" role="group" aria-label="Vista">
          <button (click)="setView('list')" title="Lista" aria-label="Vista de lista" [attr.aria-pressed]="view === 'list'"
            class="p-2 rounded-lg transition-colors" [class]="view === 'list' ? 'bg-white shadow text-brand-indigo' : 'text-gray-500'">
            <lucide-icon [img]="List" class="h-5 w-5"></lucide-icon>
          </button>
          <button (click)="setView('cards')" title="Tarjetas" aria-label="Vista de tarjetas" [attr.aria-pressed]="view === 'cards'"
            class="p-2 rounded-lg transition-colors" [class]="view === 'cards' ? 'bg-white shadow text-brand-indigo' : 'text-gray-500'">
            <lucide-icon [img]="LayoutGrid" class="h-5 w-5"></lucide-icon>
          </button>
        </div>
      </div>

      <!-- Cargando -->
      <div *ngIf="!loaded" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-5 mt-6">
        <app-skeleton-card *ngFor="let _ of [1,2,3,4,5,6]" imageHeight="h-2" [showActions]="true" [showSecondAction]="true"></app-skeleton-card>
      </div>

      <!-- Vacío -->
      <div *ngIf="loaded && filtered.length === 0"
           class="text-center py-20 text-gray-400 animate-fadeIn">
        <lucide-icon [img]="Boxes" class="h-12 w-12 mx-auto mb-3 opacity-40"></lucide-icon>
        <p class="font-semibold">{{ items.length === 0 ? 'Aún no hay ítems en el inventario' : 'Sin resultados' }}</p>
      </div>

      <!-- Lista (filas) o grid (tarjetas), ordenados por urgencia: agotados, bajos, resto.
           focus-within sube la fila/tarjeta para que su menú ⋯ no quede debajo de la siguiente. -->
      <div *ngIf="loaded && filtered.length > 0"
           [class]="view === 'list'
             ? 'mt-6 bg-white rounded-2xl shadow divide-y divide-gray-100'
             : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-5 mt-6'">
        <div *ngFor="let item of filtered; let i = index; trackBy: trackById"
             class="relative focus-within:z-20 animate-fadeInUp" [class]="'stagger-' + (i % 8 + 1)">
          <app-inventory-item-card
            [item]="item" [isAdmin]="isAdmin" [compact]="view === 'list'"
            (movement)="openMovement(item, $event)"
            (purchase)="purchaseItem = item"
            (produce)="produceItem = item"
            (edit)="openForm(item)"
            (remove)="confirmDelete(item)"
            (history)="openHistory(item)">
          </app-inventory-item-card>
        </div>
      </div>
    </div>

    <!-- Modales -->
    <app-inventory-item-form [saving]="saving" *ngIf="showForm"
      [item]="editing"
      [items]="items"
      (save)="saveItem($event)"
      (close)="showForm = false">
    </app-inventory-item-form>

    <app-inventory-movement-modal [saving]="saving" *ngIf="movementItem"
      [item]="movementItem"
      [initialType]="movementType"
      (submitMovement)="saveMovement($event)"
      (close)="movementItem = null">
    </app-inventory-movement-modal>

    <app-inventory-purchase-modal [saving]="saving" *ngIf="purchaseItem"
      [item]="purchaseItem"
      (submitPurchase)="savePurchase($event)"
      (close)="purchaseItem = null">
    </app-inventory-purchase-modal>

    <app-inventory-produce-modal [saving]="saving" *ngIf="produceItem"
      [item]="produceItem"
      [items]="items"
      (produce)="saveProduction($event)"
      (close)="produceItem = null">
    </app-inventory-produce-modal>

    <app-inventory-count-modal *ngIf="showCount"
      [items]="items"
      (done)="onCountDone($event)"
      (close)="showCount = false">
    </app-inventory-count-modal>

    <app-inventory-history *ngIf="showHistory"
      [item]="historyItem"
      (close)="showHistory = false">
    </app-inventory-history>
  `
})
export class InventoryViewComponent implements OnInit, OnDestroy {
  Plus = Plus;
  Search = Search;
  Boxes = Boxes;
  AlertTriangle = AlertTriangle;
  History = History;
  PackageX = PackageX;
  List = List;
  LayoutGrid = LayoutGrid;
  ClipboardCheck = ClipboardCheck;

  items: InventoryItem[] = [];
  loaded = false;
  isAdmin = false;

  search = '';
  categoryFilter = '';
  statusFilter: Exclude<StockStatus, 'ok'> | '' = '';
  view: InventoryViewMode = savedView();

  showForm = false;
  editing: InventoryItem | null = null;

  movementItem: InventoryItem | null = null;
  movementType: InventoryMovementType | null = null;
  purchaseItem: InventoryItem | null = null;
  produceItem: InventoryItem | null = null;

  showCount = false;
  showHistory = false;
  historyItem: InventoryItem | null = null;

  private subs: Subscription[] = [];

  saving = false;

  constructor(
    private inventory: InventoryService,
    private auth: AuthService,
    private toast: ToastService,
    private confirm: ConfirmDialogService,
    private currency: CurrencyService,
    private outbox: OutboxService
  ) {}

  ngOnInit(): void {
    this.isAdmin = this.auth.canAccessAdmin();
    this.currency.ensureLoaded();
    this.inventory.start();
    this.subs.push(this.inventory.items$.subscribe(i => (this.items = i)));
    this.subs.push(this.inventory.loaded$.subscribe(l => (this.loaded = l)));
  }

  ngOnDestroy(): void {
    this.subs.forEach(s => s.unsubscribe());
  }

  get categories(): string[] {
    return [...new Set(this.items.map(i => i.category).filter(Boolean))].sort();
  }

  /** Filtrados por búsqueda, categoría y estado; lo urgente primero. */
  get filtered(): InventoryItem[] {
    const q = this.search.trim().toLowerCase();
    return this.items
      .filter(i =>
        (!q || i.name.toLowerCase().includes(q)) &&
        (!this.categoryFilter || i.category === this.categoryFilter) &&
        (!this.statusFilter || stockStatus(i) === this.statusFilter))
      .sort((a, b) =>
        STATUS_RANK[stockStatus(a)] - STATUS_RANK[stockStatus(b)] || byName.compare(a.name, b.name));
  }

  get counts(): Record<StockStatus, number> {
    const c: Record<StockStatus, number> = { out: 0, low: 0, ok: 0 };
    for (const i of this.items) c[stockStatus(i)]++;
    return c;
  }

  toggleStatus(s: Exclude<StockStatus, 'ok'>): void {
    this.statusFilter = this.statusFilter === s ? '' : s;
  }

  kpiClass(s: StockStatus | ''): string {
    return this.statusFilter === s ? 'ring-2 ring-brand-indigo' : 'hover:shadow-md';
  }

  setView(v: InventoryViewMode): void {
    this.view = v;
    try { localStorage.setItem(VIEW_KEY, v); } catch { /* sin almacenamiento: solo esta sesión */ }
  }

  trackById(_: number, i: InventoryItem): string { return i.id; }

  openForm(item: InventoryItem | null): void {
    this.editing = item;
    this.showForm = true;
  }

  /** Guarda y avisa: si se cortó internet, dice que quedó en el equipo. false = no se guardó. */
  private async save(action: () => Promise<string | void>, success: string, failure: string): Promise<boolean> {
    if (this.saving) return false;
    this.saving = true;
    try {
      if (await action() === 'queued') {
        this.toast.warning('Guardado en este equipo. Se enviará al volver la conexión: no lo cargues de nuevo.', 6000);
      } else {
        this.toast.success(success);
      }
      return true;
    } catch (e: any) {
      this.toast.error(e?.message ?? failure);
      return false;
    } finally {
      this.saving = false;
    }
  }

  async saveItem(payload: Partial<InventoryItem>): Promise<void> {
    const item = this.editing;
    const saved = await this.save(
      () => item ? this.inventory.updateItem(item, payload) : this.inventory.createItem(payload as Omit<InventoryItem, 'id'>),
      item ? 'Ítem actualizado' : 'Ítem creado', 'No se pudo guardar');
    if (saved) this.showForm = false;
  }

  openMovement(item: InventoryItem, type: 'entrada' | 'salida'): void {
    this.movementType = type;
    this.movementItem = item;
  }

  async saveMovement(ev: { type: InventoryMovementType; quantity: number; reason: string; responsible: string }): Promise<void> {
    const item = this.movementItem;
    const { type, quantity, reason, responsible } = ev;
    if (!item || (type === 'ajuste' && this.outbox.blocked(item.id))) return;
    const saved = await this.save(
      () => type === 'ajuste'
        ? this.inventory.setStock(item, quantity, reason)
        : this.inventory.addMovement(item, type, quantity, reason, responsible),
      'Movimiento registrado', 'No se pudo registrar');
    if (saved) this.movementItem = null;
  }

  async savePurchase(ev: { supplier: string; quantity: number; unitCostUsd: number; currency: 'usd' | 'bs'; origAmount: number }): Promise<void> {
    const item = this.purchaseItem;
    if (!item) return;
    const saved = await this.save(
      () => this.inventory.registerPurchase(item, ev.supplier, ev.quantity, ev.unitCostUsd, ev.currency, ev.origAmount),
      'Compra registrada · costo promedio actualizado', 'No se pudo registrar la compra');
    if (saved) this.purchaseItem = null;
  }

  async saveProduction(quantity: number): Promise<void> {
    const item = this.produceItem;
    if (!item) return;
    const cost = prepUnitCost(item.recipe, item.batchYield, new Map(this.items.map(i => [i.id, i])));
    const saved = await this.save(
      () => this.inventory.produceBatch(item, quantity),
      `Producido: ${quantity} ${item.unit} de ${item.name} · $${cost.toFixed(2)}/${item.unit}`, 'No se pudo producir');
    if (saved) this.produceItem = null;
  }

  onCountDone(changes: StockCountChange[]): void {
    this.showCount = false;
    this.toast.success(changes.length
      ? `Conteo aplicado · ${changes.length} insumo(s) ajustado(s)`
      : 'Conteo sin diferencias · no hubo cambios');
  }

  openHistory(item: InventoryItem | null): void {
    this.historyItem = item;
    this.showHistory = true;
  }

  async confirmDelete(item: InventoryItem): Promise<void> {
    if (this.outbox.blocked(item.id)) return;
    const ok = await this.confirm.confirm({
      title: 'Eliminar ítem',
      message: `¿Eliminar "${item.name}" del inventario? Esta acción no se puede deshacer.`,
      confirmText: 'Eliminar',
      cancelText: 'Cancelar',
      danger: true
    });
    if (!ok) return;
    try {
      await this.inventory.deleteItem(item.id);
      this.toast.success('Ítem eliminado');
    } catch (e: any) {
      this.toast.error(e?.message ?? 'No se pudo eliminar');
    }
  }
}

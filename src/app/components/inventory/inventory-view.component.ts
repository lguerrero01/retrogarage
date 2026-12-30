import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { LucideAngularModule, Plus, Search, Boxes, AlertTriangle, History, PackageX, List, LayoutGrid, ClipboardCheck, ChevronRight, Layers, UtensilsCrossed } from 'lucide-angular';
import { GroupEntry, InventoryGroup, InventoryItem, InventoryMovementType, STOCK_STATUS_LABEL, StockCountChange, StockStatus, byName, distinct, groupKey, groupMembers, hasCost, itemLabel, prepUnitCost, roundQty, stockStatus, stockValue } from '../../models/types';
import { InventoryService } from '../../services/inventory.service';
import { CurrencyService } from '../../services/currency.service';
import { AuthService } from '../../services/auth.service';
import { MenuVariantsService } from '../../services/menu-variants.service';
import { OutboxService } from '../../services/outbox.service';
import { ToastService } from '../../services/toast.service';
import { ConfirmDialogService } from '../../services/confirm-dialog.service';
import { InventoryItemCardComponent } from './inventory-item-card.component';
import { InventoryItemFormComponent } from './inventory-item-form.component';
import { InventoryGroupEntryModalComponent } from './inventory-group-entry-modal.component';
import { InventoryGroupModalComponent, NewGroup } from './inventory-group-modal.component';
import { InventoryMovementModalComponent } from './inventory-movement-modal.component';
import { InventoryPurchaseModalComponent } from './inventory-purchase-modal.component';
import { InventoryProduceModalComponent } from './inventory-produce-modal.component';
import { InventoryHistoryComponent } from './inventory-history.component';
import { InventoryCountModalComponent } from './inventory-count-modal.component';
import { SkeletonCardComponent } from '../skeleton/skeleton-card.component';

/** Lo que ocupa un lugar en la lista: un insumo suelto o un grupo con sus sabores. */
interface InventoryBlock {
  key: string;
  /** Los que pasan el filtro. */
  items: InventoryItem[];
  /** El grupo completo, sin filtrar; null = insumo suelto. */
  group: InventoryGroup | null;
}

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
    InventoryGroupEntryModalComponent, InventoryGroupModalComponent, InventoryMovementModalComponent, InventoryPurchaseModalComponent, InventoryProduceModalComponent,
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
        <div class="flex flex-wrap gap-2">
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
          <button *ngIf="isAdmin" (click)="showGroup = true" [disabled]="!loaded" aria-label="Agrupar sabores"
            class="flex items-center gap-2 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold px-4 py-2.5 rounded-xl press-effect transition-colors disabled:opacity-50">
            <lucide-icon [img]="Layers" class="h-4 w-4"></lucide-icon>
            Agrupar
          </button>
          <button *ngIf="isAdmin" (click)="openForm(null)"
            class="flex items-center gap-2 bg-brand-indigo hover:bg-brand-indigo/90 text-white font-semibold px-4 py-2.5 rounded-xl press-effect transition-colors">
            <lucide-icon [img]="Plus" class="h-4 w-4"></lucide-icon>
            Nuevo ítem
          </button>
        </div>
      </div>

      <!-- Dinero invertido en todo el inventario, sin importar los filtros -->
      <div *ngIf="isAdmin && loaded" class="mt-6 bg-white rounded-2xl shadow p-4 animate-fadeInUp stagger-1">
        <p class="text-xs text-gray-400 font-semibold uppercase tracking-wide">Total en inventario</p>
        <p class="text-3xl font-extrabold text-gray-900 mt-1 tabular-nums">\${{ totalValue | number:'1.2-2' }}</p>
        <p class="text-xs text-gray-400 mt-0.5">Existencias a precio de costo</p>
        <p *ngIf="uncostedCount" class="text-xs text-brand-orange mt-0.5">
          Ítems con stock sin costo (no suman): {{ uncostedCount }}
        </p>
      </div>

      <!-- KPIs: tocar uno filtra la lista -->
      <div class="grid grid-cols-3 gap-3 mt-3 animate-fadeInUp stagger-1">
        <button (click)="toggleStatus('')" [class]="kpiClass('')"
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
          <input [(ngModel)]="search" (ngModelChange)="refresh()" placeholder="Buscar ítem..."
            class="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-brand-orange focus:border-transparent transition-colors">
        </div>
        <select [(ngModel)]="categoryFilter" (ngModelChange)="refresh()"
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
      <div *ngIf="loaded && blocks.length === 0"
           class="text-center py-20 text-gray-400 animate-fadeIn">
        <lucide-icon [img]="Boxes" class="h-12 w-12 mx-auto mb-3 opacity-40"></lucide-icon>
        <p class="font-semibold">{{ items.length === 0 ? 'Aún no hay ítems en el inventario' : 'Sin resultados' }}</p>
      </div>

      <!-- Lista (filas) o grid (tarjetas), ordenados por urgencia: agotados, bajos, resto.
           focus-within sube la fila/tarjeta para que su menú ⋯ no quede debajo de la siguiente. -->
      <div *ngIf="loaded && blocks.length > 0"
           [class]="view === 'list'
             ? 'mt-6 bg-white rounded-2xl shadow divide-y divide-gray-100'
             : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-5 mt-6'">
        <div *ngFor="let block of blocks; let i = index; trackBy: trackByKey"
             class="relative focus-within:z-20 animate-fadeInUp"
             [class]="'stagger-' + (i % 8 + 1) + (block.group && view === 'cards' ? ' col-span-full bg-white rounded-2xl shadow' : '')">
          <div *ngIf="block.group as group" class="flex items-center gap-3 px-4 py-3">
            <button type="button" (click)="toggleGroup(block.key)" [attr.aria-expanded]="isOpen(block.key)"
              class="flex-1 min-w-0 flex items-center gap-3 text-left">
              <lucide-icon [img]="ChevronRight" class="h-5 w-5 flex-shrink-0 text-gray-400 transition-transform"
                [class.rotate-90]="isOpen(block.key)"></lucide-icon>
              <span class="min-w-0 flex-1">
                <span class="block font-extrabold text-gray-900 truncate">{{ group.name }}</span>
                <span class="block text-xs text-gray-500">{{ groupSummary(group) }}</span>
                <span *ngIf="groupAlert(group) as alert" class="block text-xs font-bold text-red-600">{{ alert }}</span>
              </span>
            </button>
            <button *ngIf="isAdmin" type="button" (click)="offerInMenu(group.items)" [attr.aria-label]="'Poner en el menú: ' + group.name" title="Poner en el menú"
              class="flex items-center gap-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm font-semibold px-3 py-2 rounded-xl press-effect transition-colors">
              <lucide-icon [img]="UtensilsCrossed" class="h-4 w-4"></lucide-icon> <span class="hidden sm:inline">Al menú</span>
            </button>
            <button type="button" (click)="entryGroup = group" [attr.aria-label]="'Entrada de ' + group.name"
              class="flex items-center gap-1.5 bg-green-600 hover:bg-green-700 text-white text-sm font-semibold px-3 py-2 rounded-xl press-effect transition-colors">
              <lucide-icon [img]="Plus" class="h-4 w-4"></lucide-icon> Entrada
            </button>
          </div>
          <div *ngIf="!block.group || isOpen(block.key)" [class]="itemsClass(block)">
            <div *ngFor="let item of block.items; trackBy: trackById" class="relative focus-within:z-20 h-full">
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
      </div>
    </div>

    <!-- Modales -->
    <app-inventory-item-form [saving]="saving" *ngIf="showForm"
      [item]="editing"
      [items]="items"
      (save)="saveItem($event)"
      (saveFlavors)="saveNewGroup($event)"
      (close)="showForm = false">
    </app-inventory-item-form>

    <app-inventory-movement-modal [saving]="saving" *ngIf="movementItem"
      [item]="movementItem"
      [initialType]="movementType"
      (submitMovement)="saveMovement($event)"
      (close)="movementItem = null">
    </app-inventory-movement-modal>

    <app-inventory-group-entry-modal [saving]="saving" *ngIf="entryGroup"
      [group]="entryGroup"
      [isAdmin]="isAdmin"
      (submitEntry)="saveGroupEntry($event)"
      (close)="entryGroup = null">
    </app-inventory-group-entry-modal>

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

    <app-inventory-group-modal [saving]="saving" *ngIf="showGroup"
      [items]="items"
      (group)="saveGrouping($event)"
      (close)="showGroup = false">
    </app-inventory-group-modal>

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
  ChevronRight = ChevronRight;
  Layers = Layers;
  UtensilsCrossed = UtensilsCrossed;

  items: InventoryItem[] = [];
  /** Lo que se ve: `items` filtrados y agrupados. Se recalcula en refresh(). */
  blocks: InventoryBlock[] = [];
  loaded = false;
  totalValue = 0;
  /** Con stock pero sin costo: faltan en el total. */
  uncostedCount = 0;
  isAdmin = false;

  search = '';
  categoryFilter = '';
  statusFilter: Exclude<StockStatus, 'ok'> | '' = '';
  view: InventoryViewMode = savedView();

  /** Grupos desplegados. */
  private openGroups = new Set<string>();

  showForm = false;
  editing: InventoryItem | null = null;

  movementItem: InventoryItem | null = null;
  movementType: InventoryMovementType | null = null;
  entryGroup: InventoryGroup | null = null;
  purchaseItem: InventoryItem | null = null;
  produceItem: InventoryItem | null = null;

  showGroup = false;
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
    private outbox: OutboxService,
    private menuVariants: MenuVariantsService
  ) {}

  ngOnInit(): void {
    this.isAdmin = this.auth.canAccessAdmin();
    this.currency.ensureLoaded();
    this.inventory.start();
    this.subs.push(this.inventory.items$.subscribe(items => {
      this.items = items;
      this.totalValue = items.reduce((sum, i) => sum + stockValue(i), 0);
      this.uncostedCount = items.filter(i => i.quantity > 0 && !hasCost(i)).length;
      this.refresh();
    }));
    this.subs.push(this.inventory.loaded$.subscribe(l => (this.loaded = l)));
  }

  ngOnDestroy(): void {
    this.subs.forEach(s => s.unsubscribe());
  }

  get categories(): string[] {
    return distinct(this.items.map(i => i.category));
  }

  /** Filtrados por búsqueda, categoría y estado; lo urgente primero. */
  private get filtered(): InventoryItem[] {
    const q = this.search.trim().toLowerCase();
    return this.items
      .filter(i =>
        (!q || itemLabel(i).toLowerCase().includes(q)) &&
        (!this.categoryFilter || i.category === this.categoryFilter) &&
        (!this.statusFilter || stockStatus(i) === this.statusFilter))
      .sort((a, b) =>
        STATUS_RANK[stockStatus(a)] - STATUS_RANK[stockStatus(b)] || byName.compare(itemLabel(a), itemLabel(b)));
  }

  /** Tras cambiar los datos o un filtro: junta cada subcategoría en el lugar de su insumo más urgente. */
  refresh(): void {
    const groups = new Map<string, InventoryGroup>();
    for (const i of this.items) {
      if (!i.subcategory) continue;
      const key = groupKey(i);
      const group = groups.get(key);
      if (group) group.items.push(i);
      else groups.set(key, { name: i.subcategory, items: [i] });
    }
    const blocks = new Map<string, InventoryBlock>();
    for (const i of this.filtered) {
      const key = i.subcategory ? groupKey(i) : i.id;
      const block = blocks.get(key);
      if (block) block.items.push(i);
      else blocks.set(key, { key, items: [i], group: groups.get(key) ?? null });
    }
    this.blocks = [...blocks.values()];
  }

  /** Al buscar o filtrar por estado se abren todos: si no, el resultado quedaría escondido. */
  isOpen(key: string): boolean {
    return !!this.search.trim() || !!this.statusFilter || this.openGroups.has(key);
  }

  itemsClass(b: InventoryBlock): string {
    if (!b.group) return 'h-full';
    return this.view === 'list'
      ? 'ml-6 border-l-2 border-gray-100 divide-y divide-gray-100'
      : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-5 p-4 pt-1';
  }

  toggleGroup(key: string): void {
    if (!this.openGroups.delete(key)) this.openGroups.add(key);
  }

  /** "Refrescos · 3 ítems · 26 unidad". El total solo si todos usan la misma unidad. */
  groupSummary(g: InventoryGroup): string {
    const parts = [g.items[0].category || 'Sin categoría', `${g.items.length} ${g.items.length === 1 ? 'ítem' : 'ítems'}`];
    const unit = g.items[0].unit;
    if (g.items.every(i => i.unit === unit)) {
      parts.push(`${roundQty(g.items.reduce((sum, i) => sum + i.quantity, 0))} ${unit}`);
    }
    return parts.join(' · ');
  }

  /** Qué falta reponer: "Agotado: Chinotto · Bajo: Coca-Cola". '' = nada. */
  groupAlert(g: InventoryGroup): string {
    return (['out', 'low'] as const).map(s => {
      const names = g.items.filter(i => stockStatus(i) === s).map(i => i.name).join(', ');
      return names && `${STOCK_STATUS_LABEL[s]}: ${names}`;
    }).filter(Boolean).join(' · ');
  }

  get counts(): Record<StockStatus, number> {
    const c: Record<StockStatus, number> = { out: 0, low: 0, ok: 0 };
    for (const i of this.items) c[stockStatus(i)]++;
    return c;
  }

  toggleStatus(s: Exclude<StockStatus, 'ok'> | ''): void {
    this.statusFilter = this.statusFilter === s ? '' : s;
    this.refresh();
  }

  kpiClass(s: StockStatus | ''): string {
    return this.statusFilter === s ? 'ring-2 ring-brand-indigo' : 'hover:shadow-md';
  }

  setView(v: InventoryViewMode): void {
    this.view = v;
    try { localStorage.setItem(VIEW_KEY, v); } catch { /* sin almacenamiento: solo esta sesión */ }
  }

  trackByKey(_: number, b: InventoryBlock): string { return b.key; }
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
    if (!saved) return;
    this.showForm = false;
    if (!item && payload.subcategory) {
      const created = groupMembers(this.items, payload as InventoryItem).filter(i => i.name === payload.name);
      await this.offerInMenu(created);
    }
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

  async saveGroupEntry(ev: GroupEntry): Promise<void> {
    const group = this.entryGroup;
    if (!group) return;
    const saved = await this.save(
      () => this.inventory.addEntries(group.name, ev),
      `Entrada registrada · ${group.name}`, 'No se pudo registrar la entrada');
    if (!saved) return;
    this.entryGroup = null;
    await this.offerInMenu(ev.newItems);
  }

  /** Producto nuevo con todos sus sabores. */
  async saveNewGroup(newItems: InventoryItem[]): Promise<void> {
    const name = newItems[0].subcategory;
    const saved = await this.save(
      () => this.inventory.addEntries(name, { entries: [], newItems, reason: 'Carga inicial' }),
      `${name} creado con sus sabores`, 'No se pudo guardar');
    if (!saved) return;
    this.showForm = false;
    this.openGroups.add(groupKey(newItems[0]));
    await this.offerInMenu(newItems);
  }

  async saveGrouping({ name, category, members }: NewGroup): Promise<void> {
    const saved = await this.save(
      () => this.inventory.groupItems(name, category, members), `Agrupados en ${name}`, 'No se pudo agrupar');
    if (!saved) return;
    this.showGroup = false;
    this.openGroups.add(groupKey({ category, subcategory: name }));
  }

  /**
   * Un sabor no se puede vender hasta que está en el menú: ofrece poner estos
   * (de un mismo grupo) junto a los que ya se venden.
   */
  async offerInMenu(items: InventoryItem[]): Promise<void> {
    if (!items.length) return;
    const manually = 'Agrégalo en Admin, en las opciones del producto';
    if (this.outbox.blocked(items[0].id, 'Sin internet: cuando vuelva, toca "Al menú" en el grupo para venderlo')) return;
    try {
      const found = await this.menuVariants.findTargets(groupMembers(this.items, items[0]), items);
      if (!found.length) {
        this.toast.info(`${items[0].subcategory} todavía no se vende en el menú. ${manually}.`, 8000);
        return;
      }
      const targets = found.filter(t => t.missing.length);
      if (!targets.length) {
        this.toast.info(`${items[0].subcategory}: todos los sabores ya están en el menú`);
        return;
      }
      const lines = targets.map(({ product, group, sibling, missing }) =>
        `${missing.map(i => i.name).join(', ')} en "${product.name}" (${group.name}${sibling.price ? `, +$${sibling.price}` : ''})`);
      const ok = await this.confirm.confirm({
        title: '¿Venderlo en el menú?',
        message: `Se agrega ${lines.join(' y ')}, igual que los otros sabores.`,
        confirmText: 'Agregar al menú',
        cancelText: 'Ahora no'
      });
      if (!ok) return;
      await this.menuVariants.addMissing(targets);
      this.toast.success('Listo: ya se puede vender');
    } catch {
      this.toast.error(`El menú no se pudo actualizar. ${manually}.`, 8000);
    }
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
      `Producido: ${quantity} ${item.unit} de ${itemLabel(item)} · $${cost.toFixed(2)}/${item.unit}`, 'No se pudo producir');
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
      message: `¿Eliminar "${itemLabel(item)}" del inventario? Esta acción no se puede deshacer.`,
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

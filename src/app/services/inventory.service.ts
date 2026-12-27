import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { supabase } from '../config/supabase.client';
import { cachedQuery } from '../offline/cached-query';
import { GroupEntry, InventoryItem, InventoryMovement, InventoryMovementType, RecipeIngredient, StockCountChange, grossQty, itemLabel } from '../models/types';
import { SupabaseRealtimeService } from './supabase-realtime.service';
import { AuthService } from './auth.service';
import { InventoryWrite, OutboxService, RowWrite } from './outbox.service';

interface DbItem {
  id: string;
  name: string;
  category: string;
  subcategory?: string;
  unit: string;
  quantity: number;
  min_quantity: number;
  notes: string;
  cost?: number;
  yield_factor?: number;
  recipe?: RecipeIngredient[];
  batch_yield?: number;
  created_at?: string;
  updated_at?: string;
}

interface DbMovement {
  id: string;
  item_id: string;
  type: InventoryMovementType;
  quantity: number;
  reason: string;
  responsible?: string;
  created_by: string | null;
  created_at: string;
  reversal_of?: string | null;
}

function toItem(r: DbItem): InventoryItem {
  return {
    id: r.id,
    name: r.name,
    category: r.category ?? '',
    subcategory: r.subcategory ?? '',
    unit: r.unit ?? 'unidad',
    quantity: Number(r.quantity ?? 0),
    minQuantity: Number(r.min_quantity ?? 0),
    notes: r.notes ?? '',
    cost: Number(r.cost ?? 0),
    yieldFactor: Number(r.yield_factor ?? 100),
    recipe: r.recipe ?? [],
    batchYield: Number(r.batch_yield ?? 1),
    createdAt: r.created_at,
    updatedAt: r.updated_at
  };
}

function toItemRow(i: Partial<InventoryItem>): Partial<DbItem> {
  const row: Partial<DbItem> = {};
  if (i.name !== undefined) row.name = i.name;
  if (i.category !== undefined) row.category = i.category;
  if (i.subcategory !== undefined) row.subcategory = i.subcategory;
  if (i.unit !== undefined) row.unit = i.unit;
  if (i.quantity !== undefined) row.quantity = i.quantity;
  if (i.minQuantity !== undefined) row.min_quantity = i.minQuantity;
  if (i.notes !== undefined) row.notes = i.notes;
  if (i.cost !== undefined) row.cost = i.cost;
  if (i.yieldFactor !== undefined) row.yield_factor = i.yieldFactor;
  if (i.recipe !== undefined) row.recipe = i.recipe;
  if (i.batchYield !== undefined) row.batch_yield = i.batchYield;
  return row;
}

function toMovement(r: DbMovement): InventoryMovement {
  return {
    id: r.id,
    itemId: r.item_id,
    type: r.type,
    quantity: Number(r.quantity),
    reason: r.reason ?? '',
    responsible: r.responsible ?? '',
    createdBy: r.created_by,
    createdAt: r.created_at,
    reversalOf: r.reversal_of ?? null
  };
}

/** Suma (o resta) stock en pantalla mientras el servidor confirma. */
const stockEffect = (id: string, addQuantity: number): RowWrite =>
  ({ table: 'inventory_items', type: 'update', row: { id }, addQuantity });

@Injectable({ providedIn: 'root' })
export class InventoryService {
  private itemsSubject = new BehaviorSubject<InventoryItem[]>([]);
  items$ = this.itemsSubject.asObservable();

  private loadedSubject = new BehaviorSubject<boolean>(false);
  loaded$ = this.loadedSubject.asObservable();

  private started = false;

  constructor(
    private realtime: SupabaseRealtimeService,
    private auth: AuthService,
    private outbox: OutboxService
  ) {}

  /** Suscripción realtime perezosa (solo cuando se entra a Inventario). */
  start(): void {
    if (this.started) return;
    this.started = true;
    this.realtime.listenToTable<DbItem & { id: string }>('inventory_items', rows => {
      const items = rows.map(toItem).sort((a, b) => a.name.localeCompare(b.name));
      this.itemsSubject.next(items);
      this.loadedSubject.next(true);
    });
  }

  /** Pasa por la cola de envíos, igual que editar, mover, comprar y producir: si se corta internet queda pendiente. */
  createItem(item: Omit<InventoryItem, 'id'>) {
    return this.outbox.submit(`Ítem nuevo · ${itemLabel(item)}`, [{
      table: 'inventory_items', type: 'insert', row: { id: crypto.randomUUID(), ...toItemRow(item) }, timeColumn: 'created_at'
    }]);
  }

  /** Manda solo lo que cambió: enviado tarde, no pisa el costo que dejó una compra. */
  async updateItem(item: InventoryItem, changes: Partial<InventoryItem>) {
    return this.submitChanges(`Editar · ${itemLabel(item)}`, [{ item, changes }]);
  }

  /** Junta insumos que ya existen en una subcategoría. */
  async groupItems(subcategory: string, category: string, members: { item: InventoryItem; name: string }[]) {
    return this.submitChanges(`Agrupar · ${subcategory}`,
      members.map(({ item, name }) => ({ item, changes: { name, category, subcategory } })));
  }

  private async submitChanges(label: string, edits: { item: InventoryItem; changes: Partial<InventoryItem> }[]) {
    const writes = edits.flatMap(({ item, changes }) => {
      const before = toItemRow(item);
      const changed = Object.entries(toItemRow(changes))
        .filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(before[k as keyof DbItem]));
      return changed.length
        ? [{ table: 'inventory_items' as const, type: 'update' as const, row: { id: item.id, ...Object.fromEntries(changed) } }]
        : [];
    });
    return writes.length ? this.outbox.submit(label, writes) : 'sent';
  }

  async deleteItem(id: string): Promise<void> {
    const { error } = await supabase.from('inventory_items').delete().eq('id', id);
    if (error) throw error;
  }

  /** Entrada o merma; un trigger en Postgres ajusta la cantidad del ítem. */
  addMovement(item: InventoryItem, type: 'entrada' | 'salida', quantity: number, reason: string, responsible = '') {
    return this.submitOp(`${type === 'entrada' ? 'Entrada' : 'Merma'} · ${itemLabel(item)}`, 'movement',
      { item_id: item.id, type, quantity, reason, responsible },
      [stockEffect(item.id, type === 'entrada' ? quantity : -quantity)]);
  }

  /**
   * Entrada de varios insumos de una vez (los sabores que llegaron), todo o nada.
   * `newItems` se crean en el mismo paso, con su cantidad como primera entrada.
   */
  addEntries(group: string, { entries, newItems, reason, paid }: GroupEntry) {
    const created = newItems.map(i => ({ id: i.id, ...toItemRow(i) }));
    return this.submitOp(`Entrada · ${group}`, 'entries',
      { entries: entries.map(e => ({ item_id: e.itemId, quantity: e.quantity })), new_items: created, reason,
        ...(paid && { unit_cost_usd: paid.unitCostUsd, currency: paid.currency, orig_unit_amount: paid.origUnitAmount }) },
      [
        ...created.map((row): RowWrite => ({ table: 'inventory_items', type: 'insert', row, timeColumn: 'created_at' })),
        ...entries.map(e => stockEffect(e.itemId, e.quantity))
      ]);
  }

  /**
   * Deshace una merma cargada por error: entra la misma cantidad enlazada a
   * la original (una sola vez, lo asegura la base) y queda en auditoría.
   * Exige conexión: no pasa por la cola.
   */
  async reverseMerma(m: InventoryMovement): Promise<void> {
    await this.insertMovement({
      item_id: m.itemId, type: 'entrada', quantity: m.quantity, reason: `Deshace merma: ${m.reason || 'sin motivo'}`, reversal_of: m.id
    });
  }

  /** Fija el stock en una cantidad. Exige conexión: enviado tarde pisaría lo que se vendió mientras tanto. */
  async setStock(item: InventoryItem, quantity: number, reason: string): Promise<void> {
    await this.insertMovement({ item_id: item.id, type: 'ajuste', quantity, reason });
  }

  private async insertMovement(row: Partial<DbMovement>): Promise<void> {
    const { error } = await supabase.from('inventory_movements')
      .insert({ ...row, created_by: this.auth.getCurrentUser()?.id ?? null });
    if (error) throw error;
  }

  /** Registra una compra: actualiza costo promedio e ingresa mercancía. */
  registerPurchase(
    item: InventoryItem,
    supplier: string,
    quantity: number,
    unitCostUsd: number,
    currency: 'usd' | 'bs',
    origAmount: number
  ) {
    return this.submitOp(`Compra · ${itemLabel(item)}`, 'purchase',
      { item_id: item.id, supplier, quantity, unit_cost_usd: unitCostUsd, currency, orig_amount: origAmount },
      [stockEffect(item.id, quantity)]);
  }

  /** Produce un lote de una preparación: descuenta ingredientes y suma stock. */
  produceBatch(item: InventoryItem, quantity: number) {
    const byId = new Map(this.itemsSubject.value.map(i => [i.id, i]));
    const lots = quantity / (item.batchYield || 1);
    const used = (item.recipe ?? [])
      .filter(r => r.itemId !== item.id)
      .map(r => stockEffect(r.itemId, -grossQty(r.qty * lots, byId.get(r.itemId))));
    return this.submitOp(`Producción · ${itemLabel(item)}`, 'production',
      { item_id: item.id, quantity }, [...used, stockEffect(item.id, quantity)]);
  }

  private submitOp(label: string, p_kind: InventoryWrite['args']['p_kind'], p_args: Record<string, unknown>, effects: RowWrite[]) {
    return this.outbox.submit(label, [{ type: 'inventory', args: { p_id: crypto.randomUUID(), p_kind, p_args }, effects }]);
  }

  /** Conteo físico: fija el stock de cada insumo contado, todo o nada. Devuelve los que cambiaron. */
  async applyStockCount(counts: { itemId: string; counted: number }[], note = ''): Promise<StockCountChange[]> {
    const { data, error } = await supabase.rpc('apply_stock_count', { p_counts: counts, p_note: note });
    if (error) throw error;
    return (data ?? []) as StockCountChange[];
  }

  async getMovements(itemId?: string, fromDate?: string): Promise<InventoryMovement[]> {
    return cachedQuery(`inventory-movements:${itemId ?? 'all'}:${fromDate ?? ''}`, async () => {
      let q = supabase
        .from('inventory_movements')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(500);
      if (itemId) q = q.eq('item_id', itemId);
      if (fromDate) q = q.gte('created_at', fromDate);
      const { data, error } = await q;
      if (error) throw error;
      return (data as DbMovement[]).map(toMovement);
    });
  }
}

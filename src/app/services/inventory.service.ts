import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { supabase } from '../config/supabase.client';
import { cachedQuery } from '../offline/cached-query';
import { InventoryItem, InventoryMovement, InventoryMovementType, RecipeIngredient, StockCountChange } from '../models/types';
import { SupabaseRealtimeService } from './supabase-realtime.service';
import { AuthService } from './auth.service';

interface DbItem {
  id: string;
  name: string;
  category: string;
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

@Injectable({ providedIn: 'root' })
export class InventoryService {
  private itemsSubject = new BehaviorSubject<InventoryItem[]>([]);
  items$ = this.itemsSubject.asObservable();

  private loadedSubject = new BehaviorSubject<boolean>(false);
  loaded$ = this.loadedSubject.asObservable();

  private started = false;

  constructor(
    private realtime: SupabaseRealtimeService,
    private auth: AuthService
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

  async createItem(item: Omit<InventoryItem, 'id'>): Promise<void> {
    const { error } = await supabase.from('inventory_items').insert(toItemRow(item));
    if (error) throw error;
  }

  async updateItem(id: string, changes: Partial<InventoryItem>): Promise<void> {
    const { error } = await supabase.from('inventory_items').update(toItemRow(changes)).eq('id', id);
    if (error) throw error;
  }

  async deleteItem(id: string): Promise<void> {
    const { error } = await supabase.from('inventory_items').delete().eq('id', id);
    if (error) throw error;
  }

  /** Registra un movimiento; un trigger en Postgres ajusta la cantidad del ítem. */
  async addMovement(
    itemId: string,
    type: InventoryMovementType,
    quantity: number,
    reason: string,
    responsible = '',
    reversalOf: string | null = null
  ): Promise<void> {
    const uid = this.auth.getCurrentUser()?.id ?? null;
    const { error } = await supabase
      .from('inventory_movements')
      .insert({ item_id: itemId, type, quantity, reason, responsible, created_by: uid, ...(reversalOf ? { reversal_of: reversalOf } : {}) });
    if (error) throw error;
  }

  /**
   * Deshace una merma cargada por error: entra la misma cantidad enlazada a
   * la original (una sola vez, lo asegura la base) y queda en auditoría.
   */
  reverseMerma(m: InventoryMovement): Promise<void> {
    return this.addMovement(m.itemId, 'entrada', m.quantity, `Deshace merma: ${m.reason || 'sin motivo'}`, '', m.id);
  }

  /** Registra una compra (actualiza costo promedio + ingresa mercancía) vía RPC. */
  async registerPurchase(
    itemId: string,
    supplier: string,
    quantity: number,
    unitCostUsd: number,
    currency: 'usd' | 'bs',
    origAmount: number
  ): Promise<void> {
    const { error } = await supabase.rpc('register_purchase', {
      p_item_id: itemId,
      p_supplier: supplier,
      p_quantity: quantity,
      p_unit_cost_usd: unitCostUsd,
      p_currency: currency,
      p_orig_amount: origAmount
    });
    if (error) throw error;
  }

  /** Produce un lote de una preparación vía RPC: descuenta ingredientes, suma stock y devuelve el costo unitario. */
  async produceBatch(itemId: string, quantity: number): Promise<number> {
    const { data, error } = await supabase.rpc('produce_batch', { p_item_id: itemId, p_quantity: quantity });
    if (error) throw error;
    return Number(data ?? 0);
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

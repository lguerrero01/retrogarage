import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { supabase } from '../config/supabase.client';
import { RestaurantTable, TableStatus, TableShape } from '../models/types';
import { SupabaseRealtimeService } from './supabase-realtime.service';

interface DbTable {
  id: string;
  label: string;
  zone: string;
  capacity: number;
  pos_x: number;
  pos_y: number;
  shape: TableShape;
  status: TableStatus;
  merged_into: string | null;
  sort_order: number;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

function toTable(r: DbTable): RestaurantTable {
  return {
    id: r.id,
    label: r.label,
    zone: r.zone ?? '',
    capacity: Number(r.capacity ?? 4),
    posX: Number(r.pos_x ?? 0),
    posY: Number(r.pos_y ?? 0),
    shape: r.shape ?? 'square',
    status: r.status ?? 'free',
    mergedInto: r.merged_into ?? null,
    sortOrder: Number(r.sort_order ?? 0),
    isActive: r.is_active ?? true,
    createdAt: r.created_at,
    updatedAt: r.updated_at
  };
}

function toRow(t: Partial<RestaurantTable>): Partial<DbTable> {
  const row: Partial<DbTable> = {};
  if (t.label !== undefined) row.label = t.label;
  if (t.zone !== undefined) row.zone = t.zone;
  if (t.capacity !== undefined) row.capacity = t.capacity;
  if (t.posX !== undefined) row.pos_x = t.posX;
  if (t.posY !== undefined) row.pos_y = t.posY;
  if (t.shape !== undefined) row.shape = t.shape;
  if (t.status !== undefined) row.status = t.status;
  if (t.mergedInto !== undefined) row.merged_into = t.mergedInto;
  if (t.sortOrder !== undefined) row.sort_order = t.sortOrder;
  if (t.isActive !== undefined) row.is_active = t.isActive;
  return row;
}

@Injectable({ providedIn: 'root' })
export class TableService {
  private tablesSubject = new BehaviorSubject<RestaurantTable[]>([]);
  tables$ = this.tablesSubject.asObservable();

  private loadedSubject = new BehaviorSubject<boolean>(false);
  loaded$ = this.loadedSubject.asObservable();

  private started = false;

  constructor(private realtime: SupabaseRealtimeService) {}

  /** Suscripción realtime perezosa (solo al entrar al mapa de mesas). */
  start(): void {
    if (this.started) return;
    this.started = true;
    this.realtime.listenToTable<DbTable>('restaurant_tables', rows => {
      const tables = rows
        .map(toTable)
        .filter(t => t.isActive)
        .sort((a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label));
      this.tablesSubject.next(tables);
      this.loadedSubject.next(true);
    });
  }

  getCurrent(): RestaurantTable[] {
    return this.tablesSubject.value;
  }

  async setStatus(id: string, status: TableStatus): Promise<void> {
    const { error } = await supabase.from('restaurant_tables').update({ status }).eq('id', id);
    if (error) throw error;
  }

  async createTable(table: Partial<RestaurantTable>): Promise<void> {
    const nextOrder = (this.tablesSubject.value.at(-1)?.sortOrder ?? 0) + 1;
    const { error } = await supabase
      .from('restaurant_tables')
      .insert(toRow({ sortOrder: nextOrder, ...table }));
    if (error) throw error;
  }

  async updateTable(id: string, changes: Partial<RestaurantTable>): Promise<void> {
    const { error } = await supabase.from('restaurant_tables').update(toRow(changes)).eq('id', id);
    if (error) throw error;
  }

  /** Baja lógica: se marca inactiva para no perder historial. */
  async deactivateTable(id: string): Promise<void> {
    const { error } = await supabase.from('restaurant_tables').update({ is_active: false }).eq('id', id);
    if (error) throw error;
  }
}

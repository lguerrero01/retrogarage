import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { supabase } from '../config/supabase.client';
import { TableSession, TableSessionStatus, ActiveSessionContext, RestaurantTable, Order, Payment } from '../models/types';
import { SupabaseRealtimeService } from './supabase-realtime.service';
import { AuthService } from './auth.service';
import { TableService } from './table.service';
import { AppService } from './app.service';
import { OutboxService, OutboxWrite, RowWrite } from './outbox.service';

interface DbSession {
  id: string;
  table_id: string | null;
  waiter_id: string | null;
  status: TableSessionStatus;
  guest_count: number;
  customer_name: string;
  total: number;
  opened_at: string;
  closed_at: string | null;
}

function toSession(r: DbSession): TableSession {
  return {
    id: r.id,
    tableId: r.table_id,
    waiterId: r.waiter_id,
    status: r.status,
    guestCount: Number(r.guest_count ?? 1),
    customerName: r.customer_name ?? '',
    total: Number(r.total ?? 0),
    openedAt: r.opened_at,
    closedAt: r.closed_at
  };
}

const ACTIVE_KEY = 'rg-active-session';

@Injectable({ providedIn: 'root' })
export class SessionService {
  /** Sesiones vivas (open / bill), indexadas para el mapa de mesas. */
  private sessionsSubject = new BehaviorSubject<TableSession[]>([]);
  sessions$ = this.sessionsSubject.asObservable();

  /** Sesión sobre la que el mesero está tomando pedido ahora mismo. */
  private activeSubject = new BehaviorSubject<ActiveSessionContext | null>(this.loadActive());
  active$ = this.activeSubject.asObservable();

  private started = false;

  constructor(
    private realtime: SupabaseRealtimeService,
    private auth: AuthService,
    private tables: TableService,
    private app: AppService,
    private outbox: OutboxService
  ) {
    this.outbox.remapped$.subscribe(({ from, to }) => {
      const active = this.activeSubject.value;
      if (active?.sessionId === from) this.setActive({ ...active, sessionId: to });
    });
  }

  start(): void {
    if (this.started) return;
    this.started = true;
    this.realtime.listenToTable<DbSession>('table_sessions', rows => {
      const live = rows.map(toSession).filter(s => s.status !== 'closed');
      this.sessionsSubject.next(live);
    });
  }

  getSessions(): TableSession[] {
    return this.sessionsSubject.value;
  }

  sessionForTable(tableId: string): TableSession | undefined {
    return this.sessionsSubject.value.find(s => s.tableId === tableId);
  }

  getSessionById(id: string): TableSession | undefined {
    return this.sessionsSubject.value.find(s => s.id === id);
  }

  getActive(): ActiveSessionContext | null {
    return this.activeSubject.value;
  }

  setActive(ctx: ActiveSessionContext | null): void {
    this.activeSubject.next(ctx);
    if (ctx) localStorage.setItem(ACTIVE_KEY, JSON.stringify(ctx));
    else localStorage.removeItem(ACTIVE_KEY);
  }

  clearActive(): void {
    this.setActive(null);
  }

  /** Abre una cuenta en una mesa libre y la deja como sesión activa. Funciona sin internet (cola de envíos). */
  async openSession(table: RestaurantTable, guestCount: number, customerName: string): Promise<TableSession> {
    const waiterId = this.auth.getCurrentUser()?.id ?? null;
    const row = {
      id: crypto.randomUUID() as string,
      table_id: table.id,
      waiter_id: waiterId,
      status: 'open' as const,
      guest_count: guestCount || 1,
      customer_name: customerName ?? ''
    };
    await this.outbox.submit(`Abrir ${table.label}`, [
      { table: 'table_sessions', type: 'insert', row, timeColumn: 'opened_at' },
      { table: 'restaurant_tables', type: 'update', row: { id: table.id, status: 'occupied' }, fromStatus: ['free', 'dirty'] }
    ]);

    const session = toSession({ ...row, total: 0, opened_at: new Date().toISOString(), closed_at: null });
    this.setActive({
      sessionId: session.id,
      tableId: table.id,
      tableLabel: table.label,
      customerName: session.customerName
    });
    return session;
  }

  /** Devuelve la sesión abierta de una mesa o crea una nueva (sin fijarla como activa). */
  async ensureSession(table: RestaurantTable): Promise<TableSession> {
    const existing = this.sessionForTable(table.id);
    if (existing) return existing;
    const waiterId = this.auth.getCurrentUser()?.id ?? null;
    const { data, error } = await supabase
      .from('table_sessions')
      .insert({ table_id: table.id, waiter_id: waiterId, status: 'open', guest_count: 1, customer_name: '' })
      .select()
      .single();
    if (error) throw error;
    await this.tables.setStatus(table.id, 'occupied');
    return toSession(data as DbSession);
  }

  /** Mueve una ronda (orden) a otra mesa; cierra la mesa de origen si queda vacía. */
  async moveOrder(order: Order, targetTable: RestaurantTable): Promise<void> {
    const target = await this.ensureSession(targetTable);
    const tableNum = parseInt((targetTable.label || '').replace(/\D/g, ''), 10) || 0;

    const { error } = await supabase
      .from('orders')
      .update({ session_id: target.id, table_id: targetTable.id, table_number: tableNum })
      .eq('id', order.id);
    if (error) throw error;

    // Si la mesa de origen se queda sin rondas, ciérrala y libérala.
    const srcSessionId = order.sessionId;
    const srcTableId = order.tableId;
    if (srcSessionId && srcSessionId !== target.id) {
      const remaining = this.app.getCurrentOrders()
        .filter(o => o.sessionId === srcSessionId && o.id !== order.id);
      if (!remaining.length) {
        await supabase
          .from('table_sessions')
          .update({ status: 'closed', closed_at: new Date().toISOString() })
          .eq('id', srcSessionId);
        if (srcTableId) await this.tables.setStatus(srcTableId, 'free');
        if (this.activeSubject.value?.sessionId === srcSessionId) this.clearActive();
      }
    }
  }

  /** Une una mesa secundaria a la cuenta de una principal (grupo grande). */
  async mergeTables(primary: RestaurantTable, secondary: RestaurantTable): Promise<void> {
    const session = await this.ensureSession(primary);
    const tableNum = parseInt((primary.label || '').replace(/\D/g, ''), 10) || 0;

    // Traer las órdenes de la secundaria a la cuenta principal
    const secOrders = this.app.getCurrentOrders().filter(o => o.tableId === secondary.id);
    for (const o of secOrders) {
      const { error } = await supabase
        .from('orders')
        .update({ session_id: session.id, table_id: primary.id, table_number: tableNum })
        .eq('id', o.id);
      if (error) throw error;
    }

    // Cerrar la sesión propia de la secundaria si tenía
    const secSession = this.sessionForTable(secondary.id);
    if (secSession && secSession.id !== session.id) {
      await supabase
        .from('table_sessions')
        .update({ status: 'closed', closed_at: new Date().toISOString() })
        .eq('id', secSession.id);
    }

    // Marcar la secundaria como unida
    await this.tables.updateTable(secondary.id, { mergedInto: primary.id, status: 'occupied' });
    await this.tables.setStatus(primary.id, 'occupied');
  }

  /** Anula una ronda ya enviada, exigiendo motivo (queda en el log de auditoría). */
  async voidOrder(orderId: string, reason: string): Promise<void> {
    const { error } = await supabase.rpc('void_order', { p_order_id: orderId, p_reason: reason });
    if (error) throw error;
  }

  /** Separa una mesa unida (la libera; las órdenes quedan en la principal). */
  async unmergeTable(secondary: RestaurantTable): Promise<void> {
    await this.tables.updateTable(secondary.id, { mergedInto: null, status: 'free' });
  }

  /** Marca la cuenta como "esperando pago" (mesa en amarillo). */
  async requestBill(session: TableSession): Promise<void> {
    const writes: OutboxWrite[] = [
      { table: 'table_sessions', type: 'update', row: { id: session.id, status: 'bill' }, fromStatus: ['open'] }
    ];
    if (session.tableId) {
      writes.push({ table: 'restaurant_tables', type: 'update', row: { id: session.tableId, status: 'bill' }, fromStatus: ['free', 'occupied'] });
    }
    await this.outbox.submit('Pedir la cuenta', writes);
  }

  /**
   * Cobra la cuenta: guarda el cobro, archiva sus pedidos, la cierra y deja la
   * mesa "por limpiar", todo o nada en el servidor (RPC settle_session).
   * canWait: este equipo puede dejar el cobro en espera si no hay internet; a
   * fiado nunca, porque el límite del cliente se comprueba en el servidor.
   */
  async settle(session: TableSession, orders: Order[], payment: Payment, canWait: boolean) {
    const { tableLabel, subtotal, discount, discountReason, tip, total, exchangeRate, methods } = payment;
    const isCredit = methods.some(m => m.method === 'credit');
    const effects: RowWrite[] = [
      ...orders.map((o): RowWrite => ({ table: 'orders', type: 'delete', row: { id: o.id, session_id: session.id } })),
      { table: 'table_sessions', type: 'update', row: { id: session.id, status: 'closed' } }
    ];
    if (session.tableId) effects.push({ table: 'restaurant_tables', type: 'update', row: { id: session.tableId, status: 'dirty' } });

    const result = await this.outbox.submit(`${isCredit ? 'Fiado' : 'Cobro'} · ${tableLabel} · $${total.toFixed(2)}`, [{
      type: 'settle',
      args: {
        p_id: crypto.randomUUID(),
        p_session_id: session.id,
        p_order_ids: orders.map(o => o.id),
        p_payment: { table_label: tableLabel, subtotal, discount, discount_reason: discountReason, tip, exchange_rate: exchangeRate, methods }
      },
      effects
    }], canWait && !isCredit);
    if (this.activeSubject.value?.sessionId === session.id) this.clearActive();
    return result;
  }

  /**
   * Cierra la cuenta: completa (archiva) las órdenes activas de la sesión,
   * guarda el total y deja la mesa "por limpiar".
   */
  async closeSession(session: TableSession): Promise<void> {
    const active = this.app.getCurrentOrders().filter(o => o.sessionId === session.id);
    const total = active.reduce((sum, o) => sum + o.total, 0);

    for (const o of active) {
      this.app.updateOrderStatus(o.id, 'completed');
    }

    const { error } = await supabase
      .from('table_sessions')
      .update({ status: 'closed', closed_at: new Date().toISOString(), total })
      .eq('id', session.id);
    if (error) throw error;

    if (session.tableId) await this.tables.setStatus(session.tableId, 'dirty');
    if (this.activeSubject.value?.sessionId === session.id) this.clearActive();
  }

  /** Órdenes activas (no archivadas) que pertenecen a una sesión. */
  ordersForSession(sessionId: string, orders: Order[]): Order[] {
    return orders
      .filter(o => o.sessionId === sessionId)
      .sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
  }

  private loadActive(): ActiveSessionContext | null {
    try {
      const raw = localStorage.getItem(ACTIVE_KEY);
      return raw ? JSON.parse(raw) as ActiveSessionContext : null;
    } catch {
      return null;
    }
  }
}

import { Injectable } from '@angular/core';
import { supabase } from '../config/supabase.client';
import { cachedQuery } from '../offline/cached-query';
import { PaymentEntry, RecipeIngredient, recipeCost } from '../models/types';
import { dayKey, startOfDay } from '../utils/date';
import { UserAdminService } from './user-admin.service';

export interface DayPoint { date: string; label: string; sales: number; orders: number; }
export interface ProductRow { id: string; name: string; qty: number; revenue: number; cost: number; margin: number | null; }
export interface NamedAmount { key: string; amount: number; count: number; }
export interface WaiterRow { name: string; sales: number; tables: number; avgTicket: number; tips: number; }

export interface SalesReport {
  sales: number;           // USD, ventas netas (pedidos - descuentos), sin propinas
  discounts: number;       // descuentos aplicados en cobros de mesa
  orders: number;
  avgTicket: number;
  tips: number;
  margin: number | null;   // % sobre productos con receta; null si ninguno tiene
  cost: number;            // USD, costo de lo vendido (solo productos con receta)
  grossProfit: number;     // USD, ingreso - costo de esos mismos productos
  costedShare: number;     // % de las ventas que tienen receta (cobertura del margen)
  byDay: DayPoint[];
  maxDay: number;
  byHour: number[];        // 24 posiciones, ventas USD
  maxHour: number;
  products: ProductRow[];  // ordenados por ingreso
  byType: NamedAmount[];
  byMethod: NamedAmount[];
  byWaiter: WaiterRow[];   // cobros de mesa por mesero de la mesa, ordenados por venta
}

const DAY_MS = 86_400_000;
const PAGE = 1000;              // tope de filas por request de PostgREST
const COST_TTL_MS = 5 * 60_000; // recetas y costos cambian poco

const ORDER_COLS = 'id, total, items, order_type, created_at';

/**
 * Reportes de ventas para el admin, calculados en el cliente (el admin ya lee
 * todo por RLS). Una venta cuenta el día en que se cerró (archived_at; si aún
 * no se archivó, su último updated_at), no cuando se abrió: una mesa puede
 * quedar abierta horas.
 */
@Injectable({ providedIn: 'root' })
export class ReportService {
  // Se cachea la promesa (no el resultado) para que dos build() en paralelo compartan el fetch.
  private costCache?: { at: number; byProduct: Promise<Map<string, number>> };
  private staffCache?: { at: number; names: Promise<Map<string, string>> };

  constructor(private users: UserAdminService) {}

  /**
   * from/to: cualquier hora de esos días locales; el rango incluye ambos.
   * `waiters: false` salta el desglose por mesero (p. ej. el período de comparación).
   */
  build(from: Date, to: Date, opts: { waiters?: boolean } = {}): Promise<SalesReport> {
    const key = `report:${dayKey(from)}:${dayKey(to)}:${opts.waiters === false ? 'basic' : 'full'}`;
    return cachedQuery(key, () => this.compute(from, to, opts));
  }

  private async compute(from: Date, to: Date, opts: { waiters?: boolean }): Promise<SalesReport> {
    const start = startOfDay(from);
    const end = new Date(startOfDay(to).getTime() + DAY_MS);
    const s = start.toISOString(), e = end.toISOString();

    const [hist, live, pays, unitCost] = await Promise.all([
      fetchAll(r => supabase.from('orders_history').select(ORDER_COLS + ', archived_at')
        .gte('archived_at', s).lt('archived_at', e).neq('status', 'cancelled').order('id').range(r[0], r[1])),
      fetchAll(r => supabase.from('orders').select(ORDER_COLS + ', updated_at')
        .gte('updated_at', s).lt('updated_at', e).eq('status', 'completed').order('id').range(r[0], r[1])),
      fetchAll(r => supabase.from('payments').select('*')
        .gte('created_at', s).lt('created_at', e).order('id').range(r[0], r[1])),
      this.unitCosts(),
    ]);

    const days = new Map<string, DayPoint>();
    for (let t = start.getTime(); t < end.getTime(); t += DAY_MS) {
      const d = new Date(t);
      days.set(dayKey(d), { date: dayKey(d), label: d.toLocaleDateString('es', { day: 'numeric', month: 'short' }), sales: 0, orders: 0 });
    }
    const byHour = new Array(24).fill(0);
    const products = new Map<string, ProductRow & { costed: boolean }>();
    const types = new Map<string, NamedAmount>();
    let gross = 0, cost = 0, costedRevenue = 0, count = 0;

    // Un pedido puede estar en las dos tablas un instante (mientras se archiva).
    const seen = new Set<string>();
    for (const o of [...hist, ...live]) {
      if (seen.has(o.id)) continue;
      seen.add(o.id); count++;
      const total = Number(o.total) || 0;
      const closedAt = new Date(o.archived_at ?? o.updated_at ?? o.created_at);
      gross += total;
      const day = days.get(dayKey(closedAt));
      if (day) { day.sales += total; day.orders++; }
      byHour[closedAt.getHours()] += total;
      bump(types, o.order_type ?? 'dine-in-staff', total);

      for (const it of (o.items ?? []) as { id: string; name: string; price: number; quantity: number }[]) {
        const qty = it.quantity || 0;
        const revenue = (Number(it.price) || 0) * qty;
        const uc = unitCost.get(it.id);
        const row = products.get(it.id) ?? { id: it.id, name: it.name, qty: 0, revenue: 0, cost: 0, margin: null, costed: uc !== undefined };
        row.qty += qty;
        row.revenue += revenue;
        if (uc !== undefined) { row.cost += uc * qty; cost += uc * qty; costedRevenue += revenue; }
        products.set(it.id, row);
      }
    }

    const methods = new Map<string, NamedAmount>();
    let tips = 0, discounts = 0;
    for (const p of pays) {
      tips += Number(p.tip) || 0;
      discounts += Number(p.discount) || 0;
      for (const m of (p.methods ?? []) as PaymentEntry[]) bump(methods, m.method, Number(m.amountUsd) || 0);
    }

    const sales = gross - discounts;
    const byDay = [...days.values()];
    return {
      sales, discounts, orders: count, avgTicket: count ? sales / count : 0, tips,
      margin: marginPct(costedRevenue, cost),
      cost, grossProfit: costedRevenue - cost,
      costedShare: gross > 0 ? (costedRevenue / gross) * 100 : 0,
      byDay, maxDay: Math.max(0, ...byDay.map(d => d.sales)),
      byHour, maxHour: Math.max(0, ...byHour),
      products: [...products.values()]
        .map(({ costed, ...p }) => ({ ...p, margin: costed ? marginPct(p.revenue, p.cost) : null }))
        .sort((a, b) => b.revenue - a.revenue),
      byType: sortDesc(types),
      byMethod: sortDesc(methods),
      byWaiter: opts.waiters === false ? [] : await this.byWaiter(pays),
    };
  }

  /** Cobros de mesa por el mesero de la mesa (sesión); si no hay sesión, quien cobró. */
  private async byWaiter(pays: any[]): Promise<WaiterRow[]> {
    const ids = [...new Set(pays.map(p => p.session_id).filter(Boolean))] as string[];
    const [sessions, names] = await Promise.all([
      Promise.all(chunks(ids, 100).map(async part => {
        const { data, error } = await supabase.from('table_sessions').select('id, waiter_id').in('id', part);
        if (error) throw error;
        return data ?? [];
      })).then(r => new Map<string, string>(r.flat().map(x => [x.id, x.waiter_id]))),
      this.staffNames(),
    ]);
    const rows = new Map<string, WaiterRow>();
    for (const p of pays) {
      const wid = sessions.get(p.session_id);
      const key = wid ?? `name:${p.waiter_name ?? ''}`;   // por id: dos homónimos no se mezclan
      const w = rows.get(key) ?? { name: (wid && names.get(wid)) || p.waiter_name || 'Sin mesero', sales: 0, tables: 0, avgTicket: 0, tips: 0 };
      w.sales += (Number(p.subtotal) || 0) - (Number(p.discount) || 0);
      w.tables++;
      w.tips += Number(p.tip) || 0;
      rows.set(key, w);
    }
    return [...rows.values()]
      .map(w => ({ ...w, avgTicket: w.tables ? w.sales / w.tables : 0 }))
      .sort((a, b) => b.sales - a.sales);
  }

  /** Nombre de cada usuario (RPC admin_list_users, cacheado unos minutos). */
  private staffNames(): Promise<Map<string, string>> {
    if (!this.staffCache || Date.now() - this.staffCache.at >= COST_TTL_MS) {
      const names = this.users.list().then(us => new Map(us.map(u => [u.id, u.name])));
      names.catch(() => (this.staffCache = undefined));
      this.staffCache = { at: Date.now(), names };
    }
    return this.staffCache.names;
  }

  /** Costo por unidad de cada producto con receta (cacheado unos minutos). */
  private unitCosts(): Promise<Map<string, number>> {
    if (!this.costCache || Date.now() - this.costCache.at >= COST_TTL_MS) {
      const byProduct = this.fetchUnitCosts();
      byProduct.catch(() => (this.costCache = undefined));
      this.costCache = { at: Date.now(), byProduct };
    }
    return this.costCache.byProduct;
  }

  private async fetchUnitCosts(): Promise<Map<string, number>> {
    const [prods, inv] = await Promise.all([
      supabase.from('products').select('id, recipe'),
      supabase.from('inventory_items').select('id, cost, yield_factor'),
    ]);
    if (prods.error) throw prods.error;
    if (inv.error) throw inv.error;
    const items = new Map((inv.data ?? []).map(i => [i.id, { cost: Number(i.cost), yieldFactor: Number(i.yield_factor) }]));
    const byProduct = new Map<string, number>();
    for (const p of (prods.data ?? []) as { id: string; recipe: RecipeIngredient[] | null }[]) {
      if (p.recipe?.length) byProduct.set(p.id, recipeCost(p.recipe, items));
    }
    return byProduct;
  }
}

/** Trae todas las filas paginando de a PAGE (PostgREST corta en max-rows sin avisar). */
async function fetchAll(q: (range: [number, number]) => PromiseLike<{ data: any[] | null; error: any }>): Promise<any[]> {
  const out: any[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await q([from, from + PAGE - 1]);
    if (error) throw error;
    out.push(...(data ?? []));
    if (!data || data.length < PAGE) return out;
  }
}

function chunks<T>(xs: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < xs.length; i += n) out.push(xs.slice(i, i + n));
  return out;
}

function marginPct(revenue: number, cost: number): number | null { return revenue > 0 ? (1 - cost / revenue) * 100 : null; }
function bump(m: Map<string, NamedAmount>, key: string, amount: number) {
  const r = m.get(key) ?? { key, amount: 0, count: 0 };
  r.amount += amount; r.count++; m.set(key, r);
}
function sortDesc(m: Map<string, NamedAmount>) { return [...m.values()].sort((a, b) => b.amount - a.amount); }

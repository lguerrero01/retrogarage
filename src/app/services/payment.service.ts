import { Injectable } from '@angular/core';
import { supabase } from '../config/supabase.client';
import { Payment } from '../models/types';
import { AuthService } from './auth.service';

@Injectable({ providedIn: 'root' })
export class PaymentService {
  constructor(private auth: AuthService) {}

  /** Registra un cobro (pagos mixtos + propina). */
  async record(p: Payment): Promise<void> {
    const u = this.auth.getCurrentUser();
    const { error } = await supabase.from('payments').insert({
      session_id: p.sessionId,
      table_label: p.tableLabel,
      waiter_id: u?.id ?? null,
      waiter_name: p.waiterName || u?.name || '',
      subtotal: p.subtotal,
      discount: p.discount ?? 0,
      discount_reason: p.discountReason ?? '',
      tip: p.tip,
      total: p.total,
      exchange_rate: p.exchangeRate,
      methods: p.methods
    });
    if (error) throw error;
  }

  /** Cobros del día (admin: todos; mesero: los suyos por RLS). */
  async getForDate(date: string): Promise<Payment[]> {
    const start = `${date}T00:00:00.000Z`;
    const end = `${date}T23:59:59.999Z`;
    const { data, error } = await supabase
      .from('payments')
      .select('*')
      .gte('created_at', start)
      .lte('created_at', end)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data as any[]).map(r => ({
      id: r.id,
      sessionId: r.session_id,
      tableLabel: r.table_label,
      waiterName: r.waiter_name,
      subtotal: Number(r.subtotal),
      discount: Number(r.discount ?? 0),
      discountReason: r.discount_reason ?? '',
      tip: Number(r.tip),
      total: Number(r.total),
      exchangeRate: Number(r.exchange_rate),
      methods: r.methods ?? [],
      createdAt: r.created_at
    }));
  }
}

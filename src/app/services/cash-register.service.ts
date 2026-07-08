import { Injectable } from '@angular/core';
import { supabase } from '../config/supabase.client';
import { CashRegister, CashMovement, CashReport } from '../models/types';
import { AuthService } from './auth.service';

function toRegister(r: any): CashRegister {
  return {
    id: r.id,
    cashierId: r.cashier_id,
    cashierName: r.cashier_name ?? '',
    baseAmount: Number(r.base_amount ?? 0),
    status: r.status,
    openedAt: r.opened_at,
    closedAt: r.closed_at,
    countedUsd: Number(r.counted_usd ?? 0),
    countedBs: Number(r.counted_bs ?? 0),
    countedPos: Number(r.counted_pos ?? 0),
    exchangeRate: Number(r.exchange_rate ?? 0),
    expectedCash: Number(r.expected_cash ?? 0),
    countedCash: Number(r.counted_cash ?? 0),
    differential: Number(r.differential ?? 0)
  };
}

@Injectable({ providedIn: 'root' })
export class CashRegisterService {
  constructor(private auth: AuthService) {}

  async openRegister(base: number, rate: number): Promise<string> {
    const { data, error } = await supabase.rpc('open_cash_register', { p_base: base, p_rate: rate });
    if (error) throw error;
    return data as string;
  }

  /** Caja abierta del cajero actual (si hay). */
  async getActive(): Promise<CashRegister | null> {
    const uid = this.auth.getCurrentUser()?.id;
    if (!uid) return null;
    const { data, error } = await supabase
      .from('cash_registers')
      .select('*')
      .eq('cashier_id', uid)
      .eq('status', 'open')
      .maybeSingle();
    if (error) throw error;
    return data ? toRegister(data) : null;
  }

  async addMovement(registerId: string, type: 'in' | 'out', amount: number, reason: string): Promise<void> {
    const uid = this.auth.getCurrentUser()?.id ?? null;
    const { error } = await supabase
      .from('cash_movements')
      .insert({ register_id: registerId, type, amount, reason, created_by: uid });
    if (error) throw error;
  }

  async getMovements(registerId: string): Promise<CashMovement[]> {
    const { data, error } = await supabase
      .from('cash_movements')
      .select('*')
      .eq('register_id', registerId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data as any[]).map(m => ({
      id: m.id, registerId: m.register_id, type: m.type, amount: Number(m.amount), reason: m.reason, createdAt: m.created_at
    }));
  }

  async closeRegister(id: string, countedUsd: number, countedBs: number, countedPos: number, rate: number): Promise<void> {
    const { error } = await supabase.rpc('close_cash_register', {
      p_id: id, p_counted_usd: countedUsd, p_counted_bs: countedBs, p_counted_pos: countedPos, p_rate: rate
    });
    if (error) throw error;
  }

  /** Turnos (para reportes Z). Admin ve todos; cajero ve los suyos por RLS. */
  async getRegisters(limit = 50): Promise<CashRegister[]> {
    const { data, error } = await supabase
      .from('cash_registers')
      .select('*')
      .order('opened_at', { ascending: false })
      .limit(limit);
    if (error) throw error;
    return (data as any[]).map(toRegister);
  }

  /** Reporte de corte X (caja abierta) o Z (cerrada) con desglose por método. */
  async getReport(id: string): Promise<CashReport> {
    const { data, error } = await supabase.rpc('cash_register_report', { p_id: id });
    if (error) throw error;
    return data as CashReport;
  }
}

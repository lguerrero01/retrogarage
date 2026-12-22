import { Injectable } from '@angular/core';
import { supabase } from '../config/supabase.client';
import { cachedQuery } from '../offline/cached-query';
import { CreditCustomer, CreditTransaction } from '../models/types';

function toCustomer(r: any): CreditCustomer {
  return {
    id: r.id,
    name: r.name ?? '',
    phone: r.phone ?? '',
    creditLimit: Number(r.credit_limit ?? 0),
    balance: Number(r.balance ?? 0),
    createdAt: r.created_at
  };
}

function toTransaction(r: any): CreditTransaction {
  return {
    id: r.id, customerId: r.customer_id, type: r.type, amount: Number(r.amount ?? 0),
    note: r.note ?? '', reversalOf: r.reversal_of ?? null, createdAt: r.created_at
  };
}

@Injectable({ providedIn: 'root' })
export class CreditService {
  async list(): Promise<CreditCustomer[]> {
    return cachedQuery('credit-customers', async () => {
      const { data, error } = await supabase
        .from('credit_customers')
        .select('*')
        .order('name');
      if (error) throw error;
      return (data as any[]).map(toCustomer);
    });
  }

  async create(name: string, phone: string, creditLimit: number): Promise<CreditCustomer> {
    const { data, error } = await supabase
      .from('credit_customers')
      .insert({ name, phone, credit_limit: creditLimit })
      .select()
      .single();
    if (error) throw error;
    return toCustomer(data);
  }

  async update(id: string, changes: Partial<{ name: string; phone: string; creditLimit: number }>): Promise<void> {
    const row: any = {};
    if (changes.name !== undefined) row.name = changes.name;
    if (changes.phone !== undefined) row.phone = changes.phone;
    if (changes.creditLimit !== undefined) row.credit_limit = changes.creditLimit;
    const { error } = await supabase.from('credit_customers').update(row).eq('id', id);
    if (error) throw error;
  }

  /** Elimina un cliente sin deuda (RPC: valida saldo 0 y deja auditoría). */
  async remove(id: string): Promise<void> {
    const { error } = await supabase.rpc('delete_credit_customer', { p_customer_id: id });
    if (error) throw error;
  }

  async transactions(customerId: string): Promise<CreditTransaction[]> {
    return cachedQuery(`credit-transactions:${customerId}`, async () => {
      const { data, error } = await supabase
        .from('credit_transactions')
        .select('id, customer_id, type, amount, note, reversal_of, created_at')
        .eq('customer_id', customerId)
        .order('created_at', { ascending: false })
        .limit(200);
      if (error) throw error;
      return (data as any[]).map(toTransaction);
    });
  }

  /** Anula un cargo o abono: revierte el saldo y queda en auditoría con el motivo. */
  async reverse(txId: string, reason: string): Promise<void> {
    const { error } = await supabase.rpc('reverse_credit_transaction', { p_tx_id: txId, p_reason: reason });
    if (error) throw error;
  }

  /** Carga a la cuenta (fiado). */
  async charge(customerId: string, amount: number, note: string, sessionId: string | null): Promise<void> {
    const { error } = await supabase.rpc('charge_to_account', {
      p_customer_id: customerId, p_amount: amount, p_note: note, p_session_id: sessionId
    });
    if (error) throw error;
  }

  /** Abono del cliente. */
  async pay(customerId: string, amount: number, note: string): Promise<void> {
    const { error } = await supabase.rpc('register_credit_payment', {
      p_customer_id: customerId, p_amount: amount, p_note: note
    });
    if (error) throw error;
  }
}

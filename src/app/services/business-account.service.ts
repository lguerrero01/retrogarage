import { Injectable } from '@angular/core';
import { supabase } from '../config/supabase.client';
import { cachedQuery } from '../offline/cached-query';
import { BusinessAccount, AccountKind, AccountCurrency } from '../models/types';

function toAccount(r: any): BusinessAccount {
  return {
    id: r.id,
    name: r.name ?? '',
    kind: r.kind,
    currency: r.currency,
    balance: Number(r.balance ?? 0),
    active: r.active ?? true,
    createdAt: r.created_at
  };
}

@Injectable({ providedIn: 'root' })
export class BusinessAccountService {
  async list(): Promise<BusinessAccount[]> {
    return cachedQuery('business-accounts', async () => {
      const { data, error } = await supabase
        .from('business_accounts')
        .select('*')
        .order('created_at');
      if (error) throw error;
      return (data as any[]).map(toAccount);
    });
  }

  async create(name: string, kind: AccountKind, currency: AccountCurrency, opening: number): Promise<BusinessAccount> {
    const { data, error } = await supabase
      .from('business_accounts')
      .insert({ name, kind, currency, balance: opening })
      .select()
      .single();
    if (error) throw error;
    return toAccount(data);
  }

  /** Solo nombre y tipo: el saldo cambia por movimientos y la moneda queda fija por el historial. */
  async update(id: string, name: string, kind: AccountKind): Promise<void> {
    const { error } = await supabase.from('business_accounts').update({ name, kind }).eq('id', id);
    if (error) throw error;
  }

  /** Borra la cuenta y, en cascada, sus movimientos. */
  async remove(id: string): Promise<void> {
    const { error } = await supabase.from('business_accounts').delete().eq('id', id);
    if (error) throw error;
  }

  /** Depósito / retiro / gasto sobre una cuenta. */
  async move(accountId: string, type: 'deposit' | 'withdrawal' | 'expense', amount: number, note: string): Promise<void> {
    const { error } = await supabase.rpc('account_move', {
      p_account_id: accountId, p_type: type, p_amount: amount, p_note: note
    });
    if (error) throw error;
  }

  /** Transferencia entre cuentas de la misma moneda. */
  async transfer(fromId: string, toId: string, amount: number, note: string): Promise<void> {
    const { error } = await supabase.rpc('account_transfer', {
      p_from: fromId, p_to: toId, p_amount: amount, p_note: note
    });
    if (error) throw error;
  }
}

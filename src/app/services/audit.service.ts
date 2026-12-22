import { Injectable } from '@angular/core';
import { supabase } from '../config/supabase.client';
import { cachedQuery } from '../offline/cached-query';
import { AuditEntry } from '../models/types';

interface DbAudit {
  id: string;
  action: string;
  actor_name: string;
  entity: string;
  entity_id: string | null;
  reason: string;
  details: any;
  created_at: string;
}

function toEntry(r: DbAudit): AuditEntry {
  return {
    id: r.id,
    action: r.action,
    actorName: r.actor_name ?? '',
    entity: r.entity ?? '',
    entityId: r.entity_id ?? null,
    reason: r.reason ?? '',
    details: r.details ?? null,
    createdAt: r.created_at
  };
}

@Injectable({ providedIn: 'root' })
export class AuditService {
  /** Historial de auditoría (solo admin puede leerlo por RLS). */
  async getRecent(limit = 200): Promise<AuditEntry[]> {
    return cachedQuery(`audit:${limit}`, async () => {
      const { data, error } = await supabase
        .from('audit_log')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(limit);
      if (error) throw error;
      return (data as DbAudit[]).map(toEntry);
    });
  }

  /** Registra un evento genérico de auditoría. */
  async log(action: string, opts: { entity?: string; entityId?: string; reason?: string; details?: any } = {}): Promise<void> {
    const { error } = await supabase.from('audit_log').insert({
      action,
      entity: opts.entity ?? '',
      entity_id: opts.entityId ?? null,
      reason: opts.reason ?? '',
      details: opts.details ?? null
    });
    if (error) throw error;
  }
}

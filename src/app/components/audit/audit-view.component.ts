import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { LucideAngularModule, ShieldAlert, RefreshCw } from 'lucide-angular';
import { AuditService } from '../../services/audit.service';
import { AuditEntry, AUDIT_ACTION_LABELS, ROLE_LABELS, UserRole } from '../../models/types';

interface AuditRow extends AuditEntry { label: string; tone: string; detail: string; }

/** Color de la etiqueta por tipo de evento. */
const TONES: Record<string, string> = {
  void_order: 'bg-red-50 text-red-600',
  discount: 'bg-amber-50 text-amber-700',
  role_change: 'bg-brand-indigo/10 text-brand-indigo',
  cash_base_change: 'bg-emerald-50 text-emerald-700',
  cash_movement_edit: 'bg-emerald-50 text-emerald-700',
  cash_movement_delete: 'bg-red-50 text-red-600',
  cash_reopen: 'bg-brand-orange/10 text-brand-orange',
  merma_reversal: 'bg-brand-purple/10 text-brand-purple',
  credit_reversal: 'bg-amber-50 text-amber-700',
  credit_customer_delete: 'bg-red-50 text-red-600',
  stock_count: 'bg-brand-indigo/10 text-brand-indigo',
};

const money = (v: unknown) => `$${(Number(v) || 0).toFixed(2)}`;
const movType = (d: any) => (d.type === 'in' ? 'Entrada' : 'Salida');
const role = (r: unknown) => ROLE_LABELS[r as UserRole] ?? String(r ?? '—');

/** Una línea legible con lo que pasó, según el tipo de evento. */
function describe(e: AuditEntry): string {
  const d = e.details ?? {};
  switch (e.action) {
    case 'void_order': {
      const items = Array.isArray(d.items) ? d.items.reduce((n: number, i: any) => n + (i.quantity ?? 1), 0) : 0;
      return [d.table_number ? `Mesa ${d.table_number}` : '', d.total != null ? `Total ${money(d.total)}` : '', items ? `${items} ítem(s)` : '']
        .filter(Boolean).join(' · ');
    }
    case 'discount':
      return `${d.table || 'Cobro'} · −${money(d.discount)} sobre ${money(d.subtotal)}`;
    case 'role_change':
      return `${d.user || 'Usuario'}: ${role(d.from)} → ${role(d.to)}`;
    case 'cash_base_change':
      return `Caja de ${d.cashier || '—'}: fondo ${money(d.from)} → ${money(d.to)}`;
    case 'cash_movement_edit':
      return `${movType(d)} ${money(d.from)} → ${money(d.to)}${d.new_reason ? ' · ' + d.new_reason : ''}`;
    case 'cash_movement_delete':
      return `${movType(d)} de ${money(d.from)} borrada`;
    case 'cash_reopen':
      return `Caja de ${d.cashier || '—'} · diferencial previo ${money(d.differential)}`;
    case 'merma_reversal':
      return `${d.item || 'Insumo'}: vuelven ${d.quantity}${d.responsible ? ' · responsable ' + d.responsible : ''}`;
    case 'credit_reversal':
      return `${d.customer || 'Cliente'}: ${d.type === 'charge' ? 'cargo' : 'abono'} de ${money(d.amount)} anulado`;
    case 'credit_customer_delete':
      return `${d.customer || 'Cliente'} eliminado · ${d.movements ?? 0} movimiento(s)`;
    case 'stock_count': {
      const changes: any[] = Array.isArray(d.changes) ? d.changes : [];
      const shown = changes.slice(0, 4).map(c => `${c.item} ${c.diff > 0 ? '+' : ''}${Number(c.diff)}`).join(', ');
      return `${d.changed ?? changes.length} de ${d.counted ?? '?'} insumo(s) ajustados${shown ? ': ' + shown : ''}${changes.length > 4 ? '…' : ''}`;
    }
    default:
      return '';
  }
}

@Component({
  selector: 'app-audit-view',
  standalone: true,
  imports: [CommonModule, LucideAngularModule],
  template: `
    <div class="page space-y-4">
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-2">
          <lucide-icon [img]="ShieldAlert" class="h-6 w-6 text-brand-indigo"></lucide-icon>
          <h1 class="text-xl font-black text-gray-900">Auditoría</h1>
        </div>
        <button (click)="reload()" class="flex items-center gap-1.5 text-sm font-bold text-brand-indigo press-effect">
          <lucide-icon [img]="RefreshCw" class="h-4 w-4" [class.animate-spin]="loading"></lucide-icon>Refrescar
        </button>
      </div>
      <p class="text-sm text-gray-500">Anulaciones, descuentos, cambios de rol, correcciones de caja, mermas deshechas, conteos físicos y correcciones de fiado: quién, cuándo y por qué. Últimos {{ limit }} eventos.</p>

      <div class="flex flex-wrap gap-2">
        <button *ngFor="let f of filters" (click)="filter = f.id" class="chip" [class.chip-on]="filter === f.id">
          {{ f.label }} <span class="opacity-70">{{ counts[f.id] || 0 }}</span>
        </button>
      </div>

      <div *ngIf="loading" class="card-grid">
        <div *ngFor="let n of [1,2,3,4]" class="h-16 rounded-2xl bg-gray-100 animate-pulse"></div>
      </div>

      <div *ngIf="!loading && !shown.length" class="text-center py-16 text-gray-400">
        <lucide-icon [img]="ShieldAlert" class="h-10 w-10 mx-auto mb-3 opacity-40"></lucide-icon>
        <p class="font-semibold">Sin eventos registrados.</p>
      </div>

      <div class="card-grid">
        <div *ngFor="let e of shown; trackBy: trackById" class="panel !p-4">
          <div class="flex items-center justify-between mb-1">
            <span class="text-xs font-bold px-2 py-0.5 rounded-full" [ngClass]="e.tone">{{ e.label }}</span>
            <span class="text-[11px] text-gray-400">{{ e.createdAt | date:'dd/MM/yy HH:mm' }}</span>
          </div>
          <p class="text-sm text-gray-800">
            <span class="font-bold">{{ e.actorName || 'Sistema / dashboard' }}</span>
            <span *ngIf="e.reason" class="text-gray-500"> · {{ e.reason }}</span>
          </p>
          <p *ngIf="e.detail" class="text-xs text-gray-500 mt-1">{{ e.detail }}</p>
        </div>
      </div>
    </div>
  `
})
export class AuditViewComponent implements OnInit {
  ShieldAlert = ShieldAlert; RefreshCw = RefreshCw;

  readonly limit = 200;
  readonly filters = [{ id: 'all', label: 'Todos' },
    ...Object.entries(AUDIT_ACTION_LABELS).map(([id, label]) => ({ id, label }))];

  rows: AuditRow[] = [];
  counts: Record<string, number> = {};
  filter = 'all';
  loading = true;

  constructor(private audit: AuditService) {}

  ngOnInit() { this.reload(); }

  get shown(): AuditRow[] {
    return this.filter === 'all' ? this.rows : this.rows.filter(r => r.action === this.filter);
  }

  async reload() {
    this.loading = true;
    try {
      const entries = await this.audit.getRecent(this.limit);
      this.rows = entries.map(e => ({
        ...e,
        label: AUDIT_ACTION_LABELS[e.action] ?? e.action,
        tone: TONES[e.action] ?? 'bg-gray-100 text-gray-600',
        detail: describe(e),
      }));
      this.counts = { all: this.rows.length };
      for (const r of this.rows) this.counts[r.action] = (this.counts[r.action] ?? 0) + 1;
    } catch {
      this.rows = [];
      this.counts = {};
    } finally {
      this.loading = false;
    }
  }

  trackById = (_: number, e: AuditRow) => e.id;
}

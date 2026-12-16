import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { LucideAngularModule, ArrowLeft, ShieldAlert, RefreshCw } from 'lucide-angular';
import { AuditService } from '../../services/audit.service';
import { AuditEntry, AUDIT_ACTION_LABELS } from '../../models/types';

@Component({
  selector: 'app-audit-view',
  standalone: true,
  imports: [CommonModule, LucideAngularModule],
  template: `
    <div class="page">
      <div class="flex items-center justify-between mb-4">
        <div class="flex items-center gap-2">
          <lucide-icon [img]="ShieldAlert" class="h-6 w-6 text-brand-indigo"></lucide-icon>
          <h1 class="text-xl font-black text-gray-900">Auditoría</h1>
        </div>
        <button (click)="reload()" class="flex items-center gap-1.5 text-sm font-bold text-brand-indigo press-effect">
          <lucide-icon [img]="RefreshCw" class="h-4 w-4" [class.animate-spin]="loading"></lucide-icon>Refrescar
        </button>
      </div>

      <div *ngIf="loading" class="card-grid">
        <div *ngFor="let n of [1,2,3,4]" class="h-16 rounded-2xl bg-gray-100 animate-pulse"></div>
      </div>

      <div *ngIf="!loading && entries.length === 0" class="text-center py-16 text-gray-400">
        <lucide-icon [img]="ShieldAlert" class="h-10 w-10 mx-auto mb-3 opacity-40"></lucide-icon>
        <p class="font-semibold">Sin eventos registrados.</p>
      </div>

      <div class="card-grid">
      <div *ngFor="let e of entries" class="bg-white border border-gray-100 rounded-2xl p-4 shadow-sm">
        <div class="flex items-center justify-between mb-1">
          <span class="text-xs font-bold px-2 py-0.5 rounded-full bg-red-50 text-red-600">{{ label(e.action) }}</span>
          <span class="text-[11px] text-gray-400">{{ e.createdAt | date:'dd/MM/yy HH:mm' }}</span>
        </div>
        <p class="text-sm text-gray-800">
          <span class="font-bold">{{ e.actorName || 'Usuario' }}</span>
          <span class="text-gray-500"> · {{ e.reason }}</span>
        </p>
        <p *ngIf="e.details" class="text-[11px] text-gray-500 mt-1">
          <span *ngIf="e.details.table_number">Mesa {{ e.details.table_number }} · </span>
          <span *ngIf="e.details.total != null">Total \${{ (+e.details.total).toFixed(2) }}</span>
          <span *ngIf="itemsCount(e) as n"> · {{ n }} ítem(s)</span>
        </p>
      </div>
      </div>
    </div>

    <button (click)="back()" class="fixed bottom-20 lg:bottom-6 left-4 flex items-center gap-1.5 bg-white shadow-lg border border-gray-100 text-gray-600 font-semibold text-sm px-3 py-2 rounded-xl press-effect">
      <lucide-icon [img]="ArrowLeft" class="h-4 w-4"></lucide-icon>Admin
    </button>
  `
})
export class AuditViewComponent implements OnInit {
  ArrowLeft = ArrowLeft; ShieldAlert = ShieldAlert; RefreshCw = RefreshCw;

  entries: AuditEntry[] = [];
  loading = true;

  constructor(private audit: AuditService, private router: Router) {}

  ngOnInit() {
    this.reload();
  }

  async reload() {
    this.loading = true;
    try {
      this.entries = await this.audit.getRecent();
    } catch {
      this.entries = [];
    } finally {
      this.loading = false;
    }
  }

  label(action: string): string {
    return AUDIT_ACTION_LABELS[action] ?? action;
  }

  itemsCount(e: AuditEntry): number {
    const items = e.details?.items;
    return Array.isArray(items) ? items.reduce((n, i) => n + (i.quantity ?? 1), 0) : 0;
  }

  back() {
    this.router.navigate(['/admin']);
  }
}

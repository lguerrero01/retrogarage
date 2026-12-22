import { Component } from '@angular/core';
import { AsyncPipe, NgFor, NgIf } from '@angular/common';
import { combineLatest } from 'rxjs';
import { map } from 'rxjs/operators';
import { LucideAngularModule, WifiOff, RefreshCw, AlertTriangle } from 'lucide-angular';
import { NetworkService } from '../../services/network.service';
import { OutboxOp, OutboxService } from '../../services/outbox.service';
import { ConfirmDialogService } from '../../services/confirm-dialog.service';

/** Aviso fijo bajo el header: sin internet, cambios por enviar y cambios que el servidor rechazó. */
@Component({
  selector: 'app-offline-banner',
  standalone: true,
  imports: [NgIf, NgFor, AsyncPipe, LucideAngularModule],
  template: `
    <div *ngIf="state$ | async as s" class="sticky z-30 text-sm font-semibold" style="top: var(--header-h)">
      <div *ngIf="!s.online || s.waiting" role="status"
           class="flex items-center justify-center gap-2 px-4 py-2 bg-brand-indigo text-white text-center">
        <lucide-icon [img]="s.online ? RefreshCw : WifiOff" class="h-4 w-4 shrink-0"></lucide-icon>
        <span *ngIf="!s.online">Sin internet: ves lo último que se cargó.
          <ng-container *ngIf="s.waiting">{{ s.waiting }} por enviar al volver la conexión.</ng-container></span>
        <span *ngIf="s.online">Enviando lo que quedó pendiente ({{ s.waiting }})…</span>
      </div>
      <div *ngIf="s.rejected.length" role="alert" class="bg-red-50 text-red-800 border-b border-red-200 px-4 py-2 space-y-2">
        <p class="flex items-center gap-2">
          <lucide-icon [img]="AlertTriangle" class="h-4 w-4 shrink-0"></lucide-icon>
          No se pudo guardar lo que hiciste sin internet:
          <button (click)="outbox.retryRejected()" class="ml-auto underline shrink-0">Reintentar</button>
        </p>
        <div *ngFor="let op of s.rejected; trackBy: trackOp" class="flex items-start gap-2 font-normal">
          <span class="flex-1"><b>{{ op.label }}</b> · {{ op.error }}</span>
          <button (click)="discard(op)" class="underline shrink-0">Descartar</button>
        </div>
      </div>
    </div>
  `
})
export class OfflineBannerComponent {
  WifiOff = WifiOff; RefreshCw = RefreshCw; AlertTriangle = AlertTriangle;

  readonly state$ = combineLatest([this.network.online$, this.outbox.ops$]).pipe(map(([online, ops]) => ({
    online,
    waiting: ops.filter(o => o.late && !o.error).length,
    rejected: ops.filter(o => o.error)
  })));

  constructor(private network: NetworkService, public outbox: OutboxService, private confirm: ConfirmDialogService) {}

  trackOp = (_: number, op: OutboxOp) => op.opId;

  async discard(op: OutboxOp): Promise<void> {
    const ok = await this.confirm.confirm({
      title: 'Descartar cambio',
      message: `"${op.label}" no se guardó en el servidor. Si lo descartas, se pierde.`,
      confirmText: 'Descartar', danger: true
    });
    if (ok) this.outbox.remove(op.opId);
  }
}

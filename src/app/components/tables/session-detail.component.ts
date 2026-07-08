import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription, combineLatest } from 'rxjs';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule, ArrowLeft, Plus, Receipt, CheckCircle, Clock, ArrowRightLeft, X, Split, Printer, Trash2 } from 'lucide-angular';
import { SessionService } from '../../services/session.service';
import { TableService } from '../../services/table.service';
import { AppService } from '../../services/app.service';
import { CurrencyService } from '../../services/currency.service';
import { ToastService } from '../../services/toast.service';
import { ConfirmDialogService } from '../../services/confirm-dialog.service';
import { TableSession, RestaurantTable, Order } from '../../models/types';

@Component({
  selector: 'app-session-detail',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  template: `
    <div class="max-w-2xl mx-auto px-4 pt-4 pb-32">

      <button (click)="back()" class="flex items-center gap-1.5 text-gray-500 font-semibold text-sm mb-4 press-effect">
        <lucide-icon [img]="ArrowLeft" class="h-4 w-4"></lucide-icon>Mapa de mesas
      </button>

      <div *ngIf="!session" class="text-center py-20 text-gray-400">
        <lucide-icon [img]="Receipt" class="h-10 w-10 mx-auto mb-3 opacity-40"></lucide-icon>
        <p class="font-semibold">Esta cuenta ya no está abierta.</p>
      </div>

      <ng-container *ngIf="session as sess">
        <!-- Cabecera -->
        <div class="bg-gradient-to-r from-[#2a23b8] to-[#8624ce] text-white rounded-3xl p-5 mb-4">
          <div class="flex items-center justify-between">
            <div>
              <h1 class="text-2xl font-black">{{ tableLabel }}</h1>
              <p class="opacity-90 text-sm font-medium">
                {{ sess.customerName || 'Sin nombre' }} · {{ sess.guestCount }} comensales
              </p>
            </div>
            <span class="px-3 py-1 rounded-full text-xs font-bold"
                  [class]="sess.status === 'bill' ? 'bg-amber-400 text-amber-900' : 'bg-white/20'">
              {{ sess.status === 'bill' ? 'Esperando cuenta' : 'En curso' }}
            </span>
          </div>
          <div class="mt-4 flex items-end justify-between">
            <span class="text-xs opacity-80 flex items-center gap-1">
              <lucide-icon [img]="Clock" class="h-3.5 w-3.5"></lucide-icon>Abierta {{ openedAgo }}
            </span>
            <div class="text-right">
              <p class="text-xs opacity-80">Total</p>
              <p class="text-3xl font-black">\${{ total.toFixed(2) }}</p>
              <p *ngIf="currency.hasRate()" class="text-xs font-semibold opacity-90">{{ currency.bsLabel(total) }}</p>
            </div>
          </div>
        </div>

        <!-- Rondas -->
        <div *ngIf="rounds.length === 0" class="text-center py-10 text-gray-400 bg-gray-50 rounded-2xl mb-4">
          <p class="font-semibold">Aún no hay pedidos en esta cuenta.</p>
          <p class="text-sm">Toca “Agregar pedido” para tomar la primera ronda.</p>
        </div>

        <div *ngFor="let round of rounds; let i = index" class="bg-white border border-gray-100 rounded-2xl p-4 mb-3 shadow-sm">
          <div class="flex items-center justify-between mb-2">
            <span class="text-xs font-bold text-gray-500 uppercase">Ronda {{ i + 1 }} · {{ round.timestamp | date:'HH:mm' }}</span>
            <div class="flex items-center gap-2">
              <button (click)="openMove(round)"
                      class="flex items-center gap-1 text-[11px] font-bold text-[#2a23b8] bg-[#2a23b8]/10 px-2 py-0.5 rounded-full press-effect">
                <lucide-icon [img]="ArrowRightLeft" class="h-3 w-3"></lucide-icon>Mover
              </button>
              <button (click)="openVoid(round)"
                      class="flex items-center gap-1 text-[11px] font-bold text-red-600 bg-red-50 px-2 py-0.5 rounded-full press-effect">
                <lucide-icon [img]="Trash2" class="h-3 w-3"></lucide-icon>Anular
              </button>
              <span class="text-xs font-bold px-2 py-0.5 rounded-full" [class]="statusPill(round.status)">{{ statusLabel(round.status) }}</span>
            </div>
          </div>
          <div *ngFor="let it of round.items" class="flex justify-between text-sm py-0.5">
            <span class="text-gray-700"><span class="font-bold">{{ it.quantity }}×</span> {{ it.name }}</span>
            <span class="font-semibold text-gray-600">\${{ (it.price * it.quantity).toFixed(2) }}</span>
          </div>
          <div class="flex justify-between text-sm font-bold text-gray-800 mt-2 pt-2 border-t border-gray-100">
            <span>Subtotal ronda</span><span>\${{ round.total.toFixed(2) }}</span>
          </div>
        </div>
      </ng-container>
    </div>

    <!-- Barra de acciones -->
    <div *ngIf="session as sess"
         class="fixed bottom-16 lg:bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-gray-100 p-3">
      <div class="max-w-2xl mx-auto flex flex-wrap gap-2">
        <button (click)="addRound(sess)"
                class="flex-1 min-w-[45%] flex items-center justify-center gap-1.5 py-3 rounded-xl bg-[#ed450d] text-white font-bold press-effect">
          <lucide-icon [img]="Plus" class="h-5 w-5"></lucide-icon>Agregar pedido
        </button>
        <button (click)="openSplit()" [disabled]="rounds.length === 0"
                class="flex-1 min-w-[45%] flex items-center justify-center gap-1.5 py-3 rounded-xl bg-[#2a23b8] text-white font-bold press-effect disabled:opacity-50">
          <lucide-icon [img]="Split" class="h-5 w-5"></lucide-icon>Dividir
        </button>
        <button *ngIf="sess.status === 'open'" (click)="requestBill(sess)" [disabled]="working"
                class="flex-1 min-w-[45%] flex items-center justify-center gap-1.5 py-3 rounded-xl bg-amber-400 text-amber-900 font-bold press-effect disabled:opacity-50">
          <lucide-icon [img]="Receipt" class="h-5 w-5"></lucide-icon>Pedir cuenta
        </button>
        <button (click)="closeSession(sess)" [disabled]="working"
                class="flex-1 min-w-[45%] flex items-center justify-center gap-1.5 py-3 rounded-xl bg-emerald-600 text-white font-bold press-effect disabled:opacity-50">
          <lucide-icon [img]="CheckCircle" class="h-5 w-5"></lucide-icon>Cerrar mesa
        </button>
      </div>
    </div>

    <!-- Modal: mover ronda a otra mesa -->
    <div *ngIf="movingOrder" (click)="movingOrder = null"
         class="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div (click)="$event.stopPropagation()"
           class="bg-white w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl animate-slideUp">
        <div class="flex items-center justify-between mb-4">
          <h2 class="text-lg font-black text-gray-900">Mover ronda a…</h2>
          <button (click)="movingOrder = null" class="text-gray-400 press-effect">
            <lucide-icon [img]="X" class="h-6 w-6"></lucide-icon>
          </button>
        </div>
        <p class="text-xs text-gray-500 mb-3">Elige la mesa destino. Si la mesa actual queda vacía, se cierra sola.</p>
        <div class="grid grid-cols-3 gap-2 max-h-72 overflow-y-auto">
          <button *ngFor="let t of moveTargets" (click)="moveTo(t)" [disabled]="working"
                  class="flex flex-col items-center justify-center gap-0.5 h-20 rounded-xl border-2 press-effect disabled:opacity-50"
                  [class]="t.status === 'free' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-red-200 bg-red-50 text-red-700'">
            <span class="font-black text-sm">{{ t.label }}</span>
            <span class="text-[10px] font-bold uppercase">{{ t.status === 'free' ? 'Libre' : 'Ocupada' }}</span>
          </button>
        </div>
        <p *ngIf="moveTargets.length === 0" class="text-sm text-gray-400 text-center py-4">No hay otras mesas disponibles.</p>
      </div>
    </div>

    <!-- Modal: anular ronda con motivo -->
    <div *ngIf="voidingOrder" (click)="voidingOrder = null"
         class="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div (click)="$event.stopPropagation()"
           class="bg-white w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl animate-slideUp">
        <div class="flex items-center justify-between mb-2">
          <h2 class="text-lg font-black text-gray-900">Anular ronda</h2>
          <button (click)="voidingOrder = null" class="text-gray-400 press-effect">
            <lucide-icon [img]="X" class="h-6 w-6"></lucide-icon>
          </button>
        </div>
        <p class="text-xs text-gray-500 mb-3">Se registrará quién anula y el motivo. Esta acción no se puede deshacer.</p>
        <div class="flex flex-wrap gap-2 mb-3">
          <button *ngFor="let r of voidReasons" (click)="voidReason = r"
                  class="text-xs font-bold px-3 py-1.5 rounded-full press-effect"
                  [class]="voidReason === r ? 'bg-[#ed450d] text-white' : 'bg-gray-100 text-gray-600'">{{ r }}</button>
        </div>
        <input [(ngModel)]="voidReason" placeholder="Motivo…"
               class="w-full mb-4 px-3 py-2.5 rounded-xl border-2 border-gray-100 focus:border-[#ed450d] outline-none font-semibold">
        <button (click)="confirmVoid()" [disabled]="!voidReason.trim() || working"
                class="w-full py-3 rounded-xl bg-red-600 text-white font-bold press-effect disabled:opacity-50">
          {{ working ? 'Anulando…' : 'Anular ronda' }}
        </button>
      </div>
    </div>

    <!-- Dividir cuenta -->
    <div *ngIf="showSplit" class="fixed inset-0 z-50 bg-white flex flex-col">
      <div class="flex items-center justify-between px-4 py-3 border-b border-gray-100">
        <h2 class="text-lg font-black text-gray-900">Dividir cuenta · {{ tableLabel }}</h2>
        <button (click)="closeSplit()" class="text-gray-400 press-effect">
          <lucide-icon [img]="X" class="h-6 w-6"></lucide-icon>
        </button>
      </div>

      <div class="flex-1 overflow-y-auto p-4 max-w-2xl mx-auto w-full">
        <p class="text-xs text-gray-500 mb-3">Asigna cada ítem a una cuenta tocando su número.</p>
        <div class="space-y-2">
          <div *ngFor="let u of splitUnits" class="flex items-center justify-between gap-3 bg-gray-50 rounded-xl px-3 py-2">
            <span class="text-sm font-semibold text-gray-700 truncate">{{ u.name }}</span>
            <div class="flex items-center gap-2 flex-shrink-0">
              <span class="text-sm font-bold text-gray-500">\${{ u.price.toFixed(2) }}</span>
              <div class="flex gap-1">
                <button *ngFor="let i of accountIndexes" (click)="assign(u, i)"
                        class="h-7 w-7 rounded-full text-xs font-black press-effect"
                        [class]="u.acct === i ? 'bg-[#2a23b8] text-white' : 'bg-gray-200 text-gray-500'">
                  {{ i + 1 }}
                </button>
              </div>
            </div>
          </div>
        </div>
        <button (click)="addAccount()" [disabled]="splitAccounts >= 8"
                class="mt-3 text-sm font-bold text-[#2a23b8] disabled:opacity-40">+ Agregar cuenta</button>

        <!-- Resumen por cuenta -->
        <div class="grid grid-cols-2 gap-2 mt-5">
          <div *ngFor="let i of accountIndexes" class="border-2 border-gray-100 rounded-xl p-3">
            <div class="flex items-center justify-between">
              <span class="text-xs font-bold text-gray-500 uppercase">Cuenta {{ i + 1 }}</span>
              <span class="text-lg font-black text-[#ed450d]">\${{ accountTotal(i).toFixed(2) }}</span>
            </div>
            <div class="text-[11px] text-gray-400">
              {{ accountUnits(i).length }} ítem(s)
              <span *ngIf="currency.hasRate()"> · {{ currency.bsLabel(accountTotal(i)) }}</span>
            </div>
          </div>
        </div>
      </div>

      <div class="p-4 border-t border-gray-100 max-w-2xl mx-auto w-full flex gap-2">
        <button (click)="closeSplit()" class="flex-1 py-3 rounded-xl bg-gray-100 text-gray-700 font-bold press-effect">Volver</button>
        <button (click)="printSplit()" class="flex-1 flex items-center justify-center gap-1.5 py-3 rounded-xl bg-[#ed450d] text-white font-bold press-effect">
          <lucide-icon [img]="Printer" class="h-5 w-5"></lucide-icon>Imprimir cuentas
        </button>
      </div>
    </div>
  `
})
export class SessionDetailComponent implements OnInit, OnDestroy {
  ArrowLeft = ArrowLeft; Plus = Plus; Receipt = Receipt; CheckCircle = CheckCircle; Clock = Clock;
  ArrowRightLeft = ArrowRightLeft; X = X; Split = Split; Printer = Printer; Trash2 = Trash2;

  sessionId = '';
  session: TableSession | null = null;
  tableLabel = '';
  rounds: Order[] = [];
  total = 0;
  openedAgo = '';
  working = false;
  allTables: RestaurantTable[] = [];
  movingOrder: Order | null = null;

  // Dividir cuenta
  showSplit = false;
  splitAccounts = 2;
  splitUnits: { id: number; name: string; price: number; acct: number }[] = [];

  // Anular ronda (auditoría)
  voidingOrder: Order | null = null;
  voidReason = '';
  readonly voidReasons = ['Error de tipeo', 'Cliente canceló', 'Producto agotado', 'Otro'];

  private subs: Subscription[] = [];

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private sessionService: SessionService,
    private tableService: TableService,
    private appService: AppService,
    private toast: ToastService,
    private confirm: ConfirmDialogService,
    public currency: CurrencyService
  ) {}

  ngOnInit() {
    this.sessionService.start();
    this.tableService.start();
    this.currency.ensureLoaded();
    this.sessionId = this.route.snapshot.paramMap.get('id') ?? '';

    this.subs.push(
      combineLatest([
        this.sessionService.sessions$,
        this.appService.orders$,
        this.tableService.tables$
      ]).subscribe(([sessions, orders, tables]) => {
        this.allTables = tables;
        this.session = sessions.find(s => s.id === this.sessionId) ?? null;
        this.rounds = orders
          .filter(o => o.sessionId === this.sessionId)
          .sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
        this.total = this.rounds.reduce((sum, o) => sum + o.total, 0);
        const table = this.session ? tables.find(t => t.id === this.session!.tableId) : null;
        this.tableLabel = table?.label ?? 'Mesa';
        this.openedAgo = this.session ? this.relTime(this.session.openedAt) : '';
      })
    );
  }

  ngOnDestroy() {
    this.subs.forEach(s => s.unsubscribe());
  }

  back() {
    this.router.navigate(['/mesas']);
  }

  // ── Mover ronda a otra mesa ─────────────────────────────────

  get moveTargets(): RestaurantTable[] {
    const currentTableId = this.session?.tableId;
    return this.allTables.filter(t => t.id !== currentTableId && t.status !== 'dirty');
  }

  openMove(order: Order) {
    this.movingOrder = order;
  }

  async moveTo(target: RestaurantTable) {
    if (!this.movingOrder) return;
    const order = this.movingOrder;
    this.movingOrder = null;
    this.working = true;
    try {
      await this.sessionService.moveOrder(order, target);
      this.toast.success(`Ronda movida a ${target.label}`);
      // Si la cuenta actual se quedó vacía, volver al mapa
      if (this.rounds.length <= 1) this.router.navigate(['/mesas']);
    } catch {
      this.toast.error('No se pudo mover la ronda');
    } finally {
      this.working = false;
    }
  }

  addRound(sess: TableSession) {
    const table = this.tableService.getCurrent().find(t => t.id === sess.tableId);
    this.sessionService.setActive({
      sessionId: sess.id,
      tableId: sess.tableId ?? '',
      tableLabel: table?.label ?? this.tableLabel,
      customerName: sess.customerName
    });
    this.router.navigate(['/menu']);
  }

  // ── Anular ronda con motivo (auditoría) ─────────────────────

  openVoid(order: Order) {
    this.voidingOrder = order;
    this.voidReason = '';
  }

  async confirmVoid() {
    const order = this.voidingOrder;
    const reason = this.voidReason.trim();
    if (!order || !reason) return;
    this.working = true;
    try {
      await this.sessionService.voidOrder(order.id, reason);
      this.voidingOrder = null;
      this.toast.success('Ronda anulada y registrada');
      if (this.rounds.length <= 1) this.router.navigate(['/mesas']);
    } catch {
      this.toast.error('No se pudo anular la ronda');
    } finally {
      this.working = false;
    }
  }

  // ── Dividir cuenta ──────────────────────────────────────────

  openSplit() {
    let id = 0;
    this.splitUnits = [];
    for (const round of this.rounds) {
      for (const it of round.items) {
        for (let q = 0; q < it.quantity; q++) {
          this.splitUnits.push({ id: id++, name: it.name, price: it.price, acct: 0 });
        }
      }
    }
    this.splitAccounts = 2;
    this.showSplit = true;
  }

  closeSplit() { this.showSplit = false; }

  get accountIndexes(): number[] {
    return Array.from({ length: this.splitAccounts }, (_, i) => i);
  }

  addAccount() { if (this.splitAccounts < 8) this.splitAccounts++; }

  assign(unit: { acct: number }, acct: number) { unit.acct = acct; }

  accountTotal(i: number): number {
    return this.splitUnits.filter(u => u.acct === i).reduce((s, u) => s + u.price, 0);
  }

  accountUnits(i: number): { id: number; name: string; price: number; acct: number }[] {
    return this.splitUnits.filter(u => u.acct === i);
  }

  printSplit() {
    const html = this.buildSplitHtml();
    const win = window.open('', '_blank', 'width=420,height=640');
    if (!win) { this.toast.warning('Permite las ventanas emergentes para imprimir'); return; }
    win.document.open();
    win.document.write(html);
    win.document.close();
  }

  private buildSplitHtml(): string {
    const esc = (s: string) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));
    const tickets = this.accountIndexes.map((i, idx) => {
      const units = this.accountUnits(i);
      if (!units.length) return '';
      // Agrupar por nombre
      const grouped = new Map<string, { qty: number; total: number; price: number }>();
      for (const u of units) {
        const g = grouped.get(u.name) ?? { qty: 0, total: 0, price: u.price };
        g.qty++; g.total += u.price;
        grouped.set(u.name, g);
      }
      const rows = [...grouped.entries()].map(([name, g]) =>
        `<div class="row"><span>${g.qty}x ${esc(name)}</span><span>$${g.total.toFixed(2)}</span></div>`).join('');
      const total = this.accountTotal(i);
      const pb = idx < this.accountIndexes.filter(k => this.accountUnits(k).length).length - 1 ? 'page-break-after:always;' : '';
      return `<div class="ticket" style="${pb}">
        <div class="center bold big">RETRO GARAGE</div>
        <div class="center">${esc(this.tableLabel)} · Cuenta ${i + 1}</div>
        <div class="sep"></div>
        ${rows}
        <div class="sep"></div>
        <div class="row bold big"><span>TOTAL</span><span>$${total.toFixed(2)}</span></div>
        ${this.currency.hasRate() ? `<div class="row bold"><span>En Bs</span><span>${this.currency.formatBs(this.currency.toBs(total))}</span></div>` : ''}
        <div class="center small">¡Gracias!</div>
      </div>`;
    }).join('');

    return `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><title>Cuentas divididas</title>
    <style>
      @page { size: 80mm auto; margin: 0; }
      body { font-family: 'Courier New', monospace; font-size: 12px; width: 80mm; margin: 0; }
      .ticket { padding: 10px; }
      .center { text-align: center; } .bold { font-weight: bold; } .big { font-size: 16px; } .small { font-size: 10px; margin-top: 6px; }
      .row { display: flex; justify-content: space-between; margin: 3px 0; }
      .sep { border-top: 1px dashed #000; margin: 6px 0; }
    </style></head><body>${tickets}
    <script>window.addEventListener('load',function(){setTimeout(function(){window.print();},150);});</script>
    </body></html>`;
  }

  async requestBill(sess: TableSession) {
    this.working = true;
    try {
      await this.sessionService.requestBill(sess);
      this.toast.success('Cuenta solicitada');
    } catch {
      this.toast.error('No se pudo solicitar la cuenta');
    } finally {
      this.working = false;
    }
  }

  async closeSession(sess: TableSession) {
    const ok = await this.confirm.confirm({
      title: 'Cerrar mesa',
      message: `Se cerrará la cuenta de ${this.tableLabel} por $${this.total.toFixed(2)} y la mesa quedará por limpiar.`,
      confirmText: 'Cerrar mesa',
      cancelText: 'Cancelar'
    });
    if (!ok) return;
    this.working = true;
    try {
      await this.sessionService.closeSession(sess);
      this.toast.success('Mesa cerrada');
      this.router.navigate(['/mesas']);
    } catch {
      this.toast.error('No se pudo cerrar la mesa');
    } finally {
      this.working = false;
    }
  }

  statusLabel(s: Order['status']): string {
    return { pending: 'En cocina', preparing: 'Preparando', ready: 'Listo', completed: 'Entregado', cancelled: 'Cancelado', 'awaiting-payment': 'Pago' }[s] ?? s;
  }

  statusPill(s: Order['status']): string {
    switch (s) {
      case 'ready': return 'bg-emerald-100 text-emerald-700';
      case 'preparing': return 'bg-blue-100 text-blue-700';
      case 'pending': return 'bg-amber-100 text-amber-700';
      default: return 'bg-gray-100 text-gray-600';
    }
  }

  private relTime(iso: string): string {
    const diff = Date.now() - new Date(iso).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'hace un momento';
    if (mins < 60) return `hace ${mins} min`;
    const h = Math.floor(mins / 60);
    return `hace ${h} h ${mins % 60} min`;
  }
}

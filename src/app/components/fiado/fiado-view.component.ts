import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule, CreditCard, Plus, X, HandCoins, Edit, Trash2, History, Undo2 } from 'lucide-angular';
import { CreditService } from '../../services/credit.service';
import { ToastService } from '../../services/toast.service';
import { AuthService } from '../../services/auth.service';
import { ConfirmDialogService } from '../../services/confirm-dialog.service';
import { CreditCustomer, CreditTransaction } from '../../models/types';

const TX_LABELS: Record<CreditTransaction['type'], string> = { charge: 'Cargo', payment: 'Abono', reversal: 'Anulación' };
const TX_TONES: Record<CreditTransaction['type'], string> = { charge: 'text-brand-orange', payment: 'text-emerald-600', reversal: 'text-gray-500' };

@Component({
  selector: 'app-fiado-view',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  template: `
    <div class="page">
      <div class="flex items-center justify-between mb-4">
        <div class="flex items-center gap-2">
          <lucide-icon [img]="CreditCard" class="h-6 w-6 text-brand-indigo"></lucide-icon>
          <h1 class="text-xl font-black text-gray-900">Fiado / Crédito</h1>
        </div>
        <button (click)="openForm(null)"
          class="flex items-center gap-1.5 bg-brand-indigo text-white text-sm font-bold px-3 py-2 rounded-xl press-effect">
          <lucide-icon [img]="Plus" class="h-4 w-4"></lucide-icon>Cliente
        </button>
      </div>

      <!-- Total por cobrar -->
      <div class="bg-gradient-to-r from-brand-orange to-brand-gold text-white rounded-3xl p-5 mb-4 lg:mb-6">
        <p class="text-xs opacity-90">Cuentas por cobrar</p>
        <p class="text-3xl font-black">\${{ totalAR.toFixed(2) }}</p>
        <p class="text-xs opacity-90 mt-1">{{ withBalance }} cliente(s) con saldo</p>
      </div>

      <div *ngIf="!loading && customers.length === 0" class="text-center py-12 text-gray-400">
        <lucide-icon [img]="CreditCard" class="h-10 w-10 mx-auto mb-3 opacity-40"></lucide-icon>
        <p class="font-semibold">Sin clientes de crédito.</p>
      </div>

      <div class="card-grid">
      <div *ngFor="let c of customers" class="bg-white rounded-2xl shadow-sm p-4">
        <div class="flex items-center justify-between">
          <div class="min-w-0">
            <p class="font-bold text-gray-800 truncate">{{ c.name }}</p>
            <p class="text-xs text-gray-400">{{ c.phone || 'Sin teléfono' }} · Límite {{ c.creditLimit > 0 ? '$' + c.creditLimit.toFixed(2) : 'sin límite' }}</p>
          </div>
          <div class="text-right flex-shrink-0">
            <p class="text-lg font-black" [class]="c.balance > 0 ? 'text-brand-orange' : 'text-emerald-600'">\${{ c.balance.toFixed(2) }}</p>
            <button *ngIf="c.balance > 0 && canManage" (click)="openPay(c)" class="text-xs font-bold text-brand-indigo flex items-center gap-1 justify-end">
              <lucide-icon [img]="HandCoins" class="h-3.5 w-3.5"></lucide-icon>Abonar
            </button>
          </div>
        </div>
        <div *ngIf="c.creditLimit > 0" class="mt-2 h-1.5 bg-gray-100 rounded-full overflow-hidden">
          <div class="h-full rounded-full" [class]="c.balance >= c.creditLimit ? 'bg-red-500' : 'bg-brand-gold'"
               [style.width.%]="pct(c)"></div>
        </div>
        <div class="mt-3 flex items-center gap-2">
          <button (click)="openHistory(c)"
            class="flex-1 flex items-center justify-center gap-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold py-2 rounded-xl press-effect">
            <lucide-icon [img]="History" class="h-3.5 w-3.5"></lucide-icon>Movimientos
          </button>
          <button (click)="openForm(c)" title="Editar"
            class="p-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl press-effect">
            <lucide-icon [img]="Edit" class="h-3.5 w-3.5"></lucide-icon>
          </button>
          <button *ngIf="canManage" (click)="remove(c)" [disabled]="c.balance !== 0"
            [title]="c.balance !== 0 ? 'Tiene saldo pendiente' : 'Eliminar'"
            class="p-2 bg-red-50 hover:bg-red-100 text-red-600 rounded-xl press-effect disabled:opacity-40">
            <lucide-icon [img]="Trash2" class="h-3.5 w-3.5"></lucide-icon>
          </button>
        </div>
      </div>
      </div>
    </div>

    <!-- Modal nuevo / editar cliente -->
    <div *ngIf="showForm" (click)="showForm = false" class="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div (click)="$event.stopPropagation()" class="bg-white w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl animate-slideUp">
        <div class="flex items-center justify-between mb-4">
          <h2 class="text-lg font-black text-gray-900">{{ editing ? 'Editar cliente' : 'Nuevo cliente de crédito' }}</h2>
          <button (click)="showForm = false" class="text-gray-400 press-effect"><lucide-icon [img]="X" class="h-6 w-6"></lucide-icon></button>
        </div>
        <input [(ngModel)]="formName" placeholder="Nombre"
          class="w-full mb-3 px-3 py-2.5 rounded-xl border-2 border-gray-100 focus:border-brand-indigo outline-none font-semibold">
        <input [(ngModel)]="formPhone" placeholder="Teléfono"
          class="w-full mb-3 px-3 py-2.5 rounded-xl border-2 border-gray-100 focus:border-brand-indigo outline-none font-semibold">
        <label class="block text-xs font-bold text-gray-500 uppercase mb-1">Límite de crédito ($, 0 = sin límite)</label>
        <input type="number" min="0" step="0.01" [(ngModel)]="formLimit"
          class="w-full mb-5 px-3 py-2.5 rounded-xl border-2 border-gray-100 focus:border-brand-indigo outline-none font-semibold">
        <button (click)="saveCustomer()" [disabled]="!formName.trim() || working"
          class="w-full py-3 rounded-xl bg-brand-indigo text-white font-bold press-effect disabled:opacity-50">Guardar</button>
      </div>
    </div>

    <!-- Modal abono -->
    <div *ngIf="payCustomer" (click)="payCustomer = null" class="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div (click)="$event.stopPropagation()" class="bg-white w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl animate-slideUp">
        <div class="flex items-center justify-between mb-2">
          <h2 class="text-lg font-black text-gray-900">Abono · {{ payCustomer.name }}</h2>
          <button (click)="payCustomer = null" class="text-gray-400 press-effect"><lucide-icon [img]="X" class="h-6 w-6"></lucide-icon></button>
        </div>
        <p class="text-xs text-gray-500 mb-3">Debe <b>\${{ payCustomer.balance.toFixed(2) }}</b></p>
        <input type="number" min="0" step="0.01" [(ngModel)]="payAmount" placeholder="Monto del abono ($)"
          class="w-full mb-4 px-3 py-2.5 rounded-xl border-2 border-gray-100 focus:border-brand-indigo outline-none font-semibold">
        <button (click)="registerPayment()" [disabled]="!(payAmount && payAmount > 0) || working"
          class="w-full py-3 rounded-xl bg-emerald-600 text-white font-bold press-effect disabled:opacity-50">Registrar abono</button>
      </div>
    </div>

    <!-- Modal movimientos -->
    <div *ngIf="historyCustomer" (click)="historyCustomer = null" class="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div (click)="$event.stopPropagation()" class="bg-white w-full sm:max-w-md max-h-[85vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl animate-slideUp">
        <div class="flex items-center justify-between mb-1">
          <h2 class="text-lg font-black text-gray-900 truncate">Movimientos · {{ historyCustomer.name }}</h2>
          <button (click)="historyCustomer = null" class="text-gray-400 press-effect"><lucide-icon [img]="X" class="h-6 w-6"></lucide-icon></button>
        </div>
        <p class="text-xs text-gray-500 mb-3">Saldo actual <b>\${{ historyCustomer.balance.toFixed(2) }}</b></p>

        <p *ngIf="txLoading" class="text-sm text-gray-400 py-6 text-center">Cargando…</p>
        <p *ngIf="!txLoading && txs.length === 0" class="text-sm text-gray-400 py-6 text-center">Sin movimientos.</p>

        <div *ngFor="let t of txs" class="py-2.5 border-b border-gray-100 last:border-0">
          <div class="flex items-center justify-between gap-2">
            <div class="min-w-0">
              <p class="text-sm font-bold" [class]="txTone(t)">
                {{ txLabel(t) }} · \${{ t.amount.toFixed(2) }}
                <span *ngIf="reversed.has(t.id)" class="ml-1 text-[11px] font-bold text-gray-400">(anulado)</span>
              </p>
              <p class="text-xs text-gray-400 truncate">{{ t.createdAt | date:'dd/MM HH:mm' }}{{ t.note ? ' · ' + t.note : '' }}</p>
            </div>
            <button *ngIf="canReverse(t)" (click)="startReverse(t)"
              class="flex-shrink-0 flex items-center gap-1 text-xs font-bold text-red-600 bg-red-50 hover:bg-red-100 px-2.5 py-1.5 rounded-lg press-effect">
              <lucide-icon [img]="Undo2" class="h-3.5 w-3.5"></lucide-icon>Anular
            </button>
          </div>
          <div *ngIf="reversing?.id === t.id" class="mt-2 flex gap-2">
            <input [(ngModel)]="reverseReason" placeholder="Motivo (obligatorio)"
              class="flex-1 min-w-0 px-3 py-2 rounded-lg border-2 border-gray-100 focus:border-red-400 outline-none text-sm">
            <button (click)="confirmReverse()" [disabled]="!reverseReason.trim() || working"
              class="px-3 py-2 rounded-lg bg-red-600 text-white text-xs font-bold press-effect disabled:opacity-50">Confirmar</button>
          </div>
        </div>
      </div>
    </div>
  `
})
export class FiadoViewComponent implements OnInit {
  CreditCard = CreditCard; Plus = Plus; X = X; HandCoins = HandCoins;
  Edit = Edit; Trash2 = Trash2; History = History; Undo2 = Undo2;

  customers: CreditCustomer[] = [];
  loading = true;
  working = false;
  /** Abonar, eliminar y anular: admin y cajero (igual que los RPC). */
  canManage = false;

  showForm = false;
  editing: CreditCustomer | null = null;
  formName = ''; formPhone = ''; formLimit: number | null = null;

  payCustomer: CreditCustomer | null = null;
  payAmount: number | null = null;

  historyCustomer: CreditCustomer | null = null;
  txs: CreditTransaction[] = [];
  txLoading = false;
  /** Ids de cargos/abonos que ya tienen su anulación. */
  reversed = new Set<string>();
  reversing: CreditTransaction | null = null;
  reverseReason = '';

  constructor(
    private credit: CreditService,
    private toast: ToastService,
    private auth: AuthService,
    private confirm: ConfirmDialogService
  ) {}

  ngOnInit(): void {
    this.canManage = this.auth.canAccessCaja();
    this.refresh();
  }

  get totalAR(): number { return this.customers.reduce((s, c) => s + c.balance, 0); }
  get withBalance(): number { return this.customers.filter(c => c.balance > 0).length; }

  pct(c: CreditCustomer): number {
    return c.creditLimit > 0 ? Math.min(100, (c.balance / c.creditLimit) * 100) : 0;
  }

  async refresh(): Promise<void> {
    this.loading = true;
    try { this.customers = await this.credit.list(); }
    catch (e: any) { this.toast.error(e?.message ?? 'Error al cargar'); }
    finally { this.loading = false; }
  }

  openForm(c: CreditCustomer | null): void {
    this.editing = c;
    this.formName = c?.name ?? '';
    this.formPhone = c?.phone ?? '';
    this.formLimit = c ? c.creditLimit : null;
    this.showForm = true;
  }

  async saveCustomer(): Promise<void> {
    const name = this.formName.trim(), phone = this.formPhone.trim(), creditLimit = Number(this.formLimit) || 0;
    this.working = true;
    try {
      if (this.editing) {
        await this.credit.update(this.editing.id, { name, phone, creditLimit });
        this.toast.success('Cliente actualizado');
      } else {
        await this.credit.create(name, phone, creditLimit);
        this.toast.success('Cliente creado');
      }
      this.showForm = false;
      await this.refresh();
    } catch (e: any) { this.toast.error(e?.message ?? 'No se pudo guardar'); }
    finally { this.working = false; }
  }

  async remove(c: CreditCustomer): Promise<void> {
    const ok = await this.confirm.confirm({
      title: 'Eliminar cliente',
      message: `¿Eliminar a "${c.name}"? Se borra también su historial de fiado. Esta acción no se puede deshacer.`,
      confirmText: 'Eliminar', cancelText: 'Cancelar', danger: true
    });
    if (!ok) return;
    try {
      await this.credit.remove(c.id);
      this.toast.success('Cliente eliminado');
      await this.refresh();
    } catch (e: any) { this.toast.error(e?.message ?? 'No se pudo eliminar'); }
  }

  openPay(c: CreditCustomer): void { this.payCustomer = c; this.payAmount = null; }

  async registerPayment(): Promise<void> {
    if (!this.payCustomer || !(Number(this.payAmount) > 0)) return;
    this.working = true;
    try {
      await this.credit.pay(this.payCustomer.id, Number(this.payAmount), 'Abono');
      this.payCustomer = null;
      this.toast.success('Abono registrado');
      await this.refresh();
    } catch (e: any) { this.toast.error(e?.message ?? 'No se pudo registrar'); }
    finally { this.working = false; }
  }

  async openHistory(c: CreditCustomer): Promise<void> {
    this.historyCustomer = c;
    this.reversing = null;
    this.txs = [];   // no mostrar los del cliente anterior si falla la carga
    await this.loadTxs();
  }

  private async loadTxs(): Promise<void> {
    if (!this.historyCustomer) return;
    this.txLoading = true;
    try {
      this.txs = await this.credit.transactions(this.historyCustomer.id);
      this.reversed = new Set(this.txs.map(t => t.reversalOf).filter((id): id is string => !!id));
    } catch (e: any) { this.toast.error(e?.message ?? 'No se pudieron cargar los movimientos'); }
    finally { this.txLoading = false; }
  }

  txLabel(t: CreditTransaction): string { return TX_LABELS[t.type]; }

  txTone(t: CreditTransaction): string { return TX_TONES[t.type]; }

  canReverse(t: CreditTransaction): boolean {
    return this.canManage && t.type !== 'reversal' && !this.reversed.has(t.id);
  }

  startReverse(t: CreditTransaction): void {
    this.reversing = this.reversing?.id === t.id ? null : t;
    this.reverseReason = '';
  }

  async confirmReverse(): Promise<void> {
    if (!this.reversing) return;
    this.working = true;
    try {
      await this.credit.reverse(this.reversing.id, this.reverseReason.trim());
      this.toast.success('Movimiento anulado');
      this.reversing = null;
      await Promise.all([this.refresh(), this.loadTxs()]);
      this.historyCustomer = this.customers.find(c => c.id === this.historyCustomer?.id) ?? this.historyCustomer;
    } catch (e: any) { this.toast.error(e?.message ?? 'No se pudo anular'); }
    finally { this.working = false; }
  }
}

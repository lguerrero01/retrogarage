import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule, Landmark, Banknote, Smartphone, Wallet, Plus, X, Pencil, Trash2, ArrowDownLeft, ArrowUpRight, Receipt, ArrowLeftRight } from 'lucide-angular';
import { BusinessAccountService } from '../../services/business-account.service';
import { CurrencyService } from '../../services/currency.service';
import { ToastService } from '../../services/toast.service';
import { ConfirmDialogService } from '../../services/confirm-dialog.service';
import { BusinessAccount, AccountKind, AccountCurrency } from '../../models/types';

type MoveType = 'deposit' | 'withdrawal' | 'expense';

@Component({
  selector: 'app-cuentas-view',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  template: `
    <div class="page">
      <div class="flex items-center justify-between mb-4">
        <div class="flex items-center gap-2">
          <lucide-icon [img]="Landmark" class="h-6 w-6 text-brand-indigo"></lucide-icon>
          <h1 class="text-xl font-black text-gray-900">Cuentas del negocio</h1>
        </div>
        <button (click)="openNew()"
          class="flex items-center gap-1.5 bg-brand-indigo text-white text-sm font-bold px-3 py-2 rounded-xl press-effect">
          <lucide-icon [img]="Plus" class="h-4 w-4"></lucide-icon>Cuenta
        </button>
      </div>

      <!-- Patrimonio total -->
      <div class="bg-gradient-to-r from-brand-indigo to-brand-purple text-white rounded-3xl p-5 mb-4 lg:mb-6">
        <p class="text-xs opacity-80">Patrimonio total (≈ USD)</p>
        <p class="text-3xl font-black">\${{ totalUsdEquiv.toFixed(2) }}</p>
        <div class="mt-1 flex gap-4 text-xs opacity-90">
          <span>Divisas \${{ totalUsd.toFixed(2) }}</span>
          <span>Bolívares Bs {{ totalBs | number:'1.2-2' }}</span>
        </div>
      </div>

      <div *ngIf="!loading && !accounts.length" class="text-center py-12 text-gray-400">
        <lucide-icon [img]="Landmark" class="h-10 w-10 mx-auto mb-3 opacity-40"></lucide-icon>
        <p class="font-semibold">Sin cuentas todavía.</p>
      </div>

      <div class="card-grid">
      <div *ngFor="let a of accounts; trackBy: trackById" class="bg-white rounded-2xl shadow-sm p-4">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="h-9 w-9 rounded-full bg-brand-indigo/10 text-brand-indigo flex items-center justify-center flex-shrink-0">
              <lucide-icon [img]="kindIcon(a.kind)" class="h-4 w-4"></lucide-icon>
            </span>
            <div class="min-w-0">
              <p class="font-bold text-gray-800 truncate">{{ a.name }}</p>
              <p class="text-xs text-gray-400">{{ kindLabel(a.kind) }} · {{ a.currency === 'USD' ? 'Divisas' : 'Bolívares' }}</p>
            </div>
          </div>
          <div class="flex items-center gap-1 flex-shrink-0">
            <p class="text-lg font-black mr-1" [class]="a.balance < 0 ? 'text-brand-orange' : 'text-gray-900'">{{ fmt(a) }}</p>
            <button (click)="openEdit(a)" aria-label="Editar cuenta" title="Editar"
              class="h-9 w-9 flex items-center justify-center rounded-lg text-gray-400 hover:text-brand-indigo hover:bg-gray-100 press-effect">
              <lucide-icon [img]="Pencil" class="h-4 w-4"></lucide-icon>
            </button>
            <button (click)="deleteAccount(a)" aria-label="Eliminar cuenta" title="Eliminar"
              class="h-9 w-9 flex items-center justify-center rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 press-effect">
              <lucide-icon [img]="Trash2" class="h-4 w-4"></lucide-icon>
            </button>
          </div>
        </div>
        <div class="mt-3 grid grid-cols-4 gap-1.5">
          <button (click)="openMove(a, 'deposit')" class="flex flex-col items-center gap-0.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 text-[11px] font-bold press-effect">
            <lucide-icon [img]="ArrowDownLeft" class="h-4 w-4"></lucide-icon>Depósito
          </button>
          <button (click)="openMove(a, 'withdrawal')" class="flex flex-col items-center gap-0.5 py-1.5 rounded-lg bg-amber-50 text-amber-700 text-[11px] font-bold press-effect">
            <lucide-icon [img]="ArrowUpRight" class="h-4 w-4"></lucide-icon>Retiro
          </button>
          <button (click)="openMove(a, 'expense')" class="flex flex-col items-center gap-0.5 py-1.5 rounded-lg bg-red-50 text-red-700 text-[11px] font-bold press-effect">
            <lucide-icon [img]="Receipt" class="h-4 w-4"></lucide-icon>Gasto
          </button>
          <button (click)="openTransfer(a)" [disabled]="!transferTargets(a).length"
            class="flex flex-col items-center gap-0.5 py-1.5 rounded-lg bg-brand-indigo/5 text-brand-indigo text-[11px] font-bold press-effect disabled:opacity-40">
            <lucide-icon [img]="ArrowLeftRight" class="h-4 w-4"></lucide-icon>Transferir
          </button>
        </div>
      </div>
      </div>
    </div>

    <!-- Modal nueva cuenta / editar -->
    <div *ngIf="showNew" (click)="showNew = false" class="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div (click)="$event.stopPropagation()" class="bg-white w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl animate-slideUp">
        <div class="flex items-center justify-between mb-4">
          <h2 class="text-lg font-black text-gray-900">{{ editingId ? 'Editar cuenta' : 'Nueva cuenta' }}</h2>
          <button (click)="showNew = false" class="text-gray-400 press-effect"><lucide-icon [img]="X" class="h-6 w-6"></lucide-icon></button>
        </div>
        <input [(ngModel)]="newName" placeholder="Nombre (ej. Banco Mercantil)"
          class="w-full mb-3 px-3 py-2.5 rounded-xl border-2 border-gray-100 focus:border-brand-indigo outline-none font-semibold">
        <div class="grid grid-cols-2 gap-2 mb-3">
          <select [(ngModel)]="newKind" class="px-3 py-2.5 rounded-xl border-2 border-gray-100 focus:border-brand-indigo outline-none font-semibold text-sm">
            <option value="bank">Banco</option>
            <option value="cash">Efectivo</option>
            <option value="mobile">Pago Móvil</option>
            <option value="other">Otro</option>
          </select>
          <select [(ngModel)]="newCurrency" [disabled]="!!editingId" title="{{ editingId ? 'La moneda no se cambia: el historial está en esa moneda' : '' }}" class="disabled:bg-gray-50 disabled:text-gray-400 px-3 py-2.5 rounded-xl border-2 border-gray-100 focus:border-brand-indigo outline-none font-semibold text-sm">
            <option value="USD">Divisas ($)</option>
            <option value="BS">Bolívares (Bs)</option>
          </select>
        </div>
        <ng-container *ngIf="!editingId; else editHint">
          <label class="block text-xs font-bold text-gray-500 uppercase mb-1">Saldo inicial</label>
          <input type="number" min="0" step="0.01" [(ngModel)]="newOpening"
            class="w-full mb-5 px-3 py-2.5 rounded-xl border-2 border-gray-100 focus:border-brand-indigo outline-none font-semibold">
        </ng-container>
        <ng-template #editHint>
          <p class="text-xs text-gray-500 mb-5">El saldo se ajusta con depósitos, retiros o gastos.</p>
        </ng-template>
        <button (click)="saveAccount()" [disabled]="!newName.trim() || working"
          class="w-full py-3 rounded-xl bg-brand-indigo text-white font-bold press-effect disabled:opacity-50">{{ editingId ? 'Guardar cambios' : 'Crear cuenta' }}</button>
      </div>
    </div>

    <!-- Modal movimiento (depósito/retiro/gasto) -->
    <div *ngIf="moveAccount as acc" (click)="moveAccount = null" class="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div (click)="$event.stopPropagation()" class="bg-white w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl animate-slideUp">
        <div class="flex items-center justify-between mb-1">
          <h2 class="text-lg font-black text-gray-900">{{ moveLabel(moveType) }} · {{ acc.name }}</h2>
          <button (click)="moveAccount = null" class="text-gray-400 press-effect"><lucide-icon [img]="X" class="h-6 w-6"></lucide-icon></button>
        </div>
        <p class="text-xs text-gray-500 mb-3">Saldo actual <b>{{ fmt(acc) }}</b></p>
        <input type="number" min="0" step="0.01" [(ngModel)]="moveAmount" placeholder="Monto ({{ acc.currency === 'USD' ? '$' : 'Bs' }})"
          class="w-full mb-3 px-3 py-2.5 rounded-xl border-2 border-gray-100 focus:border-brand-indigo outline-none font-semibold">
        <input [(ngModel)]="moveNote" placeholder="Nota (opcional)"
          class="w-full mb-4 px-3 py-2.5 rounded-xl border-2 border-gray-100 focus:border-brand-indigo outline-none font-semibold">
        <button (click)="doMove()" [disabled]="!(moveAmount && moveAmount > 0) || working"
          class="w-full py-3 rounded-xl text-white font-bold press-effect disabled:opacity-50"
          [class]="moveType === 'deposit' ? 'bg-emerald-600' : 'bg-brand-orange'">
          {{ working ? 'Registrando…' : 'Registrar ' + moveLabel(moveType).toLowerCase() }}
        </button>
      </div>
    </div>

    <!-- Modal transferencia -->
    <div *ngIf="transferFrom as src" (click)="transferFrom = null" class="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div (click)="$event.stopPropagation()" class="bg-white w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl animate-slideUp">
        <div class="flex items-center justify-between mb-1">
          <h2 class="text-lg font-black text-gray-900">Transferir</h2>
          <button (click)="transferFrom = null" class="text-gray-400 press-effect"><lucide-icon [img]="X" class="h-6 w-6"></lucide-icon></button>
        </div>
        <p class="text-xs text-gray-500 mb-3">Desde <b>{{ src.name }}</b> ({{ fmt(src) }}) · misma moneda</p>
        <label class="block text-xs font-bold text-gray-500 uppercase mb-1">Cuenta destino</label>
        <select [(ngModel)]="transferToId" class="w-full mb-3 px-3 py-2.5 rounded-xl border-2 border-gray-100 focus:border-brand-indigo outline-none font-semibold text-sm">
          <option value="">Elegir…</option>
          <option *ngFor="let t of transferTargets(src)" [value]="t.id">{{ t.name }} ({{ fmt(t) }})</option>
        </select>
        <input type="number" min="0" step="0.01" [(ngModel)]="transferAmount" placeholder="Monto ({{ src.currency === 'USD' ? '$' : 'Bs' }})"
          class="w-full mb-3 px-3 py-2.5 rounded-xl border-2 border-gray-100 focus:border-brand-indigo outline-none font-semibold">
        <input [(ngModel)]="transferNote" placeholder="Nota (opcional)"
          class="w-full mb-4 px-3 py-2.5 rounded-xl border-2 border-gray-100 focus:border-brand-indigo outline-none font-semibold">
        <button (click)="doTransfer()" [disabled]="!transferToId || !(transferAmount && transferAmount > 0) || working"
          class="w-full py-3 rounded-xl bg-brand-indigo text-white font-bold press-effect disabled:opacity-50">
          {{ working ? 'Transfiriendo…' : 'Transferir' }}
        </button>
      </div>
    </div>
  `
})
export class CuentasViewComponent implements OnInit {
  Landmark = Landmark; Banknote = Banknote; Smartphone = Smartphone; Wallet = Wallet;
  Plus = Plus; X = X; ArrowDownLeft = ArrowDownLeft; ArrowUpRight = ArrowUpRight;
  Receipt = Receipt; ArrowLeftRight = ArrowLeftRight; Pencil = Pencil; Trash2 = Trash2;

  accounts: BusinessAccount[] = [];
  loading = true;
  working = false;

  showNew = false;
  editingId: string | null = null;
  newName = ''; newKind: AccountKind = 'bank'; newCurrency: AccountCurrency = 'USD'; newOpening: number | null = null;

  moveAccount: BusinessAccount | null = null;
  moveType: MoveType = 'deposit';
  moveAmount: number | null = null;
  moveNote = '';

  transferFrom: BusinessAccount | null = null;
  transferToId = '';
  transferAmount: number | null = null;
  transferNote = '';

  constructor(
    private accountsSvc: BusinessAccountService,
    private currency: CurrencyService,
    private toast: ToastService,
    private confirm: ConfirmDialogService
  ) {}

  ngOnInit(): void {
    this.currency.ensureLoaded();
    this.refresh();
  }

  get totalUsd(): number { return this.accounts.filter(a => a.currency === 'USD').reduce((s, a) => s + a.balance, 0); }
  get totalBs(): number { return this.accounts.filter(a => a.currency === 'BS').reduce((s, a) => s + a.balance, 0); }
  get totalUsdEquiv(): number {
    const rate = this.currency.rate;
    return this.totalUsd + (rate > 0 ? this.totalBs / rate : 0);
  }

  kindLabel(k: AccountKind): string {
    return { bank: 'Banco', cash: 'Efectivo', mobile: 'Pago Móvil', other: 'Otro' }[k];
  }
  kindIcon(k: AccountKind): any {
    return { bank: this.Landmark, cash: this.Banknote, mobile: this.Smartphone, other: this.Wallet }[k];
  }
  fmt(a: BusinessAccount): string {
    return a.currency === 'USD'
      ? '$' + a.balance.toFixed(2)
      : 'Bs ' + a.balance.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  moveLabel(t: MoveType): string {
    return { deposit: 'Depósito', withdrawal: 'Retiro', expense: 'Gasto' }[t];
  }
  transferTargets(a: BusinessAccount): BusinessAccount[] {
    return this.accounts.filter(x => x.id !== a.id && x.currency === a.currency);
  }

  trackById = (_: number, a: BusinessAccount) => a.id;

  async refresh(): Promise<void> {
    this.loading = true;
    try { this.accounts = await this.accountsSvc.list(); }
    catch (e: any) { this.toast.error(e?.message ?? 'Error al cargar'); }
    finally { this.loading = false; }
  }

  openNew(): void {
    this.editingId = null;
    this.newName = ''; this.newKind = 'bank'; this.newCurrency = 'USD'; this.newOpening = null; this.showNew = true;
  }

  openEdit(a: BusinessAccount): void {
    this.editingId = a.id;
    this.newName = a.name; this.newKind = a.kind; this.newCurrency = a.currency; this.showNew = true;
  }

  async saveAccount(): Promise<void> {
    const name = this.newName.trim();
    this.working = true;
    try {
      if (this.editingId) {
        const id = this.editingId, kind = this.newKind;
        await this.accountsSvc.update(id, name, kind);
        this.accounts = this.accounts.map(a => a.id === id ? { ...a, name, kind } : a);
        this.toast.success('Cuenta actualizada');
      } else {
        const created = await this.accountsSvc.create(name, this.newKind, this.newCurrency, Number(this.newOpening) || 0);
        this.accounts = [...this.accounts, created];
        this.toast.success('Cuenta creada');
      }
      this.showNew = false;
    } catch (e: any) { this.toast.error(e?.message ?? 'No se pudo guardar'); }
    finally { this.working = false; }
  }

  async deleteAccount(a: BusinessAccount): Promise<void> {
    if (a.balance !== 0) {
      this.toast.error(`"${a.name}" tiene saldo ${this.fmt(a)}. Déjala en 0 (retiro o transferencia) antes de eliminarla.`);
      return;
    }
    const ok = await this.confirm.confirm({
      title: 'Eliminar cuenta',
      message: `Se eliminará "${a.name}" junto con todo su historial de movimientos. No se puede deshacer.`,
      confirmText: 'Eliminar',
      danger: true
    });
    if (!ok) return;
    try {
      await this.accountsSvc.remove(a.id);
      this.accounts = this.accounts.filter(x => x.id !== a.id);
      this.toast.success('Cuenta eliminada');
    } catch (e: any) { this.toast.error(e?.message ?? 'No se pudo eliminar'); }
  }

  openMove(a: BusinessAccount, type: MoveType): void {
    this.moveAccount = a; this.moveType = type; this.moveAmount = null; this.moveNote = '';
  }

  async doMove(): Promise<void> {
    if (!this.moveAccount || !(Number(this.moveAmount) > 0)) return;
    this.working = true;
    try {
      await this.accountsSvc.move(this.moveAccount.id, this.moveType, Number(this.moveAmount), this.moveNote.trim());
      this.moveAccount = null;
      this.toast.success(this.moveLabel(this.moveType) + ' registrado');
      await this.refresh();
    } catch (e: any) { this.toast.error(e?.message ?? 'No se pudo registrar'); }
    finally { this.working = false; }
  }

  openTransfer(a: BusinessAccount): void {
    this.transferFrom = a; this.transferToId = ''; this.transferAmount = null; this.transferNote = '';
  }

  async doTransfer(): Promise<void> {
    if (!this.transferFrom || !this.transferToId || !(Number(this.transferAmount) > 0)) return;
    this.working = true;
    try {
      await this.accountsSvc.transfer(this.transferFrom.id, this.transferToId, Number(this.transferAmount), this.transferNote.trim());
      this.transferFrom = null;
      this.toast.success('Transferencia registrada');
      await this.refresh();
    } catch (e: any) { this.toast.error(e?.message ?? 'No se pudo transferir'); }
    finally { this.working = false; }
  }
}

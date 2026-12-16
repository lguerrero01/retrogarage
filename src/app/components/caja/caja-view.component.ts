import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule, Wallet, Plus, Minus, Lock, Unlock, X, TrendingUp, TrendingDown, FileText } from 'lucide-angular';
import { CashRegisterService } from '../../services/cash-register.service';
import { CurrencyService } from '../../services/currency.service';
import { ToastService } from '../../services/toast.service';
import { AuthService } from '../../services/auth.service';
import { CashRegister, CashMovement, CashReport } from '../../models/types';

@Component({
  selector: 'app-caja-view',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  template: `
    <div class="page">
      <div class="flex items-center gap-2 mb-4">
        <lucide-icon [img]="Wallet" class="h-6 w-6 text-brand-indigo"></lucide-icon>
        <h1 class="text-xl font-black text-gray-900">Caja</h1>
      </div>

      <div class="lg:grid lg:grid-cols-5 lg:gap-6 lg:items-start">
      <div class="lg:col-span-3">
      <!-- Sin caja abierta: abrir -->
      <div *ngIf="!loading && !active" class="bg-white rounded-2xl shadow p-5 mb-4">
        <h2 class="font-bold text-gray-800 mb-1">Abrir caja</h2>
        <p class="text-xs text-gray-500 mb-3">Ingresa el fondo inicial (base de caja) en USD.</p>
        <div class="flex gap-2">
          <div class="relative flex-1">
            <span class="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">$</span>
            <input type="number" min="0" step="0.01" [(ngModel)]="baseInput" placeholder="0.00"
              class="w-full pl-7 pr-3 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-brand-indigo outline-none">
          </div>
          <button (click)="openRegister()" [disabled]="working"
            class="flex items-center gap-2 bg-brand-indigo text-white font-bold px-4 rounded-xl press-effect disabled:opacity-50">
            <lucide-icon [img]="Unlock" class="h-4 w-4"></lucide-icon>Abrir
          </button>
        </div>
      </div>

      <!-- Caja abierta -->
      <ng-container *ngIf="active as reg">
        <div class="bg-gradient-to-r from-brand-indigo to-brand-purple text-white rounded-3xl p-5 mb-4">
          <div class="flex items-center justify-between">
            <div>
              <p class="text-xs opacity-80">Caja abierta · {{ reg.cashierName }}</p>
              <p class="text-sm font-semibold">Desde {{ reg.openedAt | date:'dd/MM HH:mm' }}</p>
            </div>
            <div class="text-right">
              <p class="text-xs opacity-80">Base</p>
              <p class="text-2xl font-black">\${{ reg.baseAmount.toFixed(2) }}</p>
            </div>
          </div>
          <div class="mt-3 flex gap-4 text-sm">
            <span class="flex items-center gap-1"><lucide-icon [img]="TrendingUp" class="h-4 w-4"></lucide-icon> Entradas \${{ totalIn.toFixed(2) }}</span>
            <span class="flex items-center gap-1"><lucide-icon [img]="TrendingDown" class="h-4 w-4"></lucide-icon> Salidas \${{ totalOut.toFixed(2) }}</span>
          </div>
        </div>

        <!-- Movimiento -->
        <div class="bg-white rounded-2xl shadow p-4 mb-3">
          <div class="flex gap-2 mb-2">
            <button (click)="movType = 'in'" class="flex-1 py-2 rounded-xl text-sm font-bold press-effect"
              [class]="movType === 'in' ? 'bg-emerald-500 text-white' : 'bg-gray-100 text-gray-500'">Entrada</button>
            <button (click)="movType = 'out'" class="flex-1 py-2 rounded-xl text-sm font-bold press-effect"
              [class]="movType === 'out' ? 'bg-brand-orange text-white' : 'bg-gray-100 text-gray-500'">Salida (gasto)</button>
          </div>
          <div class="flex gap-2">
            <div class="relative w-28">
              <span class="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">$</span>
              <input type="number" min="0" step="0.01" [(ngModel)]="movAmount" placeholder="0.00"
                class="w-full pl-7 pr-2 py-2.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-brand-orange outline-none text-sm">
            </div>
            <input [(ngModel)]="movReason" placeholder="Motivo (ej. compra hielo)"
              class="flex-1 px-3 py-2.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-brand-orange outline-none text-sm">
            <button (click)="addMovement()" [disabled]="working"
              class="bg-brand-indigo text-white font-bold px-3 rounded-xl press-effect disabled:opacity-50">
              <lucide-icon [img]="Plus" class="h-4 w-4"></lucide-icon>
            </button>
          </div>
        </div>

        <!-- Lista de movimientos -->
        <div *ngFor="let m of movements" class="flex items-center justify-between bg-white rounded-xl px-4 py-2.5 mb-1.5 shadow-sm">
          <div class="flex items-center gap-2 min-w-0">
            <span class="h-7 w-7 rounded-full flex items-center justify-center flex-shrink-0"
              [class]="m.type === 'in' ? 'bg-emerald-100 text-emerald-600' : 'bg-red-100 text-red-600'">
              <lucide-icon [img]="m.type === 'in' ? Plus : Minus" class="h-4 w-4"></lucide-icon>
            </span>
            <span class="text-sm text-gray-700 truncate">{{ m.reason || 'Sin motivo' }}</span>
          </div>
          <span class="text-sm font-bold flex-shrink-0" [class]="m.type === 'in' ? 'text-emerald-600' : 'text-red-600'">
            {{ m.type === 'in' ? '+' : '−' }}\${{ m.amount.toFixed(2) }}
          </span>
        </div>

        <button (click)="openReport(reg.id, 'X')"
          class="w-full mt-3 flex items-center justify-center gap-2 py-3 rounded-xl bg-white border-2 border-brand-indigo text-brand-indigo font-bold press-effect">
          <lucide-icon [img]="FileText" class="h-5 w-5"></lucide-icon>Ver corte X (lectura)
        </button>

        <button (click)="showClose = true"
          class="w-full mt-2 flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-600 text-white font-bold press-effect">
          <lucide-icon [img]="Lock" class="h-5 w-5"></lucide-icon>Cerrar caja (cuadre ciego)
        </button>
      </ng-container>
      </div>

      <!-- Reporte Z: cierres previos -->
      <div *ngIf="closedRegisters.length" class="mt-8 lg:mt-0 lg:col-span-2">
        <h2 class="text-sm font-bold text-gray-500 uppercase mb-2">Cierres anteriores</h2>
        <div *ngFor="let r of closedRegisters" class="bg-white rounded-2xl shadow-sm p-4 mb-2">
          <div class="flex items-center justify-between mb-1">
            <span class="text-sm font-semibold text-gray-700">{{ r.cashierName }} · {{ r.closedAt | date:'dd/MM HH:mm' }}</span>
            <span class="text-sm font-black px-2 py-0.5 rounded-full"
              [class]="r.differential === 0 ? 'bg-gray-100 text-gray-600' : r.differential > 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'">
              {{ r.differential > 0 ? 'Sobrante' : r.differential < 0 ? 'Faltante' : 'Cuadrada' }} \${{ absDiff(r).toFixed(2) }}
            </span>
          </div>
          <div class="text-xs text-gray-500 flex flex-wrap gap-x-4">
            <span>Base \${{ r.baseAmount.toFixed(2) }}</span>
            <span>Esperado \${{ r.expectedCash.toFixed(2) }}</span>
            <span>Contado \${{ r.countedCash.toFixed(2) }}</span>
            <span>POS \${{ r.countedPos.toFixed(2) }}</span>
          </div>
          <button (click)="openReport(r.id, 'Z')"
            class="mt-2 flex items-center gap-1.5 text-xs font-bold text-brand-indigo press-effect">
            <lucide-icon [img]="FileText" class="h-3.5 w-3.5"></lucide-icon>Ver reporte Z
          </button>
        </div>
      </div>
      </div>
    </div>

    <!-- Modal cierre ciego -->
    <div *ngIf="showClose" (click)="showClose = false"
      class="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div (click)="$event.stopPropagation()"
        class="bg-white w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl animate-slideUp">
        <div class="flex items-center justify-between mb-2">
          <h2 class="text-lg font-black text-gray-900">Cerrar caja</h2>
          <button (click)="showClose = false" class="text-gray-400 press-effect"><lucide-icon [img]="X" class="h-6 w-6"></lucide-icon></button>
        </div>
        <p class="text-xs text-gray-500 mb-4">Introduce cuánto dinero tienes <b>físicamente</b>. El sistema calculará el diferencial (no se muestra el esperado).</p>

        <label class="block text-xs font-bold text-gray-500 uppercase mb-1">Efectivo divisas ($)</label>
        <input type="number" min="0" step="0.01" [(ngModel)]="countedUsd"
          class="w-full mb-3 px-3 py-2.5 rounded-xl border-2 border-gray-100 focus:border-brand-indigo outline-none font-semibold">
        <label class="block text-xs font-bold text-gray-500 uppercase mb-1">Efectivo Bs</label>
        <input type="number" min="0" step="0.01" [(ngModel)]="countedBs"
          class="w-full mb-3 px-3 py-2.5 rounded-xl border-2 border-gray-100 focus:border-brand-indigo outline-none font-semibold">
        <label class="block text-xs font-bold text-gray-500 uppercase mb-1">Puntos de venta ($)</label>
        <input type="number" min="0" step="0.01" [(ngModel)]="countedPos"
          class="w-full mb-5 px-3 py-2.5 rounded-xl border-2 border-gray-100 focus:border-brand-indigo outline-none font-semibold">

        <button (click)="closeRegister()" [disabled]="working"
          class="w-full py-3 rounded-xl bg-emerald-600 text-white font-bold press-effect disabled:opacity-50">
          {{ working ? 'Cerrando…' : 'Cerrar caja' }}
        </button>
      </div>
    </div>

    <!-- Modal reporte X / Z -->
    <div *ngIf="report as rep" (click)="report = null"
      class="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div (click)="$event.stopPropagation()"
        class="bg-white w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl animate-slideUp max-h-[90vh] overflow-y-auto">
        <div class="flex items-center justify-between mb-1">
          <h2 class="text-lg font-black text-gray-900">
            Corte {{ reportKind }} <span class="text-gray-400 font-bold">· {{ reportKind === 'X' ? 'lectura' : 'cierre' }}</span>
          </h2>
          <button (click)="report = null" class="text-gray-400 press-effect"><lucide-icon [img]="X" class="h-6 w-6"></lucide-icon></button>
        </div>
        <p class="text-xs text-gray-500 mb-4">
          {{ rep.cashierName }} · {{ rep.openedAt | date:'dd/MM HH:mm' }}
          <span *ngIf="rep.closedAt"> → {{ rep.closedAt | date:'HH:mm' }}</span>
        </p>

        <!-- Ventas por método -->
        <p class="text-xs font-bold text-gray-500 uppercase mb-2">Ventas por método</p>
        <div *ngIf="!rep.byMethod.length" class="text-sm text-gray-400 mb-3">Sin cobros en el turno.</div>
        <div *ngFor="let m of rep.byMethod" class="flex items-center justify-between py-1.5 border-b border-gray-50 text-sm">
          <span class="text-gray-700">{{ methodLabel(m.method) }} <span class="text-gray-400">×{{ m.count }}</span></span>
          <span class="font-bold text-gray-800">\${{ m.amountUsd.toFixed(2) }}</span>
        </div>

        <div class="mt-3 space-y-1.5 text-sm">
          <div class="flex justify-between"><span class="text-gray-500">Ventas ({{ rep.txCount }} cobros)</span><span class="font-bold">\${{ rep.salesTotal.toFixed(2) }}</span></div>
          <div class="flex justify-between"><span class="text-gray-500">Propinas</span><span class="font-bold">\${{ rep.tipsTotal.toFixed(2) }}</span></div>
          <div class="flex justify-between"><span class="text-gray-500">Base de caja</span><span class="font-bold">\${{ rep.baseAmount.toFixed(2) }}</span></div>
          <div class="flex justify-between"><span class="text-gray-500">Entradas de caja</span><span class="font-bold text-emerald-600">+\${{ rep.cashIn.toFixed(2) }}</span></div>
          <div class="flex justify-between"><span class="text-gray-500">Salidas de caja</span><span class="font-bold text-red-600">−\${{ rep.cashOut.toFixed(2) }}</span></div>
        </div>

        <!-- Esperado / diferencial: solo en Z, o admin en X (cuadre ciego) -->
        <div *ngIf="reportKind === 'Z' || isAdmin" class="mt-3 pt-3 border-t border-gray-100 space-y-1.5 text-sm">
          <div class="flex justify-between">
            <span class="text-gray-500">Efectivo esperado en gaveta</span>
            <span class="font-black">\${{ rep.expectedCash.toFixed(2) }}</span>
          </div>
          <ng-container *ngIf="reportKind === 'Z'">
            <div class="flex justify-between"><span class="text-gray-500">Efectivo contado</span><span class="font-bold">\${{ rep.countedCash.toFixed(2) }}</span></div>
            <div class="flex justify-between items-center">
              <span class="text-gray-500">Diferencial</span>
              <span class="text-sm font-black px-2 py-0.5 rounded-full"
                [class]="rep.differential === 0 ? 'bg-gray-100 text-gray-600' : rep.differential > 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'">
                {{ rep.differential > 0 ? 'Sobrante' : rep.differential < 0 ? 'Faltante' : 'Cuadrada' }} \${{ absNum(rep.differential).toFixed(2) }}
              </span>
            </div>
          </ng-container>
        </div>

        <p *ngIf="reportKind === 'X' && !isAdmin" class="mt-3 text-[11px] text-gray-400 leading-snug">
          El efectivo esperado y el diferencial se calculan al cerrar la caja (cuadre ciego).
        </p>
      </div>
    </div>
  `
})
export class CajaViewComponent implements OnInit {
  Wallet = Wallet; Plus = Plus; Minus = Minus; Lock = Lock; Unlock = Unlock; X = X;
  TrendingUp = TrendingUp; TrendingDown = TrendingDown; FileText = FileText;

  report: CashReport | null = null;
  reportKind: 'X' | 'Z' = 'X';

  active: CashRegister | null = null;
  movements: CashMovement[] = [];
  closedRegisters: CashRegister[] = [];
  loading = true;
  working = false;

  baseInput: number | null = null;
  movType: 'in' | 'out' = 'in';
  movAmount: number | null = null;
  movReason = '';

  showClose = false;
  countedUsd: number | null = null;
  countedBs: number | null = null;
  countedPos: number | null = null;

  constructor(
    private cash: CashRegisterService,
    private currency: CurrencyService,
    private toast: ToastService,
    private auth: AuthService
  ) {}

  ngOnInit(): void {
    this.currency.ensureLoaded();
    this.refresh();
  }

  get totalIn(): number { return this.movements.filter(m => m.type === 'in').reduce((s, m) => s + m.amount, 0); }
  get totalOut(): number { return this.movements.filter(m => m.type === 'out').reduce((s, m) => s + m.amount, 0); }

  get isAdmin(): boolean { return this.auth.getCurrentUser()?.role === 'admin'; }

  absDiff(r: CashRegister): number { return Math.abs(r.differential); }
  absNum(n: number): number { return Math.abs(n); }

  methodLabel(m: string): string {
    const map: Record<string, string> = {
      cash_usd: 'Efectivo $', cash_bs: 'Efectivo Bs', pago_movil: 'Pago Móvil', card: 'Tarjeta', credit: 'Fiado'
    };
    return map[m] ?? m;
  }

  async openReport(id: string, kind: 'X' | 'Z'): Promise<void> {
    this.reportKind = kind;
    try {
      this.report = await this.cash.getReport(id);
    } catch (e: any) {
      this.toast.error(e?.message ?? 'No se pudo generar el reporte');
    }
  }

  async refresh(): Promise<void> {
    this.loading = true;
    try {
      this.active = await this.cash.getActive();
      this.movements = this.active ? await this.cash.getMovements(this.active.id) : [];
      const all = await this.cash.getRegisters();
      this.closedRegisters = all.filter(r => r.status === 'closed');
    } catch (e: any) {
      this.toast.error(e?.message ?? 'Error al cargar la caja');
    } finally {
      this.loading = false;
    }
  }

  async openRegister(): Promise<void> {
    this.working = true;
    try {
      await this.cash.openRegister(Number(this.baseInput) || 0, this.currency.rate);
      this.baseInput = null;
      this.toast.success('Caja abierta');
      await this.refresh();
    } catch (e: any) {
      this.toast.error(e?.message ?? 'No se pudo abrir la caja');
    } finally {
      this.working = false;
    }
  }

  async addMovement(): Promise<void> {
    if (!this.active || !(Number(this.movAmount) > 0)) return;
    this.working = true;
    try {
      await this.cash.addMovement(this.active.id, this.movType, Number(this.movAmount), this.movReason.trim());
      this.movAmount = null; this.movReason = '';
      this.movements = await this.cash.getMovements(this.active.id);
    } catch (e: any) {
      this.toast.error(e?.message ?? 'No se pudo registrar el movimiento');
    } finally {
      this.working = false;
    }
  }

  async closeRegister(): Promise<void> {
    if (!this.active) return;
    this.working = true;
    try {
      await this.cash.closeRegister(
        this.active.id, Number(this.countedUsd) || 0, Number(this.countedBs) || 0,
        Number(this.countedPos) || 0, this.currency.rate
      );
      this.showClose = false;
      this.countedUsd = this.countedBs = this.countedPos = null;
      this.toast.success('Caja cerrada · cuadre generado');
      await this.refresh();
    } catch (e: any) {
      this.toast.error(e?.message ?? 'No se pudo cerrar la caja');
    } finally {
      this.working = false;
    }
  }
}

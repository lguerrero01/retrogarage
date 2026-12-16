import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule, CreditCard, Plus, X, HandCoins } from 'lucide-angular';
import { CreditService } from '../../services/credit.service';
import { ToastService } from '../../services/toast.service';
import { CreditCustomer } from '../../models/types';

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
        <button (click)="openNew()"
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
            <button *ngIf="c.balance > 0" (click)="openPay(c)" class="text-xs font-bold text-brand-indigo flex items-center gap-1 justify-end">
              <lucide-icon [img]="HandCoins" class="h-3.5 w-3.5"></lucide-icon>Abonar
            </button>
          </div>
        </div>
        <div *ngIf="c.creditLimit > 0" class="mt-2 h-1.5 bg-gray-100 rounded-full overflow-hidden">
          <div class="h-full rounded-full" [class]="c.balance >= c.creditLimit ? 'bg-red-500' : 'bg-brand-gold'"
               [style.width.%]="pct(c)"></div>
        </div>
      </div>
      </div>
    </div>

    <!-- Modal nuevo cliente -->
    <div *ngIf="showNew" (click)="showNew = false" class="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div (click)="$event.stopPropagation()" class="bg-white w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl animate-slideUp">
        <div class="flex items-center justify-between mb-4">
          <h2 class="text-lg font-black text-gray-900">Nuevo cliente de crédito</h2>
          <button (click)="showNew = false" class="text-gray-400 press-effect"><lucide-icon [img]="X" class="h-6 w-6"></lucide-icon></button>
        </div>
        <input [(ngModel)]="newName" placeholder="Nombre"
          class="w-full mb-3 px-3 py-2.5 rounded-xl border-2 border-gray-100 focus:border-brand-indigo outline-none font-semibold">
        <input [(ngModel)]="newPhone" placeholder="Teléfono"
          class="w-full mb-3 px-3 py-2.5 rounded-xl border-2 border-gray-100 focus:border-brand-indigo outline-none font-semibold">
        <label class="block text-xs font-bold text-gray-500 uppercase mb-1">Límite de crédito ($, 0 = sin límite)</label>
        <input type="number" min="0" step="0.01" [(ngModel)]="newLimit"
          class="w-full mb-5 px-3 py-2.5 rounded-xl border-2 border-gray-100 focus:border-brand-indigo outline-none font-semibold">
        <button (click)="createCustomer()" [disabled]="!newName.trim() || working"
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
  `
})
export class FiadoViewComponent implements OnInit {
  CreditCard = CreditCard; Plus = Plus; X = X; HandCoins = HandCoins;

  customers: CreditCustomer[] = [];
  loading = true;
  working = false;

  showNew = false;
  newName = ''; newPhone = ''; newLimit: number | null = null;

  payCustomer: CreditCustomer | null = null;
  payAmount: number | null = null;

  constructor(private credit: CreditService, private toast: ToastService) {}

  ngOnInit(): void { this.refresh(); }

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

  openNew(): void { this.newName = ''; this.newPhone = ''; this.newLimit = null; this.showNew = true; }

  async createCustomer(): Promise<void> {
    this.working = true;
    try {
      await this.credit.create(this.newName.trim(), this.newPhone.trim(), Number(this.newLimit) || 0);
      this.showNew = false;
      this.toast.success('Cliente creado');
      await this.refresh();
    } catch (e: any) { this.toast.error(e?.message ?? 'No se pudo crear'); }
    finally { this.working = false; }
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
}

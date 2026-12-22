import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription, combineLatest } from 'rxjs';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule, ArrowLeft, Plus, Receipt, CheckCircle, Clock, ArrowRightLeft, X, Split, Printer, Trash2, Wallet } from 'lucide-angular';
import { SessionService } from '../../services/session.service';
import { TableService } from '../../services/table.service';
import { AppService } from '../../services/app.service';
import { CurrencyService } from '../../services/currency.service';
import { PaymentService } from '../../services/payment.service';
import { CreditService } from '../../services/credit.service';
import { RestaurantConfigService } from '../../services/restaurant-config.service';
import { OutboxService } from '../../services/outbox.service';
import { ToastService } from '../../services/toast.service';
import { ConfirmDialogService } from '../../services/confirm-dialog.service';
import { ReceiptService } from '../../services/receipt.service';
import { ReceiptTemplatesService, ReceiptLineItem } from '../../services/receipt-templates.service';
import { TableSession, RestaurantTable, Order, PaymentMethod, PaymentEntry, CreditCustomer } from '../../models/types';

@Component({
  selector: 'app-session-detail',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  template: `
    <div class="page max-lg:pb-28">

      <button (click)="back()" class="flex items-center gap-1.5 text-gray-500 font-semibold text-sm mb-4 press-effect">
        <lucide-icon [img]="ArrowLeft" class="h-4 w-4"></lucide-icon>Mapa de mesas
      </button>

      <div *ngIf="!session" class="text-center py-20 text-gray-400">
        <lucide-icon [img]="Receipt" class="h-10 w-10 mx-auto mb-3 opacity-40"></lucide-icon>
        <p class="font-semibold">Esta cuenta ya no está abierta.</p>
      </div>

      <ng-container *ngIf="session as sess">
      <div class="lg:grid lg:grid-cols-3 lg:gap-6 lg:items-start">
        <!-- Resumen + acciones: columna fija a la derecha en escritorio -->
        <aside class="lg:order-2 lg:sticky-under-header">
        <!-- Cabecera -->
        <div class="bg-gradient-to-r from-brand-indigo to-brand-purple text-white rounded-3xl p-5 mb-4">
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

        <div class="hidden lg:block">
          <ng-container *ngTemplateOutlet="actions; context: { $implicit: sess }"></ng-container>
        </div>
        </aside>

        <div class="lg:col-span-2 lg:order-1">
        <!-- Rondas -->
        <div *ngIf="rounds.length === 0" class="text-center py-10 text-gray-400 bg-gray-50 rounded-2xl mb-4">
          <p class="font-semibold">Aún no hay pedidos en esta cuenta.</p>
          <p class="text-sm">Toca “Agregar pedido” para tomar la primera ronda.</p>
        </div>

        <div class="grid gap-3 xl:grid-cols-2 xl:items-start">
        <div *ngFor="let round of rounds; let i = index" class="bg-white border border-gray-100 rounded-2xl p-4 shadow-sm">
          <div class="flex items-center justify-between mb-2">
            <span class="text-xs font-bold text-gray-500 uppercase">Ronda {{ i + 1 }} · {{ round.timestamp | date:'HH:mm' }}</span>
            <div class="flex items-center gap-2">
              <button (click)="openMove(round)"
                      class="flex items-center gap-1 text-[11px] font-bold text-brand-indigo bg-brand-indigo/10 px-2 py-0.5 rounded-full press-effect">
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
        </div>
        </div>
      </div>
      </ng-container>
    </div>

    <!-- Barra de acciones -->
    <div *ngIf="session as sess"
         class="lg:hidden fixed bottom-16 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-gray-100 p-3">
      <div class="max-w-2xl mx-auto">
        <ng-container *ngTemplateOutlet="actions; context: { $implicit: sess }"></ng-container>
      </div>
    </div>

    <ng-template #actions let-sess>
      <div class="flex flex-wrap gap-2">
        <button (click)="addRound(sess)"
                class="flex-1 min-w-[45%] flex items-center justify-center gap-1.5 py-3 rounded-xl bg-brand-orange text-white font-bold press-effect">
          <lucide-icon [img]="Plus" class="h-5 w-5"></lucide-icon>Agregar pedido
        </button>
        <button (click)="openSplit()" [disabled]="rounds.length === 0"
                class="flex-1 min-w-[45%] flex items-center justify-center gap-1.5 py-3 rounded-xl bg-brand-indigo text-white font-bold press-effect disabled:opacity-50">
          <lucide-icon [img]="Split" class="h-5 w-5"></lucide-icon>Dividir
        </button>
        <button *ngIf="sess.status === 'open'" (click)="requestBill(sess)" [disabled]="working"
                class="flex-1 min-w-[45%] flex items-center justify-center gap-1.5 py-3 rounded-xl bg-amber-400 text-amber-900 font-bold press-effect disabled:opacity-50">
          <lucide-icon [img]="Receipt" class="h-5 w-5"></lucide-icon>Pedir cuenta
        </button>
        <button (click)="openCobro()" [disabled]="working || rounds.length === 0"
                class="flex-1 min-w-[45%] flex items-center justify-center gap-1.5 py-3 rounded-xl bg-emerald-600 text-white font-bold press-effect disabled:opacity-50">
          <lucide-icon [img]="Wallet" class="h-5 w-5"></lucide-icon>Cobrar
        </button>
      </div>
    </ng-template>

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
                  [class]="voidReason === r ? 'bg-brand-orange text-white' : 'bg-gray-100 text-gray-600'">{{ r }}</button>
        </div>
        <input [(ngModel)]="voidReason" placeholder="Motivo…"
               class="w-full mb-4 px-3 py-2.5 rounded-xl border-2 border-gray-100 focus:border-brand-orange outline-none font-semibold">
        <button (click)="confirmVoid()" [disabled]="!voidReason.trim() || working"
                class="w-full py-3 rounded-xl bg-red-600 text-white font-bold press-effect disabled:opacity-50">
          {{ working ? 'Anulando…' : 'Anular ronda' }}
        </button>
      </div>
    </div>

    <!-- Cobrar (pagos mixtos + propina) -->
    <div *ngIf="showCobro" (click)="showCobro = false"
         class="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div (click)="$event.stopPropagation()"
           class="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl animate-slideUp max-h-[92vh] overflow-y-auto">
        <div class="flex items-center justify-between mb-3">
          <h2 class="text-lg font-black text-gray-900">Cobrar · {{ tableLabel }}</h2>
          <button (click)="showCobro = false" class="text-gray-400 press-effect">
            <lucide-icon [img]="X" class="h-6 w-6"></lucide-icon>
          </button>
        </div>

        <!-- Descuento -->
        <p class="text-xs font-bold text-gray-500 uppercase mb-1.5">Descuento</p>
        <div class="flex gap-2 mb-2">
          <div class="flex rounded-xl bg-gray-100 p-0.5 flex-shrink-0">
            <button *ngFor="let m of discountModes" (click)="discountMode = m"
                    class="px-3 py-1.5 rounded-lg text-sm font-bold"
                    [ngClass]="discountMode === m ? 'bg-white text-brand-indigo shadow-sm' : 'text-gray-500'">{{ m }}</button>
          </div>
          <input type="number" min="0" [max]="discountMode === '%' ? 100 : total" step="0.5" [(ngModel)]="discountValue"
                 [placeholder]="discountMode === '%' ? '0 %' : '$ 0.00'"
                 class="flex-1 min-w-0 px-3 py-2 rounded-xl border-2 border-gray-100 focus:border-brand-indigo outline-none font-semibold">
        </div>
        <div *ngIf="discountAmount > 0" class="mb-3">
          <div class="flex flex-wrap gap-1.5 mb-1.5">
            <button *ngFor="let r of discountReasons" (click)="discountReason = r" class="chip chip-sm" [class.chip-on]="discountReason === r">{{ r }}</button>
          </div>
          <input [(ngModel)]="discountReason" placeholder="Motivo del descuento (obligatorio)" maxlength="120"
                 class="w-full px-3 py-2 rounded-xl border-2 outline-none text-sm"
                 [ngClass]="discountReason.trim() ? 'border-gray-100 focus:border-brand-indigo' : 'border-amber-300'">
        </div>

        <!-- Propina -->
        <p class="text-xs font-bold text-gray-500 uppercase mb-1.5">Propina</p>
        <div class="flex gap-2 mb-3">
          <button *ngFor="let p of [0,10,15]" (click)="tipMode = p"
                  class="flex-1 py-2 rounded-xl text-sm font-bold press-effect"
                  [class]="tipMode === p ? 'bg-brand-indigo text-white' : 'bg-gray-100 text-gray-600'">
            {{ p === 0 ? 'Sin' : p + '%' }}
          </button>
          <button (click)="tipMode = 'custom'"
                  class="flex-1 py-2 rounded-xl text-sm font-bold press-effect"
                  [class]="tipMode === 'custom' ? 'bg-brand-indigo text-white' : 'bg-gray-100 text-gray-600'">Otro</button>
        </div>
        <input *ngIf="tipMode === 'custom'" type="number" min="0" step="0.5" [(ngModel)]="tipCustom"
               placeholder="Propina en $"
               class="w-full mb-3 px-3 py-2 rounded-xl border-2 border-gray-100 focus:border-brand-indigo outline-none font-semibold">

        <!-- Totales -->
        <div class="bg-gray-50 rounded-2xl p-4 mb-4 space-y-1">
          <div class="flex justify-between text-sm text-gray-600"><span>Subtotal</span><span>\${{ total.toFixed(2) }}</span></div>
          <div *ngIf="discountAmount > 0" class="flex justify-between text-sm text-emerald-600"><span>Descuento</span><span>-\${{ discountAmount.toFixed(2) }}</span></div>
          <div class="flex justify-between text-sm text-gray-600"><span>Propina</span><span>\${{ tipAmount.toFixed(2) }}</span></div>
          <div class="flex justify-between text-lg font-black text-gray-900 pt-1 border-t border-gray-200">
            <span>Total</span><span>\${{ grandTotal.toFixed(2) }}</span>
          </div>
          <div *ngIf="currency.hasRate(); else noRate" class="flex justify-between text-lg font-black text-brand-indigo">
            <span>Total Bs</span><span>{{ currency.bsLabel(grandTotal) }}</span>
          </div>
          <ng-template #noRate>
            <p class="text-xs font-semibold text-amber-700 bg-amber-50 rounded-lg px-2 py-1.5">
              Sin tasa del día: no se puede mostrar ni cobrar en Bs. Cárgala en Admin.
            </p>
          </ng-template>
        </div>

        <!-- Métodos -->
        <p class="text-xs font-bold text-gray-500 uppercase mb-1.5">Pago (puede ser mixto)</p>
        <div class="space-y-2 mb-4">
          <div *ngFor="let m of methodDefs" class="flex items-center gap-2">
            <span class="text-sm font-semibold text-gray-700 w-32 flex-shrink-0">{{ m.label }}</span>
            <input type="number" min="0" step="0.01" [(ngModel)]="payInput[m.key]"
                   [disabled]="m.cur === 'bs' && !currency.hasRate()"
                   class="flex-1 min-w-0 px-3 py-2 rounded-xl border-2 border-gray-100 focus:border-brand-orange outline-none font-semibold disabled:bg-gray-100">
            <button (click)="fillRemaining(m.key)" [disabled]="m.cur === 'bs' && !currency.hasRate()"
                    class="text-[11px] font-bold text-brand-indigo bg-brand-indigo/10 px-2 py-1.5 rounded-lg flex-shrink-0 disabled:opacity-40">Resto</button>
          </div>
        </div>

        <!-- Resumen pago -->
        <div class="flex justify-between text-sm font-bold mb-1">
          <span class="text-gray-500">Pagado</span>
          <span class="text-gray-800">\${{ paidUsd.toFixed(2) }}<span *ngIf="currency.hasRate()"> · {{ currency.bsLabel(paidUsd) }}</span></span>
        </div>
        <div *ngIf="remainingUsd > 0.005" class="flex justify-between text-sm font-bold mb-1">
          <span class="text-red-500">Falta</span>
          <span class="text-red-600">\${{ remainingUsd.toFixed(2) }}<span *ngIf="currency.hasRate()"> · {{ currency.bsLabel(remainingUsd) }}</span></span>
        </div>
        <div *ngIf="vueltoUsd > 0.005" class="flex justify-between text-sm font-bold mb-1">
          <span class="text-emerald-600">Vuelto</span>
          <span class="text-emerald-700">\${{ vueltoUsd.toFixed(2) }}<span *ngIf="currency.hasRate()"> · {{ currency.bsLabel(vueltoUsd) }}</span></span>
        </div>

        <!-- Factura -->
        <div class="flex items-center gap-2 mt-4 mb-2">
          <button (click)="facturaIva = true"
                  class="flex-1 py-2 rounded-xl text-xs font-bold press-effect"
                  [class]="facturaIva ? 'bg-brand-indigo text-white' : 'bg-gray-100 text-gray-600'">Con IVA</button>
          <button (click)="facturaIva = false"
                  class="flex-1 py-2 rounded-xl text-xs font-bold press-effect"
                  [class]="!facturaIva ? 'bg-brand-indigo text-white' : 'bg-gray-100 text-gray-600'">Sin IVA</button>
          <button (click)="printFactura()"
                  class="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl bg-gray-100 text-gray-700 text-xs font-bold press-effect">
            <lucide-icon [img]="Printer" class="h-4 w-4"></lucide-icon>Factura
          </button>
        </div>

        <button (click)="settle(session!)" [disabled]="!canSettle || working"
                class="w-full mt-1 py-3 rounded-xl bg-emerald-600 text-white font-bold press-effect disabled:opacity-50">
          {{ working ? 'Registrando…' : 'Cobrar y cerrar mesa' }}
        </button>

        <!-- A la cuenta (fiado) -->
        <div *ngIf="creditCustomers.length" class="mt-3 pt-3 border-t border-gray-100">
          <p class="text-xs font-bold text-gray-500 uppercase mb-2">O cobrar a la cuenta (fiado)</p>
          <div class="flex gap-2">
            <select [(ngModel)]="selectedCreditId"
                    class="flex-1 min-w-0 px-3 py-2.5 rounded-xl border-2 border-gray-100 focus:border-brand-indigo outline-none text-sm">
              <option value="">Elegir cliente…</option>
              <option *ngFor="let c of creditCustomers" [value]="c.id">{{ c.name }} (debe \${{ c.balance.toFixed(2) }})</option>
            </select>
            <button (click)="payToAccount(session!)" [disabled]="!selectedCreditId || working"
                    class="bg-brand-orange text-white font-bold px-4 rounded-xl press-effect disabled:opacity-50 text-sm">A la cuenta</button>
          </div>
        </div>
        <button (click)="showCobro = false; closeSession(session!)" [disabled]="working"
                class="w-full mt-2 py-2 text-xs font-semibold text-gray-400 press-effect">Cerrar sin cobrar</button>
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
                        [class]="u.acct === i ? 'bg-brand-indigo text-white' : 'bg-gray-200 text-gray-500'">
                  {{ i + 1 }}
                </button>
              </div>
            </div>
          </div>
        </div>
        <button (click)="addAccount()" [disabled]="splitAccounts >= 8"
                class="mt-3 text-sm font-bold text-brand-indigo disabled:opacity-40">+ Agregar cuenta</button>

        <!-- Resumen por cuenta -->
        <div class="grid grid-cols-2 gap-2 mt-5">
          <div *ngFor="let i of accountIndexes" class="border-2 border-gray-100 rounded-xl p-3">
            <div class="flex items-center justify-between">
              <span class="text-xs font-bold text-gray-500 uppercase">Cuenta {{ i + 1 }}</span>
              <span class="text-lg font-black text-brand-orange">\${{ accountTotal(i).toFixed(2) }}</span>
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
        <button (click)="printSplit()" class="flex-1 flex items-center justify-center gap-1.5 py-3 rounded-xl bg-brand-orange text-white font-bold press-effect">
          <lucide-icon [img]="Printer" class="h-5 w-5"></lucide-icon>Imprimir cuentas
        </button>
      </div>
    </div>
  `
})
export class SessionDetailComponent implements OnInit, OnDestroy {
  ArrowLeft = ArrowLeft; Plus = Plus; Receipt = Receipt; CheckCircle = CheckCircle; Clock = Clock;
  ArrowRightLeft = ArrowRightLeft; X = X; Split = Split; Printer = Printer; Trash2 = Trash2; Wallet = Wallet;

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
    public currency: CurrencyService,
    private payments: PaymentService,
    private credit: CreditService,
    private receipts: ReceiptService,
    private templates: ReceiptTemplatesService,
    private outbox: OutboxService,
    private config: RestaurantConfigService
  ) {}

  // Fiado (a la cuenta)
  creditCustomers: CreditCustomer[] = [];
  selectedCreditId = '';

  private async loadCredit() {
    try { this.creditCustomers = await this.credit.list(); } catch { this.creditCustomers = []; }
  }

  async payToAccount(sess: TableSession) {
    if (this.outbox.blocked(this.sessionId)) return;
    if (!this.selectedCreditId) { this.toast.warning('Elige un cliente de crédito'); return; }
    if (this.discountReasonMissing()) return;
    this.working = true;
    try {
      const a = this.amounts();
      const rate = this.currency.rate;
      await this.credit.charge(this.selectedCreditId, a.total, `${this.tableLabel} · fiado`, sess.id);
      await this.payments.record({
        sessionId: sess.id, tableLabel: this.tableLabel, waiterName: '',
        ...a,
        exchangeRate: rate,
        methods: [{ method: 'credit', amountUsd: a.total, amountBs: +(a.total * rate).toFixed(2) }]
      });
      await this.sessionService.closeSession(sess);
      this.showCobro = false;
      this.toast.success('Cobrado a la cuenta · mesa cerrada');
      this.router.navigate(['/mesas']);
    } catch (e: any) {
      this.toast.error(e?.message ?? 'No se pudo cobrar a la cuenta');
    } finally {
      this.working = false;
    }
  }

  facturaIva = true;   // modo "con IVA" en la factura

  /** Ítems agrupados por nombre para la factura. */
  private facturaItems(): ReceiptLineItem[] {
    const map = new Map<string, ReceiptLineItem>();
    for (const round of this.rounds) {
      for (const it of round.items) {
        const g = map.get(it.name) ?? { name: it.name, qty: 0, total: 0 };
        g.qty += it.quantity;
        g.total += it.price * it.quantity;
        map.set(it.name, g);
      }
    }
    return [...map.values()];
  }

  printFactura() {
    this.receipts.print(this.templates.tableInvoice({
      tableLabel: this.tableLabel,
      customerName: this.session?.customerName,
      items: this.facturaItems(),
      subtotal: this.total,
      discount: this.discountAmount,
      tip: this.tipAmount,
      total: this.grandTotal,
      withIva: this.facturaIva
    }));
  }

  // ── Cobro (pagos mixtos + propina) ──────────────────────────
  showCobro = false;
  tipMode: number | 'custom' = 0;      // 0 | 10 | 15 | 'custom'
  tipCustom = 0;
  readonly discountModes = ['%', '$'] as const;
  readonly discountReasons = ['Cortesía', 'Cliente frecuente', 'Error en pedido', 'Empleado'];
  discountMode: '%' | '$' = '%';
  discountValue = 0;
  discountReason = '';
  payInput: Record<PaymentMethod, number> = { cash_usd: 0, cash_bs: 0, pago_movil: 0, card: 0, credit: 0 };

  readonly methodDefs: { key: PaymentMethod; label: string; cur: 'usd' | 'bs' }[] = [
    { key: 'cash_usd', label: 'Efectivo $', cur: 'usd' },
    { key: 'cash_bs', label: 'Efectivo Bs', cur: 'bs' },
    { key: 'pago_movil', label: 'Pago Móvil (Bs)', cur: 'bs' },
    { key: 'card', label: 'Tarjeta $', cur: 'usd' }
  ];

  /** Sin internet solo cobra el equipo de caja: dos equipos sin red podrían cobrar la misma mesa. */
  private canCharge(): boolean {
    if (this.config.isCashDevice()) {
      if (!this.outbox.hasRejected(this.sessionId)) return true;
      this.toast.warning('Hay un pedido de esta mesa que no se pudo guardar. Resuélvelo en el aviso de arriba antes de cobrar');
      return false;
    }
    return !this.outbox.blocked(this.sessionId, 'Sin internet solo se puede cobrar en el equipo de caja');
  }

  openCobro() {
    if (!this.canCharge()) return;
    this.tipMode = 0;
    this.tipCustom = 0;
    this.discountMode = '%';
    this.discountValue = 0;
    this.discountReason = '';
    this.payInput = { cash_usd: 0, cash_bs: 0, pago_movil: 0, card: 0, credit: 0 };
    this.selectedCreditId = '';
    this.showCobro = true;
    this.loadCredit();
  }

  /** Descuento en USD, acotado entre 0 y el subtotal. */
  get discountAmount(): number {
    const v = Math.max(0, Number(this.discountValue) || 0);
    const usd = this.discountMode === '%' ? this.total * Math.min(v, 100) / 100 : v;
    return Math.min(+usd.toFixed(2), this.total);
  }

  get missingDiscountReason(): boolean {
    return this.discountAmount > 0 && !this.discountReason.trim();
  }

  /** true (y avisa) si hay descuento sin motivo: la base de datos lo rechazaría igual. */
  private discountReasonMissing(): boolean {
    if (this.missingDiscountReason) this.toast.warning('Indica el motivo del descuento');
    return this.missingDiscountReason;
  }

  /** La propina en % se calcula sobre lo que efectivamente se cobra (con descuento). */
  get tipAmount(): number {
    if (this.tipMode === 'custom') return Math.max(0, Number(this.tipCustom) || 0);
    return (this.total - this.discountAmount) * (this.tipMode / 100);
  }

  get grandTotal(): number {
    return this.total - this.discountAmount + this.tipAmount;
  }

  /** Montos del cobro tal como se guardan en payments. */
  private amounts() {
    return {
      subtotal: this.total,
      discount: this.discountAmount,
      discountReason: this.discountAmount > 0 ? this.discountReason.trim() : '',
      tip: +this.tipAmount.toFixed(2),
      total: +this.grandTotal.toFixed(2),
    };
  }

  methodUsd(key: PaymentMethod): number {
    const raw = Number(this.payInput[key]) || 0;
    const def = this.methodDefs.find(m => m.key === key)!;
    return def.cur === 'usd' ? raw : this.currency.toUsd(raw);
  }

  get paidUsd(): number {
    return this.methodDefs.reduce((s, m) => s + this.methodUsd(m.key), 0);
  }

  get remainingUsd(): number {
    return Math.max(0, this.grandTotal - this.paidUsd);
  }

  get vueltoUsd(): number {
    return Math.max(0, this.paidUsd - this.grandTotal);
  }

  get canSettle(): boolean {
    return this.paidUsd >= this.grandTotal - 0.005 && (this.grandTotal > 0 || this.discountAmount > 0) && !this.missingDiscountReason;
  }

  /** Rellena un método con lo que falta por pagar (en su moneda). */
  fillRemaining(key: PaymentMethod) {
    const def = this.methodDefs.find(m => m.key === key)!;
    const remUsd = this.remainingUsd;
    this.payInput[key] = def.cur === 'usd' ? +remUsd.toFixed(2) : +(remUsd * this.currency.rate).toFixed(2);
  }

  async settle(sess: TableSession) {
    if (!this.canCharge() || this.discountReasonMissing()) return;
    if (!this.canSettle) { this.toast.warning('El monto pagado no cubre el total'); return; }
    this.working = true;
    try {
      const methods: PaymentEntry[] = this.methodDefs
        .filter(m => (Number(this.payInput[m.key]) || 0) > 0)
        .map(m => {
          const raw = Number(this.payInput[m.key]) || 0;
          const usd = this.methodUsd(m.key);
          return { method: m.key, amountUsd: +usd.toFixed(2), amountBs: +(m.cur === 'bs' ? raw : usd * this.currency.rate).toFixed(2) };
        });
      const result = await this.sessionService.settle(sess, this.rounds, {
        tableLabel: this.tableLabel, ...this.amounts(), exchangeRate: this.currency.rate, methods
      }, this.config.isCashDevice());
      this.showCobro = false;
      if (result === 'sent') this.toast.success('Cobro registrado');
      else if (result === 'queued') this.toast.warning('Cobro guardado en este equipo. Se enviará al volver la conexión: no lo cobres en otro.', 8000);
      else this.toast.warning('Se cortó la conexión y no se sabe si el cobro se guardó. Se confirmará al volver: no lo cobres de nuevo.', 8000);
      this.router.navigate(['/mesas']);
    } catch (e: any) {
      this.toast.error(e?.message ?? 'No se pudo registrar el cobro');
    } finally {
      this.working = false;
    }
  }

  ngOnInit() {
    this.sessionService.start();
    this.tableService.start();
    this.config.load().catch(() => {});   // tasa y equipo de caja al día antes de cobrar
    this.sessionId = this.route.snapshot.paramMap.get('id') ?? '';

    // Otro equipo ya había abierto esta mesa: se sigue en esa cuenta.
    this.subs.push(this.outbox.remapped$.subscribe(({ from, to }) => {
      if (from !== this.sessionId) return;
      this.sessionId = to;
      this.router.navigate(['/mesas/cuenta', to], { replaceUrl: true });
    }));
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
    if (!this.movingOrder || this.outbox.blocked(this.sessionId)) return;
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
    if (!order || !reason || this.outbox.blocked(this.sessionId)) return;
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
    this.receipts.print(this.templates.splitAccounts({
      tableLabel: this.tableLabel,
      accounts: this.accountIndexes.map(i => ({
        items: this.splitAccountItems(i),
        total: this.accountTotal(i)
      }))
    }));
  }

  /** Unidades de una subcuenta agrupadas por producto. */
  private splitAccountItems(i: number): ReceiptLineItem[] {
    const grouped = new Map<string, ReceiptLineItem>();
    for (const u of this.accountUnits(i)) {
      const g = grouped.get(u.name) ?? { name: u.name, qty: 0, total: 0 };
      g.qty++;
      g.total += u.price;
      grouped.set(u.name, g);
    }
    return [...grouped.values()];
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
    if (this.outbox.blocked(this.sessionId)) return;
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

import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule, BarChart3, Download, RefreshCw } from 'lucide-angular';
import { ReportService, SalesReport, ProductRow } from '../../services/report.service';
import { PAYMENT_METHOD_LABELS, ORDER_TYPE_LABELS } from '../../models/types';
import { dayKey, fromDayKey } from '../../utils/date';
import { ToastService } from '../../services/toast.service';

type Preset = 'hoy' | 'ayer' | '7d' | '30d' | 'mes';

@Component({
  selector: 'app-reportes-view',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  template: `
  <div class="page space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="flex items-center gap-2 text-2xl font-bold text-gray-900">
        <lucide-icon [img]="BarChart3" class="h-6 w-6 text-brand-indigo"></lucide-icon> Reportes
      </h1>
      <button (click)="exportCsv()" [disabled]="!report?.products?.length"
              class="flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40">
        <lucide-icon [img]="Download" class="h-4 w-4"></lucide-icon> CSV de productos
      </button>
    </div>

    <!-- Rango -->
    <div class="flex flex-wrap items-center gap-2">
      <button *ngFor="let p of presets" (click)="setPreset(p.id)" class="chip" [class.chip-on]="preset === p.id">
        {{ p.label }}
      </button>
      <div class="flex items-center gap-1.5 text-sm text-gray-500 ml-auto">
        <input type="date" [(ngModel)]="fromStr" (change)="custom()" class="rounded-lg border border-gray-200 px-2 py-1.5">
        <span>a</span>
        <input type="date" [(ngModel)]="toStr" (change)="custom()" class="rounded-lg border border-gray-200 px-2 py-1.5">
      </div>
    </div>

    <div *ngIf="loading" class="flex items-center gap-2 text-gray-400 text-sm">
      <lucide-icon [img]="RefreshCw" class="h-4 w-4 animate-spin"></lucide-icon> Calculando…
    </div>

    <ng-container *ngIf="report as r">
      <!-- KPIs -->
      <div class="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <div class="kpi"><p class="kpi-l">Ventas netas</p><p class="kpi-v">\${{ r.sales | number:'1.2-2' }}</p>
          <p *ngIf="r.discounts" class="text-[11px] text-gray-400 mt-0.5">ya restados \${{ r.discounts | number:'1.2-2' }} de descuentos</p></div>
        <div class="kpi"><p class="kpi-l">Pedidos</p><p class="kpi-v">{{ r.orders }}</p></div>
        <div class="kpi"><p class="kpi-l">Ticket promedio</p><p class="kpi-v">\${{ r.avgTicket | number:'1.2-2' }}</p></div>
        <div class="kpi"><p class="kpi-l">Propinas</p><p class="kpi-v">\${{ r.tips | number:'1.2-2' }}</p></div>
        <div class="kpi col-span-2 md:col-span-1">
          <p class="kpi-l">Margen bruto</p>
          <p class="kpi-v" [class.text-gray-300]="r.margin === null">{{ r.margin !== null ? (r.margin | number:'1.0-0') + '%' : '—' }}</p>
          <p class="text-[11px] text-gray-400 mt-0.5">{{ r.margin !== null ? 'sobre productos con receta' : 'carga recetas para verlo' }}</p>
        </div>
      </div>

      <div class="grid gap-6 lg:grid-cols-3">
        <!-- Ventas por día -->
        <section class="panel lg:col-span-2">
          <h2 class="panel-title">Ventas por día</h2>
          <div class="flex h-48 items-end gap-[2px]" role="list">
            <div *ngFor="let d of r.byDay" class="group relative flex h-full flex-1 items-end" role="listitem"
                 [attr.aria-label]="d.label + ': $' + d.sales.toFixed(2)">
              <div class="w-full rounded-t bg-brand-indigo/80 group-hover:bg-brand-indigo transition-colors"
                   [style.height.%]="pct(d.sales, r.maxDay)" [style.min-height.px]="d.sales ? 2 : 0"></div>
              <div class="tip">{{ d.label }}<br><b>\${{ d.sales | number:'1.2-2' }}</b> · {{ d.orders }} ped.</div>
            </div>
          </div>
          <div class="mt-1 flex justify-between text-[11px] text-gray-400">
            <span>{{ r.byDay[0].label }}</span><span>{{ r.byDay[r.byDay.length - 1].label }}</span>
          </div>
        </section>

        <!-- Horas pico -->
        <section class="panel">
          <h2 class="panel-title">Horas pico</h2>
          <div class="flex h-48 items-end gap-[2px]">
            <div *ngFor="let v of r.byHour; let h = index" class="group relative flex h-full flex-1 items-end">
              <div class="w-full rounded-t bg-brand-orange/80 group-hover:bg-brand-orange transition-colors"
                   [style.height.%]="pct(v, r.maxHour)" [style.min-height.px]="v ? 2 : 0"></div>
              <div class="tip">{{ h }}:00<br><b>\${{ v | number:'1.2-2' }}</b></div>
            </div>
          </div>
          <div class="mt-1 flex justify-between text-[11px] text-gray-400"><span>0h</span><span>12h</span><span>23h</span></div>
        </section>
      </div>

      <div class="grid gap-6 lg:grid-cols-3">
        <!-- Productos -->
        <section class="panel lg:col-span-2 overflow-x-auto">
          <h2 class="panel-title">Productos más vendidos</h2>
          <p *ngIf="!r.products.length" class="text-sm text-gray-400">Sin ventas en este rango.</p>
          <table *ngIf="r.products.length" class="w-full text-sm">
            <thead><tr class="text-left text-[11px] uppercase tracking-wide text-gray-400">
              <th class="py-2 font-semibold">Producto</th><th class="py-2 text-right font-semibold">Cant.</th>
              <th class="py-2 text-right font-semibold">Ingreso</th><th class="py-2 text-right font-semibold">Margen</th>
            </tr></thead>
            <tbody>
              <tr *ngFor="let p of (showAll ? r.products : r.products.slice(0, 10)); let i = index; trackBy: trackById" class="border-t border-gray-100">
                <td class="py-2 pr-2">
                  <div class="font-semibold text-gray-800">{{ i + 1 }}. {{ p.name }}</div>
                  <div class="mt-1 h-1.5 rounded-full bg-gray-100"><div class="h-full rounded-full bg-brand-indigo/70" [style.width.%]="pct(p.revenue, r.products[0].revenue)"></div></div>
                </td>
                <td class="py-2 text-right tabular-nums">{{ p.qty }}</td>
                <td class="py-2 text-right font-semibold tabular-nums">\${{ p.revenue | number:'1.2-2' }}</td>
                <td class="py-2 text-right tabular-nums" [ngClass]="p.margin !== null ? 'text-gray-700' : 'text-gray-300'">
                  {{ p.margin !== null ? (p.margin | number:'1.0-0') + '%' : '—' }}
                </td>
              </tr>
            </tbody>
          </table>
          <button *ngIf="r.products.length > 10" (click)="showAll = !showAll" class="mt-3 text-sm font-semibold text-brand-indigo">
            {{ showAll ? 'Ver menos' : 'Ver los ' + r.products.length }}
          </button>
        </section>

        <div class="space-y-6">
          <section class="panel">
            <h2 class="panel-title">Por tipo de pedido</h2>
            <ng-container *ngTemplateOutlet="bars; context: { $implicit: r.byType, labels: typeLabels }"></ng-container>
          </section>
          <section class="panel">
            <h2 class="panel-title">Formas de pago <span class="font-normal normal-case text-gray-400">(cobros de mesa)</span></h2>
            <ng-container *ngTemplateOutlet="bars; context: { $implicit: r.byMethod, labels: methodLabels }"></ng-container>
          </section>
        </div>
      </div>
    </ng-container>
  </div>

  <ng-template #bars let-rows let-labels="labels">
    <p *ngIf="!rows.length" class="text-sm text-gray-400">Sin datos.</p>
    <div *ngFor="let x of rows" class="mb-3 last:mb-0">
      <div class="flex justify-between text-sm"><span class="text-gray-700">{{ labels[x.key] ?? x.key }} <span class="text-gray-400">×{{ x.count }}</span></span>
        <span class="font-semibold tabular-nums">\${{ x.amount | number:'1.2-2' }}</span></div>
      <div class="mt-1 h-2 rounded-full bg-gray-100"><div class="h-full rounded-full bg-brand-purple/70" [style.width.%]="pct(x.amount, rows[0].amount)"></div></div>
    </div>
  </ng-template>
  `,
  styles: [`
    .kpi { @apply rounded-2xl bg-white px-5 py-4 shadow-sm; }
    .kpi-l { @apply text-xs font-semibold uppercase tracking-wide text-gray-500; }
    .kpi-v { margin-top: .25rem; font-size: 1.5rem; font-weight: 800; color: theme('colors.gray.900'); font-variant-numeric: tabular-nums; }
    .tip { position: absolute; bottom: calc(100% + 6px); left: 50%; transform: translateX(-50%); z-index: 10; white-space: nowrap;
           background: theme('colors.gray.900'); color: white; font-size: 11px; line-height: 1.35; padding: 4px 8px; border-radius: 6px;
           pointer-events: none; opacity: 0; transition: opacity .1s; text-align: center; }
    .group:hover .tip { opacity: 1; }
  `]
})
export class ReportesViewComponent implements OnInit {
  BarChart3 = BarChart3; Download = Download; RefreshCw = RefreshCw;

  presets: { id: Preset; label: string }[] = [
    { id: 'hoy', label: 'Hoy' }, { id: 'ayer', label: 'Ayer' }, { id: '7d', label: '7 días' },
    { id: '30d', label: '30 días' }, { id: 'mes', label: 'Este mes' }
  ];
  readonly typeLabels: Record<string, string> = ORDER_TYPE_LABELS;
  readonly methodLabels: Record<string, string> = PAYMENT_METHOD_LABELS;

  preset: Preset | null = '7d';
  fromStr = '';
  toStr = '';
  report: SalesReport | null = null;
  loading = false;
  showAll = false;
  private reqId = 0;

  constructor(private reports: ReportService, private toast: ToastService) {}

  ngOnInit() { this.setPreset('7d'); }

  setPreset(p: Preset) {
    const today = new Date();
    const from = new Date(today), to = new Date(today);
    if (p === 'ayer') { from.setDate(from.getDate() - 1); to.setDate(to.getDate() - 1); }
    if (p === '7d') from.setDate(from.getDate() - 6);
    if (p === '30d') from.setDate(from.getDate() - 29);
    if (p === 'mes') from.setDate(1);
    this.preset = p;
    this.fromStr = dayKey(from);
    this.toStr = dayKey(to);
    this.load();
  }

  custom() {
    if (!this.fromStr || !this.toStr) return;
    if (this.fromStr > this.toStr) [this.fromStr, this.toStr] = [this.toStr, this.fromStr];
    this.preset = null;
    this.load();
  }

  async load() {
    const id = ++this.reqId;   // si cambian el rango a mitad de carga, gana el último
    this.loading = true;
    try {
      const r = await this.reports.build(fromDayKey(this.fromStr), fromDayKey(this.toStr));
      if (id === this.reqId) this.report = r;
    } catch (e: any) {
      if (id === this.reqId) this.toast.error(e?.message ?? 'No se pudo calcular el reporte');
    } finally {
      if (id === this.reqId) this.loading = false;
    }
  }

  trackById = (_: number, p: ProductRow) => p.id;
  pct(v: number, max: number) { return max > 0 ? (v / max) * 100 : 0; }

  exportCsv() {
    const r = this.report; if (!r) return;
    const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
    const rows = [['Producto', 'Cantidad', 'Ingreso USD', 'Costo USD', 'Margen %'],
      ...r.products.map(p => [esc(p.name), p.qty, p.revenue.toFixed(2),
        p.margin !== null ? p.cost.toFixed(2) : '', p.margin !== null ? p.margin.toFixed(1) : ''])];
    const blob = new Blob(['\ufeff' + rows.map(x => x.join(',')).join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `productos_${this.fromStr}_a_${this.toStr}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }
}


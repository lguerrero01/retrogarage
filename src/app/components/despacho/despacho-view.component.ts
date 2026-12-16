import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subscription } from 'rxjs';
import { LucideAngularModule, Bike, MapPin, Navigation, Eye, CheckCircle, XCircle, ChefHat, Clock } from 'lucide-angular';
import { Order } from '../../models/types';
import { AppService } from '../../services/app.service';
import { OrderSupabaseService } from '../../services/order-supabase.service';
import { RestaurantConfigService } from '../../services/restaurant-config.service';
import { PushSubscriptionService } from '../../services/push-subscription.service';
import { ToastService } from '../../services/toast.service';
import { ConfirmDialogService } from '../../services/confirm-dialog.service';

@Component({
  selector: 'app-despacho-view',
  standalone: true,
  imports: [CommonModule, LucideAngularModule],
  template: `
  <div class="page space-y-6">
    <div class="flex items-center justify-between gap-3 animate-fadeInUp">
      <h1 class="text-2xl sm:text-3xl font-extrabold text-gray-900 flex items-center gap-2">
        <lucide-icon [img]="Bike" class="h-7 w-7 text-brand-orange"></lucide-icon>
        Despacho delivery
      </h1>
    </div>

    <!-- Estado del canal -->
    <div class="bg-white rounded-2xl shadow-lg p-4 flex items-center justify-between animate-fadeInUp">
      <div>
        <p class="text-sm font-semibold text-gray-800">Canal de delivery</p>
        <p class="text-xs font-medium" [class]="deliveryOpen ? 'text-green-600' : 'text-red-500'">
          {{ deliveryOpen ? 'Abierto — se aceptan pedidos' : 'Cerrado — no se aceptan pedidos' }}
        </p>
      </div>
      <button (click)="toggleChannel()" [disabled]="togglingChannel"
        [class]="deliveryOpen ? 'bg-red-50 text-red-600 border-red-200' : 'bg-green-50 text-green-600 border-green-200'"
        class="px-4 py-2 rounded-xl font-bold text-sm border-2 press-effect disabled:opacity-50">
        {{ deliveryOpen ? 'Cerrar canal' : 'Abrir canal' }}
      </button>
    </div>

    <div class="grid gap-6 lg:grid-cols-3 lg:items-start">
    <!-- Por confirmar -->
    <div class="lg:col-span-2">
      <h2 class="text-sm font-bold text-gray-500 uppercase tracking-wide mb-2 flex items-center gap-2">
        Por confirmar
        <span *ngIf="toConfirm.length" class="bg-brand-orange text-white rounded-full px-2 py-0.5 text-xs">{{ toConfirm.length }}</span>
      </h2>
      <p *ngIf="toConfirm.length === 0" class="text-sm text-gray-400 py-4">No hay pedidos por confirmar.</p>

      <div class="grid gap-3 xl:grid-cols-2">
        <div *ngFor="let o of toConfirm; let i = index"
             class="bg-white rounded-2xl shadow-lg p-4 animate-fadeInUp" [class]="'stagger-' + (i % 8 + 1)">
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <p class="font-bold text-gray-900">{{ o.customer.name || 'Cliente' }}</p>
              <p class="text-xs text-gray-400">{{ o.customer.phone }} · #{{ o.id.slice(-6) }}</p>
              <p *ngIf="o.deliveryAddress" class="text-sm text-gray-600 flex items-start gap-1.5 mt-1">
                <lucide-icon [img]="MapPin" class="h-4 w-4 text-brand-orange mt-0.5 flex-shrink-0"></lucide-icon>
                <span>{{ o.deliveryAddress.address }}<span *ngIf="o.deliveryAddress.reference" class="text-gray-400"> — {{ o.deliveryAddress.reference }}</span></span>
              </p>
              <a *ngIf="mapsUrl(o)" [href]="mapsUrl(o)" target="_blank" rel="noopener"
                class="inline-flex items-center gap-1 text-xs font-semibold text-brand-indigo hover:underline mt-0.5">
                <lucide-icon [img]="Navigation" class="h-3 w-3"></lucide-icon> Ver ubicación
              </a>
            </div>
            <div class="text-right flex-shrink-0">
              <p class="text-xl font-extrabold text-brand-orange">\${{ o.total.toFixed(2) }}</p>
              <p class="text-xs text-gray-400">Ref: {{ o.paymentReference || '—' }}</p>
              <p class="text-xs text-gray-400">{{ o.items.length }} ítem(s)</p>
            </div>
          </div>

          <div class="mt-4 flex flex-wrap gap-2">
            <button (click)="confirm(o)" [disabled]="busyId === o.id"
              class="flex-1 min-w-[200px] flex items-center justify-center gap-2 bg-brand-orange hover:bg-brand-orange/90 text-white px-4 py-3 rounded-xl font-bold text-sm press-effect transition-colors disabled:opacity-50">
              <lucide-icon [img]="ChefHat" class="h-4 w-4"></lucide-icon>
              {{ busyId === o.id ? 'Enviando...' : 'Confirmar y enviar a cocina' }}
            </button>
            <button (click)="viewProof(o)"
              class="flex items-center gap-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 px-4 py-3 rounded-xl font-semibold text-sm press-effect">
              <lucide-icon [img]="Eye" class="h-4 w-4"></lucide-icon> Comprobante
            </button>
            <button (click)="reject(o)" [disabled]="busyId === o.id"
              class="flex items-center gap-1.5 bg-red-50 hover:bg-red-100 text-red-600 px-4 py-3 rounded-xl font-semibold text-sm press-effect disabled:opacity-50">
              <lucide-icon [img]="XCircle" class="h-4 w-4"></lucide-icon> Rechazar
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- En curso -->
    <div class="lg:sticky-under-header">
      <h2 class="text-sm font-bold text-gray-500 uppercase tracking-wide mb-2 flex items-center gap-2">
        En cocina / en curso
        <span *ngIf="inProgress.length" class="bg-brand-indigo text-white rounded-full px-2 py-0.5 text-xs">{{ inProgress.length }}</span>
      </h2>
      <p *ngIf="inProgress.length === 0" class="text-sm text-gray-400 py-4">Sin pedidos en curso.</p>

      <div class="space-y-2">
        <div *ngFor="let o of inProgress"
             class="bg-white rounded-xl shadow p-3 flex items-center justify-between gap-3">
          <div class="min-w-0">
            <p class="font-semibold text-gray-800 truncate">{{ o.customer.name || 'Cliente' }} · #{{ o.id.slice(-6) }}</p>
            <p *ngIf="o.deliveryAddress" class="text-xs text-gray-500 truncate">{{ o.deliveryAddress.address }}</p>
          </div>
          <div class="flex items-center gap-2 flex-shrink-0">
            <a *ngIf="mapsUrl(o)" [href]="mapsUrl(o)" target="_blank" rel="noopener" class="text-brand-indigo">
              <lucide-icon [img]="Navigation" class="h-4 w-4"></lucide-icon>
            </a>
            <span class="text-xs font-bold px-2.5 py-1 rounded-full" [class]="statusClass(o.status)">{{ statusText(o.status) }}</span>
          </div>
        </div>
      </div>
    </div>
    </div>
  </div>

  <!-- Visor de comprobante -->
  <div *ngIf="proofUrl" (click)="proofUrl = null"
       class="fixed inset-0 bg-black/70 z-[70] flex items-center justify-center p-4 animate-fadeIn">
    <img [src]="proofUrl" class="max-h-[90vh] max-w-full rounded-lg shadow-2xl" (click)="$event.stopPropagation()">
  </div>
  `
})
export class DespachoViewComponent implements OnInit, OnDestroy {
  Bike = Bike; MapPin = MapPin; Navigation = Navigation; Eye = Eye;
  CheckCircle = CheckCircle; XCircle = XCircle; ChefHat = ChefHat; Clock = Clock;

  toConfirm: Order[] = [];
  inProgress: Order[] = [];
  proofUrl: string | null = null;
  busyId: string | null = null;
  deliveryOpen = true;
  togglingChannel = false;

  private subs: Subscription[] = [];

  constructor(
    private app: AppService,
    private orderSvc: OrderSupabaseService,
    private config: RestaurantConfigService,
    private push: PushSubscriptionService,
    private toast: ToastService,
    private confirmDialog: ConfirmDialogService
  ) {}

  ngOnInit(): void {
    this.subs.push(this.app.orders$.subscribe(list => {
      const delivery = list.filter(o => o.orderType === 'delivery');
      this.toConfirm = delivery
        .filter(o => o.paymentStatus === 'in-review')
        .sort((a, b) => +a.timestamp - +b.timestamp);
      this.inProgress = delivery
        .filter(o => ['pending', 'preparing', 'ready'].includes(o.status))
        .sort((a, b) => +a.timestamp - +b.timestamp);
    }));
    this.subs.push(this.config.config$.subscribe(c => (this.deliveryOpen = c.delivery_open !== false)));
    this.config.load().catch(() => {});
  }

  ngOnDestroy(): void {
    this.subs.forEach(s => s.unsubscribe());
  }

  mapsUrl(o: Order): string | null {
    const da = o.deliveryAddress;
    if (!da) return null;
    if (da.mapUrl) return da.mapUrl;
    if (da.address) return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(da.address);
    return null;
  }

  statusText(s: Order['status']): string {
    return s === 'pending' ? 'En cola' : s === 'preparing' ? 'Preparando' : s === 'ready' ? 'Listo' : s;
  }

  statusClass(s: Order['status']): string {
    return s === 'pending' ? 'bg-brand-gold text-brand-indigo'
      : s === 'preparing' ? 'bg-brand-orange text-white'
      : s === 'ready' ? 'bg-brand-purple text-white'
      : 'bg-gray-200 text-gray-700';
  }

  async confirm(o: Order): Promise<void> {
    this.busyId = o.id;
    try {
      await this.orderSvc.approvePayment(o.id);
      this.push.sendToChefs(o.id, o.customer.name).catch(() => {});
      this.toast.success('Pedido confirmado — enviado a cocina');
    } catch (e: any) {
      this.toast.error(e?.message ?? 'No se pudo confirmar');
    } finally {
      this.busyId = null;
    }
  }

  async reject(o: Order): Promise<void> {
    const ok = await this.confirmDialog.confirm({
      title: 'Rechazar pago',
      message: `¿Rechazar el pago de ${o.customer.name || 'este cliente'}? Podrá reenviar el comprobante.`,
      confirmText: 'Rechazar', cancelText: 'Cancelar', danger: true
    });
    if (!ok) return;
    this.busyId = o.id;
    try {
      await this.orderSvc.rejectPayment(o.id);
      this.toast.success('Pago rechazado');
    } catch (e: any) {
      this.toast.error(e?.message ?? 'No se pudo rechazar');
    } finally {
      this.busyId = null;
    }
  }

  async viewProof(o: Order): Promise<void> {
    if (!o.paymentProofUrl) { this.toast.warning('Sin comprobante'); return; }
    try {
      const url = await this.orderSvc.getProofSignedUrl(o.paymentProofUrl);
      if (url) this.proofUrl = url;
      else this.toast.error('No se pudo abrir el comprobante');
    } catch {
      this.toast.error('No se pudo abrir el comprobante');
    }
  }

  async toggleChannel(): Promise<void> {
    this.togglingChannel = true;
    const next = !this.deliveryOpen;
    try {
      await this.config.setDeliveryOpen(next);
      this.toast.success(next ? 'Canal de delivery abierto' : 'Canal de delivery cerrado');
    } catch (e: any) {
      this.toast.error(e?.message ?? 'No se pudo cambiar el canal');
    } finally {
      this.togglingChannel = false;
    }
  }
}

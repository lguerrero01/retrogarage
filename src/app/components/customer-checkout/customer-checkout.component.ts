import { Component, Input, Output, EventEmitter, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  LucideAngularModule, X, Store, Bike, MapPin, CheckCircle, Upload, Copy, ArrowLeft, Navigation, MessageCircle
} from 'lucide-angular';
import { CartItem, CustomerAddress, DeliveryAddress } from '../../models/types';
import { RestaurantConfigService, PagoMovil, DeliveryZone } from '../../services/restaurant-config.service';
import { CustomerService } from '../../services/customer.service';
import { OrderSupabaseService } from '../../services/order-supabase.service';
import { AuthService } from '../../services/auth.service';
import { AppService } from '../../services/app.service';
import { ToastService } from '../../services/toast.service';

@Component({
  selector: 'app-customer-checkout',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  template: `
  <div class="fixed inset-0 bg-black/60 backdrop-blur-sm z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fadeIn"
       (click)="close.emit()">
    <div class="bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl w-full sm:max-w-md max-h-[95vh] overflow-y-auto animate-slideInUp sm:animate-scaleIn"
         (click)="$event.stopPropagation()">

      <div class="bg-gradient-to-br from-brand-indigo to-brand-purple text-white px-6 py-4 flex items-center justify-between sticky top-0 z-10">
        <div class="flex items-center gap-2">
          <button *ngIf="step === 'pay'" (click)="step = 'type'" class="p-1 hover:bg-white/15 rounded-lg press-effect">
            <lucide-icon [img]="ArrowLeft" class="h-5 w-5"></lucide-icon>
          </button>
          <div>
            <h2 class="font-extrabold text-lg">
              {{ step === 'type' ? 'Tu pedido' : step === 'pay' ? 'Pago Móvil' : '¡Pedido enviado!' }}
            </h2>
            <p class="text-white/70 text-xs">Total: \${{ grandTotal.toFixed(2) }}</p>
          </div>
        </div>
        <button (click)="close.emit()" class="p-1.5 hover:bg-white/15 rounded-lg press-effect">
          <lucide-icon [img]="X" class="h-5 w-5"></lucide-icon>
        </button>
      </div>

      <!-- PASO 1: tipo + contacto + dirección -->
      <div *ngIf="step === 'type'" class="p-6 space-y-5">
        <div class="grid grid-cols-2 gap-3">
          <button (click)="orderType = 'dine-in-customer'"
            class="flex flex-col items-center gap-2 py-4 rounded-xl border-2 font-bold text-sm press-effect transition-all"
            [class]="orderType === 'dine-in-customer' ? 'border-brand-indigo bg-brand-indigo/5 text-brand-indigo' : 'border-gray-200 text-gray-500'">
            <lucide-icon [img]="Store" class="h-7 w-7"></lucide-icon>
            Comer en el local
          </button>
          <button (click)="deliveryOpen && (orderType = 'delivery')" [disabled]="!deliveryOpen"
            class="relative flex flex-col items-center gap-2 py-4 rounded-xl border-2 font-bold text-sm press-effect transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            [class]="orderType === 'delivery' ? 'border-brand-orange bg-brand-orange/5 text-brand-orange' : 'border-gray-200 text-gray-500'">
            <lucide-icon [img]="Bike" class="h-7 w-7"></lucide-icon>
            A domicilio
            <span *ngIf="!deliveryOpen" class="absolute top-1 right-1 text-[10px] font-bold text-red-500 bg-red-50 rounded px-1">Cerrado</span>
          </button>
        </div>
        <p *ngIf="!deliveryOpen" class="text-xs text-red-500 -mt-2">El servicio a domicilio no está disponible en este momento.</p>

        <div class="space-y-3">
          <input [(ngModel)]="name" placeholder="Nombre"
            class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-orange focus:border-transparent transition-colors">
          <input [(ngModel)]="phone" placeholder="Teléfono" inputmode="tel"
            class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-orange focus:border-transparent transition-colors">
        </div>

        <div *ngIf="orderType === 'delivery'" class="space-y-3">
          <p class="text-xs font-bold text-gray-400 uppercase tracking-wide">Dirección de entrega</p>

          <div *ngIf="zones.length" class="space-y-1">
            <label class="text-xs font-semibold text-gray-500">Zona de reparto</label>
            <select [(ngModel)]="selectedZoneName" (ngModelChange)="onZoneChange()"
              class="w-full px-4 py-3 border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-brand-orange focus:border-transparent transition-colors">
              <option value="">Selecciona tu zona…</option>
              <option *ngFor="let z of zones" [value]="z.name">{{ z.name }} — \${{ z.fee.toFixed(2) }}</option>
            </select>
          </div>

          <div *ngFor="let a of addresses"
            (click)="selectAddress(a)"
            class="flex items-start gap-2 p-3 rounded-xl border-2 cursor-pointer press-effect transition-all"
            [class]="selectedAddressId === a.id ? 'border-brand-orange bg-brand-orange/5' : 'border-gray-200'">
            <lucide-icon [img]="MapPin" class="h-4 w-4 text-brand-orange mt-0.5 flex-shrink-0"></lucide-icon>
            <div class="min-w-0 text-sm">
              <p class="font-semibold text-gray-800">{{ a.label || 'Dirección' }}</p>
              <p class="text-gray-500 truncate">{{ a.address }}</p>
            </div>
          </div>
          <button (click)="addingAddress = !addingAddress"
            class="text-sm font-semibold text-brand-indigo">+ Usar otra dirección</button>
          <div *ngIf="addingAddress || addresses.length === 0" class="space-y-2">
            <input [(ngModel)]="newAddress.address" placeholder="Dirección completa"
              class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-orange focus:border-transparent transition-colors">
            <input [(ngModel)]="newAddress.reference" placeholder="Punto de referencia (opcional)"
              class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-orange focus:border-transparent transition-colors">

            <div class="flex gap-2">
              <input [(ngModel)]="newAddress.mapUrl" placeholder="Link de ubicación (Google Maps)"
                class="flex-1 min-w-0 px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-orange focus:border-transparent transition-colors">
              <button type="button" (click)="shareLocation()" [disabled]="locating"
                class="flex-shrink-0 px-3 rounded-lg border-2 border-brand-indigo text-brand-indigo font-semibold text-sm flex items-center gap-1 disabled:opacity-50 press-effect">
                <lucide-icon [img]="Navigation" class="h-4 w-4"></lucide-icon>
                {{ locating ? '...' : 'Mi ubicación' }}
              </button>
            </div>
            <p *ngIf="newAddress.mapUrl" class="text-xs text-green-600 flex items-center gap-1">
              <lucide-icon [img]="CheckCircle" class="h-3.5 w-3.5"></lucide-icon> Ubicación adjunta
            </p>

            <label class="flex items-center gap-2 text-sm text-gray-500">
              <input type="checkbox" [(ngModel)]="saveAddress" class="accent-brand-orange"> Guardar esta dirección
            </label>
          </div>
        </div>

        <div class="bg-gray-50 rounded-xl p-4 text-sm space-y-1">
          <div class="flex justify-between text-gray-500"><span>Subtotal</span><span>\${{ itemsTotal.toFixed(2) }}</span></div>
          <div *ngIf="orderType === 'delivery'" class="flex justify-between text-gray-500">
            <span>Envío</span><span>\${{ deliveryFee.toFixed(2) }}</span>
          </div>
          <div class="flex justify-between font-extrabold text-gray-900 pt-1 border-t border-gray-200">
            <span>Total</span><span class="text-brand-orange">\${{ grandTotal.toFixed(2) }}</span>
          </div>
        </div>

        <button (click)="goToPay()"
          class="w-full bg-brand-orange hover:bg-brand-orange/90 text-white py-3.5 rounded-xl font-bold press-effect transition-colors">
          Continuar al pago
        </button>
      </div>

      <!-- PASO 2: Pago Móvil + comprobante -->
      <div *ngIf="step === 'pay'" class="p-6 space-y-4">
        <div class="bg-brand-indigo/5 border border-brand-indigo/15 rounded-xl p-4 space-y-2">
          <p class="text-xs font-bold text-brand-indigo uppercase tracking-wide">Datos para Pago Móvil</p>
          <div class="text-sm space-y-1 text-gray-700">
            <p><span class="text-gray-400">Banco:</span> <strong>{{ pago.bank || '—' }}</strong></p>
            <p><span class="text-gray-400">Cédula/RIF:</span> <strong>{{ pago.id_number || '—' }}</strong></p>
            <p class="flex items-center gap-2">
              <span class="text-gray-400">Teléfono:</span> <strong>{{ pago.phone || '—' }}</strong>
              <button *ngIf="pago.phone" (click)="copyPhone()" class="text-brand-indigo"><lucide-icon [img]="Copy" class="h-3.5 w-3.5"></lucide-icon></button>
            </p>
            <p><span class="text-gray-400">Titular:</span> <strong>{{ pago.holder || '—' }}</strong></p>
            <p class="pt-1 text-base"><span class="text-gray-400">Monto:</span> <strong class="text-brand-orange">\${{ grandTotal.toFixed(2) }}</strong></p>
          </div>
        </div>

        <input [(ngModel)]="reference" placeholder="Número de referencia del pago"
          class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-orange focus:border-transparent transition-colors">

        <label class="flex items-center justify-center gap-2 cursor-pointer bg-gray-50 hover:bg-gray-100 border-2 border-dashed border-gray-300 rounded-xl py-4 text-sm text-gray-600 transition-colors">
          <lucide-icon [img]="Upload" class="h-5 w-5"></lucide-icon>
          <span>{{ file ? file.name : 'Subir comprobante (imagen)' }}</span>
          <input type="file" accept="image/*" class="hidden" (change)="onFile($event)">
        </label>

        <button (click)="submit()" [disabled]="submitting || !file || !reference.trim()"
          class="w-full bg-brand-orange hover:bg-brand-orange/90 text-white py-3.5 rounded-xl font-bold press-effect transition-colors disabled:opacity-50">
          {{ submitting ? 'Enviando...' : 'Enviar pedido y comprobante' }}
        </button>
        <p class="text-center text-xs text-gray-400">El admin revisará tu pago antes de enviarlo a cocina.</p>
      </div>

      <!-- PASO 3: confirmación -->
      <div *ngIf="step === 'done'" class="p-8 text-center space-y-3">
        <div class="h-16 w-16 rounded-full bg-green-100 flex items-center justify-center mx-auto animate-scaleIn">
          <lucide-icon [img]="CheckCircle" class="h-9 w-9 text-green-600"></lucide-icon>
        </div>
        <h3 class="text-xl font-extrabold text-gray-900">¡Pedido recibido!</h3>
        <p class="text-sm text-gray-500">
          Tu pago está <strong>en revisión</strong>. Te avisaremos cuando sea aprobado y tu pedido pase a cocina.
          Puedes seguir el estado en "Mis pedidos".
        </p>
        <button *ngIf="hasWhatsapp" (click)="sendWhatsApp()"
          class="w-full bg-[#25D366] hover:bg-[#25D366]/90 text-white py-3 rounded-xl font-bold press-effect transition-colors flex items-center justify-center gap-2">
          <lucide-icon [img]="MessageCircle" class="h-5 w-5"></lucide-icon>
          Enviar pedido por WhatsApp
        </button>
        <button (click)="close.emit()"
          class="w-full bg-brand-indigo hover:bg-brand-indigo/90 text-white py-3 rounded-xl font-bold press-effect transition-colors">
          Entendido
        </button>
      </div>
    </div>
  </div>
  `
})
export class CustomerCheckoutComponent implements OnInit {
  @Input() cart: CartItem[] = [];
  @Output() close = new EventEmitter<void>();

  X = X; Store = Store; Bike = Bike; MapPin = MapPin;
  CheckCircle = CheckCircle; Upload = Upload; Copy = Copy; ArrowLeft = ArrowLeft; Navigation = Navigation; MessageCircle = MessageCircle;

  step: 'type' | 'pay' | 'done' = 'type';
  orderType: 'dine-in-customer' | 'delivery' = 'dine-in-customer';

  name = '';
  phone = '';
  addresses: CustomerAddress[] = [];
  selectedAddressId: string | null = null;
  addingAddress = false;
  saveAddress = true;
  newAddress = { address: '', reference: '', mapUrl: '' };
  locating = false;

  pago: PagoMovil = { bank: '', id_number: '', phone: '', holder: '' };
  deliveryFee = 0;
  deliveryOpen = true;
  zones: DeliveryZone[] = [];
  selectedZoneName = '';
  whatsappNumber = '';
  reference = '';
  file: File | null = null;
  submitting = false;
  waMessage = '';

  constructor(
    private config: RestaurantConfigService,
    private customerSvc: CustomerService,
    private orderSvc: OrderSupabaseService,
    private auth: AuthService,
    private app: AppService,
    private toast: ToastService
  ) {}

  ngOnInit(): void {
    this.name = this.auth.getCurrentUser()?.name ?? '';
    this.config.load().then(c => {
      this.pago = c.pago_movil;
      this.deliveryFee = c.delivery_fee || 0;
      this.deliveryOpen = c.delivery_open !== false;
      this.zones = c.delivery_zones ?? [];
      this.whatsappNumber = (c.whatsapp_number ?? '').replace(/\D/g, '');
      // Con zonas, la tarifa la fija la zona elegida (arranca en 0).
      if (this.zones.length) this.deliveryFee = 0;
    }).catch(() => {});
    this.customerSvc.loadAddresses().then(list => {
      this.addresses = list;
      const def = list.find(a => a.isDefault) ?? list[0];
      if (def) { this.selectedAddressId = def.id; }
    }).catch(() => {});
  }

  get itemsTotal(): number {
    return this.cart.reduce((s, i) => s + i.price * i.quantity, 0);
  }

  get grandTotal(): number {
    return this.itemsTotal + (this.orderType === 'delivery' ? this.deliveryFee : 0);
  }

  selectAddress(a: CustomerAddress): void {
    this.selectedAddressId = a.id;
    this.addingAddress = false;
  }

  onZoneChange(): void {
    const z = this.zones.find(x => x.name === this.selectedZoneName);
    this.deliveryFee = z ? Number(z.fee) || 0 : 0;
  }

  /** Captura la ubicación GPS del navegador y arma un link de Google Maps. */
  shareLocation(): void {
    if (!navigator.geolocation) {
      this.toast.warning('Tu dispositivo no permite compartir ubicación');
      return;
    }
    this.locating = true;
    navigator.geolocation.getCurrentPosition(
      pos => {
        const { latitude, longitude } = pos.coords;
        this.newAddress.mapUrl = `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;
        this.locating = false;
        this.toast.success('Ubicación capturada');
      },
      () => {
        this.locating = false;
        this.toast.error('No se pudo obtener la ubicación');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  copyPhone(): void {
    navigator.clipboard?.writeText(this.pago.phone).then(() => this.toast.info('Teléfono copiado'));
  }

  onFile(e: Event): void {
    this.file = (e.target as HTMLInputElement).files?.[0] ?? null;
  }

  get hasWhatsapp(): boolean {
    return !!this.whatsappNumber;
  }

  /** Arma el resumen del pedido para enviarlo por WhatsApp al negocio. */
  private buildWaMessage(orderId: string, da: DeliveryAddress | null): string {
    const lines: string[] = [];
    lines.push(`Hola! Nuevo pedido #${orderId.slice(-6)}`);
    lines.push(`Cliente: ${this.name.trim()} (${this.phone.trim()})`);
    lines.push(this.orderType === 'delivery' ? 'Tipo: A domicilio' : 'Tipo: Comer en el local');
    lines.push('');
    lines.push('Pedido:');
    for (const i of this.cart) {
      lines.push(`• ${i.quantity}x ${i.name} — $${(i.price * i.quantity).toFixed(2)}`);
    }
    if (this.orderType === 'delivery') {
      lines.push('');
      lines.push(`Envío: $${this.deliveryFee.toFixed(2)}`);
      if (da?.address) lines.push(`Dirección: ${da.address}`);
      if (da?.reference) lines.push(`Referencia: ${da.reference}`);
      if (da?.mapUrl) lines.push(`Ubicación: ${da.mapUrl}`);
    }
    lines.push('');
    lines.push(`Total: $${this.grandTotal.toFixed(2)}`);
    lines.push(`Pago Móvil ref: ${this.reference.trim()}`);
    lines.push('(Comprobante ya enviado en la app)');
    return lines.join('\n');
  }

  sendWhatsApp(): void {
    if (!this.whatsappNumber) return;
    const url = `https://wa.me/${this.whatsappNumber}?text=${encodeURIComponent(this.waMessage)}`;
    window.open(url, '_blank');
  }

  private buildDeliveryAddress(): DeliveryAddress | null {
    if (this.orderType !== 'delivery') return null;
    if (this.selectedAddressId && !this.addingAddress) {
      const a = this.addresses.find(x => x.id === this.selectedAddressId);
      if (a) return { label: a.label, address: a.address, reference: a.reference, phone: a.phone, mapUrl: a.mapUrl };
    }
    return {
      address: this.newAddress.address.trim(),
      reference: this.newAddress.reference.trim(),
      phone: this.phone,
      mapUrl: this.newAddress.mapUrl.trim()
    };
  }

  goToPay(): void {
    if (!this.name.trim() || !this.phone.trim()) {
      this.toast.warning('Completa nombre y teléfono');
      return;
    }
    if (this.orderType === 'delivery') {
      if (this.zones.length && !this.selectedZoneName) { this.toast.warning('Selecciona tu zona de reparto'); return; }
      const da = this.buildDeliveryAddress();
      if (!da || !da.address) { this.toast.warning('Indica la dirección de entrega'); return; }
    }
    this.step = 'pay';
  }

  async submit(): Promise<void> {
    if (this.submitting || !this.file || !this.reference.trim()) return;
    this.submitting = true;
    try {
      const da = this.buildDeliveryAddress();
      if (this.orderType === 'delivery' && this.saveAddress && this.addingAddress && da) {
        await this.customerSvc.addAddress({
          label: 'Mi dirección', address: da.address, reference: da.reference ?? '',
          phone: this.phone, isDefault: this.addresses.length === 0, mapUrl: da.mapUrl ?? ''
        }).catch(() => {});
      }
      const order = await this.orderSvc.submitCustomerOrder(
        this.cart,
        { name: this.name.trim(), phone: this.phone.trim() },
        this.orderType,
        da,
        this.orderType === 'delivery' ? this.deliveryFee : 0
      );
      const uid = this.auth.getCurrentUser()!.id;
      await this.orderSvc.submitPaymentProof(order.id, this.file, this.reference.trim(), uid);
      this.waMessage = this.buildWaMessage(order.id, da);
      this.app.clearCart();
      // No cerrar la hoja del carrito aquí: destruiría este modal antes
      // de mostrar la confirmación. Se cierra al pulsar "Entendido".
      this.step = 'done';
    } catch (e: any) {
      const raw = e?.message ?? '';
      const msg = raw.includes('DELIVERY_CLOSED')
        ? 'El servicio a domicilio no está disponible en este momento.'
        : raw.includes('STORE_CLOSED')
        ? 'El local está cerrado en este momento.'
        : (raw || 'No se pudo enviar el pedido');
      this.toast.error(msg);
    } finally {
      this.submitting = false;
    }
  }
}

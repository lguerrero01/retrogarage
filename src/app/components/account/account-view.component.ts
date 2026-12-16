import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { LucideAngularModule, User, MapPin, Plus, Trash2, Edit, Save, LogOut, Navigation } from 'lucide-angular';
import { CustomerAddress } from '../../models/types';
import { AuthService } from '../../services/auth.service';
import { CustomerService } from '../../services/customer.service';
import { ToastService } from '../../services/toast.service';
import { ConfirmDialogService } from '../../services/confirm-dialog.service';
import { Router } from '@angular/router';

@Component({
  selector: 'app-account-view',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  template: `
  <div class="page page-narrow space-y-6">
    <h1 class="text-2xl sm:text-3xl font-extrabold text-gray-900 flex items-center gap-2 animate-fadeInUp">
      <lucide-icon [img]="User" class="h-7 w-7 text-brand-indigo"></lucide-icon>
      Mi cuenta
    </h1>

    <!-- Perfil -->
    <div class="bg-white rounded-2xl shadow-lg p-5 animate-fadeInUp stagger-1">
      <p class="text-xs font-bold text-gray-400 uppercase tracking-wide mb-3">Perfil</p>
      <label class="block text-sm font-semibold text-gray-700 mb-1">Nombre</label>
      <div class="flex gap-2">
        <input [(ngModel)]="name"
          class="flex-1 px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-orange focus:border-transparent transition-colors">
        <button (click)="saveName()" [disabled]="savingName || !name.trim()"
          class="flex items-center gap-1.5 bg-brand-indigo hover:bg-brand-indigo/90 text-white px-4 rounded-lg font-semibold press-effect disabled:opacity-50">
          <lucide-icon [img]="Save" class="h-4 w-4"></lucide-icon>
        </button>
      </div>
      <p class="text-xs text-gray-400 mt-2">{{ email }}</p>
    </div>

    <!-- Direcciones -->
    <div class="bg-white rounded-2xl shadow-lg p-5 animate-fadeInUp stagger-2">
      <div class="flex items-center justify-between mb-3">
        <p class="text-xs font-bold text-gray-400 uppercase tracking-wide">Direcciones de entrega</p>
        <button (click)="startAdd()" class="flex items-center gap-1 text-sm font-semibold text-brand-indigo">
          <lucide-icon [img]="Plus" class="h-4 w-4"></lucide-icon> Agregar
        </button>
      </div>

      <div *ngIf="addresses.length === 0 && !editing" class="text-sm text-gray-400 py-4 text-center">
        No tienes direcciones guardadas
      </div>

      <div class="space-y-2">
        <div *ngFor="let a of addresses"
             class="flex items-start gap-3 bg-gray-50 rounded-xl p-3">
          <lucide-icon [img]="MapPin" class="h-4 w-4 text-brand-orange mt-0.5 flex-shrink-0"></lucide-icon>
          <div class="min-w-0 flex-1 text-sm">
            <p class="font-semibold text-gray-800">
              {{ a.label || 'Dirección' }}
              <span *ngIf="a.isDefault" class="ml-1 text-[10px] bg-brand-indigo text-white px-1.5 py-0.5 rounded-full">Principal</span>
            </p>
            <p class="text-gray-500">{{ a.address }}</p>
            <p *ngIf="a.reference" class="text-gray-400 text-xs">{{ a.reference }}</p>
            <a *ngIf="a.mapUrl" [href]="a.mapUrl" target="_blank" rel="noopener"
              class="inline-flex items-center gap-1 text-xs font-semibold text-brand-indigo hover:underline mt-0.5">
              <lucide-icon [img]="Navigation" class="h-3 w-3"></lucide-icon> Ver ubicación
            </a>
          </div>
          <button (click)="startEdit(a)" class="p-1.5 text-gray-400 hover:text-gray-700"><lucide-icon [img]="Edit" class="h-4 w-4"></lucide-icon></button>
          <button (click)="del(a)" class="p-1.5 text-red-400 hover:text-red-600"><lucide-icon [img]="Trash2" class="h-4 w-4"></lucide-icon></button>
        </div>
      </div>

      <div *ngIf="editing" class="mt-3 space-y-2 border-t border-gray-100 pt-3">
        <input [(ngModel)]="form.label" placeholder="Etiqueta (Casa, Trabajo...)"
          class="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-brand-orange focus:border-transparent">
        <input [(ngModel)]="form.address" placeholder="Dirección completa"
          class="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-brand-orange focus:border-transparent">
        <input [(ngModel)]="form.reference" placeholder="Punto de referencia"
          class="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-brand-orange focus:border-transparent">
        <input [(ngModel)]="form.phone" placeholder="Teléfono de contacto"
          class="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-brand-orange focus:border-transparent">
        <div class="flex gap-2">
          <input [(ngModel)]="form.mapUrl" placeholder="Link de ubicación (Google Maps)"
            class="flex-1 min-w-0 px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-brand-orange focus:border-transparent">
          <button type="button" (click)="shareLocation()" [disabled]="locating"
            class="flex-shrink-0 px-3 rounded-lg border-2 border-brand-indigo text-brand-indigo font-semibold text-sm flex items-center gap-1 disabled:opacity-50 press-effect">
            <lucide-icon [img]="Navigation" class="h-4 w-4"></lucide-icon>
            {{ locating ? '...' : 'GPS' }}
          </button>
        </div>
        <label class="flex items-center gap-2 text-sm text-gray-500">
          <input type="checkbox" [(ngModel)]="form.isDefault" class="accent-brand-orange"> Marcar como principal
        </label>
        <div class="flex gap-2">
          <button (click)="editing = false" class="flex-1 py-2.5 rounded-lg bg-gray-100 text-gray-700 font-semibold press-effect">Cancelar</button>
          <button (click)="saveAddress()" [disabled]="!form.address.trim()"
            class="flex-1 py-2.5 rounded-lg bg-brand-indigo text-white font-semibold press-effect disabled:opacity-50">Guardar</button>
        </div>
      </div>
    </div>

    <button (click)="logout()"
      class="w-full flex items-center justify-center gap-2 bg-red-50 hover:bg-red-100 text-red-600 py-3 rounded-xl font-semibold press-effect transition-colors animate-fadeInUp stagger-3">
      <lucide-icon [img]="LogOut" class="h-4 w-4"></lucide-icon> Cerrar sesión
    </button>

    <!-- Zona de riesgo -->
    <div class="bg-white rounded-2xl shadow-lg p-5 border border-red-100 animate-fadeInUp stagger-3">
      <p class="text-xs font-bold text-red-400 uppercase tracking-wide mb-2">Eliminar cuenta</p>
      <p class="text-sm text-gray-600 mb-4">
        Se borran tu acceso, tu nombre, tu teléfono, tus direcciones y tus comprobantes de pago.
        Tus pedidos se conservan sin tus datos personales durante 5 años por obligaciones
        fiscales. Esta acción no se puede deshacer.
      </p>
      <button (click)="deleteAccount()" [disabled]="deleting"
        class="w-full flex items-center justify-center gap-2 border border-red-300 text-red-600 hover:bg-red-50 py-3 rounded-xl font-semibold press-effect transition-colors disabled:opacity-50">
        <lucide-icon [img]="Trash2" class="h-4 w-4"></lucide-icon>
        {{ deleting ? 'Eliminando…' : 'Eliminar mi cuenta' }}
      </button>
    </div>
  </div>
  `
})
export class AccountViewComponent implements OnInit, OnDestroy {
  User = User; MapPin = MapPin; Plus = Plus; Trash2 = Trash2; Edit = Edit; Save = Save; LogOut = LogOut; Navigation = Navigation;

  name = '';
  email = '';
  savingName = false;
  deleting = false;
  addresses: CustomerAddress[] = [];
  editing = false;
  editId: string | null = null;
  locating = false;
  form = { label: '', address: '', reference: '', phone: '', isDefault: false, mapUrl: '' };

  private subs: Subscription[] = [];

  constructor(
    private auth: AuthService,
    private customerSvc: CustomerService,
    private toast: ToastService,
    private confirm: ConfirmDialogService,
    private router: Router
  ) {}

  ngOnInit(): void {
    const u = this.auth.getCurrentUser();
    this.name = u?.name ?? '';
    this.email = u?.email ?? '';
    this.subs.push(this.customerSvc.addresses$.subscribe(a => (this.addresses = a)));
    this.customerSvc.loadAddresses().catch(() => {});
  }

  ngOnDestroy(): void {
    this.subs.forEach(s => s.unsubscribe());
  }

  async saveName(): Promise<void> {
    if (!this.name.trim()) return;
    this.savingName = true;
    try {
      await this.auth.updateName(this.name.trim());
      this.toast.success('Nombre actualizado');
    } catch {
      this.toast.error('No se pudo actualizar');
    } finally {
      this.savingName = false;
    }
  }

  startAdd(): void {
    this.editId = null;
    this.form = { label: '', address: '', reference: '', phone: '', isDefault: this.addresses.length === 0, mapUrl: '' };
    this.editing = true;
  }

  startEdit(a: CustomerAddress): void {
    this.editId = a.id;
    this.form = { label: a.label, address: a.address, reference: a.reference, phone: a.phone, isDefault: a.isDefault, mapUrl: a.mapUrl ?? '' };
    this.editing = true;
  }

  shareLocation(): void {
    if (!navigator.geolocation) {
      this.toast.warning('Tu dispositivo no permite compartir ubicación');
      return;
    }
    this.locating = true;
    navigator.geolocation.getCurrentPosition(
      pos => {
        const { latitude, longitude } = pos.coords;
        this.form.mapUrl = `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;
        this.locating = false;
        this.toast.success('Ubicación capturada');
      },
      () => { this.locating = false; this.toast.error('No se pudo obtener la ubicación'); },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  async saveAddress(): Promise<void> {
    if (!this.form.address.trim()) return;
    try {
      if (this.editId) {
        await this.customerSvc.updateAddress(this.editId, this.form);
      } else {
        await this.customerSvc.addAddress(this.form);
      }
      this.toast.success('Dirección guardada');
      this.editing = false;
    } catch {
      this.toast.error('No se pudo guardar la dirección');
    }
  }

  async del(a: CustomerAddress): Promise<void> {
    const ok = await this.confirm.confirm({
      title: 'Eliminar dirección',
      message: `¿Eliminar "${a.label || a.address}"?`,
      confirmText: 'Eliminar', cancelText: 'Cancelar', danger: true
    });
    if (!ok) return;
    try {
      await this.customerSvc.deleteAddress(a.id);
      this.toast.success('Dirección eliminada');
    } catch {
      this.toast.error('No se pudo eliminar');
    }
  }

  logout(): void {
    this.auth.logout();
    this.router.navigate(['/menu']);
  }

  async deleteAccount(): Promise<void> {
    const ok = await this.confirm.confirm({
      title: 'Eliminar mi cuenta',
      message: 'Se borrarán tu acceso y tus datos personales de forma permanente. ¿Continuar?',
      confirmText: 'Eliminar cuenta', cancelText: 'Cancelar', danger: true
    });
    if (!ok) return;

    this.deleting = true;
    try {
      await this.customerSvc.deleteMyAccount();
      // La cuenta ya no existe: la sesión que queda en el dispositivo es un token
      // huérfano, así que se cierra antes de salir.
      await this.auth.logout();
      this.toast.success('Cuenta eliminada');
      this.router.navigate(['/menu']);
    } catch {
      this.toast.error('No se pudo eliminar la cuenta');
    } finally {
      this.deleting = false;
    }
  }
}

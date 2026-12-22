import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { LucideAngularModule, Plus, X, Users, Pencil, Trash2, LayoutGrid, Receipt, ChefHat, Link2, Unlink } from 'lucide-angular';
import { TableService } from '../../services/table.service';
import { SessionService } from '../../services/session.service';
import { AppService } from '../../services/app.service';
import { AuthService } from '../../services/auth.service';
import { OutboxService } from '../../services/outbox.service';
import { ToastService } from '../../services/toast.service';
import { RestaurantTable, TableStatus, TableSession, Order } from '../../models/types';

interface StatusMeta {
  value: TableStatus;
  label: string;
  dot: string;
  tile: string;
  ring: string;
}

@Component({
  selector: 'app-tables-map',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  template: `
    <div class="page">

      <!-- Encabezado -->
      <div class="flex items-center justify-between gap-3 mb-4">
        <div class="flex items-center gap-2">
          <lucide-icon [img]="LayoutGrid" class="h-6 w-6 text-brand-indigo"></lucide-icon>
          <h1 class="text-xl font-black text-gray-900">Mapa de Mesas</h1>
        </div>
        <button *ngIf="isAdmin" (click)="openCreate()"
                class="flex items-center gap-1.5 bg-brand-indigo text-white text-sm font-bold px-3 py-2 rounded-xl press-effect">
          <lucide-icon [img]="Plus" class="h-4 w-4"></lucide-icon>
          Mesa
        </button>
      </div>

      <!-- Leyenda -->
      <div class="flex flex-wrap gap-x-4 gap-y-2 mb-5 text-xs font-semibold text-gray-600">
        <div *ngFor="let s of statuses" class="flex items-center gap-1.5">
          <span class="h-3 w-3 rounded-full" [class]="s.dot"></span>{{ s.label }}
        </div>
      </div>

      <!-- Cargando -->
      <div *ngIf="!loaded" class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
        <div *ngFor="let n of [1,2,3,4,5,6]" class="h-28 rounded-2xl bg-gray-100 animate-pulse"></div>
      </div>

      <!-- Sin mesas -->
      <div *ngIf="loaded && tables.length === 0" class="text-center py-16 text-gray-400">
        <lucide-icon [img]="LayoutGrid" class="h-10 w-10 mx-auto mb-3 opacity-40"></lucide-icon>
        <p class="font-semibold">No hay mesas configuradas</p>
        <p *ngIf="isAdmin" class="text-sm mt-1">Toca “Mesa” para agregar la primera.</p>
      </div>

      <!-- Grilla -->
      <div *ngIf="loaded && tables.length > 0"
           class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
        <button *ngFor="let t of tables" (click)="openTable(t)"
                class="relative h-28 rounded-2xl border-2 press-effect flex flex-col items-center justify-center gap-1 transition-colors"
                [class]="meta(t.status).tile">
          <span class="absolute top-2 right-2 h-2.5 w-2.5 rounded-full" [class]="meta(t.status).dot"></span>
          <span class="text-lg font-black leading-none">{{ t.label }}</span>
          <span class="flex items-center gap-1 text-xs font-semibold opacity-80">
            <lucide-icon [img]="Users" class="h-3.5 w-3.5"></lucide-icon>{{ t.capacity }}
          </span>
          <span *ngIf="isMerged(t)" class="flex items-center gap-1 text-[11px] font-bold">
            <lucide-icon [img]="Link2" class="h-3 w-3"></lucide-icon>{{ primaryLabel(t) }}
          </span>
          <span *ngIf="!isMerged(t) && !sessionFor(t)" class="text-[11px] font-bold uppercase tracking-wide">{{ meta(t.status).label }}</span>
          <span *ngIf="!isMerged(t) && sessionFor(t) as sess" class="text-[13px] font-black">
            \${{ liveTotal(sess.id).toFixed(2) }}
          </span>
        </button>
      </div>
    </div>

    <!-- Hoja de acciones -->
    <div *ngIf="selected" (click)="closeSheet()"
         class="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div (click)="$event.stopPropagation()"
           class="bg-white w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl animate-slideUp">
        <div class="flex items-center justify-between mb-4">
          <div>
            <h2 class="text-lg font-black text-gray-900">{{ selected.label }}</h2>
            <p class="text-xs text-gray-500 font-medium">
              {{ selected.zone || 'Salón' }} · {{ selected.capacity }} personas
            </p>
          </div>
          <button (click)="closeSheet()" class="text-gray-400 press-effect">
            <lucide-icon [img]="X" class="h-6 w-6"></lucide-icon>
          </button>
        </div>

        <!-- CON SESIÓN: ver cuenta -->
        <ng-container *ngIf="sessionFor(selected) as sess">
          <div class="bg-gray-50 rounded-2xl p-4 mb-4">
            <div class="flex items-center justify-between mb-1">
              <span class="text-xs font-bold text-gray-500 uppercase">Cuenta abierta</span>
              <span class="text-xs font-semibold" [class]="sess.status === 'bill' ? 'text-amber-600' : 'text-red-600'">
                {{ sess.status === 'bill' ? 'Esperando cuenta' : 'En curso' }}
              </span>
            </div>
            <div class="flex items-baseline justify-between">
              <span class="text-sm font-semibold text-gray-700">{{ sess.customerName || 'Sin nombre' }} · {{ sess.guestCount }} pers.</span>
              <span class="text-2xl font-black text-brand-orange">\${{ liveTotal(sess.id).toFixed(2) }}</span>
            </div>
          </div>

          <button (click)="goToSession(sess)"
                  class="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-brand-indigo text-white font-bold press-effect mb-2">
            <lucide-icon [img]="Receipt" class="h-5 w-5"></lucide-icon>Ver cuenta / Agregar pedido
          </button>
          <button (click)="startMerge(selected)"
                  class="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-gray-100 text-gray-700 font-bold press-effect mb-2">
            <lucide-icon [img]="Link2" class="h-4 w-4"></lucide-icon>Unir otra mesa
          </button>
        </ng-container>

        <!-- MESA UNIDA -->
        <ng-container *ngIf="isMerged(selected)">
          <div class="bg-brand-indigo/5 rounded-2xl p-4 mb-3 flex items-center gap-2 text-sm font-bold text-brand-indigo">
            <lucide-icon [img]="Link2" class="h-4 w-4"></lucide-icon> Unida a {{ primaryLabel(selected) }}
          </div>
          <button (click)="goToPrimary(selected)"
                  class="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-brand-indigo text-white font-bold press-effect mb-2">
            <lucide-icon [img]="Receipt" class="h-5 w-5"></lucide-icon>Ver cuenta del grupo
          </button>
          <button (click)="separar(selected)"
                  class="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-amber-50 text-amber-700 font-bold press-effect mb-2">
            <lucide-icon [img]="Unlink" class="h-4 w-4"></lucide-icon>Separar mesa
          </button>
        </ng-container>

        <!-- LIBRE: abrir mesa -->
        <ng-container *ngIf="selected.status === 'free' && !sessionFor(selected)">
          <p class="text-xs font-bold text-gray-500 uppercase mb-2">Abrir mesa</p>
          <div class="flex gap-2 mb-2">
            <div class="flex-1">
              <label class="block text-[11px] font-semibold text-gray-500 mb-1">Comensales</label>
              <input type="number" min="1" [(ngModel)]="openGuests"
                     class="w-full px-3 py-2.5 rounded-xl border-2 border-gray-100 focus:border-brand-indigo outline-none font-semibold">
            </div>
            <div class="flex-[2]">
              <label class="block text-[11px] font-semibold text-gray-500 mb-1">Cliente (opcional)</label>
              <input [(ngModel)]="openName" placeholder="Nombre"
                     class="w-full px-3 py-2.5 rounded-xl border-2 border-gray-100 focus:border-brand-indigo outline-none font-semibold">
            </div>
          </div>
          <button (click)="openSessionFlow()" [disabled]="working"
                  class="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-brand-orange text-white font-bold press-effect disabled:opacity-50 mb-2">
            <lucide-icon [img]="ChefHat" class="h-5 w-5"></lucide-icon>
            {{ working ? 'Abriendo…' : 'Abrir y tomar pedido' }}
          </button>
        </ng-container>

        <!-- SUCIA: liberar -->
        <ng-container *ngIf="selected.status === 'dirty'">
          <button (click)="changeStatus('free')"
                  class="w-full py-3 rounded-xl bg-emerald-500 text-white font-bold press-effect mb-2">
            Marcar como libre
          </button>
        </ng-container>

        <!-- Estado manual (staff) -->
        <details class="mb-2">
          <summary class="text-xs font-bold text-gray-400 uppercase cursor-pointer py-1">Estado manual</summary>
          <div class="grid grid-cols-2 gap-2 mt-2">
            <button *ngFor="let s of statuses" (click)="changeStatus(s.value)"
                    class="flex items-center gap-2 px-3 py-2.5 rounded-xl border-2 press-effect text-sm font-bold"
                    [class]="selected.status === s.value ? s.tile + ' ' + s.ring : 'border-gray-100 text-gray-700'">
              <span class="h-3 w-3 rounded-full" [class]="s.dot"></span>{{ s.label }}
            </button>
          </div>
        </details>

        <!-- Admin: editar / eliminar -->
        <div *ngIf="isAdmin" class="flex gap-2 pt-2 border-t border-gray-100">
          <button (click)="openEdit(selected)"
                  class="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-gray-100 text-gray-700 text-sm font-bold press-effect">
            <lucide-icon [img]="Pencil" class="h-4 w-4"></lucide-icon>Editar
          </button>
          <button (click)="removeTable(selected)"
                  class="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-red-50 text-red-600 text-sm font-bold press-effect">
            <lucide-icon [img]="Trash2" class="h-4 w-4"></lucide-icon>Eliminar
          </button>
        </div>
      </div>
    </div>

    <!-- Modal: unir mesa -->
    <div *ngIf="mergeSource" (click)="mergeSource = null"
         class="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div (click)="$event.stopPropagation()"
           class="bg-white w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl animate-slideUp">
        <div class="flex items-center justify-between mb-4">
          <h2 class="text-lg font-black text-gray-900">Unir a {{ mergeSource.label }}</h2>
          <button (click)="mergeSource = null" class="text-gray-400 press-effect">
            <lucide-icon [img]="X" class="h-6 w-6"></lucide-icon>
          </button>
        </div>
        <p class="text-xs text-gray-500 mb-3">Elige la mesa libre que se unirá a esta cuenta.</p>
        <div class="grid grid-cols-3 gap-2 max-h-72 overflow-y-auto">
          <button *ngFor="let t of mergeTargets" (click)="doMerge(t)" [disabled]="working"
                  class="flex flex-col items-center justify-center gap-0.5 h-20 rounded-xl border-2 border-emerald-200 bg-emerald-50 text-emerald-700 press-effect disabled:opacity-50">
            <span class="font-black text-sm">{{ t.label }}</span>
            <span class="text-[10px] font-bold uppercase">Libre</span>
          </button>
        </div>
        <p *ngIf="mergeTargets.length === 0" class="text-sm text-gray-400 text-center py-4">No hay mesas libres para unir.</p>
      </div>
    </div>

    <!-- Modal crear/editar mesa -->
    <div *ngIf="editing" (click)="editing = null"
         class="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div (click)="$event.stopPropagation()"
           class="bg-white w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl animate-slideUp">
        <div class="flex items-center justify-between mb-4">
          <h2 class="text-lg font-black text-gray-900">{{ editing.id ? 'Editar mesa' : 'Nueva mesa' }}</h2>
          <button (click)="editing = null" class="text-gray-400 press-effect">
            <lucide-icon [img]="X" class="h-6 w-6"></lucide-icon>
          </button>
        </div>

        <label class="block text-xs font-bold text-gray-500 uppercase mb-1">Nombre / Número</label>
        <input [(ngModel)]="editing.label" placeholder="Mesa 1"
               class="w-full mb-3 px-3 py-2.5 rounded-xl border-2 border-gray-100 focus:border-brand-indigo outline-none font-semibold">

        <label class="block text-xs font-bold text-gray-500 uppercase mb-1">Zona</label>
        <input [(ngModel)]="editing.zone" placeholder="Salón / Terraza / Barra"
               class="w-full mb-3 px-3 py-2.5 rounded-xl border-2 border-gray-100 focus:border-brand-indigo outline-none font-semibold">

        <label class="block text-xs font-bold text-gray-500 uppercase mb-1">Capacidad</label>
        <input type="number" min="1" [(ngModel)]="editing.capacity"
               class="w-full mb-5 px-3 py-2.5 rounded-xl border-2 border-gray-100 focus:border-brand-indigo outline-none font-semibold">

        <button (click)="saveTable()" [disabled]="!editing.label?.trim() || saving"
                class="w-full py-3 rounded-xl bg-brand-indigo text-white font-bold press-effect disabled:opacity-50">
          {{ saving ? 'Guardando…' : 'Guardar' }}
        </button>
      </div>
    </div>
  `
})
export class TablesMapComponent implements OnInit, OnDestroy {
  Plus = Plus; X = X; Users = Users; Pencil = Pencil; Trash2 = Trash2;
  LayoutGrid = LayoutGrid; Receipt = Receipt; ChefHat = ChefHat; Link2 = Link2; Unlink = Unlink;

  tables: RestaurantTable[] = [];
  sessions: TableSession[] = [];
  orders: Order[] = [];
  loaded = false;
  isAdmin = false;
  selected: RestaurantTable | null = null;
  editing: Partial<RestaurantTable> | null = null;
  mergeSource: RestaurantTable | null = null;
  saving = false;
  working = false;

  openGuests = 2;
  openName = '';

  readonly statuses: StatusMeta[] = [
    { value: 'free',     label: 'Libre',       dot: 'bg-emerald-500', tile: 'bg-emerald-50 border-emerald-200 text-emerald-700', ring: 'ring-2 ring-emerald-300' },
    { value: 'occupied', label: 'Ocupada',     dot: 'bg-red-500',     tile: 'bg-red-50 border-red-200 text-red-700',             ring: 'ring-2 ring-red-300' },
    { value: 'bill',     label: 'Cuenta',      dot: 'bg-amber-400',   tile: 'bg-amber-50 border-amber-200 text-amber-700',       ring: 'ring-2 ring-amber-300' },
    { value: 'dirty',    label: 'Por limpiar', dot: 'bg-gray-400',    tile: 'bg-gray-100 border-gray-300 text-gray-600',         ring: 'ring-2 ring-gray-300' }
  ];

  private subs: Subscription[] = [];

  constructor(
    private tableService: TableService,
    private sessionService: SessionService,
    private appService: AppService,
    private auth: AuthService,
    private toast: ToastService,
    private outbox: OutboxService,
    private router: Router
  ) {}

  ngOnInit() {
    this.isAdmin = this.auth.canAccessAdmin();
    this.tableService.start();
    this.sessionService.start();
    this.subs.push(this.tableService.tables$.subscribe(t => (this.tables = t)));
    this.subs.push(this.tableService.loaded$.subscribe(l => (this.loaded = l)));
    this.subs.push(this.sessionService.sessions$.subscribe(s => (this.sessions = s)));
    this.subs.push(this.appService.orders$.subscribe(o => (this.orders = o)));
  }

  ngOnDestroy() {
    this.subs.forEach(s => s.unsubscribe());
  }

  meta(status: TableStatus): StatusMeta {
    return this.statuses.find(s => s.value === status) ?? this.statuses[0];
  }

  sessionFor(t: RestaurantTable): TableSession | undefined {
    return this.sessions.find(s => s.tableId === t.id);
  }

  liveTotal(sessionId: string): number {
    return this.orders
      .filter(o => o.sessionId === sessionId)
      .reduce((sum, o) => sum + o.total, 0);
  }

  openTable(t: RestaurantTable) {
    this.selected = t;
    this.openGuests = t.capacity || 2;
    this.openName = '';
  }

  closeSheet() {
    this.selected = null;
  }

  async openSessionFlow() {
    if (!this.selected) return;
    this.working = true;
    try {
      await this.sessionService.openSession(this.selected, this.openGuests, this.openName.trim());
      this.selected = null;
      this.router.navigate(['/menu']);
      this.toast.success('Mesa abierta · tomando pedido');
    } catch {
      this.toast.error('No se pudo abrir la mesa');
    } finally {
      this.working = false;
    }
  }

  goToSession(sess: TableSession) {
    this.selected = null;
    this.router.navigate(['/mesas/cuenta', sess.id]);
  }

  // ── Unir / separar mesas ────────────────────────────────────

  isMerged(t: RestaurantTable): boolean {
    return !!t.mergedInto;
  }

  primaryLabel(t: RestaurantTable): string {
    return this.tables.find(x => x.id === t.mergedInto)?.label ?? '—';
  }

  /** Mesas libres candidatas para unir (no unidas, sin cuenta). */
  get mergeTargets(): RestaurantTable[] {
    return this.tables.filter(t =>
      t.id !== this.mergeSource?.id && t.status === 'free' && !t.mergedInto && !this.sessionFor(t)
    );
  }

  startMerge(t: RestaurantTable) {
    this.mergeSource = t;
    this.selected = null;
  }

  async doMerge(target: RestaurantTable) {
    if (!this.mergeSource) return;
    const source = this.mergeSource;
    this.mergeSource = null;
    if (this.outbox.blocked(this.sessionFor(source)?.id)) return;
    this.working = true;
    try {
      await this.sessionService.mergeTables(source, target);
      this.toast.success(`${target.label} unida a ${source.label}`);
    } catch {
      this.toast.error('No se pudo unir la mesa');
    } finally {
      this.working = false;
    }
  }

  async separar(t: RestaurantTable) {
    if (this.outbox.blocked(t.id)) return;
    try {
      await this.sessionService.unmergeTable(t);
      this.selected = null;
      this.toast.success(`${t.label} separada`);
    } catch {
      this.toast.error('No se pudo separar la mesa');
    }
  }

  /** Va a la cuenta de la mesa principal de una mesa unida. */
  goToPrimary(t: RestaurantTable) {
    const primary = this.tables.find(x => x.id === t.mergedInto);
    if (!primary) return;
    const sess = this.sessionFor(primary);
    this.selected = null;
    if (sess) this.router.navigate(['/mesas/cuenta', sess.id]);
    else this.toast.info(`${primary.label} no tiene cuenta abierta`);
  }

  async changeStatus(status: TableStatus) {
    if (!this.selected || this.outbox.blocked(this.selected.id)) return;
    try {
      await this.tableService.setStatus(this.selected.id, status);
      this.selected = null;
    } catch {
      this.toast.error('No se pudo cambiar el estado de la mesa');
    }
  }

  openCreate() {
    this.editing = { label: '', zone: 'Salón', capacity: 4 };
  }

  openEdit(t: RestaurantTable) {
    this.selected = null;
    this.editing = { id: t.id, label: t.label, zone: t.zone, capacity: t.capacity };
  }

  async saveTable() {
    if (!this.editing || !this.editing.label?.trim()) return;
    this.saving = true;
    try {
      if (this.editing.id) {
        await this.tableService.updateTable(this.editing.id, {
          label: this.editing.label.trim(),
          zone: this.editing.zone ?? '',
          capacity: Number(this.editing.capacity) || 1
        });
      } else {
        await this.tableService.createTable({
          label: this.editing.label.trim(),
          zone: this.editing.zone ?? '',
          capacity: Number(this.editing.capacity) || 1
        });
      }
      this.editing = null;
      this.toast.success('Mesa guardada');
    } catch {
      this.toast.error('No se pudo guardar la mesa');
    } finally {
      this.saving = false;
    }
  }

  async removeTable(t: RestaurantTable) {
    if (this.sessionFor(t)) {
      this.toast.warning('No puedes eliminar una mesa con cuenta abierta');
      return;
    }
    try {
      await this.tableService.deactivateTable(t.id);
      this.selected = null;
      this.toast.success('Mesa eliminada');
    } catch {
      this.toast.error('No se pudo eliminar la mesa');
    }
  }
}

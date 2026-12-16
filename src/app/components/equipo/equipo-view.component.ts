import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule, Users, Search } from 'lucide-angular';
import { UserAdminService, ManagedUser } from '../../services/user-admin.service';
import { AuthService } from '../../services/auth.service';
import { ToastService } from '../../services/toast.service';
import { ConfirmDialogService } from '../../services/confirm-dialog.service';
import { UserRole, ROLE_LABELS } from '../../models/types';

type Filter = 'equipo' | 'clientes' | 'todos';

/**
 * Equipo: el admin ve todos los usuarios y les cambia el rol.
 * Para sumar a alguien: que se registre en la app (queda como cliente) y aquí se le asigna su rol.
 */
@Component({
  selector: 'app-equipo-view',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  template: `
  <div class="page space-y-5">
    <div>
      <h1 class="flex items-center gap-2 text-2xl font-bold text-gray-900">
        <lucide-icon [img]="UsersIcon" class="h-6 w-6 text-brand-indigo"></lucide-icon> Equipo
      </h1>
      <p class="mt-1 text-sm text-gray-500">Para sumar a alguien: que cree su cuenta en la app y aquí le asignas el rol.</p>
    </div>

    <div class="flex flex-wrap items-center gap-2">
      <button *ngFor="let f of filters" (click)="filter = f.id" class="chip" [class.chip-on]="filter === f.id">
        {{ f.label }} <span class="opacity-70">{{ count(f.id) }}</span>
      </button>
      <label class="relative ml-auto w-full sm:w-72">
        <lucide-icon [img]="Search" [size]="16" class="pointer-events-none absolute left-3 top-1/2 flex -translate-y-1/2 text-gray-400"></lucide-icon>
        <input [(ngModel)]="q" placeholder="Buscar por nombre o correo"
               class="w-full rounded-xl border border-gray-200 bg-white py-2 pl-10 pr-3 text-sm outline-none focus:border-brand-indigo">
      </label>
    </div>

    <p *ngIf="loading" class="text-sm text-gray-400">Cargando…</p>
    <p *ngIf="!loading && !visible.length" class="text-sm text-gray-400">No hay usuarios que coincidan.</p>

    <div class="card-grid">
      <div *ngFor="let u of visible; trackBy: trackById" class="panel flex items-center gap-3 !p-4">
        <div class="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-brand-indigo/10 font-bold text-brand-indigo">
          {{ (u.name || u.email).charAt(0).toUpperCase() }}
        </div>
        <div class="min-w-0 flex-1">
          <p class="truncate font-semibold text-gray-900">{{ u.name || '(sin nombre)' }} <span *ngIf="u.id === myId" class="text-xs font-normal text-gray-400">· tú</span></p>
          <p class="truncate text-xs text-gray-500">{{ u.email }}</p>
          <p class="text-[11px] text-gray-400">{{ u.lastSignInAt ? 'Último ingreso ' + (u.lastSignInAt | date:'d MMM, HH:mm') : 'Nunca ingresó' }}</p>
        </div>
        <select [ngModel]="u.role" (ngModelChange)="changeRole(u, $event)" [disabled]="u.id === myId || savingId === u.id"
                [attr.aria-label]="'Rol de ' + (u.name || u.email)"
                class="flex-shrink-0 rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-sm font-semibold text-gray-700 disabled:opacity-50">
          <option *ngFor="let r of roles" [value]="r">{{ roleLabels[r] }}</option>
        </select>
      </div>
    </div>
  </div>
  `
})
export class EquipoViewComponent implements OnInit {
  UsersIcon = Users; Search = Search;
  readonly roles = Object.keys(ROLE_LABELS) as UserRole[];
  readonly roleLabels = ROLE_LABELS;
  readonly filters: { id: Filter; label: string }[] = [
    { id: 'equipo', label: 'Equipo' }, { id: 'clientes', label: 'Clientes' }, { id: 'todos', label: 'Todos' }
  ];

  users: ManagedUser[] = [];
  filter: Filter = 'equipo';
  q = '';
  loading = true;
  savingId: string | null = null;
  readonly myId: string | undefined;

  constructor(
    private admin: UserAdminService,
    auth: AuthService,
    private toast: ToastService,
    private confirm: ConfirmDialogService
  ) {
    this.myId = auth.getCurrentUser()?.id;
  }

  async ngOnInit() {
    try { this.users = await this.admin.list(); }
    catch (e: any) { this.toast.error(e?.message ?? 'No se pudieron cargar los usuarios'); }
    finally { this.loading = false; }
  }

  private matches(u: ManagedUser, f: Filter) {
    return f === 'todos' || (f === 'clientes') === (u.role === 'customer');
  }

  count(f: Filter) { return this.users.filter(u => this.matches(u, f)).length; }

  get visible(): ManagedUser[] {
    const q = this.q.trim().toLowerCase();
    return this.users.filter(u => this.matches(u, this.filter)
      && (!q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)));
  }

  async changeRole(u: ManagedUser, role: UserRole) {
    const prev = u.role;
    if (role === prev) return;
    u.role = role;   // optimista; se revierte si cancela o falla
    if (role === 'admin' && !(await this.confirm.confirm({
      title: 'Dar acceso de admin',
      message: `${u.name || u.email} podrá ver todo, cambiar precios, roles y cuentas del negocio.`,
      confirmText: 'Hacer admin'
    }))) { u.role = prev; return; }

    this.savingId = u.id;
    try {
      await this.admin.setRole(u.id, role);
      this.toast.success(`${u.name || u.email} ahora es ${this.roleLabels[role]}`);
    } catch (e: any) {
      u.role = prev;
      this.toast.error(e?.message ?? 'No se pudo cambiar el rol');
    } finally {
      this.savingId = null;
    }
  }

  trackById = (_: number, u: ManagedUser) => u.id;
}

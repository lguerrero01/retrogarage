import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LucideAngularModule, LifeBuoy, Search, ArrowRight, Sun, Lightbulb } from 'lucide-angular';
import { ROLE_LABELS } from '../../models/types';
import { DAILY_ROUTINE, HELP_GROUPS, HelpGroup, ROLE_SUMMARY } from './ayuda-content';

/** Guía de uso de la app: rutina del día, qué ve cada rol y cada módulo paso a paso. */
@Component({
  selector: 'app-ayuda-view',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, LucideAngularModule],
  template: `
  <div class="page space-y-6">
    <div>
      <h1 class="flex items-center gap-2 text-2xl font-bold text-gray-900">
        <lucide-icon [img]="LifeBuoy" class="h-6 w-6 text-brand-indigo"></lucide-icon> Ayuda
      </h1>
      <p class="mt-1 text-sm text-gray-500">Cómo funciona cada parte de Retro Garage, en pocas palabras.</p>
    </div>

    <label class="relative block max-w-xl">
      <lucide-icon [img]="Search" [size]="16" class="pointer-events-none absolute left-3 top-1/2 flex -translate-y-1/2 text-gray-400"></lucide-icon>
      <input [(ngModel)]="q" (ngModelChange)="filter()" placeholder="Buscar: cobrar, descuento, cierre de caja…"
             class="w-full rounded-xl border border-gray-200 bg-white py-2.5 pl-10 pr-3 text-sm outline-none focus:border-brand-indigo">
    </label>

    <ng-container *ngIf="!q.trim()">
      <!-- Rutina del día -->
      <section class="panel">
        <h2 class="panel-title flex items-center gap-2"><lucide-icon [img]="Sun" class="h-4 w-4"></lucide-icon> Un día de trabajo</h2>
        <div class="grid gap-5 md:grid-cols-3">
          <div *ngFor="let step of routine; let n = index">
            <p class="mb-2 flex items-center gap-2 font-bold text-gray-900">
              <span class="flex h-6 w-6 items-center justify-center rounded-full bg-brand-indigo text-xs text-white">{{ n + 1 }}</span>{{ step.when }}
            </p>
            <ul class="space-y-1.5 text-sm text-gray-600">
              <li *ngFor="let it of step.items" class="flex gap-2"><span class="text-brand-indigo">•</span>{{ it }}</li>
            </ul>
          </div>
        </div>
      </section>

      <!-- Roles -->
      <section class="panel">
        <h2 class="panel-title">Qué ve cada rol</h2>
        <div class="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
          <div *ngFor="let r of roles" class="rounded-xl bg-gray-50 p-3">
            <p class="text-sm font-bold text-gray-900">{{ roleLabels[r.role] }}</p>
            <p class="text-xs text-gray-500">{{ r.sees }}</p>
          </div>
        </div>
        <p class="mt-3 text-xs text-gray-400">Los roles se asignan en Equipo.</p>
      </section>

      <!-- Índice -->
      <nav class="flex flex-wrap gap-2" aria-label="Secciones de la ayuda">
        <a *ngFor="let g of groups" [href]="'#' + g.id" (click)="jump($event, g.id)" class="chip">{{ g.label }}</a>
      </nav>
    </ng-container>

    <p *ngIf="!shown.length" class="text-sm text-gray-400">No encontramos nada con "{{ q }}".</p>

    <section *ngFor="let g of shown" [id]="g.id" class="scroll-mt-24 space-y-3">
      <h2 class="text-lg font-bold text-gray-900">{{ g.label }}</h2>
      <details *ngFor="let t of g.topics" class="panel group !p-0" [open]="!!q.trim()">
        <summary class="flex cursor-pointer list-none items-start justify-between gap-3 p-5">
          <div>
            <p class="font-bold text-gray-900">{{ t.title }}</p>
            <p class="mt-0.5 text-sm text-gray-500">{{ t.summary }}</p>
            <div class="mt-2 flex flex-wrap gap-1">
              <span *ngFor="let r of t.roles" class="rounded-full bg-brand-indigo/10 px-2 py-0.5 text-[11px] font-semibold text-brand-indigo">{{ roleLabels[r] }}</span>
            </div>
          </div>
          <span class="mt-1 text-gray-400 transition-transform group-open:rotate-90">›</span>
        </summary>
        <div class="border-t border-gray-100 px-5 pb-5 pt-4">
          <ol class="space-y-2 text-sm text-gray-700">
            <li *ngFor="let s of t.steps; let i = index" class="flex gap-3">
              <span class="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-gray-100 text-[11px] font-bold text-gray-500">{{ i + 1 }}</span>
              <span>{{ s }}</span>
            </li>
          </ol>
          <div *ngIf="t.tips?.length" class="mt-4 space-y-1 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
            <p *ngFor="let tip of t.tips" class="flex gap-2"><lucide-icon [img]="Lightbulb" class="mt-0.5 h-4 w-4 flex-shrink-0"></lucide-icon>{{ tip }}</p>
          </div>
          <a *ngIf="t.route" [routerLink]="t.route" class="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-indigo">
            Ir a {{ t.title }} <lucide-icon [img]="ArrowRight" class="h-4 w-4"></lucide-icon>
          </a>
        </div>
      </details>
    </section>
  </div>
  `
})
export class AyudaViewComponent {
  LifeBuoy = LifeBuoy; Search = Search; ArrowRight = ArrowRight; Sun = Sun; Lightbulb = Lightbulb;
  readonly routine = DAILY_ROUTINE;
  readonly roles = ROLE_SUMMARY;
  readonly roleLabels = ROLE_LABELS;
  readonly groups = HELP_GROUPS;

  q = '';
  shown: HelpGroup[] = HELP_GROUPS;

  filter() {
    const q = norm(this.q.trim());
    this.shown = !q ? HELP_GROUPS : HELP_GROUPS
      .map(g => ({ ...g, topics: g.topics.filter(t => norm([t.title, t.summary, ...t.steps, ...(t.tips ?? [])].join(' ')).includes(q)) }))
      .filter(g => g.topics.length);
  }

  /** El router usa hash propio; desplazamos a mano para no cambiar de ruta. */
  jump(ev: Event, id: string) {
    ev.preventDefault();
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

/** Minúsculas y sin acentos, para que "cobro" encuentre "Cobró". */
function norm(s: string) { return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }

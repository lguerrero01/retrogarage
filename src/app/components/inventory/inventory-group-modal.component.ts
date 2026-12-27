import { Component, Input, Output, EventEmitter, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule, X, Search, Layers } from 'lucide-angular';
import { InventoryItem, byName, distinct, groupMembers, itemLabel, repeatedNameError } from '../../models/types';

export interface NewGroup {
  name: string;
  category: string;
  members: { item: InventoryItem; name: string }[];
}

/** Junta insumos que ya existen en un grupo: primero se marcan, después se le pone nombre. */
@Component({
  selector: 'app-inventory-group-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  template: `
    <div class="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-2 sm:p-4 animate-fadeIn">
      <form (ngSubmit)="next()" role="dialog" aria-modal="true" aria-labelledby="group-title"
            class="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[92vh] flex flex-col animate-scaleIn">
        <div class="flex items-center justify-between px-5 py-4 bg-gradient-to-br from-brand-indigo to-brand-purple text-white rounded-t-2xl">
          <div class="min-w-0">
            <h2 id="group-title" class="font-extrabold text-lg flex items-center gap-2">
              <lucide-icon [img]="Layers" class="h-5 w-5"></lucide-icon> Agrupar sabores
            </h2>
            <p class="text-xs text-white/80">
              {{ step === 'pick' ? 'Marca los que son el mismo producto en distinto sabor o modelo.' : 'Revisa cómo van a quedar.' }}
            </p>
          </div>
          <button type="button" (click)="close.emit()" [disabled]="saving" aria-label="Cerrar" class="p-1 hover:bg-white/15 rounded-lg press-effect">
            <lucide-icon [img]="X" class="h-5 w-5"></lucide-icon>
          </button>
        </div>

        <!-- Paso 1: marcar -->
        <ng-container *ngIf="step === 'pick'">
          <div class="px-5 pt-4 relative">
            <lucide-icon [img]="Search" class="h-4 w-4 text-gray-400 absolute left-8 top-1/2"></lucide-icon>
            <input [(ngModel)]="search" (ngModelChange)="filter()" name="search" placeholder="Buscar, ej. refresco" aria-label="Buscar insumo"
              class="w-full pl-9 pr-4 py-2.5 border border-gray-300 rounded-xl text-sm focus:ring-2 focus:ring-brand-orange focus:border-transparent">
          </div>
          <div class="flex-1 overflow-y-auto px-5 py-3">
            <label *ngFor="let item of visible; trackBy: trackItem"
                   class="flex items-center gap-3 py-2.5 border-b border-gray-100 cursor-pointer">
              <input type="checkbox" [checked]="picked.has(item.id)" (change)="toggle(item.id)" class="h-5 w-5 accent-brand-indigo">
              <span class="min-w-0 flex-1">
                <span class="block font-semibold text-gray-900 truncate text-sm">{{ itemLabel(item) }}</span>
                <span class="block text-xs text-gray-500">{{ item.category || 'Sin categoría' }} · {{ item.quantity }} {{ item.unit }}</span>
              </span>
            </label>
            <p *ngIf="visible.length === 0" class="text-center text-sm text-gray-500 py-10">Sin resultados</p>
          </div>
        </ng-container>

        <!-- Paso 2: nombres -->
        <div *ngIf="step === 'name'" class="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          <div>
            <label for="group-name" class="block text-sm font-semibold text-gray-700 mb-1">Nombre del grupo *</label>
            <input [(ngModel)]="name" id="group-name" name="name" list="group-names" autocomplete="off" placeholder="Ej. Refresco 1lt"
              class="w-full border border-gray-300 rounded-lg px-4 py-3 focus:ring-2 focus:ring-brand-orange focus:border-transparent">
            <datalist id="group-names"><option *ngFor="let g of groupNames" [value]="g"></option></datalist>
          </div>
          <div>
            <label for="group-category" class="block text-sm font-semibold text-gray-700 mb-1">Categoría</label>
            <input [(ngModel)]="category" id="group-category" name="category" list="group-categories" autocomplete="off" placeholder="Ej. Refrescos"
              class="w-full border border-gray-300 rounded-lg px-4 py-3 focus:ring-2 focus:ring-brand-orange focus:border-transparent">
            <datalist id="group-categories"><option *ngFor="let c of categories" [value]="c"></option></datalist>
          </div>
          <div>
            <p class="text-sm font-semibold text-gray-700">Cómo se llama cada sabor</p>
            <p class="text-xs text-gray-500 mb-1">El stock, el costo y las recetas no cambian.</p>
            <div *ngFor="let m of members; let i = index" class="py-2 border-b border-gray-100">
              <input [(ngModel)]="m.name" [name]="'member-' + m.item.id" [attr.aria-label]="'Sabor de ' + itemLabel(m.item)"
                class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-brand-orange focus:border-transparent">
              <p *ngIf="m.name.trim() !== m.item.name" class="text-xs text-gray-500 mt-1">Antes: {{ m.item.name }}</p>
            </div>
          </div>
        </div>

        <div class="px-5 py-4 border-t border-gray-100 space-y-3">
          <p *ngIf="step === 'name' && error" role="alert" class="text-sm text-red-600">{{ error }}</p>
          <div class="flex gap-3">
            <button type="button" (click)="step === 'pick' ? close.emit() : step = 'pick'" [disabled]="saving"
              class="flex-1 py-3 rounded-xl font-semibold bg-gray-100 hover:bg-gray-200 text-gray-700 press-effect">
              {{ step === 'pick' ? 'Cancelar' : 'Volver' }}
            </button>
            <button type="submit" [disabled]="saving || (step === 'pick' ? picked.size === 0 : !!error)"
              class="flex-1 py-3 rounded-xl font-semibold bg-brand-indigo hover:bg-brand-indigo/90 text-white press-effect disabled:opacity-50">
              {{ saving ? 'Guardando...' : step === 'pick' ? 'Seguir (' + picked.size + ')' : 'Agrupar' }}
            </button>
          </div>
        </div>
      </form>
    </div>
  `
})
export class InventoryGroupModalComponent implements OnInit {
  @Input() items: InventoryItem[] = [];
  @Input() saving = false;
  @Output() group = new EventEmitter<NewGroup>();
  @Output() close = new EventEmitter<void>();

  X = X;
  Search = Search;
  Layers = Layers;
  itemLabel = itemLabel;

  step: 'pick' | 'name' = 'pick';
  search = '';
  visible: InventoryItem[] = [];
  picked = new Set<string>();

  name = '';
  category = '';
  members: NewGroup['members'] = [];

  categories: string[] = [];
  groupNames: string[] = [];

  ngOnInit(): void {
    this.categories = distinct(this.items.map(i => i.category));
    this.groupNames = distinct(this.items.map(i => i.subcategory));
    this.filter();
  }

  /** Tras cambiar la búsqueda. */
  filter(): void {
    const q = this.search.trim().toLowerCase();
    this.visible = this.items
      .filter(i => !q || `${i.category} ${itemLabel(i)}`.toLowerCase().includes(q))
      .sort((a, b) => byName.compare(itemLabel(a), itemLabel(b)));
  }

  toggle(id: string): void {
    if (!this.picked.delete(id)) this.picked.add(id);
  }

  get error(): string {
    if (!this.name.trim()) return 'Escribe el nombre del grupo';
    if (this.members.some(m => !m.name.trim())) return 'Falta el nombre de un sabor';
    const existing = groupMembers(this.items, { category: this.category, subcategory: this.name })
      .filter(i => !this.picked.has(i.id));
    return repeatedNameError(this.members.map(m => m.name), existing);
  }

  next(): void {
    if (this.step === 'pick') {
      if (this.picked.size) this.suggest();
    } else if (!this.error && !this.saving) {
      this.group.emit({
        name: this.name.trim(), category: this.category.trim(),
        members: this.members.map(m => ({ item: m.item, name: m.name.trim() }))
      });
    }
  }

  /** Propone nombres: lo que se repite en todos es el grupo; lo que cambia, el sabor. */
  private suggest(): void {
    const items = this.items.filter(i => this.picked.has(i.id));
    const words = (s: string) => s.split(/\s+/).filter(Boolean);
    const isCommon = (w: string) => items.length > 1
      && items.every(i => words(i.name.toLowerCase()).includes(w.toLowerCase()));
    const common = words(items[0].name).filter(isCommon);

    this.category = mostUsed(items.map(i => i.category));
    // Solo se repite la medida ("1lt"): se completa con la categoría.
    const onlySize = common.length > 0 && common.every(w => /\d/.test(w));
    this.name = mostUsed(items.map(i => i.subcategory)) || [onlySize ? this.category : '', ...common].join(' ').trim();
    this.members = items.map(item => ({
      item, name: words(item.name).filter(w => !isCommon(w)).join(' ') || item.name
    }));
    this.step = 'name';
  }

  trackItem(_: number, i: InventoryItem): string { return i.id; }
}

/** El valor que más se repite, sin contar vacíos; '' si no hay. */
function mostUsed(values: string[]): string {
  const count = (v: string) => values.filter(x => x === v).length;
  return distinct(values).sort((a, b) => count(b) - count(a))[0] ?? '';
}

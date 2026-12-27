import { Component, Input, Output, EventEmitter, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule, X, Save, Plus, Trash2, ChefHat } from 'lucide-angular';
import { InventoryItem, RecipeIngredient, cleanRecipe, distinct, groupMembers, itemLabel, prepUnitCost, realUnitCost, repeatedNameError } from '../../models/types';
import { FlavorLine, InventoryFlavorLinesComponent, flavorError, namedLines, toNewItems } from './inventory-flavor-lines.component';

@Component({
  selector: 'app-inventory-item-form',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule, InventoryFlavorLinesComponent],
  template: `
    <div class="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 animate-fadeIn"
         (click)="close.emit()">
      <div class="bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[88vh] overflow-y-auto animate-scaleIn"
           (click)="$event.stopPropagation()">
        <div class="flex items-center justify-between px-5 py-4 bg-gradient-to-br from-brand-indigo to-brand-purple text-white rounded-t-2xl">
          <h2 class="font-extrabold text-lg">{{ item ? 'Editar ítem' : 'Nuevo ítem' }}</h2>
          <button (click)="close.emit()" class="p-1 hover:bg-white/15 rounded-lg press-effect">
            <lucide-icon [img]="X" class="h-5 w-5"></lucide-icon>
          </button>
        </div>

        <form (ngSubmit)="submit()" class="p-5 space-y-4">
          <label *ngIf="!item" class="flex items-center gap-3 rounded-xl border p-3 cursor-pointer"
                 [class]="hasFlavors ? 'border-green-600 bg-green-50' : 'border-gray-200'">
            <input type="checkbox" [(ngModel)]="hasFlavors" name="hasFlavors" class="h-5 w-5 accent-green-600">
            <span>
              <span class="block text-sm font-semibold text-gray-700">Viene en varios sabores o modelos</span>
              <span class="block text-xs text-gray-500">Los cargas todos aquí, cada uno con su stock.</span>
            </span>
          </label>

          <div>
            <label class="block text-sm font-semibold text-gray-700 mb-1">{{ hasFlavors ? 'Nombre del producto *' : 'Nombre *' }}</label>
            <input [(ngModel)]="model.name" name="name" required
              class="w-full border border-gray-300 rounded-lg px-4 py-3 focus:ring-2 focus:ring-brand-orange focus:border-transparent transition-colors"
              [placeholder]="hasFlavors ? 'Ej. Refresco 1lt' : 'Ej. Harina de trigo'">
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-sm font-semibold text-gray-700 mb-1">Categoría</label>
              <input [(ngModel)]="model.category" name="category" list="inv-categories" autocomplete="off"
                class="w-full border border-gray-300 rounded-lg px-4 py-3 focus:ring-2 focus:ring-brand-orange focus:border-transparent transition-colors"
                placeholder="Ej. Secos">
              <datalist id="inv-categories"><option *ngFor="let c of categories" [value]="c"></option></datalist>
            </div>
            <div>
              <label class="block text-sm font-semibold text-gray-700 mb-1">Unidad</label>
              <input [(ngModel)]="model.unit" name="unit"
                class="w-full border border-gray-300 rounded-lg px-4 py-3 focus:ring-2 focus:ring-brand-orange focus:border-transparent transition-colors"
                placeholder="kg, L, unidad">
            </div>
          </div>

          <div *ngIf="hasFlavors">
            <p class="text-sm font-semibold text-gray-700">Sabores y cuánto hay de cada uno</p>
            <app-inventory-flavor-lines [lines]="flavors"></app-inventory-flavor-lines>
            <p *ngIf="flavorsError" role="alert" class="text-sm text-red-600 mt-2">{{ flavorsError }}</p>
          </div>

          <div *ngIf="!hasFlavors">
            <label for="inv-subcategory" class="block text-sm font-semibold text-gray-700 mb-1">
              Grupo o subcategoría <span class="text-gray-400 font-normal">(opcional)</span>
            </label>
            <input [(ngModel)]="model.subcategory" id="inv-subcategory" name="subcategory" list="inv-subcategories" autocomplete="off"
              class="w-full border border-gray-300 rounded-lg px-4 py-3 focus:ring-2 focus:ring-brand-orange focus:border-transparent transition-colors"
              placeholder="Ej. Refresco 1lt">
            <datalist id="inv-subcategories"><option *ngFor="let s of subcategories" [value]="s"></option></datalist>
            <p class="text-xs text-gray-500 mt-1">
              Para que salga junto con otros sabores del mismo producto. En Nombre va solo el sabor, p. ej. Chinotto.
            </p>
            <p *ngIf="nameError" role="alert" class="text-sm text-red-600 mt-1">{{ nameError }}</p>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div *ngIf="!item && !hasFlavors">
              <label class="block text-sm font-semibold text-gray-700 mb-1">Cantidad inicial</label>
              <input [(ngModel)]="model.quantity" name="quantity" type="number" min="0" step="0.01"
                class="w-full border border-gray-300 rounded-lg px-4 py-3 focus:ring-2 focus:ring-brand-orange focus:border-transparent transition-colors">
            </div>
            <div [class.col-span-2]="!!item || hasFlavors">
              <label class="block text-sm font-semibold text-gray-700 mb-1">Stock mínimo{{ hasFlavors ? ' de cada sabor' : '' }}</label>
              <input [(ngModel)]="model.minQuantity" name="minQuantity" type="number" min="0" step="0.01"
                class="w-full border border-gray-300 rounded-lg px-4 py-3 focus:ring-2 focus:ring-brand-orange focus:border-transparent transition-colors">
            </div>
          </div>

          <!-- Sub-receta -->
          <div *ngIf="!hasFlavors" class="rounded-xl border p-3 space-y-3" [class]="isPrep ? 'border-brand-purple/40 bg-brand-purple/5' : 'border-gray-200'">
            <label class="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" [(ngModel)]="isPrep" name="isPrep" class="h-4 w-4 accent-brand-purple">
              <lucide-icon [img]="ChefHat" class="h-4 w-4 text-brand-purple"></lucide-icon>
              <span class="text-sm font-semibold text-gray-700">Es una preparación (sub-receta)</span>
            </label>
            <p class="text-xs text-gray-500 -mt-1">
              Se elabora en cocina con otros insumos, como una salsa o la cebolla caramelizada.
              Su stock sube al tocar "Producir lote".
            </p>

            <ng-container *ngIf="isPrep">
              <div>
                <label class="block text-xs font-semibold text-gray-600 mb-1">Un lote rinde ({{ model.unit || 'unidad' }})</label>
                <input [(ngModel)]="batchYield" name="batchYield" type="number" min="0.0001" step="0.01"
                  class="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-brand-orange focus:border-transparent">
              </div>

              <p class="text-xs font-semibold text-gray-600">Ingredientes de un lote</p>
              <div *ngFor="let ing of recipe; let i = index" class="flex items-center gap-2">
                <select [(ngModel)]="ing.itemId" [name]="'ing' + i" (ngModelChange)="onIngredientChange(ing)"
                  class="flex-1 min-w-0 border border-gray-300 rounded-lg px-2 py-2 text-sm">
                  <option value="" disabled>Insumo…</option>
                  <option *ngFor="let it of ingredientOptions" [value]="it.id">{{ itemLabel(it) }}</option>
                </select>
                <input [(ngModel)]="ing.qty" [name]="'qty' + i" type="number" min="0" step="0.001"
                  class="w-20 border border-gray-300 rounded-lg px-2 py-2 text-sm">
                <span class="w-10 text-xs text-gray-500 truncate">{{ ing.unit }}</span>
                <button type="button" (click)="recipe.splice(i, 1)" title="Quitar"
                  class="p-2 text-red-600 hover:bg-red-50 rounded-lg press-effect">
                  <lucide-icon [img]="Trash2" class="h-4 w-4"></lucide-icon>
                </button>
              </div>
              <button type="button" (click)="recipe.push({ itemId: '', itemName: '', qty: 0, unit: '' })"
                class="w-full flex items-center justify-center gap-1.5 border border-dashed border-brand-purple/50 text-brand-purple text-sm font-semibold py-2 rounded-lg press-effect hover:bg-brand-purple/5">
                <lucide-icon [img]="Plus" class="h-4 w-4"></lucide-icon> Agregar ingrediente
              </button>
              <p class="text-xs text-gray-600">
                Costo calculado: <span class="font-bold">\${{ prepCost.toFixed(4) }}</span> / {{ model.unit || 'unidad' }}
              </p>
            </ng-container>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div *ngIf="!prep">
              <label class="block text-sm font-semibold text-gray-700 mb-1">Costo / {{ model.unit || 'unidad' }}</label>
              <div class="relative">
                <span class="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">$</span>
                <input [(ngModel)]="model.cost" name="cost" type="number" min="0" step="0.0001"
                  class="w-full border border-gray-300 rounded-lg pl-7 pr-3 py-3 focus:ring-2 focus:ring-brand-orange focus:border-transparent transition-colors">
              </div>
            </div>
            <div [class.col-span-2]="prep">
              <label class="block text-sm font-semibold text-gray-700 mb-1">Rendimiento %</label>
              <input [(ngModel)]="model.yieldFactor" name="yieldFactor" type="number" min="1" max="100" step="0.5"
                class="w-full border border-gray-300 rounded-lg px-4 py-3 focus:ring-2 focus:ring-brand-orange focus:border-transparent transition-colors">
            </div>
          </div>
          <p *ngIf="!prep && realCost > 0" class="text-xs text-gray-500 -mt-2">
            Costo real (con merma): <span class="font-bold text-gray-700">\${{ realCost.toFixed(4) }}</span> / {{ model.unit || 'unidad' }}
          </p>

          <div>
            <label class="block text-sm font-semibold text-gray-700 mb-1">Notas</label>
            <textarea [(ngModel)]="model.notes" name="notes" rows="2"
              class="w-full border border-gray-300 rounded-lg px-4 py-3 focus:ring-2 focus:ring-brand-orange focus:border-transparent transition-colors resize-none"
              placeholder="Proveedor, presentación, etc."></textarea>
          </div>

          <div class="flex gap-3 pt-1">
            <button type="button" (click)="close.emit()"
              class="flex-1 py-3 rounded-xl font-semibold bg-gray-100 hover:bg-gray-200 text-gray-700 press-effect transition-colors">
              Cancelar
            </button>
            <button type="submit" [disabled]="!canSave"
              class="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl font-semibold bg-brand-indigo hover:bg-brand-indigo/90 text-white press-effect transition-colors disabled:opacity-50">
              <lucide-icon [img]="Save" class="h-4 w-4"></lucide-icon>
              {{ saving ? 'Guardando...' : 'Guardar' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  `
})
export class InventoryItemFormComponent implements OnInit {
  @Input() item: InventoryItem | null = null;
  /** Todo el inventario, para elegir los ingredientes de una preparación. */
  @Input() items: InventoryItem[] = [];
  @Output() save = new EventEmitter<Partial<InventoryItem>>();
  /** Producto con varios sabores: se crean todos juntos. */
  @Output() saveFlavors = new EventEmitter<InventoryItem[]>();
  @Output() close = new EventEmitter<void>();

  X = X;
  Save = Save;
  Plus = Plus;
  Trash2 = Trash2;
  ChefHat = ChefHat;
  itemLabel = itemLabel;
  @Input() saving = false;

  hasFlavors = false;
  flavors: FlavorLine[] = [{ name: '', quantity: null }, { name: '', quantity: null }];

  isPrep = false;
  recipe: RecipeIngredient[] = [];
  batchYield = 1;

  model: Omit<InventoryItem, 'id'> = {
    name: '', category: '', subcategory: '', unit: 'unidad',
    quantity: 0, minQuantity: 0, notes: '', cost: 0, yieldFactor: 100
  };

  /** Lo ya usado, para sugerirlo al escribir. */
  categories: string[] = [];
  subcategories: string[] = [];

  get realCost(): number { return realUnitCost(this.model); }

  /** Cualquier insumo menos el propio ítem. */
  ingredientOptions: InventoryItem[] = [];
  private byId = new Map<string, InventoryItem>();

  get canSave(): boolean {
    if (!this.model.name.trim() || this.saving) return false;
    if (this.hasFlavors) return namedLines(this.flavors).length > 0 && !this.flavorsError;
    return !this.nameError && (!this.isPrep || cleanRecipe(this.recipe).length > 0);
  }

  /** Lo que se crea es una preparación. */
  get prep(): boolean { return this.isPrep && !this.hasFlavors; }

  get flavorsError(): string {
    return flavorError(this.flavors, groupMembers(this.items, { category: this.model.category, subcategory: this.model.name }));
  }

  /** Otro del mismo grupo ya se llama así. */
  get nameError(): string {
    return repeatedNameError([this.model.name], groupMembers(this.items, this.model).filter(i => i.id !== this.item?.id));
  }

  get prepCost(): number {
    return prepUnitCost(cleanRecipe(this.recipe), this.batchYield, this.byId);
  }

  onIngredientChange(ing: RecipeIngredient): void {
    const it = this.byId.get(ing.itemId);
    if (it) { ing.itemName = itemLabel(it); ing.unit = it.unit; }
  }

  ngOnInit(): void {
    this.categories = distinct(this.items.map(i => i.category));
    this.subcategories = distinct(this.items.map(i => i.subcategory));
    this.byId = new Map(this.items.map(i => [i.id, i]));
    this.ingredientOptions = this.items.filter(i => i.id !== this.item?.id);
    if (this.item) {
      this.model = {
        name: this.item.name,
        category: this.item.category,
        subcategory: this.item.subcategory,
        unit: this.item.unit,
        quantity: this.item.quantity,
        minQuantity: this.item.minQuantity,
        notes: this.item.notes,
        cost: this.item.cost ?? 0,
        yieldFactor: this.item.yieldFactor ?? 100
      };
      this.recipe = (this.item.recipe ?? []).map(r => ({ ...r }));
      this.isPrep = this.recipe.length > 0;
      this.batchYield = this.item.batchYield || 1;
    }
  }

  submit(): void {
    if (!this.canSave) return;
    const recipe = this.prep ? cleanRecipe(this.recipe) : [];
    const payload: Partial<InventoryItem> = {
      name: this.model.name.trim(),
      category: (this.model.category || '').trim(),
      subcategory: (this.model.subcategory || '').trim(),
      unit: (this.model.unit || 'unidad').trim(),
      minQuantity: Number(this.model.minQuantity) || 0,
      notes: (this.model.notes || '').trim(),
      cost: Number(this.model.cost) || 0,
      yieldFactor: Number(this.model.yieldFactor) || 100,
      recipe,
      batchYield: Number(this.batchYield) || 1
    };
    if (this.hasFlavors) {
      this.saveFlavors.emit(toNewItems(this.flavors, { ...payload as InventoryItem, subcategory: payload.name! }));
      return;
    }
    // El costo de una preparación sale de su receta
    if (recipe.length) payload.cost = Math.round(this.prepCost * 1e4) / 1e4;
    if (!this.item) payload.quantity = Number(this.model.quantity) || 0;
    this.save.emit(payload);
  }
}

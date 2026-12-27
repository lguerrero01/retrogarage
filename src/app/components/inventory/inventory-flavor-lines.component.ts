import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule, Plus, Trash2 } from 'lucide-angular';
import { InventoryItem, repeatedNameError } from '../../models/types';

/** Un sabor (o modelo) que todavía no existe en el inventario. */
export interface FlavorLine { name: string; quantity: number | null; }

/** Los que tienen nombre; los renglones vacíos se ignoran. */
export const namedLines = (lines: FlavorLine[]): FlavorLine[] => lines.filter(l => l.name.trim());

/** Los insumos por crear, con los datos que comparten todos los sabores. */
export function toNewItems(lines: FlavorLine[], shared: Omit<InventoryItem, 'id' | 'name' | 'quantity'>): InventoryItem[] {
  return namedLines(lines).map(l => ({
    ...shared, id: crypto.randomUUID(), name: l.name.trim(), quantity: Number(l.quantity) || 0
  }));
}

/** Qué impide guardar estos sabores; '' = nada. */
export function flavorError(lines: FlavorLine[], existing: InventoryItem[]): string {
  if (lines.some(l => Number(l.quantity) < 0)) return 'Las cantidades no pueden ser negativas';
  if (lines.some(l => l.quantity && !l.name.trim())) return 'Falta el nombre de un sabor';
  return repeatedNameError(namedLines(lines).map(l => l.name), existing);
}

/** Renglones para escribir sabores nuevos y cuánto hay de cada uno. Edita `lines` directamente. */
@Component({
  selector: 'app-inventory-flavor-lines',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  template: `
    <div *ngFor="let line of lines; let i = index" class="flex items-center gap-2 py-2 border-b border-gray-100">
      <input [(ngModel)]="line.name" [ngModelOptions]="{ standalone: true }" placeholder="Sabor, ej. Chinotto"
        [attr.aria-label]="'Nombre del sabor nuevo ' + (i + 1)"
        class="flex-1 min-w-0 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-green-500 focus:border-transparent">
      <button type="button" (click)="lines.splice(i, 1)" [attr.aria-label]="'Quitar sabor nuevo ' + (i + 1)"
        class="p-2 text-red-600 hover:bg-red-50 rounded-lg press-effect">
        <lucide-icon [img]="Trash2" class="h-4 w-4"></lucide-icon>
      </button>
      <input type="number" min="0" step="0.01" inputmode="decimal" placeholder="0"
        [(ngModel)]="line.quantity" [ngModelOptions]="{ standalone: true }" [attr.aria-label]="'Cantidad del sabor nuevo ' + (i + 1)"
        class="w-24 px-2 py-2 border border-gray-300 rounded-lg text-sm text-right focus:ring-2 focus:ring-green-500 focus:border-transparent">
    </div>
    <button type="button" (click)="lines.push({ name: '', quantity: null })"
      class="mt-3 w-full flex items-center justify-center gap-1.5 border border-dashed border-green-600 text-green-700 text-sm font-semibold py-2 rounded-lg press-effect hover:bg-green-50">
      <lucide-icon [img]="Plus" class="h-4 w-4"></lucide-icon> Agregar sabor nuevo
    </button>
  `
})
export class InventoryFlavorLinesComponent {
  @Input({ required: true }) lines!: FlavorLine[];

  Plus = Plus;
  Trash2 = Trash2;
}

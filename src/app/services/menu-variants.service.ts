import { Injectable } from '@angular/core';
import { InventoryItem, MenuItem, ModifierGroup, ModifierOption, itemLabel, nameKey } from '../models/types';
import { ProductSupabaseService } from './product-supabase.service';

/** Un grupo de opciones del menú que ya vende sabores de un grupo del inventario. */
export interface VariantTarget {
  product: MenuItem;
  group: ModifierGroup;
  /** Opción de la que se copian precio y cantidad que descuenta. */
  sibling: ModifierOption;
  /** Sabores que todavía no se venden ahí. */
  missing: InventoryItem[];
}

/** Conecta los sabores del inventario con las opciones del menú que los venden. */
@Injectable({ providedIn: 'root' })
export class MenuVariantsService {
  constructor(private products: ProductSupabaseService) {}

  /** Dónde se venden hoy los sabores de un grupo (p. ej. "Refresco 1lt › Sabor") y cuáles de `candidates` faltan. */
  async findTargets(members: InventoryItem[], candidates = members): Promise<VariantTarget[]> {
    const ids = new Set(members.map(i => i.id));
    return (await this.products.getAll()).flatMap(product =>
      (product.modifierGroups ?? []).flatMap(group => {
        // Con un solo insumo: una opción que descuenta varios es un armado, no un sabor.
        const sibling = group.options.find(o => o.recipe?.length === 1 && ids.has(o.recipe[0].itemId));
        return sibling ? [{ product, group, sibling, missing: notSold(group, candidates) }] : [];
      }));
  }

  /** Agrega los sabores que faltan. Relee los productos: pudieron cambiar mientras se preguntaba. */
  async addMissing(targets: VariantTarget[]): Promise<void> {
    const products = await this.products.getAll();
    await Promise.all(products.map(async product => {
      const own = targets.filter(t => t.product.id === product.id);
      if (!own.length) return;
      const modifierGroups = (product.modifierGroups ?? []).map(group => {
        const target = own.find(t => t.group.id === group.id);
        return target
          ? { ...group, options: [...group.options, ...notSold(group, target.missing).map(i => toOption(i, target.sibling))] }
          : group;
      });
      await this.products.update(product.id, { modifierGroups });
    }));
  }
}

/** Los que ninguna opción descuenta ni nombra. */
function notSold(group: ModifierGroup, items: InventoryItem[]): InventoryItem[] {
  const names = new Set(group.options.map(o => nameKey(o.name)));
  const ids = new Set(group.options.flatMap(o => o.recipe ?? []).map(r => r.itemId));
  return items.filter(i => !ids.has(i.id) && !names.has(nameKey(i.name)));
}

const toOption = (i: InventoryItem, sibling: ModifierOption): ModifierOption => ({
  name: i.name,
  price: sibling.price ?? 0,
  recipe: [{ itemId: i.id, itemName: itemLabel(i), qty: sibling.recipe![0].qty, unit: i.unit }]
});

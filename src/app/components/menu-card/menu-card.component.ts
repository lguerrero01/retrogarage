import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule, Plus, Minus, Settings } from 'lucide-angular';
import { MenuItem, ModifierGroup, ModifierOption, SelectedModifier } from '../../models/types';
import { AppService } from '../../services/app.service';
import { AuthService } from '../../services/auth.service';
import { ToastService } from '../../services/toast.service';

@Component({
  selector: 'app-menu-card',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  templateUrl: './menu-card.component.html',
  styleUrls: ['./menu-card.component.css']
})
export class MenuCardComponent {
  @Input() item!: MenuItem;

  Plus = Plus;
  Minus = Minus;
  Settings = Settings;

  quantity = 1;
  isAdding = false;
  imgFailed = false;
  showCustomization = false;
  selectedIngredients: string[] = [];
  removedIngredients: string[] = [];
  /** Opciones elegidas por grupo: { [groupId]: optionName[] } */
  modSelections: { [groupId: string]: string[] } = {};

  constructor(
    private appService: AppService,
    private authService: AuthService,
    private toast: ToastService
  ) {}

  ngOnInit() {
    if (this.item.ingredients) {
      this.selectedIngredients = [...this.item.ingredients];
    }
    this.initModifierDefaults();
  }

  get modifierGroups(): ModifierGroup[] {
    return this.item.modifierGroups ?? [];
  }

  private initModifierDefaults() {
    this.modSelections = {};
    for (const g of this.modifierGroups) {
      // Grupo obligatorio de selección única: preseleccionar la primera opción
      if (g.required && g.max === 1 && g.options.length) {
        this.modSelections[g.id] = [g.options[0].name];
      } else {
        this.modSelections[g.id] = [];
      }
    }
  }

  increaseQuantity() { this.quantity++; }
  decreaseQuantity() { if (this.quantity > 1) this.quantity--; }
  toggleCustomization() { this.showCustomization = !this.showCustomization; }

  isIngredientSelected(ingredient: string): boolean {
    return this.selectedIngredients.includes(ingredient);
  }

  toggleIngredient(ingredient: string, event: any) {
    if (event.target.checked) {
      if (!this.selectedIngredients.includes(ingredient)) this.selectedIngredients.push(ingredient);
      this.removedIngredients = this.removedIngredients.filter(ing => ing !== ingredient);
    } else {
      this.selectedIngredients = this.selectedIngredients.filter(ing => ing !== ingredient);
      if (!this.removedIngredients.includes(ingredient)) this.removedIngredients.push(ingredient);
    }
  }

  // ── Modificadores ──────────────────────────────────────────

  isOptionSelected(group: ModifierGroup, option: ModifierOption): boolean {
    return (this.modSelections[group.id] ?? []).includes(option.name);
  }

  toggleOption(group: ModifierGroup, option: ModifierOption) {
    const current = this.modSelections[group.id] ?? [];
    const already = current.includes(option.name);

    if (group.max === 1) {
      // Selección única: obligatorio no permite deseleccionar (siempre una)
      if (already && group.required) return;
      this.modSelections[group.id] = already ? [] : [option.name];
      return;
    }

    if (already) {
      this.modSelections[group.id] = current.filter(o => o !== option.name);
    } else {
      if (current.length >= group.max) {
        this.toast.warning(`Máximo ${group.max} en "${group.name}"`);
        return;
      }
      this.modSelections[group.id] = [...current, option.name];
    }
  }

  /** Grupos obligatorios que aún no cumplen el mínimo. */
  private unmetRequired(): ModifierGroup[] {
    return this.modifierGroups.filter(g => {
      const count = (this.modSelections[g.id] ?? []).length;
      const min = g.required ? Math.max(1, g.min) : g.min;
      return count < min;
    });
  }

  get canAdd(): boolean {
    return this.unmetRequired().length === 0;
  }

  private collectModifiers(): SelectedModifier[] {
    const out: SelectedModifier[] = [];
    for (const g of this.modifierGroups) {
      for (const name of this.modSelections[g.id] ?? []) {
        const opt = g.options.find(o => o.name === name);
        out.push({ group: g.name, option: name, price: opt?.price ?? 0 });
      }
    }
    return out;
  }

  modifiersPrice(): number {
    return this.collectModifiers().reduce((sum, m) => sum + (m.price || 0), 0);
  }

  get effectivePrice(): number {
    return this.item.price + this.modifiersPrice();
  }

  get isAuthenticated(): boolean {
    return this.authService.isAuthenticated();
  }

  addToCart() {
    if (!this.authService.isAuthenticated()) {
      this.authService.requestLogin();
      return;
    }

    const missing = this.unmetRequired();
    if (missing.length) {
      this.showCustomization = true;
      this.toast.warning(`Elige una opción en "${missing[0].name}"`);
      return;
    }

    this.isAdding = true;

    const modifiers = this.collectModifiers();
    const cartItem = {
      ...this.item,
      price: this.effectivePrice,
      quantity: this.quantity,
      selectedIngredients: this.item.customizable ? [...this.selectedIngredients] : undefined,
      removedIngredients: this.item.customizable && this.removedIngredients.length > 0 ? [...this.removedIngredients] : undefined,
      selectedModifiers: modifiers.length ? modifiers : undefined
    };

    this.appService.addToCart(cartItem);

    setTimeout(() => {
      this.quantity = 1;
      this.isAdding = false;
      this.showCustomization = false;
      if (this.item.ingredients) {
        this.selectedIngredients = [...this.item.ingredients];
        this.removedIngredients = [];
      }
      this.initModifierDefaults();
    }, 500);
  }
}

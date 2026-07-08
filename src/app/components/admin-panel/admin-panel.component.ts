import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { LucideAngularModule, Plus, Edit, Trash2, Save, X, Eye, EyeOff, Upload, Tag, ChevronDown, Check, Globe, Users, ShieldAlert, Boxes } from 'lucide-angular';
import { AppService } from '../../services/app.service';
import { ProductSupabaseService } from '../../services/product-supabase.service';
import { CategoryService } from '../../services/category.service';
import { CurrencyService } from '../../services/currency.service';
import { RestaurantConfigService } from '../../services/restaurant-config.service';
import { InventoryService } from '../../services/inventory.service';
import { ToastService } from '../../services/toast.service';
import { ConfirmDialogService } from '../../services/confirm-dialog.service';
import { SkeletonCardComponent } from '../skeleton/skeleton-card.component';
import { PullToRefreshDirective } from '../../directives/pull-to-refresh.directive';
import { LandingConfigComponent } from '../landing-config/landing-config.component';
import { supabase } from '../../config/supabase.client';
import { MenuItem, ModifierGroup, ModifierOption, RecipeIngredient, InventoryItem } from '../../models/types';
import { Subscription } from 'rxjs';

@Component({
  selector: 'app-admin-panel',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule, SkeletonCardComponent, PullToRefreshDirective, LandingConfigComponent],
  templateUrl: './admin-panel.component.html',
  styleUrls: ['./admin-panel.component.css']
})
export class AdminPanelComponent implements OnInit, OnDestroy {
  Plus = Plus;
  Edit = Edit;
  Trash2 = Trash2;
  Save = Save;
  X = X;
  Eye = Eye;
  EyeOff = EyeOff;
  Upload = Upload;
  Tag = Tag;
  ChevronDown = ChevronDown;
  Check = Check;
  Globe = Globe;
  Users = Users;
  ShieldAlert = ShieldAlert;
  Boxes = Boxes;

  customerCount: number | null = null;
  isLoadingCustomers = true;

  // Modal de clientes
  showCustomersModal = false;
  customers: { id: string; name: string; email: string; phone: string; created_at: string }[] = [];
  isLoadingCustomersList = false;
  customersError = '';
  isDeletingCustomer: string | null = null;

  showCategoryDropdown = false;
  showLandingConfig = false;
  private categoryManagerReturnToForm = false;

  menuItems: MenuItem[] = [];
  allCategories: string[] = [];
  showForm = false;
  showCategoryManager = false;
  editingItem: MenuItem | null = null;
  ingredientsText = '';
  newCategoryName = '';
  isSaving = false;
  isSavingCategory = false;
  isDeletingCategory: string | null = null;
  isDeleting: string | null = null;
  isUploadingImage = false;
  failedImages: Record<string, boolean> = {};
  imageUploadError = '';
  saveError = '';
  isLoading = true;
  skeletons = Array(4);

  formData: Partial<MenuItem> = this.emptyForm();

  private subs: Subscription[] = [];

  constructor(
    private appService: AppService,
    private productService: ProductSupabaseService,
    private categoryService: CategoryService,
    private toast: ToastService,
    private confirmDialog: ConfirmDialogService,
    private router: Router,
    public currency: CurrencyService,
    private configService: RestaurantConfigService,
    private inventory: InventoryService
  ) {}

  inventoryItems: InventoryItem[] = [];

  // Editor de empaque (delivery)
  showPackaging = false;
  packagingDraft: { itemId: string; itemName: string; qty: number }[] = [];
  isSavingPackaging = false;

  openPackaging() {
    this.packagingDraft = (this.configService.snapshot.packaging ?? []).map(p => ({ ...p }));
    this.showPackaging = true;
  }

  addPackagingItem() {
    this.packagingDraft.push({ itemId: '', itemName: '', qty: 1 });
  }

  removePackagingItem(i: number) {
    this.packagingDraft.splice(i, 1);
  }

  onPackagingItemChange(row: { itemId: string; itemName: string }) {
    const it = this.inventoryItems.find(x => x.id === row.itemId);
    if (it) row.itemName = it.name;
  }

  async savePackaging() {
    this.isSavingPackaging = true;
    try {
      const packaging = this.packagingDraft
        .filter(p => p.itemId && (Number(p.qty) || 0) > 0)
        .map(p => ({ itemId: p.itemId, itemName: p.itemName, qty: Number(p.qty) }));
      await this.configService.save({ packaging });
      this.showPackaging = false;
      this.toast.success('Empaque guardado');
    } catch {
      this.toast.error('No se pudo guardar el empaque');
    } finally {
      this.isSavingPackaging = false;
    }
  }

  rateInput: number | null = null;
  isSavingRate = false;

  async saveRate() {
    const val = Number(this.rateInput);
    if (!val || val <= 0) { this.toast.error('Ingresa una tasa válida'); return; }
    this.isSavingRate = true;
    try {
      await this.currency.setRate(val);
      this.rateInput = null;
      this.toast.success('Tasa actualizada');
    } catch {
      this.toast.error('No se pudo guardar la tasa');
    } finally {
      this.isSavingRate = false;
    }
  }

  goAudit() {
    this.router.navigate(['/auditoria']);
  }

  ngOnInit() {
    this.configService.load().catch(() => {});
    this.inventory.start();
    this.subs.push(this.inventory.items$.subscribe(i => (this.inventoryItems = i)));
    this.subs.push(this.appService.loadingMenu$.subscribe(l => this.isLoading = l));

    this.subs.push(this.appService.menuItems$.subscribe(items => {
      this.menuItems = items;
      this.failedImages = {};
      if (items.length) this.isLoading = false;

      // Siembra categorías desde productos si el servicio aún está vacío
      const productCats = [...new Set(items.map(i => i.category).filter(Boolean))];
      this.categoryService.seedFromProducts(productCats);
    }));

    this.subs.push(this.categoryService.categories$.subscribe(cats => {
      // Merge: categorías del servicio + las derivadas de productos (por si hay alguna huérfana)
      const productCats = [...new Set(this.menuItems.map(i => i.category).filter(Boolean))];
      this.allCategories = [...new Set([...cats, ...productCats])].sort();
    }));

    this.loadCustomerCount();
  }

  private async loadCustomerCount() {
    this.isLoadingCustomers = true;
    const { count, error } = await supabase
      .from('profiles')
      .select('*', { count: 'exact', head: true })
      .eq('role', 'customer');
    if (error) {
      console.error('Error fetching customer count:', error);
      this.customerCount = null;
    } else {
      this.customerCount = count ?? 0;
    }
    this.isLoadingCustomers = false;
  }

  async openCustomersModal() {
    this.showCustomersModal = true;
    await this.loadCustomersList();
  }

  closeCustomersModal() {
    this.showCustomersModal = false;
    this.customersError = '';
  }

  private async loadCustomersList() {
    this.isLoadingCustomersList = true;
    this.customersError = '';
    const { data, error } = await supabase.rpc('admin_list_customers');
    if (error) {
      this.customersError = error.message ?? 'Error al cargar clientes';
      this.customers = [];
    } else {
      this.customers = data ?? [];
    }
    this.isLoadingCustomersList = false;
  }

  async deleteCustomer(c: { id: string; name: string; email: string }) {
    const ok = await this.confirmDialog.confirm({
      title: 'Eliminar cliente',
      message: `¿Eliminar a ${c.name || c.email}? Esta acción borra la cuenta y todos sus datos. No se puede deshacer.`,
      confirmText: 'Sí, eliminar',
      cancelText: 'Cancelar',
      danger: true
    });
    if (!ok) return;

    this.isDeletingCustomer = c.id;
    const { error } = await supabase.rpc('admin_delete_customer', { p_user_id: c.id });
    this.isDeletingCustomer = null;

    if (error) {
      this.toast.error(error.message ?? 'Error al eliminar el cliente');
      return;
    }

    this.customers = this.customers.filter(x => x.id !== c.id);
    if (this.customerCount !== null) this.customerCount = Math.max(0, this.customerCount - 1);
    this.toast.success(`${c.name || c.email} eliminado`);
  }

  onPullRefresh(done: () => void) { setTimeout(done, 1200); }

  staggerClass(i: number): string {
    const d = ['stagger-1','stagger-2','stagger-3','stagger-4','stagger-5','stagger-6'];
    return `animate-fadeInUp ${d[i % d.length]}`;
  }

  ngOnDestroy() {
    this.subs.forEach(s => s.unsubscribe());
  }

  // --- Gestión de categorías ---

  openCategoryManager() {
    this.newCategoryName = '';
    this.showCategoryManager = true;
  }

  openCategoryManagerFromForm() {
    this.showCategoryDropdown = false;
    this.showForm = false;
    this.categoryManagerReturnToForm = true;
    this.newCategoryName = '';
    this.showCategoryManager = true;
  }

  closeCategoryManager() {
    this.showCategoryManager = false;
    this.newCategoryName = '';
    if (this.categoryManagerReturnToForm) {
      this.categoryManagerReturnToForm = false;
      this.showForm = true;
    }
  }

  async addCategory() {
    const name = this.newCategoryName.trim();
    if (!name) return;
    this.isSavingCategory = true;
    try {
      await this.categoryService.add(name);
      this.newCategoryName = '';
      this.toast.success(`Categoría "${name}" creada`);
    } catch (err) {
      this.toast.error('Error al crear la categoría');
    } finally {
      this.isSavingCategory = false;
    }
  }

  countByCategory(name: string): number {
    return this.menuItems.filter(i => i.category === name).length;
  }

  async deleteCategory(name: string) {
    const affected = this.menuItems.filter(i => i.category === name);
    if (affected.length > 0) {
      const ok = await this.confirmDialog.confirm({
        title: 'Eliminar categoría',
        message: `La categoría "${name}" está en uso por ${affected.length} producto(s). Se eliminará la categoría y los productos quedarán sin categoría.`,
        confirmText: 'Sí, eliminar',
        cancelText: 'Cancelar',
        danger: true
      });
      if (!ok) return;
    }
    this.isDeletingCategory = name;
    try {
      // Limpia la categoría de todos los productos que la usan
      await Promise.all(
        affected.map(item => this.productService.update(item.id, { category: '' }))
      );
      await this.categoryService.remove(name);
      this.toast.success(`Categoría "${name}" eliminada`);
    } catch (err) {
      this.toast.error('Error al eliminar la categoría');
    } finally {
      this.isDeletingCategory = null;
    }
  }

  selectCategory(cat: string) {
    this.formData.category = cat;
    this.showCategoryDropdown = false;
  }

  openAddForm() {
    this.editingItem = null;
    this.formData = this.emptyForm();
    this.ingredientsText = '';
    this.saveError = '';
    this.showForm = true;
  }

  editItem(item: MenuItem) {
    this.editingItem = item;
    // Copia profunda de los grupos y receta para no mutar el item en la lista
    this.formData = {
      ...item,
      modifierGroups: this.cloneGroups(item.modifierGroups),
      recipe: (item.recipe ?? []).map(r => ({ ...r }))
    };
    this.ingredientsText = item.ingredients?.join('\n') ?? '';
    this.saveError = '';
    this.showForm = true;
  }

  private cloneGroups(groups?: ModifierGroup[]): ModifierGroup[] {
    return (groups ?? []).map(g => ({ ...g, options: g.options.map(o => ({ ...o })) }));
  }

  // --- Editor de modificadores ---

  private newGroupId(): string {
    return 'g' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36);
  }

  get modGroups(): ModifierGroup[] {
    if (!this.formData.modifierGroups) this.formData.modifierGroups = [];
    return this.formData.modifierGroups;
  }

  addModGroup() {
    this.modGroups.push({
      id: this.newGroupId(),
      name: '',
      required: false,
      min: 0,
      max: 1,
      options: [{ name: '', price: 0 }]
    });
  }

  removeModGroup(i: number) {
    this.modGroups.splice(i, 1);
  }

  addModOption(group: ModifierGroup) {
    group.options.push({ name: '', price: 0 });
  }

  removeModOption(group: ModifierGroup, j: number) {
    group.options.splice(j, 1);
  }

  onRequiredChange(group: ModifierGroup) {
    // Un grupo obligatorio implica al menos 1 selección
    if (group.required && group.min < 1) group.min = 1;
  }

  // --- Editor de receta (consumo de inventario) ---

  get recipe(): RecipeIngredient[] {
    if (!this.formData.recipe) this.formData.recipe = [];
    return this.formData.recipe;
  }

  addRecipeItem() {
    this.recipe.push({ itemId: '', itemName: '', qty: 0, unit: '' });
  }

  removeRecipeItem(i: number) {
    this.recipe.splice(i, 1);
  }

  onRecipeItemChange(ing: RecipeIngredient) {
    const it = this.inventoryItems.find(x => x.id === ing.itemId);
    if (it) { ing.itemName = it.name; ing.unit = it.unit; }
  }

  /** Costo real por unidad de un insumo (ajustado por rendimiento). */
  private realCostOf(itemId: string): number {
    const it = this.inventoryItems.find(x => x.id === itemId);
    if (!it) return 0;
    const y = Number(it.yieldFactor) || 100;
    return y > 0 ? (Number(it.cost) || 0) / (y / 100) : 0;
  }

  /** Costo estimado del producto según su receta. */
  get productCost(): number {
    return (this.formData.recipe ?? []).reduce((sum, r) =>
      sum + (Number(r.qty) || 0) * this.realCostOf(r.itemId), 0);
  }

  get productMargin(): number {
    return (Number(this.formData.price) || 0) - this.productCost;
  }

  async toggleAvailability(item: MenuItem) {
    try {
      await this.productService.update(item.id, { available: !item.available });
      this.toast.success(item.available ? `"${item.name}" desactivado` : `"${item.name}" activado`);
    } catch (err) {
      this.toast.error('Error al cambiar disponibilidad');
      console.error('Error toggling availability:', err);
    }
  }

  async deleteItem(itemId: string) {
    const ok = await this.confirmDialog.confirm({
      title: 'Eliminar producto',
      message: '¿Estás seguro de que quieres eliminar este producto? Esta acción no se puede deshacer.',
      confirmText: 'Sí, eliminar',
      cancelText: 'Cancelar',
      danger: true
    });
    if (!ok) return;
    this.isDeleting = itemId;
    try {
      await this.productService.delete(itemId);
      this.toast.success('Producto eliminado');
    } catch (err) {
      this.toast.error('Error al eliminar el producto');
      console.error(err);
    } finally {
      this.isDeleting = null;
    }
  }

  async saveItem() {
    if (!this.formData.name?.trim()) { this.saveError = 'El nombre es obligatorio'; return; }
    if (!this.formData.description?.trim()) { this.saveError = 'La descripción es obligatoria'; return; }
    if (!this.formData.category?.trim()) { this.saveError = 'La categoría es obligatoria'; return; }
    if (!this.formData.price || this.formData.price <= 0) { this.saveError = 'El precio debe ser mayor a 0'; return; }

    const ingredients = this.ingredientsText
      ? this.ingredientsText.split('\n').map(s => s.trim()).filter(Boolean)
      : [];

    // Limpia grupos vacíos y opciones sin nombre
    const modifierGroups = this.cloneGroups(this.formData.modifierGroups)
      .map(g => ({ ...g, name: g.name.trim(), options: g.options.filter(o => o.name.trim()).map(o => ({ name: o.name.trim(), price: Number(o.price) || 0 })) }))
      .filter(g => g.name && g.options.length);

    // Limpia la receta (ingredientes sin ítem o cantidad)
    const recipe = (this.formData.recipe ?? [])
      .filter(r => r.itemId && (Number(r.qty) || 0) > 0)
      .map(r => ({ itemId: r.itemId, itemName: r.itemName, qty: Number(r.qty), unit: r.unit ?? '' }));

    const payload: Partial<MenuItem> = {
      ...this.formData,
      name: this.formData.name!.trim(),
      description: this.formData.description!.trim(),
      category: this.formData.category!.trim(),
      image: this.formData.image?.trim() || '',
      ingredients,
      modifierGroups,
      recipe,
      customizable: ingredients.length > 0 || modifierGroups.length > 0
    };

    this.isSaving = true;
    this.saveError = '';

    try {
      if (this.editingItem) {
        const updated = await this.productService.update(this.editingItem.id, payload);
        this.menuItems = this.menuItems.map(i => i.id === updated.id ? updated : i);
        this.toast.success(`"${updated.name}" actualizado`);
      } else {
        const created = await this.productService.create(payload as Omit<MenuItem, 'id'>);
        this.menuItems = [...this.menuItems, created];
        this.toast.success(`"${created.name}" creado`);
      }
      this.closeForm();
    } catch (err: any) {
      this.saveError = err?.message ?? 'Error al guardar el producto';
      this.toast.error(this.saveError);
      console.error(err);
    } finally {
      this.isSaving = false;
    }
  }

  async uploadImage(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    this.isUploadingImage = true;
    this.imageUploadError = '';

    try {
      const ext = file.name.split('.').pop() ?? 'jpg';
      const path = `${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from('product-images')
        .upload(path, file, { upsert: false });

      if (uploadError) throw uploadError;

      const { data } = supabase.storage
        .from('product-images')
        .getPublicUrl(path);

      this.formData.image = data.publicUrl;
    } catch (err: any) {
      this.imageUploadError = err?.message ?? 'Error al subir la imagen';
    } finally {
      this.isUploadingImage = false;
      input.value = '';
    }
  }

  closeForm() {
    this.showForm = false;
    this.showCategoryDropdown = false;
    this.editingItem = null;
    this.formData = this.emptyForm();
    this.ingredientsText = '';
    this.saveError = '';
    this.imageUploadError = '';
  }

  private emptyForm(): Partial<MenuItem> {
    return {
      name: '',
      description: '',
      price: 0,
      category: '',
      image: '',
      available: true,
      customizable: false,
      ingredients: [],
      modifierGroups: [],
      recipe: []
    };
  }
}

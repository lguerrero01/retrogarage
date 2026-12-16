import {
  UtensilsCrossed, ShoppingCart, ChefHat, Settings, ClipboardList, Boxes, User,
  LayoutGrid, Wallet, Bike, Receipt, CreditCard, Landmark, ScrollText, BarChart3, Users, LifeBuoy
} from 'lucide-angular';
import { IsActiveMatchOptions } from '@angular/router';
import { AuthService } from '../services/auth.service';

export type NavGroupId = 'sala' | 'cocina' | 'caja' | 'admin' | 'cliente' | 'ayuda';

export interface NavItem {
  id: string;
  label: string;
  icon: any;
  color: string;          // color de acento cuando está activa (bottom-nav)
  route?: string;
  isCart?: boolean;
  group?: NavGroupId;     // sección en la barra lateral de escritorio
}

export interface NavGroup { id: NavGroupId; label: string; items: NavItem[]; }

const GROUP_LABELS: Record<NavGroupId, string> = {
  sala: 'Salón', cocina: 'Cocina', caja: 'Caja', admin: 'Administración', cliente: 'Mi cuenta', ayuda: 'Ayuda'
};

/** Agrupa los items por sección, en el orden en que aparece cada sección. */
export function groupNavItems(items: NavItem[]): NavGroup[] {
  const map = new Map<NavGroupId, NavGroup>();
  for (const it of items) {
    if (!it.group) continue;
    if (!map.has(it.group)) map.set(it.group, { id: it.group, label: GROUP_LABELS[it.group], items: [] });
    map.get(it.group)!.items.push(it);
  }
  return [...map.values()];
}

/**
 * Módulos a los que puede ir el usuario actual, en orden de prioridad.
 * Fuente única para la barra lateral (escritorio) y el bottom-nav (móvil).
 */
export function navItemsFor(auth: AuthService): NavItem[] {
  const staff = auth.isStaff();
  const kitchen = auth.canAccessKitchen();
  const admin = auth.canAccessAdmin();
  const caja = auth.canAccessCaja();
  const customer = auth.isCustomer();

  const c: NavItem[] = [
    { id: 'menu', label: 'Menú', icon: UtensilsCrossed, color: 'var(--brand-indigo)', route: '/menu', group: customer ? 'cliente' : 'sala' },
    { id: 'cart', label: 'Carrito', icon: ShoppingCart, color: 'var(--brand-orange)', isCart: true }
  ];
  if (staff) c.push({ id: 'mesas', label: 'Mesas', icon: LayoutGrid, color: 'var(--brand-indigo)', route: '/mesas', group: 'sala' });
  if (staff && !kitchen) c.push({ id: 'orders', label: 'Comandas', icon: ClipboardList, color: 'var(--brand-orange)', route: '/orders', group: 'sala' });
  if (kitchen) c.push({ id: 'kitchen', label: 'Cocina', icon: ChefHat, color: 'var(--brand-purple)', route: '/kitchen', group: 'cocina' });
  if (kitchen) c.push({ id: 'inventario', label: 'Inventario', icon: Boxes, color: 'var(--brand-indigo)', route: '/inventario', group: 'cocina' });
  if (caja) c.push({ id: 'caja', label: 'Caja', icon: Wallet, color: 'var(--brand-indigo)', route: '/caja', group: 'caja' });
  if (caja) c.push({ id: 'despacho', label: 'Despacho', icon: Bike, color: 'var(--brand-orange)', route: '/despacho', group: 'caja' });
  if (admin) c.push({ id: 'reportes', label: 'Reportes', icon: BarChart3, color: 'var(--brand-orange)', route: '/reportes', group: 'admin' });
  if (admin) c.push({ id: 'pagos', label: 'Pagos', icon: Receipt, color: 'var(--brand-indigo)', route: '/pagos', group: 'admin' });
  if (caja) c.push({ id: 'fiado', label: 'Fiado', icon: CreditCard, color: 'var(--brand-purple)', route: '/fiado', group: 'caja' });
  if (admin) c.push({ id: 'cuentas', label: 'Cuentas', icon: Landmark, color: 'var(--brand-indigo)', route: '/cuentas', group: 'admin' });
  if (admin) c.push({ id: 'equipo', label: 'Equipo', icon: Users, color: 'var(--brand-indigo)', route: '/equipo', group: 'admin' });
  if (admin) c.push({ id: 'auditoria', label: 'Auditoría', icon: ScrollText, color: 'var(--brand-purple)', route: '/auditoria', group: 'admin' });
  if (admin) c.push({ id: 'admin', label: 'Admin', icon: Settings, color: 'var(--brand-gold)', route: '/admin', group: 'admin' });
  if (staff) c.push({ id: 'ayuda', label: 'Ayuda', icon: LifeBuoy, color: 'var(--brand-indigo)', route: '/ayuda', group: 'ayuda' });
  if (customer) c.push({ id: 'misped', label: 'Pedidos', icon: ClipboardList, color: 'var(--brand-orange)', route: '/mis-pedidos', group: 'cliente' });
  if (customer) c.push({ id: 'cuenta', label: 'Cuenta', icon: User, color: 'var(--brand-indigo)', route: '/cuenta', group: 'cliente' });
  return c;
}

/** Mismo criterio que routerLinkActive por defecto: la ruta o una hija, sin mirar query ni fragment. */
export const SUBSET_MATCH: IsActiveMatchOptions = {
  paths: 'subset', queryParams: 'ignored', fragment: 'ignored', matrixParams: 'ignored'
};

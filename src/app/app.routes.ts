import { Routes } from '@angular/router';
import { MenuViewComponent } from './components/menu-view/menu-view.component';
import { KitchenViewComponent } from './components/kitchen-view/kitchen-view.component';
import { AdminPanelComponent } from './components/admin-panel/admin-panel.component';
import { WaiterOrdersViewComponent } from './components/waiter-orders-view/waiter-orders-view.component';
import { InventoryViewComponent } from './components/inventory/inventory-view.component';
import { AccountViewComponent } from './components/account/account-view.component';
import { MyOrdersViewComponent } from './components/my-orders/my-orders-view.component';
import { PaymentApprovalViewComponent } from './components/payment-approval/payment-approval-view.component';
import { TablesMapComponent } from './components/tables/tables-map.component';
import { SessionDetailComponent } from './components/tables/session-detail.component';
import { AuditViewComponent } from './components/audit/audit-view.component';
import { CajaViewComponent } from './components/caja/caja-view.component';
import { FiadoViewComponent } from './components/fiado/fiado-view.component';
import { CuentasViewComponent } from './components/cuentas/cuentas-view.component';
import { DespachoViewComponent } from './components/despacho/despacho-view.component';
import { authGuard } from './guards/auth.guard';

export const routes: Routes = [
  {
    path: '',
    redirectTo: '/menu',
    pathMatch: 'full'
  },
  {
    path: 'menu',
    component: MenuViewComponent
  },
  {
    path: 'orders',
    component: WaiterOrdersViewComponent,
    canActivate: [authGuard],
    data: { requiredRole: 'staff' }
  },
  {
    path: 'mesas',
    component: TablesMapComponent,
    canActivate: [authGuard],
    data: { requiredRole: 'staff' }
  },
  {
    path: 'mesas/cuenta/:id',
    component: SessionDetailComponent,
    canActivate: [authGuard],
    data: { requiredRole: 'staff' }
  },
  {
    path: 'cuenta',
    component: AccountViewComponent,
    canActivate: [authGuard],
    data: { requiredRole: 'customer' }
  },
  {
    path: 'mis-pedidos',
    component: MyOrdersViewComponent,
    canActivate: [authGuard],
    data: { requiredRole: 'customer' }
  },
  {
    path: 'pagos',
    component: PaymentApprovalViewComponent,
    canActivate: [authGuard],
    data: { requiredRole: 'admin' }
  },
  {
    path: 'kitchen',
    component: KitchenViewComponent,
    canActivate: [authGuard],
    data: { requiredRole: 'chef' }
  },
  {
    path: 'inventario',
    component: InventoryViewComponent,
    canActivate: [authGuard],
    data: { requiredRole: 'chef' }
  },
  {
    path: 'admin',
    component: AdminPanelComponent,
    canActivate: [authGuard],
    data: { requiredRole: 'admin' }
  },
  {
    path: 'auditoria',
    component: AuditViewComponent,
    canActivate: [authGuard],
    data: { requiredRole: 'admin' }
  },
  {
    path: 'caja',
    component: CajaViewComponent,
    canActivate: [authGuard],
    data: { requiredRole: 'cashier' }
  },
  {
    path: 'despacho',
    component: DespachoViewComponent,
    canActivate: [authGuard],
    data: { requiredRole: 'cashier' }
  },
  {
    path: 'fiado',
    component: FiadoViewComponent,
    canActivate: [authGuard],
    data: { requiredRole: 'staff' }
  },
  {
    path: 'reportes',
    loadComponent: () => import('./components/reportes/reportes-view.component').then(m => m.ReportesViewComponent),
    canActivate: [authGuard],
    data: { requiredRole: 'admin' }
  },
  {
    path: 'ayuda',
    loadComponent: () => import('./components/ayuda/ayuda-view.component').then(m => m.AyudaViewComponent),
    canActivate: [authGuard],
    data: { requiredRole: 'staff' }
  },
  {
    path: 'equipo',
    loadComponent: () => import('./components/equipo/equipo-view.component').then(m => m.EquipoViewComponent),
    canActivate: [authGuard],
    data: { requiredRole: 'admin' }
  },
  {
    path: 'cuentas',
    component: CuentasViewComponent,
    canActivate: [authGuard],
    data: { requiredRole: 'admin' }
  },
  {
    path: '**',
    redirectTo: '/menu'
  }
];

import { Injectable, inject } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { Order, DailySummary, Invoice } from '../models/types';
import { ReceiptService } from './receipt.service';
import { ReceiptTemplatesService } from './receipt-templates.service';

@Injectable({
  providedIn: 'root'
})
export class BillingService {
  private readonly receipts = inject(ReceiptService);
  private readonly templates = inject(ReceiptTemplatesService);

  private invoicesSubject = new BehaviorSubject<Invoice[]>(this.getStoredInvoices());
  invoices$ = this.invoicesSubject.asObservable();

  private getStoredInvoices(): Invoice[] {
    try {
      const stored = localStorage.getItem('restaurant-invoices');
      const invoices = stored ? JSON.parse(stored) : [];
      return invoices.map((invoice: any) => ({
        ...invoice,
        timestamp: new Date(invoice.timestamp)
      }));
    } catch {
      return [];
    }
  }

  private updateInvoicesStorage(invoices: Invoice[]) {
    localStorage.setItem('restaurant-invoices', JSON.stringify(invoices));
    this.invoicesSubject.next(invoices);
  }

  generateInvoice(order: Order): Invoice {
    const invoice: Invoice = {
      id: `INV-${Date.now()}`,
      orderId: order.id,
      customer: order.customer,
      items: order.items,
      total: order.total,
      timestamp: new Date(),
      restaurantInfo: this.templates.businessInfo
    };

    const currentInvoices = this.invoicesSubject.value;
    this.updateInvoicesStorage([invoice, ...currentInvoices]);

    return invoice;
  }

  generateDailySummary(orders: Order[], date: Date = new Date()): DailySummary {
    const dateStr = date.toISOString().split('T')[0];
    const dayOrders = orders.filter(order => 
      order.timestamp.toISOString().split('T')[0] === dateStr
    );

    const ordersByStatus = {
      'awaiting-payment': dayOrders.filter(o => o.status === 'awaiting-payment').length,
      pending: dayOrders.filter(o => o.status === 'pending').length,
      preparing: dayOrders.filter(o => o.status === 'preparing').length,
      ready: dayOrders.filter(o => o.status === 'ready').length,
      completed: dayOrders.filter(o => o.status === 'completed').length,
      cancelled: dayOrders.filter(o => o.status === 'cancelled').length
    };

    const completedOrders = dayOrders.filter(o => o.status === 'completed');

    const ordersByCategory: { [category: string]: number } = {};
    const itemStats: { [itemName: string]: { quantity: number; revenue: number } } = {};

    completedOrders.forEach(order => {
      order.items.forEach(item => {
        ordersByCategory[item.category] = (ordersByCategory[item.category] || 0) + item.quantity;
        if (!itemStats[item.name]) {
          itemStats[item.name] = { quantity: 0, revenue: 0 };
        }
        itemStats[item.name].quantity += item.quantity;
        itemStats[item.name].revenue += item.price * item.quantity;
      });
    });

    const topItems = Object.entries(itemStats)
      .map(([name, stats]) => ({ name, ...stats }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);

    return {
      date: dateStr,
      totalOrders: completedOrders.length,
      totalRevenue: completedOrders.reduce((sum, order) => sum + order.total, 0),
      ordersByStatus,
      ordersByCategory,
      topItems
    };
  }

  /** Imprime la factura de un pedido por la salida activa (HTML hoy, ESC/POS mañana). */
  printInvoice(invoice: Invoice) {
    this.receipts.print(this.templates.orderInvoice(invoice));
  }

  /** Imprime el cierre de venta del día como ticket de arqueo. */
  printDailySummary(summary: DailySummary, orders: Order[]) {
    this.receipts.print(this.templates.dailySummary(summary, orders));
  }
}

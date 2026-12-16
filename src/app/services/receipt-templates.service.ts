import { Injectable, inject } from '@angular/core';
import { Receipt, ReceiptBuilder } from '../models/receipt';
import { RestaurantConfigService } from './restaurant-config.service';
import { CurrencyService } from './currency.service';
import { DailySummary, Invoice, Order } from '../models/types';

/** Línea de producto ya agrupada, tal como sale impresa. */
export interface ReceiptLineItem {
  name: string;
  qty: number;
  total: number;
}

export interface TableInvoiceInput {
  tableLabel: string;
  customerName?: string;
  items: ReceiptLineItem[];
  subtotal: number;
  discount?: number;
  tip?: number;
  total: number;
  /** Desglosar base imponible + IVA con la tasa de `restaurant_config`. */
  withIva: boolean;
}

export interface SplitAccountsInput {
  tableLabel: string;
  accounts: { items: ReceiptLineItem[]; total: number }[];
}

/**
 * Fábrica única de tickets del negocio.
 *
 * Todo lo que se imprime (factura de mesa, factura de pedido, cuentas
 * divididas, cierre diario) se construye AQUÍ y sale por `ReceiptService`.
 * Los componentes aportan los datos; no arman HTML ni conocen el medio de
 * salida. Cambiar el encabezado, la moneda o el pie se hace en un solo sitio
 * y aplica a todos los tickets.
 *
 * Los datos del negocio salen de `restaurant_config` (no hardcodeados), así
 * que renombrar el local o cambiar el teléfono se refleja al instante.
 */
@Injectable({ providedIn: 'root' })
export class ReceiptTemplatesService {
  private readonly config = inject(RestaurantConfigService);
  private readonly currency = inject(CurrencyService);

  constructor() {
    // La config trae el encabezado (nombre/dirección/teléfono), el IVA y la tasa.
    // Se carga aquí y no en cada vista: si no, un ticket impreso desde una vista
    // que no la cargó sale con los valores por defecto y sin el total en Bs.
    this.currency.ensureLoaded();
  }

  /** Nombre del local para los tickets que no llevan el encabezado completo. */
  get businessName(): string {
    return this.config.snapshot.name || 'Retro Garage';
  }

  /** Datos del negocio para guardar en una factura persistida. */
  get businessInfo(): Invoice['restaurantInfo'] {
    const cfg = this.config.snapshot;
    return {
      name: cfg.name || 'Retro Garage',
      address: cfg.address ?? '',
      phone: cfg.phone ?? '',
      email: ''   // `restaurant_config` no guarda email del negocio
    };
  }

  // ── Bloques comunes ───────────────────────────────────────────

  /** Encabezado con los datos del local. */
  private header(b: ReceiptBuilder): ReceiptBuilder {
    const cfg = this.config.snapshot;
    return b
      .text(cfg.name || 'Retro Garage', { align: 'center', bold: true, size: 'large' })
      .when(cfg.address, x => x.text(cfg.address, { align: 'center', size: 'small' }))
      .when(cfg.phone, x => x.text(`Tel: ${cfg.phone}`, { align: 'center', size: 'small' }))
      .separator();
  }

  /** Total en USD y su equivalente en Bs cuando hay tasa cargada. */
  private totals(b: ReceiptBuilder, total: number, showRate = false): ReceiptBuilder {
    return b
      .row('TOTAL', `$${total.toFixed(2)}`, { bold: true, size: 'large' })
      .when(this.currency.hasRate(), x => {
        x.row('Total Bs', this.currency.formatBs(this.currency.toBs(total)), { bold: true });
        if (showRate) {
          x.row('Tasa', `${this.currency.formatBs(this.currency.rate)} / $1`, { size: 'small' });
        }
      });
  }

  private footer(b: ReceiptBuilder, message: string): Receipt {
    return b
      .separator()
      .text(message, { align: 'center', size: 'small' })
      .spacer()
      .build();
  }

  private lines(b: ReceiptBuilder, items: ReceiptLineItem[]): ReceiptBuilder {
    for (const i of items) {
      b.row(`${i.qty}x ${i.name}`, `$${i.total.toFixed(2)}`);
    }
    return b;
  }

  // ── Plantillas ────────────────────────────────────────────────

  /** Factura de comensal de una mesa, con IVA opcional (Fase 3d). */
  tableInvoice(input: TableInvoiceInput): Receipt {
    const ivaRate = Number(this.config.snapshot.iva_rate) || 16;
    const tip = input.tip ?? 0;
    const discount = input.discount ?? 0;
    const base = input.withIva ? input.total / (1 + ivaRate / 100) : input.total;
    const iva = input.total - base;

    const b = new ReceiptBuilder(`Factura ${input.tableLabel}`);
    this.header(b)
      .row('Cliente:', input.customerName || '-', { size: 'small' })
      .row(input.tableLabel, new Date().toLocaleString('es-VE'), { size: 'small' })
      .separator();

    this.lines(b, input.items)
      .separator()
      .row('Subtotal', `$${input.subtotal.toFixed(2)}`)
      .when(discount > 0, x => x.row('Descuento', `-$${discount.toFixed(2)}`))
      .when(tip > 0, x => x.row('Propina', `$${tip.toFixed(2)}`));

    if (input.withIva) {
      b.row('Base imponible', `$${base.toFixed(2)}`)
        .row(`IVA (${ivaRate}%)`, `$${iva.toFixed(2)}`);
    } else {
      b.row('Sin IVA', '', { size: 'small' });
    }

    this.totals(b, input.total, true);
    return this.footer(b, '¡Gracias por su visita!');
  }

  /** Un ticket por subcuenta al dividir la cuenta (Fase 1d-2). */
  splitAccounts(input: SplitAccountsInput): Receipt[] {
    return input.accounts
      .filter(acct => acct.items.length)
      .map((acct, i) => {
        const b = new ReceiptBuilder('Cuentas divididas');
        this.header(b)
          .text(`${input.tableLabel} · Cuenta ${i + 1}`, { align: 'center' })
          .separator();

        this.lines(b, acct.items).separator();
        this.totals(b, acct.total);
        return this.footer(b, '¡Gracias!');
      });
  }

  /** Factura de un pedido suelto (delivery o pedido de cliente). */
  orderInvoice(invoice: Invoice): Receipt {
    const items: ReceiptLineItem[] = invoice.items.map(i => ({
      name: i.name,
      qty: i.quantity,
      total: i.price * i.quantity
    }));

    const b = new ReceiptBuilder(`Factura ${invoice.id}`);
    this.header(b)
      .row('Factura:', invoice.id, { size: 'small' })
      .row('Pedido:', `#${invoice.orderId.slice(-6)}`, { size: 'small' })
      .row('Fecha:', invoice.timestamp.toLocaleString('es-VE'), { size: 'small' })
      .separator()
      .text(`Cliente: ${invoice.customer.name}`, { size: 'small' })
      .when(invoice.customer.phone, x => x.text(`Tel: ${invoice.customer.phone}`, { size: 'small' }))
      .when(invoice.customer.table, x => x.text(`Mesa: ${invoice.customer.table}`, { size: 'small' }))
      .when(invoice.customer.notes, x => x.text(`Notas: ${invoice.customer.notes}`, { size: 'small' }))
      .separator();

    this.lines(b, items).separator();
    this.totals(b, invoice.total, true);
    return this.footer(b, '¡Gracias por su preferencia!');
  }

  /** Cierre de venta del día (ticket de arqueo, no reporte A4). */
  dailySummary(summary: DailySummary, orders: Order[]): Receipt {
    const completed = orders.filter(
      o => o.status === 'completed' && o.timestamp.toISOString().split('T')[0] === summary.date
    );

    // `summary.date` es 'YYYY-MM-DD'; pasarlo por `new Date()` lo interpreta como
    // UTC y en Venezuela (UTC-4) imprimiría el día anterior.
    const [year, month, day] = summary.date.split('-');

    const b = new ReceiptBuilder(`Cierre ${summary.date}`);
    this.header(b)
      .text('CIERRE DE VENTA DIARIO', { align: 'center', bold: true })
      .text(`${day}/${month}/${year}`, { align: 'center', size: 'small' })
      .separator()
      .row('Pedidos completados', String(summary.totalOrders))
      .row('Pendientes', String(summary.ordersByStatus.pending), { size: 'small' })
      .row('Preparando', String(summary.ordersByStatus.preparing), { size: 'small' })
      .row('Listos', String(summary.ordersByStatus.ready), { size: 'small' })
      .row('Cancelados', String(summary.ordersByStatus.cancelled), { size: 'small' })
      .separator();

    const categories = Object.entries(summary.ordersByCategory);
    if (categories.length) {
      b.text('Ventas por categoría', { bold: true, size: 'small' });
      for (const [category, count] of categories) {
        b.row(category, `${count} u.`, { size: 'small' });
      }
      b.separator();
    }

    if (summary.topItems.length) {
      b.text('Top productos', { bold: true, size: 'small' });
      for (const item of summary.topItems) {
        b.row(`${item.quantity}x ${item.name}`, `$${item.revenue.toFixed(2)}`, { size: 'small' });
      }
      b.separator();
    }

    if (completed.length) {
      b.text('Pedidos completados', { bold: true, size: 'small' });
      for (const order of completed) {
        b.row(
          `#${order.id.slice(-6)} ${order.timestamp.toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' })}`,
          `$${order.total.toFixed(2)}`,
          { size: 'small' }
        );
      }
      b.separator();
    }

    this.totals(b, summary.totalRevenue, true);
    return this.footer(b, `Generado ${new Date().toLocaleString('es-VE')}`);
  }
}

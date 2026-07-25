import { Injectable, inject } from '@angular/core';
import { Order, CartItem } from '../models/types';
import { Receipt, ReceiptBuilder } from '../models/receipt';
import { ReceiptService } from './receipt.service';
import { ReceiptTemplatesService } from './receipt-templates.service';

@Injectable({
  providedIn: 'root'
})
export class KitchenComandaService {

  private readonly receipts = inject(ReceiptService);
  private readonly templates = inject(ReceiptTemplatesService);

  /** Nombre real del local: renombrarlo en admin se refleja en la comanda. */
  private get restaurantName(): string {
    return this.templates.businessName;
  }

  /** Estación por defecto para productos sin categoría. */
  private readonly DEFAULT_STATION = 'General';

  /** Agrupa los artículos del pedido por estación (categoría del producto). */
  groupByStation(items: CartItem[]): { station: string; items: CartItem[] }[] {
    const map = new Map<string, CartItem[]>();
    for (const it of items) {
      const station = (it.category || this.DEFAULT_STATION).trim() || this.DEFAULT_STATION;
      if (!map.has(station)) map.set(station, []);
      map.get(station)!.push(it);
    }
    return [...map.entries()]
      .map(([station, its]) => ({ station, items: its }))
      .sort((a, b) => a.station.localeCompare(b.station));
  }

  /** Comanda completa: todas las estaciones en un solo ticket. */
  generateComandaReceipt(order: Order): Receipt {
    const b = new ReceiptBuilder(`Comanda #${order.id.slice(-6)}`);
    this.appendHeader(b, order);

    const groups = this.groupByStation(order.items);
    groups.forEach((g, i) => {
      if (i > 0) b.separator('=');
      b.text(`» ${g.station}`, { bold: true });
      this.appendStationBlock(b, g.items);
    });

    if (order.customer.notes) {
      b.separator()
        .text('NOTAS DEL PEDIDO:', { bold: true })
        .text(order.customer.notes);
    }

    this.appendFooter(b);
    return b.build();
  }

  /**
   * Una comanda independiente por estación, para repartir a cada puesto.
   * En HTML se separan con salto de página; en térmica, con un corte.
   */
  generateByStationReceipts(order: Order): Receipt[] {
    return this.groupByStation(order.items).map(g => {
      const b = new ReceiptBuilder(`Comanda #${order.id.slice(-6)}`);
      this.appendHeader(b, order, g.station);
      this.appendStationBlock(b, g.items);
      this.appendFooter(b);
      return b.build();
    });
  }

  printComanda(order: Order): void {
    this.receipts.print(this.generateComandaReceipt(order));
  }

  printByStation(order: Order): void {
    this.receipts.print(this.generateByStationReceipts(order));
  }

  // ─── Bloques del ticket ─────────────────────────────────────

  private appendHeader(b: ReceiptBuilder, order: Order, station?: string): void {
    const ts = new Date(order.timestamp);
    b.text(this.restaurantName, { align: 'center', bold: true, size: 'large' })
      .text('COMANDA DE COCINA', { align: 'center', bold: true })
      .when(station, x => x.text(`ESTACIÓN: ${station}`, { align: 'center', bold: true }))
      .separator('=')
      .row('Pedido:', `#${order.id.slice(-6)}`, { bold: true, size: 'large' })
      .row('Fecha:', ts.toLocaleDateString('es-ES'))
      .row('Hora:', ts.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }))
      .row('Tipo:', this.formatOrderType(order.orderType), { bold: true })
      .row('Cliente:', order.customer.name || '-')
      .when(order.customer.table, x => x.row('Mesa:', order.customer.table!, { bold: true }))
      .when(order.customer.phone, x => x.row('Tel:', order.customer.phone!));
  }

  private appendStationBlock(b: ReceiptBuilder, items: CartItem[]): void {
    const units = items.reduce((acc, it) => acc + it.quantity, 0);
    b.separator()
      .text(`ARTICULOS (${units})`, { align: 'center', bold: true })
      .separator();
    for (const item of items) this.appendItem(b, item);
  }

  private appendItem(b: ReceiptBuilder, item: CartItem): void {
    b.text(`${item.quantity}x ${item.name}`, { bold: true });

    for (const m of item.selectedModifiers ?? []) {
      b.text(`   » ${m.group}: ${m.option}`, { bold: true, size: 'small' });
    }
    if (item.selectedIngredients?.length) {
      b.text(`   + ${item.selectedIngredients.join(', ')}`, { size: 'small' });
    }
    if (item.removedIngredients?.length) {
      b.text(`   SIN: ${item.removedIngredients.join(', ')}`, { size: 'small' });
    }
  }

  private appendFooter(b: ReceiptBuilder): void {
    b.separator('=')
      .text(`Impreso: ${new Date().toLocaleString('es-ES')}`, { align: 'center', size: 'small' })
      .text(`-- ${this.restaurantName} --`, { align: 'center', size: 'small' });
  }

  private formatOrderType(type?: Order['orderType']): string {
    switch (type) {
      case 'dine-in-customer':
      case 'dine-in-staff':
        return 'EN MESA';
      case 'delivery':
        return 'A DOMICILIO';
      default:
        return 'EN LOCAL';
    }
  }
}

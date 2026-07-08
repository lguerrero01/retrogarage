import { Injectable } from '@angular/core';
import { Order, CartItem } from '../models/types';

@Injectable({
  providedIn: 'root'
})
export class KitchenComandaService {

  private readonly RESTAURANT_NAME = 'Retro Garage';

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

  /** HTML de la comanda completa (todas las estaciones). */
  generateComandaHtml(order: Order, opts: { autoPrint?: boolean } = {}): string {
    const autoPrint = opts.autoPrint ?? false;
    const body = this.groupByStation(order.items)
      .map(g => this.renderStationBlock(order, g.station, g.items, false))
      .join('<div class="double-sep"></div>');
    return this.wrapDocument(order, body, autoPrint);
  }

  /**
   * HTML con una comanda independiente por estación (separadas por corte de página).
   * Cada estación imprime su propio ticket para enviarla a su puesto.
   */
  generateByStationHtml(order: Order, opts: { autoPrint?: boolean } = {}): string {
    const autoPrint = opts.autoPrint ?? false;
    const groups = this.groupByStation(order.items);
    const tickets = groups
      .map((g, i) => {
        const block = this.renderStationBlock(order, g.station, g.items, true);
        const pageBreak = i < groups.length - 1 ? 'style="page-break-after: always;"' : '';
        return `<div class="ticket" ${pageBreak}>${this.headerHtml(order, g.station)}${block}${this.footerHtml()}</div>`;
      })
      .join('');
    return this.docShell(order, tickets, autoPrint);
  }

  printComanda(order: Order): void {
    this.openPrint(this.generateComandaHtml(order, { autoPrint: true }));
  }

  printByStation(order: Order): void {
    this.openPrint(this.generateByStationHtml(order, { autoPrint: true }));
  }

  // ─── Render helpers ─────────────────────────────────────────

  private headerHtml(order: Order, station?: string): string {
    const ts = new Date(order.timestamp);
    const fecha = ts.toLocaleDateString('es-ES');
    const hora = ts.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
    const tipo = this.formatOrderType(order.orderType);
    return `
      <div class="header center">
        <div class="bold big">${this.escape(this.RESTAURANT_NAME)}</div>
        <div class="bold">COMANDA DE COCINA</div>
        ${station ? `<div class="station">ESTACIÓN: ${this.escape(station)}</div>` : ''}
      </div>
      <div class="double-sep"></div>
      <div class="meta">
        <div class="meta-row"><span class="bold">Pedido:</span><span class="bold xl">#${order.id.slice(-6)}</span></div>
        <div class="meta-row"><span>Fecha:</span><span>${fecha}</span></div>
        <div class="meta-row"><span>Hora:</span><span>${hora}</span></div>
        <div class="meta-row"><span>Tipo:</span><span class="bold">${tipo}</span></div>
        <div class="meta-row"><span>Cliente:</span><span>${this.escape(order.customer.name || '-')}</span></div>
        ${order.customer.table ? `<div class="meta-row"><span>Mesa:</span><span class="bold">${this.escape(order.customer.table)}</span></div>` : ''}
        ${order.customer.phone ? `<div class="meta-row"><span>Tel:</span><span>${this.escape(order.customer.phone)}</span></div>` : ''}
      </div>`;
  }

  private renderStationBlock(order: Order, station: string, items: CartItem[], standalone: boolean): string {
    const units = items.reduce((acc, it) => acc + it.quantity, 0);
    const stationLabel = standalone ? '' : `<div class="bold station-inline">» ${this.escape(station)}</div>`;
    const notes = !standalone && order.customer.notes ? '' : ''; // las notas van una vez, ver footer/full
    return `
      ${stationLabel}
      <div class="sep"></div>
      <div class="bold center">ARTICULOS (${units})</div>
      <div class="sep"></div>
      ${items.map(item => this.renderItem(item)).join('')}
      ${notes}`;
  }

  private footerHtml(): string {
    return `
      <div class="double-sep"></div>
      <div class="footer">
        Impreso: ${new Date().toLocaleString('es-ES')}<br>
        -- ${this.escape(this.RESTAURANT_NAME)} --
      </div>`;
  }

  private wrapDocument(order: Order, body: string, autoPrint: boolean): string {
    const notes = order.customer.notes
      ? `<div class="sep"></div><div class="bold">NOTAS DEL PEDIDO:</div><div class="notes-box">${this.escape(order.customer.notes)}</div>`
      : '';
    const inner = `${this.headerHtml(order)}${body}${notes}${this.footerHtml()}`;
    return this.docShell(order, `<div class="ticket">${inner}</div>`, autoPrint);
  }

  private docShell(order: Order, inner: string, autoPrint: boolean): string {
    return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <title>Comanda #${order.id.slice(-6)}</title>
  <style>
    @page { size: 80mm auto; margin: 0; }
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; }
    body { font-family: 'Courier New', monospace; font-size: 12px; color: #000; background: #fff; width: 80mm; }
    .ticket { padding: 8px 10px; }
    .center { text-align: center; }
    .bold { font-weight: bold; }
    .big { font-size: 16px; }
    .xl { font-size: 20px; }
    .station { font-size: 14px; font-weight: bold; margin-top: 2px; border: 1px solid #000; display: inline-block; padding: 1px 8px; }
    .station-inline { font-size: 14px; margin-top: 4px; }
    .sep { border-top: 1px dashed #000; margin: 6px 0; }
    .double-sep { border-top: 2px solid #000; margin: 6px 0; }
    .header { margin-bottom: 4px; }
    .meta { font-size: 11px; line-height: 1.4; }
    .meta-row { display: flex; justify-content: space-between; }
    .item { margin: 6px 0; }
    .item-line { display: flex; align-items: flex-start; }
    .item-qty { min-width: 28px; font-weight: bold; font-size: 14px; }
    .item-name { flex: 1; font-weight: bold; font-size: 13px; text-transform: uppercase; word-wrap: break-word; }
    .item-mod { margin-left: 28px; font-size: 11px; font-style: italic; }
    .item-mod.rm { text-decoration: line-through; }
    .notes-box { border: 1px solid #000; padding: 4px 6px; margin-top: 4px; font-size: 11px; }
    .footer { margin-top: 8px; font-size: 10px; text-align: center; }
  </style>
</head>
<body>
  ${inner}
  ${autoPrint ? `<script>
    window.addEventListener('load', function () {
      setTimeout(function () { window.focus(); window.print(); }, 150);
    });
  </script>` : ''}
</body>
</html>`;
  }

  private openPrint(html: string): void {
    const win = window.open('', '_blank', 'width=420,height=640');
    if (!win) {
      console.warn('No se pudo abrir la ventana de impresión (popup bloqueado).');
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
  }

  private renderItem(item: CartItem): string {
    const mods = item.selectedModifiers?.length
      ? item.selectedModifiers
          .map(m => `<div class="item-mod bold">» ${this.escape(m.group)}: ${this.escape(m.option)}</div>`)
          .join('')
      : '';
    const adds = item.selectedIngredients?.length
      ? `<div class="item-mod add">+ ${item.selectedIngredients.map(i => this.escape(i)).join(', ')}</div>`
      : '';
    const removes = item.removedIngredients?.length
      ? `<div class="item-mod rm">SIN: ${item.removedIngredients.map(i => this.escape(i)).join(', ')}</div>`
      : '';
    return `
      <div class="item">
        <div class="item-line">
          <span class="item-qty">${item.quantity}x</span>
          <span class="item-name">${this.escape(item.name)}</span>
        </div>
        ${mods}
        ${adds}
        ${removes}
      </div>`;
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

  private escape(value: string): string {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
}

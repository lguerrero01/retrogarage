import { Injectable, inject } from '@angular/core';
import { Receipt, ReceiptNode, ReceiptStyle } from '../models/receipt';
import { ReceiptRenderer } from './receipt-renderer';
import { PrintService } from './print.service';

/**
 * Renderiza recibos como HTML y los manda al diálogo de impresión del navegador
 * (vía iframe oculto). Es la salida activa mientras no haya impresora térmica.
 */
@Injectable({ providedIn: 'root' })
export class HtmlReceiptRenderer implements ReceiptRenderer {
  private readonly printService = inject(PrintService);

  print(receipts: Receipt[]): void {
    if (!receipts.length) return;
    this.printService.print(this.toHtml(receipts));
  }

  /** Expuesto aparte para poder previsualizar o testear sin imprimir. */
  toHtml(receipts: Receipt[]): string {
    const widthMm = receipts[0].widthMm;
    const tickets = receipts
      .map((r, i) => {
        const pageBreak = i < receipts.length - 1 ? ' style="page-break-after: always;"' : '';
        return `<div class="ticket"${pageBreak}>${r.nodes.map(n => this.nodeHtml(n)).join('')}</div>`;
      })
      .join('');

    return `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8">
<title>${this.escape(receipts[0].title)}</title>
<style>
  @page { size: ${widthMm}mm auto; margin: 0; }
  body { font-family: 'Courier New', monospace; font-size: 12px; width: ${widthMm}mm; margin: 0; }
  .ticket { padding: 10px; }
  .left { text-align: left; } .center { text-align: center; } .right { text-align: right; }
  .bold { font-weight: bold; }
  .size-small { font-size: 10px; } .size-normal { font-size: 12px; } .size-large { font-size: 16px; }
  .row { display: flex; justify-content: space-between; gap: 8px; margin: 3px 0; }
  .row > span:last-child { white-space: nowrap; }
  .sep { border-top: 1px dashed #000; margin: 6px 0; }
  .sep-double { border-top: 3px double #000; margin: 6px 0; }
  .spacer { height: 8px; }
</style></head><body>${tickets}</body></html>`;
  }

  private nodeHtml(node: ReceiptNode): string {
    switch (node.type) {
      case 'text':
        return `<div class="${this.styleClasses(node)}">${this.escape(node.value)}</div>`;
      case 'row':
        return `<div class="row ${this.styleClasses(node)}"><span>${this.escape(node.left)}</span><span>${this.escape(node.right)}</span></div>`;
      case 'separator':
        return `<div class="${node.char === '=' ? 'sep-double' : 'sep'}"></div>`;
      case 'spacer':
        return `<div class="spacer" style="height:${8 * (node.lines ?? 1)}px"></div>`;
    }
  }

  private styleClasses(style: ReceiptStyle): string {
    return [
      style.align ?? 'left',
      style.bold ? 'bold' : '',
      `size-${style.size ?? 'normal'}`,
    ].filter(Boolean).join(' ');
  }

  private escape(s: string): string {
    return String(s ?? '').replace(/[&<>"]/g, c =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));
  }
}

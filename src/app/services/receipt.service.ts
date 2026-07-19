import { Injectable, inject } from '@angular/core';
import { Receipt } from '../models/receipt';
import { ReceiptRenderer } from './receipt-renderer';
import { HtmlReceiptRenderer } from './receipt-html.renderer';

/**
 * Punto único de impresión de recibos.
 *
 * Los componentes construyen un `Receipt` y llaman a `print()`; no conocen el
 * medio de salida. Para integrar la térmica basta implementar `ReceiptRenderer`
 * con ESC/POS y registrarlo con `useRenderer()` al arrancar la app, p. ej.:
 *
 *   if (Capacitor.isNativePlatform()) {
 *     receiptService.useRenderer(inject(EscPosReceiptRenderer));
 *   }
 *
 * Ningún generador de tickets necesita cambiar cuando eso ocurra.
 */
@Injectable({ providedIn: 'root' })
export class ReceiptService {
  private renderer: ReceiptRenderer = inject(HtmlReceiptRenderer);

  /** Sustituye la salida activa (ESC/POS en nativo, HTML en navegador). */
  useRenderer(renderer: ReceiptRenderer): void {
    this.renderer = renderer;
  }

  /** Imprime uno o varios tickets como un solo trabajo de impresión. */
  print(...receipts: (Receipt | Receipt[])[]): void | Promise<void> {
    return this.renderer.print(receipts.flat());
  }
}

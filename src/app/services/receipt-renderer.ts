import { Receipt } from '../models/receipt';

/**
 * Contrato de salida de un recibo. Implementaciones previstas:
 *  - `HtmlReceiptRenderer` (activo): diálogo de impresión del navegador.
 *  - `EscPosReceiptRenderer` (pendiente): bytes ESC/POS a la térmica por Bluetooth.
 *
 * Recibe un array porque un solo trabajo de impresión puede llevar varios
 * tickets (cuentas divididas, una comanda por estación): en HTML se separan
 * con salto de página y en ESC/POS con un corte de papel.
 */
export interface ReceiptRenderer {
  print(receipts: Receipt[]): void | Promise<void>;
}

/**
 * Representación intermedia de un recibo, independiente del medio de salida.
 *
 * Los generadores de tickets (factura, cuentas divididas, comanda…) construyen
 * un `Receipt` y NO saben cómo se imprime. Un `ReceiptRenderer` decide el medio:
 * HTML para el navegador hoy, ESC/POS para la térmica cuando se integre.
 *
 * Sólo se modelan primitivas que una impresora térmica puede reproducir
 * (alineación, negrita, tamaño, separadores). Nada de CSS ni layout libre.
 */

export type ReceiptAlign = 'left' | 'center' | 'right';
export type ReceiptSize = 'small' | 'normal' | 'large';

export interface ReceiptStyle {
  align?: ReceiptAlign;
  bold?: boolean;
  size?: ReceiptSize;
}

/** Línea de texto simple. */
export interface ReceiptTextNode extends ReceiptStyle {
  type: 'text';
  value: string;
}

/** Par etiqueta/valor alineado a los extremos (ej. "Subtotal ....... $28.00"). */
export interface ReceiptRowNode extends ReceiptStyle {
  type: 'row';
  left: string;
  right: string;
}

/** Línea divisoria a lo ancho del papel. */
export interface ReceiptSeparatorNode {
  type: 'separator';
  /** Carácter de relleno: '-' punteada (por defecto), '=' doble. */
  char?: '-' | '=';
}

/** Espacio en blanco vertical. */
export interface ReceiptSpacerNode {
  type: 'spacer';
  lines?: number;
}

export type ReceiptNode =
  | ReceiptTextNode
  | ReceiptRowNode
  | ReceiptSeparatorNode
  | ReceiptSpacerNode;

/** Ancho del papel en milímetros; determina las columnas en ESC/POS. */
export type ReceiptWidth = 58 | 80;

export interface Receipt {
  /** Título del documento (pestaña del navegador; ignorado por la térmica). */
  title: string;
  widthMm: ReceiptWidth;
  nodes: ReceiptNode[];
}

/** Columnas de caracteres por ancho de papel (fuente A de ESC/POS). */
export const RECEIPT_COLUMNS: Record<ReceiptWidth, number> = {
  58: 32,
  80: 48,
};

/**
 * Constructor encadenable de recibos.
 *
 *   new ReceiptBuilder('Factura Mesa 2')
 *     .text('RETRO GARAGE', { align: 'center', bold: true, size: 'large' })
 *     .separator()
 *     .row('TOTAL', '$28.00', { bold: true })
 *     .build();
 */
export class ReceiptBuilder {
  private readonly nodes: ReceiptNode[] = [];

  constructor(
    private readonly title: string,
    private readonly widthMm: ReceiptWidth = 80,
  ) {}

  text(value: string, style: ReceiptStyle = {}): this {
    this.nodes.push({ type: 'text', value, ...style });
    return this;
  }

  row(left: string, right: string, style: ReceiptStyle = {}): this {
    this.nodes.push({ type: 'row', left, right, ...style });
    return this;
  }

  separator(char: '-' | '=' = '-'): this {
    this.nodes.push({ type: 'separator', char });
    return this;
  }

  spacer(lines = 1): this {
    this.nodes.push({ type: 'spacer', lines });
    return this;
  }

  /** Añade el nodo sólo si `condition` es cierta; evita encadenar ifs. */
  when(condition: unknown, fn: (b: this) => void): this {
    if (condition) fn(this);
    return this;
  }

  build(): Receipt {
    return { title: this.title, widthMm: this.widthMm, nodes: [...this.nodes] };
  }
}

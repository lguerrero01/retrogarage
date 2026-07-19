import { Injectable } from '@angular/core';

/**
 * Impresión mediante iframe oculto.
 * Evita los popups (bloqueados por defecto en móvil y en muchos navegadores) y
 * garantiza que el diálogo de impresión se dispare cuando el documento ya cargó.
 * La app nunca pierde el foco ni queda una ventana huérfana abierta.
 */
@Injectable({ providedIn: 'root' })
export class PrintService {
  print(html: string): void {
    const iframe = document.createElement('iframe');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.visibility = 'hidden';

    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      setTimeout(() => iframe.remove(), 1000);
    };

    iframe.onload = () => {
      const win = iframe.contentWindow;
      if (!win) { cleanup(); return; }

      // Safari/iOS necesita el foco en el iframe antes de print().
      win.addEventListener('afterprint', cleanup);
      setTimeout(() => {
        try {
          win.focus();
          win.print();
        } catch {
          // ignorado: el navegador puede rechazar print() si el iframe se desmontó
        }
        // Fallback: si 'afterprint' no llega (algunos navegadores), limpiar igual.
        setTimeout(cleanup, 60000);
      }, 100);
    };

    // srcdoc dispara 'load' de forma fiable (document.write no siempre lo hace).
    iframe.srcdoc = html;
    document.body.appendChild(iframe);
  }
}

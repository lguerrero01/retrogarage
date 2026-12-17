import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { RestaurantConfigService } from './restaurant-config.service';

/**
 * Multimoneda: los precios se manejan en USD y esta clase los convierte
 * a Bs usando la tasa configurada (Tasa Euro = Bs por 1 USD).
 */
@Injectable({ providedIn: 'root' })
export class CurrencyService {
  private rateSubject = new BehaviorSubject<number>(0);
  rate$ = this.rateSubject.asObservable();

  private loaded = false;

  constructor(private config: RestaurantConfigService) {
    this.config.config$.subscribe(c => this.rateSubject.next(Number(c.exchange_rate) || 0));
  }

  /** Carga la config (y por ende la tasa) una sola vez, de forma perezosa. */
  ensureLoaded(): void {
    if (this.loaded) return;
    this.loaded = true;
    this.config.load().catch(() => {});
  }

  get rate(): number {
    return this.rateSubject.value;
  }

  hasRate(): boolean {
    return this.rate > 0;
  }

  toBs(usd: number): number {
    return (usd || 0) * this.rate;
  }

  /** Bs → USD; 0 si no hay tasa. */
  toUsd(bs: number, rate = this.rate): number {
    return rate > 0 ? (bs || 0) / rate : 0;
  }

  formatUsd(usd: number): string {
    return '$' + (usd || 0).toFixed(2);
  }

  formatBs(bs: number): string {
    return 'Bs ' + (bs || 0).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  /** Etiqueta en Bs de un monto en USD (vacía si no hay tasa). */
  bsLabel(usd: number): string {
    return this.hasRate() ? this.formatBs(this.toBs(usd)) : '';
  }

  async setRate(rate: number): Promise<void> {
    await this.config.save({ exchange_rate: Math.max(0, Number(rate) || 0) });
  }
}

/** Fechas en hora LOCAL (el local opera en UTC-4: toISOString() cambiaría de día de noche). */

export function startOfDay(d: Date): Date { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }

/** 'YYYY-MM-DD' local, el formato de <input type="date">. */
export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Mismo momento, `n` días calendario después (negativo = antes). */
export function addDays(d: Date, n: number): Date { const x = new Date(d); x.setDate(x.getDate() + n); return x; }

/** Días calendario de a hasta b (ambas medianoches locales). Redondea por si hay cambio de hora. */
export function daysBetween(a: Date, b: Date): number { return Math.round((b.getTime() - a.getTime()) / 86_400_000); }

/** Inverso de dayKey: medianoche local de ese día. */
export function fromDayKey(s: string): Date { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }

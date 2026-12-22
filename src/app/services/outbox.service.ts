import { Injectable, NgZone } from '@angular/core';
import { BehaviorSubject, Subject } from 'rxjs';
import { distinctUntilChanged, filter, map } from 'rxjs/operators';
import { supabase } from '../config/supabase.client';
import { online$, orOffline } from '../offline/network-state';
import { sessionPending } from '../offline/saved-user';
import { AuthService } from './auth.service';
import { NetworkService } from './network.service';
import { ToastService } from './toast.service';

type OutboxTable = 'orders' | 'table_sessions' | 'restaurant_tables';
type Row = Record<string, unknown> & { id: string };

/** Un guardado: insertar una fila (con el id puesto por la app) o cambiar campos de una. */
export interface OutboxWrite {
  table: OutboxTable;
  type: 'insert' | 'update';
  row: Row;
  /** insert: columna con la hora; si se envía tarde lleva la hora real, no la del envío. */
  timeColumn?: string;
  /** update: solo si la fila sigue en uno de estos estados (otro equipo pudo avanzarla). */
  fromStatus?: string[];
}

/** Lo que hizo la persona: uno o varios guardados que van juntos y en orden. */
export interface OutboxOp {
  opId: string;
  userId: string;
  label: string;        // para mostrarlo: "Pedido · Mesa 4"
  at: number;
  writes: OutboxWrite[];  // los que faltan: cada uno se quita al guardarse
  attempted?: boolean;  // el primero ya se intentó: pudo haberse guardado aunque no llegara la respuesta
  late?: boolean;       // quedó en espera, no salió al momento
  error?: string;       // el servidor la rechazó: la resuelve una persona
}

/** El servidor respondió que no: reintentar igual no sirve. */
class RejectedError extends Error {}

// Fuera de IndexedDB a propósito: eso se borra al cerrar sesión y aquí hay pedidos sin enviar.
const STORE_KEY = 'rg-outbox';
const RETRY_MS = 15_000;

/**
 * Cola de envíos: los guardados del salón pasan por aquí para poder trabajar
 * sin internet. Con conexión salen al momento; sin ella quedan en el equipo y
 * se envían en orden al volver.
 *
 * Reintentar no duplica: el id lo pone la app y el servidor rechaza el repetido.
 * SupabaseRealtimeService muestra lo pendiente encima de lo que dice el servidor.
 */
@Injectable({ providedIn: 'root' })
export class OutboxService {
  /** Acciones pendientes y rechazadas del usuario actual. */
  readonly ops$ = new BehaviorSubject<OutboxOp[]>([]);
  /** Un guardado llegó al servidor. */
  readonly applied$ = new Subject<{ write: OutboxWrite; at: number }>();
  /** Se envió lo que estaba en espera. */
  readonly drained$ = new Subject<void>();
  /** La mesa ya tenía cuenta en el servidor: lo pendiente pasó a esa cuenta. */
  readonly remapped$ = new Subject<{ from: string; to: string }>();

  private all: OutboxOp[] = this.read();
  private unsaved = false;   // sin espacio: la cola vive solo en memoria
  private flushing: Promise<void> | null = null;
  private retryTimer?: ReturnType<typeof setTimeout>;

  constructor(
    private zone: NgZone,
    private auth: AuthService,
    private toast: ToastService,
    network: NetworkService
  ) {
    // Lo que quedó de una vez anterior no salió al momento.
    if (this.all.length) this.mutate(all => all.map(o => ({ ...o, late: true })));
    window.addEventListener('storage', e => {
      if (e.key !== STORE_KEY) return;
      this.all = this.read();
      this.zone.run(() => this.publish());
    });
    network.online$.pipe(filter(Boolean)).subscribe(() => this.flush());
    // Cada uno ve y envía solo lo suyo: el servidor guarda quién hizo cada cosa.
    auth.authState$.pipe(map(s => s.user?.id), distinctUntilChanged())
      .subscribe(() => this.zone.run(() => { this.publish(); this.flush(); }));
  }

  /**
   * Guarda una acción. 'sent' = ya en el servidor; 'queued' = se enviará al
   * volver la conexión. Lanza si el servidor la rechaza.
   */
  async submit(label: string, writes: OutboxWrite[]): Promise<'sent' | 'queued'> {
    const userId = this.userId;
    if (!userId) throw new Error('Inicia sesión para guardar');
    const opId: string = crypto.randomUUID();

    const saved = this.mutate(all => [...all, { opId, userId, label, at: Date.now(), writes }]);
    if (!saved && !online$.value) {
      this.remove(opId);
      throw new Error('No hay espacio en el equipo para guardar sin internet');
    }
    await this.flush();

    const left = this.all.find(o => o.opId === opId);
    if (!left) return 'sent';
    if (left.error) {
      // La persona está delante: se le avisa ya, no queda en la lista de rechazados.
      this.remove(opId);
      throw new Error(left.error);
    }
    this.patch(opId, { late: true });
    return 'queued';
  }

  /** Hay algo sin enviar que toca esta fila (o que cuelga de ella, como los pedidos de una cuenta). */
  isPending(id: string): boolean {
    return this.ops$.value.some(o => o.writes.some(w => w.row.id === id || w.row['session_id'] === id));
  }

  /**
   * Freno para lo que no pasa por la cola (cobrar, anular, mover…): exige
   * conexión y nada sin enviar sobre esta fila. Si no se puede, avisa.
   */
  blocked(id?: string): boolean {
    const reason = !online$.value ? 'Sin internet: esto se puede hacer cuando vuelva la conexión'
      : id && this.isPending(id) ? 'Hay cambios sin enviar aquí. Espera a que se envíen e intenta de nuevo'
      : null;
    if (reason) this.toast.warning(reason);
    return !!reason;
  }

  retryRejected(): void {
    this.mutate(all => all.map(o => o.userId === this.userId ? { ...o, error: undefined } : o));
    this.flush();
  }

  remove(opId: string): void {
    this.mutate(all => all.filter(o => o.opId !== opId));
  }

  /** Las filas del servidor con lo pendiente encima. */
  overlay<T extends { id: string }>(table: string, rows: T[]): T[] {
    return this.ops$.value
      .filter(o => !o.error)
      .flatMap(o => o.writes.filter(w => w.table === table).map(write => ({ write, at: o.at })))
      .reduce((acc, { write, at }) => applyWrite(acc, write, at), rows);
  }

  /** Envía lo pendiente en orden. Si ya se está enviando, se une a ese envío. */
  flush(): Promise<void> {
    return this.flushing ??= this.run();
  }

  private async run(): Promise<void> {
    clearTimeout(this.retryTimer);
    await null;   // que flush() alcance a guardar esta promesa antes de que `finally` la borre
    let sentLate = false;
    try {
      let op: OutboxOp | undefined;
      while ((op = this.ops$.value.find(o => !o.error))) {
        if (!online$.value) return;            // se retoma al volver la conexión
        if (sessionPending()) return this.retryLater();
        const { opId, at, late } = op;
        const [write, ...rest] = op.writes;
        try {
          await orOffline(this.send(op, write));
          this.mutate(
            all => all.flatMap(o => o.opId !== opId ? [o] : rest.length ? [{ ...o, writes: rest, attempted: false }] : []),
            () => this.applied$.next({ write, at })
          );
          sentLate ||= !!late;
        } catch (e: any) {
          if (!(e instanceof RejectedError)) return this.retryLater();
          this.patch(opId, { error: e.message });
        }
      }
    } finally {
      this.flushing = null;
      if (sentLate) this.zone.run(() => this.drained$.next());
    }
  }

  private retryLater(): void {
    this.retryTimer = setTimeout(() => this.flush(), RETRY_MS);
  }

  private async send(op: OutboxOp, write: OutboxWrite): Promise<void> {
    if (write.type === 'update') {
      const { id, ...changes } = write.row;
      let q = supabase.from(write.table).update(changes).eq('id', id);
      if (write.fromStatus) q = q.in('status', write.fromStatus);
      await ok(q);
      return;
    }

    const attempted = op.attempted;
    if (!attempted) this.save(all => all.map(o => o.opId === op.opId ? { ...o, attempted: true } : o));
    if (op.late && write.table === 'table_sessions' && await this.joinExistingSession(write)) return;
    if (op.late && write.table === 'orders' && await this.orderAlreadyClosed(write, attempted)) return;
    await ok(supabase.from(write.table).insert(op.late ? withTime(write, op.at) : write.row), '23505');   // repetido: ya se había guardado
  }

  /** Otro equipo abrió la misma mesa mientras tanto: los pedidos van a esa cuenta. */
  private async joinExistingSession(write: OutboxWrite): Promise<boolean> {
    const live = await ok(supabase.from('table_sessions').select('id')
      .eq('table_id', write.row['table_id'] as string).neq('status', 'closed').order('opened_at')) as { id: string }[];
    const from = write.row.id;
    if (live.some(s => s.id === from)) return true;
    const to = live[0]?.id;
    if (!to) return false;
    this.mutate(
      all => JSON.parse(JSON.stringify(all).split(from).join(to)) as OutboxOp[],
      () => this.remapped$.next({ from, to })
    );
    return true;
  }

  /** Mira si el pedido ya había llegado y se cobró; si la cuenta se cerró sin él, lo rechaza. */
  private async orderAlreadyClosed(write: OutboxWrite, attempted?: boolean): Promise<boolean> {
    if (attempted) {
      const done = await ok(supabase.from('orders_history').select('id').eq('id', write.row.id)) as unknown[];
      if (done.length) return true;
    }
    const sessionId = write.row['session_id'] as string | null;
    if (!sessionId) return false;
    const [session] = await ok(supabase.from('table_sessions').select('status').eq('id', sessionId)) as { status: string }[];
    if (!session || session.status === 'closed') {
      throw new RejectedError('La cuenta de la mesa ya se cerró. Revisa si hay que cobrarlo aparte.');
    }
    return false;
  }

  private patch(opId: string, changes: Partial<OutboxOp>): void {
    this.mutate(all => all.map(o => o.opId === opId ? { ...o, ...changes } : o));
  }

  /** Cambia la cola y avisa a las pantallas. false = no se pudo guardar en el equipo. */
  private mutate(change: (all: OutboxOp[]) => OutboxOp[], beforePublish?: () => void): boolean {
    const saved = this.save(change);
    this.zone.run(() => { beforePublish?.(); this.publish(); });
    return saved;
  }

  /** El equipo es la fuente de verdad: puede haber otra pestaña. */
  private save(change: (all: OutboxOp[]) => OutboxOp[]): boolean {
    this.all = change(this.unsaved ? this.all : this.read());
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(this.all));
      this.unsaved = false;
    } catch {
      this.unsaved = true;
    }
    return !this.unsaved;
  }

  private publish(): void {
    this.ops$.next(this.all.filter(o => o.userId === this.userId));
  }

  private get userId(): string | undefined {
    return this.auth.getCurrentUser()?.id;
  }

  private read(): OutboxOp[] {
    try { return JSON.parse(localStorage.getItem(STORE_KEY) ?? '[]'); } catch { return []; }
  }
}

/** La fila con la hora en que se hizo, no la del envío. */
function withTime(write: OutboxWrite, at: number): Row {
  return write.timeColumn ? { ...write.row, [write.timeColumn]: new Date(at).toISOString() } : write.row;
}

/** Aplica un guardado sobre las filas, igual que lo haría el servidor. */
export function applyWrite<T extends { id: string }>(rows: T[], write: OutboxWrite, at: number): T[] {
  const { row, type, fromStatus } = write;
  if (type === 'insert') {
    return rows.some(r => r.id === row.id) ? rows : [...rows, withTime(write, at) as unknown as T];
  }
  return rows.map(r => {
    const status = (r as { status?: string }).status ?? '';
    return r.id === row.id && (!fromStatus || fromStatus.includes(status)) ? { ...r, ...row } : r;
  });
}

/** Resultado de Supabase o error: RejectedError si el servidor dijo que no; cualquier otro se reintenta. */
async function ok(
  request: PromiseLike<{ data: unknown; error: { code?: string; message: string } | null; status: number }>,
  ignoreCode?: string
): Promise<unknown> {
  const { data, error, status } = await request;
  if (!error || (ignoreCode && error.code === ignoreCode)) return data;
  const temporary = !error.code || status === 0 || status === 401 || status === 408 || status === 429 || status >= 500;
  throw temporary ? new Error(error.message) : new RejectedError(error.message);
}

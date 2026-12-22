import { Injectable, OnDestroy } from '@angular/core';
import { BehaviorSubject, Subject } from 'rxjs';
import { RealtimeChannel } from '@supabase/supabase-js';
import { REALTIME_SUBSCRIBE_STATES } from '@supabase/realtime-js';
import { debounceTime, filter, pairwise, skip } from 'rxjs/operators';
import { renewSession, supabase } from '../config/supabase.client';
import { offlineStore } from '../offline/offline-store';
import { NetworkService } from './network.service';
import { OutboxOp, OutboxService, applyWrite, effectsOf } from './outbox.service';

const SAVE_DELAY_MS = 800;
const RELOAD_DELAY_MS = 3000;

/** Recibe las filas de una tabla; `fromCache` = vienen de lo guardado en el equipo, no del servidor. */
export type OnRows<T> = (rows: T[], fromCache?: boolean) => void;
const storeKey = (table: string) => `table:${table}`;

@Injectable({
  providedIn: 'root'
})
export class SupabaseRealtimeService implements OnDestroy {
  connected$ = new BehaviorSubject<boolean>(false);

  private channels = new Map<string, RealtimeChannel>();
  private cache = new Map<string, unknown[]>();
  private callbacks = new Map<string, OnRows<unknown>>();
  private fromCache = new Set<string>();   // tablas que aún muestran lo guardado, no lo del servidor
  private fetchFailed = false;
  private reload$ = new Subject<void>();
  private reloading = false;
  private saveTimers = new Map<string, ReturnType<typeof setTimeout>>();

  constructor(network: NetworkService, private outbox: OutboxService) {
    // Sin red no llegan eventos: al volver, se recarga todo desde el servidor.
    network.online$.pipe(skip(1), filter(Boolean)).subscribe(() => this.reload$.next());
    // Todos los motivos de recarga pasan por aquí para no recargar dos veces; la
    // espera también evita recargar con cada parpadeo del wifi. Primero se envía
    // lo pendiente: si no, la recarga no lo traería.
    this.reload$.pipe(debounceTime(RELOAD_DELAY_MS)).subscribe(() => {
      this.reloading = true;
      renewSession().then(() => this.outbox.flush()).finally(() => {
        this.reloading = false;
        this.resubscribeAll();
      });
    });
    // Lo enviado tarde pudo cruzarse con una carga que todavía no lo incluía.
    outbox.drained$.pipe(filter(() => !this.reloading)).subscribe(() => this.reload$.next());
    outbox.applied$.subscribe(({ write, at }) => {
      const rows = this.cache.get(write.table) as { id: string }[] | undefined;
      if (rows) this.store(write.table, applyWrite(rows, write, at));
    });
    const tablesOf = (ops: OutboxOp[]) => ops.flatMap(effectsOf).map(w => w.table);
    outbox.ops$.pipe(pairwise()).subscribe(([before, after]) =>
      new Set([...tablesOf(before), ...tablesOf(after)]).forEach(table => this.emit(table)));
    // Lo guardado depende del usuario: al cerrar sesión se borra.
    supabase.auth.onAuthStateChange(event => {
      // Las tablas que no cargaron porque la sesión estaba vencida se piden de nuevo.
      if (event === 'TOKEN_REFRESHED' && this.fetchFailed) this.reload$.next();
      if (event !== 'SIGNED_OUT') return;
      this.saveTimers.forEach(t => clearTimeout(t));
      this.saveTimers.clear();
      offlineStore.clear();
    });
  }

  /**
   * Trae la tabla y la mantiene al día. Mientras llega el servidor (o si no
   * hay internet) entrega lo último guardado en el equipo, con `fromCache`.
   */
  listenToTable<T extends { id: string }>(
    table: string,
    onData: OnRows<T>
  ): void {
    if (this.channels.has(table)) return;

    this.callbacks.set(table, onData as OnRows<unknown>);

    if (!this.cache.has(table)) {
      offlineStore.get<T[]>(storeKey(table)).then(saved => {
        if (!saved || this.cache.has(table)) return;   // ya llegó el servidor
        this.cache.set(table, saved);   // base para los eventos hasta que llegue el servidor
        this.fromCache.add(table);
        this.emit(table);
      });
    }

    supabase.from(table).select('*').then(({ data, error }) => {
      if (error) { this.fetchFailed ||= !error.code; console.error(`[Supabase] fetch ${table}:`, error); return; }
      this.fromCache.delete(table);
      this.setRows(table, (data ?? []) as T[]);
    });

    const channel = supabase
      .channel(`rt:${table}`)
      .on('postgres_changes', { event: '*', schema: 'public', table }, (payload) => {
        const current = (this.cache.get(table) ?? []) as T[];
        let updated: T[];

        if (payload.eventType === 'INSERT') {
          updated = [...current.filter(r => r.id !== (payload.new as T).id), payload.new as T];
        } else if (payload.eventType === 'UPDATE') {
          updated = current.map(r => r.id === (payload.new as T).id ? payload.new as T : r);
        } else {
          updated = current.filter(r => r.id !== (payload.old as { id: string }).id);
        }

        this.setRows(table, updated);
      })
      .subscribe((status: `${REALTIME_SUBSCRIBE_STATES}`) => {
        this.connected$.next(status === 'SUBSCRIBED');
      });

    this.channels.set(table, channel);
  }

  /** Actualiza la tabla en memoria, avisa y la guarda en el equipo (agrupando ráfagas de eventos). */
  private setRows(table: string, rows: { id: string }[]): void {
    this.store(table, rows);
    this.emit(table);
  }

  /** Entrega la tabla con lo pendiente de enviar encima. */
  private emit(table: string): void {
    const rows = this.cache.get(table) as { id: string }[] | undefined;
    if (rows) this.callbacks.get(table)?.(this.outbox.overlay(table, rows), this.fromCache.has(table));
  }

  private store(table: string, rows: { id: string }[]): void {
    this.cache.set(table, rows);
    clearTimeout(this.saveTimers.get(table));
    this.saveTimers.set(table, setTimeout(() => offlineStore.set(storeKey(table), rows), SAVE_DELAY_MS));
  }

  /**
   * Destruye los canales existentes (creados sin auth) y los recrea con la
   * sesión activa. Necesario después de login porque Supabase RLS aplica al
   * momento de suscripción del canal WebSocket, no solo al fetch REST.
   */
  resubscribeAll(): void {
    const savedCallbacks = new Map(this.callbacks);

    this.channels.forEach(ch => supabase.removeChannel(ch));
    this.channels.clear();
    this.callbacks.clear();
    this.fetchFailed = false;
    // Mantener el cache para no mostrar vacío mientras re-suscribe

    savedCallbacks.forEach((cb, table) => {
      this.listenToTable(table, cb as OnRows<{ id: string }>);
    });
  }

  unsubscribeFromTable(table: string): void {
    const ch = this.channels.get(table);
    if (ch) { supabase.removeChannel(ch); this.channels.delete(table); this.cache.delete(table); }
  }

  unsubscribeAll(): void {
    this.channels.forEach((ch) => supabase.removeChannel(ch));
    this.channels.clear();
    this.cache.clear();
  }

  ngOnDestroy(): void {
    this.unsubscribeAll();
  }
}

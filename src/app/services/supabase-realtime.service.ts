import { Injectable, OnDestroy } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { RealtimeChannel } from '@supabase/supabase-js';
import { REALTIME_SUBSCRIBE_STATES } from '@supabase/realtime-js';
import { debounceTime, filter, skip } from 'rxjs/operators';
import { renewSession, supabase } from '../config/supabase.client';
import { offlineStore } from '../offline/offline-store';
import { NetworkService } from './network.service';

const SAVE_DELAY_MS = 800;
const RECONNECT_DELAY_MS = 3000;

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
  private fetchFailed = false;
  private saveTimers = new Map<string, ReturnType<typeof setTimeout>>();

  constructor(network: NetworkService) {
    // Sin red no llegan eventos: al volver, se recarga todo desde el servidor.
    // La espera evita recargar con cada parpadeo del wifi.
    network.online$.pipe(skip(1), debounceTime(RECONNECT_DELAY_MS), filter(Boolean))
      .subscribe(() => renewSession().finally(() => this.resubscribeAll()));
    // Lo guardado depende del usuario: al cerrar sesión se borra.
    supabase.auth.onAuthStateChange(event => {
      // Las tablas que no cargaron porque la sesión estaba vencida se piden de nuevo.
      // (setTimeout: no se puede llamar a Supabase dentro de este aviso.)
      if (event === 'TOKEN_REFRESHED' && this.fetchFailed) setTimeout(() => this.resubscribeAll(), 0);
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
        onData(saved, true);
      });
    }

    supabase.from(table).select('*').then(({ data, error }) => {
      if (error) { this.fetchFailed = true; console.error(`[Supabase] fetch ${table}:`, error); return; }
      this.setRows(table, (data ?? []) as T[], onData);
    });

    const channel = supabase
      .channel(`rt:${table}`)
      .on('postgres_changes', { event: '*', schema: 'public', table }, (payload) => {
        const current = (this.cache.get(table) ?? []) as T[];
        let updated: T[];

        if (payload.eventType === 'INSERT') {
          updated = [...current, payload.new as T];
        } else if (payload.eventType === 'UPDATE') {
          updated = current.map(r => r.id === (payload.new as T).id ? payload.new as T : r);
        } else {
          updated = current.filter(r => r.id !== (payload.old as { id: string }).id);
        }

        this.setRows(table, updated, onData);
      })
      .subscribe((status: `${REALTIME_SUBSCRIBE_STATES}`) => {
        this.connected$.next(status === 'SUBSCRIBED');
      });

    this.channels.set(table, channel);
  }

  /** Actualiza la tabla en memoria, avisa y la guarda en el equipo (agrupando ráfagas de eventos). */
  private setRows<T>(table: string, rows: T[], onData: OnRows<T>): void {
    this.cache.set(table, rows);
    onData(rows);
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

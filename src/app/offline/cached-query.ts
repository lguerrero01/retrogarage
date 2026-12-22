import { offlineStore } from './offline-store';
import { checkOnline, online$, orOffline } from './network-state';
import { readSavedUser, sessionPending } from './saved-user';

interface SavedQuery<T> { value: T; savedAt: number; }

const PREFIX = 'query:';
const KEEP_MS = 30 * 86_400_000;
const PRUNE_DELAY_MS = 30_000;   // después de arrancar, para no competir con la carga

/**
 * Lectura que también sirve sin internet: pide al servidor y guarda el
 * resultado en el equipo; si no hay conexión devuelve lo último guardado. Los
 * errores del servidor (permisos, datos) se lanzan igual que siempre.
 * Para tablas en tiempo real está SupabaseRealtimeService.
 *
 * `key` identifica la consulta con sus parámetros; el usuario se añade solo,
 * porque lo que cada uno puede leer depende de sus permisos.
 */
export async function cachedQuery<T>(key: string, query: () => Promise<T>): Promise<T> {
  const user = readSavedUser()?.id;
  const storeKey = `${PREFIX}${user ?? ''}:${key}`;

  if (online$.value) {
    try {
      const value = await orOffline(query());
      // Si cerró sesión mientras cargaba, no se vuelve a guardar lo que se acaba de borrar.
      if (readSavedUser()?.id === user) offlineStore.set(storeKey, { value, savedAt: Date.now() });
      return value;
    } catch (e: any) {
      // Con código es una respuesta del servidor; sin código puede ser la red.
      if (e?.code || (!sessionPending() && await checkOnline())) throw e;
    }
  }

  const saved = await offlineStore.get<SavedQuery<T>>(storeKey);
  if (!saved) throw new Error('Sin internet: esto no se había cargado antes en este equipo');
  return saved.value;
}

/** Los reportes y los historiales crean una entrada por rango: las viejas se borran para no llenar el equipo. */
setTimeout(() => {
  const limit = Date.now() - KEEP_MS;
  offlineStore.prune<SavedQuery<unknown>>(PREFIX, saved => saved.savedAt < limit);
}, PRUNE_DELAY_MS);

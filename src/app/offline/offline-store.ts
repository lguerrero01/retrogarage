/**
 * Almacén clave → valor en IndexedDB para trabajar sin conexión: guarda lo
 * último que llegó del servidor (pedidos, menú, inventario…) para mostrarlo
 * si no hay internet. Nunca lanza: si IndexedDB no está disponible (modo
 * privado, almacenamiento bloqueado) simplemente no hay caché.
 */
const DB_NAME = 'retro-garage-offline';
const STORE = 'kv';

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (!dbPromise) {
    dbPromise = new Promise(resolve => {
      try {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => req.result.createObjectStore(STORE);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }
  return dbPromise;
}

function run<T>(mode: IDBTransactionMode, op: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  return openDb().then(db => new Promise<T | undefined>(resolve => {
    if (!db) return resolve(undefined);
    try {
      const req = op(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(undefined);
    } catch {
      resolve(undefined);
    }
  }));
}

export const offlineStore = {
  get<T>(key: string): Promise<T | undefined> {
    return run<T>('readonly', s => s.get(key));
  },
  async set(key: string, value: unknown): Promise<void> {
    await run('readwrite', s => s.put(value, key));
  },
  /** Borra las entradas cuya clave empieza con `prefix` y cumplen `drop`. */
  async prune<T>(prefix: string, drop: (value: T) => boolean): Promise<void> {
    const db = await openDb();
    if (!db) return;
    try {
      const range = IDBKeyRange.bound(prefix, prefix + '\uffff');
      const req = db.transaction(STORE, 'readwrite').objectStore(STORE).openCursor(range);
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) return;
        if (drop(cursor.value)) cursor.delete();
        cursor.continue();
      };
    } catch { /* sin almacenamiento */ }
  },
  /** Borra todo lo guardado (al cerrar sesión: los datos dependen del usuario). */
  async clear(): Promise<void> {
    await run('readwrite', s => s.clear());
  }
};

import { createClient } from '@supabase/supabase-js';
import { environment } from '../../environments/environment';
import { watchedFetch } from '../offline/network-state';
import { SESSION_KEY } from '../offline/saved-user';

// La sesión vencida NO se borra al abrir: Supabase la renueva solo. Antes se
// purgaba porque una renovación colgada bloqueaba el login; ahora watchedFetch
// corta esa petición y AuthService no espera a Supabase si no hay conexión.

// Bypass navigator.locks to avoid cross-tab lock contention.
const noopLock = <R>(_name: string, _timeout: number, fn: () => Promise<R>): Promise<R> => fn();

export const supabase = createClient(
  environment.supabase.url,
  environment.supabase.anonKey,
  { auth: { lock: noopLock, storageKey: SESSION_KEY }, global: { fetch: watchedFetch } }
);

/**
 * Renueva ya la sesión vencida al volver la conexión. Tras un fallo, Supabase
 * espera 60 s antes de reintentar y no ofrece forma pública de saltarlo; si ese
 * campo interno cambiara de nombre, solo se volvería a esperar ese minuto.
 */
export async function renewSession(): Promise<void> {
  (supabase.auth as unknown as { lastRefreshFailure: unknown }).lastRefreshFailure = null;
  await supabase.auth.getSession();
}

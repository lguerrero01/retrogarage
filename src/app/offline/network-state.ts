import { BehaviorSubject, firstValueFrom, from, race } from 'rxjs';
import { filter, map } from 'rxjs/operators';
import { environment } from '../../environments/environment';
import { sessionPending } from './saved-user';

/**
 * Si el servidor responde de verdad. `navigator.onLine` solo dice que hay
 * wifi, no que el wifi tenga internet: por eso, ante la duda, se le pregunta
 * al servidor. Vive fuera de Angular porque lo usa el cliente de Supabase; los
 * componentes usan NetworkService.
 */
const PROBE_URL = `${environment.supabase.url}/auth/v1/health`;
const PROBE_TIMEOUT_MS = 5000;
const RETRY_MS = 15_000;
const SLOW_REQUEST_MS = 8000;

export const online$ = new BehaviorSubject<boolean>(navigator.onLine);

let probing: Promise<boolean> | null = null;
let retryTimer: ReturnType<typeof setTimeout> | undefined;

/** Sin conexión se sigue preguntando hasta que el servidor responda. */
function setOnline(online: boolean): void {
  clearTimeout(retryTimer);
  if (!online) retryTimer = setTimeout(checkOnline, RETRY_MS);
  if (online$.value !== online) online$.next(online);
}

async function probe(): Promise<boolean> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), PROBE_TIMEOUT_MS);
  try {
    // no-cors: no importa qué responda, solo que responda.
    await fetch(PROBE_URL, { mode: 'no-cors', cache: 'no-store', signal: abort.signal });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/** Pregunta al servidor si responde (una sola consulta aunque la pidan varios a la vez). */
export function checkOnline(): Promise<boolean> {
  probing ??= probe().then(ok => {
    probing = null;
    setOnline(ok);
    return ok;
  });
  return probing;
}

/** Lecturas y renovación de sesión: se pueden cortar y repetir. Un guardado no: pudo haberse aplicado. */
function canAbort(url: string, init?: RequestInit): boolean {
  const method = init?.method ?? 'GET';
  return method === 'GET' || method === 'HEAD' || url.includes('grant_type=refresh_token');
}

/**
 * Con la sesión vencida sin renovar, Supabase consulta como anónimo: el
 * servidor respondería listas vacías y pisarían lo guardado en el equipo.
 */
function isAnonymousByMistake(url: string, init?: RequestInit): boolean {
  return !url.includes('/auth/v1/')
    && new Headers(init?.headers).get('Authorization') === `Bearer ${environment.supabase.anonKey}`
    && sessionPending();
}

/**
 * fetch de Supabase: si una petición falla o tarda demasiado, se revisa la
 * conexión; si no hay, las lecturas se cortan en vez de quedar colgadas.
 */
export const watchedFetch: typeof fetch = async (input, init) => {
  const url = input instanceof Request ? input.url : String(input);
  if (isAnonymousByMistake(url, init)) throw new TypeError('La sesión se está renovando. Intenta de nuevo.');

  const abort = new AbortController();
  const cancel = () => abort.abort();
  if (init?.signal?.aborted) cancel();
  init?.signal?.addEventListener('abort', cancel);
  const offline = canAbort(url, init) ? online$.pipe(filter(on => !on)).subscribe(cancel) : undefined;
  const slow = setTimeout(checkOnline, SLOW_REQUEST_MS);
  try {
    const res = await fetch(input, { ...init, signal: abort.signal });
    setOnline(true);
    return res;
  } catch (e) {
    if (!abort.signal.aborted) checkOnline();
    throw e;
  } finally {
    clearTimeout(slow);
    offline?.unsubscribe();
  }
};

/** Espera el resultado, pero falla en cuanto se confirma que no hay conexión. */
export function orOffline<T>(request: PromiseLike<T>): Promise<T> {
  return firstValueFrom(race(
    from(request),
    online$.pipe(filter(on => !on), map((): never => { throw new Error('Sin internet'); }))
  ));
}

window.addEventListener('online', checkOnline);
window.addEventListener('offline', () => setOnline(false));
if (!navigator.onLine) setOnline(false);
checkOnline();   // al abrir: con wifi sin internet se sabe enseguida, sin esperar a que algo se cuelgue

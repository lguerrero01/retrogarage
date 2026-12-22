import { environment } from '../../environments/environment';
import { User } from '../models/types';

/** Último usuario que entró, para entrar sin internet. Se borra al cerrar sesión. */
const PROFILE_KEY = 'rg-profile';

export function readSavedUser(): User | null {
  try { return JSON.parse(localStorage.getItem(PROFILE_KEY) ?? 'null'); } catch { return null; }
}

export function saveUser(u: User): void {
  try { localStorage.setItem(PROFILE_KEY, JSON.stringify(u)); } catch { /* sin almacenamiento */ }
}

export function clearSavedUser(): void {
  try { localStorage.removeItem(PROFILE_KEY); } catch { /* sin almacenamiento */ }
}

/** Dónde guarda Supabase la sesión. Es su nombre por defecto: cambiarlo cierra la sesión en todos los equipos. */
export const SESSION_KEY = `sb-${new URL(environment.supabase.url).hostname.split('.')[0]}-auth-token`;

/** Cuándo vence (ms) la sesión que Supabase tiene guardada en el equipo; null si no hay. */
function storedSessionExpiry(): number | null {
  try {
    const session = JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null');
    return session ? (session.expires_at ?? 0) * 1000 : null;
  } catch { return null; }
}

/** Hay una sesión guardada, vigente o por renovar. Supabase la borra si el servidor la rechaza. */
export function hasStoredSession(): boolean {
  return storedSessionExpiry() !== null;
}

/** La sesión venció y todavía no se pudo renovar. */
export function sessionPending(): boolean {
  const expiry = storedSessionExpiry();
  return expiry !== null && expiry < Date.now();
}

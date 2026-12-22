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

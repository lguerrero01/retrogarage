/** Identifica este equipo (no a la persona). Al azar; se conserva al cerrar sesión. */
const KEY = 'rg-device-id';
let id: string | undefined;

export function deviceId(): string {
  return id ??= readOrCreate();
}

function readOrCreate(): string {
  try {
    const saved = localStorage.getItem(KEY) ?? crypto.randomUUID();
    localStorage.setItem(KEY, saved);
    return saved;
  } catch {
    return '';   // sin almacenamiento no puede ser el equipo de caja
  }
}

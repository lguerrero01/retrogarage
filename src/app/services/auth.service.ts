import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { filter, take } from 'rxjs/operators';
import { supabase } from '../config/supabase.client';
import { online$ } from '../offline/network-state';
import { clearSavedUser, hasStoredSession, readSavedUser, saveUser } from '../offline/saved-user';
import { User, AuthState } from '../models/types';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private authStateSubject = new BehaviorSubject<AuthState>({ isAuthenticated: false, user: null });
  private showLoginModalSubject = new BehaviorSubject<boolean>(false);

  authState$ = this.authStateSubject.asObservable();
  showLoginModal$ = this.showLoginModalSubject.asObservable();

  // Resuelve cuando el INITIAL_SESSION ya fue procesado (con o sin sesión)
  private initResolve!: () => void;
  readonly ready$ = new Promise<void>(resolve => { this.initResolve = resolve; });
  private initialized = false;

  constructor() {
    // Sin conexión Supabase reintenta ~25 s antes de avisar: no se le espera.
    online$.pipe(filter(on => !on), take(1)).subscribe(() => {
      if (!this.initialized) this.enterWithSavedUser();
    });
    supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'INITIAL_SESSION') {
        if (session) {
          // setTimeout libera el lock de auth antes de hacer más llamadas a Supabase
          setTimeout(() => {
            this.loadProfile(session.user.id, session.user.email ?? '', session.access_token)
              .then(() => this.resolveInit());
          }, 0);
        } else {
          this.enterWithSavedUser();
        }
      } else if (session) {
        setTimeout(() => {
          this.loadProfile(session.user.id, session.user.email ?? '', session.access_token);
        }, 0);
      } else if (event === 'SIGNED_OUT') {
        clearSavedUser();
        this.authStateSubject.next({ isAuthenticated: false, user: null, idToken: null });
      }
    });
  }

  /**
   * Sin internet y con el token vencido, Supabase no puede renovarlo y responde
   * "sin sesión", aunque la sesión sigue guardada. Se entra con el último
   * perfil; al volver la conexión se renueva el token.
   */
  private enterWithSavedUser(): void {
    const saved = hasStoredSession() ? readSavedUser() : null;
    if (saved && !this.isAuthenticated()) {
      this.authStateSubject.next({ isAuthenticated: true, user: saved, idToken: null });
    }
    this.resolveInit();
  }

  private resolveInit() {
    if (!this.initialized) {
      this.initialized = true;
      this.initResolve();
    }
  }

  private async loadProfile(userId: string, email: string, idToken: string): Promise<void> {
    const { data, error } = await supabase
      .from('profiles')
      .select('role, name')
      .eq('id', userId)
      .single();

    // Sin internet se usa el último perfil guardado: si no, el personal
    // quedaría como "cliente" y el guard lo dejaría afuera.
    const saved = readSavedUser();
    const profile = error ? (saved?.id === userId ? saved : null) : data;

    const user: User = {
      id: userId,
      email,
      name: profile?.name ?? email,
      role: (profile?.role ?? 'customer') as User['role']
    };
    if (!error && data) saveUser(user);
    this.authStateSubject.next({ isAuthenticated: true, user, idToken });
  }

  /** Registro público: crea una cuenta de cliente (rol 'customer' vía trigger). */
  async signUp(email: string, password: string, name: string, phone: string): Promise<{ ok: boolean; needsConfirmation: boolean; error?: string }> {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { name, phone } }
    });
    if (error) return { ok: false, needsConfirmation: false, error: error.message };
    return { ok: true, needsConfirmation: !data.session };
  }

  async login(email: string, password: string): Promise<boolean> {
    const timeout = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('TIMEOUT')), 12000)
    );
    const { error } = await Promise.race([
      supabase.auth.signInWithPassword({ email, password }),
      timeout
    ]);
    return !error;
  }

  async logout(): Promise<void> {
    await supabase.auth.signOut();
  }

  async getIdToken(): Promise<string | null> {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  }

  isAuthenticated(): boolean {
    return this.authStateSubject.value.isAuthenticated;
  }

  getCurrentUser(): User | null {
    return this.authStateSubject.value.user;
  }

  hasRole(role: 'admin' | 'chef' | 'waiter'): boolean {
    const user = this.getCurrentUser();
    if (!user || !this.isAuthenticated()) return false;
    if (role === 'admin') return user.role === 'admin';
    if (role === 'chef') return user.role === 'admin' || user.role === 'chef';
    if (role === 'waiter') return user.role === 'admin' || user.role === 'waiter';
    return false;
  }

  /** Personal del local (admin/chef/waiter). Los clientes públicos NO son staff. */
  isStaff(): boolean {
    const user = this.getCurrentUser();
    if (!user || !this.isAuthenticated()) return false;
    return user.role !== 'customer';
  }

  isCustomer(): boolean {
    const user = this.getCurrentUser();
    return !!user && this.isAuthenticated() && user.role === 'customer';
  }

  async updateName(name: string): Promise<void> {
    const u = this.getCurrentUser();
    if (!u) return;
    const { error } = await supabase.from('profiles').update({ name }).eq('id', u.id);
    if (error) throw error;
    const state = this.authStateSubject.value;
    this.authStateSubject.next({ ...state, user: { ...u, name } });
  }

  canAccessKitchen(): boolean {
    return this.hasRole('chef');
  }

  canAccessAdmin(): boolean {
    return this.hasRole('admin');
  }

  canAccessCaja(): boolean {
    const user = this.getCurrentUser();
    if (!user || !this.isAuthenticated()) return false;
    return user.role === 'admin' || user.role === 'cashier';
  }

  requestLogin() {
    this.showLoginModalSubject.next(true);
  }

  closeLoginModal() {
    this.showLoginModalSubject.next(false);
  }
}

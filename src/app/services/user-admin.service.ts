import { Injectable } from '@angular/core';
import { supabase } from '../config/supabase.client';
import { UserRole } from '../models/types';

export interface ManagedUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: string;
  lastSignInAt: string | null;
}

/** Usuarios y roles. Todo va por RPC security definer (07a_user_admin.sql). */
@Injectable({ providedIn: 'root' })
export class UserAdminService {
  async list(): Promise<ManagedUser[]> {
    const { data, error } = await supabase.rpc('admin_list_users');
    if (error) throw error;
    return (data ?? []).map((r: any) => ({
      id: r.id, name: r.name, email: r.email, role: r.role,
      createdAt: r.created_at, lastSignInAt: r.last_sign_in_at
    }));
  }

  async setRole(userId: string, role: UserRole): Promise<void> {
    const { error } = await supabase.rpc('admin_set_role', { p_user: userId, p_role: role });
    if (error) throw error;
  }
}

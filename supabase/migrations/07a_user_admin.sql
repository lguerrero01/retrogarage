-- ============================================================
-- Fase 7a — Gestión de usuarios desde la app (admin)
-- Correr en Supabase > SQL Editor
-- profiles solo deja actualizar el propio perfil (a propósito): el cambio
-- de rol va por RPC security definer con chequeo de admin; un trigger lo audita.
-- ============================================================

-- Lista de usuarios con su correo (auth.users no es legible desde el cliente).
create or replace function public.admin_list_users()
returns table (id uuid, name text, email text, role text, created_at timestamptz, last_sign_in_at timestamptz)
language plpgsql stable security definer set search_path = public, auth as $fn$
begin
  if public.user_role() is distinct from 'admin' then
    raise exception 'Solo un admin puede ver los usuarios';
  end if;
  return query
    select p.id, p.name, u.email::text, p.role, u.created_at, u.last_sign_in_at
    from public.profiles p
    join auth.users u on u.id = p.id
    order by (p.role = 'customer'), lower(p.name);
end $fn$;

create or replace function public.admin_set_role(p_user uuid, p_role text)
returns void
language plpgsql security definer set search_path = public as $fn$
begin
  if public.user_role() is distinct from 'admin' then
    raise exception 'Solo un admin puede cambiar roles';
  end if;
  if p_user = auth.uid() and p_role <> 'admin' then
    raise exception 'No puedes quitarte el rol de admin a ti mismo';
  end if;
  -- Un rol inválido lo rechaza profiles_role_check (05a); la auditoría la hace el trigger.
  update public.profiles set role = p_role where id = p_user;
  if not found then raise exception 'El usuario no existe'; end if;
end $fn$;

-- Todo cambio de rol queda en auditoría, venga de la app o del dashboard.
create or replace function public.audit_role_change()
returns trigger
language plpgsql security definer set search_path = public as $fn$
begin
  insert into public.audit_log (action, actor_id, actor_name, entity, entity_id, reason, details)
  values ('role_change', auth.uid(),
          coalesce((select name from public.profiles where id = auth.uid()), ''),
          'profile', new.id::text, '',
          jsonb_build_object('user', new.name, 'from', old.role, 'to', new.role));
  return new;
end $fn$;

drop trigger if exists trg_audit_role_change on public.profiles;
create trigger trg_audit_role_change
  after update of role on public.profiles
  for each row when (old.role is distinct from new.role)
  execute function public.audit_role_change();

revoke all on function public.admin_list_users() from public, anon;
revoke all on function public.admin_set_role(uuid, text) from public, anon;
grant execute on function public.admin_list_users() to authenticated;
grant execute on function public.admin_set_role(uuid, text) to authenticated;

-- 0015: before sales open, a Super admin grants viewing by hand (Admin → 会員 → 視聴を許可).
-- Safe to run more than once.

alter table organizations add column if not exists access_granted_at timestamptz;
alter table organizations add column if not exists access_granted_by uuid references auth.users (id) on delete set null;

-- Who may watch: admins; or members of a non-suspended organization that has a paid plan or a manual grant.
create or replace function can_watch(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from admins where user_id = p_user)
      or (
        (
          has_active_access(p_user)
          or exists (
            select 1 from profiles p join organizations o on o.id = p.org_id
            where p.id = p_user and o.access_granted_at is not null
          )
        )
        and not exists (
          select 1 from profiles p join organizations o on o.id = p.org_id
          where p.id = p_user and o.suspended_at is not null
        )
      );
$$;

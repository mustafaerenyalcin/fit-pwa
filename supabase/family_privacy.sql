-- =====================================================================
-- FIT. — Aile Planı Gizliliği (security_hardening.sql'den SONRA çalıştır)
-- Supabase Dashboard -> SQL Editor -> New query -> tamamını yapıştır -> Run
-- Tekrar çalıştırmak güvenlidir.
--
-- Ne yapar?
--  1) Üyelerin e-posta adresleri artık saklanmaz ve diğer üyelere gösterilmez
--     (eski kayıtlar temizlenir; yeni kayıtlarda tetikleyici null'a çeker).
--  2) Aile payload'undan 'email' alanı çıkarılır.
--  3) preview_family_invite(): kullanıcı bir davet koduna KATILMADAN önce grup sahibinin
--     adını ve koltuk durumunu görüp onaylayabilsin diye (yalnızca kalıcı hesaplar).
-- =====================================================================

-- 1) E-posta saklanmasın
update public.family_members set member_email = null where member_email is not null;

create or replace function public.fit_strip_member_email()
returns trigger
language plpgsql
as $$
begin
  new.member_email := null;
  return new;
end;
$$;

drop trigger if exists fit_strip_member_email on public.family_members;
create trigger fit_strip_member_email
  before insert or update on public.family_members
  for each row execute function public.fit_strip_member_email();

-- 2) E-postasız payload
create or replace function public._build_family_payload(p_group_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_group public.family_groups%rowtype;
  v_members jsonb;
begin
  select * into v_group from public.family_groups where id = p_group_id;
  if not found then
    return null;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'userId', fm.user_id,
        'name', fm.member_name,
        'role', fm.role,
        'nutritionSnapshot', fm.nutrition_snapshot,
        'joinedAt', fm.joined_at
      )
      order by (fm.role = 'owner') desc, fm.joined_at asc
    ),
    '[]'::jsonb
  )
  into v_members
  from public.family_members fm
  where fm.group_id = p_group_id;

  return jsonb_build_object(
    'id', v_group.id,
    'ownerId', v_group.owner_id,
    'ownerName', v_group.owner_name,
    'inviteCode', v_group.invite_code,
    'maxSeats', v_group.max_seats,
    'members', v_members
  );
end;
$$;

revoke all on function public._build_family_payload(uuid) from public, anon, authenticated;

-- 3) Katılmadan önce önizleme
create or replace function public.preview_family_invite(p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_group public.family_groups%rowtype;
  v_count int;
begin
  if auth.uid() is null then
    raise exception 'Giriş yapılmamış';
  end if;
  if public.fit_is_anonymous() then
    raise exception 'HESAP_GEREKLI';
  end if;

  select * into v_group
  from public.family_groups
  where upper(invite_code) = upper(trim(coalesce(p_code, '')))
  limit 1;
  if not found then
    raise exception 'DAVET_KODU_BULUNAMADI';
  end if;

  select count(*) into v_count from public.family_members where group_id = v_group.id;

  return jsonb_build_object(
    'ownerName', v_group.owner_name,
    'seatsUsed', v_count,
    'maxSeats', v_group.max_seats
  );
end;
$$;

revoke all on function public.preview_family_invite(text) from public, anon;
grant execute on function public.preview_family_invite(text) to authenticated;

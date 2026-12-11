-- =====================================================================
-- FIT. — Güvenlik Sertleştirme (schema.sql ve family_migration.sql'den SONRA çalıştır)
-- Supabase Dashboard -> SQL Editor -> New query -> tamamını yapıştır -> Run
-- Tekrar çalıştırmak güvenlidir.
--
-- Ne yapar?
--  1) Misafir (anonim) oturumların bulut senkron tablosuna veri yazmasını engeller;
--     anonim oturumlar yalnızca AI kota kaydı için kullanılır.
--  2) Tek kullanıcının devasa JSON ile depolamayı şişirmesini engeller (boyut sınırı).
--  3) family_members RLS politikasındaki öz-referans (sonsuz özyineleme) hatasını giderir.
--  4) Aile planında aynı anda katılımla koltuk sınırının aşılmasını engeller (satır kilidi).
--  5) Davet kodlarını tahmin edilemez uzunlukta üretir ve özel kod biçimini doğrular.
--  6) Anonim oturumların aile planı RPC'lerini çağırmasını engeller.
-- =====================================================================

-- Yardımcı: geçerli JWT anonim mi?
create or replace function public.fit_is_anonymous()
returns boolean
language sql
stable
as $$
  select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false);
$$;

-- ---------------------------------------------------------------------
-- 1 + 2) fit_data: yalnızca kalıcı hesaplar, satır başına boyut sınırı
-- ---------------------------------------------------------------------
drop policy if exists "Fit user can read own rows" on public.fit_data;
drop policy if exists "Fit user can insert own rows" on public.fit_data;
drop policy if exists "Fit user can update own rows" on public.fit_data;
drop policy if exists "Fit user can delete own rows" on public.fit_data;

create policy "Fit user can read own rows" on public.fit_data
  for select to authenticated
  using (auth.uid() = user_id);

create policy "Fit user can insert own rows" on public.fit_data
  for insert to authenticated
  with check (auth.uid() = user_id and not public.fit_is_anonymous());

create policy "Fit user can update own rows" on public.fit_data
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id and not public.fit_is_anonymous());

create policy "Fit user can delete own rows" on public.fit_data
  for delete to authenticated
  using (auth.uid() = user_id);

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'fit_data_size_limit'
  ) then
    alter table public.fit_data
      add constraint fit_data_size_limit check (pg_column_size(data) < 1500000) not valid;
  end if;
end $$;

-- ai_usage: kullanıcı yalnızca kendi kaydını ekler, "kind" alanı kısa olmalı
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'ai_usage_kind_len'
  ) then
    alter table public.ai_usage
      add constraint ai_usage_kind_len check (char_length(kind) <= 32) not valid;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 3) family_members: öz-referanslı politika yerine security definer yardımcı
-- ---------------------------------------------------------------------
create or replace function public.fit_my_family_group()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select group_id from public.family_members where user_id = auth.uid() limit 1;
$$;

revoke all on function public.fit_my_family_group() from public, anon;
grant execute on function public.fit_my_family_group() to authenticated;

drop policy if exists "Family members can read squad roster" on public.family_members;
create policy "Family members can read squad roster"
  on public.family_members for select to authenticated
  using (group_id = public.fit_my_family_group());

drop policy if exists "Family group members can read group" on public.family_groups;
create policy "Family group members can read group"
  on public.family_groups for select to authenticated
  using (owner_id = auth.uid() or id = public.fit_my_family_group());

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'family_snapshot_size_limit'
  ) then
    alter table public.family_members
      add constraint family_snapshot_size_limit
      check (nutrition_snapshot is null or pg_column_size(nutrition_snapshot) < 65536) not valid;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 4 + 5 + 6) RPC'ler: anonim engeli, satır kilidi, güçlü davet kodu
-- ---------------------------------------------------------------------
create or replace function public.create_or_get_family_group(
  p_owner_name text default null,
  p_custom_code text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_existing_group uuid;
  v_code text;
  v_custom text := nullif(upper(trim(coalesce(p_custom_code, ''))), '');
  v_name text;
  v_new_id uuid;
begin
  if v_uid is null then
    raise exception 'Giriş yapılmamış';
  end if;
  if public.fit_is_anonymous() then
    raise exception 'HESAP_GEREKLI';
  end if;

  select email into v_email from auth.users where id = v_uid;

  select group_id into v_existing_group
  from public.family_members where user_id = v_uid limit 1;
  if v_existing_group is not null then
    return public._build_family_payload(v_existing_group);
  end if;

  if v_custom is not null and v_custom !~ '^[A-Z0-9-]{8,24}$' then
    raise exception 'GECERSIZ_DAVET_KODU';
  end if;

  v_code := coalesce(
    v_custom,
    'FIT-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))
  );
  v_name := left(coalesce(nullif(trim(p_owner_name), ''), split_part(coalesce(v_email, 'Kaptan'), '@', 1)), 40);

  insert into public.family_groups (owner_id, owner_name, invite_code, max_seats)
  values (v_uid, v_name, v_code, 4)
  returning id into v_new_id;

  insert into public.family_members (group_id, user_id, member_name, member_email, role)
  values (v_new_id, v_uid, v_name, v_email, 'owner');

  return public._build_family_payload(v_new_id);
end;
$$;

create or replace function public.join_family_by_code(
  p_code text,
  p_member_name text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_group public.family_groups%rowtype;
  v_current_count int;
  v_existing_group uuid;
begin
  if v_uid is null then
    raise exception 'Giriş yapılmamış';
  end if;
  if public.fit_is_anonymous() then
    raise exception 'HESAP_GEREKLI';
  end if;

  select email into v_email from auth.users where id = v_uid;

  -- Satır kilidi: aynı anda iki katılım koltuk sınırını aşamaz
  select * into v_group
  from public.family_groups
  where upper(invite_code) = upper(trim(coalesce(p_code, '')))
  limit 1
  for update;

  if not found then
    raise exception 'DAVET_KODU_BULUNAMADI';
  end if;

  select group_id into v_existing_group
  from public.family_members where user_id = v_uid limit 1;

  if v_existing_group = v_group.id then
    return public._build_family_payload(v_group.id);
  elsif v_existing_group is not null then
    raise exception 'ZATEN_BASKA_AILE_GRUBUNDA';
  end if;

  select count(*) into v_current_count
  from public.family_members where group_id = v_group.id;

  if v_current_count >= v_group.max_seats then
    raise exception 'AILE_DOLU_MAX_SEAT';
  end if;

  insert into public.family_members (group_id, user_id, member_name, member_email, role)
  values (
    v_group.id,
    v_uid,
    left(coalesce(nullif(trim(p_member_name), ''), split_part(coalesce(v_email, 'Arkadaş'), '@', 1)), 40),
    v_email,
    'member'
  );

  return public._build_family_payload(v_group.id);
end;
$$;

create or replace function public.update_my_family_nutrition(
  p_snapshot jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_group_id uuid;
begin
  if v_uid is null then
    raise exception 'Giriş yapılmamış';
  end if;
  if public.fit_is_anonymous() then
    raise exception 'HESAP_GEREKLI';
  end if;
  if p_snapshot is not null and pg_column_size(p_snapshot) >= 65536 then
    raise exception 'VERI_COK_BUYUK';
  end if;

  update public.family_members
  set nutrition_snapshot = p_snapshot
  where user_id = v_uid
  returning group_id into v_group_id;

  if v_group_id is null then
    return null;
  end if;
  return public._build_family_payload(v_group_id);
end;
$$;

revoke all on function public.create_or_get_family_group(text, text) from public, anon;
revoke all on function public.join_family_by_code(text, text) from public, anon;
revoke all on function public.update_my_family_nutrition(jsonb) from public, anon;
grant execute on function public.create_or_get_family_group(text, text) to authenticated;
grant execute on function public.join_family_by_code(text, text) to authenticated;
grant execute on function public.update_my_family_nutrition(jsonb) to authenticated;

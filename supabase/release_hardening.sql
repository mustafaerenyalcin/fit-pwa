-- =====================================================================
-- FIT. — Yayın öncesi sertleştirme (EN SON çalıştırılacak dosya)
-- Sıra: schema.sql -> family_migration.sql -> security_hardening.sql
--       -> family_privacy.sql -> ai_quota_v2.sql -> release_hardening.sql
-- Tekrar çalıştırmak güvenlidir. Önceki dosyalardan birini yeniden çalıştırırsan
-- ardından gelenlerin hepsini sırayla yeniden çalıştır.
--
-- Ne yapar?
--  1) AI kullanım tablosuna istemciden yazmayı kapatır (kota atlatılamaz).
--     Kayıt yalnızca consume_ai_credit() içinden yapılır.
--  2) Davet kodunu her zaman sunucu üretir; eski kısa kodları yeniler.
--  3) Biri gruptan çıkınca davet kodu değişir, eski kodla geri dönülemez.
-- =====================================================================

-- 1) AI kullanım kayıtları
drop policy if exists "AI usage insert own" on public.ai_usage;
revoke insert, update, delete, truncate on public.ai_usage from anon, authenticated;
revoke insert, update, delete, truncate on public.entitlements from anon, authenticated;

-- 2) Tahmin edilemez davet kodu (48 bit rastgele)
create or replace function public.fit_new_invite_code()
returns text
language sql
volatile
set search_path = public
as $$
  select 'FIT-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
$$;
revoke all on function public.fit_new_invite_code() from public, anon, authenticated;

create or replace function public.fit_force_invite_code()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.invite_code := public.fit_new_invite_code();
  return new;
end;
$$;
revoke all on function public.fit_force_invite_code() from public, anon, authenticated;

drop trigger if exists fit_force_invite_code on public.family_groups;
create trigger fit_force_invite_code
  before insert on public.family_groups
  for each row execute function public.fit_force_invite_code();

update public.family_groups
set invite_code = public.fit_new_invite_code()
where invite_code !~ '^FIT-[0-9A-F]{12}$';

-- 3) Üye ayrılınca veya çıkarılınca kod yenilenir
create or replace function public.fit_rotate_invite_code()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.family_groups
  set invite_code = public.fit_new_invite_code()
  where id = old.group_id;
  return null;
end;
$$;
revoke all on function public.fit_rotate_invite_code() from public, anon, authenticated;

drop trigger if exists fit_rotate_invite_code on public.family_members;
create trigger fit_rotate_invite_code
  after delete on public.family_members
  for each row execute function public.fit_rotate_invite_code();

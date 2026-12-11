-- =====================================================================
-- FIT. — AI Kotası v2 (schema.sql, family_migration.sql ve security_hardening.sql'den SONRA)
-- Supabase Dashboard -> SQL Editor -> New query -> tamamını yapıştır -> Run
-- Tekrar çalıştırmak güvenlidir.
--
-- Ne yapar?
--  1) entitlements: kullanıcının ücretli planı (Pro). Kullanıcı yalnızca OKUYABİLİR;
--     yazma sadece service_role ile (ileride RevenueCat / mağaza webhook'u) yapılır.
--     Böylece "Pro" durumu istemcide sahte olarak açılamaz.
--  2) consume_ai_credit(): kota kontrolü + kullanım kaydı TEK işlemde ve kullanıcı başına
--     kilitli. Aynı anda gönderilen istekler günlük limiti aşamaz.
-- =====================================================================

-- 1) Yetki tablosu
create table if not exists public.entitlements (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan text not null default 'free',
  source text not null default 'manual',
  expires_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.entitlements enable row level security;

drop policy if exists "Entitlement read own" on public.entitlements;
create policy "Entitlement read own" on public.entitlements
  for select to authenticated
  using (auth.uid() = user_id);
-- Bilinçli olarak insert/update/delete politikası YOK: istemci kendine Pro veremez.

-- 2) Atomik kota tüketimi
--    Limitler AI sunucu fonksiyonundan gelir. Kullanıcı bu RPC'yi doğrudan çağırsa bile
--    yalnızca KENDİ hakkını tüketir; limit 1000 ile tavanlanır.
create or replace function public.consume_ai_credit(
  p_kind text default 'chat',
  p_free_limit int default 40,
  p_guest_limit int default 10,
  p_pro_limit int default 200
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_tier text;
  v_limit int;
  v_used int;
  v_start timestamptz := (date_trunc('day', now() at time zone 'utc') at time zone 'utc');
begin
  if v_uid is null then
    raise exception 'Giriş yapılmamış';
  end if;

  if public.fit_is_anonymous() then
    v_tier := 'guest';
    v_limit := p_guest_limit;
  elsif exists (
    select 1 from public.entitlements
    where user_id = v_uid
      and plan <> 'free'
      and (expires_at is null or expires_at > now())
  ) then
    v_tier := 'pro';
    v_limit := p_pro_limit;
  else
    v_tier := 'free';
    v_limit := p_free_limit;
  end if;
  v_limit := greatest(0, least(coalesce(v_limit, 0), 1000));

  -- Kullanıcı başına kilit: sayım ile kayıt arasına başka istek giremez
  perform pg_advisory_xact_lock(hashtextextended('fit_ai_usage:' || v_uid::text, 0));

  select count(*) into v_used
  from public.ai_usage
  where user_id = v_uid and created_at >= v_start;

  if v_used >= v_limit then
    return jsonb_build_object(
      'allowed', false, 'tier', v_tier, 'limit', v_limit, 'used', v_used, 'remaining', 0
    );
  end if;

  insert into public.ai_usage (user_id, kind)
  values (v_uid, left(coalesce(nullif(trim(p_kind), ''), 'chat'), 32));

  return jsonb_build_object(
    'allowed', true, 'tier', v_tier, 'limit', v_limit,
    'used', v_used + 1, 'remaining', v_limit - v_used - 1
  );
end;
$$;

revoke all on function public.consume_ai_credit(text, int, int, int) from public, anon;
grant execute on function public.consume_ai_credit(text, int, int, int) to authenticated;

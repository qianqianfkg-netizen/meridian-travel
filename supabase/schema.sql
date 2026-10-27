-- ============================================================================
-- Meridian · Supabase schema (idempotent / 幂等)
-- ----------------------------------------------------------------------------
-- 用法：Supabase Dashboard → SQL Editor → 粘贴本文件全部内容 → Run。
-- 重复执行不会报错，也不会清空已有数据。
--
-- 需要的环境变量（Vercel 或 .env.local）：
--   NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
--   SUPABASE_SERVICE_ROLE_KEY=eyJ...   ← 服务端专用，绕过 RLS，切勿公开
--
-- 未配置 Supabase 时，应用自动回退到本地文件：
--   .data/trips.json / .data/briefings.json / .data/atoms.json
-- 因此本地开发、断网演示与 204 项 E2E 测试都不依赖本文件。
-- ============================================================================


-- ============================================================================
-- 0. 通用 updated_at 触发器（可选但推荐）
-- ============================================================================
create or replace function public.meridian_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;


-- ============================================================================
-- 1. country_briefings · 国家风物志共享缓存（模块二）
-- ----------------------------------------------------------------------------
-- 主键为归一化后的国家 key，因此 土耳其 / Turkey / TR 共享同一行。
-- 应用每次成功 AI 生成后 upsert；重复搜索直接命中，零 Token。
-- ============================================================================
create table if not exists public.country_briefings (
  country_key   text primary key,
  country_name  text not null,
  country_code  text not null,
  payload       jsonb not null,
  updated_at    timestamptz not null default now()
);

create index if not exists country_briefings_updated_at_idx
  on public.country_briefings (updated_at desc);

create index if not exists country_briefings_code_idx
  on public.country_briefings (country_code);

alter table public.country_briefings enable row level security;

drop trigger if exists country_briefings_touch_updated_at on public.country_briefings;
create trigger country_briefings_touch_updated_at
  before update on public.country_briefings
  for each row execute function public.meridian_touch_updated_at();


-- ============================================================================
-- 2. destination_atoms · 景点 / 餐厅原子库共享缓存（模块三）
-- ----------------------------------------------------------------------------
-- atom_key 形如：
--   attractions:<normalised destination>
--   restaurants:<destination>:<city>
-- kind 只允许 attraction / restaurant / mixed。
-- ============================================================================
create table if not exists public.destination_atoms (
  atom_key     text primary key,
  kind         text not null check (kind in ('attraction', 'restaurant', 'mixed')),
  destination  text not null,
  city         text,
  payload      jsonb not null,
  updated_at   timestamptz not null default now()
);

create index if not exists destination_atoms_updated_at_idx
  on public.destination_atoms (updated_at desc);

create index if not exists destination_atoms_kind_idx
  on public.destination_atoms (kind);

create index if not exists destination_atoms_destination_idx
  on public.destination_atoms (destination);

alter table public.destination_atoms enable row level security;

drop trigger if exists destination_atoms_touch_updated_at on public.destination_atoms;
create trigger destination_atoms_touch_updated_at
  before update on public.destination_atoms
  for each row execute function public.meridian_touch_updated_at();


-- ============================================================================
-- 3. trip_projects · 「我的行囊」行程项目（模块四，canonical）
-- ----------------------------------------------------------------------------
-- 每行 = 一个完整 Trip JSON；id 与 Trip.id 一致。
-- 服务端优先写这张表，失败时自动回退到旧表 public.trips。
-- ============================================================================
create table if not exists public.trip_projects (
  id          text primary key,
  data        jsonb not null,
  updated_at  timestamptz not null default now()
);

create index if not exists trip_projects_updated_at_idx
  on public.trip_projects (updated_at desc);

alter table public.trip_projects enable row level security;

drop trigger if exists trip_projects_touch_updated_at on public.trip_projects;
create trigger trip_projects_touch_updated_at
  before update on public.trip_projects
  for each row execute function public.meridian_touch_updated_at();


-- ============================================================================
-- 4. trips · 旧版行程表（向后兼容）
-- ----------------------------------------------------------------------------
-- 早期部署只有这张表；lib/server/trip-store.ts 会先试 trip_projects，
-- 再回退 trips。新部署可以保留，也可以在确认无旧数据后手动删除。
-- ============================================================================
create table if not exists public.trips (
  id          text primary key,
  data        jsonb not null,
  updated_at  timestamptz not null default now()
);

create index if not exists trips_updated_at_idx
  on public.trips (updated_at desc);

alter table public.trips enable row level security;

drop trigger if exists trips_touch_updated_at on public.trips;
create trigger trips_touch_updated_at
  before update on public.trips
  for each row execute function public.meridian_touch_updated_at();


-- ============================================================================
-- 5. RLS 开发 / 内测放行策略（重要，请按需选择）
-- ----------------------------------------------------------------------------
-- 当前应用全部走服务端 SUPABASE_SERVICE_ROLE_KEY：
--   service_role 天然绕过 RLS，因此上面的表默认即可读写，无需额外 policy。
--   这是最安全的默认值：anon key 即使泄露也无法直接读写这四张表。
--
-- 只有当你明确想让浏览器用 anon key 直连（本地调试 / 快速内测）时，才把下面
-- 每张表的 policy 取消注释。注意：这等于对任何持有 anon key 的人开放读写，
-- 公网生产环境不要开启；正式产品请改成基于 auth.uid() 的按用户隔离策略，
-- 例如：
--   using (auth.uid() = user_id) with check (auth.uid() = user_id)
--
-- ---------------------------------------------------------------------------
-- 【开发/内测放行 · 默认关闭】取消注释即可全表放行 anon + authenticated：
-- ---------------------------------------------------------------------------
-- drop policy if exists "meridian_dev_full_access" on public.country_briefings;
-- create policy "meridian_dev_full_access" on public.country_briefings
--   for all to anon, authenticated
--   using (true) with check (true);
--
-- drop policy if exists "meridian_dev_full_access" on public.destination_atoms;
-- create policy "meridian_dev_full_access" on public.destination_atoms
--   for all to anon, authenticated
--   using (true) with check (true);
--
-- drop policy if exists "meridian_dev_full_access" on public.trip_projects;
-- create policy "meridian_dev_full_access" on public.trip_projects
--   for all to anon, authenticated
--   using (true) with check (true);
--
-- drop policy if exists "meridian_dev_full_access" on public.trips;
-- create policy "meridian_dev_full_access" on public.trips
--   for all to anon, authenticated
--   using (true) with check (true);
-- ---------------------------------------------------------------------------


-- ============================================================================
-- 6. 一键验收查询
-- ----------------------------------------------------------------------------
-- 期望返回 4 行：country_briefings / destination_atoms / trip_projects / trips
-- ============================================================================
select table_name
from information_schema.tables
where table_schema = 'public'
  and table_name in (
    'country_briefings',
    'destination_atoms',
    'trip_projects',
    'trips'
  )
order by table_name;

-- Rate limit, daily cap and cache for the AI Edge Functions (PROJECT.md §6: Postgres + RLS, no Auth).
-- No personal data: callers are a daily-salted SHA-256 hash, never an IP or a name.
-- RLS is on and there is NO policy: the browser (anon key) can neither read nor write these tables.
-- Only the Edge Functions, with the service role, use them.

create table if not exists public.llm_calls (
  id bigint generated always as identity primary key,
  client_hash text not null,
  function_name text not null,
  created_at timestamptz not null default now()
);
create index if not exists llm_calls_client_time on public.llm_calls (client_hash, created_at);
create index if not exists llm_calls_time on public.llm_calls (created_at);
alter table public.llm_calls enable row level security;

create table if not exists public.llm_cache (
  key text primary key,
  payload jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.llm_cache enable row level security;

revoke all on public.llm_calls, public.llm_cache from anon, authenticated;
grant select, insert, update on public.llm_cache to service_role;
grant select, insert, delete on public.llm_calls to service_role;

-- Counts one AI call if the caller is under its hourly limit and the app under its daily cap.
-- Returns 'ok', 'client-limit' or 'daily-cap'. The lock makes parallel calls count one by one.
create or replace function public.try_consume_llm_call(
  p_client_hash text,
  p_function text,
  p_per_hour integer,
  p_per_day integer
) returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today integer;
  v_client integer;
begin
  perform pg_advisory_xact_lock(hashtext('llm_calls'));

  -- Keep the table small: nothing older than 2 days is needed.
  delete from llm_calls where created_at < now() - interval '2 days';

  select count(*) into v_today from llm_calls where created_at >= date_trunc('day', now());
  if v_today >= p_per_day then
    return 'daily-cap';
  end if;

  select count(*) into v_client
  from llm_calls
  where client_hash = p_client_hash and created_at >= now() - interval '1 hour';
  if v_client >= p_per_hour then
    return 'client-limit';
  end if;

  insert into llm_calls (client_hash, function_name) values (p_client_hash, p_function);
  return 'ok';
end;
$$;

revoke all on function public.try_consume_llm_call(text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.try_consume_llm_call(text, text, integer, integer) to service_role;

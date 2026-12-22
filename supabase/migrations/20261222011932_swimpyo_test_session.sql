-- Public demonstration only. A pair of tab-scoped keys controls one fictional shift.
create schema swimpyo_internal;
revoke all on schema swimpyo_internal from public, anon, authenticated;
grant usage on schema swimpyo_internal to anon;

create table swimpyo_internal.demo (
  worker_hash bytea primary key,
  manager_hash bytea unique,
  pairing text unique check (pairing ~ '^[0-9A-F]{10}$'),
  created_at timestamptz not null default now(),
  step integer not null default 1 check(step between 1 and 5),
  helper text check (helper in ('손현우','강민지')),
  start_min integer check (start_min between 0 and 59),
  end_min integer check (end_min between 1 and 60),
  check ((step >= 3) = (helper is not null)),
  check ((step = 5) = (start_min is not null and end_min is not null)),
  check (end_min > start_min)
);
create index demo_created on swimpyo_internal.demo(created_at);
alter table swimpyo_internal.demo enable row level security;
revoke all on swimpyo_internal.demo from public, anon, authenticated;
-- Deliberately no direct row access. The private function validates the scoped
-- capability and permitted transition, serializing changes to a single pair.
create function swimpyo_internal.run_demo(
  op text, ticket uuid, code text, expected integer, helper_name text, from_min integer, to_min integer
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  d swimpyo_internal.demo%rowtype;
  role_key bytea := pg_catalog.sha256(pg_catalog.convert_to(ticket::text,'UTF8'));
  worker boolean;
  clock_start timestamp := '2026-12-23 02:00'::timestamp;
begin
  -- Isolated anonymous demo. No application account or production records.
  if auth.uid() is not null or ticket is null or op is null then
    return '{"error":"invalid"}';
  end if;
  if op = 'start' then
    select * into d from swimpyo_internal.demo where worker_hash=role_key;
    if not found then
      perform pg_catalog.pg_advisory_xact_lock(7281424);
      if (select count(*) from swimpyo_internal.demo where created_at > now()-interval '1 hour') >= 500 then
        return '{"error":"busy"}';
      end if;
      insert into swimpyo_internal.demo(worker_hash,pairing)
        values(role_key,upper(substr(replace(gen_random_uuid()::text,'-',''),1,10)))
        on conflict (worker_hash) do nothing;
    end if;
  elsif op = 'join' then
    if code is null or code !~ '^[0-9A-F]{10}$' then return '{"error":"pair"}'; end if;
    select * into d from swimpyo_internal.demo where manager_hash=role_key;
    if not found then
      update swimpyo_internal.demo set manager_hash=role_key,pairing=null
        where pairing=code and manager_hash is null and worker_hash<>role_key
          and created_at>now()-interval '10 minutes';
      if not found then return '{"error":"pair"}'; end if;
    end if;
  end if;
  select * into d from swimpyo_internal.demo
    where (worker_hash=role_key or manager_hash=role_key) and created_at>now()-interval '1 hour'
    for update;
  if not found then return '{"error":"expired"}'; end if;
  worker := role_key=d.worker_hash;
  if op = 'leave' then
    if worker then
      delete from swimpyo_internal.demo where worker_hash=role_key;
    else
      update swimpyo_internal.demo set manager_hash=null,
        pairing=upper(substr(replace(gen_random_uuid()::text,'-',''),1,10)) where worker_hash=d.worker_hash;
    end if;
    return '{"left":true}';
  elsif op not in ('read','start','join') then
    if expected is distinct from d.step then return '{"error":"stale"}'; end if;
    if worker and op='request' and d.step=1 then
      d.step:=2;
    elsif not worker and op='assign' and d.step=2 and helper_name in ('손현우','강민지') then
      d.step:=3;
      d.helper:=helper_name;
    elsif worker and op='confirm' and d.step=3 then
      d.step:=4;
    elsif not worker and op='record' and d.step=4 and from_min>=0 and to_min<=60 and to_min>from_min then
      d.step:=5;
      d.start_min:=from_min;
      d.end_min:=to_min;
    else
      return '{"error":"invalid"}';
    end if;
    update swimpyo_internal.demo set step=d.step,helper=d.helper,start_min=d.start_min,end_min=d.end_min
      where worker_hash=d.worker_hash;
  end if;
  return jsonb_build_object(
    'status',(array['ready','requested','assigned','confirmed','done'])[d.step],
    'version',d.step,'support',d.helper,
    'start',to_char(clock_start+d.start_min*interval '1 minute','HH24:MI'),
    'end',to_char(clock_start+d.end_min*interval '1 minute','HH24:MI'),
    'minutes',d.end_min-d.start_min,
    'pair',case when worker and d.created_at>now()-interval '10 minutes' then d.pairing end,
    'connected',d.manager_hash is not null,
    'expiresAt',d.created_at+interval '1 hour'
  );
end
$$;
revoke all on function swimpyo_internal.run_demo from public, anon, authenticated;
grant execute on function swimpyo_internal.run_demo to anon;

create function public.swimpyo_demo(
  op text, ticket uuid, code text default null, expected integer default null,
  helper_name text default null, from_min integer default null, to_min integer default null
) returns jsonb language sql volatile security invoker set search_path='' as $$
  select swimpyo_internal.run_demo(op,ticket,code,expected,helper_name,from_min,to_min);
$$;
revoke all on function public.swimpyo_demo from public, anon, authenticated;
grant execute on function public.swimpyo_demo to anon;

create extension if not exists pg_cron;
select cron.schedule('swimpyo-expired-demo','*/15 * * * *',
  $purge$delete from swimpyo_internal.demo where created_at<=now()-interval '1 hour'$purge$);

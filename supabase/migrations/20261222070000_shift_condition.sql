-- Existing and unchecked fictional requests remain private. Only explicitly supplied demo fields are retained.
alter table swimpyo_internal.shift_case add column shared jsonb not null default '{}'::jsonb;

create or replace function swimpyo_internal.run_shift_change(payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  s swimpyo_internal.shift_case;
  actor text := payload->>'role';
  action text := payload->>'op';
  ticket text := payload->>'key';
  digest bytea;
  invite text := payload->>'code';
  chosen text := payload->>'name';
  candidates jsonb;
  job text := 'A선 컨테이너 검수';
  done boolean;
  info jsonb := payload->'shared';
  snapshot jsonb;
begin
  if action in ('request','join') then ticket := gen_random_uuid()::text; end if;
  digest := sha256(convert_to(ticket,'UTF8'));
  if action='request' and actor='worker' then
    perform pg_advisory_xact_lock(672220);
    if coalesce(payload->>'reason','') not in ('누적 업무 피로','휴식 필요','개인 사정')
       or (select count(*) from swimpyo_internal.shift_case where expires>now())>=500
    then return '{"error":"invalid"}'; end if;
    snapshot := jsonb_strip_nulls(jsonb_build_object(
      'status',case when info->'status'='"poor"'::jsonb then 'poor' end,
      'sleepMinutes',case when info->'sleepMinutes'='260'::jsonb then 260 end,
      'fatigue',case when info->'fatigue'='8'::jsonb then 8 end,
      'trend',case when info->'trend'='[3,3,2,3,2,2,1]'::jsonb then info->'trend' end,
      'note',case when jsonb_typeof(info->'note')='string' and length(btrim(info->>'note')) between 1 and 200
        then btrim(info->>'note') end));
    if info is not null and info is distinct from snapshot then return '{"error":"invalid"}'; end if;
    insert into swimpyo_internal.shift_case(worker,pair,reason,shared)
      values(digest,upper(left(replace(gen_random_uuid()::text,'-',''),12)),payload->>'reason',snapshot)
      returning * into s;
  elsif action='join' then
    update swimpyo_internal.shift_case set
      manager=case when actor='manager' then digest else manager end,
      pair=case when actor='manager' then null else pair end,
      standby=case when actor='standby' then digest else standby end,
      offer=case when actor='standby' then null else offer end
    where expires>now() and ((actor='manager' and pair=invite) or (actor='standby' and offer=invite))
    returning * into s;
    if not found then return '{"error":"code"}'; end if;
  else
    select * into s from swimpyo_internal.shift_case where expires>now() and
      ((actor='worker' and worker=digest) or (actor='manager' and manager=digest)
        or (actor='standby' and standby=digest)) for update;
    if not found then return '{"error":"expired"}'; end if;
  end if;

  if actor='manager' then
    select jsonb_agg(to_jsonb(c) order by blocked<>'',load,heavy,rest desc) into candidates
    from (select p.*,case when name=any(s.declined) then '거절'
      when status<>'대기' then status when not qualified then '자격 미충족'
      when rest<12 then '휴식 부족' when load>=80 or heavy>=3 then '업무 과중' else '' end blocked
      from (values ('손현우',18,0,32,'대기',true),('강민지',24,0,24,'대기',true),
        ('이도현',52,1,18,'대기',true),('박서윤',118,3,10,'대기',true),
        ('최준혁',8,0,20,'근무 중',true),('장윤호',10,0,26,'대기',false))
        p(name,load,heavy,rest,status,qualified)) c;
  end if;

  if action not in ('request','join','read') then
    if payload->'version' is distinct from to_jsonb(s.version) then return '{"error":"stale"}'; end if;
    if actor='manager' and action='offer' and s.stage='requested'
       and candidates @> jsonb_build_array(jsonb_build_object('name',chosen,'blocked','')) then
      s.helper:=chosen;
      s.offer:=upper(left(replace(gen_random_uuid()::text,'-',''),12));
      s.stage:='offered';
    elsif actor='standby' and action='accept' and s.stage='offered' then
      s.stage:='accepted';
    elsif s.stage='offered' and ((actor='standby' and action='decline') or
          (actor='manager' and action='withdraw')) then
      if action='decline' then s.declined:=array_append(s.declined,s.helper); end if;
      s.helper:=null; s.offer:=null; s.standby:=null; s.stage:='requested';
    elsif actor='manager' and action='finalize' and s.stage='accepted' then
      s.stage:='final';
    elsif actor='worker' and action='cancel' and s.stage='requested' then
      s.stage:='cancelled'; s.pair:=null;
    else return '{"error":"invalid"}';
    end if;
    update swimpyo_internal.shift_case set stage=s.stage,version=s.version+1,helper=s.helper,
      shared=case when s.stage in ('cancelled','final') then '{}'::jsonb else s.shared end,
      declined=s.declined,offer=s.offer,pair=s.pair,standby=s.standby where worker=s.worker returning * into s;
  end if;
  done:=s.stage='final';
  return jsonb_strip_nulls(jsonb_build_object('key',case when s.standby is not null or actor<>'standby' then ticket end,
    'shared',case when actor in ('worker','manager') and s.shared<>'{}'::jsonb then s.shared end,
    'consecutiveHigh',case when actor='manager' then 3 end,
    'version',s.version,'stage',s.stage,'name',s.helper,'assigned',case when done then s.helper else '김민수' end,
    'slot',jsonb_build_object('date','2026-12-22','start','20:00','end','08:00','grade',4,'job',job),
    'roster',jsonb_build_array(jsonb_build_object('name','김민수','duty',case when done then '휴무' else job end))
      || case when s.helper is null then '[]'::jsonb else jsonb_build_array(jsonb_build_object(
        'name',s.helper,'duty',case when done then job else '대기' end)) end
      || '[{"name":"한태경","duty":"B선 검수"},{"name":"유은수","duty":"서류 대조"}]'::jsonb)
    || case actor when 'manager' then jsonb_build_object('reason',s.reason,'candidates',candidates,
      'offer',s.offer,'declined',s.declined) when 'worker' then jsonb_build_object('reason',s.reason,'pair',s.pair)
      else '{}'::jsonb end);
end
$$;
revoke all on function swimpyo_internal.run_shift_change(jsonb) from public,anon,authenticated;
grant execute on function swimpyo_internal.run_shift_change(jsonb) to anon;

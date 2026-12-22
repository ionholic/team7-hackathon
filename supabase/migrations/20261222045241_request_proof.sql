create table swimpyo_internal.request_proof (
 worker bytea primary key, manager bytea unique, pair text unique,
 kind text not null check(kind in ('shift','correction')),
 details jsonb, photo text, decision text, note text,
 expires timestamptz not null default now()+interval '1 hour'
);
alter table swimpyo_internal.request_proof enable row level security;
revoke all on swimpyo_internal.request_proof from public,anon,authenticated;

create function swimpyo_internal.handle_request_proof(payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 act text:=payload->>'op';
 token text:=payload->>'key';
 k bytea:=sha256(convert_to(token,'UTF8'));
 doc text:=payload->>'photo';
 d jsonb:=payload->'details';
 r swimpyo_internal.request_proof;
 result jsonb;
begin
 if act in ('correction','shift') then
   if doc is not null and (length(doc) not between 100 and 800000 or
     doc not like '/9j/%' or doc ~ '[^a-zA-Z0-9+/=]' or length(doc)%4<>0)
     then return '{"error":"image"}'; end if;
   perform pg_advisory_xact_lock(672225);
   if (select count(*) from swimpyo_internal.request_proof where expires>now())>=200
     then return '{"error":"busy"}'; end if;
   if act='shift' then
     if doc is null then return '{"error":"image"}'; end if;
     result:=swimpyo_internal.run_shift_change(jsonb_build_object('role','worker','op','request',
       'reason',payload->>'reason') || case when payload?'shared' then jsonb_build_object('shared',payload->'shared') else '{}'::jsonb end);
     if result?'error' then return result; end if;
     insert into swimpyo_internal.request_proof(worker,kind,photo)
       values(sha256(convert_to(result->>'key','UTF8')),'shift',doc);
     return result;
   end if;
   if coalesce(d->>'date','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
     or coalesce(d->>'field','') not in ('끝난 시각','작업 강도','휴게')
     or coalesce(d->>'reason','') not in ('현장 일지와 달라요','대기 시간이 섞였어요','날씨·재확인으로 길어졌어요','기타')
     or coalesce(d->>'value','') !~ '^([0-9]{4}-[0-9]{2}-[0-9]{2}T[0-2][0-9]:[0-5][0-9]|[1-5]점|정상|지연|누락)$'
     then return '{"error":"invalid"}'; end if;
   token:=gen_random_uuid()::text;
   insert into swimpyo_internal.request_proof(worker,pair,kind,details,photo)
   values(sha256(convert_to(token,'UTF8')),upper(left(replace(gen_random_uuid()::text,'-',''),12)),
     'correction',jsonb_build_object('date',d->>'date','field',d->>'field','reason',d->>'reason','value',d->>'value'),doc)
     returning * into r;
   return jsonb_build_object('key',token,'pair',r.pair);
 elsif act='shift_read' then
   select p.photo into doc from swimpyo_internal.shift_case s
     left join swimpyo_internal.request_proof p on p.worker=s.worker and p.kind='shift' and p.expires>now()
     where s.manager=k and s.expires>now() and s.stage in ('requested','offered','accepted');
   if not found then return '{"error":"expired"}'; end if;
   return jsonb_build_object('photo',doc);
 elsif act='join' then
   token:=gen_random_uuid()::text;
   update swimpyo_internal.request_proof set manager=sha256(convert_to(token,'UTF8')),pair=null
    where pair=payload->>'code' and kind='correction' and expires>now() returning * into r;
   if not found then return '{"error":"code"}'; end if;
 elsif act='status' then
   select * into r from swimpyo_internal.request_proof where worker=k and kind='correction' and expires>now();
   if not found then return '{"error":"expired"}'; end if;
   return jsonb_build_object('decision',r.decision,'note',r.note,'pair',r.pair);
 elsif act in ('read','review') then
   select * into r from swimpyo_internal.request_proof where manager=k and kind='correction' and expires>now() for update;
   if not found then return '{"error":"expired"}'; end if;
   if act='review' then
     if r.decision in ('승인','반려') or coalesce(payload->>'decision','') not in ('보류','승인','반려')
       or length(btrim(coalesce(payload->>'note',''))) not between 1 and 160 then return '{"error":"invalid"}'; end if;
     update swimpyo_internal.request_proof set decision=payload->>'decision',note=btrim(payload->>'note'),
       photo=case when payload->>'decision'='보류' then photo end where worker=r.worker returning * into r;
   end if;
 else return '{"error":"invalid"}'; end if;
 return jsonb_build_object('key',token,'details',r.details,'photo',r.photo,'decision',r.decision,'note',r.note,'expires',r.expires);
end
$$;
revoke all on function swimpyo_internal.handle_request_proof(jsonb) from public,anon,authenticated;
grant execute on function swimpyo_internal.handle_request_proof(jsonb) to anon;
create function public.swimpyo_request_proof(payload jsonb) returns jsonb
language sql volatile security invoker set search_path='' as $$
 select swimpyo_internal.handle_request_proof(payload);
$$;
revoke all on function public.swimpyo_request_proof(jsonb) from public,anon,authenticated;
grant execute on function public.swimpyo_request_proof(jsonb) to anon;
select cron.schedule('swimpyo-expired-proof','*/10 * * * *',
 $purge$delete from swimpyo_internal.request_proof p where expires<=now() or
 (kind='shift' and not exists(select from swimpyo_internal.shift_case s where s.worker=p.worker and s.stage not in ('final','cancelled')))$purge$);

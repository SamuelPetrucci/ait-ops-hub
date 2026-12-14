-- Execute only against the disposable baseline, after both Sales Desk migrations.
do $$
declare
  one jsonb;
  two jsonb;
  r record;
  i uuid;
begin
  assert (select notes from applications where id=1)='must not change';
  assert not (select relrowsecurity from pg_class where oid='public.applications'::regclass);
  assert not has_table_privilege('anon','public.interactions','SELECT');
  assert not has_function_privilege('authenticated','public.ops_ingest_interaction(jsonb)','EXECUTE');
  assert has_function_privilege('service_role','public.ops_ingest_interaction(jsonb)','EXECUTE');
  insert into prospects(company,stage) values ('Old sent','sent'),('Old lost','lost'),('Old DNC','do_not_contact');
  assert (select status from prospects where company='Old sent')='contacted';
  assert (select status from prospects where company='Old lost')='closed_lost';
  assert (select status from prospects where company='Old DNC')='not_interested';

  select ops_ingest_interaction('{"event_id":"sample:one","occurred_at":"2026-12-14T17:30:00-05:00","actor":"Test · Chat","channel":"email","direction":"outbound","prospect":{"company":"Example Builder","website":"https://www.example.com","segment":"builder"},"subject":"Example","content":"Full test body"}') into one;
  select ops_ingest_interaction('{"event_id":"sample:one","occurred_at":"2026-12-14T17:30:00-05:00","actor":"Test · Chat","channel":"email","direction":"outbound","prospect":{"company":"Example Builder"},"content":"Same event"}') into two;
  i := (one->>'prospect_id')::uuid;
  assert one->>'duplicate'='false' and two->>'duplicate'='true';
  assert one->>'interaction_id'=two->>'interaction_id';
  select * into r from prospects where id=i;
  assert r.status='contacted' and r.next_follow_up_due='2026-12-17';
  assert (select count(*) from interactions where prospect_id=i and channel='email')=1;
  assert (select count(*) from interactions where prospect_id=i and channel='status')=1;
  assert (select content from interactions where id=(one->>'interaction_id')::uuid)='Full test body';

  select ops_ingest_interaction('{"event_id":"sample:note","occurred_at":"2026-12-15T10:00:00-05:00","actor":"Test · Chat","channel":"note","direction":"internal","prospect":{"company":"Alias","website":"https://example.com"},"content":"DM drafted"}') into two;
  assert two->>'prospect_id'=one->>'prospect_id';
  assert (select last_contact_at from prospects where id=i)='2026-12-14 22:30:00+00';

  select ops_ingest_interaction('{"event_id":"sample:old","occurred_at":"2026-12-10T22:00:00-05:00","actor":"Test · Chat","channel":"email","direction":"outbound","prospect":{"company":"Example Builder"},"content":"Historical body","status":"closed_lost","next_follow_up_due":"2026-12-13"}') into two;
  assert (select next_follow_up_due from prospects where id=i)='2026-12-17';
  assert (select status from prospects where id=i)='contacted';

  perform ops_update_sales_prospect(i,'status','interested');
  assert (select status from prospects where id=i)='interested';
  assert (select count(*) from interactions where prospect_id=i and channel='status')=2;
  perform ops_update_sales_prospect(i,'schedule',(current_date+5)::text);
  perform ops_update_sales_prospect(i,'snooze','3');
  assert (select next_follow_up_due from prospects where id=i)=current_date+8;
  perform ops_update_sales_prospect(i,'done');
  assert (select next_follow_up_due is null from prospects where id=i);

  insert into outreach_messages(prospect_id,subject,body,channel,status,sent_at)
    values(i,'Legacy outreach','Full legacy text','email','approved',null);
  assert (select count(*) from interactions where prospect_id=i and actor='Ops Hub · legacy outreach')=0;
  update outreach_messages set status='sent',sent_at='2026-12-22T10:00:00-05:00' where prospect_id=i;
  update outreach_messages set subject='Renamed' where prospect_id=i;
  assert (select count(*) from interactions where prospect_id=i and actor='Ops Hub · legacy outreach' and content='Full legacy text')=1;
  assert (select next_follow_up_due from prospects where id=i)='2026-12-25';

  insert into prospects(company,website) values ('Duplicate name','https://other.example'),('Domain duplicate','https://website.example');
  begin
    perform ops_ingest_interaction('{"event_id":"sample:conflict","occurred_at":"2026-12-15T10:00:00-05:00","actor":"Test · Chat","channel":"note","direction":"internal","prospect":{"company":"Duplicate name","website":"https://website.example"},"content":"Must not appear"}');
    raise exception 'Expected a name/domain conflict';
  exception when too_many_rows then null;
  end;
  assert not exists(select 1 from interactions where dedupe_key='ingest:sample:conflict');
end $$;

set role authenticated;
do $$ begin assert (select count(*) from interactions)=0; end $$;
set test.is_owner = 'yes';
do $$ begin assert (select count(*) from interactions)>0; end $$;
reset role;

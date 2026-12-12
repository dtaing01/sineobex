-- Module 2: a patient's alerts (phase 6 design 4.4, 6.2). An alert is a short line a team keeps on a
-- chart, a safety, clinical or other concern, made on the phone and synced. It is never edited: when
-- it no longer holds it is ended, once, with a reason, and stays in the chart's history. The banners
-- read the active ones (chartBanners, design 5.5).

set search_path = sineobex, public, extensions;

-- The shape of a flag change (0024): created once, changed only by one mark, never deleted. A merge
-- moves nothing: an alert keeps the patient it was stored with, and a chart reads its group's (D27).
-- Alerts are in no team index (D40): a phone holds them only with a chart.
create table sineobex.patient_alerts (
  id                uuid primary key,               -- made on the phone
  team_id           uuid not null references sineobex.teams (id),
  patient_id        uuid not null,
  kind              text not null check (kind in ('safety', 'clinical', 'other')),
  -- Patient detail: never in audit details, logs, notices or pushes (design 9). Counted in code
  -- points, as the phone counts it (sync-values.json).
  text              text not null check (length(btrim(text)) between 1 and 200),
  -- Read as a sensitive note is (patientAlertShown, design 5.5). Always sent: no default, so a
  -- writer that left it out is refused rather than showing the alert to every reader.
  sensitive         boolean not null,
  status            text not null default 'active' check (status in ('active', 'ended')),
  end_reason        text check (end_reason is null or length(btrim(end_reason)) between 3 and 300),
  ended_by          uuid references sineobex.users (id),
  ended_at          timestamptz,
  author_user_id    uuid not null references sineobex.users (id),
  recorded_at       timestamptz not null,           -- clock-corrected device time, as an allergy's (D35)
  clock_verified    boolean not null default false,
  created_device_id uuid,
  change_id         uuid,                           -- the sync change that carried it
  approved_by       uuid references sineobex.users (id),   -- the Program Admin who accepted it from review
  -- The bookkeeping of a record with one field a phone may set, ended, as on flag changes.
  version           integer not null default 1,
  field_versions    jsonb not null default '{}',
  field_meta        jsonb not null default '{}',
  received_at       timestamptz not null default now(),   -- server receipt
  updated_at        timestamptz not null default now(),
  created_at        timestamptz not null default now(),
  constraint patient_alerts_team_id_key unique (team_id, id),
  foreign key (team_id, patient_id) references sineobex.patients (team_id, id),
  foreign key (team_id, created_device_id) references sineobex.devices (team_id, id),
  -- Why, who and when go with the end, all three or none.
  constraint patient_alerts_end_with_status check (
    num_nulls(end_reason, ended_by, ended_at) = case when status = 'ended' then 0 else 3 end)
);
-- A chart reads its group's alerts, the active ones for its banners.
create index patient_alerts_patient on sineobex.patient_alerts (team_id, patient_id, status);
create trigger patient_alerts_touch before update on sineobex.patient_alerts
  for each row execute function sineobex.touch_updated_at();

-- The one update an alert takes is its end: from active to ended, with why, who and when, and its
-- bookkeeping, the version one step on. Every other column stays as it was written, its text and
-- whether it is sensitive among them, and a column a later migration adds until that migration says
-- otherwise; the touch trigger keeps the time of last change. The sync rule answers a second end
-- (set_once); this holds it for every writer, the owner too. Class 23, as 0024's guard, so a push
-- stores it as a rejection and its queue goes on (D42). Each refusal names its own constraint.
create function sineobex.guard_patient_alert_end() returns trigger
language plpgsql as $$
declare
  v_kept text;
begin
  if old.status = 'ended' then
    raise exception 'an alert is ended once'
      using errcode = 'check_violation', constraint = 'patient_alerts_ended_once';
  end if;
  select n.key into v_kept from jsonb_each(to_jsonb(new)) n
  where n.key <> all (array['status', 'end_reason', 'ended_by', 'ended_at', 'version', 'field_versions',
                            'field_meta', 'updated_at'])
    and n.value is distinct from to_jsonb(old) -> n.key
  order by n.key limit 1;
  if v_kept is not null then
    raise exception 'an alert keeps its %', v_kept
      using errcode = 'check_violation', constraint = 'patient_alerts_keeps_' || v_kept;
  end if;
  if new.status is distinct from 'ended' then
    raise exception 'an alert changes only by its end'
      using errcode = 'check_violation', constraint = 'patient_alerts_only_the_end';
  end if;
  if new.version is distinct from old.version + 1 then
    raise exception 'the end moves an alert''s version one step'
      using errcode = 'check_violation', constraint = 'patient_alerts_end_version';
  end if;
  -- The end's bookkeeping, as the sync write makes it (records.ts bookkeeping): its field at version
  -- 1 beside the others, and its meta beside the rest, naming who ended it, as 0024's mark.
  if new.field_versions is distinct from old.field_versions || '{"ended": 1}'::jsonb
     or new.field_meta is distinct from old.field_meta || jsonb_build_object('ended', new.field_meta -> 'ended')
     or new.field_meta -> 'ended' ->> 'by' is distinct from new.ended_by::text then
    raise exception 'the end writes its bookkeeping'
      using errcode = 'check_violation', constraint = 'patient_alerts_end_bookkeeping';
  end if;
  return new;
end $$;

create trigger patient_alerts_one_end before update on sineobex.patient_alerts
  for each row execute function sineobex.guard_patient_alert_end();

-- Row-level security, second line.
alter table sineobex.patient_alerts enable row level security;
create policy patient_alerts_team on sineobex.patient_alerts
  using (team_id = sineobex.current_team_id() or sineobex.is_platform_scope())
  with check (team_id = sineobex.current_team_id() or sineobex.is_platform_scope());

-- An alert that no longer holds is ended and stays in the chart's history.
revoke delete on sineobex.patient_alerts from sineobex_app;

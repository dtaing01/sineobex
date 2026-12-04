-- Module 4 and 5: an encounter's orders (phase 6 design 4.3, 6.1). An order is one row per item given
-- or test done, made on the phone and synced; it moves stock through its dispense (0028). There is
-- no edit: a wrong quantity is a void and a new order, so the void is the only change an order
-- takes. An order is outside every note's content hash, so it never changes what was signed (D57).

set search_path = sineobex, public, extensions;

-- A list of one dimension (none when empty), with no null and nothing twice. A check can't hold a
-- subquery, so an order's lists are held through this. It answers for an array of any shape and
-- raises nothing, so a list of another shape is a check's refusal (class 23), never an error that
-- would stop a phone's queue.
create function sineobex.is_distinct_list(p_values anyarray) returns boolean
language sql immutable parallel safe as $$
  select (cardinality(p_values) = 0 or array_ndims(p_values) = 1)
     and (select count(distinct v) = count(*) from unnest(p_values) as u(v))
$$;

-- The shape of a flag change (0024): created once, changed only by one mark, never deleted.
create table sineobex.encounter_orders (
  id                    uuid primary key,             -- made on the phone
  team_id               uuid not null references sineobex.teams (id),
  -- The patient is the encounter's (a visit may have none), so there is no patient_id here and no
  -- CHART_TABLES row: a chart reads its orders through its visits.
  encounter_id          uuid not null,
  -- The item and the version the phone held; the API reads its marks at both (design 5.1).
  item_id               uuid not null,
  item_version          integer not null check (item_version >= 1),
  quantity              integer not null check (quantity between 1 and 999),   -- in the item's unit
  location_id           uuid,                         -- the bag it came from; null is team stock
  outing_id             uuid,                         -- the outing the phone chose, when the team holds it
  source                text not null check (source in ('manual', 'bundle', 'mapping')),
  -- Where a suggested line came from; one that is no bundle or field map of the team is stored null.
  bundle_id             uuid,
  bundle_version        integer check (bundle_version >= 1),
  map_id                uuid,
  note_id               uuid,                         -- the note a mapping fired on
  -- Patient details: never in audit details, logs, notices or pushes (design 9).
  lab_result            text check (lab_result is null or length(btrim(lab_result)) between 1 and 120),
  lot                   text check (lot is null or length(btrim(lot)) between 1 and 40),
  expiry                date,
  override_allergy_ids  uuid[] check (override_allergy_ids is null or (
                          cardinality(override_allergy_ids) between 1 and 30
                          and sineobex.is_distinct_list(override_allergy_ids))),
  override_reason       text check (override_reason is null or length(btrim(override_reason)) between 3 and 300),
  -- Worked out by the server before the insert and written with it, never changed (the guard): a
  -- flag set later would be refused, and every flagged order stored as a server fault.
  review_flags          text[] not null default '{}' check (
                          sineobex.is_distinct_list(review_flags)
                          and review_flags <@ array['allergy_unchecked', 'needs_medical_credential',
                                                    'needs_ordering_credential']),
  void_reason           text check (void_reason is null or length(btrim(void_reason)) between 3 and 300),
  voided_by             uuid references sineobex.users (id),
  voided_at             timestamptz,
  -- The order's own time (corrected when the clock is verified, else the phone's), never later than
  -- the server received it.
  ordered_at            timestamptz not null,
  author_user_id        uuid not null references sineobex.users (id),
  clock_verified        boolean not null default false,
  created_device_id     uuid,
  change_id             uuid,                         -- the sync change that carried it
  approved_by           uuid references sineobex.users (id),   -- the Program Admin who accepted it from review
  -- The bookkeeping of a record with one field a phone may set, voided, as on flag changes.
  version               integer not null default 1,
  field_versions        jsonb not null default '{}',
  field_meta            jsonb not null default '{}',
  received_at           timestamptz not null default now(),   -- server receipt
  updated_at            timestamptz not null default now(),
  created_at            timestamptz not null default now(),
  constraint encounter_orders_team_id_key unique (team_id, id),
  -- An order with its item: a dispense or a void names its order by it, so it moves the order's item.
  constraint encounter_orders_team_id_id_item_id_key unique (team_id, id, item_id),
  foreign key (team_id, encounter_id) references sineobex.encounters (team_id, id),
  -- Composite, as every key to a preset is (0023): the item, the bag, the bundle and the map are the
  -- team's own, and their kinds are the sync rule's to check before the insert (design 6.1).
  foreign key (team_id, item_id) references sineobex.team_presets (team_id, id),
  foreign key (team_id, location_id) references sineobex.team_presets (team_id, id),
  foreign key (team_id, bundle_id) references sineobex.team_presets (team_id, id),
  foreign key (team_id, map_id) references sineobex.team_presets (team_id, id),
  foreign key (team_id, outing_id) references sineobex.bag_outings (team_id, id),
  -- A mapped line's note is one of its own visit (0018's key), which the sync rule checks first.
  foreign key (team_id, encounter_id, note_id) references sineobex.encounter_notes (team_id, encounter_id, id),
  foreign key (team_id, created_device_id) references sineobex.devices (team_id, id),
  -- A bundle the server doesn't know is stored null with its version (6.1).
  constraint encounter_orders_bundle_with_version check ((bundle_id is null) = (bundle_version is null)),
  -- A map names the note it fired on. A note outlives a map the server doesn't know, which is stored
  -- null with the line kept (6.1), so the line is still read as its note is (5.1).
  constraint encounter_orders_note_with_map check (map_id is null or note_id is not null),
  constraint encounter_orders_override_with_reason check ((override_allergy_ids is null) = (override_reason is null)),
  -- Why, who and when go with the void, all three or none.
  constraint encounter_orders_void_with_reason check (num_nulls(void_reason, voided_by, voided_at) in (0, 3)),
  constraint encounter_orders_not_after_receipt check (ordered_at <= received_at)
);
-- A visit's orders, in the order they were given.
create index encounter_orders_encounter on sineobex.encounter_orders (team_id, encounter_id, ordered_at, id);
create trigger encounter_orders_touch before update on sineobex.encounter_orders
  for each row execute function sineobex.touch_updated_at();

-- The one update an order takes is its void: why, who and when, and its bookkeeping, the version one
-- step on. Every other column stays as it was written, the review flags among them, and a column a
-- later migration adds until that migration says otherwise; the touch trigger keeps the time of last
-- change. The sync rule answers a second void (set_once); this holds it for every writer, the owner
-- too. Class 23, as 0024's guard, so a push stores it as a rejection and its queue goes on (D42).
create function sineobex.guard_order_void() returns trigger
language plpgsql as $$
declare
  v_kept text;
begin
  if old.voided_at is not null then
    raise exception 'an order is voided once'
      using errcode = 'check_violation', constraint = 'encounter_orders_voided_once';
  end if;
  select n.key into v_kept from jsonb_each(to_jsonb(new)) n
  where n.key <> all (array['void_reason', 'voided_by', 'voided_at', 'version', 'field_versions', 'field_meta',
                            'updated_at'])
    and n.value is distinct from to_jsonb(old) -> n.key
  order by n.key limit 1;
  if v_kept is not null then
    raise exception 'an order keeps its %', v_kept
      using errcode = 'check_violation', constraint = 'encounter_orders_keeps_' || v_kept;
  end if;
  if new.voided_at is null then
    raise exception 'an order changes only by its void'
      using errcode = 'check_violation', constraint = 'encounter_orders_only_the_void';
  end if;
  if new.version is distinct from old.version + 1 then
    raise exception 'the void moves an order''s version one step'
      using errcode = 'check_violation', constraint = 'encounter_orders_void_version';
  end if;
  -- The void's bookkeeping, as the sync write makes it (records.ts bookkeeping): its field at version
  -- 1 beside the others, and its meta beside the rest, naming who voided it, as 0024's mark.
  if new.field_versions is distinct from old.field_versions || '{"voided": 1}'::jsonb
     or new.field_meta is distinct from old.field_meta || jsonb_build_object('voided', new.field_meta -> 'voided')
     or new.field_meta -> 'voided' ->> 'by' is distinct from new.voided_by::text then
    raise exception 'the void writes its bookkeeping'
      using errcode = 'check_violation', constraint = 'encounter_orders_void_bookkeeping';
  end if;
  return new;
end $$;

create trigger encounter_orders_one_void before update on sineobex.encounter_orders
  for each row execute function sineobex.guard_order_void();

-- Row-level security, second line.
alter table sineobex.encounter_orders enable row level security;
create policy encounter_orders_team on sineobex.encounter_orders
  using (team_id = sineobex.current_team_id() or sineobex.is_platform_scope())
  with check (team_id = sineobex.current_team_id() or sineobex.is_platform_scope());

-- A mistake is voided and stays in the visit's record.
revoke delete on sineobex.encounter_orders from sineobex_app;

-- A dispense or a void moves stock for an order of its own team, and the order's item (0028 names
-- the order; the table is this migration's). Valid at once: no movement was written before.
alter table sineobex.stock_movements
  add foreign key (team_id, order_id, item_id) references sineobex.encounter_orders (team_id, id, item_id);

-- What the movement writer writes for an order and for a late one, held for every writer, the owner
-- too (5.2): a dispense takes its order's quantity away at its order's bag, and a void gives the same
-- back there once the order is voided. An order with no bag is given from the team's stock location,
-- which the writer makes in the movement's own transaction (ensureLocation, 4.1), so it is there
-- when this reads it. A count's absorbing row names a dispense or a void of its own line (0028's
-- key) and moves its opposite. Here, since it reads the orders. Each read names the movement's team
-- (D146): a row of another team is found nowhere and its key refuses it. Class 23, each refusal
-- naming its own constraint, so a push stores it as a rejection and its queue goes on (D42).
create function sineobex.guard_stock_movement() returns trigger
language plpgsql as $$
declare
  v_order record;
  v_absorbed record;
begin
  if new.reason in ('dispense', 'void') then
    select o.location_id, o.quantity, o.voided_at into v_order from sineobex.encounter_orders o
    where o.team_id = new.team_id and o.id = new.order_id;
    if found then
      if (case when v_order.location_id is null
               then not exists (select 1 from sineobex.stock_locations l
                                where l.team_id = new.team_id and l.id = new.location_id and l.kind = 'team_stock')
               else new.location_id <> v_order.location_id end) then
        raise exception 'a movement for an order is at the order''s bag, or team stock for none'
          using errcode = 'check_violation', constraint = 'stock_movements_order_location';
      end if;
      if new.quantity <> (case new.reason when 'dispense' then -v_order.quantity else v_order.quantity end) then
        raise exception 'a movement for an order moves the order''s quantity'
          using errcode = 'check_violation', constraint = 'stock_movements_order_quantity';
      end if;
      if new.reason = 'void' and v_order.voided_at is null then
        raise exception 'a void moves stock for a voided order'
          using errcode = 'check_violation', constraint = 'stock_movements_void_of_voided_order';
      end if;
    end if;
  elsif new.reason = 'count_absorbed' then
    select m.reason, m.quantity into v_absorbed from sineobex.stock_movements m
    where m.team_id = new.team_id and m.id = new.absorbs_movement_id;
    if found then
      if v_absorbed.reason not in ('dispense', 'void') then
        raise exception 'a count absorbs a dispense or a void'
          using errcode = 'check_violation', constraint = 'stock_movements_absorbs_order_movement';
      end if;
      if new.quantity <> -v_absorbed.quantity then
        raise exception 'a count absorbs a movement by its opposite'
          using errcode = 'check_violation', constraint = 'stock_movements_absorbs_opposite';
      end if;
    end if;
  end if;
  return new;
end $$;

create trigger stock_movements_tied before insert on sineobex.stock_movements
  for each row execute function sineobex.guard_stock_movement();

-- The body of 0026 with this phase's two entities, so the review queue can name the patient of a held
-- order, void, alert or end. Every read names the transaction's team (D146), the new ones included.
-- An order's patient is its visit's: a create names its visit in its value, and a void, whose value
-- is a reason, is read through the order or its held create. An alert names its patient, as an
-- allergy does. The function is plpgsql, so the alert's table (0030) is read only when asked.
create or replace function sineobex.patient_of_change(p_entity text, p_record uuid, p_value jsonb) returns uuid
language plpgsql stable as $$
declare
  v_team uuid := sineobex.current_team_id();
  v_patient uuid;
  v_problem uuid;
  v_note uuid;
  v_encounter uuid;
  v_held_create text;
begin
  if p_entity = 'patient' then
    return p_record;
  elsif p_entity = 'patient_alias' then
    select a.patient_id into v_patient from sineobex.patient_aliases a
    where a.team_id = v_team and a.id = p_record;
  elsif p_entity = 'patient_allergy' then
    select a.patient_id into v_patient from sineobex.patient_allergies a
    where a.team_id = v_team and a.id = p_record;
    v_held_create := 'patient_allergy';
  elsif p_entity = 'patient_consent' then
    select c.patient_id into v_patient from sineobex.patient_consents c
    where c.team_id = v_team and c.id = p_record;
  elsif p_entity = 'problem' then
    select pr.patient_id into v_patient from sineobex.problems pr
    where pr.team_id = v_team and pr.id = p_record;
  elsif p_entity = 'id_link' then
    select l.patient_id into v_patient from sineobex.patient_id_links l
    where l.team_id = v_team and l.id = p_record;
  elsif p_entity = 'referral' then
    select r.patient_id into v_patient from sineobex.referrals r
    where r.team_id = v_team and r.id = p_record;
    v_held_create := 'referral';
  elsif p_entity = 'patient_flag_change' then
    select f.patient_id into v_patient from sineobex.patient_flag_changes f
    where f.team_id = v_team and f.id = p_record;
    v_held_create := 'patient_flag_change';
  elsif p_entity = 'patient_alert' then
    select a.patient_id into v_patient from sineobex.patient_alerts a
    where a.team_id = v_team and a.id = p_record;
    v_held_create := 'patient_alert';
  elsif p_entity = 'problem_note' then
    v_problem := coalesce(
      (select n.problem_id from sineobex.problem_notes n where n.team_id = v_team and n.id = p_record),
      sineobex.as_uuid(p_value ->> 'problemId'));
    return coalesce(
      (select pr.patient_id from sineobex.problems pr where pr.team_id = v_team and pr.id = v_problem),
      (select sineobex.as_uuid(c.value ->> 'patientId') from sineobex.quarantine_items c
       where c.team_id = v_team and c.entity = 'problem' and c.op = 'create' and c.record_id = v_problem
       order by c.received_at desc limit 1));
  elsif p_entity in ('encounter', 'encounter_note', 'note_signoff', 'note_correction', 'note_addendum',
                     'encounter_order') then
    if p_entity = 'encounter' then
      v_encounter := p_record;
    elsif p_entity = 'note_addendum' then
      v_encounter := sineobex.as_uuid(p_value ->> 'encounterId');
    elsif p_entity = 'encounter_order' then
      v_encounter := coalesce(
        (select o.encounter_id from sineobex.encounter_orders o where o.team_id = v_team and o.id = p_record),
        sineobex.as_uuid(p_value ->> 'encounterId'),
        (select sineobex.as_uuid(c.value ->> 'encounterId') from sineobex.quarantine_items c
         where c.team_id = v_team and c.entity = 'encounter_order' and c.op = 'create' and c.record_id = p_record
         order by c.received_at desc limit 1));
    else
      v_note := case when p_entity = 'encounter_note' then p_record
                     else sineobex.as_uuid(p_value ->> 'noteId') end;
      v_encounter := coalesce(
        (select n.encounter_id from sineobex.encounter_notes n where n.team_id = v_team and n.id = v_note),
        (select sineobex.as_uuid(c.value ->> 'encounterId') from sineobex.quarantine_items c
         where c.team_id = v_team and c.entity = 'encounter_note' and c.op = 'create' and c.record_id = v_note
         order by c.received_at desc limit 1));
    end if;
    v_patient := coalesce(
      (select e.patient_id from sineobex.encounters e where e.team_id = v_team and e.id = v_encounter),
      (select sineobex.as_uuid(c.value ->> 'patientId') from sineobex.quarantine_items c
       where c.team_id = v_team and c.entity = 'encounter' and c.op = 'create' and c.record_id = v_encounter
       order by c.received_at desc limit 1));
  end if;
  -- An allergy, a referral, a flag change or an alert marked entered in error or ended while its
  -- create is held too: the mark's value is a reason and no patient, so the held create names it.
  -- After the value's own patient, so every answer the function gave before stays the same.
  if v_held_create is not null and v_patient is null and sineobex.as_uuid(p_value ->> 'patientId') is null then
    select sineobex.as_uuid(c.value ->> 'patientId') into v_patient from sineobex.quarantine_items c
    where c.team_id = v_team and c.entity = v_held_create and c.op = 'create' and c.record_id = p_record
    order by c.received_at desc limit 1;
  end if;
  -- A scalar value (a set) has no keys; ->> answers null rather than failing.
  return coalesce(v_patient, sineobex.as_uuid(p_value ->> 'patientId'));
end $$;

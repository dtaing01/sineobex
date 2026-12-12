-- Module 4: the stock ledger (phase 6 design 4.2, 5.2). Stock is the sum of its movements, so two
-- phones giving from one bag offline both count, in either order. A movement is written once and
-- never changed: the supply log is this table, and a correction is a movement of its own. Each
-- location's balance of each item is kept beside it by the insert trigger, and a stock alert is
-- opened once of a kind and closed once.

set search_path = sineobex, public, extensions;

create table sineobex.stock_movements (
  id                   uuid primary key default gen_random_uuid(),
  team_id              uuid not null references sineobex.teams (id),
  location_id          uuid not null,
  item_id              uuid not null,                -- an item preset, which the API checks
  -- Signed. No check keeps a sum above 0: a bag given from offline may owe (design 5.2).
  quantity             integer not null check (quantity between -9999 and 9999),
  reason               text not null check (reason in ('dispense', 'void', 'restock_out', 'restock_in',
                         'received', 'setup_count', 'recount', 'not_carried', 'count_absorbed')),
  order_id             uuid,                         -- the order a dispense or a void moves for
  absorbs_movement_id  uuid,                         -- the late dispense or void a count already held
  pair_id              uuid,                         -- the two rows of one restock
  counted              integer check (counted >= 0),
  -- Why a count was corrected or an item is no longer carried. Kept with the row and shown in the
  -- supply log, never in the audit log (PL-14).
  note                 text check (note is null or length(btrim(note)) between 3 and 300),
  act_id               uuid,                         -- the online act's id, made once per form
  outing_id            uuid,                         -- the outing the server found it on
  -- When it happened: an order's or a void's own time, else the server's.
  effective_at         timestamptz not null,
  recorded_by          uuid not null references sineobex.users (id),
  clock_verified       boolean not null,
  device_id            uuid,                         -- null for an online act
  change_id            uuid,                         -- the sync change that carried it
  received_at          timestamptz not null default now(),   -- server receipt
  created_at           timestamptz not null default now(),
  constraint stock_movements_team_id_key unique (team_id, id),
  -- A movement with the line it moved: what a count absorbs and what opens or closes an alert name a
  -- movement by it, so none of them can name a movement of another bag or item (5.2).
  constraint stock_movements_team_id_id_location_id_item_id_key unique (team_id, id, location_id, item_id),
  foreign key (team_id, location_id) references sineobex.stock_locations (team_id, id),
  foreign key (team_id, item_id) references sineobex.team_presets (team_id, id),
  -- What a count absorbs moved this row's own line. That it is a dispense or a void and this row its
  -- opposite is 0029's guard's to hold, since a check can't read another row.
  constraint stock_movements_absorbs_its_line foreign key (team_id, absorbs_movement_id, location_id, item_id)
    references sineobex.stock_movements (team_id, id, location_id, item_id),
  foreign key (team_id, outing_id) references sineobex.bag_outings (team_id, id),
  foreign key (team_id, device_id) references sineobex.devices (team_id, id),
  -- A replay of an order or its void moves nothing twice.
  constraint stock_movements_one_per_order unique (team_id, order_id, reason),
  -- An act sent again writes no line twice.
  constraint stock_movements_one_per_act unique (team_id, act_id, location_id, item_id, reason),
  -- A movement absorbed twice would be given back twice.
  constraint stock_movements_absorbed_once unique (team_id, absorbs_movement_id),
  -- A count's line that matches the balance is a row of 0, so every count holds its act's id and
  -- absorbs a late order where it changes nothing; so is an item no longer carried that the bag
  -- held none of. Nothing else moves 0.
  constraint stock_movements_zero_only_counted check (
    quantity <> 0 or reason in ('setup_count', 'recount', 'not_carried')),
  -- Each reason moves its own way (5.2): a dispense and a restock out take away; a void, a restock in
  -- and a receipt add; a count and an absorbing row go either way. A 0 is the check above's to refuse.
  constraint stock_movements_sign_by_reason check (
    (reason not in ('dispense', 'restock_out') or quantity <= 0)
    and (reason not in ('void', 'restock_in', 'received') or quantity >= 0)),
  constraint stock_movements_order_with_reason check ((order_id is not null) = (reason in ('dispense', 'void'))),
  constraint stock_movements_absorbs_with_reason check ((absorbs_movement_id is not null) = (reason = 'count_absorbed')),
  constraint stock_movements_counted_with_reason check (
    (counted is not null) = (reason in ('setup_count', 'recount', 'not_carried'))),
  constraint stock_movements_not_carried_counts_none check (reason <> 'not_carried' or counted = 0),
  -- Only a correction and an item no longer carried say why, and both must: a note beside a dispense
  -- would sit by a patient's order in a log read by people who may not read that order (design 7, 9).
  constraint stock_movements_note_with_reason check ((note is not null) = (reason in ('recount', 'not_carried'))),
  -- A restock's two rows share a pair; one from outside the team is a restock_in alone (5.2).
  constraint stock_movements_pair_with_reason check (pair_id is null or reason in ('restock_out', 'restock_in')),
  -- A phone whose clock runs ahead never dates a movement after its receipt, as 0024's flags.
  constraint stock_movements_not_after_receipt check (effective_at <= received_at)
);
-- A line's movements in time: the counts after a late order, the last count of a location.
create index stock_movements_line on sineobex.stock_movements (team_id, location_id, item_id, effective_at);
-- The supply log, newest first, in pages.
create index stock_movements_log on sineobex.stock_movements (team_id, effective_at, id);
create trigger stock_movements_append_only before update or delete on sineobex.stock_movements
  for each row execute function sineobex.forbid_mutation();

-- A location's balance of an item: the sum of its movements, and whether the bag lists the item. A
-- row exists once an item has moved at a location, and may be negative.
create table sineobex.stock_balances (
  team_id      uuid not null references sineobex.teams (id),
  location_id  uuid not null,
  item_id      uuid not null,
  quantity     integer not null,
  carried      boolean not null,
  created_at   timestamptz not null default now(),
  primary key (team_id, location_id, item_id),
  foreign key (team_id, location_id) references sineobex.stock_locations (team_id, id),
  foreign key (team_id, item_id) references sineobex.team_presets (team_id, id)
);

-- Every movement moves its balance, in its own transaction, as the app role, which keeps insert and
-- update on the balances for it, as it does on team_index_versions (0009). An item a bag holds only
-- because it was given from it is "an item that isn't recorded in the bag" (PRD main 126): a row a
-- dispense, a void, an absorbed movement or an item no longer carried makes starts not carried, and
-- one any other movement makes starts carried. An item no longer carried is not listed; a restock, a
-- receipt or a count lists it again.
create function sineobex.apply_stock_movement() returns trigger
language plpgsql as $$
begin
  insert into sineobex.stock_balances as b (team_id, location_id, item_id, quantity, carried)
  values (new.team_id, new.location_id, new.item_id, new.quantity,
          new.reason not in ('dispense', 'void', 'count_absorbed', 'not_carried'))
  on conflict (team_id, location_id, item_id) do update
  set quantity = b.quantity + excluded.quantity,
      carried = case
        when new.reason = 'not_carried' then false
        when new.reason in ('restock_in', 'received', 'setup_count', 'recount') then true
        else b.carried
      end;
  return null;
end $$;

create trigger stock_movements_balance after insert on sineobex.stock_movements
  for each row execute function sineobex.apply_stock_movement();

-- A balance is written by its movements' trigger, so it is always their sum: a write straight to a
-- balance, from the API or the owner, is refused when it is made, rather than found later as a count
-- nobody can explain. Only a statement a trigger runs has a depth above 1, so this refuses a write
-- made outside a trigger. A trigger of someone else's making could still write one; the test that
-- every balance is its movements' sum catches that (4.2).
create function sineobex.guard_stock_balance() returns trigger
language plpgsql as $$
begin
  if pg_trigger_depth() < 2 then
    raise exception 'a stock balance is written only by its movements'
      using errcode = 'insufficient_privilege';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

create trigger stock_balances_by_movements before insert or update or delete on sineobex.stock_balances
  for each row execute function sineobex.guard_stock_balance();

-- A stock alert follows where a line's balance stands: the movement writer opens a kind when its
-- line is under and none is open, and closes it when its line no longer holds (alertEffect, design
-- 5.2, 5.3). A person never edits one.
create table sineobex.stock_alerts (
  id                     uuid primary key default gen_random_uuid(),
  team_id                uuid not null references sineobex.teams (id),
  location_id            uuid not null,
  item_id                uuid not null,
  kind                   text not null check (kind in ('negative', 'below_minimum')),
  opened_at              timestamptz not null,
  opened_by_movement_id  uuid not null,
  opened_by_user_id      uuid not null references sineobex.users (id),
  outing_id              uuid,                       -- the outing of the movement that opened it
  closed_at              timestamptz,
  closed_by_movement_id  uuid,
  created_at             timestamptz not null default now(),
  constraint stock_alerts_team_id_key unique (team_id, id),
  foreign key (team_id, location_id) references sineobex.stock_locations (team_id, id),
  foreign key (team_id, item_id) references sineobex.team_presets (team_id, id),
  -- The movements that open and close an alert moved its own line.
  constraint stock_alerts_opener_of_its_line foreign key (team_id, opened_by_movement_id, location_id, item_id)
    references sineobex.stock_movements (team_id, id, location_id, item_id),
  constraint stock_alerts_closer_of_its_line foreign key (team_id, closed_by_movement_id, location_id, item_id)
    references sineobex.stock_movements (team_id, id, location_id, item_id),
  foreign key (team_id, outing_id) references sineobex.bag_outings (team_id, id),
  constraint stock_alerts_closed_with_movement check (num_nulls(closed_at, closed_by_movement_id) in (0, 2))
);
-- One open alert of a kind for an item at a location. The writer reads the open kinds under the
-- team lock and opens only one that is not open, so no movement meets this.
create unique index stock_alerts_one_open on sineobex.stock_alerts (team_id, location_id, item_id, kind)
  where closed_at is null;

-- An alert is on the outing of the movement that opened it, or on none when that movement was on
-- none (5.2), so the lead it goes to is the one whose run moved the stock. The read names the team
-- (D146): an opener of another team is found nowhere, as the owner too, and its key refuses it.
-- Class 23, as the close's guard below, naming its own constraint.
create function sineobex.guard_alert_open() returns trigger
language plpgsql as $$
declare
  v_outing uuid;
begin
  select m.outing_id into v_outing from sineobex.stock_movements m
  where m.team_id = new.team_id and m.id = new.opened_by_movement_id;
  if found and new.outing_id is distinct from v_outing then
    raise exception 'a stock alert is on the outing of the movement that opened it'
      using errcode = 'check_violation', constraint = 'stock_alerts_outing_of_opener';
  end if;
  return new;
end $$;

create trigger stock_alerts_opener_outing before insert on sineobex.stock_alerts
  for each row execute function sineobex.guard_alert_open();

-- An alert closes once, and nothing else about it ever changes. Class 23, as 0024's guard, each
-- refusal naming its own constraint; it holds for the owner too.
create function sineobex.guard_alert_close() returns trigger
language plpgsql as $$
declare
  v_kept text;
begin
  if old.closed_at is not null then
    raise exception 'a stock alert closes once'
      using errcode = 'check_violation', constraint = 'stock_alerts_closed_once';
  end if;
  select n.key into v_kept from jsonb_each(to_jsonb(new)) n
  where n.key <> all (array['closed_at', 'closed_by_movement_id'])
    and n.value is distinct from to_jsonb(old) -> n.key
  order by n.key limit 1;
  if v_kept is not null then
    raise exception 'a stock alert keeps its %', v_kept
      using errcode = 'check_violation', constraint = 'stock_alerts_keeps_' || v_kept;
  end if;
  if new.closed_at is null then
    raise exception 'a stock alert changes only by its close'
      using errcode = 'check_violation', constraint = 'stock_alerts_only_the_close';
  end if;
  return new;
end $$;

create trigger stock_alerts_one_close before update on sineobex.stock_alerts
  for each row execute function sineobex.guard_alert_close();

-- Row-level security, second line.
do $$
declare t text;
begin
  foreach t in array array['stock_movements', 'stock_balances', 'stock_alerts'] loop
    execute format('alter table sineobex.%I enable row level security', t);
    execute format(
      'create policy %I on sineobex.%I using (team_id = sineobex.current_team_id() or sineobex.is_platform_scope()) '
      'with check (team_id = sineobex.current_team_id() or sineobex.is_platform_scope())',
      t || '_team', t);
  end loop;
end $$;

revoke update, delete on sineobex.stock_movements from sineobex_app;
revoke delete on sineobex.stock_balances, sineobex.stock_alerts from sineobex_app;

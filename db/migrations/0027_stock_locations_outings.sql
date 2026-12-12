-- Module 4: where a team's stock is kept and who takes it out (phase 6 design 4.1). Team stock and
-- the bags are locations; an outing is a day's run, with its members and the bags it takes. A
-- location is made by the server, never by a person: the first movement, owner change or outing of
-- a bag makes its row, after the team lock. Nothing here is ever deleted.

set search_path = sineobex, public, extensions;

-- Every device key of this phase's tables is composite, so a row names only a device of its own
-- team: a foreign key check ignores row-level security (0024). The device keys of phases 2 to 5
-- stay one column, as they were made.
alter table sineobex.devices add constraint devices_team_id_key unique (team_id, id);

create table sineobex.stock_locations (
  -- A bag's is its preset's ID; team stock's is the server's.
  id             uuid primary key,
  team_id        uuid not null references sineobex.teams (id),
  kind           text not null check (kind in ('bag', 'team_stock')),
  -- The bag preset, whose name and state are the bag's. Composite, as every key to a preset is
  -- (0023); that the preset is a bag is the API's to check, as phase 5 checks a flag's kind.
  bag_id         uuid,
  -- A bag someone carries themselves (PRD main 474); a member of the team, which the API checks.
  owner_user_id  uuid references sineobex.users (id),
  created_at     timestamptz not null default now(),
  constraint stock_locations_team_id_key unique (team_id, id),
  -- Unique already, since a bag's preset is its ID: an outing's bag points here, so it is a bag.
  constraint stock_locations_team_id_bag_id_key unique (team_id, bag_id),
  foreign key (team_id, bag_id) references sineobex.team_presets (team_id, id),
  -- A bag's location ID is its preset ID, so a movement, an order and an outing name a bag the way
  -- every phone's presets do. A null comparison passes a check, so neither side is left to one.
  constraint stock_locations_bag_is_its_preset check (
    case when kind = 'bag' then bag_id is not distinct from id else bag_id is null end),
  constraint stock_locations_owner_of_a_bag check (kind = 'bag' or owner_user_id is null)
);
-- One team stock a team (PRD main 473).
create unique index stock_locations_team_stock on sineobex.stock_locations (team_id) where kind = 'team_stock';

-- An outing: the bags that go out on a day, who goes with them and who leads (PRD main 327, 474).
-- Its ID is the act's, made once per form, so a form sent again writes nothing more (design 7).
create table sineobex.bag_outings (
  id            uuid primary key,
  team_id       uuid not null references sineobex.teams (id),
  service_date  date not null,
  -- The route lead this phase's stock alerts go to; one of the members, which the API checks.
  lead_user_id  uuid not null references sineobex.users (id),
  name          text check (name is null or length(btrim(name)) between 1 and 80),
  route_id      uuid,                               -- phase 7 adds its key
  ended_at      timestamptz,
  ended_by      uuid references sineobex.users (id),
  created_at    timestamptz not null default now(),
  constraint bag_outings_team_id_key unique (team_id, id),
  -- So an outing's bags carry its day, which their one-a-day key reads.
  constraint bag_outings_team_id_id_service_date_key unique (team_id, id, service_date),
  constraint bag_outings_ended_with_by check (num_nulls(ended_at, ended_by) in (0, 2))
);
-- The outings of a day (GET /v1/inventory/outings, the field bundle).
create index bag_outings_day on sineobex.bag_outings (team_id, service_date);

-- An outing ends once, when its bags are back, and nothing else about it ever changes: the stock a
-- run moved was found on it by its window, which its day and its end draw (design 5.2). Every other
-- column stays as it was written, a column a later migration adds included until that migration
-- says otherwise. Class 23, as 0024's guard, each refusal naming its own constraint; it holds for
-- the owner too.
create function sineobex.guard_outing_end() returns trigger
language plpgsql as $$
declare
  v_kept text;
begin
  if old.ended_at is not null then
    raise exception 'an outing ends once'
      using errcode = 'check_violation', constraint = 'bag_outings_ended_once';
  end if;
  select n.key into v_kept from jsonb_each(to_jsonb(new)) n
  where n.key <> all (array['ended_at', 'ended_by'])
    and n.value is distinct from to_jsonb(old) -> n.key
  order by n.key limit 1;
  if v_kept is not null then
    raise exception 'an outing keeps its %', v_kept
      using errcode = 'check_violation', constraint = 'bag_outings_keeps_' || v_kept;
  end if;
  if new.ended_at is null then
    raise exception 'an outing changes only by its end'
      using errcode = 'check_violation', constraint = 'bag_outings_only_the_end';
  end if;
  return new;
end $$;

create trigger bag_outings_one_end before update on sineobex.bag_outings
  for each row execute function sineobex.guard_outing_end();

-- Who goes out. One to three, the lead among them (PRD main 327): the API checks it when it makes
-- the outing (team_size, lead_not_member), its only write of them, and no constraint doubles it.
create table sineobex.bag_outing_members (
  team_id     uuid not null references sineobex.teams (id),
  outing_id   uuid not null,
  user_id     uuid not null references sineobex.users (id),
  created_at  timestamptz not null default now(),
  primary key (team_id, outing_id, user_id),
  foreign key (team_id, outing_id) references sineobex.bag_outings (team_id, id)
);
-- The outings a person is on: team stock's movements are found on their author's (design 5.2).
create index bag_outing_members_user on sineobex.bag_outing_members (team_id, user_id);

-- The bags an outing takes, in the order a phone picks among them (pickLocation).
create table sineobex.bag_outing_bags (
  team_id       uuid not null references sineobex.teams (id),
  outing_id     uuid not null,
  location_id   uuid not null,
  service_date  date not null,                      -- the outing's own, by its key
  position      integer not null check (position >= 0),
  created_at    timestamptz not null default now(),
  primary key (team_id, outing_id, location_id),
  -- A bag can go on only one route a day (PRD main 474).
  constraint bag_outing_bags_one_route_a_day unique (team_id, location_id, service_date),
  constraint bag_outing_bags_position unique (team_id, outing_id, position),
  foreign key (team_id, outing_id, service_date) references sineobex.bag_outings (team_id, id, service_date),
  -- A bag of the team, never team stock: only a bag's row holds its preset.
  foreign key (team_id, location_id) references sineobex.stock_locations (team_id, bag_id)
);

-- An outing's members and bags are written with it, once.
create trigger bag_outing_members_append_only before update or delete on sineobex.bag_outing_members
  for each row execute function sineobex.forbid_mutation();
create trigger bag_outing_bags_append_only before update or delete on sineobex.bag_outing_bags
  for each row execute function sineobex.forbid_mutation();

-- Row-level security, second line.
do $$
declare t text;
begin
  foreach t in array array['stock_locations', 'bag_outings', 'bag_outing_members', 'bag_outing_bags'] loop
    execute format('alter table sineobex.%I enable row level security', t);
    execute format(
      'create policy %I on sineobex.%I using (team_id = sineobex.current_team_id() or sineobex.is_platform_scope()) '
      'with check (team_id = sineobex.current_team_id() or sineobex.is_platform_scope())',
      t || '_team', t);
  end loop;
end $$;

revoke delete on sineobex.stock_locations, sineobex.bag_outings from sineobex_app;
revoke update, delete on sineobex.bag_outing_members, sineobex.bag_outing_bags from sineobex_app;

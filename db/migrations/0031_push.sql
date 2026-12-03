-- Push (phase 6 design 4.5, 7). A phone's push token, and the messages waiting to be sent to a
-- person. A push says a sentence and a count, never a patient, an item, a bag or free text (design
-- 9): the outbox holds the sentence's key, and the drain works out the count when it sends.

set search_path = sineobex, public, extensions;

-- One token a phone in a team. A token is the phone's, so the next person signed in on it takes it
-- over: registering a token deletes the team's other rows that hold it.
create table sineobex.device_push_tokens (
  team_id     uuid not null references sineobex.teams (id),
  device_id   uuid not null,
  user_id     uuid not null references sineobex.users (id),   -- the person signed in when it was registered
  platform    text not null check (platform in ('android', 'ios')),
  -- Opaque: the provider's, kept whole and never logged.
  token       text not null check (length(token) between 1 and 4096 and token !~ '\s'),
  updated_at  timestamptz not null default now(),
  created_at  timestamptz not null default now(),
  primary key (team_id, device_id),
  -- A token's phone is one of its own team's (0027's key, design 4.1).
  foreign key (team_id, device_id) references sineobex.devices (team_id, id),
  constraint device_push_tokens_team_id_token_key unique (team_id, token)
);
-- A removal drops the person's tokens.
create index device_push_tokens_user on sineobex.device_push_tokens (team_id, user_id);
create trigger device_push_tokens_touch before update on sineobex.device_push_tokens
  for each row execute function sineobex.touch_updated_at();

-- One row a team, person, sentence and hour, so a burst is one push (queuePush, design 5.6). The
-- dedupe key names the person, the sentence and the hour, not the team, so a person on two teams is
-- told by each. Nothing here can hold a name, an item or free text: the key is a listed sentence's,
-- the dedupe key and an error are codes, and the rest are IDs, numbers and times.
create table sineobex.push_outbox (
  id           uuid primary key default gen_random_uuid(),
  team_id      uuid not null references sineobex.teams (id),
  user_id      uuid not null references sineobex.users (id),
  message_key  text not null check (message_key in ('stock_alert', 'note_incomplete', 'tasks_due')),
  count        integer not null default 1 check (count >= 1),
  -- When it may go: the end of the person's outing window when they are on a run (design 5.6).
  not_before   timestamptz not null default now(),
  dedupe_key   text not null check (dedupe_key ~ '^[A-Za-z0-9_:.+-]{1,200}$'),
  sent_at      timestamptz,
  dropped_at   timestamptz,                     -- nothing left to say, or no one left to say it to
  attempts     integer not null default 0 check (attempts >= 0),
  -- A code of ours, never the provider's words.
  last_error   text check (last_error is null or last_error ~ '^[a-z][a-z0-9_]{0,59}$'),
  created_at   timestamptz not null default now(),
  constraint push_outbox_team_id_key unique (team_id, id),
  constraint push_outbox_team_id_dedupe_key_key unique (team_id, dedupe_key),
  constraint push_outbox_sent_or_dropped check (sent_at is null or dropped_at is null)
);
-- The drain reads a team's waiting rows that are due.
create index push_outbox_due on sineobex.push_outbox (team_id, not_before)
  where sent_at is null and dropped_at is null;

-- Row-level security, second line.
do $$
declare t text;
begin
  foreach t in array array['device_push_tokens', 'push_outbox'] loop
    execute format('alter table sineobex.%I enable row level security', t);
    execute format(
      'create policy %I on sineobex.%I using (team_id = sineobex.current_team_id() or sineobex.is_platform_scope()) '
      'with check (team_id = sineobex.current_team_id() or sineobex.is_platform_scope())',
      t || '_team', t);
  end loop;
end $$;

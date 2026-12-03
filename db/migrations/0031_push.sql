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
-- the dedupe key is the row's own person, sentence and UTC hour and nothing else, an error is one of
-- a listed few, and the rest are IDs, numbers and times.
--
-- An error is the drain's code for what the provider PL-32 chose (Firebase Cloud Messaging)
-- answered, never its words: unregistered is FCM's UNREGISTERED; invalid_token, INVALID_ARGUMENT for
-- a token; sender_mismatch, SENDER_ID_MISMATCH; rate_limited, QUOTA_EXCEEDED; provider_unavailable,
-- UNAVAILABLE, INTERNAL or no answer; auth_failed, THIRD_PARTY_AUTH_ERROR; provider_error, anything
-- else. The real sender waits for its accounts (BF-11), so a code joins the list only by a migration.
create table sineobex.push_outbox (
  id           uuid primary key default gen_random_uuid(),
  team_id      uuid not null references sineobex.teams (id),
  user_id      uuid not null references sineobex.users (id),
  message_key  text not null check (message_key in ('stock_alert', 'note_incomplete', 'tasks_due')),
  count        integer not null default 1 check (count >= 1),
  -- When it may go: the end of the person's outing window when they are on a run (design 5.6).
  not_before   timestamptz not null default now(),
  dedupe_key   text not null,
  sent_at      timestamptz,
  dropped_at   timestamptz,                     -- nothing left to say, or no one left to say it to
  attempts     integer not null default 0 check (attempts >= 0),
  -- A code of ours, never the provider's words (the header lists them).
  last_error   text check (last_error is null or last_error in ('unregistered', 'invalid_token',
                 'sender_mismatch', 'rate_limited', 'provider_unavailable', 'auth_failed', 'provider_error')),
  created_at   timestamptz not null default now(),
  constraint push_outbox_team_id_key unique (team_id, id),
  constraint push_outbox_team_id_dedupe_key_key unique (team_id, dedupe_key),
  constraint push_outbox_sent_or_dropped check (sent_at is null or dropped_at is null),
  -- The person, the sentence and the UTC hour, as queuePush writes it (<user>:<key>:2025-01-06T09).
  -- The sentence's key is read as a pattern only when it is letters and underscores, as every listed
  -- one is: any other is refused by its own check, not by an error the pattern would raise first.
  constraint push_outbox_dedupe_key_check check (case
    when message_key ~ '^[a-z_]+$'
      then dedupe_key ~ ('^' || user_id::text || ':' || message_key || ':[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}$')
    else true end)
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

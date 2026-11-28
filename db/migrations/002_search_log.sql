-- Anonimni dnevnik iskanj (brez IP ali identifikatorjev) za »Pogosto iščejo«.
create table if not exists search_log (
  id bigserial primary key,
  q text not null,
  at timestamptz not null default now()
);
create index if not exists search_log_at on search_log (at);

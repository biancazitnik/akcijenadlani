-- Shramba slik (izrezi izdelkov in strani letakov) v bazi, ko ni zunanje shrambe (STORAGE=db).
-- Izvirni PDF-ji se v tem načinu ne hranijo; ostane povezava na trgovčev letak.
create table if not exists files (
  path text primary key,
  data bytea not null,
  content_type text,
  created_at timestamptz not null default now()
);

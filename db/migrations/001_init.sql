-- Akcije na dlani: osnovna shema (PostgreSQL / Supabase)
-- Vsi podatki o ponudbah so sledljivi do strani digitalnega letaka (offers.page_id -> flyer_pages -> flyers).

create extension if not exists pg_trgm;
create extension if not exists unaccent;

create type flyer_format as enum ('pdf','viewer','images','dynamic','unknown');
create type flyer_status as enum ('detected','downloaded','split','processing','review','published','failed','archived');
create type page_status as enum ('pending','ocr_done','extracted','failed');
create type offer_status as enum ('pending_review','approved','published','rejected');
create type match_type as enum ('exact','similar');
create type job_status as enum ('pending','running','done','failed');
create type admin_role as enum ('admin','editor');

create table retailers (
  id serial primary key,
  slug text unique not null,
  name text not null,
  source_url text not null,
  module text not null,                 -- ime modula za zajem (lidl, spar, hofer, eurospin)
  enabled boolean not null default true,
  settings jsonb not null default '{}', -- npr. Eurospin: {"store_id": "..."}
  brand_color text,
  created_at timestamptz not null default now()
);

create table categories (
  id serial primary key,
  slug text unique not null,
  name text not null,
  sort int not null default 0
);

create table flyers (
  id bigserial primary key,
  retailer_id int not null references retailers(id),
  source_url text not null,             -- URL, s katerega je bil letak pridobljen
  external_id text,                     -- ID kataloga pri trgovcu, če obstaja
  title text,
  format flyer_format not null default 'unknown',
  valid_from date,
  valid_to date,
  store_scope text,                     -- prodajno mesto / regija (Eurospin)
  content_hash text not null,           -- SHA-256 originala, preprečuje podvajanje
  original_path text,                   -- shranjeni originalni dokument
  page_count int,
  status flyer_status not null default 'detected',
  error text,
  detected_at timestamptz not null default now(),
  processed_at timestamptz,
  unique (retailer_id, content_hash)
);
create index on flyers (retailer_id, valid_to desc);

create table flyer_pages (
  id bigserial primary key,
  flyer_id bigint not null references flyers(id) on delete cascade,
  page_no int not null,
  image_path text not null,
  width int, height int,
  ocr_text text,
  ai_raw jsonb,                         -- surovi odgovor AI za pregled
  status page_status not null default 'pending',
  error text,
  processed_at timestamptz,
  unique (flyer_id, page_no)
);

create table product_groups (           -- primerljivi izdelki različnih znamk (npr. "mleko 3,5 % 1 l")
  id bigserial primary key,
  name text not null,
  category_id int references categories(id),
  unit text,
  created_at timestamptz not null default now()
);

create table products (                 -- isti izdelek pri različnih trgovcih
  id bigserial primary key,
  ean text unique,
  brand text,
  name text not null,
  norm_key text not null,               -- normalizirano: znamka|naziv|količina|enota
  quantity numeric,
  unit text,                            -- g, kg, ml, l, kos
  category_id int references categories(id),
  group_id bigint references product_groups(id),
  created_at timestamptz not null default now(),
  unique (norm_key)
);
create index products_name_trgm on products using gin (name gin_trgm_ops);

create table offers (
  id bigserial primary key,
  flyer_id bigint not null references flyers(id) on delete cascade,
  page_id bigint not null references flyer_pages(id) on delete cascade,
  retailer_id int not null references retailers(id),
  product_id bigint references products(id),
  match match_type,
  name text not null,
  brand text,
  category_id int references categories(id),
  quantity numeric,                     -- količina v enem pakiranju
  unit text,                            -- g, kg, ml, l, kos
  pack_count int not null default 1,    -- večkosovno pakiranje (npr. 4 x 150 g)
  promo_price numeric(10,2) not null,
  regular_price numeric(10,2),          -- redna ali prejšnja cena, kot je objavljena
  regular_price_reliable boolean not null default false,
  published_discount_pct numeric(5,2),  -- odstotek, kot je naveden v letaku
  multi_buy_pay int,                    -- akcija 2 + 1: plačaš 2
  multi_buy_get int,                    --                 dobiš 3
  loyalty_card boolean not null default false,
  weekend_only boolean not null default false,
  limited_qty text,
  conditions_text text,
  valid_from date,
  valid_to date,
  image_path text,                      -- izrez fotografije iz strani letaka
  bbox jsonb,                           -- položaj na strani {x,y,w,h} v deležih 0..1
  confidence numeric(4,3) not null default 0,
  status offer_status not null default 'pending_review',
  dedupe_key text not null,
  raw jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (dedupe_key)
);
create index on offers (status, valid_to);
create index offers_name_trgm on offers using gin (name gin_trgm_ops);

create table crawl_runs (
  id bigserial primary key,
  retailer_id int references retailers(id),
  trigger text not null default 'cron',  -- cron | admin
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status job_status not null default 'running',
  flyers_found int default 0,
  flyers_new int default 0,
  message text
);

create table jobs (                       -- čakalna vrsta za Python delavca
  id bigserial primary key,
  kind text not null,                     -- check_retailer | process_flyer | reprocess_page
  payload jsonb not null default '{}',
  status job_status not null default 'pending',
  attempts int not null default 0,
  error text,
  created_by text,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz
);
create index on jobs (status, created_at);

create table error_log (
  id bigserial primary key,
  at timestamptz not null default now(),
  scope text not null,
  ref text,
  message text not null,
  details jsonb
);

create table audit_log (
  id bigserial primary key,
  at timestamptz not null default now(),
  actor text not null,
  entity text not null,
  entity_id text not null,
  action text not null,
  before jsonb,
  after jsonb
);
create index on audit_log (entity, entity_id);

create table admin_users (
  id serial primary key,
  email text unique not null,
  password_hash text not null,            -- scrypt
  role admin_role not null default 'editor',
  created_at timestamptz not null default now()
);

-- Javno vidne ponudbe (objavljene in veljavne) z izračuni.
create view v_offers as
select o.*,
  r.slug as retailer_slug, r.name as retailer_name,
  c.slug as category_slug, c.name as category_name,
  f.source_url as flyer_url, f.title as flyer_title, p.page_no, p.image_path as page_image,
  pr.group_id, pr.ean
from offers o
join retailers r on r.id = o.retailer_id
join flyers f on f.id = o.flyer_id
join flyer_pages p on p.id = o.page_id
left join categories c on c.id = o.category_id
left join products pr on pr.id = o.product_id;

insert into categories (slug, name, sort) values
 ('meso','Meso in mesni izdelki',1),
 ('mleko','Mleko in mlečni izdelki',2),
 ('sadje-zelenjava','Sadje in zelenjava',3),
 ('pekovski','Pekovski izdelki',4),
 ('osnovna','Osnovna živila',5),
 ('pijace','Pijače',6),
 ('zamrznjena','Zamrznjena živila',7),
 ('kava-caj','Kava in čaji',8),
 ('sladkarije','Sladkarije',9),
 ('ostalo','Ostala prehrambena živila',10);

insert into retailers (slug, name, source_url, module, brand_color, settings) values
 ('lidl','Lidl','https://www.lidl.si/c/spletni-katalog/s10019133','lidl','#0050aa','{}'),
 ('spar','Spar','https://www.spar.si/letak','spar','#e2001a','{}'),
 ('hofer','Hofer','https://www.hofer.si/aktualni-letaki-in-brosure','hofer','#1c3f94','{}'),
 ('eurospin','Eurospin','https://www.eurospin.si/nazionale/','eurospin','#004a99','{"store_id": null}'),
 ('mercator','Mercator','https://www.mercator.si/katalogi/','mercator','#d6001c','{"catalog_prefix": "redni-katalog"}'),
 ('jager','Jager','https://www.trgovinejager.com/katalogi/','jager','#00843d','{"catalog_slug": "jager-katalog-zivila"}'),
 ('tus','Tuš','https://www.tus.si/aktualno/katalogi-in-revije/','tus','#e30613','{"catalog_match": "akcija"}');

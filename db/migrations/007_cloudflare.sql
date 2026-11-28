-- Administracija na Cloudflare Workers: zaklep prijave v bazi, nastavitve aplikacije (skrivnost seje, zahteva za objavo).
alter table admin_users add column if not exists failed_attempts int not null default 0;
alter table admin_users add column if not exists locked_until timestamptz;
create table if not exists app_settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

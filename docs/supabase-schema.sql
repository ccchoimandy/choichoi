create table app_users (
  id uuid primary key default gen_random_uuid(),
  username text not null unique,
  password_hash text not null,
  created_at timestamptz not null default now()
);

create table accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references app_users(id) on delete cascade,
  name text not null,
  type text not null check (type in ('FUND_PLATFORM', 'BROKERAGE', 'OTHER')),
  note text default '',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table assets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references app_users(id) on delete cascade,
  code text not null,
  name text not null,
  market text not null check (market in ('A_SHARE', 'BOND_FUND')),
  type text not null check (type in ('STOCK', 'BOND_FUND')),
  term text not null check (term in ('LONG_TERM', 'SHORT_TERM')),
  note text default '',
  created_at timestamptz not null default now(),
  unique (user_id, market, code)
);

create table transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references app_users(id) on delete cascade,
  account_id uuid not null references accounts(id) on delete cascade,
  asset_id uuid not null references assets(id) on delete cascade,
  type text not null check (type in ('BUY', 'SELL', 'SUBSCRIBE', 'REDEEM')),
  trade_date date not null,
  confirm_date date,
  amount numeric(18, 4) not null default 0,
  units numeric(24, 8) not null default 0,
  price numeric(18, 8) not null default 0,
  fee numeric(18, 4) not null default 0,
  tax numeric(18, 4) not null default 0,
  note text default '',
  created_at timestamptz not null default now()
);

create table price_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references app_users(id) on delete cascade,
  asset_id uuid not null references assets(id) on delete cascade,
  date date not null,
  price numeric(18, 8) not null,
  source text not null check (source in ('MANUAL', 'AUTO')),
  note text default '',
  created_at timestamptz not null default now(),
  unique (user_id, asset_id, date, source)
);

create table dividend_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references app_users(id) on delete cascade,
  account_id uuid not null references accounts(id) on delete cascade,
  asset_id uuid not null references assets(id) on delete cascade,
  date date not null,
  type text not null check (type in ('CASH', 'REINVEST')),
  cash_amount numeric(18, 4) not null default 0,
  reinvest_units numeric(24, 8) not null default 0,
  note text default '',
  created_at timestamptz not null default now()
);

create index idx_transactions_user_date on transactions (user_id, trade_date desc);
create index idx_price_records_asset_date on price_records (asset_id, date desc);

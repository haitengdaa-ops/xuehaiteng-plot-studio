// Keep this text identical to migrations/001_accounts.sql.
// The published function applies it on startup when the SQL file is not beside the server bundle.
export const ACCOUNT_SCHEMA_SQL = `create table if not exists accounts (
  username text primary key,
  username_lower text not null unique,
  role text not null check (role in ('admin', 'user')),
  password_salt text not null,
  password_hash text not null,
  created_at timestamptz not null default now(),
  constraint accounts_admin_username check (
    (role = 'admin' and username_lower = 'xht1204')
    or (role = 'user' and username_lower <> 'xht1204')
  )
);

create unique index if not exists accounts_single_admin
  on accounts (role)
  where role = 'admin';

create table if not exists sessions (
  token_hash text primary key,
  username text not null references accounts (username) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists sessions_username_idx on sessions (username);
create index if not exists sessions_expires_idx on sessions (expires_at);

create table if not exists user_studio (
  username text primary key references accounts (username) on delete cascade,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists user_fonts (
  username text primary key references accounts (username) on delete cascade,
  font_family text not null,
  font_size integer not null,
  updated_at timestamptz not null default now()
);

create table if not exists auth_rate_limits (
  bucket text primary key,
  window_start timestamptz not null,
  hits integer not null
);
`

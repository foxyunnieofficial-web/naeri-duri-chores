-- 내 할 일·일정 (시간을 정하면 그때 알림). 여러 번 실행해도 결과가 같아요.
create table if not exists todos (
  id text primary key, who text not null, title text not null, day date not null,
  at text, remind int not null default 0, repeat text not null default '',
  done_on jsonb not null default '[]', created_at timestamptz not null default now()
);
create index if not exists todos_who on todos(who);
alter table todos enable row level security;
drop policy if exists "app all" on todos;
create policy "app all" on todos for all to anon, authenticated using (true) with check (true);
grant select, insert, update, delete on todos to anon, authenticated;
grant all on todos to service_role;
do $$
begin
  alter publication supabase_realtime add table todos;
exception when duplicate_object then null;
end $$;

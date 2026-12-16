-- 밀프렙 식단 (요일마다 메뉴). 한 줄에 다 넣어요. 여러 번 실행해도 결과가 같아요.
create table if not exists mealprep (id int primary key default 1, data jsonb not null default '{}', updated_at timestamptz default now());
alter table mealprep enable row level security;
drop policy if exists "app all" on mealprep;
create policy "app all" on mealprep for all to anon, authenticated using (true) with check (true);
grant select, insert, update, delete on mealprep to anon, authenticated;
grant all on mealprep to service_role;
do $$
begin
  alter publication supabase_realtime add table mealprep;
exception when duplicate_object then null;
end $$;

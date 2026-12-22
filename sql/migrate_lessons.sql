-- C Quest: lessons, teacher ownership, study materials. Run ONCE in Supabase > SQL Editor,
-- on top of the existing setup (setup.sql must have been run before).
--
-- >>> BEFORE RUNNING: replace YOUR-EMAIL-HERE below with the email of YOUR teacher account.
-- >>> Your existing lectures are moved into a first lesson, "C Programming", owned by that account.
-- >>> If the email is wrong the script stops with an error and changes nothing.

-- ---------- lessons ----------
create table if not exists lessons (
  id         text primary key,
  name       text not null,
  language   text not null default 'C',
  notes      text not null default '',          -- optional extra instructions for the AI
  owner      uuid not null default auth.uid(),  -- the teacher who may edit this lesson
  position   int  not null default 0,
  created_at timestamptz not null default now()
);

alter table lectures add column if not exists lesson_id text references lessons(id) on delete cascade;

insert into lessons (id, name, language, owner)
select 'c', 'C Programming', 'C', (select id from auth.users where email = 'YOUR-EMAIL-HERE')
where exists (select 1 from lectures where lesson_id is null)
on conflict (id) do nothing;

update lectures set lesson_id = 'c' where lesson_id is null;
alter table lectures alter column lesson_id set not null;
create index if not exists lectures_lesson_idx on lectures (lesson_id);

-- ---------- materials ----------
create table if not exists materials (
  id         uuid primary key default gen_random_uuid(),
  lecture_id text not null references lectures(id) on delete cascade,
  kind       text not null check (kind in ('file', 'video', 'link')),
  title      text not null,
  url        text,        -- video / link
  path       text,        -- file: location inside the 'materials' storage bucket
  mime       text,
  size       int,
  position   int  not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists materials_lecture_idx on materials (lecture_id);

-- ---------- who may edit what ----------
create or replace function owns_lesson(p_lesson text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from lessons where id = p_lesson and owner = auth.uid());
$$;

create or replace function owns_lecture(p_lecture text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from lectures l join lessons s on s.id = l.lesson_id
                 where l.id = p_lecture and s.owner = auth.uid());
$$;

alter table lessons   enable row level security;
alter table materials enable row level security;

-- Everyone (students included) can read; only the owning teacher can change.
drop policy if exists "read lessons" on lessons;
create policy "read lessons" on lessons for select using (true);
drop policy if exists "create own lessons" on lessons;
create policy "create own lessons" on lessons for insert to authenticated with check (owner = auth.uid());
drop policy if exists "edit own lessons" on lessons;
create policy "edit own lessons" on lessons for update to authenticated using (owner = auth.uid()) with check (owner = auth.uid());
drop policy if exists "delete own lessons" on lessons;
create policy "delete own lessons" on lessons for delete to authenticated using (owner = auth.uid());

drop policy if exists "teacher writes lectures" on lectures;      -- the old "any teacher" rule
drop policy if exists "owner writes lectures" on lectures;
create policy "owner writes lectures" on lectures for all to authenticated
  using (owns_lesson(lesson_id)) with check (owns_lesson(lesson_id));

drop policy if exists "read materials" on materials;
create policy "read materials" on materials for select using (true);
drop policy if exists "owner writes materials" on materials;
create policy "owner writes materials" on materials for all to authenticated
  using (owns_lecture(lecture_id)) with check (owns_lecture(lecture_id));

-- ---------- file storage ----------
-- Public bucket: anyone with a file's link can open it (students need that). Limit 25 MB per file.
insert into storage.buckets (id, name, public, file_size_limit)
values ('materials', 'materials', true, 26214400)
on conflict (id) do update set public = true, file_size_limit = 26214400;

-- Files live under  <lesson id>/<lecture id>/<file>  and only that lesson's owner may add or remove them.
drop policy if exists "owners add materials" on storage.objects;
create policy "owners add materials" on storage.objects for insert to authenticated
  with check (bucket_id = 'materials' and owns_lesson((storage.foldername(name))[1]));
drop policy if exists "owners change materials" on storage.objects;
create policy "owners change materials" on storage.objects for update to authenticated
  using (bucket_id = 'materials' and owns_lesson((storage.foldername(name))[1]));
drop policy if exists "owners delete materials" on storage.objects;
create policy "owners delete materials" on storage.objects for delete to authenticated
  using (bucket_id = 'materials' and owns_lesson((storage.foldername(name))[1]));

-- ---------- answer log: remember which lesson and lecture each answer belongs to ----------
alter table answers add column if not exists lesson_id  text;
alter table answers add column if not exists lecture_id text;

drop function if exists record_answer(text, text, text, boolean, int, int, real, real, int, int, jsonb, int, int, text);

create or replace function record_answer(
  p_code text, p_level text, p_question text, p_correct boolean, p_diff int, p_ms int,
  p_before real, p_after real, p_n int, p_c int, p_seen jsonb,
  p_xp int, p_streak int, p_last text,
  p_lesson text default null, p_lecture text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_code is null or length(p_code) <> 12 then raise exception 'bad code'; end if;
  insert into students (code, xp, streak, last_day) values (p_code, p_xp, p_streak, p_last)
    on conflict (code) do update set xp = excluded.xp, streak = excluded.streak, last_day = excluded.last_day;
  insert into progress (code, level_id, rating, n, c, seen) values (p_code, p_level, p_after, p_n, p_c, p_seen)
    on conflict (code, level_id) do update
      set rating = excluded.rating, n = excluded.n, c = excluded.c, seen = excluded.seen, updated_at = now();
  insert into answers (code, level_id, question_id, correct, difficulty, ms, rating_before, rating_after, lesson_id, lecture_id)
    values (p_code, p_level, p_question, p_correct, p_diff, p_ms, p_before, p_after, p_lesson, p_lecture);
end $$;

grant execute on function record_answer(text, text, text, boolean, int, int, real, real, int, int, jsonb, int, int, text, text, text) to anon, authenticated;

-- ---------- API access (newer Supabase projects require explicit grants) ----------
grant usage on schema public to anon, authenticated;
grant select on public.lessons, public.lectures, public.materials to anon, authenticated;
grant insert, update, delete on public.lessons, public.lectures, public.materials to authenticated;
grant select on public.students, public.progress, public.answers to authenticated;
grant execute on function public.owns_lesson(text), public.owns_lecture(text) to authenticated;
notify pgrst, 'reload schema';

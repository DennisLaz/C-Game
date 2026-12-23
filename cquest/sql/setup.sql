-- C Quest database setup. Paste into Supabase > SQL Editor and run once.
-- Before using the app, in Supabase > Authentication:
--   * turn OFF "Allow new users to sign up" (so only accounts YOU create can log in)
--   * leave "Allow anonymous sign-ins" OFF
--   * create your teacher account under Users > Add user (email + password)

-- ---------- tables ----------
create table if not exists lectures (
  id         text primary key,
  name       text not null,
  data       jsonb not null,            -- { levels: [ { id, name, summary, qs: [...] } ] }
  created_at timestamptz not null default now()
);

create table if not exists students (     -- one row per pseudonymous participant code
  code       text primary key,
  xp         int  not null default 0,
  streak     int  not null default 0,
  last_day   text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists progress (     -- rating state per student and level
  code       text not null references students(code) on delete cascade,
  level_id   text not null,
  rating     real not null,
  n          int  not null,
  c          int  not null,
  seen       jsonb not null default '{}',
  updated_at timestamptz not null default now(),
  primary key (code, level_id)
);

create table if not exists answers (      -- one row per answer: the data for your evaluation
  id            bigint generated always as identity primary key,
  code          text not null,
  level_id      text not null,
  question_id   text not null,
  correct       boolean not null,
  difficulty    int,
  ms            int,                    -- time taken to answer, in milliseconds
  rating_before real,
  rating_after  real,
  created_at    timestamptz not null default now()
);
create index if not exists answers_code_idx on answers (code);

-- ---------- access rules (row level security) ----------
alter table lectures enable row level security;
alter table students enable row level security;
alter table progress enable row level security;
alter table answers  enable row level security;

-- Everyone can read the course; only a signed-in teacher can change it.
drop policy if exists "read lectures" on lectures;
create policy "read lectures" on lectures for select using (true);
drop policy if exists "teacher writes lectures" on lectures;
create policy "teacher writes lectures" on lectures for all to authenticated using (true) with check (true);

-- Student data: no direct access for the public. Students go through the functions below;
-- a signed-in teacher can read everything (for the dashboard and CSV export).
drop policy if exists "teacher reads students" on students;
create policy "teacher reads students" on students for select to authenticated using (true);
drop policy if exists "teacher reads progress" on progress;
create policy "teacher reads progress" on progress for select to authenticated using (true);
drop policy if exists "teacher reads answers" on answers;
create policy "teacher reads answers" on answers for select to authenticated using (true);

-- ---------- functions used by the students' browsers ----------
create or replace function register_student(p_code text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_code is null or length(p_code) <> 12 then raise exception 'bad code'; end if;
  insert into students (code) values (p_code) on conflict (code) do nothing;
end $$;

create or replace function load_student(p_code text) returns jsonb
language sql security definer set search_path = public as $$
  select jsonb_build_object(
    'xp', s.xp, 'streak', s.streak, 'last', s.last_day,
    'p', coalesce((select jsonb_object_agg(level_id,
          jsonb_build_object('r', rating, 'n', n, 'c', c, 'seen', seen))
        from progress where code = s.code), '{}'::jsonb))
  from students s where s.code = p_code;
$$;

create or replace function record_answer(
  p_code text, p_level text, p_question text, p_correct boolean, p_diff int, p_ms int,
  p_before real, p_after real, p_n int, p_c int, p_seen jsonb,
  p_xp int, p_streak int, p_last text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_code is null or length(p_code) <> 12 then raise exception 'bad code'; end if;
  insert into students (code, xp, streak, last_day) values (p_code, p_xp, p_streak, p_last)
    on conflict (code) do update set xp = excluded.xp, streak = excluded.streak, last_day = excluded.last_day;
  insert into progress (code, level_id, rating, n, c, seen) values (p_code, p_level, p_after, p_n, p_c, p_seen)
    on conflict (code, level_id) do update
      set rating = excluded.rating, n = excluded.n, c = excluded.c, seen = excluded.seen, updated_at = now();
  insert into answers (code, level_id, question_id, correct, difficulty, ms, rating_before, rating_after)
    values (p_code, p_level, p_question, p_correct, p_diff, p_ms, p_before, p_after);
end $$;

grant execute on function register_student(text) to anon, authenticated;
grant execute on function load_student(text) to anon, authenticated;
grant execute on function record_answer(text, text, text, boolean, int, int, real, real, int, int, jsonb, int, int, text) to anon, authenticated;

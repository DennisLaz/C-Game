-- C Quest: make the tables reachable from the app. Run once in Supabase > SQL Editor.
-- Newer Supabase projects do not expose new tables to the app's API until access is granted explicitly.
-- (Safe to run more than once.)

grant usage on schema public to anon, authenticated;

-- everyone (students) may read the course
grant select on public.lessons, public.lectures, public.materials to anon, authenticated;

-- signed-in teachers may change it (row level security still limits them to their own lessons)
grant insert, update, delete on public.lessons, public.lectures, public.materials to authenticated;

-- the teacher dashboard and CSV export read student data (students themselves never can)
grant select on public.students, public.progress, public.answers to authenticated;

grant execute on function public.owns_lesson(text), public.owns_lecture(text) to authenticated;

-- make the API notice the new tables and columns right away
notify pgrst, 'reload schema';

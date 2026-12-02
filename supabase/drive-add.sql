-- Runs from the Dyno Logger app as Dragon Drive drives (the owner's request, 2026-12-02: someone who records pulls with
-- the logger and signs in to Dragon Drive later sees those runs on the Routes map). Run once in the Supabase SQL editor
-- (after setup.sql). Safe to run again.
--
-- Dragon Drive keeps a person's own drives in their snapshots row (data.drives) and syncs that whole row. The logger
-- keeps each run on the phone (CSV, GPX, session.json), so it has the GPS but has never sent it. These two functions let
-- the logger add one run to data.drives without downloading or rewriting anything else, the way garage_put does for the
-- garage. Dragon Drive's sync merges drives by id, so on its next sync the run is an ordinary drive: on the Routes map,
-- with its stats, and private until the owner changes it.
--
-- drive_add(d) appends d to data.drives and returns
--   'ok'       added
--   'exists'   a drive with that id is already there (sending again does nothing)
--   'deleted'  the owner deleted it in Dragon Drive (its id is in data.deleted); it is never added back
--   'none'     the account has no Dragon Drive data yet: the row is made with just this drive, which Dragon Drive
--              merges in when it first syncs
-- The logger sends only runs the owner picked, as {id, who:'me', title, vehicle, source, start, pts, stats}: pts in
-- Dragon Drive's point format, thinned the same way, and stats from TurboloserKit's DriveStats, which is checked against
-- Dragon Drive's analyze() (contract/drive-stats.sample.json). It is always stored private ('vis' = 'private'), so
-- Dragon Drive never shares it until the owner does.
--
-- drive_status(ids) answers 'have', 'deleted' or 'missing' for each id. Dragon Drive writes its whole row, so a run added
-- while a Dragon Drive device was between reading and writing it can be dropped; the logger asks again later and sends
-- any 'missing' run again.
--
-- Both run as the caller (security invoker), so the snapshots row-level security still applies: only your own row.
create or replace function public.drive_add(d jsonb)
returns text language plpgsql security invoker set search_path = public as $$
declare
  cur jsonb;
  id text := d->>'id';
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if jsonb_typeof(d) <> 'object' or id is null or length(id) > 64 or jsonb_typeof(d->'pts') <> 'array'
     or jsonb_typeof(d->'stats') <> 'object' or jsonb_typeof(d->'start') <> 'number' then
    raise exception 'Bad drive' using errcode = '22023';
  end if;
  if octet_length(d::text) > 1500000 then raise exception 'Drive is too large' using errcode = '22001'; end if;
  d := d || jsonb_build_object('who', 'me', 'vis', 'private', 'title', left(coalesce(d->>'title', 'Dyno Logger run'), 120));
  select data into cur from snapshots where user_id = auth.uid() for update;
  if cur is null then
    insert into snapshots (user_id, data) values (auth.uid(), jsonb_build_object(
      'v', 2, 'updated', 0, 'settingsAt', 0, 'deleted', '[]'::jsonb, 'drives', jsonb_build_array(d), 'routes', '[]'::jsonb,
      'settings', jsonb_build_object('vehicles', jsonb_build_array(coalesce(nullif(d->>'vehicle', ''), 'My vehicle')))));
    return 'none';
  end if;
  if coalesce(cur->'deleted', '[]'::jsonb) ? id then return 'deleted'; end if;
  if exists (select 1 from jsonb_array_elements(coalesce(cur->'drives', '[]'::jsonb)) x where x->>'id' = id) then return 'exists'; end if;
  update snapshots set data = cur || jsonb_build_object('drives', coalesce(cur->'drives', '[]'::jsonb) || jsonb_build_array(d)),
    updated_at = now() where user_id = auth.uid();
  return 'ok';
end $$;
revoke all on function public.drive_add(jsonb) from public, anon;
grant execute on function public.drive_add(jsonb) to authenticated;

create or replace function public.drive_status(ids text[])
returns table (id text, status text) language sql stable security invoker set search_path = public as $$
  select i, case
    when coalesce(s.data->'deleted', '[]'::jsonb) ? i then 'deleted'
    when exists (select 1 from jsonb_array_elements(coalesce(s.data->'drives', '[]'::jsonb)) x where x->>'id' = i) then 'have'
    else 'missing' end
  from unnest(ids) i left join snapshots s on s.user_id = auth.uid()
$$;
revoke all on function public.drive_status(text[]) from public, anon;
grant execute on function public.drive_status(text[]) to authenticated;
notify pgrst, 'reload schema';

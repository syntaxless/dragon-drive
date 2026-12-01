-- One garage across Dragon Drive, the Dyno Logger app and the Virtual Dyno website (the owner's request, 2026-12-01:
-- one account and one garage for all three, each still usable on its own). Run once in the Supabase SQL editor
-- (after setup.sql). Safe to run again.
--
-- Dragon Drive keeps the whole account (drives, routes, settings) in one snapshots row. The logger and the dyno only
-- share the garage, so this function lets them replace just settings.vehicles and settings.garage, without downloading
-- or rewriting anyone's drives. It is a compare-and-set: it writes only if settingsAt is still the value the caller read
-- (`base_at`), so a Dragon Drive edit in between is never overwritten; the caller reads again, merges and retries.
-- Returns 'ok', 'stale' (read again), or 'none' (the account has no Dragon Drive data yet: the row is created with
-- just the garage, which Dragon Drive merges in when it next syncs).
-- It runs as the caller (security invoker), so the snapshots row-level security still applies: only your own row.
create or replace function public.garage_put(base_at numeric, at numeric, vehicles jsonb, garage jsonb)
returns text language plpgsql security invoker set search_path = public as $$
declare
  cur jsonb;
  st jsonb;
  pick text;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if jsonb_typeof(vehicles) <> 'array' or jsonb_array_length(vehicles) = 0 or jsonb_array_length(vehicles) > 100
     or jsonb_typeof(garage) <> 'object' then
    raise exception 'Bad garage' using errcode = '22023';
  end if;
  if octet_length(garage::text) > 200000 then raise exception 'Garage is too large' using errcode = '22001'; end if;
  select data into cur from snapshots where user_id = auth.uid() for update;
  if cur is null then
    insert into snapshots (user_id, data) values (auth.uid(), jsonb_build_object(
      'v', 2, 'updated', at, 'settingsAt', at, 'deleted', '[]'::jsonb, 'drives', '[]'::jsonb, 'routes', '[]'::jsonb,
      'settings', jsonb_build_object('vehicles', vehicles, 'vehicle', vehicles->>0, 'garage', garage)));
    return 'none';
  end if;
  if coalesce((cur->>'settingsAt')::numeric, 0) <> base_at then return 'stale'; end if;
  st := coalesce(cur->'settings', '{}'::jsonb);
  -- Dragon Drive's current car must stay one of the cars.
  pick := st->>'vehicle';
  if pick is null or not (vehicles ? pick) then pick := vehicles->>0; end if;
  st := st || jsonb_build_object('vehicles', vehicles, 'vehicle', pick, 'garage', garage);
  update snapshots set data = cur || jsonb_build_object('settings', st, 'settingsAt', at), updated_at = now()
    where user_id = auth.uid();
  return 'ok';
end $$;
revoke all on function public.garage_put(numeric, numeric, jsonb, jsonb) from public, anon;
grant execute on function public.garage_put(numeric, numeric, jsonb, jsonb) to authenticated;
notify pgrst, 'reload schema';

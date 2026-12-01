-- Shared dyno numbers on vehicle pages (the owner's request, 2026-12-01): a vehicle's Advanced settings (curb weight,
-- driver + cargo, drag coefficient, frontal area, rolling resistance, drivetrain loss, fuel tank, throttle for a pull,
-- RPM per speed) can be shown on its public page, but only when its owner turns on "Share these numbers" for that
-- vehicle. Off by default, and never for a private vehicle: the app then sends null. Values are in Dragon Drive's fixed
-- units (kg, m2, %, L, RPM per MPH), the same keys as settings.garage[name].dyno (see contract/README.md).
-- Run once in the Supabase SQL editor (after vehicle-pages.sql). Safe to run again. Until it is run, the app publishes
-- vehicles without the numbers.
alter table public.vehicles add column if not exists dyno jsonb;
alter table public.vehicles drop constraint if exists vehicles_dyno_check;
alter table public.vehicles add constraint vehicles_dyno_check
  check (dyno is null or (jsonb_typeof(dyno) = 'object' and octet_length(dyno::text) <= 1000));
notify pgrst, 'reload schema';

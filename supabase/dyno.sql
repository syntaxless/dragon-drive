-- Dyno runs from the Dyno Logger app (the owner's request, 2026-12-01): a run's dyno peaks and curve, posted to your feed
-- from the logger with "Post to Dragon Drive". They live in the drives table as kind = 'dyno', so kudos, comments,
-- visibility and reports work on them unchanged. No GPS: pts is always empty, and stats holds
-- {hp, hpAt, tq, tqAt, whp, boost, axis, pull, pulls, curve:[[x,hp,tq,whp,boost,s],...], link, k}
-- (contract/dyno-run.sample.json; readers use the first 4 columns of a row and ignore the rest). Run once in the Supabase SQL editor
-- (after social.sql). Safe to run again.
alter table public.drives drop constraint if exists drives_kind_check;
alter table public.drives add constraint drives_kind_check check (kind in ('drive','post','dyno'));

create or replace function public.guard_dyno() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'dyno' then
    new.pts := '[]'::jsonb;
    if octet_length(new.stats::text) > 20000 then
      raise exception 'Dyno run is too large' using errcode = '22001';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists guard_dyno on public.drives;
create trigger guard_dyno before insert or update on public.drives for each row execute function public.guard_dyno();

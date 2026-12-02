# Ecosystem contract

Dragon Drive, the Dyno Logger iPhone app (syntaxless/virtual-dyno-logger) and the Virtual Dyno website
(syntaxless/virtual-dyno, dyno.turboloser.co) share one account and one garage. Each app works on its own with no
account; signed in, they read and write the same data. This folder is the one description of that data. The apps are
written in different languages, so nothing here is shared code: each app has a check that compares itself with these
files, and a change here that an app doesn't follow fails that app's check.

| File | What it is |
| --- | --- |
| `fields.json` | The per-car dyno fields: key, stored unit, allowed range, and the matching field in the dyno and the logger |
| `garage.sample.json` | `settings.vehicles` and `settings.garage` as stored, with every key a car can have |
| `dyno-run.sample.json` | One dyno run as posted to Dragon Drive and carried by a share link |
| `drive-stats.sample.json` | A drive's points and the stats Dragon Drive's `analyze()` gives for them; TurboloserKit's `DriveStats` must give the same |
| `check.mjs` | Dragon Drive's check (CI: `.github/workflows/contract.yml`) |

The logger runs `tools/check_contract.py` and a Core test against these files in its CI; the dyno runs
`tools/contract.py` (needs a checkout of this repo next to it).

## Account

- One Supabase project (Dragon Drive's). Sign-in is Supabase email code (OTP) or password.
- **Sign up anywhere.** Dragon Drive, the logger and the dyno all send the code with `create_user: true`, so the first
  code makes the account. The @handle is Dragon Drive's and is asked for only when you first use its social side
  (posting, following). The logger asks for one only before posting a run.
- Each app keeps its own session (Dragon Drive in its page storage, the logger in the Keychain, the dyno in
  `localStorage` `dyno-account`). Signing out of one does not sign out of the others.

## Garage

The garage lives in the account's snapshot row (`snapshots.data.settings`): `vehicles` (names, in order) and
`garage[name]`. Dragon Drive writes the whole snapshot; the logger and the dyno write only the garage, with
`garage_put` (`supabase/garage-sync.sql`), a compare-and-set on `settingsAt` that never touches drives.

A car (`garage[name]`):

| Key | Who sets it | Meaning |
| --- | --- | --- |
| `key` | whoever creates the car | A random id that never changes, even on a rename. Apps match cars by it (rule 6). Public photo paths use it |
| `priv` | Dragon Drive, default `true` for cars made in the logger or dyno | Hidden from the public profile |
| `dyno` | all three | The dyno fields in `fields.json`, in its fixed units. A missing key means not set |
| `pubDyno` | Dragon Drive (Advanced settings) | Show `dyno` on the public vehicle page. Off unless turned on; never for a private car |
| `photoAt` | Dragon Drive, the logger | When the cover photo was last set (ms). The photo is `photos/<uid>/veh:<name>` in the private bucket |
| `photos`, `about`, `pubPhoto` | Dragon Drive | Extra photos, description, what is published |

Rules every app follows:

1. **Keep what you don't use.** When saving a car, start from the car as stored and change only your own keys. Never
   rebuild an entry from scratch, so `pubDyno`, `photos` and any key added later survive.
2. **Store in the fixed units, convert on screen.** Weights in kg, tank in litres, RPM per MPH, whatever the screen
   shows. Round only when showing (the logger rounds a kg-to-lb round trip to 0.1 lb so it doesn't look like an edit).
3. **Stay in range.** A value outside `fields.json`'s range is not stored.
4. **Dyno numbers are optional.** No app requires them. Sharing them publicly is the owner's per-car choice
   (`pubDyno`); `public.vehicles.dyno` (`supabase/vehicle-dyno.sql`) holds the shared copy.
5. **Merge, don't overwrite.** A field changed on one side wins over no change on the other; when both changed it, the
   later edit wins (the logger's `GarageSync.merge`). The dyno website writes only fields it measured or you typed.

6. **Find a car by its `key`.** A car's name can change (Dragon Drive renames it and moves its photo and drives); its
   `key` never does. The logger and the dyno find a car by `key` first and by name only when one side has no key yet
   (the logger ignoring case and punctuation, the dyno ignoring case). A car renamed in Dragon Drive takes the new name
   in the logger (with its details and photo, and its old runs still find it) and in the dyno's Your Garage. Whoever
   writes a car that has no `key` gives it one.

Known gap: the logger syncs only the cover photo, not `photos`.

Tire size is stored as the sidewall's three numbers (`tireWidthMm`, `tireAspectPct`, `wheelIn`) with the pull gear's
`gearRatio` and `finalDrive`. The dyno works out RPM per MPH from them only for a run with no RPM; a measured or typed
`rpmPerMph` always wins. `tankL` is the tank's size; the fuel level is per run (OBD-II PID 0x2F or typed) and is not
stored with the car. `fuelLbPerGal` is the fuel type as its weight (gasoline 6.1, E30 6.21, E50 6.33, E60 6.38, E85 6.52, diesel 7.1 lb per US
gallon); each app shows the names. The octane or blend of one run (91, 93, E30, race gas) is a label on the run, not a
car field, and is never used in the math.

## Dyno run

See `dyno-run.sample.json`. A row of a curve is `[x, hp, tq, whp, boost, s]` everywhere: the share link's `c`, a
Dragon Drive post's `stats.curve` and the logger's share card. Readers take rows of 4 or more columns and ignore the
ones they don't use, so a column can be added at the end without breaking anyone. A post carries no GPS (`pts` is
always empty).

## Drives from the logger

A logger run can become a Dragon Drive drive, so its route shows on the Routes map. It is the owner's choice, run by
run (also for runs recorded before signing in), and nothing is sent otherwise. The logger calls `drive_add`
(`supabase/drive-add.sql`) with one drive as Dragon Drive stores it in `snapshots.data.drives`:

- `id` `dl-<run folder name>`, so sending the same run twice does nothing
- `title`, `vehicle` (the car's name as in the garage), `source` ("Dyno Logger" and the GPS used), `start` (ms)
- `pts`: `[lat, lon, t ms, speed m/s, altitude m|null, gLong|null, gLat|null, gTotal|null]`, thinned like Dragon
  Drive's `thin()` (a point every 8 m or 3 s, and wherever the car stops or moves off)
- `stats`: `analyze()`'s output, worked out on the phone from the full-rate track by TurboloserKit's `DriveStats`,
  which must match `analyze()` on `drive-stats.sample.json` (`check.mjs` checks Dragon Drive's side, the kit's tests
  the other)

The server stores it with `vis: "private"`. A drive deleted in Dragon Drive is never added back (`deleted`).
`drive_status` tells the logger which sent runs Dragon Drive still has.

## Changing the contract

Change the file here, then each app in the same round: Dragon Drive's `DYNO_FIELDS`, the logger's `VehicleProfile`
and `GarageSync`, the dyno's `FIELDS` and `CARMAP`. Each app's check says what is out of step.

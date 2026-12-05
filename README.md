# Dragon Drive

**Drive your junk.** Put miles on your project car.

A Strava-style logbook for driving. Record a drive with your phone or a performance GPS, see the route, elevation and g-force, time your runs, share drives in a feed with kudos and comments, and post a share card with your photo.

Live at https://dragondrive.turboloser.co

## What it records

- **Every drive:** distance, moving and elapsed time, average and top speed, elevation gain and profile, max acceleration, braking and lateral g (with a friction-circle plot).
- **Timed runs**, detected automatically: 0–60 mph, 60–130 mph, 60 ft, ⅛ mile and ¼ mile (with trap speeds). Runs start when the car moves off from a stop (no rollout subtracted). Phone GPS logs about once a second, so those times are estimates; a 10–25 Hz device gives accurate ones.
- **Routes:** a map of every road you've driven, grouped by area. There are no leaderboards, so nobody is racing anyone on public roads.
- **Map styles:** routes are drawn over vector street maps (MapLibre GL with free OpenFreeMap tiles, no API key) in Streets, Light, Dark, Synthwave or Game Boy styles, or over a plain grid or solid color. Game Boy is drawn in chunky 3 px pixels in its four greens, with LCD scan lines. The choice applies to drive pages, the feed, the Routes tab and share cards. Inside the Claude preview only grid and solid color are available.
- **Planned routes:** on the Routes tab, tap stops on a map to plan a route. Roads mode snaps each leg to streets with the free OSRM router (OpenStreetMap data); Straight mode joins stops directly for water, trails or tracks. Share a route by link or to followers, and anyone can tap Follow to get the same line on their driving screen.
- **Photos and share cards:** attach a photo to a drive, then export a 1080 × 1350 card with the photo, route, your avatar and key numbers.
- **Drive videos:** film the road while recording (exact sync), or import any clip and line it up; Dragon Drive burns in speed, g-force, the route, elevation, compass heading and timed runs and exports an MP4. Two looks (Dragon Drive and Retro HUD), four speed styles (bar, ring, needle, digital), and each widget can be turned off. The widgets and the GoPro reader are [Video Overlay](https://github.com/syntaxless/video-overlay)'s widget module, vendored in `vendor/video-overlay/`; Dragon Drive adds the timed runs and title on top. Inside the Claude preview, which can't load local files, the overlay and GoPro import don't work. Where the browser has WebCodecs (recent Safari, Chrome, Edge), export re-encodes the clip frame by frame, faster than real time and with the original audio; otherwise it plays the clip once and records it.
- **Accounts:** email sign-in syncs profile, garage, drives and photos across devices and unlocks following friends. Sign out and in to switch accounts; each account's data stays separate on the phone. The same account signs in to the [Dyno Logger](https://dynologger.turboloser.co) app and the [Virtual Dyno](https://dyno.turboloser.co), which share its garage (cars, their dyno fields and cover photos) through `supabase/garage-sync.sql`.

## Data sources

| Source | How | Notes |
| --- | --- | --- |
| Phone GPS | Browser geolocation | About 1 Hz. Works everywhere, including iPhone. |
| Phone motion sensors | `devicemotion`, gravity removed | Peak horizontal g between GPS fixes. Mount the phone firmly. |
| RaceBox Mini / Mini S / Micro | Web Bluetooth, RaceBox BLE protocol (UBX-framed data message, class 0xFF id 0x01) | Position, speed, altitude and the device's own accelerometer at up to 25 Hz. |
| GoPro (HERO5 and later with GPS) | Import the MP4. The app reads the GPMF telemetry track (GPS5, or GPS9 on HERO11+) straight from the file | Route, speed and altitude at up to 18 Hz, plus the GoPro clock to line the video up exactly for the overlay. Nothing is uploaded. |
| Dragy | Web Bluetooth, NMEA | Experimental. Dragy doesn't publish its protocol; we try standard NMEA sentences. Needs testing with a real unit. |
| Other Bluetooth GPS | Web Bluetooth, NMEA (RMC + GGA) | Any receiver that streams NMEA over a BLE serial service. |

Web Bluetooth works in Chrome and Edge on Android, Windows, macOS and ChromeOS. iPhone browsers don't support it, so on iPhone use Phone GPS on the website, or the iPhone app, which connects to Bluetooth devices natively.

## Run it

It's a static, installable web app with no build tools.

- **Locally:** `python3 -m http.server` in this folder, then open http://localhost:8000. Browsers only allow GPS and Bluetooth on `localhost` or HTTPS.
- **On your phone:** open the live site and use "Add to Home Screen".
- **iPhone app:** on the App Store at https://apps.apple.com/us/app/dragon-drive-drive-logging/id6836188788 (live 2026-12-05; `APPSTORE` in `index.html`, linked from the You page footer and the Bluetooth notice, website only). Build notes: [native/README.md](native/README.md).


## Files

| File | What it is |
| --- | --- |
| `app.html` | The whole app (markup, styles, script). Edit this one. |
| `build.sh` | Wraps `app.html` into `index.html` with the PWA head tags. Run `sh build.sh` after editing. |
| `index.html` | Generated page that gets served. |
| `manifest.webmanifest`, `sw.js`, `icon.svg` | Install metadata, offline cache, app icon. |
| `icon-256.png` | PNG of the icon for emails. |
| `supabase/` | Database setup and Burnout's sign-in email template. |
| `contract/` | The account, garage and dyno-run format shared with the Dyno Logger app and the Virtual Dyno, with sample files each app is checked against. |
| `privacy.html`, `terms.html`, `support.html` | Privacy Policy, Terms of Use and Support pages (linked from the app and the App Store listing). |
| `native/` | The iOS app (Capacitor). See `native/README.md` and `native/APP_STORE.md`. |
| `vendor/fonts/` | The app's fonts (SIL Open Font License, `OFL.txt`), served locally so the app works offline. |
| `vendor/maplibre/` | MapLibre GL JS 4.7.1 (BSD-3-Clause), served locally so it works offline. |
| `vendor/video-overlay/` | Video Overlay's widget module (MIT), built from syntaxless/video-overlay. Refresh it with `sh vendor-overlay.sh ../video-overlay`, then `sh build.sh`; never edit the copy. |
| `vendor-overlay.sh` | Rebuilds and copies that module from a video-overlay checkout. |
| `vendor/mediabunny/` | Mediabunny 1.61.3 (MPL-2.0), unmodified, loaded only when a video is exported. |
| `CNAME` | Custom domain for GitHub Pages. |

## Current limits

- Drives live on the device (localStorage; photos and videos in IndexedDB) and sync through your account if you sign in. Videos stay on the device that filmed them. The storage keys still say `roadtripper` on purpose, so drives recorded before the rename are kept. The other drivers you see are labelled example data.
- The feed shows your drives and the examples; seeing friends' drives needs a shared feed on top of the account backend.

## Account sync (optional)

Sync uses a free [Supabase](https://supabase.com) project with email sign-in links. Until it's set up, the app stays device-only and the sync panel is hidden.

1. Create a Supabase project and run `supabase/setup.sql` in its SQL editor.
2. Authentication → URL Configuration: set Site URL to `https://dragondrive.turboloser.co` and add it to Redirect URLs.
3. Authentication → Email Templates → Magic Link: paste `supabase/magic-link-email.html` (subject "Your keys, from Burnout 🔥"). It includes the `{{ .Token }}` code so people using the iPhone Home Screen app can type it (links open in Safari, which keeps separate storage).
4. Copy the Project URL and the anon public key into `CLOUD` near the top of the script in `app.html`, then run `sh build.sh`.

**Database scripts.** After `setup.sql`, run the rest of `supabase/` in the SQL editor in this order, one at a time. Each one expects the ones before it.

| # | Script | What it adds |
|---|---|---|
| 1 | `setup.sql` | One synced snapshot per account, and the private photo bucket. |
| 2 | `social.sql` | Profiles, following, shared drives, kudos, comments, public garage. Visibility rules live in the database, so the app can't show a drive to someone who isn't allowed to see it. |
| 3 | `vehicle-pages.sql` | Vehicle descriptions and extra photos. |
| 4 | `follow-burnout.sql` | Everyone follows @burnout. |
| 5 | `announcements.sql` | Verified accounts can post announcements to every feed. |
| 6 | `routes.sql` | Planned routes you can share so a cruise follows the same line. |
| 7 | `stats-dashboard.sql` | The stats panel for verified accounts at the top of the feed. |
| 8 | `safety.sql` | Delete account, Report and Block, and when someone accepted the Terms (needed for the App Store). Reports email burnout@turboloser.co (same Resend key as the signup emails); handle them with the queries in `supabase/moderation.sql`. |
| 9 | `signup-email.sql` | Optional. Store the Resend API key in the Vault first with `select vault.create_secret('re_…', 'resend_api_key');`. Every time someone picks their @handle, burnout@turboloser.co gets "@handle has signed up!" with a link to their profile. |
| 10 | `dyno.sql` | Dyno runs posted from the Dyno Logger app. |
| 11 | `garage-sync.sql` | One garage shared with the Dyno Logger app and the Virtual Dyno website (`garage_put`). Both need it. |
| 12 | `vehicle-dyno.sql` | A vehicle's dyno numbers on its public page, only when its owner turns on sharing. |
| 13 | `drive-add.sql` | Dyno Logger runs the owner picks, added as private drives so they show on the Routes map (`drive_add`). The logger needs it. |

`social.sql` repeats scripts 3 to 7 and `dyno.sql` inside it, but not 8, 9 or 11 to 13, so run every script in the list even on a new project.

**Do not run `social.sql` or `follow-burnout.sql` again on a project that already has them.** Both make every account follow @burnout again, including people who unfollowed him. The other scripts are safe to run again.

The rest of `supabase/` is not schema: `burnout.sql` creates Burnout's account once, `moderation.sql` holds report queries, `stats.sql` is a read-only report and `magic-link-email.html` is the sign-in email template.

Supabase's built-in email sender is rate-limited to a few emails an hour and can't change the From name. To send as Burnout, add custom SMTP under Authentication → Emails (e.g. Resend, free tier) with sender name `Burnout from Dragon Drive` and an address like `burnout@turboloser.co`; the email provider will ask you to add a couple of DNS records for turboloser.co.

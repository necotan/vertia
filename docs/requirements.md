# Requirements Specification

This document is the source of truth for what Vertia does and why. Storage formats (IndexedDB schema, session file, weather data, local settings) are in `docs/data-model.md`. How to work in this repository (commands, coding and i18n rules) is described in `CLAUDE.md`. UI text is referenced by translation key (`messages/ja.json` / `messages/en.json`); see those files for the actual wording.

## Glossary

| Term | Code | Meaning |
|---|---|---|
| Session | `DriveSession`, store `sessions`, route `/sessions` | One recording from "start recording" to "stop recording", including its GPS points and motion chunks. Shown in the UI as `nav.sessions`. |
| Measuring | `DrivePhase` `starting` / `calibrating` / `ready` | Sensors are running and values are displayed on the drive screen, but nothing is saved. |
| Recording | `DrivePhase` `recording`, `SessionStatus` `recording` | Sensor data is being saved to a session. |
| GPS point | `GpsPoint` | One position fix stored in a session. |
| Motion chunk | `MotionChunk` | About one second of motion samples stored together as columns. |
| Summary | `SessionSummary` | Aggregated values of a session (distance, duration, speed statistics, max G). |
| Calibration | `SessionCalibration` | Gravity vector and vehicle forward direction used to convert motion data into G-force. |
| Weather | `SessionWeather` | Weather stored with a session (see 5 and `data-model.md` §3). |
| Session file | `format: "vertia-session"` | The export file of one session (see `data-model.md` §2). |
| Drive screen | `/drive`, `DriveScreen` | The screen used while driving (see 7.1). |
| Session detail screen | `/sessions/detail`, `SessionDetailScreen` | The review screen of one session (see 7.2). |
| Share card | `/sessions/share`, `ShareCardScreen` | An image made from a user's photo with the session's route and statistics drawn over it (see 7.7). |

The term "drive log" is not used; use "session".

## 1. Overview

A web app (PWA) that displays speed and G-force in real time using the GPS and motion sensors (accelerometer and gyroscope) of a smartphone mounted on the dashboard or similar while driving. It includes recording and reviewing sessions.

- **App name (repository name)**: Vertia (pronounced "ヴァーティア")
- **Distribution**: PWA (Progressive Web App) only. The app will not be wrapped as a native app (Capacitor, etc.).

## 2. Usage Scenario and Legal Considerations

- The smartphone is **mounted** on the dashboard or a holder. The driver does not hold it and only glances at it momentarily.
- The app is designed for this usage. Compliance with traffic laws is the driver's responsibility (see the Disclaimer in README.md).
- Driving analysis on race circuits is also kept in view as a use case.

In-app notice: on every launch, a full-screen safety notice (`LaunchDisclaimer`, keys under `disclaimer`) covers the app until the user taps `disclaimer.accept`. It is part of the launch sequence: it fits on one screen and does not scroll. It summarizes the Disclaimer in README.md (no operation while driving, values are estimates, traffic laws, use at your own risk) and states that using the app means agreeing to it. It cannot be dismissed with Escape or by tapping outside. The dismissal is kept only in memory, so it is not shown again on in-app navigation but is shown again after the page reloads or the app restarts; nothing is stored. The drive screen also shows `drive.startHint` before measuring starts.

## 3. Supported Devices

| Device | Support level |
|---|---|
| iOS Safari | Primary |
| Android Chrome | Secondary |
| PC (any browser) | Drive features are out of scope because the sensors are unavailable (decided by feature detection, not by screen size) |

On PC, only session review (viewing sessions imported from session files) is in scope.

Feature detection (`lib/sensors/capabilities.ts`, `DriveController`):

- Static check: secure context, `navigator.geolocation`, and `DeviceMotionEvent` must all exist.
- Runtime check: after the motion permission is granted, at least one `devicemotion` event with values must arrive within 2 s. Desktop Chrome exposes `DeviceMotionEvent` but delivers no values, so it fails here.
- Any device that passes both checks may use the drive features. Screen size is never used.
- The entry to the drive screen (`home.startDrive`, `/drive`) is shown on every device. The checks run when `drive.start` is tapped; on failure the screen shows `drive.errors.unsupported` or `drive.errors.motionUnavailable`.

## 4. Technology Stack

- **Framework**: Next.js (App Router) + React + TypeScript
- **Styling**: Tailwind CSS (with tw-animate-css for animation utilities)
- **Icons**: lucide-react
- **UI primitives**: Radix UI (dialogs)
- **Fonts**: next/font (Geist and Noto Sans JP for labels, Chivo Mono for numbers; also loaded into the Canvas)
- **Drive screen rendering**: direct Canvas API drawing (not through React re-rendering, to avoid performance degradation from high-frequency updates)
- **Screen sleep prevention**: Screen Wake Lock API
- **Local storage**: IndexedDB via Dexie.js (`dexie`, with `dexie-react-hooks` for live queries)
- **Map (session detail and map screens)**: MapLibre GL JS + OpenFreeMap
  - Reason: no API key and no usage limits. Preferred over the official OSM tiles because it works better with offline caching.
- **Hexagonal grid (map screen)**: h3-js (H3)
  - Reason: a standard global grid with stable cell IDs that can be cached per session, and it can merge cells into one outline (`cellsToMultiPolygon`). Runs locally; no network access.
- **Municipality and prefecture boundaries (map screen), and the wards of designated cities (share card place only)**: National Land Numerical Information, Administrative Areas (N03, MLIT), simplified with mapshaper (dev dependency) by `scripts/generateBoundaries.mjs` into `public/boundaries/`. Each municipality also has its type (`kind`: city, town, village, ward) from the end of its name.
  - Reason: open data (CC BY 4.0) with polygons and official codes for every municipality. The OpenFreeMap tiles have boundary lines only, without areas or names. The raw data is about 600 MB, so it is simplified once at development time and served as static files.
  - English names: N03 has no English names, so they come from Japan Post's romanized postal code data (`KEN_ALL_ROME.CSV`, freely distributable). The script keeps the name without its type (市, 町, 県, and so on), writes the syllabic n as "n" before b, m, and p (Gunma, not Gumma), drops the doubled long vowels that the data writes since its February 2026 edition (OO, OU -> O, UU -> U: Yubari, Chuo), and writes っch as "tch" (Kutchan). Names that the postal data lacks are set in the script.
- **Charts**: Recharts (speed chart on the session detail screen, monthly distance chart on the home screen)
- **Weather**: Open-Meteo
  - Reason: no API key and free for non-commercial use. Used to get the weather, temperature, humidity, surface pressure, wind speed, and wind direction when recording starts.
- **Internationalization**: next-intl (EN/JP). Client-side only, without locale routing; the locale is decided in the browser (`lib/i18n/config.ts`, `lib/i18n/I18nProvider.tsx`).
- **Theme**: next-themes (light/dark/system)

## 5. Data Storage Policy

- Sessions are stored **only locally in IndexedDB**. There is no cloud sync, no server-side database, and no authentication.
- Viewing on other devices such as a PC is done with export/import (writing a session file and loading it manually). See `data-model.md` §2.
- All sessions and settings can be written to one backup file and loaded back from the settings screen (§7.5, `data-model.md` §2.1). On iOS, removing the Home Screen app deletes its data, so this is the way to keep data across reinstalling or changing devices.
- Recording is started and stopped **manually only** (automatic detection by speed thresholds or similar is not adopted).
- The app communicates with exactly two external services. Session data (GPS points, motion chunks) is never sent.
  - OpenFreeMap: map styles and tiles, only on the session detail and map screens. Tile requests reveal the displayed area at tile precision; coordinate rounding does not apply to them.
  - Open-Meteo: weather. Only coordinates rounded to 2 decimal places (about 1 km) are sent.
- Boundary data (`public/boundaries/`) is served from the app's own origin, so it is not an external request. Only the files for the region at the map center are fetched.
- The weather, temperature, humidity, surface pressure, wind speed, and wind direction at the start of recording are stored in the session and shown on the session detail screen. Sessions without weather are treated as having no weather.
  - The stored value is the latest weather the app holds when recording starts (fetched while measuring, at most 15 minutes earlier). If none is held yet, the first value fetched after recording starts is used. It is written once per session.
  - A weather fetch failure never stops recording.
- Sessions left in `recording` (for example, when the app is closed during recording) are recovered as `interrupted`. See 11.4.

## 6. Sensor Recording

- **GPS**: device native rate (effectively 1 Hz). `watchPosition` with `enableHighAccuracy: true`, `maximumAge: 0`, `timeout: 15000`.
- **Accelerometer**: recorded at 50-60 Hz without decimation (to keep the precision needed for circuit driving analysis).
  - Every `devicemotion` event is stored. The app does not enforce or verify the rate; the actual rate depends on the device (see 9).
  - Each sample stores `accelerationIncludingGravity`, and also `acceleration` and `rotationRate` (gyroscope) when the device provides them.
- **Speed**: the speed reported by the device. Negative or non-finite values are treated as missing; when missing, speed is computed from the distance and time to the previous GPS point.
- **Calibration**: when measuring starts (and on `drive.recalibrate`), the gravity vector is averaged over at least 1.5 s and at least 20 samples while the vehicle is stopped. If its magnitude differs from standard gravity (9.80665 m/s²) by more than 3 m/s², calibration restarts.
- **Forward direction**: until estimated, the vehicle's forward direction is assumed to be opposite to the screen normal (screen facing the driver), or the device's top edge when the device lies flat. While driving, the forward direction is estimated from the motion data and saved to the session's calibration. The estimation uses the yaw rate from `rotationRate` to detect straight driving; when the device provides no `rotationRate`, the forward direction is not estimated and the assumed direction is kept.
- **G-force**: lateral and longitudinal G are the gravity-removed acceleration projected onto the vehicle's right and forward axes, divided by standard gravity. Displayed values use a first-order low-pass filter with a 150 ms time constant; the max G values in the summary use the same filtered values.

## 7. Screen Specifications

| Route | Screen | Section |
|---|---|---|
| `/` | Home | 7.3 |
| `/drive` | Drive | 7.1 |
| `/sessions` | Sessions | 7.4 |
| `/sessions/detail?id=<sessionId>` | Session detail | 7.2 |
| `/sessions/share?id=<sessionId>` | Share card | 7.7 |
| `/map` | Map | 7.6 |
| `/settings` | Settings | 7.5 |

The bottom navigation (`nav.home`, `nav.sessions`, `nav.map`, `nav.settings`) is shown on every screen except `/drive`, `/map`, and `/sessions/share`.

### 7.1 Drive Screen

- Display modes: `street` (default) and `circuit`. The mode changes only what is drawn; the recorded data is the same. It is chosen on the settings screen (see 7.5), not on the drive screen, because it is rarely switched.

  | Item | `street` | `circuit` |
  |---|---|---|
  | Portrait height, speed : G-meter | 4.5 : 5.5 | 3 : 7 (the meter is drawn at 92% of the size that fits) |
  | G-meter full scale | 1.0 G | 1.5 G |
  | Values around the G-meter | Current G per direction | Max G per direction (`drive.canvas.gPeak`, while recording only) |
  | Bottom row | Distance, average speed, max speed | Average speed, max speed, combined G |
  | Compass tape | Shown | Not shown |

  - The street full scale is smaller because everyday driving rarely exceeds 0.5 G, which would barely move the dot at 1.5 G.
- Primary display:
  - **Circular G-meter**: G-force is shown by the dot's offset from the center. Rings are drawn every 0.5 G up to the full scale. The dot leaves a trail of the last 1.5 s.
  - **Speed**: shown as the largest numeric text on the screen.
- Auxiliary information (drawn smaller than the speed value):
  - Distance (`drive.canvas.distance`)
  - Average speed (`drive.canvas.avg`)
  - Max speed (`drive.canvas.max`)
  - GPS accuracy (`drive.canvas.gpsAccuracy`; `drive.canvas.gpsWaiting` until the first fix)
  - Combined G magnitude (`drive.canvas.gMagnitude`)
  - Heading: a horizontal compass tape like the ones at the top of FPS game screens, with ticks every 5°, degrees every 15°, and the 8 directions (`common.directions.*`, all in the same color), covering about 35° on each side of the current heading and fading toward both ends. Below the tape, a chevron (the shape of lucide `chevron-up`) marks the center, followed by the current heading in degrees and its 8-point direction.
    - The heading is the direction the device faces, from its compass (`deviceorientationabsolute` on Android, `webkitCompassHeading` on iOS), so it follows the device when it turns in place. It is the direction of the back of the device (forward when mounted facing the driver), or of its top edge when the device lies flat. The iOS permission is requested together with the motion permission; denying it does not stop measuring.
    - When no compass value arrives for 2 s, the GPS course is used instead (`coords.heading`, or the bearing from the previous fix when the device gives none), only at 1 m/s or faster. When the GPS course is unavailable (stopped, GPS lost), the last heading is kept and its value is dimmed. Before the first heading (including while waiting for permission), the tape is drawn in the placeholder color and the value is not drawn.
    - The compass is magnetic and can be off near magnetic phone mounts or inside the car body.
  - Elapsed recording time (while recording only)
  - Distance, average speed, max speed, and max G per direction are shown only while recording and are cleared when recording stops. Median speed is shown only on the session detail screen.
  - Max G per direction starts over when the forward direction is first estimated during a recording (see 6), because earlier values were split using the assumed direction. The summary is not affected; it is recomputed from the stored data.
- Layout: the compass tape is at the top center, above the top bar (back link, elapsed time, GPS accuracy). In landscape, the tape shares one row with the top bar to leave more height for speed. In `circuit`, the top bar moves up to the top. The content starts about 30 px below the safe area, because iOS Safari blurs content just below the status bar. In portrait, speed is above the G-meter; in landscape, speed and the speed statistics are on the left, and the G-meter is on the right. Safe-area insets are respected.
- Flow and controls:
  - `drive.start` starts measuring: motion permission request, feature detection (see 3), then calibration (`drive.calibrating`).
  - When calibration finishes, `drive.recordStart` and `drive.recalibrate` are available.
  - While recording, `drive.recordStop` is shown (`drive.saving` while saving).
  - `drive.startHint` is shown before measuring starts.
  - The back link is hidden while recording or saving.
- Screen Wake Lock is requested when measuring starts and re-requested when the page becomes visible again. If it fails or is unsupported, `drive.wakeLock.failed` or `drive.wakeLock.unsupported` is shown, and measuring continues.
- The drive screen also **follows the app theme setting (light/dark/system)**.
  - In dark mode, pure black `#000000` is used as the background for OLED displays to optimize power consumption and visibility.
  - In light mode, pure white `#ffffff` is used as the background instead of the light gray page background of the other screens.
- Rendering: the Canvas is redrawn on every animation frame. High-frequency values are held outside React; React is notified only of coarse state changes (phase, error, wake lock status).

### 7.2 Session Detail Screen

- Header: back link, share card button (`sessions.detail.shareCard.button`), export button (`sessions.detail.export.button`), and delete button (`sessions.detail.delete.button`).
  - The share card button is shown only when the session has a summary. It opens the OS photo picker directly (browsers open it only during a tap, so it is opened here, before navigating); after a photo is chosen, `/sessions/share?id=` opens with it.
  - The export button is hidden when the browser lacks `CompressionStream` / `DecompressionStream`.
  - Delete asks for confirmation (`sessions.detail.delete.confirmTitle`, `sessions.detail.delete.confirmMessage`). It removes the session and all of its GPS points and motion chunks in one transaction, then navigates to `/sessions`.
- Title: the session's start date and time.
- Map (route): MapLibre GL JS + OpenFreeMap
  - Styles: `positron`, `bright`, `liberty`, `dark`, `fiord`, `3d` (`liberty` with a 60° pitch). When no style has been chosen, `positron` is used in light mode and `dark` in dark mode. The chosen style is saved (see `data-model.md` §4).
  - Speed-colored route (`sessions.detail.map.speedColors.toggle`, on by default): the route is colored in 10 speed bands. Palette and scale come from the settings (see 7.5).
  - Start and end points: the start is a filled dot labeled `sessions.detail.map.endpoints.start` (filled) above it; the end is a ring with a filled dot in its center, labeled `sessions.detail.map.endpoints.end` (outlined) below it, so both stay readable when they overlap.
  - Fullscreen view and cooperative gestures (`sessions.detail.map.gesture*`).
  - When offline, `sessions.detail.map.offline` is shown instead of the map. When the session has no GPS points, `sessions.detail.map.noPoints` is shown.
- Speed chart: built from GPS points with accuracy of 50 m or better, averaged down to at most 600 points.
- Speed distribution (`sessions.detail.speedDistribution.title`): the share of driving time spent in each of 4 speed bands, shown as a bar and a 2 x 2 legend with whole percentages that add up to 100.
  - Speeds are taken from GPS points with accuracy of 50 m or better and smoothed the same way as the speed-colored route; the time between two points counts toward the band of their average speed. Gaps over 5 s between points are not counted. Time spent stopped falls in the lowest band.
  - The bands change per session: the step is the session's top speed divided by 4, rounded to 10 km/h (`km`) or 5 mph (`mi`), at least one rounding unit. The bands are `< step`, `step-2 x step`, `2 x step-3 x step`, and `>= 3 x step`.
  - Colors are entries 0, 3, 6, and 9 of the map speed palette (7.5).
  - Not shown when no speed can be computed.
- Weather: the weather, temperature, humidity, surface pressure, wind speed, and wind direction at the start of recording (shown only when the session has weather).
  - One card with 3 items per row, in that order. Humidity, pressure, and wind direction are left out when the session lacks them (recorded before they were stored), which leaves one row.
  - Pressure is the pressure at the location (not reduced to sea level), because that is what air density depends on. It is shown in hPa for both distance units. Wind direction is where the wind blows from, as one of 8 compass points.
  - Weather is shown only on the session detail screen. It is not shown on the drive screen or on session cards.
  - The attribution `weather.attribution` (only the name "Open-Meteo", linked to open-meteo.com) is shown right after the weather heading, because Open-Meteo's licence requires a link next to where its data (CC BY 4.0) is displayed.
- Summary:
  - Overview: distance, duration, moving time
    - Moving time (`sessions.detail.movingTime`) is the duration without the time spent stopped. It is computed from the stored GPS points when the screen opens and is not part of `SessionSummary`, so sessions recorded before this item was added also show it.
    - It uses GPS points with accuracy of 50 m or better. The time between two points counts when the speed at the later point is 0.5 m/s or faster. For gaps over 5 s (for example, in a tunnel), the distance between the two points divided by the time is used instead, so a tunnel counts as moving and a stop without GPS does not.
    - Not shown when the session has fewer than two usable GPS points.
  - Speed: average, median, max
  - G-force: max, max lateral, max longitudinal
  - When the session has no summary yet (still recording), `sessions.detail.noSummary` is shown. When the ID is unknown, `sessions.detail.notFound` is shown.

### 7.3 Home Screen

- `home.startDrive` links to `/drive` (shown on every device, see 3).
- Statistics (`home.stats.*`), computed from sessions that have a summary:
  - Distance per month for the last 6 months (months are based on the device's local time)
  - Total distance, number of sessions, total duration
- The 3 most recent sessions (`home.recent.title`).
- When there are no sessions, the empty state (`sessions.empty.*`) is shown without the start action.

### 7.4 Sessions Screen

- All sessions, newest first by start time. Each card shows the start date and time, distance, duration, and max speed.
- Import button (`sessions.import.button`): accepts `.gz` files. On success, the imported session's detail screen opens. Failures show `sessions.import.errors.*` (see `data-model.md` §2).
- When there are no sessions, the empty state (`sessions.empty.*`) is shown with `sessions.empty.action`.

### 7.5 Settings Screen

| Setting | Options | Default |
|---|---|---|
| Language (`settings.language`) | `ja`, `en` | First match in `navigator.languages`, otherwise `ja` |
| Theme (`settings.theme`) | `system`, `light`, `dark` | `system` |
| Distance unit (`settings.distanceUnit`) | `km`, `mi` | `km` |
| Drive screen layout (`settings.driveMode`) | `street`, `circuit` (see 7.1) | `street` |
| Map speed colors (`settings.speedPalette`) | `blue`, `standard` | `blue` |
| Speed color scale (`settings.speedScale`) | `relative` (the session's max speed is the darkest color), `absolute` (fixed thresholds) | `relative` |

- The distance unit also switches the other units: `km` -> km/h, °C, m/s for wind; `mi` -> mph, °F, mph for wind. Values are stored in SI units and converted for display.
- Absolute speed thresholds: `km` 20, 40, ..., 180 km/h; `mi` 10, 20, 30, 40, 50, 60, 75, 90, 110 mph.
- Data section (`settings.data.*`), below the settings: a note that removing the app deletes the data (`settings.data.description`), and two buttons.
  - Export all (`settings.data.export.button`): writes the backup file and shows `done/total` sessions while writing. A failure shows `settings.data.export.failed`.
  - Import (`settings.data.import.button`): accepts `.gz` files (a backup file or a single session file) and shows progress while reading. The result is shown as text below the buttons (`settings.data.import.result.*`); a rejected file shows `settings.data.import.errors.*` as a toast.
  - Without `CompressionStream` / `DecompressionStream`, `settings.data.unsupported` is shown instead of the buttons.

### 7.6 Map Screen

Shows every area the user has driven, as hexagonal H3 cells on a fullscreen map.

- Target sessions: sessions that have a summary (`completed` and `interrupted`). Sessions still recording are excluded.
- Cells: H3 resolution 8 (edge about 0.46 km), from GPS points with accuracy of 50 m or better (same filter as the route, see 11.2). When two consecutive points are in cells that are not neighbors and at most 5 km apart (for example, after a tunnel), the cells between them are filled in.
- Each session's cells are computed once and cached in IndexedDB (`data-model.md` §1). Sessions without a current cache are computed one at a time when this screen opens, and the map updates as each session finishes.
- Drawing: the union of all cells is drawn as one filled outline, without borders between neighboring cells. Below zoom 9, the cells are merged into their resolution 6 parents.
  - The cells and the region outline are placed below the map's labels, so place names stay readable in driven areas.
- On first display, the map opens at the position and zoom saved when it last stopped moving (`data-model.md` §4). Without a saved position, after the computation finishes, it fits the cells of the latest session that has cells (by start time) together with the prefecture they are in. Only the land part of the prefecture that contains the cells is used, so remote islands (such as Ogasawara for Tokyo) do not zoom the map out. If the prefecture cannot be found or its boundaries cannot be loaded, it fits the cells only. With no cells, it shows Japan.
- Loading screen: until the cell computation finishes and the map has rendered its tiles at the fitted bounds, a monochrome loading screen in the app theme covers the map. It shows `map.loading.label` above a progress bar and `map.loading.percent` below it. The percentage combines the cell computation (sessions done) and the map loading (MapLibre script, style, tiles), never decreases, and reaches 100% only when loading is complete. The screen then fades out. The back button and `map.styles.open` are hidden while it is shown and fade in with the map.
- Region: when the map stops moving, the municipality at the map center is shown (the prefecture at zoom 6 to 9; nothing below zoom 6). Designated cities are one region (not split into wards); Tokyo's special wards are separate regions.
  - Its name is shown at the top, between the back button and `map.styles.open`. Its outline is drawn as a line, and a badge with the explored rate (`units.percent`) is placed at the cell center nearest the region's centroid.
  - Explored rate: explored cells whose centers are inside the region, divided by all resolution 8 cells whose centers are inside the region. It is rounded down to one decimal place, so it shows 100.0 only when every cell is explored. The cell count and the badge position are computed when the boundaries are generated.
  - Names: Japanese shows the N03 name (沼津市, 静岡県); English shows the romanized name without its type (Numazu, Shizuoka). The attribution `map.regions.attribution` is added to the map attribution.
- Layout: the same as the session detail map in fullscreen, without the speed colors. A back button (`common.back`, to `/`) is at the top left and `map.styles.open` at the top right. The bottom navigation is hidden.
- Map style: the same styles and saved choice as the session detail screen (7.2). Gestures are not cooperative (one finger moves the map).
- The map is shown even when there are no target sessions (with no cells, it shows Japan). When offline, `map.offline` is shown.

### 7.7 Share Card Screen

Makes an image for sharing a session: the user picks a photo, and the route and statistics are drawn over it.

- Photo: chosen on the session detail screen (7.2) and kept in memory while navigating; `sessions.share.image.change` in the header picks another one. When the screen is opened without a photo (for example, after a reload), it returns to the session detail screen. The photo is drawn on a Canvas in the device, scaled down so its long edge is at most 2560 px; the output keeps the photo's aspect ratio. The photo and the output are never sent anywhere by the app and are not stored. Because the photo is redrawn, its metadata (including EXIF location) is not carried into the output.
- Two blocks are drawn: the route, and the info (every other item). Sizes are proportional to the photo's short edge, so the preview and the output look the same. Each block has a size (`sessions.share.rows.size`) from 0.6 to 1.6 times its default size.
- Controls: below the preview, the text color, then a segmented control that switches between the blocks (`sessions.share.blocks.*`). The route block has show/hide, labels, position, and size; the info block has a checkbox per item, position, and size.
- Info layout: the date and the weather on one small line, the place below it, then the statistics in rows of cells (label above value). Cells are placed in shared columns so the divider lines line up across rows.
- When both blocks have the same corner, they are placed together, decided by the photo's shape: landscape (wider than tall) puts the route on the outer side and the info next to it; portrait or square puts the route above the info.
- Otherwise, when the blocks would overlap, one is moved to the nearest position beside the other (above, below, left, or right) that stays inside the photo. The moved block is the one being dragged; when not dragging, a dragged block (free) is moved rather than one at a corner, and the info is moved when both are the same kind. When a drag ends, the moved position is saved. If no such position fits, they stay overlapped.
- Items (`sessions.share.items.*`), each shown or hidden:

  | Item | Default | Content |
  |---|---|---|
  | `route` | on | GPS points with accuracy of 50 m or better (same filter as the map route), drawn as a line. Start: filled dot; end: ring with a dot; the line is not drawn inside the ring. Labels (`sessions.share.endpoints.*`: START, GOAL) are placed next to the dots, on the side (of 8 directions) that overlaps the line least and does not overlap the other dot or label; the block grows to include them. `sessions.share.rows.routeLabels` (a checkbox below show/hide, on by default) turns the labels on or off. Unavailable with fewer than 2 such points |
  | `date` | on | Start date and time |
  | `place` | on | Prefecture and municipality of the last route point (the destination; the first point when the last is not found), found with the map screen's boundary data (7.6); the prefecture is taken from the first 2 digits of the municipality code. In designated cities the ward is shown too (a ward code with its last digit set to 0 is the city code). In English, a municipality with the same name as its prefecture gets its type (`sessions.share.municipalityKinds.*`: Nagano City, Nagano). Formats: `sessions.share.placeName` (静岡県沼津市, Numazu, Shizuoka), or `placeNameWard` with `placeWard` (静岡県静岡市葵区, Aoi, Shizuoka City). When the ward is not found, the city is shown. The detected name fills a text field (`sessions.share.rows.place`, at most 40 characters) shown while `place` is checked; the user can edit it, and `sessions.share.placeReset` returns to the detected name. The edited name is not saved. When nothing is detected (outside Japan, or offline without a cached copy of the boundaries) the field starts empty; an empty field draws no place |
  | `weather` | off | Weather and temperature at the start (`sessions.share.weatherValue`), small, next to the date. While it is drawn, the attribution `sessions.share.weatherAttribution` is also drawn small at the bottom right, inside the margin so no block overlaps it (Open-Meteo data is CC BY 4.0). Unavailable for sessions without weather |
  | `distance`, `duration` | on | From the summary |
  | `speed` | on | Average and max speed |
  | `gForce` | off | Max, max lateral, and max longitudinal G, each labeled with G (`sessions.share.labels.*`) |

  Unavailable items are disabled and not drawn. Units follow the distance unit setting (7.5).
- Position (`sessions.share.positions.*`): for each block, top left, top right, bottom left, or bottom right. Dragging a block on the preview moves it freely (no corner is then selected); it stays inside the photo. The info is right-aligned on the right side (for a dragged block, when it is past the horizontal center); in that case each row's last cell is in the rightmost column.
- Text color (`sessions.share.colors.*`): white or black. No shadow is drawn.
- Output: JPEG, `vertia-YYYYMMDD-HHmm.jpg` (local start time). `sessions.share.actions.share` opens the Web Share sheet; where sharing files is unsupported (for example, on PC), it downloads the file. The output is rendered in advance after the options settle, because iOS rejects `navigator.share` that is not called right after a tap.
- The options (items, route labels, positions, sizes, color) are saved per device (`data-model.md` §4).
- When the session has no summary, `sessions.detail.noSummary` is shown; when the ID is unknown, `sessions.detail.notFound`.

## 8. Offline Behavior (Service Worker)

- When the Service Worker is installed, all screens (home, drive, sessions, session detail, share card, map, settings) and the build assets those screens load are saved.
- The drive screen can measure and record offline.
- The session detail screen is a single static page for all sessions (`/sessions/detail?id=<sessionId>`), so any session can be viewed offline.
- Screens are fetched network-first. If there is no response within 3 seconds, the saved screen is shown (to avoid waiting when the signal is weak).
- Map tiles are not saved. When offline, a message is shown instead of the map.
- The cache is replaced on each deployment, and old caches are deleted.

Implementation details (`public/sw.js`, `components/pwa/ServiceWorkerRegister.tsx`):

- The Service Worker is registered only in production builds. Its URL carries `?v=<version>` (Vercel deployment ID, commit SHA, or build time), and the cache name is `vertia-<version>`.
- `/_next/static/` is served cache-first. Other same-origin GET requests are network-first with the cache as fallback. RSC requests are not cached.
- Pages are cached by path without the query string. If a page has no saved copy and the network fails, `/` is returned.

## 9. Open Questions

- Motion sampling rate: whether to verify or warn when the device delivers fewer than 50 samples per second.
- Storage capacity: upper limit, whether to request persistent storage (`navigator.storage.persist()`), and the behavior when the quota is exceeded.
- Long recordings: maximum recording duration, and whether to split or limit sessions.
- A numeric update-rate target for the drive screen.
- Whether to add circuit-specific features (such as lap timing) for the circuit use case in 2.

## 10. Data Specification

Moved to `docs/data-model.md`: 10.1 IndexedDB Schema -> §1, 10.2 Session File -> §2, 10.3 Weather Data -> §3, 10.4 Local Settings -> §4. The section number is kept so that references to 11 and later stay valid.

## 11. Non-functional Requirements

### 11.1 Sensor Permission and Support

| Situation | Behavior |
|---|---|
| Not a secure context, or no Geolocation / `DeviceMotionEvent` | Measuring does not start; `drive.errors.unsupported` |
| Motion permission denied (iOS `requestPermission()`) | Measuring does not start; `drive.errors.motionDenied` |
| No motion values within 2 s | Measuring does not start; `drive.errors.motionUnavailable` |
| Location permission denied | Recording (if any) is stopped and saved, sensors stop; `drive.errors.geolocationDenied` |
| Wake Lock unsupported or failed | Measuring continues; `drive.wakeLock.unsupported` / `drive.wakeLock.failed` |

After an error, measuring can be restarted with `drive.start`. On iOS, the motion permission request is made synchronously in the tap handler, before any other `await`.

### 11.2 GPS Failure and Poor Accuracy

- If position is unavailable before the first fix, `drive.errors.geolocationUnavailable` is shown and measuring continues; the error clears when a fix arrives.
- If no fix arrives for 5 s, the speed and GPS accuracy displays return to their placeholder state.
- GPS points with accuracy worse than 50 m are still stored, but are excluded from distance, average/median/max speed, moving time, the map route, and the speed chart. The live speed display does not apply this filter.
- Distance is not added while speed is below 0.5 m/s, so that GPS jitter while stopped does not add distance. Median speed uses only points at 5 km/h or faster.

### 11.3 Drive Screen Update Rate

- The Canvas is redrawn on every animation frame (`requestAnimationFrame`, following the display refresh rate). Speed and GPS values change when a fix arrives (about 1 Hz); G values change with each motion event.
- Numeric update-rate target: TBD.

### 11.4 Storage and Long Recordings

- During recording, buffered data is written every 1 s in one transaction, which also updates `updatedAt`. Failed writes are retried on the next write; the first failure shows `drive.errors.saveFailed` once and recording continues.
- When recording stops, data that still cannot be written causes `drive.errors.saveFailed`, and the session stays `recording` until recovered.
- Recovery: a `recording` session whose `updatedAt` is more than 10 s old is changed to `interrupted`, with `endedAt = updatedAt` and a summary recomputed from stored data. This runs when the home, sessions, map, or drive screen opens.
- The app does not check the storage quota or request persistent storage. Storage upper limit: TBD. Maximum recording duration: TBD.

### 11.5 Security Headers

- `Permissions-Policy` allows `geolocation`, `accelerometer`, `gyroscope`, and `screen-wake-lock` for the app's own origin only and disables camera, microphone, payment, USB, and browsing topics (`next.config.ts`).
- The sensors require HTTPS (secure context).

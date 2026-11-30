# FuelTrack Roadmap

FuelTrack v2 is a fuel tracker for vehicles **without a fuel gauge**. It estimates how far you can
ride before you hit reserve, from reserve moments, fills and odometer readings.

## Completed

### v1 (superseded by v2)

* Email/password login, vehicles, fuel entries, dashboard, history, calendar, account
* Reserve-to-reserve mileage, validation, fill date, row level security, unit tests

---

### v2 Foundation

* Fresh database schema: single event log (fill, reserve, odometer) with exact integer units
* Optional tank capacity and reserve volume per vehicle

### v2 Calculation Engine

* Cycles between known tank levels (reserve → reserve, full → full, mixed when tank info is set)
* Virtual fuel gauge: km to reserve, reserve expected at, reserve range, confidence
* Odometer projection from average km per day
* Stats: cost per km, spend and litres per month, km per day, efficiency trend

### v2 API

* Profile, vehicles, events (idempotent create), stats and CSV export endpoints

### Account

* Forgot password: email reset link and a Set new password screen
* Delete account in Settings: removes the sign-in, vehicles and every entry in one step (Delete all data still keeps the sign-in)
* Public About page and Privacy policy, linked from sign-in, the menu and Settings
* Admin dashboard (admins only): usage, users as counts only, app health with a 30-day error log, fuel totals

### v2 Design

* Mobile-first app shell with bottom navigation and thumb-reach action bar
* Onboarding with initial fuel state
* Home gauge, add fuel, one-tap reserve with odometer filled later (trip meter supported)
* Offline reserve tap with sync when back online
* History grouped by cycle, stats, vehicles, settings
* Minimal neutral theme (greys, charcoal in dark mode) with one ocean-blue accent (#0077b6 light, #48cae4 dark), AA contrast; orange is kept for reserve and warnings only

### v2 Phone App

* Installable PWA with "On reserve" and "Add fuel" home-screen shortcuts
* App shell cached for offline opening
* Installed app reloads itself once when a newer version is deployed

### Reminders (shown when the app opens, once each)

* Low-fuel reminder with a user-set km threshold (once per tank)
* Document reminders: insurance, PUC, RC, licence and other expiry dates; lead times chosen in Settings (60+14, 30+7 or 7 days)
* Service reminders per item, due within 100 km or 14 days
* Mileage drop alert: Home notice and a notification when the latest 2 cycles are 15% or more below the usual mileage

### Vehicle Manager

* Service log: service items (oil, chain, air filter, brake pads, spark plug, tyres...) with km and/or month intervals, and a history of visits with cost. Replaced the single oil change reminder; existing reminders were migrated
* Issues and repairs: note problems, keep them open until a repair visit fixes them. Visits are Maintenance or Repair, with separate cost totals and a history filter
* Expenses by category (parts, insurance, tax/RC, parking, toll, wash, accessories, fine, other) and a cost of ownership on Stats with an all-in cost per km
* Service visits and expenses can be edited after saving
* Yearly summary on Stats: distance, mileage, fills, litres, fuel spend and an all-in cost (fuel, service visits and expenses) per calendar year
* CSV import in Settings restores an Export CSV file: preview first, all or nothing on bad rows, entries already there are skipped, missing vehicles are created (type Other, start at the earliest reading)

### Usability

* In-app guide (setup, habits, how estimates work, tips, reminders, costs)
* Customisation saved to the account: Home tiles on/off, document reminder timing, Reset to defaults
* Find nearest petrol pump button on Home while on reserve (opens Maps, no location permission)
* Phone navigation: top bar (menu button, title, vehicle switcher), menu with every screen, 4 bottom tabs, slide transitions (clipped so pages always fit the screen), haptics; on desktop, Sign out at the top right
* Gauge confidence tip under the confidence label: what to log (odometer, reserve cycles) to reach high confidence
* Home "Average mileage" tile (was "Recent mileage"): says how many cycles it averages and shows the latest cycle's km/l, matching History
* History flags a cycle 30%+ off the vehicle's usual mileage (median of its other cycles, needs 3+): "Looks off, check the reserve marks". Flag only, averages unchanged

---

## In Progress

_Nothing in progress._

---

## Planned

### Vehicle Manager

* Full JSON export (vehicles, events, documents, service, issues, expenses, preferences)
* JSON import to restore that export (preview and confirm, no duplicates on repeat import)

### Usability

* Default fill entry: choose whether Add fuel starts from amount or litres
* Currency, km or miles, litres or US gallons (display only; storage stays in exact metric units)

### Reminders

* Background reminders with Web Push, so they arrive while the app is closed

### Design

* UI/UX redesign once the planned features are built, from the owner's reference images (30 Nov 2026): a soft, calm look with an ivory/off-white background, white cards with large radius and soft low shadows, cobalt blue as the one accent (mist grey, charcoal text), pill-shaped buttons (filled primary, white or outlined secondary, with icons), a pill-highlighted active tab in the bottom navigation, clear type scale, and soft success/info/warning/error alerts. Keep AA contrast, orange for reserve, and the existing layouts and flows

### AI (free, on-device)

* Photo to entry: read pump display / receipt and odometer from a photo with Transformers.js (Hugging Face models running in the app), always confirmed by the user

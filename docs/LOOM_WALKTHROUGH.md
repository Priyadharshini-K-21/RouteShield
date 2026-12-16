# RouteShield TMS — 5–10 Minute Loom Walkthrough Outline

**Target Length:** ~7–8 minutes  
**Audience:** Engineering / Assignment Reviewers  
**Setup Before Recording:** Have the deployed (or local) React app open to `/` (`Dashboard`), a second tab ready for `/planner`, and optionally the backend `GET /api/health/` JSON tab.

---

## 0:00 – 1:00 | 1. Problem & Project Objective
- **Hook:** Traditional GPS routing optimizes only for shortest time or distance—ignoring that a severe crosswind or heavy rain/snow corridor behaves very differently for an empty trailer vs. an 80,000-lb semi.
- **Solution:** **RouteShield TMS** evaluates up to three alternative driving routes between an origin and destination, samples weather checkpoints along the actual road polyline using the truck's **estimated arrival time (ETA)** at each point, applies load-weight escalation rules, and recommends the safest corridor lexicographically.

## 1:00 – 2:15 | 2. System Architecture & Tech Stack
- Briefly walk through the architecture diagram / project structure:
  - **Frontend:** React + Vite + Tailwind CSS + Leaflet (`react-leaflet` + `leaflet.heat`) + Recharts + centralized Axios client (`VITE_API_BASE_URL`).
  - **Backend (4 decoupled Django apps + DRF):**
    - `routing`: Nominatim geocoding (`GeocodeCache`), OSRM multi-route generation + spatial divergence filtering, geodesic polyline checkpoint sampler (`10 / 25 / 50` mi).
    - `weather`: Open-Meteo 50-coordinate batched hourly forecasts (`WeatherCache`), `hourly_units`-verified unit conversions (`mph`, `in/hr`, `mi`), HTTP `429` retry handling, no forecast fabrication.
    - `risk_analysis`: Exact Wind/Rain/Snow thresholds (`LOW`, `MODERATE`, `HIGH`, `SEVERE`, `NO TRAVEL`), load-weight rules, midpoint segment mileage, lexicographic recommender.
    - `trips`: SQLite (dev) / PostgreSQL (prod) persistence (`Trip`, `RouteOption`, `TripCheckpoint`) and REST API.

## 2:15 – 3:45 | 3. Live Route Planning Demo (`/planner`)
- Open **Route Planner** and enter a real corridor (e.g., `Chicago, IL` → `Denver, CO`), future departure date/time, truck load weight (e.g., `42,000 lbs`), and checkpoint interval (`25 miles`).
- Highlight form validation, live GVW advisory (`35,000 lb tare + cargo`), and submit **Calculate Routes**.
- Point out the loading state while Django geocodes, generates 3 distinct interstate routes, samples checkpoints along the actual road geometry, and batches hourly weather queries at each checkpoint's ETA.

## 3:45 – 5:15 | 4. Weather Checkpoints, Risk Analysis & Lexicographic Recommendation (`/comparison` & `/weather`)
- Open **Route Comparison** showing all 3 corridors side-by-side:
  - Point out distance, duration, ETA, Severe miles, High miles, No-Travel miles, and Overall Average Risk Score (`Lowest Average Risk Score` badge on the true minimum-score route).
  - Explain the **strict lexicographic priority order**:
    1. Safety eligibility (`NO TRAVEL` routes excluded as `UNSAFE — NO TRAVEL`; if all 3 are `NO TRAVEL`, `NO SAFE ROUTE` warning is shown without falsely recommending an unsafe route)
    2. Fewest `SEVERE` miles
    3. Fewest `HIGH` miles
    4. Lowest average numerical risk score
    5. Shortest travel time
- Open **Weather Analysis** (`/weather`) to show the 48-hour risk/wind chart and checkpoint telemetry table (`Base → Final Risk` + load-weight rule explanations).

## 5:15 – 6:45 | 5. Interactive Leaflet Map, Corridor Heatmap & 0–48h Forecast Slider
- Demonstrate the interactive map:
  - `ORIGIN` / `DEST` pins, 3 distinctly styled route polylines, highlighted recommended corridor.
  - Click a **checkpoint marker** to show the popup: Checkpoint #, mile marker, ETA, wind speed (`mph`), rainfall (`in/hr`), snowfall (`in/hr`), individual Wind/Rain/Snow risk tags, overall risk, and applied load-weight rule.
  - Toggle **Heatmap On/Off** and filter by `Route 1 / 2 / 3` to show the `leaflet.heat` corridor heatmap responding to route selection.
  - Scrub the **0–48 Hour Forecast Slider** (`ETA-Locked` vs `48h Scrubbing`, `+12h`, `+24h`, Play animation) and mention the unavailable-forecast guard when timestamps exceed the provider horizon.

## 6:45 – 7:45 | 6. Trip History Persistence, Testing & Wrap-Up (`/history`)
- Open **Trip History** (`/history`) and refresh the browser (`F5`) to show trips persist in the database via `GET /api/trips/`, then load a previous trip back into the comparison view.
- Briefly summarize automated verification (`46/46` Django unit/API tests + `10/10` Vitest frontend tests) and wrap up.

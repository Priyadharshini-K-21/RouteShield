# Weather-Aware Truck Routing

A full-stack logistics and route-safety web application that helps commercial truck drivers and dispatchers evaluate up to three alternative driving routes using hourly corridor weather forecasts at configurable checkpoints (`10`, `25`, or `50` miles), truck load-weight safety rules, an interactive Leaflet corridor heatmap, and a 0–48 hour forecast slider.

---

## Architecture & Project Structure

```text
truck-routing/
├── backend/                     # Python Django + Django REST Framework
│   ├── config/                  # Settings (SQLite dev / PostgreSQL via DATABASE_URL), URLs, WSGI
│   ├── trips/                   # Trip, RouteOption, TripCheckpoint models, orchestration & history API
│   ├── routing/                 # Nominatim/OSRM/GraphHopper adapters, geodesic checkpoint sampler
│   ├── weather/                 # Open-Meteo/OpenWeatherMap hourly forecast adapters & grid cache
│   ├── risk_analysis/           # Exact weather thresholds, load-weight rules & lexicographic recommender
│   ├── requirements.txt
│   ├── .env.example
│   └── manage.py
├── frontend/                    # React.js + Vite + Tailwind CSS + Leaflet + Recharts
│   ├── src/
│   │   ├── api/                 # Centralized Axios client & DRF endpoint wrappers
│   │   ├── context/             # TripContext (loading, empty, error, ready states)
│   │   ├── components/          # Layout, RouteMap, CheckpointPopup, ForecastSlider, RiskBadge
│   │   ├── pages/               # Dashboard, RoutePlanner, RouteComparison, WeatherAnalysis, TripHistory
│   │   └── utils/               # Risk tier badges & formatting helpers
│   ├── .env.example
│   └── package.json
├── PROJECT_PLAN.md              # Initial architecture analysis, API tradeoffs & roadmap
├── README.md
└── .gitignore
```

---

## Weather Risk Rules & Recommendation Model

### 1. Checkpoint Weather Classification (`LOW`, `MODERATE`, `HIGH`, `SEVERE`, `NO TRAVEL`)

- **Wind Speed (`mph`)**: `< 25` `LOW` | `25–34` (`25 <= w < 35`) `MODERATE` | `35–44` (`35 <= w < 45`) `HIGH` | `45–54` (`45 <= w < 55`) `SEVERE` | `>= 55` `NO TRAVEL`

#### Explicit Boundary Convention for Overlapping Rainfall & Snowfall Thresholds

Because the assignment specifies shared numeric endpoints (`0.10`, `0.25`, `0.50`, `1.00` for rainfall and `0.5`, `1.0`, `2.0`, `3.0` for snowfall), the risk engine uses a deterministic **lower-inclusive, upper-exclusive (`[low, high)`)** rule for all intermediate bands, and **upper-inclusive (`<= max`)** at the `SEVERE` upper bound because `NO TRAVEL` is defined strictly as *"Above 1.00"* (rainfall) and *"Above 3.0"* (snowfall):

| Risk Tier | Rainfall (`in/hr`) | Snowfall (`in/hr`) | Boundary Rule |
|---|---|---|---|
| `LOW` | `r < 0.10` | `s < 0.5` | Strictly below first threshold |
| `MODERATE` | `0.10 <= r < 0.25` | `0.5 <= s < 1.0` | `0.10` rain / `0.5` snow enter `MODERATE` |
| `HIGH` | `0.25 <= r < 0.50` | `1.0 <= s < 2.0` | `0.25` rain / `1.0` snow escalate to `HIGH` |
| `SEVERE` | `0.50 <= r <= 1.00` | `2.0 <= s <= 3.0` | `0.50` rain / `2.0` snow escalate to `SEVERE`; `1.00` / `3.0` stay `SEVERE` |
| `NO TRAVEL` | `r > 1.00` | `s > 3.0` | Strictly above `1.00` / `3.0` |

### 2. Truck Load-Weight Escalation Rules

1. Wind speed `>= 55 mph` → `NO TRAVEL` for any load.
2. Wind speed `45–54 mph` with `load_weight > 30,000 lb` → `NO TRAVEL`.
3. Wind speed `35–44 mph` with `load_weight > 40,000 lb` → `SEVERE`.

Each checkpoint evaluates wind, rainfall, snowfall, and load-weight rules independently, then takes the highest applicable risk tier. Route risk mileage (`low_risk_miles`, `moderate_risk_miles`, `high_risk_miles`, `severe_risk_miles`, `no_travel_miles`), percentages, and distance-weighted `average_risk_score` are computed using midpoint segment allocation along the actual route geometry.

### 3. Lexicographic Route Recommendation Priority

Routes with `no_travel_miles > 0` are marked unsafe (`is_unsafe_no_travel = true`) and excluded from safe recommendation. If all routes contain `NO TRAVEL` conditions, `recommendation_status` is set to `NO_SAFE_ROUTE` and no route is falsely labeled safe.

Safe-eligible routes are compared strictly in lexicographic order:
1. Fewest `SEVERE` miles
2. Fewest `HIGH` miles
3. Lowest average numerical risk score
4. Shortest travel time

---

## Setup & Running Locally

Start the **Django backend** and **React frontend** in two separate persistent terminals.

### 1. Backend (Django + DRF)

```powershell
cd d:\Project\truck-routing\backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
python manage.py migrate
python manage.py runserver 0.0.0.0:8000
```

Zero-key development defaults (`NOMINATIM`, `OSRM`, `OPEN_METEO`) work out of the box. To switch to PostgreSQL or keyed providers (`GRAPHHOPPER_API_KEY`, `OPENWEATHER_API_KEY`), configure `backend/.env` without hardcoding secrets.

### 2. Frontend (React + Vite)

On Windows PowerShell (if `npm.ps1` is blocked by execution policy), use `npm.cmd`:

```powershell
cd d:\Project\truck-routing\frontend
Copy-Item .env.example .env
npm.cmd install
npm.cmd run dev
```

Open **http://localhost:5173/** in your browser.

---

## REST API Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/health/` | Server & active provider health check |
| `GET` | `/api/geocode/search/?q=<query>` | Address autocomplete suggestions |
| `POST` | `/api/routes/calculate/` | Calculate up to 3 routes, checkpoints, risks & recommendation |
| `GET` | `/api/weather/forecast/?lat=...&lon=...&forecast_time=...` | Hourly forecast & base risk for coordinates/time |
| `GET` | `/api/trips/?limit=15` | List persisted trip evaluations |
| `GET` | `/api/trips/<uuid:trip_id>/` | Retrieve a single persisted trip evaluation |

---

## Documentation Links

- **Frontend Package Docs**: [frontend/README.md](./frontend/README.md)
- **Backend Setup & Architecture**: [backend/README.md](./backend/README.md)
- **REST API Reference**: [docs/API.md](./docs/API.md)
- **Loom Walkthrough Outline (5–10 min)**: [docs/LOOM_WALKTHROUGH.md](./docs/LOOM_WALKTHROUGH.md)
- **Architecture Plan**: [PROJECT_PLAN.md](./PROJECT_PLAN.md)

## Deployment Links

- **Frontend (React / Vercel)**: *Pending deployment — configure `VITE_API_BASE_URL` and deploy `frontend/`*
- **Backend API (Django / Render)**: *Pending deployment — import `render.yaml` on Render and set `CORS_ALLOWED_ORIGINS` / `CSRF_TRUSTED_ORIGINS`*

---

## Verification Commands

```powershell
# Backend checks & unit/API tests
cd d:\Project\truck-routing\backend
.\.venv\Scripts\python.exe manage.py check
.\.venv\Scripts\python.exe manage.py test -v 2

# Frontend unit/component tests & production build
cd d:\Project\truck-routing\frontend
npm.cmd test
npm.cmd run build
```

---

## Deployment Instructions (Production)

1. **Database (PostgreSQL)**:
   - Provision PostgreSQL and set `DATABASE_URL=postgres://USER:PASSWORD@HOST:5432/truck_routing` in `backend/.env` (install `psycopg[binary]` in production Python environment).
   - Run `python manage.py migrate` against PostgreSQL.

2. **Backend Security & WSGI (Django)**:
   - Set `DJANGO_DEBUG=False` and generate a strong `DJANGO_SECRET_KEY` (enforced on startup by `config/settings.py`).
   - Set `DJANGO_ALLOWED_HOSTS` to your API domain(s) and `CORS_ALLOWED_ORIGINS` to your deployed frontend origin(s).
   - Configure commercial routing/weather keys (`GRAPHHOPPER_API_KEY` or `OPENWEATHER_API_KEY`) via environment variables when exceeding free/non-commercial quotas (`OSRM` demo & `Open-Meteo` non-commercial).
   - Serve Django with Gunicorn behind Nginx/reverse proxy:
     ```bash
     gunicorn config.wsgi:application --bind 0.0.0.0:8000 --workers 3
     ```

3. **Frontend Static Build (React + Vite)**:
   - Set `VITE_API_BASE_URL=https://api.yourdomain.com/api` in `frontend/.env.production`.
   - Build `frontend/dist/` via `npm run build` and serve the static output via Nginx, Vercel, Netlify, or Cloudflare Pages.

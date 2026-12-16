# Weather-Aware Truck Routing — Django Backend

Django + Django REST Framework backend organized into four focused domain apps:

- `trips`: Trip persistence (`Trip`, `RouteOption`, `TripCheckpoint`), orchestration service, and `GET /api/trips/`
- `routing`: Geocoding, external route generation (`OSRM` / `GraphHopper`), geodesic checkpoint sampling, and `POST /api/routes/calculate/`
- `weather`: Batched hourly forecast retrieval (`Open-Meteo` / `OpenWeatherMap`), grid caching, and `GET /api/weather/forecast/`
- `risk_analysis`: Weather risk classification, load-weight rules, risk-mile aggregation, 48h timeline scoring, and safety/time route recommendation

## Setup Instructions

1. Create and activate a virtual environment inside `backend/`:

```powershell
cd d:\Project\truck-routing\backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
```

2. Install dependencies:

```powershell
pip install -r requirements.txt
```

3. Configure environment variables:

```powershell
Copy-Item .env.example .env
```

Edit `.env` if needed. Zero-key defaults (`nominatim`, `osrm`, `open_meteo`) work out of the box for local development, and SQLite (`db.sqlite3`) is used unless `DATABASE_URL` is set for PostgreSQL.

4. Run database migrations:

```powershell
python manage.py migrate
```

5. Run tests:

```powershell
python manage.py test
```

6. Start the development server:

```powershell
python manage.py runserver 0.0.0.0:8000
```

## API Endpoints

- `GET /api/health/` — Service and active provider status
- `GET /api/geocode/search/?q=Chicago` — Address autocomplete suggestions
- `POST /api/routes/calculate/` — Calculate 3 routes, checkpoints, risks, and recommendation
  - Body: `{ "origin": "Chicago, IL", "destination": "Des Moines, IA", "departure_datetime": "2026-12-16T18:00:00Z", "load_weight": 41000, "checkpoint_interval": 25 }`
- `GET /api/weather/forecast/?lat=41.88&lon=-87.63&forecast_time=2026-12-16T18:00:00Z` — Point weather forecast & base risk
- `GET /api/trips/` — List persisted trips
- `GET /api/trips/<uuid:trip_id>/` — Retrieve a persisted trip by ID

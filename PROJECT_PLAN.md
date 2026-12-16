# Weather-Aware Truck Routing — Project Analysis & Development Plan

## 1. Executive Summary

**Weather-Aware Truck Routing** is a full-stack web application designed to help commercial truck drivers and dispatchers evaluate and select the safest feasible route by combining multi-route navigation, time-synchronized hourly weather forecasts along configurable route checkpoints, and truck load-weight physics/safety rules.

Rather than choosing a route on travel time or distance alone, the system generates up to three alternative routes, samples weather checkpoints at configurable intervals (10, 25, or 50 miles) using the truck's estimated arrival time (ETA) at each point, applies load-weight risk modifiers (e.g., crosswind rollover risk for empty/light trailers vs. extended braking and hydroplaning risk for heavy loads), computes **Risk Miles**, and recommends the optimal balance between safety and travel time. All routes, checkpoints, a trip-corridor weather heatmap, and a 0–48 hour forecast slider are rendered on an interactive Leaflet map.

---

## 2. Requirement Analysis

### 2.1 User Inputs
1. **Origin**: City/address string or latitude/longitude coordinates.
2. **Destination**: City/address string or latitude/longitude coordinates.
3. **Departure Date & Time**: Scheduled trip start timestamp (with timezone awareness).
4. **Truck Load Weight (lbs)**: Load weight in pounds.
5. **Checkpoint Interval**: Selectable between `10`, `25`, or `50` miles (default e.g. `25` miles).
6. **Forecast Slider (0–48 Hours)**: Interactive time-offset control (`+0h` to `+48h`) to inspect weather evolution and corridor heatmap intensity across a 48-hour window.

### 2.2 Core Functional Requirements
| ID | Requirement | Architectural Responsibility |
|---|---|---|
| FR-1 | Generate 3 alternative routes | Backend Routing Adapter calls third-party routing API supporting alternatives |
| FR-2 | Calculate estimated arrival times (ETAs) | Backend computes total route ETA and interpolates per-checkpoint ETA from departure time |
| FR-3 | Create weather checkpoints at 10, 25, or 50-mile intervals | Backend geodesic polyline sampler generates equidistant checkpoints along each route |
| FR-4 | Fetch weather per checkpoint at estimated arrival time | Backend Weather Adapter fetches batched hourly forecasts and matches each checkpoint's ETA hour |
| FR-5 | Classify weather risks | Backend Risk Engine scores precipitation, wind speed/gusts, visibility, temperature/icing, and storm codes |
| FR-6 | Apply load-weight rules | Backend Weight Modifier Engine adjusts risk severity based on empty/light vs. heavy/max-load thresholds |
| FR-7 | Calculate risk miles per route | Backend aggregates segment lengths by risk tier and computes total risk-weighted miles |
| FR-8 | Recommend safest route considering travel time | Backend Recommendation Engine ranks routes using a transparent safety + travel-time composite model |
| FR-9 | Display all routes & checkpoints on interactive map | Frontend Leaflet map renders color-coded polylines and interactive checkpoint markers/popups |
| FR-10 | Display weather heatmap along the trip corridor | Frontend renders a corridor heatmap layer (`leaflet.heat`) driven by checkpoint/corridor risk intensities |
| FR-11 | Provide a 0–48 hour forecast slider | Frontend slider updates the active forecast hour (`0..48h`) across the corridor heatmap and checkpoint timeline |

### 2.3 Non-Functional & Engineering Constraints
- **Security**: Zero hardcoded API keys; all third-party credentials and environment settings loaded via `.env` / environment variables (`os.environ`).
- **Database Portability**: SQLite in local development (`db.sqlite3`), structured using standard Django ORM types and `DATABASE_URL` / environment configuration so migrating to PostgreSQL requires only environment configuration changes.
- **API Resilience**: Rate-limit protection via coordinate batching, server-side response caching, and graceful error handling when external APIs degrade or return fewer than 3 distinct routes.
- **Scope Discipline**: No unnecessary features outside the assignment (no user authentication/RBAC, billing, live GPS telematics, ELD/HOS fleet tracking, or multi-stop VRP optimization).

---

## 3. Missing & Ambiguous Requirements (And Proposed Defaults)

Before implementation begins, the following ambiguities should be reviewed and confirmed:

1. **Definition of "Truck Load Weight" (Payload vs. Gross Vehicle Weight)**
   - *Ambiguity*: Does "load weight in pounds" mean **cargo payload** (`0` to `45,000+` lbs) or **Gross Vehicle Weight (GVW)** (tractor + trailer + cargo, typically `30,000` to `80,000` lbs)? An empty tractor-trailer weighs ~30,000–35,000 lbs tare; entering `0` lbs payload represents an empty trailer with high crosswind vulnerability, whereas `0` lbs GVW would be physically impossible.
   - *Proposed Default*: Treat input as **Cargo Load Weight (`0` to `65,000` lbs)**, assume a standard tractor-trailer tare weight of `35,000` lbs to derive estimated GVW (`35,000 + load_weight`), and display both Cargo Weight and Estimated GVW clearly in the UI. Validate legal US interstate threshold warnings above `80,000` lbs GVW (`> 45,000` lbs cargo).

2. **Truck-Specific Road Restrictions vs. General Road Geometry**
   - *Ambiguity*: The prompt specifies load weight only (not height, width, length, axle count, or hazmat class), yet true truck-restricted routing APIs (e.g., HERE, TomTom) require paid/commercial keys, while free zero-key engines (OSRM) use passenger-car road graphs.
   - *Proposed Default*: Implement a **pluggable Routing Provider Adapter** supporting **OSRM** (zero-key dev default, adjusted for commercial truck average highway speed limits) and **GraphHopper / HERE** (keyed option for production/truck-profile support). Note any car-network limitation clearly in the UI when running on OSRM.

3. **When Fewer Than 3 Alternative Routes Exist**
   - *Ambiguity*: On certain corridors (e.g., rural interstates, short trips, or peninsulas), routing engines may return only 1 or 2 genuinely distinct routes instead of 3.
   - *Proposed Default*: Request 3 routes natively from the routing API; if fewer than 3 are returned, optionally attempt 1–2 perpendicular midpoint-offset via-routes to discover a 3rd viable corridor, and if road geometry still prohibits 3 distinct routes, display the available routes cleanly with an informational notice rather than fabricating duplicate paths.

4. **0–48 Hour Forecast Slider Semantics**
   - *Ambiguity*: The user enters a specific Departure Date/Time AND has a 0–48 hour forecast slider. Does scrubbing the slider (a) preview weather conditions along the corridor at `Now + sliderHours` (static snapshot along the whole corridor), or (b) simulate **delaying departure** by `+sliderHours` and recalculating checkpoint ETAs?
   - *Proposed Default*: Support **both cleanly without extra API calls**:
     - Backend fetches the full 48+ hour hourly forecast grid for all route checkpoints once during trip evaluation.
     - Dragging the **0–48h Forecast Slider** updates the **Corridor Weather Heatmap** and **Checkpoint Risk Preview** in real time for `T = base_time + slider_hours` (Mode A: Corridor Weather Timeline), and optionally offers a one-click *"Simulate Departure at +Xh"* toggle/action that shifts checkpoint ETAs and recomputes Risk Miles client-side or via a fast recalculation endpoint.

5. **Exact Definition of "Risk Miles"**
   - *Ambiguity*: "Risk miles" could mean (a) total miles spent in Moderate/High/Severe weather, or (b) a severity-weighted risk-mile index.
   - *Proposed Default*: Compute and display **both**:
     - **Risk-Tier Mile Breakdown**: Exact miles in `Low`, `Moderate`, `High`, and `Severe` segments (e.g., `120 mi Low, 40 mi Moderate, 15 mi High, 0 mi Severe`).
     - **Total Risk Miles (Weighted)**: `Σ (segment_miles × risk_weight)` where `Low = 0.0`, `Moderate = 0.4`, `High = 1.0`, `Severe = 2.0`, plus **Exposed Risk Miles** (`Moderate + High + Severe` miles).

6. **Route Recommendation Tradeoff Formula ("Safest while considering travel time")**
   - *Ambiguity*: How much extra travel time is acceptable to avoid weather risk?
   - *Proposed Default*: Use a transparent **Composite Route Score** combining normalized safety risk and normalized travel time (defaulting to **70% Safety / 30% Travel Time**), with a guard rail: any route with `Severe` risk miles is penalized heavily, and a much slower route (>40% slower than fastest) is only recommended if the faster routes carry `High` or `Severe` risk. Expose the exact comparison breakdown in the UI.

7. **Departure Time Bounds & Timezone Handling**
   - *Ambiguity*: Allowed range for departure date/time (past dates vs. far-future dates beyond forecast horizon).
   - *Proposed Default*: Interpret input in the user's browser timezone (sent as ISO-8601 UTC to Django), disallow past departure times (>15 min in the past), and cap departure + trip duration within the weather provider's reliable hourly forecast window (e.g., 7 days for Open-Meteo; warn if departure + trip exceeds 48h when using a 48h-capped provider).

8. **Trip Duration & Speed Model**
   - *Ambiguity*: Should checkpoint ETAs assume continuous driving from the routing API's duration, or insert federal Hours-of-Service (HOS) rest breaks (e.g., 10-hour rest after 11 hours driving)?
   - *Proposed Default*: Derive base segment travel speed from the routing API's duration (optionally applying a realistic heavy-truck highway cap of 65 mph if using a car-profile engine), and provide a clean toggle or clear note that ETAs reflect driving time without mandatory HOS rest stops (avoiding unrequested HOS configuration complexity).

---

## 4. Proposed Architecture

### 4.1 High-Level Component Architecture

```mermaid
flowchart LR
    subgraph Client["Frontend (React.js + Vite)"]
        UI["Trip Form & Controls"]
        Slider["0-48h Forecast Slider"]
        Cards["Route Comparison & Recommendation Cards"]
        Map["Leaflet Map + Route Polylines + Checkpoints"]
        Heat["Corridor Heatmap Layer (leaflet.heat)"]
    end

    subgraph Backend["Backend (Python Django + DRF)"]
        API["DRF REST API Views & Serializers"]
        Orchestrator["Route Evaluation Service"]
        Sampler["Geodesic Checkpoint Sampler"]
        RiskEngine["Weather Risk & Load-Weight Engine"]
        Recommender["Safety-Time Recommendation Engine"]
        Adapters["Provider Adapters (Geocoding / Routing / Weather)"]
        Cache["Django Cache + ORM Persistence"]
    end

    subgraph DB["Database"]
        SQLite["SQLite (Dev) / PostgreSQL (Prod)"]
    end

    subgraph External["Third-Party APIs"]
        GeoAPI["Nominatim / Geocoding API"]
        RouteAPI["OSRM / GraphHopper / HERE Routing API"]
        WeatherAPI["Open-Meteo Hourly Forecast API"]
        Tiles["OpenStreetMap Tile Server"]
    end

    UI --> API
    Slider --> Heat
    API --> Orchestrator
    Orchestrator --> Adapters
    Orchestrator --> Sampler
    Orchestrator --> RiskEngine
    Orchestrator --> Recommender
    Adapters --> Cache
    Cache --> SQLite
    Adapters --> GeoAPI
    Adapters --> RouteAPI
    Adapters --> WeatherAPI
    Map --> Tiles
    API --> Cards
    API --> Map
```

### 4.2 Architectural Principles
- **Thin Views, Fat Domain Services**: DRF `APIView` / `ViewSet` classes handle only request validation, serialization, and HTTP status mapping. All business logic resides in pure, unit-testable Python service modules (`routing_service`, `checkpoint_sampler`, `weather_service`, `risk_engine`, `recommendation_engine`).
- **Provider Abstraction**: External APIs sit behind clean adapter interfaces (`GeocodingProvider`, `RoutingProvider`, `WeatherProvider`) configured via environment variables so switching from OSRM/Open-Meteo to HERE/OpenWeatherMap requires zero changes to core risk logic or frontend code.
- **Single-Pass Forecast Prefetch for 0–48h Slider**: Instead of hitting the backend or weather API every time the user drags the 0–48h slider, the evaluation endpoint returns the hourly risk series (`h = 0..48`) per checkpoint in one structured payload. The React UI smoothly animates the corridor heatmap and checkpoint statuses at 60fps with zero network lag.

---

## 5. External APIs & Their Limitations

| Capability | Primary Choice | Alternative (Env-Configurable) | Key Capabilities | Known Limitations & Mitigations |
|---|---|---|---|---|
| **Geocoding** | **OpenStreetMap Nominatim** | GraphHopper Geocoding / Mapbox | Free, global address/city search, no API key required | **1 req/sec rate limit**, requires custom `User-Agent` header, weak typo tolerance. **Mitigation**: Proxy via Django backend with DB/cache deduplication and allow direct `lat,lon` coordinates. |
| **Routing (3 Alternatives)** | **OSRM** (Dev default) or **GraphHopper** | **HERE Routing API v8** (Commercial Truck) | OSRM: free, no key, `alternatives=3`, works across long distances.<br>GraphHopper: `algorithm=alternative_route`, `max_paths=3`.<br>HERE: native truck weight/bridge restrictions + 2 alternatives. | **OSRM**: Public demo server (`router.project-osrm.org`) is rate-limited (~1 req/s), no SLA, uses `car` profile (no bridge-height/weight restrictions), may return `<3` routes.<br>**OpenRouteService (Avoided as primary)**: Public `driving-hgv` `alternative_routes` is capped at **100 km (~62 mi)**.<br>**GraphHopper**: Free tier is 500 credits/day and `truck` profile requires paid tier.<br>**Mitigation**: Pluggable adapter; adjust OSRM car speeds to realistic truck cruise speeds (max 65 mph); cache routes; clearly indicate profile mode in UI. |
| **Hourly Weather** | **Open-Meteo Forecast API** | OpenWeatherMap One Call 3.0 | **16-day hourly forecast** (covers 0–48h slider + multi-day trips), **no API key needed for non-commercial use**, supports **multi-coordinate batching** in a single HTTP call (`latitude=a,b,c&longitude=x,y,z`), provides wind speed, gusts, rain, snowfall, visibility, temperature, WMO weather code. | Free tier is **non-commercial only** (600 calls/min, 5,000/hr, 10,000/day per IP).<br>**OpenWeatherMap** requires paid One Call key, caps at 48h hourly, and does not batch coordinates (100 checkpoints = 100 calls).<br>**Mitigation**: Batch up to 50–100 checkpoint coordinates per Open-Meteo request; cache rounded `(lat, lon, date)` forecasts for 30–60 minutes; configure `WEATHER_API_KEY` via `.env` for commercial providers. |
| **Map Tiles & Rendering** | **Leaflet + OpenStreetMap Tiles** | Mapbox / CartoDB Positron | Free, open-source, lightweight, mature `react-leaflet` + `leaflet.heat` ecosystem | Public OSM tile servers prohibit heavy bulk scraping/caching and require attribution (`© OpenStreetMap contributors`). |

---

## 6. Domain Logic Specifications

### 6.1 Checkpoint Generation Algorithm (10, 25, or 50 Miles)
1. Decode each route's GeoJSON/polyline geometry into an ordered list of `(lat, lon)` vertices.
2. Walk vertices sequentially using the **Haversine** (great-circle) distance formula to compute cumulative mileage from Origin (`0.0 mi`) to Destination (`D_total mi`).
3. Interpolate exact `(lat, lon)` points at every `interval_miles` (`10`, `25`, or `50`) along the polyline segments, plus always include Origin (`mile = 0`) and Destination (`mile = D_total`).
4. **Segment Bounds**: Each checkpoint `i` represents a corridor segment of length `segment_miles` centered or spanning up to the next checkpoint, so the sum of all `segment_miles` equals `D_total`.
5. **Performance Guardrail**: For extremely long cross-country routes (e.g., `2,500 mi` at `10 mi` = 250 checkpoints × 3 routes = 750 points), batch Open-Meteo queries in chunks of 75 coordinates (~10 fast HTTP calls total, or deduplicate overlapping shared highway segments before querying).

### 6.2 ETA Interpolation & Weather Matching
- Given route total duration `T_total` and total distance `D_total`, compute segment ETA at checkpoint `i` at distance `d_i`:
  - Prefer step/leg durations from the routing API when available; otherwise interpolate proportionally by distance (`ETA_i = departure_time + (d_i / D_total) * T_total`), optionally applying a truck speed factor if using a car-profile router.
- Round `ETA_i` to the nearest hourly forecast timestamp (`YYYY-MM-DDTHH:00`) and extract weather metrics for that exact hour, **plus** retain the `0..48h` hourly array for the interactive forecast slider.

### 6.3 Weather Risk Classification Rules
Each checkpoint's base meteorological risk (`Low`, `Moderate`, `High`, `Severe`, numeric score `0–100`) is evaluated deterministically from hourly weather variables:

| Risk Tier | Weather Conditions (Any Trigger Applies) | Base Risk Score Range | Risk-Mile Weight |
|---|---|---|---|
| **Severe** | Thunderstorm / Hail (WMO `95–99`), Freezing Rain (`66, 67`), Heavy Snow (`>= 0.4 in/hr` or `>= 1.0 cm/hr`), Blizzard/Gale Winds (`wind >= 45 mph` or `gusts >= 55 mph`), Dense Fog (`visibility < 0.25 mi`) | `75 – 100` | `2.0` |
| **High** | Moderate Snow (`>= 0.1 in/hr`), Heavy Rain (`>= 0.3 in/hr`), Strong Winds (`wind 30–44 mph` or `gusts 40–54 mph`), Sub-freezing Wet Conditions (`temp <= 33°F` + any precipitation), Low Visibility (`0.25–0.75 mi`) | `50 – 74` | `1.0` |
| **Moderate** | Light Rain (`0.05–0.29 in/hr`), Light Snow/Flurries (`< 0.1 in/hr`), Moderate Wind (`20–29 mph` or `gusts 30–39 mph`), Mist/Fog (`0.75–2.0 mi`), Near-freezing (`33–36°F` + wet) | `25 – 49` | `0.4` |
| **Low** | Clear/Cloudy, Light Wind (`< 20 mph`), Good Visibility (`> 2.0 mi`), Dry Pavement | `0 – 24` | `0.0` |

*(Exact thresholds will be isolated in a single configurable rules module so they can be tuned cleanly.)*

### 6.4 Truck Load-Weight Rules
Truck load weight (`cargo_lbs`, with estimated `GVW = 35,000 + cargo_lbs`) modifies checkpoint risk dynamically because light and heavy trucks fail in different weather modes:

| Load Category | Cargo Weight (lbs) | Est. GVW (lbs) | Physical Risk Sensitivity & Rule Modifier |
|---|---|---|---|
| **Empty / Very Light** | `0 – 10,000` | `35,000 – 45,000` | **High Crosswind & Rollover Risk**: High center-of-area / low downforce makes empty 53' trailers vulnerable to blow-overs. Escalate wind/gust risk by **+1 tier** (or `+20` points) when `wind >= 25 mph` or `gusts >= 35 mph`. |
| **Light-Medium** | `10,001 – 25,000` | `45,001 – 60,000` | **Moderate Crosswind Sensitivity**: Escalate wind score by `+10` points when `wind >= 30 mph` or `gusts >= 40 mph`. |
| **Standard Loaded** | `25,001 – 38,000` | `60,001 – 73,000` | **Baseline Balanced Profile**: Standard braking and wind stability; `+5` points for heavy rain/snow/ice. |
| **Heavy / Max Legal** | `38,001 – 45,000+` | `73,001 – 80,000+` | **Extended Braking, Hydroplaning & Ice Traction Risk**: Massive momentum increases stopping distance significantly. Escalate precipitation, freezing/ice, and low-visibility risk by **+1 tier** (or `+20` points) when road is wet, snowy, icy, or visibility `< 1.0 mi`. Flag an overweight advisory if `GVW > 80,000 lbs`. |

Every checkpoint records `applied_weight_rules` (human-readable reasons, e.g., `"Empty trailer crosswind escalation (+20)"` or `"Heavy load wet/freezing braking escalation (+20)"`) for full explainability in map popups.

### 6.5 Risk Miles & Route Recommendation Scoring
For each route `r`:
- `risk_miles_by_tier`: `{ low, moderate, high, severe }` summing `segment_miles` in each final (post-weight-rule) tier.
- `exposed_risk_miles`: `moderate + high + severe` miles.
- `weighted_risk_miles`: `Σ (segment_miles × tier_weight)` (`0.0`, `0.4`, `1.0`, `2.0`).
- **Recommendation Score** (lower is better):
  - Normalize `weighted_risk_miles` across the candidate routes (`R_norm ∈ [0, 1]`).
  - Normalize `duration_minutes` across the candidate routes (`T_norm ∈ [0, 1]`).
  - Apply composite penalty: `score = 0.70 * R_norm + 0.30 * T_norm + severe_penalty` (where routes containing `Severe` segments receive an explicit safety guardrail penalty so a marginally faster storm route is not recommended over a slightly longer safe detour).
  - Return `recommended_route_id` plus a clear **Recommendation Rationale** (e.g., *"Route 2 is recommended: avoids 42 high-risk icing miles on Route 1 while adding only 18 minutes of travel time."*).

### 6.6 Corridor Weather Heatmap & 0–48 Hour Forecast Slider
- **Corridor Heatmap**: Each checkpoint across all 3 routes provides a risk intensity `[lat, lon, intensity]` (`0.0–1.0`) for the selected forecast hour `h ∈ [0, 48]`. To create a smooth visual corridor rather than isolated dots, intermediate interpolated points along route segments inherit blended intensities and feed `leaflet.heat`.
- **Forecast Slider (`0–48h`)**:
  - Defaults to the trip's departure offset (or `0h` current forecast) and lets the user scrub any hour from `+0h` to `+48h`.
  - Updates the corridor heatmap layer, checkpoint marker colors/tooltips, and an active timestamp badge (`"Forecast at +18h (Wed 4:00 PM)"`).
  - Includes a toggle to view **ETA-Locked Mode** (each checkpoint shows weather at the truck's actual arrival time) vs. **Slider Snapshot Mode** (inspect corridor weather at hour `+h` from `0–48h`).

---

## 7. Database Models (Persistence Design)

Persistence is **beneficial and clean** here for two targeted reasons:
1. **API Caching (`WeatherCache`, `GeocodeCache`)**: Prevents hitting Nominatim/Open-Meteo rate limits on repeated searches or slider/interval adjustments.
2. **Recent Route Evaluations (`TripEvaluation`, `EvaluatedRoute`, `RouteCheckpoint`)**: Allows reload-safe route inspection, shareable evaluation IDs (`GET /api/trips/<id>/`), and auditability of how a recommendation was produced.

All models use standard Django fields compatible with both **SQLite** (dev) and **PostgreSQL** (`JSONField`, `DateTimeField`, `FloatField`, `UUIDField` work natively in Django 4.2+/5.x on both SQLite and PostgreSQL).

```python
# Core conceptual models (apps/routing/models.py)

class GeocodeCache(models.Model):
    query_normalized = models.CharField(max_length=255, unique=True, db_index=True)
    display_name = models.CharField(max_length=500)
    latitude = models.FloatField()
    longitude = models.FloatField()
    provider = models.CharField(max_length=50)
    created_at = models.DateTimeField(auto_now_add=True)

class WeatherCache(models.Model):
    lat_rounded = models.FloatField()          # Rounded to 2 decimals (~1.1 km grid)
    lon_rounded = models.FloatField()
    forecast_date = models.DateField()
    hourly_payload = models.JSONField()        # 48h+ hourly weather array
    fetched_at = models.DateTimeField(auto_now=True)
    # UniqueTogether: (lat_rounded, lon_rounded, forecast_date)

class TripEvaluation(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    origin_input = models.CharField(max_length=255)
    origin_lat = models.FloatField()
    origin_lon = models.FloatField()
    destination_input = models.CharField(max_length=255)
    destination_lat = models.FloatField()
    destination_lon = models.FloatField()
    departure_time = models.DateTimeField()
    load_weight_lbs = models.PositiveIntegerField()
    checkpoint_interval_miles = models.PositiveSmallIntegerField()  # 10, 25, or 50
    recommended_route_index = models.PositiveSmallIntegerField(null=True)
    recommendation_summary = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

class EvaluatedRoute(models.Model):
    trip = models.ForeignKey(TripEvaluation, related_name="routes", on_delete=models.CASCADE)
    route_index = models.PositiveSmallIntegerField()  # 0, 1, 2
    name = models.CharField(max_length=120)           # e.g., "Route 1 (via I-80)"
    is_recommended = models.BooleanField(default=False)
    total_distance_miles = models.FloatField()
    total_duration_minutes = models.FloatField()
    estimated_arrival_time = models.DateTimeField()
    weighted_risk_miles = models.FloatField()
    exposed_risk_miles = models.FloatField()
    risk_breakdown_miles = models.JSONField()         # {"low": ..., "moderate": ..., "high": ..., "severe": ...}
    composite_score = models.FloatField()
    geometry_geojson = models.JSONField()             # LineString coordinates

class RouteCheckpoint(models.Model):
    route = models.ForeignKey(EvaluatedRoute, related_name="checkpoints", on_delete=models.CASCADE)
    sequence_index = models.PositiveIntegerField()
    mile_marker = models.FloatField()
    segment_miles = models.FloatField()
    latitude = models.FloatField()
    longitude = models.FloatField()
    estimated_arrival_time = models.DateTimeField()
    eta_weather = models.JSONField()                  # Temp, wind, gusts, precip, snow, visibility, WMO code
    base_risk_tier = models.CharField(max_length=20)
    final_risk_tier = models.CharField(max_length=20)
    risk_score = models.FloatField()                  # 0-100
    applied_weight_rules = models.JSONField(default=list)
    hourly_forecast_48h = models.JSONField()          # [{"hour_offset": 0..48, "risk_score": ..., "tier": ..., "weather": ...}]
```

---

## 8. REST API Endpoints (Django REST Framework)

| Method | Endpoint | Purpose | Request / Query Params | Response Summary |
|---|---|---|---|---|
| `GET` | `/api/health/` | Health check & configured provider status | — | `{ status, routing_provider, weather_provider }` |
| `GET` | `/api/geocode/search/` | Optional autocomplete / place lookup | `?q=Chicago, IL` | List of matching `{ display_name, lat, lon }` |
| `POST` | `/api/trips/evaluate/` | Core workflow: geocode, generate up to 3 routes, sample checkpoints, fetch weather, classify risk + weight rules, recommend safest route | `{ origin, destination, departure_time, load_weight_lbs, checkpoint_interval_miles }` | Full `TripEvaluation` JSON: trip metadata, `routes[]` (geometry, ETA, risk miles, score, `is_recommended`), `checkpoints[]` (with ETA weather + 48h forecast array for slider), and corridor heatmap points |
| `GET` | `/api/trips/<uuid:id>/` | Retrieve a previously evaluated trip by ID | — | Same structured `TripEvaluation` JSON |
| `GET` | `/api/trips/` | List recent evaluations (lightweight history) | `?limit=10` | Summary list of recent trips (origin, dest, weight, recommended route) |

### Validation Rules on `POST /api/trips/evaluate/`
- `origin`, `destination`: Required non-empty strings (or `{ lat, lon }` object); reject identical origin/destination.
- `departure_time`: Valid ISO-8601 datetime; must not be in the past (`> 15 min` tolerance) and must fit within forecast horizon (`<= 7 days` ahead).
- `load_weight_lbs`: Integer between `0` and `120,000` lbs (values `> 45,000` lbs cargo / `> 80,000` lbs est. GVW trigger an overweight warning flag in response).
- `checkpoint_interval_miles`: Strictly one of `[10, 25, 50]`.

---

## 9. Complete Application Workflow & Data Flow

```mermaid
sequenceDiagram
    actor Driver
    participant React as React Frontend
    participant DRF as Django REST API
    participant Geo as Geocoding Adapter
    participant Router as Routing Adapter
    participant Weather as Weather Adapter
    participant Engine as Risk & Recommender Engine

    Driver->>React: Enter Origin, Destination, Departure Time, Load Weight, Interval (10/25/50 mi)
    React->>DRF: POST /api/trips/evaluate/
    DRF->>Geo: Resolve Origin & Destination to (lat, lon)
    Geo-->>DRF: Coordinates (from cache or Nominatim)
    DRF->>Router: Request up to 3 alternative routes
    Router-->>DRF: 1-3 Route polylines, distances, durations
    DRF->>Engine: Sample checkpoints every 10/25/50 mi & interpolate checkpoint ETAs
    DRF->>Weather: Batch fetch 48h+ hourly forecasts for all checkpoint coordinates
    Weather-->>DRF: Hourly weather arrays (from cache or Open-Meteo)
    DRF->>Engine: Match ETA hour, classify weather risk, apply load-weight rules, compute risk miles & 0-48h slider series
    DRF->>Engine: Score routes & select safest/fastest recommendation
    DRF-->>React: 201 Created (Routes, Checkpoints, Heatmap Data, Recommendation)
    React->>Driver: Render Leaflet map (3 color-coded routes, clickable checkpoints, corridor heatmap) + Route Cards
    Driver->>React: Drag 0-48h Forecast Slider / Toggle ETA vs. Forecast Hour
    React->>Driver: Dynamically re-render corridor heatmap & checkpoint risk markers at selected hour
```

### Step-by-Step User Flow
1. **Input**: User enters Origin, Destination, Departure Date/Time, Truck Load Weight (lbs), and selects Checkpoint Interval (`10`, `25`, or `50` miles).
2. **Route & Weather Evaluation**: Frontend calls `POST /api/trips/evaluate/` showing a clear loading state.
3. **Inspection on Map**:
   - Up to 3 routes render as interactive Leaflet polylines (recommended route highlighted in green/bold; alternatives in distinct dashed/secondary styles).
   - Weather checkpoints appear as color-coded markers (`Low` = green, `Moderate` = yellow/amber, `High` = orange, `Severe` = red). Clicking any checkpoint opens a popup showing mile marker, ETA, temperature, wind/gusts, precipitation, visibility, base weather risk, and any applied load-weight rule.
   - A toggleable **Corridor Weather Heatmap** overlays risk intensity along the trip corridor.
4. **Route Comparison Panel**: Side panel summarizes each route's total distance, total travel time, ETA, risk-tier mile breakdown, weighted risk miles, and why the recommended route was chosen.
5. **0–48 Hour Forecast Slider**: User scrubs `0h` to `48h` to watch the corridor heatmap and checkpoint conditions evolve across the 48-hour forecast window, or toggles back to **Arrival-Time (ETA) View**.

---

## 10. Proposed Project Structure

```text
truck-routing/
├── PROJECT_PLAN.md
├── .env.example                     # Template for API keys, DB URL, provider selection
├── .gitignore
├── backend/
│   ├── manage.py
│   ├── requirements.txt
│   ├── config/
│   │   ├── settings.py              # Reads env vars; SQLite dev, PostgreSQL-ready DATABASES
│   │   ├── urls.py
│   │   └── wsgi.py
│   └── routing/
│       ├── models.py                # TripEvaluation, EvaluatedRoute, RouteCheckpoint, Caches
│       ├── serializers.py
│       ├── views.py
│       ├── urls.py
│       ├── providers/
│       │   ├── base.py              # Abstract Geocoding, Routing, Weather interfaces
│       │   ├── geocoding.py         # Nominatim (+ optional keyed provider)
│       │   ├── routing.py           # OSRM / GraphHopper / HERE adapters
│       │   └── weather.py           # Open-Meteo batched hourly adapter
│       ├── services/
│       │   ├── checkpoint_sampler.py # Haversine polyline sampling (10/25/50 mi) & ETA
│       │   ├── risk_engine.py       # Weather risk classification & load-weight rules
│       │   ├── recommender.py       # Risk miles aggregation & safety-time scoring
│       │   └── evaluator.py         # Orchestrates full trip evaluation & persistence
│       └── tests/
│           ├── test_sampler.py
│           ├── test_risk_engine.py
│           ├── test_recommender.py
│           └── test_api.py
└── frontend/
    ├── package.json
    ├── vite.config.js
    └── src/
        ├── App.jsx
        ├── api/
        │   └── client.js            # Axios/Fetch wrapper for Django API
        ├── components/
        │   ├── TripInputForm.jsx    # Origin, Dest, Departure, Weight, Interval
        │   ├── RouteCards.jsx       # Route comparison, Risk Miles, Recommendation badge
        │   ├── RouteMap.jsx         # Leaflet map, polylines, checkpoint markers
        │   ├── CorridorHeatmap.jsx  # leaflet.heat layer synced to forecast hour
        │   ├── ForecastSlider.jsx   # 0-48h slider + ETA-locked vs. Snapshot mode toggle
        │   └── CheckpointPopup.jsx  # Detailed weather + weight-rule breakdown
        └── utils/
            └── riskColors.js
```

---

## 11. Development Roadmap

### Phase 1 — Project Scaffolding & Configuration
- Initialize Python virtual environment, Django + DRF project (`backend/`), React + Vite + Leaflet project (`frontend/`).
- Set up `.env.example`, `.gitignore`, CORS headers (`django-cors-headers`), and SQLite/PostgreSQL-ready `DATABASES` configuration.
- Implement `GET /api/health/` and verify frontend-to-backend connectivity.

### Phase 2 — Database Models & External Provider Adapters
- Create Django models (`GeocodeCache`, `WeatherCache`, `TripEvaluation`, `EvaluatedRoute`, `RouteCheckpoint`) and run initial migrations.
- Implement `GeocodingProvider` (Nominatim with caching & rate-limit awareness), `RoutingProvider` (OSRM default + GraphHopper/HERE interface), and `WeatherProvider` (Open-Meteo batched 48h+ hourly forecast with caching).
- Write mocked unit tests for provider adapters and error handling.

### Phase 3 — Core Routing, Checkpoint & Risk Engines
- Build `checkpoint_sampler.py` (Haversine distance, 10/25/50-mile interpolation, checkpoint ETA calculation).
- Build `risk_engine.py` (weather risk classification matrix + truck load-weight escalation rules + 0–48h hourly risk precomputation).
- Build `recommender.py` (risk miles breakdown, weighted risk miles, safety/time composite score, human-readable rationale).
- Build `evaluator.py` and `POST /api/trips/evaluate/`, `GET /api/trips/<id>/`, `GET /api/trips/`.
- Write comprehensive unit & API integration tests.

### Phase 4 — Interactive Frontend & Leaflet Map
- Build `TripInputForm.jsx` with validation for Origin, Destination, Departure Date/Time, Load Weight (lbs), and Checkpoint Interval (`10`, `25`, `50`).
- Build `RouteMap.jsx` rendering up to 3 color-coded alternative routes and clickable risk-colored checkpoint markers with detailed weather & weight-rule popups.
- Build `RouteCards.jsx` showing distance, ETA, risk-tier miles, weighted risk miles, and the recommended route callout.

### Phase 5 — Corridor Heatmap & 0–48 Hour Forecast Slider
- Integrate `leaflet.heat` in `CorridorHeatmap.jsx` using interpolated corridor risk points along the routes.
- Build `ForecastSlider.jsx` (`0–48` hours) with ETA-locked mode vs. Forecast Snapshot mode, real-time map/heatmap updates, and legend.

### Phase 6 — End-to-End Verification & Polish
- Run full backend test suite (`pytest` / `django test`) and frontend build (`npm run build`).
- Perform end-to-end manual verification across multiple corridors (short/long trips, light vs. heavy truck weights, severe weather scenarios, 10/25/50-mile intervals, 0–48h slider scrubbing).
- Document setup, environment variables, and API configuration in `README.md`.

---

## 12. Decisions Needed Before Implementation

Please review this plan and confirm (or adjust) the following before I start Phase 1:

1. **Routing & Weather API Defaults**: Do you want to start with **OSRM + Nominatim + Open-Meteo** (zero API keys required for immediate local development, with GraphHopper/HERE/OpenWeatherMap supported via `.env`), or do you already have a specific commercial routing/weather API key (e.g., HERE, GraphHopper, OpenWeatherMap) you want wired as the primary provider?
2. **Load Weight Meaning**: Confirm treating the input as **Cargo Load Weight (`0–65,000` lbs)** with an assumed `35,000` lb empty tractor-trailer tare weight (or let me know if you prefer **Gross Vehicle Weight** directly).
3. **0–48h Slider Behavior**: Confirm the dual-mode design (**Arrival-Time ETA mode** for route scoring + **0–48h Forecast Slider** scrubbing corridor weather & heatmap across `+0..48h`).
4. **Approval to Proceed**: Reply with any adjustments or confirm approval to begin **Phase 1**.

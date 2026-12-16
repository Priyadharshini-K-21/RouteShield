# API Documentation — Weather-Aware Truck Routing

Base URL (local development): `http://localhost:8000/api`

All endpoints return JSON. Error responses use standard HTTP status codes (`400 Bad Request`, `404 Not Found`, `502 Bad Gateway`) with field-level messages or `{"detail": "..."}`.

---

## 1. Health Check

`GET /api/health/`

Returns service availability and active configured providers.

**Response (`200 OK`)**
```json
{
  "status": "ok",
  "geocoding_provider": "nominatim",
  "routing_provider": "osrm",
  "weather_provider": "open_meteo"
}
```

---

## 2. Geocode Autocomplete Search

`GET /api/geocode/search/?q=<query>`

- Query shorter than 2 characters returns `[]` (`200 OK`).
- Returns up to 6 matching locations: `[{ "display_name", "short_name", "lat", "lon" }]`.

---

## 3. Calculate Routes, Weather Checkpoints & Recommendation

`POST /api/routes/calculate/`

**Request Body**
```json
{
  "origin": "Chicago, IL",
  "destination": "Denver, CO",
  "departure_datetime": "2026-12-17T12:00:00Z",
  "load_weight": 42000,
  "checkpoint_interval": 25
}
```

**Validation Rules**
- `origin`, `destination`: Non-empty city/address or `"lat,lon"` (`-90..90`, `-180..180`); must not be identical.
- `departure_datetime`: ISO-8601 datetime (`>= now - 15 min` and `<= now + 7 days`).
- `load_weight`: Integer `0` to `120,000` (lbs).
- `checkpoint_interval`: Must be `10`, `25`, or `50` (miles).

**Response (`201 Created`)**
Includes `id`, `origin_*`, `destination_*`, `departure_datetime`, `load_weight`, `estimated_gvw_lbs`, `load_weight_category`, `checkpoint_interval`, `recommended_route_index`, `recommendation_status` (`"RECOMMENDED_SAFE"` or `"NO_SAFE_ROUTE"`), `recommendation_summary`, `recommendation_details` (selected route metrics + head-to-head `comparisons[]`), `alternative_routes_count`, `route_availability_message`, and `routes[]`:
- Each route contains: `id`, `route_id`, `route_index`, `name`, `is_recommended`, `is_unsafe_no_travel`, `total_distance_miles`, `total_duration_minutes`, `departure_time`, `estimated_arrival_time`, `low_risk_miles`, `moderate_risk_miles`, `high_risk_miles`, `severe_risk_miles`, `no_travel_miles`, `average_risk_score`, `risk_percentages`, `risk_breakdown_miles`, `geometry_geojson`, and `checkpoints[]`.
- Each checkpoint contains: `sequence_index`, `mile_marker`, `segment_miles`, `latitude`, `longitude`, `estimated_arrival_time`, `eta_weather` (`wind_mph`, `rain_in_per_hr`, `snow_in_per_hr`, `temp_f`, `visibility_mi`, `forecast_timestamp`, `forecast_available`), `individual_risks`, `base_risk_tier`, `final_risk_tier`, `risk_score`, `applied_weight_rules`, and `hourly_forecast_48h[]` (`0..48` hour slider slots).

**Error Codes**
- `400 Bad Request`: Validation errors, invalid coordinates, unresolvable address, or unroutable ocean/island endpoints.
- `502 Bad Gateway`: Upstream geocoding, routing, or weather API failure/timeout.

---

## 4. Point Weather Forecast

`GET /api/weather/forecast/?lat=<lat>&lon=<lon>&forecast_time=<iso8601>`

*(Also accepts `latitude`/`longitude` and `datetime`/`time`.)*

**Response (`200 OK`)**
```json
{
  "latitude": 41.88,
  "longitude": -87.63,
  "requested_time": "2026-12-17T12:00:00Z",
  "forecast_available": true,
  "matched_forecast_time": "2026-12-17T12:00:00Z",
  "forecast": {
    "forecast_available": true,
    "forecast_timestamp": "2026-12-17T12:00:00Z",
    "temp_f": 32.7,
    "wind_mph": 10.4,
    "gusts_mph": 17.2,
    "rain_in_per_hr": 0.0,
    "snow_in_per_hr": 0.0,
    "visibility_mi": 14.5,
    "condition": "Clear Sky"
  },
  "base_risk_tier": "LOW",
  "base_risk_score": 10.0,
  "hourly_available_count": 192
}
```

---

## 5. Saved Trips

- `GET /api/trips/?limit=15` — List recent persisted trips (`limit` `1..50`; invalid `limit` returns `400`).
- `GET /api/trips/<uuid:trip_id>/` — Retrieve a single persisted trip (`404` if not found).

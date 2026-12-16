from datetime import datetime, timezone
from typing import List
from risk_analysis.services import classify_base_weather_risk
from .exceptions import WeatherProviderError
from .providers import get_weather_provider

MAX_FORECAST_MATCH_DELTA_SECONDS = 3600


def unavailable_weather_record(target_dt: datetime) -> dict:
    return {
        'forecast_available': False,
        'forecast_timestamp': None,
        'time_utc': None,
        'requested_timestamp': target_dt.astimezone(timezone.utc)
        .isoformat()
        .replace('+00:00', 'Z'),
        'temp_f': None,
        'wind_mph': None,
        'gusts_mph': None,
        'precip_in': None,
        'rain_in_per_hr': None,
        'snow_in': None,
        'snow_in_per_hr': None,
        'visibility_mi': None,
        'wmo_code': None,
        'condition': 'Forecast Unavailable (Outside Provider Horizon)',
    }


def _parse_utc(iso_str: str) -> datetime:
    cleaned = iso_str.replace('Z', '+00:00')
    dt = datetime.fromisoformat(cleaned)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def match_weather_for_timestamp(hourly_records: List[dict], target_dt: datetime) -> dict:
    target_utc = (
        target_dt.replace(tzinfo=timezone.utc)
        if target_dt.tzinfo is None
        else target_dt.astimezone(timezone.utc)
    )
    if not hourly_records:
        return unavailable_weather_record(target_utc)

    best_rec = None
    best_diff = float('inf')
    for rec in hourly_records:
        try:
            rec_dt = _parse_utc(rec['time_utc'])
            diff = abs((rec_dt - target_utc).total_seconds())
            if diff < best_diff:
                best_diff = diff
                best_rec = rec
        except (KeyError, TypeError, ValueError):
            continue

    if best_rec is None or best_diff > MAX_FORECAST_MATCH_DELTA_SECONDS:
        return unavailable_weather_record(target_utc)

    return {
        **best_rec,
        'forecast_available': True,
        'forecast_timestamp': best_rec.get('forecast_timestamp') or best_rec.get('time_utc'),
    }


def get_checkpoint_forecast(
    latitude: float,
    longitude: float,
    requested_time: datetime,
) -> dict:
    provider = get_weather_provider()
    coord = (latitude, longitude)
    batch = provider.get_hourly_forecasts_batch([coord], requested_time)
    hourly_records = batch.get(coord, [])
    if not hourly_records:
        raise WeatherProviderError(
            f'No hourly forecast data available for ({latitude}, {longitude}).'
        )

    matched = match_weather_for_timestamp(hourly_records, requested_time)
    risk_tier, risk_score = classify_base_weather_risk(matched)

    return {
        'latitude': latitude,
        'longitude': longitude,
        'requested_time': requested_time.astimezone(timezone.utc).isoformat().replace('+00:00', 'Z'),
        'forecast_available': matched.get('forecast_available', False),
        'matched_forecast_time': matched.get('forecast_timestamp'),
        'forecast': matched,
        'base_risk_tier': risk_tier,
        'base_risk_score': risk_score,
        'hourly_available_count': len(hourly_records),
    }

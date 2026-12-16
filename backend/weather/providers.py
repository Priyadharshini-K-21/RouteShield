from abc import ABC, abstractmethod
from datetime import datetime, timedelta, timezone
import time
from typing import Dict, List, Optional, Tuple
import requests
from django.conf import settings
from django.utils import timezone as dj_timezone
from .exceptions import WeatherProviderError
from .models import WeatherCache

METERS_TO_MILES = 0.000621371
FEET_TO_MILES = 1.0 / 5280.0
MM_TO_INCHES = 1.0 / 25.4
CM_TO_INCHES = 1.0 / 2.54
KMH_TO_MPH = 0.621371
MS_TO_MPH = 2.23694

WMO_DESCRIPTIONS = {
    0: 'Clear Sky',
    1: 'Mainly Clear',
    2: 'Partly Cloudy',
    3: 'Overcast',
    45: 'Fog',
    48: 'Depositing Rime Fog',
    51: 'Light Drizzle',
    53: 'Moderate Drizzle',
    55: 'Dense Drizzle',
    56: 'Light Freezing Drizzle',
    57: 'Dense Freezing Drizzle',
    61: 'Slight Rain',
    63: 'Moderate Rain',
    65: 'Heavy Rain',
    66: 'Light Freezing Rain',
    67: 'Heavy Freezing Rain',
    71: 'Slight Snowfall',
    73: 'Moderate Snowfall',
    75: 'Heavy Snowfall',
    77: 'Snow Grains',
    80: 'Slight Rain Showers',
    81: 'Moderate Rain Showers',
    82: 'Violent Rain Showers',
    85: 'Slight Snow Showers',
    86: 'Heavy Snow Showers',
    95: 'Thunderstorm',
    96: 'Thunderstorm w/ Slight Hail',
    99: 'Thunderstorm w/ Heavy Hail',
}


def _to_fahrenheit(val: Optional[float], unit: str) -> Optional[float]:
    if val is None:
        return None
    v = float(val)
    if unit and 'C' in unit:
        return round((v * 9.0 / 5.0) + 32.0, 1)
    return round(v, 1)


def _to_mph(val: Optional[float], unit: str) -> Optional[float]:
    if val is None:
        return None
    v = float(val)
    u = (unit or '').lower()
    if 'km/h' in u or 'kmh' in u:
        return round(v * KMH_TO_MPH, 1)
    if 'm/s' in u:
        return round(v * MS_TO_MPH, 1)
    return round(v, 1)


def _precip_to_inches(val: Optional[float], unit: str) -> Optional[float]:
    if val is None:
        return None
    v = float(val)
    u = (unit or '').lower()
    if u == 'mm':
        return round(v * MM_TO_INCHES, 3)
    if u == 'cm':
        return round(v * CM_TO_INCHES, 3)
    return round(v, 3)


def _snow_to_inches(val: Optional[float], unit: str) -> Optional[float]:
    if val is None:
        return None
    v = float(val)
    u = (unit or '').lower()
    if u == 'cm':
        return round(v * CM_TO_INCHES, 3)
    if u == 'mm':
        return round(v * MM_TO_INCHES, 3)
    return round(v, 3)


def _visibility_to_miles(val: Optional[float], unit: str) -> Optional[float]:
    if val is None:
        return None
    v = float(val)
    u = (unit or '').lower()
    if u in ('ft', 'feet'):
        miles = v * FEET_TO_MILES
    elif u in ('km',):
        miles = v * 0.621371
    else:
        miles = v * METERS_TO_MILES
    return round(max(0.0, miles), 2)


def _parse_open_meteo_location(loc_payload: dict) -> List[dict]:
    hourly = loc_payload.get('hourly') or {}
    units = loc_payload.get('hourly_units') or {}

    times = hourly.get('time') or []
    temps = hourly.get('temperature_2m') or []
    precips = hourly.get('precipitation') or []
    rains = hourly.get('rain') or []
    snows = hourly.get('snowfall') or []
    codes = hourly.get('weather_code') or []
    winds = hourly.get('wind_speed_10m') or []
    gusts = hourly.get('wind_gusts_10m') or []
    visibilities = hourly.get('visibility') or []

    temp_unit = units.get('temperature_2m', '°F')
    precip_unit = units.get('precipitation', 'inch')
    rain_unit = units.get('rain', 'inch')
    snow_unit = units.get('snowfall', 'inch')
    wind_unit = units.get('wind_speed_10m', 'mp/h')
    gust_unit = units.get('wind_gusts_10m', 'mp/h')
    vis_unit = units.get('visibility', 'ft')

    records: List[dict] = []
    for i, t_str in enumerate(times):
        wmo_raw = codes[i] if i < len(codes) else None
        wmo_code = int(wmo_raw) if wmo_raw is not None else None
        iso_utc = f'{t_str}:00Z' if len(t_str) == 16 else t_str

        rain_val = _precip_to_inches(rains[i] if i < len(rains) else None, rain_unit)
        snow_val = _snow_to_inches(snows[i] if i < len(snows) else None, snow_unit)
        precip_val = _precip_to_inches(precips[i] if i < len(precips) else None, precip_unit)

        records.append({
            'forecast_available': True,
            'forecast_timestamp': iso_utc,
            'time_utc': iso_utc,
            'temp_f': _to_fahrenheit(temps[i] if i < len(temps) else None, temp_unit),
            'precip_in': precip_val,
            'rain_in_per_hr': rain_val if rain_val is not None else precip_val,
            'snow_in': snow_val,
            'snow_in_per_hr': snow_val,
            'wmo_code': wmo_code,
            'condition': (
                WMO_DESCRIPTIONS.get(wmo_code, f'WMO {wmo_code}')
                if wmo_code is not None
                else 'Unknown'
            ),
            'wind_mph': _to_mph(winds[i] if i < len(winds) else None, wind_unit),
            'gusts_mph': _to_mph(gusts[i] if i < len(gusts) else None, gust_unit),
            'visibility_mi': _visibility_to_miles(
                visibilities[i] if i < len(visibilities) else None, vis_unit
            ),
        })
    return records


class WeatherProvider(ABC):
    @abstractmethod
    def get_hourly_forecasts_batch(
        self,
        coordinates: List[Tuple[float, float]],
        start_time_utc: datetime,
    ) -> Dict[Tuple[float, float], List[dict]]:
        raise NotImplementedError


class OpenMeteoWeatherProvider(WeatherProvider):
    BATCH_SIZE = 50
    CACHE_TTL_MINUTES = 45
    MAX_RETRIES = 2

    def __init__(self, base_url: str | None = None):
        self.base_url = base_url or getattr(
            settings,
            'OPEN_METEO_BASE_URL',
            'https://api.open-meteo.com/v1/forecast',
        )

    def get_hourly_forecasts_batch(
        self,
        coordinates: List[Tuple[float, float]],
        start_time_utc: datetime,
    ) -> Dict[Tuple[float, float], List[dict]]:
        rounded_map = {
            (lat, lon): (round(lat, 2), round(lon, 2))
            for lat, lon in coordinates
        }
        unique_rounded = list(dict.fromkeys(rounded_map.values()))
        today_utc = datetime.now(timezone.utc).date()
        fresh_cutoff = dj_timezone.now() - timedelta(minutes=self.CACHE_TTL_MINUTES)

        cached_by_rounded: Dict[Tuple[float, float], List[dict]] = {}
        missing_rounded: List[Tuple[float, float]] = []

        existing_caches = WeatherCache.objects.filter(
            forecast_date=today_utc,
            fetched_at__gte=fresh_cutoff,
        )
        cache_lookup = {
            (c.lat_rounded, c.lon_rounded): c.hourly_payload for c in existing_caches
        }

        for r_coord in unique_rounded:
            cached_records = cache_lookup.get(r_coord)
            # Invalidate stale schema caches missing explicit rain_in_per_hr field
            if cached_records and isinstance(cached_records[0], dict) and 'rain_in_per_hr' in cached_records[0]:
                cached_by_rounded[r_coord] = cached_records
            else:
                missing_rounded.append(r_coord)

        for idx in range(0, len(missing_rounded), self.BATCH_SIZE):
            chunk = missing_rounded[idx : idx + self.BATCH_SIZE]
            self._fetch_chunk(chunk, today_utc, cached_by_rounded)

        return {
            orig_coord: cached_by_rounded.get(r_coord, [])
            for orig_coord, r_coord in rounded_map.items()
        }

    def _fetch_chunk(
        self,
        chunk: List[Tuple[float, float]],
        today_utc,
        out_map: Dict[Tuple[float, float], List[dict]],
    ) -> None:
        lats = ','.join(f'{lat:.2f}' for lat, _ in chunk)
        lons = ','.join(f'{lon:.2f}' for _, lon in chunk)
        params = {
            'latitude': lats,
            'longitude': lons,
            'hourly': ','.join([
                'temperature_2m',
                'precipitation',
                'rain',
                'snowfall',
                'weather_code',
                'wind_speed_10m',
                'wind_gusts_10m',
                'visibility',
            ]),
            'temperature_unit': 'fahrenheit',
            'wind_speed_unit': 'mph',
            'precipitation_unit': 'inch',
            'forecast_days': 8,
            'timezone': 'UTC',
        }

        payload = None
        last_exc = None
        for attempt in range(self.MAX_RETRIES + 1):
            try:
                resp = requests.get(self.base_url, params=params, timeout=15)
                if resp.status_code == 429:
                    retry_after = min(5.0, float(resp.headers.get('Retry-After', 1.5)))
                    if attempt < self.MAX_RETRIES:
                        time.sleep(retry_after)
                        continue
                    raise WeatherProviderError(
                        'Weather provider rate limit exceeded (HTTP 429). Please retry shortly.'
                    )
                resp.raise_for_status()
                payload = resp.json()
                break
            except requests.RequestException as exc:
                last_exc = exc
                if attempt < self.MAX_RETRIES:
                    time.sleep(0.5 * (attempt + 1))
                    continue

        if payload is None:
            raise WeatherProviderError(f'Open-Meteo forecast API error: {last_exc}')

        loc_list = payload if isinstance(payload, list) else [payload]
        for r_coord, loc_data in zip(chunk, loc_list):
            records = _parse_open_meteo_location(loc_data)
            out_map[r_coord] = records
            WeatherCache.objects.update_or_create(
                lat_rounded=r_coord[0],
                lon_rounded=r_coord[1],
                forecast_date=today_utc,
                defaults={'hourly_payload': records},
            )


class OpenWeatherMapProvider(WeatherProvider):
    BASE_URL = 'https://api.openweathermap.org/data/3.0/onecall'

    def __init__(self, api_key: str):
        if not api_key:
            raise WeatherProviderError(
                'OPENWEATHER_API_KEY is required when WEATHER_PROVIDER=openweathermap.'
            )
        self.api_key = api_key

    def get_hourly_forecasts_batch(
        self,
        coordinates: List[Tuple[float, float]],
        start_time_utc: datetime,
    ) -> Dict[Tuple[float, float], List[dict]]:
        results: Dict[Tuple[float, float], List[dict]] = {}
        for lat, lon in dict.fromkeys(coordinates):
            try:
                resp = requests.get(
                    self.BASE_URL,
                    params={
                        'lat': lat,
                        'lon': lon,
                        'exclude': 'current,minutely,daily,alerts',
                        'units': 'imperial',
                        'appid': self.api_key,
                    },
                    timeout=12,
                )
                if resp.status_code == 429:
                    raise WeatherProviderError('OpenWeatherMap rate limit exceeded (HTTP 429).')
                resp.raise_for_status()
                data = resp.json()
            except requests.RequestException as exc:
                raise WeatherProviderError(f'OpenWeatherMap API error: {exc}') from exc

            records = []
            for h in data.get('hourly') or []:
                dt = datetime.fromtimestamp(h['dt'], tz=timezone.utc)
                rain_mm = (h.get('rain') or {}).get('1h')
                snow_mm = (h.get('snow') or {}).get('1h')
                rain_in = _precip_to_inches(rain_mm, 'mm') if rain_mm is not None else 0.0
                snow_in = _precip_to_inches(snow_mm, 'mm') if snow_mm is not None else 0.0
                weather_desc = (h.get('weather') or [{}])[0].get('description', 'Mixed')
                iso_utc = dt.strftime('%Y-%m-%dT%H:00:00Z')
                vis_m = h.get('visibility')
                records.append({
                    'forecast_available': True,
                    'forecast_timestamp': iso_utc,
                    'time_utc': iso_utc,
                    'temp_f': round(float(h['temp']), 1) if h.get('temp') is not None else None,
                    'precip_in': round(rain_in + snow_in, 3),
                    'rain_in_per_hr': rain_in,
                    'snow_in': snow_in,
                    'snow_in_per_hr': snow_in,
                    'wmo_code': None,
                    'condition': weather_desc.title(),
                    'wind_mph': round(float(h['wind_speed']), 1) if h.get('wind_speed') is not None else None,
                    'gusts_mph': round(float(h.get('wind_gust', h.get('wind_speed'))), 1)
                    if h.get('wind_gust') is not None or h.get('wind_speed') is not None
                    else None,
                    'visibility_mi': _visibility_to_miles(vis_m, 'm') if vis_m is not None else None,
                })
            results[(lat, lon)] = records
        return results


def get_weather_provider() -> WeatherProvider:
    provider_name = getattr(settings, 'WEATHER_PROVIDER', 'open_meteo').lower()
    if provider_name == 'openweathermap':
        return OpenWeatherMapProvider(getattr(settings, 'OPENWEATHER_API_KEY', ''))
    return OpenMeteoWeatherProvider()
